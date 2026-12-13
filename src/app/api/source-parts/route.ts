import { NextResponse } from "next/server";
import {
  ALL_LIVE_VENDORS,
  searchLiveVendors,
} from "@/lib/sourcing/liveVendorSearch";
import type { LiveVendorId } from "@/types/sourcing";

export const dynamic = "force-dynamic";

const VALID_VENDORS = new Set<string>(ALL_LIVE_VENDORS);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();

  if (!query) {
    return NextResponse.json(
      { error: "Missing required query parameter 'q'." },
      { status: 400 }
    );
  }

  const vendorParam = (searchParams.get("vendor") ?? "").trim().toLowerCase();
  let vendors: LiveVendorId[] | undefined;
  if (vendorParam && vendorParam !== "all" && vendorParam !== "any") {
    const parsed = vendorParam
      .split(",")
      .map((v) => v.trim())
      .filter((v): v is LiveVendorId => VALID_VENDORS.has(v));
    if (parsed.length === 0) {
      return NextResponse.json(
        {
          error: `Invalid vendor '${vendorParam}'. Expected one of: ${ALL_LIVE_VENDORS.join(", ")}.`,
        },
        { status: 400 }
      );
    }
    vendors = parsed;
  }

  const inStockParam = (searchParams.get("inStock") ?? "").trim().toLowerCase();
  const inStockOnly = inStockParam === "true" || inStockParam === "1";

  const limitParam = Number.parseInt(searchParams.get("limit") ?? "", 10);
  const limitPerVendor =
    Number.isFinite(limitParam) && limitParam > 0
      ? Math.min(12, Math.max(1, limitParam))
      : 6;

  try {
    const { results, vendorStatus } = await searchLiveVendors(query, {
      vendors,
      limitPerVendor,
      inStockOnly,
    });

    return NextResponse.json({
      query,
      fetchedAt: new Date().toISOString(),
      vendorsQueried: vendors ?? ALL_LIVE_VENDORS,
      results,
      vendorStatus,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Live vendor search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
