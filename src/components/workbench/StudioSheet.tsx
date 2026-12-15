"use client";

import React from "react";
import {
  Box,
  Camera,
  Cpu,
  ShoppingBag,
  X,
} from "lucide-react";
import type {
  BomAnalysis,
  ByokSettings,
  DeviceDesign,
  RenderStudioSettings,
  StudioSheetTab,
} from "@/types/hardware";
import { PartsBuyTab } from "@/components/workbench/PartsBuyTab";
import { WiringPcbTab } from "@/components/workbench/WiringPcbTab";
import { PrintEnclosureTab } from "@/components/workbench/PrintEnclosureTab";
import { RenderStudioTab } from "@/components/workbench/RenderStudioTab";

export interface StudioSheetProps {
  design: DeviceDesign;
  analysis: BomAnalysis;
  activeTab: StudioSheetTab;
  isOpen: boolean;
  onSelectTab: (tab: StudioSheetTab) => void;
  onOpenChange: (open: boolean) => void;
  onChangeDesign: (updater: (prev: DeviceDesign) => DeviceDesign) => void;
  ownedIds: string[];
  onToggleOwned: (componentId: string) => void;
  drawerItems: string[];
  onToggleDrawerItem: (title: string) => void;
  onOpenDiscover: () => void;
  hoveredPartId: string | null;
  selectedPartId: string | null;
  onHoverPart: (meshPartId: string | null) => void;
  onSelectPart: (meshPartId: string | null) => void;
  renderSettings: RenderStudioSettings;
  onChangeRenderSettings: (next: RenderStudioSettings) => void;
  onCaptureSnapshot: () => Promise<string | null> | string | null | void;
  lastSnapshotUrl?: string | null;
  byok: ByokSettings;
  onChangeByok: (next: ByokSettings) => void;
  onPeekBareParts?: () => void;
}

const SHEET_TABS: Array<{
  id: StudioSheetTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "parts", label: "Parts & Buy", shortLabel: "Parts", icon: ShoppingBag },
  { id: "wiring", label: "Wiring & PCB", shortLabel: "Wiring", icon: Cpu },
  { id: "print", label: "3D Print", shortLabel: "3D Print", icon: Box },
  { id: "studio", label: "Studio", shortLabel: "Studio", icon: Camera },
];

