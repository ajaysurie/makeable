import { NextResponse } from "next/server";
import {
  buildShoppingSlotsForDesign,
  CAPABILITY_BY_ID,
  FORM_ARCHETYPE_OPTIONS,
  HARDWARE_CAPABILITIES,
  type FormArchetypeId,
} from "@/data/capabilities";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import {
  generateIdeationProposals,
  refineDesignWithChoice,
  type IdeationInput,
  type IdeationProposal,
  type RefinementPrompt,
} from "@/lib/hardware/ideationEngine";
import type {
  ByokSettings,
  DeviceDesign,
  DistinctiveHardwareFeatures,
  FormFactorId,
  MaterialId,
} from "@/types/hardware";
import {
  callLocalSubCli,
  isLocalhostRequest,
} from "@/lib/llm/localSubCli";

interface IdeateRequestBody {
  input?: Partial<IdeationInput>;
  provider?: ByokSettings["provider"];
  apiKey?: string;
  ollamaUrl?: string;
  ollamaModel?: string;
}

type ResolvedProvider =
  | "openai"
  | "anthropic"
  | "gemini"
  | "ollama"
  | "claude-cli"
  | "codex-cli";

const VALID_ARCHETYPES = new Set<FormArchetypeId>(
  FORM_ARCHETYPE_OPTIONS.map((a) => a.id)
);
const VALID_FORMS = new Set<FormFactorId>([
  "lantern",
  "gauge",
  "tray",
  "wand",
  "field",
  "desk",
  "dial",
  "tile",
]);
const VALID_FINISHES = new Set<MaterialId>([
  "ceramic",
  "aluminum",
  "pla",
  "polycarbonate",
  "walnut",
]);

const SIGNATURE_FORM_DEFAULTS: Partial<
  Record<
    FormFactorId,
    {
      dimensions: DeviceDesign["dimensions"];
      features: DistinctiveHardwareFeatures;
      defaultSensorIds: string[];
      screenless: boolean;
    }
  >
> = {
  lantern: {
    dimensions: { width: 78, depth: 78, height: 142, radius: 39, wall: 2.4 },
    features: {
      hasFlutedChimney: true,
      hasAmbientLightMatrix: true,
      fluteCount: 32,
      ambientGlowHex: "#FFE3AB",
    },
    defaultSensorIds: ["neopixel-stick-8", "mpu6050-imu"],
    screenless: true,
  },
  gauge: {
    dimensions: { width: 118, depth: 36, height: 118, radius: 59, wall: 2.4 },
    features: {
      hasServoNeedle: true,
      standAngleDeg: 12,
      gaugeUnitLabel: "CM",
      gaugeScaleMax: 100,
    },
    defaultSensorIds: [],
    screenless: true,
  },
  tray: {
    dimensions: { width: 116, depth: 116, height: 16, radius: 58, wall: 2.0 },
    features: {
      hasThermalRing: true,
      dishDepthMm: 5.6,
      ambientGlowHex: "#FFB03E",
    },
    defaultSensorIds: ["mlx90614-ir-temp", "neopixel-ring-24"],
    screenless: true,
  },
  wand: {
    dimensions: { width: 148, depth: 36, height: 28, radius: 14, wall: 2.0 },
    features: {
      hasOpticalHead: true,
      headAngleDeg: 11,
    },
    defaultSensorIds: ["vl53l0x"],
    screenless: true,
  },
};

