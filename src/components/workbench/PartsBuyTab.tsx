"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShoppingCart,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { BomAnalysis, DeviceDesign } from "@/types/hardware";
import type {
  LiveShopResponse,
  LiveVendorProduct,
  ShoppedSlotResult,
} from "@/types/sourcing";
import { FIRST_TIMER_TOOLKIT } from "@/data/components";
import { generateBomCsv } from "@/lib/hardware/bomEngine";

export interface PartsBuyTabProps {
  design: DeviceDesign;
  analysis: BomAnalysis;
  ownedIds: string[];
  onToggleOwned: (componentId: string) => void;
  drawerItems: string[];
  onToggleDrawerItem: (title: string) => void;
  hoveredPartId: string | null;
  selectedPartId: string | null;
  onHoverPart: (meshPartId: string | null) => void;
  onSelectPart: (meshPartId: string | null) => void;
}

const VENDOR_BADGE_STYLE: Record<string, string> = {
  adafruit: "bg-[#232421] text-[#FCFBF8]",
  m5stack: "bg-[#1A4B8C] text-white",
  pimoroni: "bg-[#8A2BE2]/15 text-[#5E1A9E]",
  lilygo: "bg-[#347252]/15 text-[#225138]",
};

function buildLiveCsv(
  design: DeviceDesign,
  slots: ShoppedSlotResult[],
  swappedMap: Record<string, LiveVendorProduct>,
  drawerSet: Set<string>,
): string {
  const header = [
    "Slot",
    "Role",
    "Vendor",
    "Part Title",
    "SKU",
    "Qty",
    "Live Price USD",
    "Stock Status",
    "In My Drawer",
    "URL",
    "Why",
  ].join(",");
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = slots.map((slot) => {
    const prod = swappedMap[slot.slotId] ?? slot.selected;
    const owned = prod ? drawerSet.has(prod.title) : false;
    return [
      esc(slot.slotId),
      esc(slot.role),
      esc(prod?.vendorName ?? "Unresolved"),
      esc(prod?.title ?? slot.query),
      esc(prod?.sku ?? ""),
      slot.quantity,
      prod ? prod.priceUsd.toFixed(2) : "0.00",
      esc(prod?.stockLabel ?? "Check vendor"),
      owned ? "Yes" : "No",
      esc(prod?.url ?? ""),
      esc(slot.why),
    ].join(",");
  });
  return [`# Detent Live BOM — ${design.code} ${design.name}`, header, ...rows].join("\n");
}

