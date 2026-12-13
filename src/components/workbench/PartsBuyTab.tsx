"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Info,
  Package,
  Wrench,
} from "lucide-react";
import type { BomAnalysis, DeviceDesign, VendorGroup } from "@/types/hardware";
import { FIRST_TIMER_TOOLKIT } from "@/data/components";
import { generateBomCsv } from "@/lib/hardware/bomEngine";
import { TactileSwitch } from "@/components/ui/TactileSwitch";

export interface PartsBuyTabProps {
  design: DeviceDesign;
  analysis: BomAnalysis;
  ownedIds: string[];
  onToggleOwned: (componentId: string) => void;
  hoveredPartId: string | null;
  selectedPartId: string | null;
  onHoverPart: (meshPartId: string | null) => void;
  onSelectPart: (meshPartId: string | null) => void;
}

const TOOLKIT_TOTAL = FIRST_TIMER_TOOLKIT.reduce((sum, t) => sum + t.priceUsd, 0);

export function PartsBuyTab({
  design,
  analysis,
  ownedIds,
  onToggleOwned,
  hoveredPartId,
  selectedPartId,
  onHoverPart,
  onSelectPart,
}: PartsBuyTabProps) {
  const [strategy, setStrategy] = useState<"fewest" | "lowest">("fewest");
  const [checksOpen, setChecksOpen] = useState(true);
  const [includeToolkit, setIncludeToolkit] = useState(false);
  const [copiedVendor, setCopiedVendor] = useState<string | null>(null);
  const [downloadedCsv, setDownloadedCsv] = useState(false);

  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);

  const vendorGroups =
    strategy === "fewest"
      ? analysis.vendorGroupsFewest
      : analysis.vendorGroupsLowest;

  const isSnapBuild = analysis.readinessTier === "snap";
  const showToolkitSection = !isSnapBuild;

  // Compute live total accounting for both owned items and optional toolkit
  const livePartsTotal = useMemo(() => {
    const base = analysis.lines.reduce((acc, line) => {
      if (line.customPcbReplaced) return acc;
      const isOwned = line.owned || ownedSet.has(line.component.id);
      return isOwned ? acc : acc + line.lineTotalUsd;
    }, 0);
    return base + (showToolkitSection && includeToolkit ? TOOLKIT_TOTAL : 0);
  }, [analysis.lines, ownedSet, showToolkitSection, includeToolkit]);

  const readinessTone =
    analysis.readinessTier === "snap"
      ? {
          bg: "rgba(52, 114, 82, 0.12)",
          fg: "#347252",
          dot: "#347252",
        }
      : analysis.readinessTier === "light"
        ? {
            bg: "rgba(184, 108, 22, 0.12)",
            fg: "#b86c16",
            dot: "#b86c16",
          }
        : {
            bg: "rgba(35, 36, 33, 0.08)",
            fg: "#232421",
            dot: "#FA511B",
          };

  const warnCount = analysis.findings.filter((f) => f.severity === "warn").length;

  const handleVendorAction = async (group: VendorGroup) => {
    if (group.actionType === "digikey-paste" && group.digikeyPasteText) {
      try {
        await navigator.clipboard.writeText(group.digikeyPasteText);
        setCopiedVendor(group.vendor);
        window.setTimeout(() => setCopiedVendor(null), 1800);
      } catch {
        // Clipboard fallback ignored cleanly
      }
      return;
    }

    const unowned = group.items.filter(
      (i) => !i.owned && !ownedSet.has(i.component.id) && !i.customPcbReplaced,
    );
    const targets = unowned.length > 0 ? unowned : group.items;
    targets.forEach((item) => {
      window.open(item.component.url, "_blank", "noopener,noreferrer");
    });
  };

  const handleDownloadCsv = () => {
    const csv = generateBomCsv(analysis, design);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${design.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-bom.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloadedCsv(true);
    window.setTimeout(() => setDownloadedCsv(false), 1800);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="studio-scroll flex-1 overflow-y-auto pr-0.5 flex flex-col gap-3.5 pb-4">
        {/* Build Readiness Header */}
        <section
          className="rounded-[12px] p-3"
          style={{
            backgroundColor: "#f6f5f0",
            border: "1px solid var(--hairline)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor: readinessTone.bg,
                  color: readinessTone.fg,
                }}
              >
                <span
                  className="h-[6px] w-[6px] rounded-full"
                  style={{ backgroundColor: readinessTone.dot }}
                />
                {analysis.readinessLabel}
              </span>
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#62635d]">
                <span className="mono-num">{analysis.buildTimeHours} build</span>
                <span className="text-[rgba(35,36,33,0.25)]">·</span>
                <span className="mono-num">
                  {analysis.lines.length} line items
                </span>
              </div>
            </div>
            <div className="text-right">
              <div className="mono-num text-[20px] font-semibold leading-none text-[#232421]">
                ${livePartsTotal.toFixed(0)}
              </div>
              <div className="mt-1 text-[9.5px] text-[#767770]">
                Est. prices · excl. ship
              </div>
            </div>
          </div>
        </section>

        {/* Compatibility & Engineering Checks */}
        <section
          className="rounded-[11px] overflow-hidden"
          style={{
            backgroundColor: "#fcfbf8",
            border: "1px solid var(--hairline)",
          }}
        >
          <button
            type="button"
            onClick={() => setChecksOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-[#f6f5f0]/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              <span className="engraved-label !text-[#232421]">
                Engineering Checks
              </span>
              <span
                className="mono-num rounded-full px-1.5 py-[1px] text-[9.5px]"
                style={{
                  backgroundColor:
                    warnCount > 0
                      ? "rgba(184, 108, 22, 0.14)"
                      : "rgba(52, 114, 82, 0.12)",
                  color: warnCount > 0 ? "#b86c16" : "#347252",
                }}
              >
                {warnCount > 0
                  ? `${warnCount} review`
                  : `${analysis.findings.length} passed`}
              </span>
            </div>
            {checksOpen ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#767770]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[#767770]" />
            )}
          </button>

          {checksOpen && (
            <div className="border-t border-[rgba(35,36,33,0.08)] px-2.5 py-2 flex flex-col gap-1.5">
              {analysis.findings.map((finding) => {
                const Icon =
                  finding.severity === "ok"
                    ? CheckCircle2
                    : finding.severity === "warn"
                      ? AlertTriangle
                      : Info;
                const iconColor =
                  finding.severity === "ok"
                    ? "#347252"
                    : finding.severity === "warn"
                      ? "#b86c16"
                      : "#62635d";

                return (
                  <div
                    key={finding.id}
                    className="flex items-start gap-2 rounded-[8px] px-2 py-1.5"
                    style={{
                      backgroundColor:
                        finding.severity === "warn"
                          ? "rgba(184, 108, 22, 0.06)"
                          : "#f6f5f0",
                    }}
                  >
                    <Icon
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: iconColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-[#232421] leading-snug">
                        {finding.title}
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-[1.35] text-[#62635d]">
                        {finding.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Cart Strategy Switcher */}
        <div className="flex items-center justify-between gap-2">
          <span className="engraved-label">Vendor Carts</span>
          <div className="instrument-well inline-flex p-[2px]">
            {(
              [
                { id: "fewest", label: "Fewest boxes" },
                { id: "lowest", label: "Lowest price" },
              ] as const
            ).map((opt) => {
              const active = strategy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStrategy(opt.id)}
                  className="rounded-[6px] px-2.5 py-1 text-[10.5px] font-medium transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? "#fcfbf8" : "transparent",
                    color: active ? "#232421" : "#62635d",
                    boxShadow: active
                      ? "0 1px 2px rgba(35,36,33,0.1)"
                      : "none",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Vendor-Grouped Parts List */}
        <div className="flex flex-col gap-3">
          {vendorGroups.map((group) => {
            const activeSubtotal = group.items.reduce((sum, item) => {
              if (item.customPcbReplaced) return sum;
              const isOwned = item.owned || ownedSet.has(item.component.id);
              return isOwned ? sum : sum + item.lineTotalUsd;
            }, 0);

            const isCopied = copiedVendor === group.vendor;

            return (
              <div
                key={group.vendor}
                className="rounded-[12px] overflow-hidden"
                style={{
                  backgroundColor: "#fcfbf8",
                  border: "1px solid var(--hairline)",
                }}
              >
                {/* Vendor Group Header */}
                <div className="flex items-center justify-between gap-2 bg-[#f6f5f0] px-3 py-2 border-b border-[rgba(35,36,33,0.08)]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Package className="h-3.5 w-3.5 shrink-0 text-[#62635d]" />
                    <span className="text-[11.5px] font-semibold text-[#232421] truncate">
                      {group.vendorName}
                    </span>
                    <span className="mono-num text-[10px] text-[#767770]">
                      ({group.items.length})
                    </span>
                  </div>
                  <span className="mono-num text-[11.5px] font-medium text-[#232421]">
                    ${activeSubtotal.toFixed(2)}
                  </span>
                </div>

                {/* Part Rows */}
                <div className="divide-y divide-[rgba(35,36,33,0.07)]">
                  {group.items.map((item) => {
                    const comp = item.component;
                    const isOwned = item.owned || ownedSet.has(comp.id);
                    const isHovered = hoveredPartId === comp.meshPartId;
                    const isSelected = selectedPartId === comp.meshPartId;

                    return (
                      <div
                        key={comp.id}
                        onMouseEnter={() => onHoverPart(comp.meshPartId)}
                        onMouseLeave={() => onHoverPart(null)}
                        onClick={() =>
                          onSelectPart(isSelected ? null : comp.meshPartId)
                        }
                        className="group px-3 py-2.5 transition-colors cursor-pointer"
                        style={{
                          backgroundColor: isSelected
                            ? "rgba(250, 81, 27, 0.065)"
                            : isHovered
                              ? "rgba(35, 36, 33, 0.03)"
                              : "transparent",
                          opacity: isOwned || item.customPcbReplaced ? 0.62 : 1,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isSelected && (
                                <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-[#FA511B]" />
                              )}
                              <span
                                className={`text-[12px] font-medium leading-snug text-[#232421] ${
                                  isOwned ? "line-through" : ""
                                }`}
                              >
                                {comp.name}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="mono-num rounded bg-[#e7e5df]/80 px-1.5 py-[1px] text-[9px] text-[#62635d]">
                                {comp.bus}
                              </span>
                              {comp.voltageV > 0 && (
                                <span className="mono-num rounded bg-[#e7e5df]/80 px-1.5 py-[1px] text-[9px] text-[#62635d]">
                                  {comp.voltageV}V
                                </span>
                              )}
                              {item.customPcbReplaced && (
                                <span className="mono-num rounded bg-[#347252]/12 px-1.5 py-[1px] text-[9px] text-[#347252]">
                                  On Carrier PCB
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="mono-num text-[11.5px] font-medium text-[#232421]">
                              ${item.lineTotalUsd.toFixed(2)}
                            </div>
                            <div className="mono-num text-[9.5px] text-[#767770]">
                              ×{item.quantity}
                            </div>
                          </div>
                        </div>

                        {/* Plain-English "Why this part" */}
                        <p className="mt-1.5 text-[10.5px] leading-[1.38] text-[#62635d]">
                          {comp.why}
                        </p>

                        {/* Row footer controls: Have it + Direct vendor link */}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-[10.5px] text-[#62635d] hover:text-[#232421] cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={isOwned}
                              onChange={() => onToggleOwned(comp.id)}
                              className="h-3.5 w-3.5 rounded accent-[#FA511B] cursor-pointer"
                            />
                            <span>I already have</span>
                          </label>

                          <a
                            href={comp.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 mono-num text-[10px] text-[#62635d] hover:text-[#FA511B] transition-colors"
                          >
                            <span>{comp.vendorSku}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Per-vendor honest action bar */}
                <div className="bg-[#f6f5f0]/70 px-3 py-2 border-t border-[rgba(35,36,33,0.08)]">
                  <button
                    type="button"
                    onClick={() => handleVendorAction(group)}
                    className="tactile-key flex h-[30px] w-full items-center justify-center gap-1.5 rounded-[7px] text-[11px] font-medium text-[#232421] cursor-pointer"
                  >
                    {group.actionType === "digikey-paste" ? (
                      isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-[#347252]" />
                          <span className="text-[#347252]">
                            Copied DigiKey BOM Paste List
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-[#62635d]" />
                          <span>Copy DigiKey BOM paste list</span>
                        </>
                      )
                    ) : (
                      <>
                        <ExternalLink className="h-3 w-3 text-[#62635d]" />
                        <span>{group.actionLabel || `Open all ${group.vendorName} tabs`}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* First-Timer Tool Kit Toggle (automatically hidden for 0-solder Snap builds) */}
        {showToolkitSection && (
          <section
            className="rounded-[12px] overflow-hidden"
            style={{
              backgroundColor: "#f6f5f0",
              border: "1px solid var(--hairline)",
            }}
          >
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-[#62635d]" />
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium text-[#232421]">
                    First-Timer Tool Kit{" "}
                    <span className="mono-num text-[#62635d]">
                      (+${TOOLKIT_TOTAL.toFixed(0)})
                    </span>
                  </div>
                  <div className="text-[10px] text-[#767770] truncate">
                    Pinecil V2 + solder + cutters + heat-set tip
                  </div>
                </div>
              </div>
              <TactileSwitch
                checked={includeToolkit}
                onChange={setIncludeToolkit}
                label="Include first-timer soldering toolkit"
              />
            </div>

            {includeToolkit && (
              <div className="border-t border-[rgba(35,36,33,0.08)] bg-[#fcfbf8] divide-y divide-[rgba(35,36,33,0.06)]">
                {FIRST_TIMER_TOOLKIT.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-start justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <a
                        href={tool.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#232421] hover:text-[#FA511B]"
                      >
                        <span>{tool.name}</span>
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </a>
                      <p className="mt-0.5 text-[10px] leading-[1.35] text-[#62635d]">
                        {tool.why}
                      </p>
                    </div>
                    <span className="mono-num text-[11px] font-medium text-[#232421] shrink-0">
                      ${tool.priceUsd.toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Pinned Footer Action */}
      <div className="border-t border-[var(--hairline)] pt-3 mt-1 flex items-center justify-between gap-3">
        <div>
          <span className="engraved-label block !text-[9px]">Active Total</span>
          <span className="mono-num text-[15px] font-semibold text-[#232421]">
            ${livePartsTotal.toFixed(2)}
          </span>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="tactile-key-signal flex h-[36px] flex-1 items-center justify-center gap-1.5 rounded-[9px] px-3 text-[12px] font-medium cursor-pointer"
        >
          {downloadedCsv ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Downloaded BOM CSV</span>
            </>
          ) : (
            <>
              <Download className="h-3.5 w-3.5" />
              <span>Download BOM CSV</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
