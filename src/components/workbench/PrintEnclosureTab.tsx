"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Layers,
  PauseCircle,
  Printer,
  Ruler,
  ShieldCheck,
} from "lucide-react";
import type { DeviceDesign } from "@/types/hardware";
import {
  exportEnclosureStlBlob,
  generateOpenScadSource,
} from "@/lib/cad/enclosureGeometry";
import {
  PRINTER_PROFILES,
  runFdmPhysicsLint,
  type PrinterProfileId,
} from "@/lib/cad/fdmLinter";
import {
  exportBambuThreeMfBlob,
  exportFitTestCouponStlBlob,
} from "@/lib/cad/threeMfExporter";

export interface PrintEnclosureTabProps {
  design: DeviceDesign;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PrintEnclosureTab({ design }: PrintEnclosureTabProps) {
  const [printer, setPrinter] = useState<PrinterProfileId>("bambu-p2s");
  const [showAllChecks, setShowAllChecks] = useState(true);
  const [showScad, setShowScad] = useState(false);
  const [copiedScad, setCopiedScad] = useState(false);

  const lint = useMemo(
    () => runFdmPhysicsLint(design, printer),
    [design, printer],
  );
  const scadSource = useMemo(() => generateOpenScadSource(design), [design]);

  const slug = `${design.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${design.id}`;

  const handleDownload3mf = () => {
    const blob = exportBambuThreeMfBlob(design);
    triggerBlobDownload(blob, `${slug}-bambu-plate.3mf`);
  };

  const handleDownloadFitCoupon = () => {
    const blob = exportFitTestCouponStlBlob(design);
    triggerBlobDownload(blob, `${slug}-fit-test-coupon.stl`);
  };

  const handleDownloadStl = (part: "top" | "bottom" | "combined") => {
    const blob = exportEnclosureStlBlob(design, part);
    const suffix =
      part === "top"
        ? "top-shell"
        : part === "bottom"
          ? "bottom-shell"
          : "complete-enclosure";
    triggerBlobDownload(blob, `${slug}-${suffix}.stl`);
  };

  const handleCopyScad = async () => {
    try {
      await navigator.clipboard.writeText(scadSource);
      setCopiedScad(true);
      setTimeout(() => setCopiedScad(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadScad = () => {
    const blob = new Blob([scadSource], { type: "text/plain;charset=utf-8" });
    triggerBlobDownload(blob, `${slug}-enclosure.scad`);
  };

  const passCount = lint.checks.filter((c) => c.status === "pass").length;

  return (
    <div className="studio-scroll h-full space-y-3.5 overflow-y-auto px-5 py-4">
      {/* Printer Profile Selector (Bambu P2S / H2D / Prusa MK4S) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="engraved-label">TARGET PRINTER PROFILE</span>
          <span className="mono-num text-[9.5px] text-[#62635D]">
            {PRINTER_PROFILES[printer].bedX}×{PRINTER_PROFILES[printer].bedY}×{PRINTER_PROFILES[printer].bedZ} mm
          </span>
        </div>
        <div className="instrument-well grid grid-cols-3 gap-1 p-1">
          {(Object.keys(PRINTER_PROFILES) as PrinterProfileId[]).map((id) => {
            const prof = PRINTER_PROFILES[id];
            const active = printer === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setPrinter(id)}
                className={`rounded-md px-2 py-1.5 text-[10.5px] font-medium transition ${
                  active
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                {prof.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Panda-Panda-Panda 10-Check Deterministic FDM Physics Gate */}
      <div className="rounded-xl border border-[#232421]/12 bg-[#FCFBF8] p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              {lint.verdict === "READY TO SLICE" ? (
                <ShieldCheck className="h-4 w-4 text-[#347252]" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-[#B86C16]" />
              )}
              <span className="text-[12.5px] font-semibold text-[#232421]">
                FDM Physics Gate · {passCount}/{lint.checks.length} Pass
              </span>
            </div>
            <div className="mono-num mt-0.5 text-[10px] text-[#62635D]">
              RECEIPT #{lint.receiptHash} · {lint.triangleCount.toLocaleString()} tris
            </div>
          </div>

          <span
            className={`mono-num rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${
              lint.verdict === "READY TO SLICE"
                ? "bg-[#347252]/12 text-[#347252]"
                : lint.verdict === "NEEDS ATTENTION"
                  ? "bg-[#B86C16]/12 text-[#8F520E]"
                  : "bg-[#FA511B]/12 text-[#AA3108]"
            }`}
          >
            {lint.verdict}
          </span>
        </div>

        {/* Print time & filament metrics */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#F6F5F0] px-2.5 py-1.5">
            <div className="engraved-label text-[8.5px]">FILAMENT</div>
            <div className="mono-num text-[12px] font-semibold text-[#232421]">
              ~{lint.estimatedGrams} g
            </div>
          </div>
          <div className="rounded-lg bg-[#F6F5F0] px-2.5 py-1.5">
            <div className="engraved-label text-[8.5px]">EST. TIME</div>
            <div className="mono-num text-[12px] font-semibold text-[#232421]">
              {(lint.estimatedMinutes / 60).toFixed(1)} h
            </div>
          </div>
          <div className="rounded-lg bg-[#F6F5F0] px-2.5 py-1.5">
            <div className="engraved-label text-[8.5px]">WALL / LAYER</div>
            <div className="mono-num text-[12px] font-semibold text-[#232421]">
              {design.dimensions.wall} / 0.20
            </div>
          </div>
        </div>

        {/* Magnet Pause-at-Z callout */}
        {lint.pauseAtZMm !== null && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#FA511B]/25 bg-[#FA511B]/8 px-2.5 py-2 text-[11px] text-[#AA3108]">
            <PauseCircle className="h-4 w-4 shrink-0" />
            <div>
              <span className="font-mono font-semibold">
                --pause-z {lint.pauseAtZMm.toFixed(2)} mm
              </span>{" "}
              — Pause print to drop in 10×3mm N52 magnets before bridging closes pockets.
            </div>
          </div>
        )}

        {/* Expandable 10 physics checks */}
        <button
          type="button"
          onClick={() => setShowAllChecks((v) => !v)}
          className="mt-2.5 flex w-full items-center justify-between border-t border-[#232421]/8 pt-2 font-mono text-[10px] uppercase tracking-wider text-[#62635D] hover:text-[#232421]"
        >
          <span>10-Point Geometry &amp; Overhang Audit</span>
          {showAllChecks ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showAllChecks && (
          <div className="mt-2 space-y-1.5">
            {lint.checks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-[#F6F5F0]/75 px-2.5 py-1.5 text-[10.5px]"
              >
                <div className="flex items-start gap-1.5">
                  {chk.status === "pass" ? (
                    <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#347252]" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#B86C16]" />
                  )}
                  <div>
                    <div className="font-medium text-[#232421]">
                      {chk.label}
                    </div>
                    <div className="text-[10px] text-[#62635D]">
                      {chk.detail}
                    </div>
                  </div>
                </div>
                <span className="mono-num shrink-0 text-[10px] font-medium text-[#232421]">
                  {chk.metric}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AMS Multi-Color Filament Slot Mapping */}
      <div className="rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 engraved-label">
            <Layers className="h-3 w-3 text-[#FA511B]" />
            AMS MULTI-COLOR SPOOL MAP
          </span>
          <span className="mono-num text-[9.5px] text-[#62635D]">
            {lint.amsSlots.length} SLOTS
          </span>
        </div>
        <div className="space-y-1.5">
          {lint.amsSlots.map((slot) => (
            <div
              key={slot.slot}
              className="flex items-center justify-between rounded-lg bg-[#FCFBF8] px-2.5 py-1.5 text-[11px]"
            >
              <div className="flex items-center gap-2">
                <span className="mono-num rounded bg-[#E7E5DF] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#232421]">
                  A{slot.slot}
                </span>
                <span
                  className="h-3.5 w-3.5 rounded-full border border-[#232421]/20"
                  style={{ backgroundColor: slot.hex }}
                />
                <div>
                  <span className="font-medium text-[#232421]">
                    {slot.role}
                  </span>
                  <span className="ml-1.5 text-[10px] text-[#62635D]">
                    {slot.colorName} ({slot.material})
                  </span>
                </div>
              </div>
              <span className="mono-num text-[10.5px] text-[#62635D]">
                ~{slot.grams}g
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Primary Bambu .3MF & Stepped Fit-Test Coupon Exports */}
      <div className="space-y-2">
        <div className="engraved-label">
          BAMBU-READY EXPORTS (1:1 MILLIMETERS, Z=0)
        </div>

        <button
          type="button"
          onClick={handleDownload3mf}
          className="tactile-key-signal flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-medium"
        >
          <Printer className="h-4 w-4" />
          <span>Download Bambu Multi-Body Plate (.3MF)</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadFitCoupon}
          className="tactile-key flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left"
        >
          <div className="flex items-center gap-2">
            <Ruler className="h-4 w-4 text-[#FA511B]" />
            <div>
              <div className="text-[11.5px] font-semibold text-[#232421]">
                8-Min Stepped Fit-Test Coupon (.STL)
              </div>
              <div className="text-[10px] text-[#62635D]">
                Test Ø3.9 / 4.0 / 4.1mm M2.5 inserts &amp; USB-C fit before full print
              </div>
            </div>
          </div>
          <Download className="h-3.5 w-3.5 text-[#62635D]" />
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => handleDownloadStl("top")}
            className="tactile-key flex flex-col items-start rounded-xl p-2.5 text-left"
          >
            <div className="flex w-full items-center justify-between">
              <Box className="h-3.5 w-3.5 text-[#62635D]" />
              <Download className="h-3 w-3 text-[#62635D]" />
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-[#232421]">
              Top Shell
            </div>
            <div className="font-mono text-[9px] text-[#62635D]">.STL</div>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStl("bottom")}
            className="tactile-key flex flex-col items-start rounded-xl p-2.5 text-left"
          >
            <div className="flex w-full items-center justify-between">
              <Box className="h-3.5 w-3.5 text-[#62635D]" />
              <Download className="h-3 w-3 text-[#62635D]" />
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-[#232421]">
              Bottom Shell
            </div>
            <div className="font-mono text-[9px] text-[#62635D]">.STL</div>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStl("combined")}
            className="tactile-key flex flex-col items-start rounded-xl p-2.5 text-left"
          >
            <div className="flex w-full items-center justify-between">
              <Layers className="h-3.5 w-3.5 text-[#62635D]" />
              <Download className="h-3 w-3 text-[#62635D]" />
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-[#232421]">
              Both Shells
            </div>
            <div className="font-mono text-[9px] text-[#62635D]">.STL</div>
          </button>
        </div>
      </div>

      {/* Parametric OpenSCAD Source */}
      <div className="rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowScad((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#232421]"
          >
            <span className="font-mono">&lt;/&gt;</span>
            <span>Parametric OpenSCAD</span>
            {showScad ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#62635D]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[#62635D]" />
            )}
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyScad}
              className="tactile-key inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] text-[#232421]"
            >
              {copiedScad ? (
                <Check className="h-3 w-3 text-[#347252]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedScad ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadScad}
              className="tactile-key inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] text-[#232421]"
            >
              <Download className="h-3 w-3" />
              <span>.SCAD</span>
            </button>
          </div>
        </div>
        {showScad && (
          <pre className="studio-scroll mt-2.5 max-h-56 overflow-auto rounded-lg bg-[#1C1F1D] p-3 font-mono text-[10px] leading-relaxed text-[#D9F2DC]">
            {scadSource}
          </pre>
        )}
      </div>
    </div>
  );
}
