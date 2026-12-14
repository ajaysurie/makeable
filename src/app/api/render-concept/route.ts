import { NextResponse } from "next/server";
import type {
  ByokSettings,
  DeviceDesign,
  RenderStudioSettings,
} from "@/types/hardware";
import {
  getImageModelChain,
  resolveProviderAndKey,
} from "@/lib/llm/frontierClient";
import { isLocalhostRequest } from "@/lib/llm/localSubCli";
import { checkServerAiRateLimit } from "@/lib/llm/rateLimit";

interface RenderConceptBody {
  design?: DeviceDesign;
  treatment?: RenderStudioSettings["treatment"];
  aspect?: RenderStudioSettings["aspect"];
  provider?: ByokSettings["provider"];
  apiKey?: string;
}

const FINISH_DESCRIPTION: Record<DeviceDesign["finish"], string> = {
  ceramic: "warm matte off-white bead-blasted ceramic shell",
  aluminum: "precision CNC-machined bead-blasted silver anodized aluminum housing",
  pla: "fine matte chalk-white 3D-printed architectural PLA enclosure",
  polycarbonate:
    "frosted smoke-translucent polycarbonate shell subtly revealing dark matte PCB and brass heat-set inserts inside",
  walnut: "hand-oiled dark American walnut wood enclosure with crisp chamfered edges",
};

const TREATMENT_SCENE: Record<RenderStudioSettings["treatment"], string> = {
  catalog:
    "clean Dieter Rams / Teenage Engineering studio catalog shot on warm bone-white seamless paper with soft architectural shadow",
  desk:
    "natural daylight editorial photograph resting on an oak workbench beside a linen notebook and brass calipers",
  translucent:
    "dramatic industrial design studio macro lighting highlighting internal dark PCB traces, brass screws, and soft internal glow",
  assembly:
    "isometric exploded hardware studio photography showing top bezel, PCB assembly, battery, and bottom shell floating neatly apart",
};

function mapSize(
  aspect: RenderStudioSettings["aspect"]
): "1024x1024" | "1024x1536" | "1536x1024" {
  if (aspect === "4:5") return "1024x1536";
  if (aspect === "16:9") return "1536x1024";
  return "1024x1024";
}

function buildRenderPrompt(
  design: DeviceDesign,
  treatment: RenderStudioSettings["treatment"]
): string {
  const formText =
    design.form === "lantern"
      ? "tall fluted translucent opal light lantern resting on a turned pedestal with a knurled satin-brass collar"
      : design.form === "gauge"
      ? "upright circular analog needle dial instrument with a satin-brass bezel, archival cream printed scale, and beveled vermilion pointer"
      : design.form === "wand"
      ? "ergonomic handheld optical baton wand with a chamfered oblique twin-lens nose and recessed vermilion thumb trigger"
      : design.form === "tray"
      ? "ultra-low circular concave ceramic landing dish with a recessed center infrared eye and glowing inner rim halo"
      : design.form === "dial"
      ? "compact circular desktop rotary dial instrument"
      : design.form === "desk"
      ? "angled sculptural desktop wedge monolith"
      : design.form === "tile"
      ? "ultra-slim square wall-mounted magnetic tile"
      : "pocket-sized rectangular field handheld instrument";

  const displayText = !design.display.enabled
    ? "a completely screenless architectural silhouette communicating through physical light, motion, or sound"
    : design.display.tech === "eink"
    ? `glare-free matte grayscale e-paper screen displaying "${design.display.headline}"`
    : design.display.tech === "ips"
    ? `crisp recessed color IPS screen displaying "${design.display.headline}"`
    : `razor-sharp monochrome high-contrast OLED screen displaying "${design.display.headline}"`;

  const controlsParts: string[] = [];
  if (design.controls.hasEncoder) {
    controlsParts.push(
      design.controls.encoderKnurled
        ? "a machined knurled metal rotary dial knob"
        : "a minimal matte rotary dial"
    );
  }
  if (design.controls.keyCount > 0) {
    controlsParts.push(
      `${design.controls.keyCount} low-profile matte mechanical keycaps with one vermilion-orange accent key`
    );
  }

  return [
    `Industrial design product photography of "${design.name}" (${design.code}), a ${formText}`,
    `measuring ${design.dimensions.width}mm by ${design.dimensions.depth}mm by ${design.dimensions.height}mm.`,
    `Crafted in a ${FINISH_DESCRIPTION[design.finish]}.`,
    `Features a ${displayText}${controlsParts.length > 0 ? `, plus ${controlsParts.join(" and ")}` : ""}.`,
    `Setting: ${TREATMENT_SCENE[treatment]}.`,
    "Ultra-crisp 85mm studio lens, tactile material realism, subtle silkscreen legend, zero watermarks, zero floating text overlays.",
  ].join(" ");
}

