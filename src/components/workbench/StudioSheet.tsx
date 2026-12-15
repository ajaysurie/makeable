"use client";

import React from "react";
import { Box, Code2, ShoppingBag, X } from "lucide-react";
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
  renderSettings?: RenderStudioSettings;
  onChangeRenderSettings?: (next: RenderStudioSettings) => void;
  onCaptureSnapshot?: () => Promise<string | null> | string | null | void;
  lastSnapshotUrl?: string | null;
  byok?: ByokSettings;
  onChangeByok?: (next: ByokSettings) => void;
  onPeekBareParts?: () => void;
}

const SHEET_TABS: Array<{
  id: Exclude<StudioSheetTab, "studio">;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "parts", label: "Buy Parts", shortLabel: "Buy", icon: ShoppingBag },
  { id: "wiring", label: "Build Prompt", shortLabel: "Prompt", icon: Code2 },
  { id: "print", label: "3D Print", shortLabel: "3D Print", icon: Box },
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
  hoveredPartId,
  selectedPartId,
  onHoverPart,
  onSelectPart,
  onPeekBareParts,
}: StudioSheetProps) {
  const effectiveTab: Exclude<StudioSheetTab, "studio"> =
    activeTab === "studio" ? "parts" : activeTab;

  const handleRailClick = (tab: Exclude<StudioSheetTab, "studio">) => {
    if (isOpen && effectiveTab === tab) {
      onOpenChange(false);
    } else {
      onSelectTab(tab);
      onOpenChange(true);
    }
  };

  return (
    <>
      {/* Expanded Right-Hand 396px Sheet */}
      {isOpen && (
        <aside
          aria-label="Build details"
          className="instrument-sheet fixed right-4 top-[82px] bottom-4 z-30 flex w-[calc(100vw-32px)] max-w-[396px] flex-col overflow-hidden"
        >
          {/* Sheet Header */}
          <div className="border-b border-[var(--hairline)] bg-[#f6f5f0] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display truncate text-[16px] font-semibold text-[#232421]">
                  {design.name}
                </h2>
                {design.literalTitle && (
                  <p className="truncate text-[11.5px] font-medium leading-snug text-[#62635D]">
                    {design.literalTitle}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close panel"
                className="tactile-key flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px] text-[#62635d] hover:text-[#232421] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 3-Tab Segmented Header: Buy · Prompt · 3D Print */}
          <div className="border-b border-[var(--hairline)] bg-[#f6f5f0]/75 px-3 py-2">
            <div
              role="tablist"
              aria-label="Build panel tabs"
              className="instrument-well grid grid-cols-3 gap-1 p-1"
            >
              {SHEET_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = effectiveTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectTab(tab.id)}
                    className="flex items-center justify-center gap-1.5 rounded-[6px] py-1.5 px-2 text-[11px] font-medium transition-all cursor-pointer"
                    style={{
                      backgroundColor: active ? "#fcfbf8" : "transparent",
                      color: active ? "#232421" : "#62635d",
                      boxShadow: active
                        ? "0 1px 2px rgba(35,36,33,0.1)"
                        : "none",
                    }}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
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
              effectiveTab === "parts" || effectiveTab === "print"
                ? "p-0"
                : "px-4 pt-3 pb-3"
            }`}
          >
            {effectiveTab === "parts" && (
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

            {effectiveTab === "wiring" && (
              <div className="studio-scroll h-full overflow-y-auto pr-0.5">
                <WiringPcbTab
                  design={design}
                  analysis={analysis}
                  onChangeDesign={onChangeDesign}
                />
              </div>
            )}

            {effectiveTab === "print" && <PrintEnclosureTab design={design} />}
          </div>
        </aside>
      )}

      {/* Compact Floating Bottom-Right Rail (hidden while sheet is open) */}
      {!isOpen && (
        <nav
          aria-label="Build output rail"
          className="instrument fixed right-4 bottom-4 z-30 flex items-center gap-1 p-1.5 select-none"
        >
          {SHEET_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleRailClick(tab.id)}
                className="flex h-[34px] items-center gap-1.5 rounded-[10px] px-2.5 text-[11.5px] font-medium text-[#232421] transition-all hover:bg-[#232421]/6 cursor-pointer"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#62635d]" />
                <span>{tab.shortLabel}</span>
                {tab.id === "parts" && (
                  <span className="mono-num rounded-full bg-[#232421]/8 px-1.5 py-[1px] text-[10px] text-[#232421]">
                    ~${Math.round(analysis.activeTotalUsd)}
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
