"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Cpu,
  Download,
  FileJson,
  Layers,
  ShieldAlert,
} from "lucide-react";
import type {
  BomAnalysis,
  DeviceDesign,
  WiringConnection,
} from "@/types/hardware";
import { COMPONENT_BY_ID } from "@/data/components";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";

export interface WiringPcbTabProps {
  design: DeviceDesign;
  analysis: BomAnalysis;
  onChangeDesign: (updater: (prev: DeviceDesign) => DeviceDesign) => void;
}

const BUS_COLORS: Record<WiringConnection["bus"], string> = {
  I2C: "#FA511B",
  SPI: "#2563EB",
  I2S: "#7C3AED",
  GPIO: "#347252",
  PWR: "#DC2626",
  GND: "#4B4C47",
};

interface SchematicNode {
  id: string;
  label: string;
  sublabel: string;
  side: "left" | "right";
  index: number;
  connections: WiringConnection[];
}

export function WiringPcbTab({
  design,
  analysis,
  onChangeDesign,
}: WiringPcbTabProps) {
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [hoveredBus, setHoveredBus] = useState<WiringConnection["bus"] | null>(
    null,
  );
  const [firmwareOpen, setFirmwareOpen] = useState(true);
  const [copiedFirmware, setCopiedFirmware] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const isCustomPcb = design.buildMode === "custom-pcb";
  const mcu = COMPONENT_BY_ID[design.modules.computeId];
  const mcuLabel = mcu?.shortName ?? "ESP32-S3 MCU";

  const firmwareCode = useMemo(
    () => generateFirmwareForDesign(design),
    [design],
  );

  const isArduinoCode =
    firmwareCode.includes("#include") || firmwareCode.includes("void setup()");

  // Group wiring connections by target peripheral for clean left/right orthogonal SVG layout
  const schematicNodes = useMemo<SchematicNode[]>(() => {
    const byTarget = new Map<string, WiringConnection[]>();
    for (const conn of analysis.wiring) {
      const target = conn.to || "Peripheral";
      const list = byTarget.get(target) ?? [];
      list.push(conn);
      byTarget.set(target, list);
    }

    const entries = Array.from(byTarget.entries());
    const leftCount = Math.ceil(entries.length / 2);

    return entries.map(([target, conns], idx) => {
      const side: "left" | "right" = idx < leftCount ? "left" : "right";
      const sideIdx = side === "left" ? idx : idx - leftCount;
      const buses = Array.from(new Set(conns.map((c) => c.bus))).join(" · ");
      return {
        id: `${side}-${idx}`,
        label: target,
        sublabel: buses,
        side,
        index: sideIdx,
        connections: conns,
      };
    });
  }, [analysis.wiring]);

  const leftNodes = schematicNodes.filter((n) => n.side === "left");
  const rightNodes = schematicNodes.filter((n) => n.side === "right");
  const maxSideRows = Math.max(leftNodes.length, rightNodes.length, 2);
  const svgHeight = Math.max(198, 40 + maxSideRows * 52);

  const uniqueBuses = useMemo(
    () => Array.from(new Set(analysis.wiring.map((w) => w.bus))),
    [analysis.wiring],
  );

  const handleSetBuildMode = (mode: "breakouts" | "custom-pcb") => {
    onChangeDesign((prev) => {
      if (prev.buildMode === mode) return prev;
      const savings = analysis.customPcb.enclosureHeightSavingsMm || 6;
      const nextHeight =
        mode === "custom-pcb"
          ? Math.max(12, Math.round(prev.dimensions.height - savings))
          : Math.min(48, Math.round(prev.dimensions.height + savings));
      return {
        ...prev,
        buildMode: mode,
        dimensions: {
          ...prev.dimensions,
          height: nextHeight,
        },
      };
    });
  };

  const handleCopyFirmware = async () => {
    try {
      await navigator.clipboard.writeText(firmwareCode);
      setCopiedFirmware(true);
      window.setTimeout(() => setCopiedFirmware(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadFirmware = () => {
    const ext = isArduinoCode ? "ino" : "py";
    const filename = `${design.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${
      ext === "ino" ? "firmware.ino" : "code.py"
    }`;
    const blob = new Blob([firmwareCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPcbManifest = () => {
    const manifest = {
      generator: "Makeable Hardware Studio",
      status: "unverified-until-first-article",
      device: {
        code: design.code,
        name: design.name,
        form: design.form,
        dimensionsMm: design.dimensions,
      },
      pcbSpec: {
        boardWidthMm: analysis.customPcb.boardWidthMm,
        boardDepthMm: analysis.customPcb.boardDepthMm,
        layers: analysis.customPcb.layers,
        substrate: "FR-4 TG155",
        thicknessMm: 1.6,
        surfaceFinish: "ENIG 2u\" Lead-Free",
        solderMask: "Matte Black",
        silkscreen: "White",
        enclosureHeightSavingsMm: analysis.customPcb.enclosureHeightSavingsMm,
        handoffFiles: analysis.customPcb.handoffFiles,
      },
      netlist: analysis.wiring.map((w) => ({
        from: w.from,
        to: w.to,
        signal: w.signal,
        bus: w.bus,
      })),
      bomComponents: analysis.lines.map((line) => ({
        id: line.component.id,
        name: line.component.name,
        qty: line.quantity,
        vendorSku: line.component.vendorSku,
        digikeyPn: line.component.digikeyPn ?? null,
      })),
      bringUpChecklist: analysis.customPcb.bringUpChecklist,
    };

    const blob = new Blob([JSON.stringify(manifest, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${design.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-carrier-pcb-manifest.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const mcuX = 122;
  const mcuW = 112;
  const mcuH = Math.min(svgHeight - 36, Math.max(82, maxSideRows * 38));
  const mcuY = (svgHeight - mcuH) / 2;

  return (
    <div className="flex flex-col gap-3.5 pb-3">
      {/* Mode Segmented Switch */}
      <section>
        <div className="flex items-center justify-between mb-1.5">
          <span className="engraved-label">Architecture Mode</span>
          <span className="mono-num text-[10px] text-[#767770]">
            {isCustomPcb ? "2-Layer FR-4 Carrier" : "Modular Breakouts"}
          </span>
        </div>
        <div className="instrument-well grid grid-cols-2 gap-1 p-1">
          <button
            type="button"
            onClick={() => handleSetBuildMode("breakouts")}
            className="rounded-[6px] py-1.5 px-2 text-[11px] font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: !isCustomPcb ? "#fcfbf8" : "transparent",
              color: !isCustomPcb ? "#232421" : "#62635d",
              boxShadow: !isCustomPcb
                ? "0 1px 2px rgba(35,36,33,0.1)"
                : "none",
            }}
          >
            Off-the-Shelf Breakouts
          </button>
          <button
            type="button"
            onClick={() => handleSetBuildMode("custom-pcb")}
            className="rounded-[6px] py-1.5 px-2 text-[11px] font-medium transition-all cursor-pointer"
            style={{
              backgroundColor: isCustomPcb ? "#fcfbf8" : "transparent",
              color: isCustomPcb ? "#232421" : "#62635d",
              boxShadow: isCustomPcb
                ? "0 1px 2px rgba(35,36,33,0.1)"
                : "none",
            }}
          >
            Custom AI Carrier PCB
          </button>
        </div>
      </section>

      {/* Interactive SVG Pinout & Wiring Diagram */}
      <section
        className="rounded-[12px] overflow-hidden"
        style={{
          backgroundColor: "#fcfbf8",
          border: "1px solid var(--hairline)",
        }}
      >
        <div className="flex items-center justify-between px-3 py-2 bg-[#f6f5f0] border-b border-[rgba(35,36,33,0.08)]">
          <span className="engraved-label !text-[#232421]">
            Pinout &amp; Bus Schematic
          </span>
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {uniqueBuses.map((bus) => {
              const active = hoveredBus === bus;
              return (
                <button
                  key={bus}
                  type="button"
                  onMouseEnter={() => setHoveredBus(bus)}
                  onMouseLeave={() => setHoveredBus(null)}
                  onClick={() => setHoveredBus((b) => (b === bus ? null : bus))}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-[1px] mono-num text-[9px] transition-opacity cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? `${BUS_COLORS[bus]}22`
                      : "rgba(35,36,33,0.05)",
                    color: BUS_COLORS[bus],
                  }}
                >
                  <span
                    className="h-[5px] w-[5px] rounded-full"
                    style={{ backgroundColor: BUS_COLORS[bus] }}
                  />
                  {bus}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-2 bg-[#f8f7f3]">
          <svg
            viewBox={`0 0 356 ${svgHeight}`}
            className="w-full h-auto block"
            role="img"
            aria-label={`Wiring diagram for ${design.name}`}
          >
            {/* Subtle engineering dot-grid */}
            <defs>
              <pattern
                id="detent-sch-grid"
                width="16"
                height="16"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="1" cy="1" r="0.65" fill="rgba(35,36,33,0.12)" />
              </pattern>
            </defs>
            <rect width="356" height={svgHeight} fill="url(#detent-sch-grid)" rx="6" />

            {/* Orthogonal wire traces */}
            {schematicNodes.map((node) => {
              const isLeft = node.side === "left";
              const countOnSide = isLeft ? leftNodes.length : rightNodes.length;
              const spacing = (svgHeight - 28) / Math.max(countOnSide, 1);
              const nodeY = 14 + spacing * node.index + spacing / 2;

              const nodeAnchorX = isLeft ? 92 : 264;
              const mcuAnchorX = isLeft ? mcuX : mcuX + mcuW;
              const midX = isLeft
                ? mcuAnchorX - 14 - (node.index % 3) * 4
                : mcuAnchorX + 14 + (node.index % 3) * 4;

              return node.connections.map((conn, cIdx) => {
                const offset = (cIdx - (node.connections.length - 1) / 2) * 5;
                const y1 = nodeY + offset;
                const y2 = Math.min(
                  mcuY + mcuH - 12,
                  Math.max(mcuY + 12, nodeY + offset * 0.7),
                );
                const strokeColor = conn.color || BUS_COLORS[conn.bus];
                const isEmphasized =
                  hoveredWireId === conn.id || hoveredBus === conn.bus;
                const isDimmed =
                  (hoveredWireId !== null && hoveredWireId !== conn.id) ||
                  (hoveredBus !== null && hoveredBus !== conn.bus);

                return (
                  <g
                    key={conn.id}
                    onMouseEnter={() => setHoveredWireId(conn.id)}
                    onMouseLeave={() => setHoveredWireId(null)}
                    className="cursor-pointer"
                  >
                    <path
                      d={`M ${nodeAnchorX} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${mcuAnchorX} ${y2}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isEmphasized ? 2.4 : 1.35}
                      strokeOpacity={isDimmed ? 0.2 : 0.92}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle
                      cx={mcuAnchorX}
                      cy={y2}
                      r={isEmphasized ? 2.6 : 1.9}
                      fill={strokeColor}
                      fillOpacity={isDimmed ? 0.25 : 1}
                    />
                  </g>
                );
              });
            })}

            {/* Center MCU block */}
            <g>
              <rect
                x={mcuX}
                y={mcuY}
                width={mcuW}
                height={mcuH}
                rx="8"
                fill="#1d221f"
                stroke="#343833"
                strokeWidth="1.2"
              />
              <rect
                x={mcuX + 6}
                y={mcuY + 6}
                width={mcuW - 12}
                height={mcuH - 12}
                rx="4"
                fill="none"
                stroke="rgba(216,172,82,0.35)"
                strokeDasharray="3 2"
                strokeWidth="0.9"
              />
              <text
                x={mcuX + mcuW / 2}
                y={mcuY + mcuH / 2 - 6}
                textAnchor="middle"
                fill="#f6f5f0"
                fontSize="9.5"
                fontWeight="600"
                fontFamily="var(--font-mono), monospace"
              >
                {mcuLabel.slice(0, 15)}
              </text>
              <text
                x={mcuX + mcuW / 2}
                y={mcuY + mcuH / 2 + 8}
                textAnchor="middle"
                fill="#d8ac52"
                fontSize="8"
                fontFamily="var(--font-mono), monospace"
              >
                3.3V · {isCustomPcb ? "CARRIER PCB" : "BREAKOUT"}
              </text>
              <text
                x={mcuX + mcuW / 2}
                y={mcuY + mcuH / 2 + 20}
                textAnchor="middle"
                fill="rgba(246,245,240,0.55)"
                fontSize="7.5"
                fontFamily="var(--font-mono), monospace"
              >
                {analysis.wiring.length} NETS
              </text>
            </g>

            {/* Left & Right Peripheral Nodes */}
            {schematicNodes.map((node) => {
              const isLeft = node.side === "left";
              const countOnSide = isLeft ? leftNodes.length : rightNodes.length;
              const spacing = (svgHeight - 28) / Math.max(countOnSide, 1);
              const cy = 14 + spacing * node.index + spacing / 2;
              const bx = isLeft ? 8 : 264;
              const bw = 84;
              const bh = 36;

              const nodeActive = node.connections.some(
                (c) => hoveredWireId === c.id || hoveredBus === c.bus,
              );

              return (
                <g
                  key={node.id}
                  onMouseEnter={() =>
                    setHoveredWireId(node.connections[0]?.id ?? null)
                  }
                  onMouseLeave={() => setHoveredWireId(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={bx}
                    y={cy - bh / 2}
                    width={bw}
                    height={bh}
                    rx="6"
                    fill="#fcfbf8"
                    stroke={nodeActive ? "#FA511B" : "rgba(35,36,33,0.22)"}
                    strokeWidth={nodeActive ? 1.4 : 1}
                  />
                  <text
                    x={bx + 6}
                    y={cy - 2}
                    fill="#232421"
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="var(--font-sans), sans-serif"
                  >
                    {node.label.length > 13
                      ? `${node.label.slice(0, 12)}…`
                      : node.label}
                  </text>
                  <text
                    x={bx + 6}
                    y={cy + 10}
                    fill="#767770"
                    fontSize="7.5"
                    fontFamily="var(--font-mono), monospace"
                  >
                    {node.sublabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Pin-to-Pin Signal Table */}
        <div className="border-t border-[rgba(35,36,33,0.08)] max-h-[138px] overflow-y-auto studio-scroll divide-y divide-[rgba(35,36,33,0.06)]">
          {analysis.wiring.map((wire) => {
            const active = hoveredWireId === wire.id || hoveredBus === wire.bus;
            return (
              <div
                key={wire.id}
                onMouseEnter={() => setHoveredWireId(wire.id)}
                onMouseLeave={() => setHoveredWireId(null)}
                className="flex items-center justify-between gap-2 px-3 py-1.5 text-[10.5px] transition-colors"
                style={{
                  backgroundColor: active
                    ? "rgba(250, 81, 27, 0.06)"
                    : "transparent",
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-[6px] w-[6px] shrink-0 rounded-full"
                    style={{ backgroundColor: wire.color || BUS_COLORS[wire.bus] }}
                  />
                  <span className="truncate font-medium text-[#232421]">
                    {wire.to}
                  </span>
                </div>
                <span className="mono-num shrink-0 text-[9.5px] text-[#62635d]">
                  {wire.signal}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Carrier PCB Panel */}
      <section
        className="rounded-[12px] p-3"
        style={{
          backgroundColor: isCustomPcb ? "#fcfbf8" : "#f6f5f0",
          border: isCustomPcb
            ? "1px solid rgba(250, 81, 27, 0.35)"
            : "1px solid var(--hairline)",
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-[#FA511B]" />
            <span className="text-[12px] font-semibold text-[#232421]">
              Custom Carrier PCB
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#b86c16]/12 px-2 py-0.5 mono-num text-[9px] font-medium text-[#b86c16]">
            <ShieldAlert className="h-2.5 w-2.5" />
            Unverified until first article
          </span>
        </div>

        {/* Key Specs Grid */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          <div className="rounded-[8px] bg-[#f3f1ec] px-2 py-1.5">
            <span className="engraved-label block !text-[8.5px]">Board</span>
            <span className="mono-num text-[11px] font-medium text-[#232421]">
              {analysis.customPcb.boardWidthMm}×{analysis.customPcb.boardDepthMm}mm
            </span>
          </div>
          <div className="rounded-[8px] bg-[#f3f1ec] px-2 py-1.5">
            <span className="engraved-label block !text-[8.5px]">Stackup</span>
            <span className="mono-num text-[11px] font-medium text-[#232421]">
              {analysis.customPcb.layers}L FR-4 1.6mm
            </span>
          </div>
          <div className="rounded-[8px] bg-[#347252]/10 px-2 py-1.5">
            <span className="engraved-label block !text-[8.5px] !text-[#347252]">
              Slimmer
            </span>
            <span className="mono-num text-[11px] font-semibold text-[#347252]">
              −{analysis.customPcb.enclosureHeightSavingsMm}mm Z
            </span>
          </div>
        </div>

        {/* Fab pricing estimate */}
        <div className="mt-2 flex items-center justify-between rounded-[8px] bg-[#f3f1ec] px-2.5 py-1.5 text-[10.5px]">
          <div className="flex items-center gap-1.5 text-[#62635d]">
            <Layers className="h-3 w-3" />
            <span>JLCPCB / PCBWay (5 boards)</span>
          </div>
          <div className="mono-num text-[#232421]">
            <span className="font-medium">{analysis.customPcb.bareBoards5Usd}</span>
            <span className="text-[#767770]"> bare · </span>
            <span className="font-medium">{analysis.customPcb.assembled5Usd}</span>
            <span className="text-[#767770]"> PCBA</span>
          </div>
        </div>

        {isCustomPcb ? (
          <>
            {/* Interactive Bring-up Checklist */}
            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="engraved-label">First-Article Bring-Up</span>
                <span className="mono-num text-[9.5px] text-[#767770]">
                  Lead time {analysis.customPcb.leadTimeDays}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {analysis.customPcb.bringUpChecklist.map((step, idx) => {
                  const done = Boolean(checkedSteps[idx]);
                  return (
                    <label
                      key={idx}
                      className="flex items-start gap-2 rounded-[7px] bg-[#f6f5f0] px-2 py-1.5 text-[10.5px] text-[#232421] cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() =>
                          setCheckedSteps((prev) => ({
                            ...prev,
                            [idx]: !prev[idx],
                          }))
                        }
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded accent-[#347252] cursor-pointer"
                      />
                      <span className={done ? "line-through text-[#767770]" : ""}>
                        {step}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadPcbManifest}
              className="tactile-key mt-3 flex h-[32px] w-full items-center justify-center gap-1.5 rounded-[8px] text-[11px] font-medium text-[#232421] cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5 text-[#FA511B]" />
              <span>Download KiCad / Gerber Spec Manifest (.json)</span>
            </button>
          </>
        ) : (
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-[#62635d]">
              Eliminate jumper wires &amp; shave {analysis.customPcb.enclosureHeightSavingsMm}mm off height.
            </span>
            <button
              type="button"
              onClick={() => handleSetBuildMode("custom-pcb")}
              className="tactile-key shrink-0 rounded-[7px] px-2.5 py-1 text-[10.5px] font-medium text-[#232421] cursor-pointer"
            >
              Switch to PCB
            </button>
          </div>
        )}
      </section>

      {/* Starter Firmware Preview */}
      <section
        className="rounded-[12px] overflow-hidden"
        style={{
          backgroundColor: "#fcfbf8",
          border: "1px solid var(--hairline)",
        }}
      >
        <div className="flex items-center justify-between px-3 py-2 bg-[#f6f5f0]">
          <button
            type="button"
            onClick={() => setFirmwareOpen((o) => !o)}
            className="flex items-center gap-1.5 text-left cursor-pointer"
          >
            <Code2 className="h-3.5 w-3.5 text-[#62635d]" />
            <span className="engraved-label !text-[#232421]">
              Starter Firmware
            </span>
            <span className="mono-num text-[9.5px] text-[#767770]">
              ({isArduinoCode ? "Arduino / C++" : "CircuitPython"})
            </span>
            {firmwareOpen ? (
              <ChevronUp className="h-3 w-3 text-[#767770]" />
            ) : (
              <ChevronDown className="h-3 w-3 text-[#767770]" />
            )}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyFirmware}
              className="tactile-key inline-flex h-[24px] items-center gap-1 rounded-[6px] px-2 text-[10px] font-medium text-[#232421] cursor-pointer"
            >
              {copiedFirmware ? (
                <>
                  <Check className="h-2.5 w-2.5 text-[#347252]" />
                  <span className="text-[#347252]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-2.5 w-2.5 text-[#62635d]" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadFirmware}
              className="tactile-key inline-flex h-[24px] items-center gap-1 rounded-[6px] px-2 text-[10px] font-medium text-[#232421] cursor-pointer"
            >
              <Download className="h-2.5 w-2.5 text-[#62635d]" />
              <span>.{isArduinoCode ? "ino" : "py"}</span>
            </button>
          </div>
        </div>

        {firmwareOpen && (
          <div className="border-t border-[rgba(35,36,33,0.08)] bg-[#151916] p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="mono-num text-[9.5px] text-[#d9f2dc]/70 truncate">
                {design.firmwareStack}
              </span>
            </div>
            <pre className="studio-scroll max-h-[210px] overflow-auto mono-num text-[10.5px] leading-[1.5] text-[#d9f2dc] whitespace-pre">
              {firmwareCode}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