function extractGatewayImageUrl(data: Record<string, unknown>): string | null {
  // Format 1: OpenAI /images/generations -> { data: [{ b64_json | url }] }
  if (Array.isArray(data.data)) {
    const first = data.data[0] as { b64_json?: string; url?: string } | undefined;
    if (first?.b64_json) return `data:image/png;base64,${first.b64_json}`;
    if (first?.url) return first.url;
  }

  // Format 2: Vercel AI Gateway / OpenRouter multimodal chat completions -> choices[0].message.images[]
  if (Array.isArray(data.choices)) {
    const msg = (data.choices[0] as { message?: Record<string, unknown> } | undefined)?.message;
    if (msg && Array.isArray(msg.images)) {
      for (const img of msg.images as Array<Record<string, unknown>>) {
        const imageUrlObj = img?.image_url as { url?: string } | undefined;
        if (typeof imageUrlObj?.url === "string" && imageUrlObj.url.length > 0) {
          return imageUrlObj.url;
        }
        if (typeof img?.url === "string" && img.url.length > 0) {
          return img.url;
        }
        if (typeof img?.b64_json === "string" && img.b64_json.length > 0) {
          return `data:image/png;base64,${img.b64_json}`;
        }
      }
    }
    if (msg && Array.isArray(msg.content)) {
      for (const part of msg.content as Array<Record<string, unknown>>) {
        const imageUrlObj = part?.image_url as { url?: string } | undefined;
        if (typeof imageUrlObj?.url === "string" && imageUrlObj.url.length > 0) {
          return imageUrlObj.url;
        }
      }
    }
  }
  return null;
}

async function generateViaGatewayOrOpenRouter(
  provider: "gateway" | "openrouter",
  apiKey: string,
  prompt: string,
  aspect: RenderStudioSettings["aspect"],
  signal: AbortSignal
): Promise<{ imageUrl: string; modelUsed: string } | null> {
  const baseUrl =
    provider === "gateway"
      ? (
          process.env.AI_GATEWAY_BASE_URL?.trim() || "https://ai-gateway.vercel.sh/v1"
        ).replace(/\/$/, "")
      : (
          process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1"
        ).replace(/\/$/, "");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://makeable.ajaysurie.com";
    headers["X-Title"] = "Makeable";
  }

  const models = getImageModelChain(provider);
  for (const model of models) {
    try {
      const isDedicatedImageEndpoint =
        provider === "gateway" &&
        (/^openai\/gpt-image|^openai\/dall-e|^bfl\/|^black-forest-labs\//i.test(model));

      const res = isDedicatedImageEndpoint
        ? await fetch(`${baseUrl}/images/generations`, {
            method: "POST",
            headers,
            signal,
            body: JSON.stringify({
              model,
              prompt,
              size: mapSize(aspect),
            }),
          })
        : await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers,
            signal,
            body: JSON.stringify({
              model,
              modalities: ["image", "text"],
              messages: [{ role: "user", content: prompt }],
            }),
          });

      if (!res.ok) continue;
      const data = (await res.json()) as Record<string, unknown>;
      const imageUrl = extractGatewayImageUrl(data);
      if (imageUrl) {
        return { imageUrl, modelUsed: model };
      }
    } catch {
      // Try next fallback model
    }
  }
  return null;
}

