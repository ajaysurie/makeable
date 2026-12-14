import { NextResponse } from "next/server";
import { getModelChain, type FrontierProvider } from "@/lib/llm/frontierClient";
import { isLocalhostRequest } from "@/lib/llm/localSubCli";
import { peekServerAiRateLimit } from "@/lib/llm/rateLimit";

function detectServerProvider(): {
  provider: FrontierProvider;
  isServerFunded: boolean;
} | null {
  if (process.env.OPENAI_API_KEY?.trim()) {
    return { provider: "openai", isServerFunded: true };
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) {
    return { provider: "anthropic", isServerFunded: true };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return { provider: "gemini", isServerFunded: true };
  }
  if (process.env.OLLAMA_BASE_URL?.trim() || process.env.OLLAMA_MODEL?.trim()) {
    return { provider: "ollama", isServerFunded: false };
  }
  return null;
}

export async function GET(request: Request) {
  const localReq = isLocalhostRequest(request);
  const detected = detectServerProvider();

  const rl = await peekServerAiRateLimit(request, {
    isServerFunded: Boolean(detected?.isServerFunded),
    isLocalhost: localReq,
    scope: "ai",
  });

  const model = detected ? getModelChain(detected.provider)[0] ?? null : null;

  return NextResponse.json(
    {
      serverKeyConfigured: Boolean(detected),
      provider: detected?.provider ?? null,
      model,
      limit: rl.limit,
      remaining: detected ? rl.remaining : 0,
      resetAt: rl.resetAtIso,
      isLocalhost: localReq,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
