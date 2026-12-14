import { NextResponse } from "next/server";
import { getModelChain, resolveProviderAndKey } from "@/lib/llm/frontierClient";
import { isLocalhostRequest } from "@/lib/llm/localSubCli";
import { peekServerAiRateLimit } from "@/lib/llm/rateLimit";

export async function GET(request: Request) {
  const localReq = isLocalhostRequest(request);
  const detected = resolveProviderAndKey("auto", undefined, {
    allowLocalCli: false,
  });

  const rl = await peekServerAiRateLimit(request, {
    isServerFunded: Boolean(detected?.isServerFunded),
    isLocalhost: localReq,
    scope: "ai",
  });

  const model = detected ? getModelChain(detected.provider, detected.model)[0] ?? null : null;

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