async function generateViaGemini(
  apiKey: string,
  prompt: string,
  signal: AbortSignal
): Promise<{ imageUrl: string; modelUsed: string } | null> {
  const gemBase = (
    process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com"
  ).replace(/\/$/, "");

  const models = getImageModelChain("gemini");
  for (const model of models) {
    try {
      const url = `${gemBase}/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
          },
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }>;
          };
        }>;
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        const inline = part.inlineData ?? part.inline_data;
        const b64 = inline?.data;
        if (b64) {
          const mime =
            part.inlineData?.mimeType ?? part.inline_data?.mime_type ?? "image/png";
          return { imageUrl: `data:${mime};base64,${b64}`, modelUsed: model };
        }
      }
    } catch {
      // Try next Gemini image model
    }
  }
  return null;
}

async function generateViaOpenAi(
  apiKey: string,
  prompt: string,
  aspect: RenderStudioSettings["aspect"],
  signal: AbortSignal
): Promise<{ imageUrl: string; modelUsed: string } | null> {
  const baseUrl = (
    process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/$/, "");

  const models = getImageModelChain("openai");
  for (const model of models) {
    try {
      const isDalle = model.startsWith("dall-e");
      const size = isDalle
        ? aspect === "4:5"
          ? "1024x1792"
          : aspect === "16:9"
          ? "1792x1024"
          : "1024x1024"
        : mapSize(aspect);

      const res = await fetch(`${baseUrl}/images/generations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
        body: JSON.stringify(
          isDalle
            ? { model, prompt, size, response_format: "b64_json" }
            : { model, prompt, size, quality: "medium" }
        ),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as Record<string, unknown>;
      const imageUrl = extractGatewayImageUrl(data);
      if (imageUrl) {
        return { imageUrl, modelUsed: model };
      }
    } catch {
      // Try next fallback model
    }
  }
  return null;
}

export async function POST(request: Request) {
  let body: RenderConceptBody = {};
  try {
    body = (await request.json()) as RenderConceptBody;
  } catch {
    body = {};
  }

  const auth = resolveProviderAndKey(body.provider, body.apiKey, {
    allowLocalCli: false,
  });
  const imageCapable =
    auth &&
    (auth.provider === "gateway" ||
      auth.provider === "openrouter" ||
      auth.provider === "gemini" ||
      auth.provider === "openai");

  if (!imageCapable) {
    return NextResponse.json({
      available: false,
      isConceptArt: true,
      message:
        "No image-capable AI key configured — use high-res 2x WebGL Studio Capture directly, or add an AI Gateway / Gemini / OpenAI key.",
    });
  }

  const rl = await checkServerAiRateLimit(request, {
    isServerFunded: auth.isServerFunded,
    isLocalhost: isLocalhostRequest(request),
    scope: "ai",
  });
  if (!rl.allowed) {
    return NextResponse.json({
      available: false,
      isConceptArt: true,
      rateLimited: true,
      remaining: 0,
      limit: rl.limit,
      message:
        "Daily free AI limit reached — use high-res 2x WebGL Studio Capture or add your own API key in the top bar.",
    });
  }

  if (!body.design) {
    return NextResponse.json(
      {
        available: false,
        isConceptArt: true,
        message: "Missing device design payload for studio render.",
      },
      { status: 400 }
    );
  }

  const treatment: RenderStudioSettings["treatment"] = body.treatment ?? "catalog";
  const aspect: RenderStudioSettings["aspect"] = body.aspect ?? "1:1";
  const prompt = buildRenderPrompt(body.design, treatment);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 40000);

  try {
    let result: { imageUrl: string; modelUsed: string } | null = null;
    if (auth.provider === "gateway" || auth.provider === "openrouter") {
      result = await generateViaGatewayOrOpenRouter(
        auth.provider,
        auth.apiKey,
        prompt,
        aspect,
        controller.signal
      );
    } else if (auth.provider === "gemini") {
      result = await generateViaGemini(auth.apiKey, prompt, controller.signal);
    } else if (auth.provider === "openai") {
      result = await generateViaOpenAi(
        auth.apiKey,
        prompt,
        aspect,
        controller.signal
      );
    }

    if (!result) {
      return NextResponse.json({
        available: false,
        isConceptArt: true,
        remaining: rl.remaining,
        limit: rl.limit,
        message:
          "Image generation did not return an image on this key — use high-res 2x WebGL Studio Capture directly.",
      });
    }

    return NextResponse.json({
      available: true,
      isConceptArt: true,
      imageUrl: result.imageUrl,
      modelUsed: result.modelUsed,
      remaining: rl.remaining,
      limit: rl.limit,
      promptUsed: prompt,
      note: `Concept art render via ${result.modelUsed} (illustrative — use 3D CAD export for fabrication).`,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Image request failed";
    return NextResponse.json({
      available: false,
      isConceptArt: true,
      message: `Studio concept render unavailable (${reason}) — use high-res 2x WebGL Studio Capture directly.`,
    });
  } finally {
    clearTimeout(timeout);
  }
}