export function PartsBuyTab({
  design,
  analysis,
  drawerItems,
  onToggleDrawerItem,
  hoveredPartId,
  selectedPartId,
  onHoverPart,
  onSelectPart,
}: PartsBuyTabProps) {
  const [liveShop, setLiveShop] = useState<LiveShopResponse | null>(null);
  const [isShopping, setIsShopping] = useState(false);
  const [shopError, setShopError] = useState<string | null>(null);

  const [swappedBySlot, setSwappedBySlot] = useState<
    Record<string, LiveVendorProduct>
  >({});
  const [openSwapSlotId, setOpenSwapSlotId] = useState<string | null>(null);
  const [showChecks, setShowChecks] = useState(false);
  const [includeToolkit, setIncludeToolkit] = useState(false);

  // Live ad-hoc multi-vendor search bar
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<LiveVendorProduct[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchDrawer, setShowSearchDrawer] = useState(false);

  const drawerSet = useMemo(() => new Set(drawerItems), [drawerItems]);

  const runShopAgent = useCallback(async () => {
    setIsShopping(true);
    setShopError(null);
    try {
      const res = await fetch("/api/shop-bom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          design,
          ownedTitles: drawerItems,
        }),
      });
      if (!res.ok) throw new Error(`Shop agent HTTP ${res.status}`);
      const data = (await res.json()) as LiveShopResponse;
      setLiveShop(data);
      setSwappedBySlot({});
    } catch (err) {
      setShopError(
        err instanceof Error ? err.message : "Live vendor lookup failed",
      );
    } finally {
      setIsShopping(false);
    }
  }, [design, drawerItems]);

  // Automatically shop live vendors whenever the design ID or slots change
  const slotSignature = useMemo(
    () =>
      `${design.id}:${design.buildMode}:${design.modules.computeId}:${design.modules.displayId ?? "none"}:${design.modules.sensorIds.join(",")}:${design.modules.audioId ?? "none"}:${design.productBrief?.shoppingSlots.map((s) => s.query).join("|") ?? ""}`,
    [design],
  );

  useEffect(() => {
    void runShopAgent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotSignature]);

  const handleLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setShowSearchDrawer(true);
    try {
      const res = await fetch(
        `/api/source-parts?q=${encodeURIComponent(q)}&limit=4`,
      );
      if (res.ok) {
        const data = (await res.json()) as { results: LiveVendorProduct[] };
        setSearchResults(data.results ?? []);
      }
    } finally {
      setIsSearching(false);
    }
  };

  // Recompute live carts reflecting user swaps + My Hardware Drawer exclusions
  const computedCarts = useMemo(() => {
    if (!liveShop) return { carts: [], activeTotal: 0, inStockSlots: 0 };

    const groups = new Map<
      string,
      {
        vendor: LiveVendorProduct["vendor"];
        vendorName: string;
        items: Array<{
          slotId: string;
          role: string;
          quantity: number;
          product: LiveVendorProduct;
        }>;
        subtotalUsd: number;
      }
    >();

    let activeTotal = 0;
    let inStockSlots = 0;

    for (const slot of liveShop.slots) {
      const product = swappedBySlot[slot.slotId] ?? slot.selected;
      if (!product) continue;
      if (product.inStock) inStockSlots++;
      if (drawerSet.has(product.title)) continue;

      const lineTotal = product.priceUsd * slot.quantity;
      activeTotal += lineTotal;

      const existing = groups.get(product.vendor) ?? {
        vendor: product.vendor,
        vendorName: product.vendorName,
        items: [],
        subtotalUsd: 0,
      };
      existing.items.push({
        slotId: slot.slotId,
        role: slot.role,
        quantity: slot.quantity,
        product,
      });
      existing.subtotalUsd += lineTotal;
      groups.set(product.vendor, existing);
    }

    const carts = Array.from(groups.values()).map((g) => {
      const shopifyOrigin: Record<string, string> = {
        m5stack: "https://shop.m5stack.com",
        pimoroni: "https://shop.pimoroni.com",
        lilygo: "https://lilygo.cc",
      };
      const origin = shopifyOrigin[g.vendor];
      const variantCounts = new Map<number, number>();
      for (const item of g.items) {
        if (item.product.shopifyVariantId) {
          variantCounts.set(
            item.product.shopifyVariantId,
            (variantCounts.get(item.product.shopifyVariantId) ?? 0) +
              item.quantity,
          );
        }
      }
      const cartUrl =
        origin && variantCounts.size > 0
          ? `${origin}/cart/${Array.from(variantCounts.entries())
              .map(([vid, qty]) => `${vid}:${qty}`)
              .join(",")}`
          : undefined;

      return {
        ...g,
        checkoutUrl: cartUrl,
        isOneClickShopify: Boolean(cartUrl),
      };
    });

    return { carts, activeTotal, inStockSlots };
  }, [drawerSet, liveShop, swappedBySlot]);

  const toolkitUsd = includeToolkit
    ? FIRST_TIMER_TOOLKIT.reduce((s, t) => s + t.priceUsd, 0)
    : 0;
  const grandTotal =
    (liveShop ? computedCarts.activeTotal : analysis.activeTotalUsd) +
    toolkitUsd;

  const handleDownloadCsv = () => {
    const csv = liveShop
      ? buildLiveCsv(design, liveShop.slots, swappedBySlot, drawerSet)
      : generateBomCsv(analysis, design);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${design.code.toLowerCase()}-${design.id}-live-bom.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const warnCount = analysis.findings.filter((f) => f.severity === "warn").length;

  return (
    <div className="flex h-full flex-col">
      <div className="studio-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
        {/* Live Multi-Vendor Agent Status Header */}
        <div className="rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isShopping
                      ? "animate-pulse bg-[#FA511B]"
                      : "bg-[#347252]"
                  }`}
                />
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#232421]">
                  {isShopping
                    ? "SHOPPING 4 LIVE VENDORS…"
                    : liveShop
                      ? `LIVE IN-STOCK · ${computedCarts.inStockSlots}/${liveShop.totalSlots} VERIFIED`
                      : "LIVE SHOP AGENT"}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#62635D]">
                <span>{analysis.readinessLabel}</span>
                <span>·</span>
                <span>{analysis.buildTimeHours}</span>
                {drawerItems.length > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-[#347252]">
                      {drawerItems.length} in drawer
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="text-right">
              <div className="mono-num text-[20px] font-semibold leading-none text-[#232421]">
                ${grandTotal.toFixed(2)}
              </div>
              <button
                type="button"
                onClick={() => void runShopAgent()}
                disabled={isShopping}
                className="mt-1 inline-flex items-center gap-1 font-mono text-[9.5px] font-medium uppercase tracking-wider text-[#AA3108] hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-2.5 w-2.5 ${isShopping ? "animate-spin" : ""}`}
                />
                Re-check stock
              </button>
            </div>
          </div>

          {/* Live vendor telemetry strip */}
          {liveShop && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#232421]/8 pt-2">
              {(
                Object.entries(liveShop.vendorStatus) as Array<
                  [string, { ok: boolean; latencyMs: number; count: number }]
                >
              ).map(([vendor, st]) => (
                <span
                  key={vendor}
                  className="inline-flex items-center gap-1 rounded-md bg-[#FCFBF8] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#62635D]"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      st.ok ? "bg-[#347252]" : "bg-[#B86C16]"
                    }`}
                  />
                  {vendor}
                  <span className="opacity-65">{st.latencyMs}ms</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Live Cross-Vendor Search Bar (Search all ~6,000 Adafruit + M5Stack + Pimoroni + LilyGO parts!) */}
        <form onSubmit={handleLiveSearch} className="relative">
          <div className="instrument-well flex items-center gap-1.5 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#767770]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search live stock across 4 stores… e.g. mmwave, thermal, lora"
              className="w-full bg-transparent text-[11.5px] text-[#232421] outline-none placeholder:text-[#767770]"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="rounded-md bg-[#232421] px-2 py-1 font-mono text-[9.5px] font-medium uppercase text-[#FCFBF8]"
            >
              {isSearching ? "…" : "Search"}
            </button>
          </div>
          {showSearchDrawer && (
            <div className="mt-1.5 rounded-xl border border-[#232421]/15 bg-[#FCFBF8] p-2.5 shadow-sm">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="engraved-label">
                  LIVE STOCK RESULTS ({searchResults.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowSearchDrawer(false)}
                  className="font-mono text-[9.5px] text-[#62635D] hover:text-[#232421]"
                >
                  Close
                </button>
              </div>
              {searchResults.length === 0 ? (
                <p className="text-[11px] text-[#62635D]">
                  No live results for &ldquo;{searchQuery}&rdquo;. Try broader hardware keywords.
                </p>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto studio-scroll">
                  {searchResults.slice(0, 8).map((prod) => (
                    <a
                      key={prod.id}
                      href={prod.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-[#232421]/8 bg-[#F6F5F0]/70 p-1.5 transition hover:border-[#FA511B]/40"
                    >
                      {prod.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={prod.imageUrl}
                          alt={prod.title}
                          className="h-9 w-9 shrink-0 rounded-md object-cover bg-white"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-[#232421]">
                          {prod.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px]">
                          <span
                            className={`rounded px-1 py-0.2 ${
                              VENDOR_BADGE_STYLE[prod.vendor] ??
                              "bg-[#E7E5DF] text-[#232421]"
                            }`}
                          >
                            {prod.vendorName}
                          </span>
                          <span
                            className={
                              prod.inStock
                                ? "text-[#347252]"
                                : "text-[#AA3108]"
                            }
                          >
                            {prod.stockLabel}
                          </span>
                        </div>
                      </div>
                      <div className="mono-num shrink-0 text-[11px] font-semibold text-[#232421]">
                        {prod.originalPriceText}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Engineering Compatibility Checks */}
        {analysis.findings.length > 0 && (
          <div className="rounded-xl border border-[#232421]/10 bg-[#FCFBF8]">
            <button
              type="button"
              onClick={() => setShowChecks((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left"
            >
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#232421]">
                {warnCount > 0 ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-[#B86C16]" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#347252]" />
                )}
                <span>
                  {warnCount > 0
                    ? `${warnCount} engineering check${warnCount > 1 ? "s" : ""} to note`
                    : `${analysis.findings.length} compatibility checks passed`}
                </span>
              </span>
              {showChecks ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#62635D]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#62635D]" />
              )}
            </button>
            {showChecks && (
              <div className="space-y-1.5 border-t border-[#232421]/8 px-3 py-2">
                {analysis.findings.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-start gap-2 text-[11px] leading-snug text-[#4C4D48]"
                  >
                    {f.severity === "warn" ? (
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#B86C16]" />
                    ) : (
                      <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#347252]" />
                    )}
                    <div>
                      <span className="font-semibold text-[#232421]">
                        {f.title}:
                      </span>{" "}
                      {f.detail}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 1-Click Live Vendor Checkout Carts */}
        {liveShop && computedCarts.carts.length > 0 && (
          <div className="space-y-2">
            <div className="engraved-label">
              STREAMLINED VENDOR CHECKOUT ({computedCarts.carts.length} STORE
              {computedCarts.carts.length > 1 ? "S" : ""})
            </div>
            {computedCarts.carts.map((cart) => (
              <div
                key={cart.vendor}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#232421]/12 bg-[#FCFBF8] px-3 py-2.5"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${
                        VENDOR_BADGE_STYLE[cart.vendor] ?? "bg-[#232421] text-white"
                      }`}
                    >
                      {cart.vendorName}
                    </span>
                    <span className="mono-num text-[11px] font-semibold text-[#232421]">
                      ${cart.subtotalUsd.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[#62635D]">
                    {cart.items.length} in-stock item
                    {cart.items.length > 1 ? "s" : ""}
                  </div>
                </div>

                {cart.isOneClickShopify && cart.checkoutUrl ? (
                  <a
                    href={cart.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="tactile-key-signal inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                  >
                    <ShoppingCart className="h-3 w-3" />
                    <span>1-Click Cart</span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      cart.items.forEach((it) => {
                        window.open(it.product.url, "_blank", "noopener,noreferrer");
                      });
                    }}
                    className="tactile-key inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-[#232421]"
                  >
                    <span>Open {cart.items.length} Tabs</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Live Curated Part Slots */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="engraved-label">
              LIVE SOURCED PARTS ({liveShop?.slots.length ?? 0} SLOTS)
            </span>
            {shopError && (
              <span className="text-[10.5px] text-[#AA3108]">{shopError}</span>
            )}
          </div>

          {isShopping && !liveShop && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#232421]/10 bg-[#F6F5F0] py-10 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-[#FA511B]" />
              <div className="text-[12px] font-medium text-[#232421]">
                Checking real-time inventory across Adafruit, M5Stack, Pimoroni &amp; LilyGO…
              </div>
              <div className="text-[11px] text-[#62635D]">
                Auto-substituting any out-of-stock modules
              </div>
            </div>
          )}

          {liveShop?.slots.map((slot) => {
            const product = swappedBySlot[slot.slotId] ?? slot.selected;
            const inDrawer = product ? drawerSet.has(product.title) : false;
            const isHighlighted =
              slot.meshPartId &&
              (hoveredPartId === slot.meshPartId ||
                selectedPartId === slot.meshPartId);
            const swapOpen = openSwapSlotId === slot.slotId;

            return (
              <div
                key={slot.slotId}
                onMouseEnter={() =>
                  slot.meshPartId && onHoverPart(slot.meshPartId)
                }
                onMouseLeave={() => onHoverPart(null)}
                onClick={() =>
                  slot.meshPartId && onSelectPart(slot.meshPartId)
                }
                className={`rounded-xl border p-3 transition ${
                  isHighlighted
                    ? "border-[#FA511B] bg-[#FFFBF8] shadow-xs"
                    : inDrawer
                      ? "border-[#232421]/8 bg-[#F6F5F0]/55 opacity-70"
                      : "border-[#232421]/10 bg-[#FCFBF8] hover:border-[#232421]/25"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {product?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.imageUrl}
                      alt={product.title}
                      className="h-12 w-12 shrink-0 rounded-lg border border-[#232421]/10 bg-white object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#E7E5DF] font-mono text-[9px] text-[#62635D]">
                      PART
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="engraved-label text-[#AA3108]">
                        {slot.role}
                      </span>
                      {product && (
                        <span className="mono-num text-[12px] font-semibold text-[#232421]">
                          {product.originalPriceText}
                          {slot.quantity > 1 && ` ×${slot.quantity}`}
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 text-[12px] font-semibold leading-snug text-[#232421]">
                      {product ? (
                        <a
                          href={product.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-[#FA511B] hover:underline"
                        >
                          {product.title}
                        </a>
                      ) : (
                        `Search "${slot.query}"`
                      )}
                    </div>

                    {product && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                            VENDOR_BADGE_STYLE[product.vendor] ??
                            "bg-[#E7E5DF] text-[#232421]"
                          }`}
                        >
                          {product.vendorName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-medium ${
                            product.inStock
                              ? "bg-[#347252]/12 text-[#347252]"
                              : "bg-[#FA511B]/12 text-[#AA3108]"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              product.inStock ? "bg-[#347252]" : "bg-[#FA511B]"
                            }`}
                          />
                          {product.stockLabel}
                        </span>
                      </div>
                    )}

                    {/* Out-of-stock rescue callout! */}
                    {slot.rescuedFromOutOfStock && !swappedBySlot[slot.slotId] && (
                      <div className="mt-1.5 flex items-center gap-1 rounded-md bg-[#B86C16]/10 px-2 py-1 text-[10px] text-[#8A500C]">
                        <Sparkles className="h-3 w-3 shrink-0" />
                        <span>
                          Auto-rescued: {slot.rescuedFromOutOfStock.originalTitle} was out of stock
                        </span>
                      </div>
                    )}

                    <p className="mt-1.5 text-[11px] leading-snug text-[#62635D]">
                      {slot.why}
                    </p>

                    <div
                      className="mt-2 flex items-center justify-between gap-2 border-t border-[#232421]/6 pt-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {product && (
                        <button
                          type="button"
                          onClick={() => onToggleDrawerItem(product.title)}
                          className={`inline-flex items-center gap-1 text-[10.5px] font-medium transition ${
                            inDrawer
                              ? "text-[#347252]"
                              : "text-[#62635D] hover:text-[#232421]"
                          }`}
                        >
                          {inDrawer ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Archive className="h-3 w-3" />
                          )}
                          <span>
                            {inDrawer ? "In my drawer" : "Already have it"}
                          </span>
                        </button>
                      )}

                      {slot.alternatives.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSwapSlotId((prev) =>
                              prev === slot.slotId ? null : slot.slotId,
                            )
                          }
                          className="font-mono text-[10px] font-medium text-[#AA3108] hover:underline"
                        >
                          {swapOpen
                            ? "Hide options"
                            : `Swap (${slot.alternatives.length} live)`}
                        </button>
                      )}
                    </div>

                    {/* Cross-vendor live alternatives swapper */}
                    {swapOpen && (
                      <div
                        className="mt-2 space-y-1.5 border-t border-[#232421]/10 pt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {slot.alternatives.map((alt) => {
                          const isSelected = product?.id === alt.id;
                          return (
                            <button
                              key={alt.id}
                              type="button"
                              onClick={() => {
                                setSwappedBySlot((prev) => ({
                                  ...prev,
                                  [slot.slotId]: alt,
                                }));
                                setOpenSwapSlotId(null);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[10.5px] transition ${
                                isSelected
                                  ? "border-[#FA511B] bg-[#FA511B]/8"
                                  : "border-[#232421]/10 bg-[#F6F5F0] hover:border-[#232421]/25"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-medium text-[#232421]">
                                  {alt.title}
                                </div>
                                <div className="font-mono text-[9px] text-[#62635D]">
                                  {alt.vendorName} · {alt.stockLabel}
                                </div>
                              </div>
                              <span className="mono-num shrink-0 font-semibold text-[#232421]">
                                {alt.originalPriceText}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional First-Timer Bench Tool Kit (auto-hidden on Zero-Solder Snap builds) */}
        {analysis.readinessTier !== "snap" && (
          <div className="rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-3">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[11.5px] font-medium text-[#232421]">
                <Wrench className="h-3.5 w-3.5 text-[#62635D]" />
                <span>Include First-Timer Bench Kit (+$58)</span>
              </span>
              <input
                type="checkbox"
                checked={includeToolkit}
                onChange={(e) => setIncludeToolkit(e.target.checked)}
                className="h-4 w-4 accent-[#FA511B]"
              />
            </label>
            {includeToolkit && (
              <div className="mt-2 space-y-1 border-t border-[#232421]/8 pt-2 text-[10.5px] text-[#62635D]">
                {FIRST_TIMER_TOOLKIT.map((tool) => (
                  <div key={tool.id} className="flex justify-between">
                    <span>{tool.name}</span>
                    <span className="mono-num">${tool.priceUsd}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pinned Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-[#232421]/10 bg-[#FCFBF8] px-5 py-3.5">
        <div>
          <div className="engraved-label">LIVE ACTIVE TOTAL</div>
          <div className="mono-num text-[17px] font-semibold text-[#232421]">
            ${grandTotal.toFixed(2)}
          </div>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="tactile-key-signal inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-medium"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download Live BOM CSV</span>
        </button>
      </div>
    </div>
  );
}
