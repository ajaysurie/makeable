import { NextResponse } from "next/server";
import { buildShoppingSlotsForDesign, CAPABILITY_BY_ID } from "@/data/capabilities";
import { CATALOG_COMPONENTS, COMPONENT_BY_ID } from "@/data/components";
import { DEFAULT_DESIGN } from "@/data/presets";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import {
  applyKidSafeMode,
  ensureProductBrief,
  synthesizeLocalDesign,
} from "@/lib/hardware/vibeEngine";
import type {
  ByokSettings,
  DeviceDesign,
  DisplayTech,
  DistinctiveHardwareFeatures,
  FormFactorId,
  MaterialId,
  SparkVibeLevel,
  VibeDialState,
} from "@/types/hardware";
import {
  callLocalSubCli,
  isLocalhostRequest,
} from "@/lib/llm/localSubCli";

interface SynthesizeRequestBody {
  prompt?: string;
  currentDesign?: DeviceDesign;
  dials?: VibeDialState;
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

const VALID_FORMS = new Set<FormFactorId>(["field", "desk", "dial", "tile"]);
const VALID_FINISHES = new Set<MaterialId>([
  "ceramic",
  "aluminum",
  "pla",
  "polycarbonate",
  "walnut",
]);
const VALID_DISPLAY_TECH = new Set<DisplayTech>(["oled", "eink", "ips"]);
const VALID_THEMES = new Set<DeviceDesign["display"]["theme"]>([
  "touchstone",
  "hearth",
  "chit",
  "beacon",
  "plinth",
  "loom",
  "lodestone",
  "chordling",
  "daybreak",
  "bloom",
  "whyfinder",
  "custom",
]);
const VALID_FILAMENTS = new Set<DeviceDesign["printFilament"]>([
  "PLA Matte",
  "PETG",
  "PETG + TPU Bumper",
]);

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
    if (cleanKey.startsWith("sk-ant-")) {
      return { provider: "anthropic", apiKey: cleanKey };
    }
    if (cleanKey.startsWith("AIza")) {
      return { provider: "gemini", apiKey: cleanKey };
    }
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

function buildCatalogPromptSummary(): string {
  return CATALOG_COMPONENTS.map(
    (c) =>
      `- ${c.id} (${c.category}, $${c.priceUsd.toFixed(2)}, ${c.dimensionsMm.w}x${c.dimensionsMm.d}x${c.dimensionsMm.h}mm, ${c.bus}${c.i2cAddresses ? `, I2C:${c.i2cAddresses.join("/")}` : ""})`
  ).join("\n");
}

function buildSystemPrompt(): string {
  return `You are Detent's industrial-design and embedded-hardware architect.
Turn the user's gadget idea into a buildable, bold, honest off-the-shelf hardware specification as strict JSON ONLY (no markdown prose outside the JSON object).

Creative & anti-generic rules:
- NEVER name anything "Side Quest" or "SQ-01".
- Do NOT default every device to a generic ceramic rectangle with an OLED and a knob! Embrace screenless ambient light totems (display.enabled: false), one-button thermal paper printers (features.hasThermalPaperSlot: true), NFC wooden-token docks (features.hasNfcLandingPad: true), off-grid LoRa radios with antennas (features.hasAntenna: true), oiled-walnut e-paper monoliths, and smoked-polycarbonate exposed-PCB instruments.

Use ONLY exact component IDs from this verified catalog:
${buildCatalogPromptSummary()}

Engineering rules:
- If using m5stack-dial, set displayId: null, encoderId: null, keysId: null, audioId: null (it integrates screen, encoder, buzzer, RFID).
- If using feather-esp32s3-tft, set displayId: null (it integrates a 240x135 color IPS + 3 buttons).
- If display.enabled is false (screenless object), set displayId: null.
- Never pair useMagnets: true with lsm303agr compass.
- Keep enclosure dimensions large enough to clear active components (width 76–150, depth 52–130, height 15–56, wall 2.0–3.2).

Return JSON matching this shape:
{
  "name": "Short 1-2 word original product name",
  "code": "XX–09",
  "categoryLabel": "UPPERCASE 2-3 WORD CATEGORY",
  "tagline": "One vivid sentence describing the physical object",
  "form": "field" | "desk" | "dial" | "tile",
  "finish": "ceramic" | "aluminum" | "pla" | "polycarbonate" | "walnut",
  "dimensions": { "width": 94, "depth": 94, "height": 34, "radius": 47, "wall": 2.8 },
  "sparkVibe": 1 | 2 | 3 | 4 | 5,
  "buildMode": "breakouts" | "custom-pcb",
  "display": {
    "enabled": false,
    "tech": "oled" | "eink" | "ips",
    "theme": "touchstone" | "hearth" | "chit" | "beacon" | "plinth" | "loom" | "lodestone" | "chordling" | "daybreak" | "bloom" | "whyfinder" | "custom",
    "resolution": [128, 64],
    "headline": "SHORT UPPERCASE",
    "subline": "SHORT SUBLINE",
    "accentHex": "#F5A65B"
  },
  "controls": {
    "hasEncoder": true,
    "encoderKnurled": true,
    "keyCount": 0 | 1 | 3 | 4,
    "keyLabels": [],
    "accentKeyIndex": 0
  },
  "modules": {
    "computeId": "feather-esp32s3",
    "displayId": null,
    "encoderId": "stemma-encoder",
    "keysId": null,
    "sensorIds": ["ntag215-pack", "neopixel-jewel"],
    "audioId": "max98357a-speaker",
    "batteryId": "lipo-1200",
    "useMagnets": false
  },
  "features": {
    "hasAntenna": false,
    "hasThermalPaperSlot": false,
    "hasNfcLandingPad": true,
    "hasAmbientLightMatrix": true,
    "ambientGlowHex": "#F5A65B"
  },
  "productBrief": {
    "moment": "The real-life moment where a phone fails",
    "ritual": "How a human interacts physically in the first 3 seconds",
    "antiFeatures": ["No screen — ambient only", "Zero phone app"],
    "capabilityIds": ["nfc-tokens", "i2s-voice", "ambient-glow"],
    "howItWorks": ["Plain-English explanation of how the modules work together"]
  },
  "firmwareStack": "CircuitPython 9",
  "printFilament": "PLA Matte" | "PETG" | "PETG + TPU Bumper",
  "printHoursEst": 3.2,
  "printGramsEst": 68,
  "honestLimits": ["1-3 honest hardware tradeoffs"]
}`;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function validComponentId(
  id: unknown,
  expectedCategory: string,
  fallback: string | null
): string | null {
  if (id === null) return null;
  if (typeof id !== "string") return fallback;
  const comp = COMPONENT_BY_ID[id];
  if (comp && comp.category === expectedCategory) return comp.id;
  return fallback;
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

function sanitizeLlmDesign(
  raw: Record<string, unknown>,
  fallback: DeviceDesign,
  prompt: string,
  provider: ResolvedProvider,
  dials?: VibeDialState
): DeviceDesign {
  const rawName =
    typeof raw.name === "string" && raw.name.trim().length > 0
      ? raw.name.trim().slice(0, 36)
      : fallback.name;
  const name = /side\s*quest/i.test(rawName) ? fallback.name : rawName;

  const rawCode =
    typeof raw.code === "string" && raw.code.trim().length > 0
      ? raw.code.trim().slice(0, 10)
      : fallback.code;
  const code = /^sq[-–]/i.test(rawCode) ? fallback.code : rawCode;

  const form =
    typeof raw.form === "string" && VALID_FORMS.has(raw.form as FormFactorId)
      ? (raw.form as FormFactorId)
      : fallback.form;
  const finish =
    typeof raw.finish === "string" && VALID_FINISHES.has(raw.finish as MaterialId)
      ? (raw.finish as MaterialId)
      : fallback.finish;

  const rawDims =
    raw.dimensions && typeof raw.dimensions === "object"
      ? (raw.dimensions as Record<string, unknown>)
      : {};
  const width = Math.round(clamp(rawDims.width, 72, 160, fallback.dimensions.width));
  const depth = Math.round(clamp(rawDims.depth, 48, 140, fallback.dimensions.depth));
  const height = Math.round(clamp(rawDims.height, 14, 58, fallback.dimensions.height));
  const maxR = Math.floor(Math.min(width, depth) / 2);
  const radius = Math.round(
    clamp(rawDims.radius, 2, maxR, Math.min(maxR, fallback.dimensions.radius))
  );
  const wall = Math.round(clamp(rawDims.wall, 1.8, 4.0, fallback.dimensions.wall) * 10) / 10;

  const rawDisplay =
    raw.display && typeof raw.display === "object"
      ? (raw.display as Record<string, unknown>)
      : {};
  const displayEnabled =
    typeof rawDisplay.enabled === "boolean" ? rawDisplay.enabled : fallback.display.enabled;

  const rawModules =
    raw.modules && typeof raw.modules === "object"
      ? (raw.modules as Record<string, unknown>)
      : {};
  const computeId =
    validComponentId(rawModules.computeId, "compute", fallback.modules.computeId) ??
    "feather-esp32s3";

  let displayId = displayEnabled
    ? validComponentId(rawModules.displayId, "display", fallback.modules.displayId)
    : null;
  let encoderId = validComponentId(rawModules.encoderId, "controls", fallback.modules.encoderId);
  let keysId = validComponentId(rawModules.keysId, "controls", fallback.modules.keysId);
  let audioId = validComponentId(rawModules.audioId, "audio", fallback.modules.audioId);
  const batteryId = validComponentId(rawModules.batteryId, "power", fallback.modules.batteryId);

  if (encoderId && encoderId !== "stemma-encoder" && encoderId !== "bourns-pec11r") {
    encoderId = fallback.modules.encoderId;
  }
  if (keysId && keysId !== "kailh-choc-keys") {
    keysId = null;
  }

  if (computeId === "m5stack-dial") {
    displayId = null;
    encoderId = null;
    keysId = null;
    audioId = null;
  } else if (computeId === "feather-esp32s3-tft") {
    displayId = null;
  }

  const rawSensors = Array.isArray(rawModules.sensorIds) ? rawModules.sensorIds : [];
  const sensorIds = Array.from(
    new Set(
      rawSensors
        .filter((id): id is string => typeof id === "string")
        .filter((id) => COMPONENT_BY_ID[id]?.category === "sensors")
    )
  ).slice(0, 4);

  const useMagnets =
    typeof rawModules.useMagnets === "boolean"
      ? rawModules.useMagnets && !sensorIds.includes("lsm303agr")
      : fallback.modules.useMagnets;

  const displayTech =
    typeof rawDisplay.tech === "string" && VALID_DISPLAY_TECH.has(rawDisplay.tech as DisplayTech)
      ? (rawDisplay.tech as DisplayTech)
      : fallback.display.tech;
  const displayTheme =
    typeof rawDisplay.theme === "string" &&
    VALID_THEMES.has(rawDisplay.theme as DeviceDesign["display"]["theme"])
      ? (rawDisplay.theme as DeviceDesign["display"]["theme"])
      : fallback.display.theme;

  const resArr = Array.isArray(rawDisplay.resolution) ? rawDisplay.resolution : null;
  const resolution: [number, number] =
    resArr && typeof resArr[0] === "number" && typeof resArr[1] === "number"
      ? [
          Math.round(clamp(resArr[0], 64, 480, fallback.display.resolution[0])),
          Math.round(clamp(resArr[1], 32, 320, fallback.display.resolution[1])),
        ]
      : fallback.display.resolution;

  const rawControls =
    raw.controls && typeof raw.controls === "object"
      ? (raw.controls as Record<string, unknown>)
      : {};
  const rawKeyCount = rawControls.keyCount;
  const keyCount: 0 | 1 | 3 | 4 =
    rawKeyCount === 0 || rawKeyCount === 1 || rawKeyCount === 3 || rawKeyCount === 4
      ? rawKeyCount
      : keysId
      ? 3
      : 0;
  const keyLabels = Array.isArray(rawControls.keyLabels)
    ? rawControls.keyLabels
        .filter((l): l is string => typeof l === "string" && l.trim().length > 0)
        .map((l) => l.trim().toUpperCase().slice(0, 8))
        .slice(0, keyCount)
    : fallback.controls.keyLabels.slice(0, keyCount);

  const rawFeatures =
    raw.features && typeof raw.features === "object"
      ? (raw.features as Record<string, unknown>)
      : null;
  const features: DistinctiveHardwareFeatures | undefined = rawFeatures
    ? {
        hasAntenna:
          typeof rawFeatures.hasAntenna === "boolean"
            ? rawFeatures.hasAntenna
            : fallback.features?.hasAntenna,
        hasThermalPaperSlot:
          typeof rawFeatures.hasThermalPaperSlot === "boolean"
            ? rawFeatures.hasThermalPaperSlot
            : fallback.features?.hasThermalPaperSlot,
        hasNfcLandingPad:
          typeof rawFeatures.hasNfcLandingPad === "boolean"
            ? rawFeatures.hasNfcLandingPad
            : fallback.features?.hasNfcLandingPad,
        hasAmbientLightMatrix:
          typeof rawFeatures.hasAmbientLightMatrix === "boolean"
            ? rawFeatures.hasAmbientLightMatrix
            : fallback.features?.hasAmbientLightMatrix,
        ambientGlowHex:
          typeof rawFeatures.ambientGlowHex === "string" &&
          /^#[0-9a-fA-F]{6}$/.test(rawFeatures.ambientGlowHex)
            ? rawFeatures.ambientGlowHex
            : fallback.features?.ambientGlowHex,
      }
    : fallback.features;

  const sparkVibe = Math.round(
    clamp(raw.sparkVibe, 1, 5, fallback.sparkVibe)
  ) as SparkVibeLevel;

  const printFilament =
    typeof raw.printFilament === "string" &&
    VALID_FILAMENTS.has(raw.printFilament as DeviceDesign["printFilament"])
      ? (raw.printFilament as DeviceDesign["printFilament"])
      : fallback.printFilament;

  const honestLimits = Array.isArray(raw.honestLimits)
    ? raw.honestLimits
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 4)
    : fallback.honestLimits;

  let sanitized: DeviceDesign = {
    id:
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || fallback.id,
    code,
    name,
    categoryLabel:
      typeof raw.categoryLabel === "string" && raw.categoryLabel.trim().length > 0
        ? raw.categoryLabel.trim().toUpperCase().slice(0, 28)
        : fallback.categoryLabel,
    tagline:
      typeof raw.tagline === "string" && raw.tagline.trim().length > 0
        ? raw.tagline.trim().slice(0, 160)
        : fallback.tagline,
    prompt,
    form,
    finish,
    dimensions: { width, depth, height, radius, wall },
    sparkVibe,
    buildMode: raw.buildMode === "custom-pcb" ? "custom-pcb" : "breakouts",
    display: {
      enabled: displayEnabled,
      tech: displayTech,
      theme: displayTheme,
      resolution,
      headline:
        typeof rawDisplay.headline === "string" && rawDisplay.headline.trim().length > 0
          ? rawDisplay.headline.trim().toUpperCase().slice(0, 20)
          : fallback.display.headline,
      subline:
        typeof rawDisplay.subline === "string" && rawDisplay.subline.trim().length > 0
          ? rawDisplay.subline.trim().toUpperCase().slice(0, 24)
          : fallback.display.subline,
      accentHex:
        typeof rawDisplay.accentHex === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(rawDisplay.accentHex)
          ? rawDisplay.accentHex
          : fallback.display.accentHex,
    },
    controls: {
      hasEncoder:
        typeof rawControls.hasEncoder === "boolean"
          ? rawControls.hasEncoder
          : Boolean(encoderId) || computeId === "m5stack-dial",
      encoderKnurled:
        typeof rawControls.encoderKnurled === "boolean" ? rawControls.encoderKnurled : true,
      keyCount,
      keyLabels,
      accentKeyIndex: Math.min(
        Math.max(0, keyCount - 1),
        Math.round(clamp(rawControls.accentKeyIndex, 0, 3, Math.max(0, keyCount - 1)))
      ),
    },
    modules: {
      computeId,
      displayId,
      encoderId,
      keysId,
      sensorIds,
      audioId,
      batteryId,
      useMagnets,
    },
    features:
      !displayEnabled &&
      features &&
      features.ambientGlowHex &&
      !features.hasThermalPaperSlot &&
      !features.hasNfcLandingPad
        ? { ...features, hasAmbientLightMatrix: true }
        : features,
    silkscreenTop: `${code} // ${name.toUpperCase()}`,
    firmwareStack:
      typeof raw.firmwareStack === "string" && raw.firmwareStack.trim().length > 0
        ? raw.firmwareStack.trim().slice(0, 64)
        : fallback.firmwareStack,
    firmwareSnippet:
      typeof raw.firmwareSnippet === "string" && raw.firmwareSnippet.trim().length > 20
        ? raw.firmwareSnippet.trim()
        : "",
    printFilament,
    printHoursEst:
      Math.round(clamp(raw.printHoursEst, 1.0, 12.0, fallback.printHoursEst) * 10) / 10,
    printGramsEst: Math.round(clamp(raw.printGramsEst, 20, 260, fallback.printGramsEst)),
    honestLimits: honestLimits.length > 0 ? honestLimits : fallback.honestLimits,
    kidSafe: Boolean(dials?.kidSafe),
    synthesizedBy: provider,
  };

  // Merge optional LLM productBrief while guaranteeing rich live shoppingSlots
  const rawBrief =
    raw.productBrief && typeof raw.productBrief === "object"
      ? (raw.productBrief as Record<string, unknown>)
      : null;

  const briefCaps = Array.isArray(rawBrief?.capabilityIds)
    ? Array.from(
        new Set(
          rawBrief.capabilityIds.filter(
            (id): id is string => typeof id === "string" && Boolean(CAPABILITY_BY_ID[id])
          )
        )
      ).slice(0, 5)
    : undefined;

  sanitized.productBrief = ensureProductBrief(sanitized, {
    moment:
      typeof rawBrief?.moment === "string" && rawBrief.moment.trim().length > 0
        ? rawBrief.moment.trim().slice(0, 200)
        : undefined,
    ritual:
      typeof rawBrief?.ritual === "string" && rawBrief.ritual.trim().length > 0
        ? rawBrief.ritual.trim().slice(0, 240)
        : undefined,
    antiFeatures: Array.isArray(rawBrief?.antiFeatures)
      ? rawBrief.antiFeatures
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim())
          .slice(0, 5)
      : undefined,
    capabilityIds: briefCaps && briefCaps.length > 0 ? briefCaps : undefined,
    howItWorks: Array.isArray(rawBrief?.howItWorks)
      ? rawBrief.howItWorks
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim())
          .slice(0, 4)
      : undefined,
    shoppingSlots: buildShoppingSlotsForDesign(
      sanitized,
      briefCaps && briefCaps.length > 0
        ? briefCaps
        : fallback.productBrief?.capabilityIds ?? []
    ),
  });