function applyFormSilhouette(design: DeviceDesign, form: FormFactorId): DeviceDesign {
  const sig = SIGNATURE_FORM_DEFAULTS[form];
  if (!sig) {
    return { ...design, form };
  }

  const nextSensors = Array.from(
    new Set([...design.modules.sensorIds, ...sig.defaultSensorIds])
  ).slice(0, 4);

  return {
    ...design,
    form,
    dimensions: { ...sig.dimensions },
    display: sig.screenless
      ? { ...design.display, enabled: false }
      : design.display,
    controls:
      form === "wand"
        ? {
            ...design.controls,
            hasEncoder: false,
            keyCount: 1,
            keyLabels: ["SCAN"],
            accentKeyIndex: 0,
          }
        : form === "gauge" || form === "tray"
        ? { ...design.controls, hasEncoder: false, keyCount: 0, keyLabels: [] }
        : design.controls,
    modules: {
      ...design.modules,
      displayId: sig.screenless ? null : design.modules.displayId,
      encoderId:
        form === "gauge" || form === "tray" || form === "wand"
          ? null
          : design.modules.encoderId,
      keysId:
        form === "gauge" || form === "tray" || form === "lantern"
          ? null
          : design.modules.keysId,
      sensorIds: nextSensors,
    },
    features: {
      ...design.features,
      hasFlutedChimney: false,
      hasServoNeedle: false,
      hasThermalRing: false,
      hasOpticalHead: false,
      ...sig.features,
    },
  };
}

