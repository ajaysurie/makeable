import { NextResponse } from "next/server";
import {
  adjustCommunityObjectHearts,
  isCommunityStorageConfigured,
} from "@/lib/db/communityStore";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isCommunityStorageConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Community storage not configured." },
      { status: 503 }
    );
  }

  let delta: 1 | -1 = 1;
  try {
    const body = (await request.json()) as { delta?: unknown };
    if (body.delta === -1) delta = -1;
  } catch {
    delta = 1;
  }

  const { id } = await context.params;
  try {
    const updated = await adjustCommunityObjectHearts(id, delta);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Object not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, ...updated });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to update hearts." },
      { status: 500 }
    );
  }
}