  if (dials?.kidSafe) {
    sanitized = applyKidSafeMode(sanitized, true);
  }
  if (!sanitized.firmwareSnippet) {
    sanitized.firmwareSnippet = generateFirmwareForDesign(sanitized);
  }

  return sanitized;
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
          temperature: 0.55,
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
          max_tokens: 1500,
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
          temperature: 0.55,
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

export async function POST(request: Request) {
  let body: SynthesizeRequestBody = {};
  try {
    body = (await request.json()) as SynthesizeRequestBody;
  } catch {
    body = {};
  }

  const prompt = (body.prompt ?? "").trim();
  const baseDesign = body.currentDesign ?? DEFAULT_DESIGN;
  const localFallback = synthesizeLocalDesign(
    prompt || baseDesign.prompt,
    baseDesign,
    body.dials
  );

  const auth = resolveProviderAndKey(
    body.provider,
    body.apiKey,
    body.ollamaUrl,
    body.ollamaModel,
    isLocalhostRequest(request)
  );
  if (!auth) {
    return NextResponse.json({
      design: localFallback,
      mode: "local",
      note: "Synthesized locally with Detent's verified hardware catalog (add an API key or run local Ollama for live LLM synthesis).",
    });
  }

  try {
    const dialContext = body.dials
      ? `\nUser Vibe Dials: place=${body.dials.place}, feel=${body.dials.feel}, depth=${body.dials.depth}, radio=${body.dials.radio}, kidSafe=${body.dials.kidSafe}.`
      : "";
    const userPrompt = `Design request: ${prompt || baseDesign.prompt}${dialContext}\nCurrent reference device: ${baseDesign.name} (${baseDesign.form}, ${baseDesign.finish}).`;

    const rawText = await callUpstreamLlm(
      auth.provider,
      auth.apiKey,
      buildSystemPrompt(),
      userPrompt,
      { baseUrl: auth.baseUrl, model: auth.model }
    );
    const parsed = extractJsonObject(rawText);
    if (!parsed) {
      throw new Error("Malformed JSON returned by upstream model");
    }

    const design = sanitizeLlmDesign(
      parsed,
      localFallback,
      prompt || baseDesign.prompt,
      auth.provider,
      body.dials
    );

    return NextResponse.json({
      design,
      mode: auth.provider,
      note: `Synthesized via ${auth.provider} and validated against Detent's component catalog.`,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Upstream provider unavailable";
    return NextResponse.json({
      design: localFallback,
      mode: "local",
      note: `Cloud synthesis fell back to local hardware engine (${reason}).`,
    });
  }
}
