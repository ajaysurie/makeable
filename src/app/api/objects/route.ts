import { NextResponse } from "next/server";
import {
  isCommunityStorageConfigured,
  listCommunityObjects,
  publishCommunityObject,
  validateAndNormalizeCommunityDesign,
} from "@/lib/db/communityStore";
import { isLocalhostRequest } from "@/lib/llm/localSubCli";
import { checkServerAiRateLimit } from "@/lib/llm/rateLimit";

export async function GET(request: Request) {
  if (!isCommunityStorageConfigured()) {
    return NextResponse.json(
      { storageConfigured: false, objects: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const limitParam = Number.parseInt(searchParams.get("limit") ?? "60", 10);
    const objects = await listCommunityObjects(
      Number.isFinite(limitParam) ? limitParam : 60
    );
    return NextResponse.json(
      { storageConfigured: true, objects },
      {
        headers: {
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    return NextResponse.json(
      { storageConfigured: true, objects: [], error: message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!isCommunityStorageConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        storageConfigured: false,
        error: "Community storage is not configured on this instance.",
      },
      { status: 503 }
    );
  }

  // Anti-spam publish throttle (uses scope "publish")
  const rl = await checkServerAiRateLimit(request, {
    isServerFunded: true,
    isLocalhost: isLocalhostRequest(request),
    scope: "publish",
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Daily publish limit reached for today — try again tomorrow.",
      },
      { status: 429 }
    );
  }

  let body: { design?: unknown; creatorName?: unknown } = {};
  try {
    body = (await request.json()) as { design?: unknown; creatorName?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const validated = validateAndNormalizeCommunityDesign(
    body.design,
    body.creatorName
  );
  if (!validated.ok) {
    return NextResponse.json(
      { ok: false, error: validated.error },
      { status: 400 }
    );
  }

  try {
    const record = await publishCommunityObject(
      validated.design,
      validated.creatorName,
      validated.world
    );
    return NextResponse.json(
      {
        ok: true,
        id: record.id,
        sharePath: `/o/${record.id}`,
        object: record,
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to publish object.";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500 }
    );
  }
}
