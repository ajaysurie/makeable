import { NextResponse } from "next/server";
import { ALL_LIVE_VENDORS } from "@/lib/sourcing/liveVendorSearch";
import { runLiveShopAgent } from "@/lib/sourcing/shopAgent";
import type { DeviceDesign } from "@/types/hardware";
import type { LiveVendorId } from "@/types/sourcing";

export const dynamic = "force-dynamic";

const VALID_VENDORS = new Set<string>(ALL_LIVE_VENDORS);

interface ShopBomRequestBody {
  design?: DeviceDesign;
  preferredVendors?: string[];
  ownedTitles?: string[];
}

export async function POST(request: Request) {
  let body: ShopBomRequestBody;
  try {
    body = (await request.json()) as ShopBomRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!body?.design || typeof body.design !== "object") {
    return NextResponse.json(
      { error: "Missing required 'design' object in request body." },
      { status: 400 }
    );
  }

  const preferredVendors = Array.isArray(body.preferredVendors)
    ? body.preferredVendors.filter(
        (v): v is LiveVendorId =>
          typeof v === "string" && VALID_VENDORS.has(v.toLowerCase())
      )
    : undefined;

  const ownedTitles = Array.isArray(body.ownedTitles)
    ? body.ownedTitles.filter(
        (t): t is string => typeof t === "string" && t.trim().length > 0
      )
    : undefined;

  try {
    const shopResult = await runLiveShopAgent(body.design, {
      preferredVendors,
      ownedTitles,
    });
    return NextResponse.json(shopResult);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Live BOM shopping failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
