import { NextResponse } from "next/server";
import {
  getCommunityObjectById,
  hideCommunityObject,
  isCommunityStorageConfigured,
} from "@/lib/db/communityStore";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isCommunityStorageConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Community storage not configured." },
      { status: 404 }
    );
  }

  const { id } = await context.params;
  try {
    const record = await getCommunityObjectById(id);
    if (!record) {
      return NextResponse.json(
        { ok: false, error: "Object not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { ok: true, object: record },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to load object." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminToken = process.env.MAKEABLE_ADMIN_TOKEN?.trim();
  const authHeader = request.headers.get("authorization")?.trim() ?? "";
  if (!adminToken || authHeader !== `Bearer ${adminToken}`) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const hidden = await hideCommunityObject(id);
  if (!hidden) {
    return NextResponse.json(
      { ok: false, error: "Object not found." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, id, hidden: true });
}