export function StudioSheet({
  design,
  analysis,
  activeTab,
  isOpen,
  onSelectTab,
  onOpenChange,
  onChangeDesign,
  ownedIds,
  onToggleOwned,
  drawerItems,
  onToggleDrawerItem,
  onOpenDiscover,
  hoveredPartId,
  selectedPartId,
  onHoverPart,
  onSelectPart,
  renderSettings,
  onChangeRenderSettings,
  onCaptureSnapshot,
  lastSnapshotUrl,
  byok,
  onChangeByok,
  onPeekBareParts,
}: StudioSheetProps) {
  const handleRailClick = (tab: StudioSheetTab) => {
    if (isOpen && activeTab === tab) {
      onOpenChange(false);
    } else {
      onSelectTab(tab);
      onOpenChange(true);
    }
  };

  return (
    <>
      {/* Expanded Right-Hand 396px Precision Studio Sheet */}
      {isOpen && (
        <aside
          aria-label="Studio Engineering Sheet"
          className="instrument-sheet fixed right-4 top-[82px] bottom-4 z-30 flex w-[calc(100vw-32px)] max-w-[396px] flex-col overflow-hidden"
        >
          {/* Sheet Header */}
          <div className="border-b border-[var(--hairline)] bg-[#f6f5f0] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="mono-num text-[10px] font-semibold text-[#FA511B]">
                    {design.code}
                  </span>
                  <span className="text-[rgba(35,36,33,0.22)]">·</span>
                  <span className="engraved-label !text-[9.5px] truncate">
                    {design.categoryLabel}
                  </span>
                </div>
                <h2 className="font-display truncate text-[15px] font-semibold text-[#232421]">
                  {design.name}
                </h2>
                {design.literalTitle && (
                  <p className="truncate text-[11.5px] font-medium leading-snug text-[#4C4D48]">
                    {design.literalTitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenDiscover}
                  className="tactile-key rounded-[8px] px-2 py-1 font-mono text-[9.5px] font-medium uppercase tracking-wider text-[#AA3108]"
                >
                  Refine
                </button>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Close Studio Sheet"
                  className="tactile-key flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] text-[#62635d] hover:text-[#232421] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {design.productBrief?.ritual && (
              <details className="group mt-2 rounded-lg bg-[#E7E5DF]/65 px-2.5 py-1.5 text-[10.5px] leading-snug text-[#4C4D48]">
                <summary className="cursor-pointer list-none font-mono text-[9px] font-semibold uppercase tracking-wider text-[#232421]">
                  How it works · <span className="font-sans font-normal normal-case tracking-normal text-[#62635D] group-open:hidden">expand ritual</span>
                </summary>
                <p className="mt-1">{design.productBrief.ritual}</p>
              </details>
            )}
          </div>

          {/* 4-Tab Segmented Header */}
          <div className="border-b border-[var(--hairline)] bg-[#f6f5f0]/75 px-3 py-2">
            <div
              role="tablist"
              aria-label="Studio Sheet Tabs"
              className="instrument-well grid grid-cols-4 gap-1 p-1"
            >
              {SHEET_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectTab(tab.id)}
                    className="flex items-center justify-center gap-1 rounded-[6px] py-1.5 px-1 text-[10.5px] font-medium transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? "#fcfbf8" : "transparent",
                      color: active ? "#232421" : "#62635d",
                      boxShadow: active
                        ? "0 1px 2px rgba(35,36,33,0.1)"
                        : "none",
                    }}
                  >
                    <Icon
                      className={`h-3 w-3 shrink-0 ${
                        active ? "text-[#FA511B]" : "text-[#767770]"
                      }`}
                    />
                    <span className="truncate">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Content */}
          <div
            className={`flex-1 min-h-0 overflow-hidden ${
              activeTab === "parts" || activeTab === "print"
                ? "p-0"
                : "px-4 pt-3 pb-3"
            }`}
          >
            {activeTab === "parts" && (
              <PartsBuyTab
                design={design}
                analysis={analysis}
                ownedIds={ownedIds}
                onToggleOwned={onToggleOwned}
                drawerItems={drawerItems}
                onToggleDrawerItem={onToggleDrawerItem}
                hoveredPartId={hoveredPartId}
                selectedPartId={selectedPartId}
                onHoverPart={onHoverPart}
                onSelectPart={onSelectPart}
                onChangeBuildMode={(mode) =>
                  onChangeDesign((prev) =>
                    prev.buildMode === mode ? prev : { ...prev, buildMode: mode },
                  )
                }
                onPeekBareParts={onPeekBareParts}
                onGoToPrintTab={() => onSelectTab("print")}
              />
            )}

            {activeTab === "wiring" && (
              <div className="studio-scroll h-full overflow-y-auto pr-0.5">
                <WiringPcbTab
                  design={design}
                  analysis={analysis}
                  onChangeDesign={onChangeDesign}
                />
              </div>
            )}

            {activeTab === "print" && (
              <PrintEnclosureTab design={design} />
            )}

            {activeTab === "studio" && (
              <div className="studio-scroll h-full overflow-y-auto pr-0.5">
                <RenderStudioTab
                  design={design}
                  settings={renderSettings}
                  onChangeSettings={onChangeRenderSettings}
                  onCaptureSnapshot={onCaptureSnapshot}
                  lastSnapshotUrl={lastSnapshotUrl}
                  byok={byok}
                  onChangeByok={onChangeByok}
                />
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Compact Floating Bottom-Right Rail (hidden while sheet is open to avoid duplicate tabs/price) */}
      {!isOpen && (
        <nav
          aria-label="Studio output rail"
          className="instrument fixed right-4 bottom-4 z-30 flex items-center gap-1 p-1.5 select-none"
        >
          {SHEET_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isOpen && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleRailClick(tab.id)}
                aria-pressed={active}
                className="flex h-[34px] items-center gap-1.5 rounded-[10px] px-2.5 text-[11.5px] font-medium transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "#232421" : "transparent",
                  color: active ? "#fcfbf8" : "#232421",
                  boxShadow: active
                    ? "0 2px 6px rgba(35,36,33,0.18)"
                    : "none",
                }}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? "text-[#FA511B]" : "text-[#62635d]"
                  }`}
                />
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.id === "parts" && (
                  <span
                    className="mono-num rounded-full px-1.5 py-[1px] text-[10px]"
                    style={{
                      backgroundColor: active
                        ? "rgba(255,255,255,0.14)"
                        : "rgba(35,36,33,0.08)",
                      color: active ? "#fcfbf8" : "#232421",
                    }}
                  >
                    ${Math.round(analysis.activeTotalUsd)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