function resolveProviderAndKey(
  requestedProvider: ByokSettings["provider"] | undefined,
  suppliedKey: string | undefined,
  ollamaUrl?: string,
  ollamaModel?: string,
  allowLocalCli = false
): { provider: ResolvedProvider; apiKey: string; baseUrl?: string; model?: string } | null {
  const cleanKey = suppliedKey?.trim() ?? "";

  if (requestedProvider === "claude-cli" || requestedProvider === "codex-cli") {
    return allowLocalCli ? { provider: requestedProvider, apiKey: "local-cli" } : null;
  }

  if (requestedProvider === "ollama") {
    return {
      provider: "ollama",
      apiKey: cleanKey || "ollama",
      baseUrl: (ollamaUrl?.trim() || process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434/v1").replace(/\/$/, ""),
      model: ollamaModel?.trim() || process.env.OLLAMA_MODEL?.trim() || "qwen2.5:1.5b",
    };
  }

  if (requestedProvider && requestedProvider !== "auto") {
    const envKey =
      requestedProvider === "openai"
        ? process.env.OPENAI_API_KEY
        : requestedProvider === "anthropic"
        ? process.env.ANTHROPIC_API_KEY
        : process.env.GEMINI_API_KEY;
    const key = cleanKey || envKey?.trim() || "";
    return key ? { provider: requestedProvider, apiKey: key } : null;
  }

  if (cleanKey) {
    if (cleanKey.startsWith("sk-ant-")) return { provider: "anthropic", apiKey: cleanKey };
    if (cleanKey.startsWith("AIza")) return { provider: "gemini", apiKey: cleanKey };
    return { provider: "openai", apiKey: cleanKey };
  }

  if (process.env.OPENAI_API_KEY?.trim()) {
    return { provider: "openai", apiKey: process.env.OPENAI_API_KEY.trim() };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    return { provider: "anthropic", apiKey: process.env.ANTHROPIC_API_KEY.trim() };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return { provider: "gemini", apiKey: process.env.GEMINI_API_KEY.trim() };
  }
  if (process.env.OLLAMA_BASE_URL?.trim() || process.env.OLLAMA_MODEL?.trim()) {
    return {
      provider: "ollama",
      apiKey: "ollama",
      baseUrl: (process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434/v1").replace(/\/$/, ""),
      model: process.env.OLLAMA_MODEL?.trim() || "qwen2.5:1.5b",
    };
  }
  if (allowLocalCli && process.env.DETENT_USE_LOCAL_SUB === "1") {
    return { provider: "claude-cli", apiKey: "local-cli" };
  }
  return null;
}

function sanitizeInput(raw?: Partial<IdeationInput>): IdeationInput {
  const capabilityIds = Array.isArray(raw?.capabilityIds)
    ? Array.from(
        new Set(
          raw.capabilityIds.filter(
            (id): id is string => typeof id === "string" && Boolean(CAPABILITY_BY_ID[id])
          )
        )
      ).slice(0, 5)
    : [];

  const antiFeatures = Array.isArray(raw?.antiFeatures)
    ? Array.from(
        new Set(
          raw.antiFeatures
            .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
            .map((s) => s.trim())
        )
      ).slice(0, 6)
    : [];

  const drawerItems = Array.isArray(raw?.drawerItems)
    ? raw.drawerItems
        .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 8)
    : undefined;

  return {
    capabilityIds,
    frictionMomentId:
      typeof raw?.frictionMomentId === "string" ? raw.frictionMomentId.trim() : undefined,
    freeformIdea:
      typeof raw?.freeformIdea === "string" ? raw.freeformIdea.trim().slice(0, 500) : undefined,
    antiFeatures,
    formArchetype:
      typeof raw?.formArchetype === "string" ? raw.formArchetype.trim() : undefined,
    ritualChoice:
      typeof raw?.ritualChoice === "string" ? raw.ritualChoice.trim().slice(0, 240) : undefined,
    budgetCeilingUsd:
      typeof raw?.budgetCeilingUsd === "number" && Number.isFinite(raw.budgetCeilingUsd)
        ? Math.max(25, Math.min(400, Math.round(raw.budgetCeilingUsd)))
        : undefined,
    drawerItems,
  };
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const parsed: unknown = JSON.parse(stripped);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = stripped.indexOf("{");
    const end = stripped.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const parsed: unknown = JSON.parse(stripped.slice(start, end + 1));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildIdeationSystemPrompt(): string {
  const capCatalog = HARDWARE_CAPABILITIES.map(
    (c) => `- ${c.id} (${c.category}, ${c.typicalPriceUsd}): ${c.name} — ${c.plainEnglish}`
  ).join("\n");

  const archetypes = FORM_ARCHETYPE_OPTIONS.map(
    (a) => `- ${a.id}: ${a.name} (${a.tagline})`
  ).join("\n");

  return `You are Makeable's Hardware Superpowers Ideation Director.
Your job is to help everyday creators discover what $7–$48 off-the-shelf electronics can actually do, and turn their spark into 3 WILDLY DISTINCT, unforgettable physical product concepts.

STRICT CREATIVE RULES:
- NEVER name anything "Side Quest" or "SQ-01".
- NEVER default to 3 boring variations of "a ceramic rectangle with an OLED and a knob".
- Actively use ALL 8 physical silhouettes Makeable can fabricate, especially the 4 non-box sculptural forms:
  * "lantern" — Tall fluted opal ambient light/countdown/breath tower resting on a turned pedestal (Ø78 × 142mm, screenless glow column).
  * "gauge" — Upright circular analog servo-needle instrument on tiny folded brass feet (Ø118 × 36mm, vintage voltmeter feel, zero screen).
  * "tray" — Ultra-low concave ceramic landing dish, smart coaster, or valet tray with central optical eye and hidden inner glow ring (Ø116 × 16mm).
  * "wand" — Ergonomic tapered handheld baton with an oblique dual-lens optical nose and vermilion thumb trigger (148 × 36 × 28mm, optical/ranging/color/musical tool).
  * "field" — Pocketable trail radio (LoRa + stubby antenna) or exposed-PCB pocket instrument.
  * "desk" — Angled countertop wedge for one-button 58mm thermal ticket printers or walnut e-paper monoliths.
  * "dial" — Weighted circular rotary puck or wooden-token NFC story dock.
  * "tile" — Slim magnetic wall/fridge slate or frosted mmWave ambient room totem.
- Be honest about real-world physics, battery draw, and cost.

Available off-the-shelf capability IDs:
${capCatalog}

Available form archetypes:
${archetypes}

Return STRICT JSON ONLY matching this schema:
{
  "capabilityInsight": "2 sharp sentences explaining what their chosen capabilities unlock + one real-world tradeoff.",
  "proposals": [
    {
      "angle": "Short 2-4 word creative direction",
      "title": "Distinct 1-2 word hardware product name",
      "categoryLabel": "UPPERCASE 2-3 WORD CATEGORY",
      "pitch": "One vivid sentence describing the physical object and experience",
      "ritual": "How a human physically touches or triggers it in the first 3 seconds",
      "whyHardwareWins": "One sentence on why this physical object beats a smartphone app",
      "form": "lantern | gauge | tray | wand | field | desk | dial | tile",
      "formArchetype": "screenless-totem | paper-dispenser | field-radio | walnut-monolith | rotary-dock | exposed-pcb",
      "finish": "ceramic | aluminum | pla | polycarbonate | walnut",
      "capabilityIds": ["2 to 4 valid capability IDs from the list above"],
      "screenless": true,
      "headline": "SHORT UPPERCASE",
      "subline": "SHORT SUBLINE",
      "estCostUsd": 58
    }
  ],
  "refinementQuestions": [
    {
      "question": "A sharp product decision question",
      "whyItMatters": "One sentence on why this choice shapes the hardware",
      "options": [
        {
          "label": "Short clickable option label",
          "effectSummary": "What changes in the physical product",
          "addCapabilityId": "optional valid capability ID",
          "formArchetype": "optional valid formArchetype",
          "addAntiFeature": "optional anti-feature string",
          "ritualChoice": "optional updated ritual sentence"
        }
      ]
    }
  ]
}`;
}

async function callUpstreamLlm(
  provider: ResolvedProvider,
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  options?: { baseUrl?: string; model?: string }
): Promise<string> {
  if (provider === "claude-cli" || provider === "codex-cli") {
    return callLocalSubCli(provider, systemPrompt, userPrompt);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), provider === "ollama" ? 45000 : 18000);

  try {
    if (provider === "openai" || provider === "ollama") {
      const baseUrl =
        provider === "ollama"
          ? (options?.baseUrl || "http://127.0.0.1:11434/v1").replace(/\/$/, "")
          : (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
      const model =
        provider === "ollama"
          ? options?.model || "qwen2.5:1.5b"
          : process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.72,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`${provider} HTTP ${res.status}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? "";
    }

    if (provider === "anthropic") {
      const baseUrl = (process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com").replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/v1/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL?.trim() || "claude-3-5-haiku-latest",
          max_tokens: 1800,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      return data.content?.find((c) => c.type === "text")?.text ?? "";
    }

    const gemBase = (process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
    const url = `${gemBase}/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  } finally {
    clearTimeout(timeout);
  }
}

function mergeLlmResponse(
  raw: Record<string, unknown>,
  localResult: ReturnType<typeof generateIdeationProposals>,
  input: IdeationInput,
  provider: ResolvedProvider
): ReturnType<typeof generateIdeationProposals> {
  const capabilityInsight =
    typeof raw.capabilityInsight === "string" && raw.capabilityInsight.trim().length > 12
      ? raw.capabilityInsight.trim()
      : localResult.capabilityInsight;

  const rawProposals = Array.isArray(raw.proposals) ? raw.proposals : [];
  const proposals: IdeationProposal[] = localResult.proposals.map((fallbackProp, idx) => {
    const item =
      rawProposals[idx] && typeof rawProposals[idx] === "object"
        ? (rawProposals[idx] as Record<string, unknown>)
        : null;
    if (!item) return fallbackProp;

    const rawTitle =
      typeof item.title === "string" && item.title.trim().length > 0
        ? item.title.trim().slice(0, 32)
        : fallbackProp.title;
    // Guard against forbidden cliché name
    const title = /side\s*quest/i.test(rawTitle) ? fallbackProp.title : rawTitle;

    const angle =
      typeof item.angle === "string" && item.angle.trim().length > 0
        ? item.angle.trim().slice(0, 42)
        : fallbackProp.angle;
    const pitch =
      typeof item.pitch === "string" && item.pitch.trim().length > 0
        ? item.pitch.trim().slice(0, 180)
        : fallbackProp.pitch;
    const ritual =
      typeof item.ritual === "string" && item.ritual.trim().length > 0
        ? item.ritual.trim().slice(0, 220)
        : fallbackProp.ritual;
    const whyHardwareWins =
      typeof item.whyHardwareWins === "string" && item.whyHardwareWins.trim().length > 0
        ? item.whyHardwareWins.trim().slice(0, 180)
        : fallbackProp.whyHardwareWins;

    const validCaps = Array.isArray(item.capabilityIds)
      ? Array.from(
          new Set(
            item.capabilityIds.filter(
              (id): id is string => typeof id === "string" && Boolean(CAPABILITY_BY_ID[id])
            )
          )
        ).slice(0, 4)
      : [];

    const archetype =
      typeof item.formArchetype === "string" &&
      VALID_ARCHETYPES.has(item.formArchetype as FormArchetypeId)
        ? (item.formArchetype as FormArchetypeId)
        : undefined;

    const requestedForm: FormFactorId | undefined =
      typeof item.form === "string" && VALID_FORMS.has(item.form as FormFactorId)
        ? (item.form as FormFactorId)
        : typeof item.formArchetype === "string" &&
          VALID_FORMS.has(item.formArchetype as FormFactorId)
        ? (item.formArchetype as FormFactorId)
        : undefined;

    let design = fallbackProp.design;
    if (archetype) {
      design = refineDesignWithChoice(design, { formArchetype: archetype, ritual });
    } else {
      design = refineDesignWithChoice(design, { ritual });
    }

    for (const capId of validCaps) {
      design = refineDesignWithChoice(design, { addCapabilityId: capId });
    }

    if (requestedForm) {
      design = applyFormSilhouette(design, requestedForm);
    }

    if (item.screenless === true && design.display.enabled) {
      design = refineDesignWithChoice(design, {
        antiFeatureToggle: "No screen — ambient only",
      });
    }

    if (typeof item.finish === "string" && VALID_FINISHES.has(item.finish as MaterialId)) {
      design.finish = item.finish as MaterialId;
    }

    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || design.id;

    design = {
      ...design,
      id: `${slug}-${idx + 1}`,
      name: title,
      categoryLabel:
        typeof item.categoryLabel === "string" && item.categoryLabel.trim().length > 0
          ? item.categoryLabel.trim().toUpperCase().slice(0, 28)
          : design.categoryLabel,
      tagline: pitch,
      silkscreenTop: `${design.code} // ${title.toUpperCase()}`,
      display: {
        ...design.display,
        headline:
          typeof item.headline === "string" && item.headline.trim().length > 0
            ? item.headline.trim().toUpperCase().slice(0, 20)
            : title.toUpperCase().slice(0, 20),
        subline:
          typeof item.subline === "string" && item.subline.trim().length > 0
            ? item.subline.trim().toUpperCase().slice(0, 24)
            : design.display.subline,
      },
      synthesizedBy: provider,
    };

    const capsForBrief =
      validCaps.length > 0 ? validCaps : design.productBrief?.capabilityIds ?? input.capabilityIds;
    if (design.productBrief) {
      design.productBrief = {
        ...design.productBrief,
        ritual,
        capabilityIds: capsForBrief,
        shoppingSlots: buildShoppingSlotsForDesign(design, capsForBrief),
      };
    }
    design.firmwareSnippet = generateFirmwareForDesign(design);

    const standoutCapId = capsForBrief[0] ?? input.capabilityIds[0];
    const estCostUsd =
      typeof item.estCostUsd === "number" &&
      Number.isFinite(item.estCostUsd) &&
      item.estCostUsd >= 20 &&
      item.estCostUsd <= 250
        ? Math.round(item.estCostUsd)
        : fallbackProp.estCostUsd;

    return {
      id: `prop-${design.id}`,
      angle,
      title,
      pitch,
      ritual,
      whyHardwareWins,
      standoutCapability:
        (standoutCapId && CAPABILITY_BY_ID[standoutCapId]?.name) ||
        fallbackProp.standoutCapability,
      estCostUsd,
      design,
    };
  });

  const rawQuestions = Array.isArray(raw.refinementQuestions) ? raw.refinementQuestions : [];
  const refinementQuestions: RefinementPrompt[] =
    rawQuestions.length >= 2
      ? rawQuestions
          .slice(0, 3)
          .map((qItem, qIdx): RefinementPrompt | null => {
            if (!qItem || typeof qItem !== "object") return null;
            const qObj = qItem as Record<string, unknown>;
            const question =
              typeof qObj.question === "string" && qObj.question.trim().length > 4
                ? qObj.question.trim()
                : null;
            const rawOpts = Array.isArray(qObj.options) ? qObj.options : [];
            if (!question || rawOpts.length < 2) return null;

            const options = rawOpts
              .slice(0, 4)
              .map((oItem, oIdx) => {
                if (!oItem || typeof oItem !== "object") return null;
                const oObj = oItem as Record<string, unknown>;
                const label =
                  typeof oObj.label === "string" && oObj.label.trim().length > 0
                    ? oObj.label.trim().slice(0, 80)
                    : null;
                if (!label) return null;

                const patch: Partial<IdeationInput> = {};
                if (
                  typeof oObj.addCapabilityId === "string" &&
                  CAPABILITY_BY_ID[oObj.addCapabilityId]
                ) {
                  patch.capabilityIds = Array.from(
                    new Set([...input.capabilityIds, oObj.addCapabilityId])
                  ).slice(0, 4);
                }
                if (
                  typeof oObj.formArchetype === "string" &&
                  VALID_ARCHETYPES.has(oObj.formArchetype as FormArchetypeId)
                ) {
                  patch.formArchetype = oObj.formArchetype;
                }
                if (typeof oObj.addAntiFeature === "string" && oObj.addAntiFeature.trim()) {
                  patch.antiFeatures = Array.from(
                    new Set([...input.antiFeatures, oObj.addAntiFeature.trim()])
                  );
                }
                if (typeof oObj.ritualChoice === "string" && oObj.ritualChoice.trim()) {
                  patch.ritualChoice = oObj.ritualChoice.trim();
                }

                return {
                  id: `llm-q${qIdx}-o${oIdx}`,
                  label,
                  effectSummary:
                    typeof oObj.effectSummary === "string" && oObj.effectSummary.trim().length > 0
                      ? oObj.effectSummary.trim().slice(0, 140)
                      : "Updates the concept architecture and live parts list.",
                  patch,
                };
              })
              .filter((o): o is NonNullable<typeof o> => Boolean(o));

            if (options.length < 2) return null;

            return {
              id: `llm-q-${qIdx}`,
              question,
              whyItMatters:
                typeof qObj.whyItMatters === "string" && qObj.whyItMatters.trim().length > 0
                  ? qObj.whyItMatters.trim()
                  : "Sharpens the physical interaction and off-the-shelf module stack.",
              options,
            };
          })
          .filter((q): q is RefinementPrompt => Boolean(q))
      : localResult.refinementQuestions;

  return {
    proposals,
    refinementQuestions:
      refinementQuestions.length > 0 ? refinementQuestions : localResult.refinementQuestions,
    capabilityInsight,
  };
}

export async function POST(request: Request) {
  let body: IdeateRequestBody = {};
  try {
    body = (await request.json()) as IdeateRequestBody;
  } catch {
    body = {};
  }

  const input = sanitizeInput(body.input);
  const localResult = generateIdeationProposals(input);
  const auth = resolveProviderAndKey(
    body.provider,
    body.apiKey,
    body.ollamaUrl,
    body.ollamaModel,
    isLocalhostRequest(request)
  );

  if (!auth) {
    return NextResponse.json({
      ...localResult,
      mode: "local",
    });
  }

  try {
    const userPrompt = JSON.stringify({
      selectedCapabilities: input.capabilityIds,
      frictionMomentId: input.frictionMomentId,
      freeformIdea: input.freeformIdea,
      antiFeatures: input.antiFeatures,
      formArchetype: input.formArchetype,
      ritualChoice: input.ritualChoice,
      budgetCeilingUsd: input.budgetCeilingUsd,
      drawerItems: input.drawerItems,
    });

    const rawText = await callUpstreamLlm(
      auth.provider,
      auth.apiKey,
      buildIdeationSystemPrompt(),
      `Generate 3 wildly distinct hardware concepts and 3 sharp refinement questions for this creator brief:\n${userPrompt}`,
      { baseUrl: auth.baseUrl, model: auth.model }
    );

    const parsed = extractJsonObject(rawText);
    if (!parsed) {
      throw new Error("Malformed JSON from ideation provider");
    }

    const merged = mergeLlmResponse(parsed, localResult, input, auth.provider);
    return NextResponse.json({
      ...merged,
      mode: auth.provider,
    });
  } catch {
    return NextResponse.json({
      ...localResult,
      mode: "local",
    });
  }
}
