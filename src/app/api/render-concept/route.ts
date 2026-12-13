import { NextResponse } from "next/server";
import type {
  ByokSettings,
  DeviceDesign,
  RenderStudioSettings,
} from "@/types/hardware";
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
  polycarbonate: "frosted smoke-translucent polycarbonate shell subtly revealing dark matte PCB and brass heat-set inserts inside",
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

function resolveOpenAiKey(
  provider: ByokSettings["provider"] | undefined,
  apiKey: string | undefined
): { key: string; isServerFunded: boolean } | null {
  const cleanKey = apiKey?.trim() ?? "";
  if (provider && provider !== "auto" && provider !== "openai") {
    return null;
  }
  if (cleanKey && !cleanKey.startsWith("sk-ant-") && !cleanKey.startsWith("AIza")) {
    return { key: cleanKey, isServerFunded: false };
  }
  const envKey = process.env.OPENAI_API_KEY?.trim();
  return envKey ? { key: envKey, isServerFunded: true } : null;
}

function mapSize(aspect: RenderStudioSettings["aspect"]): "1024x1024" | "1024x1536" | "1536x1024" {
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

export async function POST(request: Request) {
  let body: RenderConceptBody = {};
  try {
    body = (await request.json()) as RenderConceptBody;
  } catch {
    body = {};
  }

  const auth = resolveOpenAiKey(body.provider, body.apiKey);
  if (!auth) {
    return NextResponse.json({
      available: false,
      isConceptArt: true,
      message:
        "No image API key configured — use high-res 2x WebGL Studio Capture directly.",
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
      message:
        "Daily free AI render limit reached — use high-res 2x WebGL Studio Capture or add your own OpenAI key in Studio.",
    });
  }

  const openAiKey = auth.key;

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
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt,
        size: mapSize(aspect),
        quality: "medium",
      }),
    });

    if (!res.ok) {
      // Fallback to dall-e-3 if gpt-image-1 is not enabled on the user's key
      const fallbackSize =
        aspect === "4:5"
          ? "1024x1792"
          : aspect === "16:9"
          ? "1792x1024"
          : "1024x1024";

      const fallbackRes = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: "dall-e-3",
          prompt,
          size: fallbackSize,
          response_format: "b64_json",
        }),
      });

      if (!fallbackRes.ok) {
        return NextResponse.json({
          available: false,
          isConceptArt: true,
          message: `OpenAI image generation returned HTTP ${fallbackRes.status} — use 2x WebGL Studio Capture instead.`,
        });
      }

      const fbData = (await fallbackRes.json()) as {
        data?: Array<{ b64_json?: string; url?: string }>;
      };
      const first = fbData.data?.[0];
      const imageUrl = first?.b64_json
        ? `data:image/png;base64,${first.b64_json}`
        : first?.url;

      if (!imageUrl) {
        return NextResponse.json({
          available: false,
          isConceptArt: true,
          message: "Image provider returned an empty image — use 2x WebGL Studio Capture directly.",
        });
      }

      return NextResponse.json({
        available: true,
        isConceptArt: true,
        imageUrl,
        promptUsed: prompt,
        note: "Concept art render (not a CAD-exact engineering drawing).",
      });
    }

    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string; url?: string }>;
    };
    const first = data.data?.[0];
    const imageUrl = first?.b64_json
      ? `data:image/png;base64,${first.b64_json}`
      : first?.url;

    if (!imageUrl) {
      return NextResponse.json({
        available: false,
        isConceptArt: true,
        message: "No image returned — use high-res 2x WebGL Studio Capture directly.",
      });
    }

    return NextResponse.json({
      available: true,
      isConceptArt: true,
      imageUrl,
      promptUsed: prompt,
      note: "Concept art render (labeled illustrative — use 3D CAD export for fabrication).",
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
