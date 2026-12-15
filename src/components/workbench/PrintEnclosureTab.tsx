"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Printer,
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
import { exportBambuThreeMfBlob } from "@/lib/cad/threeMfExporter";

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
  const [copiedScad, setCopiedScad] = useState(false);

  const lint = useMemo(() => runFdmPhysicsLint(design, printer), [design, printer]);
  const scadSource = useMemo(() => generateOpenScadSource(design), [design]);
  const slug = design.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const handleDownload3mf = () => {
    const blob = exportBambuThreeMfBlob(design);
    triggerBlobDownload(blob, `${slug}-plate.3mf`);
  };

  const handleDownloadStl = (part: "top" | "bottom" | "combined") => {
    const blob = exportEnclosureStlBlob(design, part);
    triggerBlobDownload(blob, `${slug}-${part}.stl`);
  };

  const handleCopyScad = async () => {
    try {
      await navigator.clipboard.writeText(scadSource);
      setCopiedScad(true);
      window.setTimeout(() => setCopiedScad(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const passCount = lint.checks.filter((c) => c.status === "pass").length;

  return (
    <div className="studio-scroll h-full space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
      {/* Primary Print Summary + 1-Click .3MF Download */}
      <div className="rounded-xl border border-[#232421]/12 bg-[#FCFBF8] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <Printer className="h-4 w-4 text-[#FA511B]" />
              <span className="text-[13.5px] font-semibold text-[#232421]">
                Ready to print
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#62635D]">
              Two-part snap/screw shell packed flat for zero supports.
            </p>
          </div>
          <span
            className={`mono-num inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${
              lint.verdict === "READY TO SLICE"
                ? "bg-[#347252]/12 text-[#2A5E43]"
                : "bg-[#B86C16]/12 text-[#8F520E]"
            }`}
          >
            {lint.verdict === "READY TO SLICE" ? (
              <ShieldCheck className="h-3 w-3" />
            ) : (
              <AlertTriangle className="h-3 w-3" />
            )}
            {passCount}/{lint.checks.length} checks
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#F6F5F0] p-2.5 text-center">
          <div>
            <div className="engraved-label">TIME</div>
            <div className="mono-num mt-0.5 text-[12px] font-semibold text-[#232421]">
              ~{design.printHoursEst.toFixed(1)}h
            </div>
          </div>
          <div>
            <div className="engraved-label">FILAMENT</div>
            <div className="mono-num mt-0.5 text-[12px] font-semibold text-[#232421]">
              {design.printGramsEst}g
            </div>
          </div>
          <div>
            <div className="engraved-label">MATERIAL</div>
            <div className="mt-0.5 truncate text-[11px] font-semibold text-[#232421]">
              {design.printFilament}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload3mf}
          className="tactile-key-signal flex h-[40px] w-full items-center justify-center gap-2 rounded-xl text-[12.5px] font-medium cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Download .3MF Print Plate</span>
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => handleDownloadStl("top")}
            className="tactile-key h-8 rounded-lg text-[10.5px] font-medium text-[#232421] cursor-pointer"
          >
            Top .STL
          </button>
          <button
            type="button"
            onClick={() => handleDownloadStl("bottom")}
            className="tactile-key h-8 rounded-lg text-[10.5px] font-medium text-[#232421] cursor-pointer"
          >
            Base .STL
          </button>
          <button
            type="button"
            onClick={() => handleDownloadStl("combined")}
            className="tactile-key h-8 rounded-lg text-[10.5px] font-medium text-[#232421] cursor-pointer"
          >
            Full .STL
          </button>
        </div>
      </div>

      {/* Collapsible Print Details (Printer profile, FDM checks, OpenSCAD) */}
      <details className="group rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[11.5px] font-semibold text-[#232421]">
          <span>Print checks &amp; OpenSCAD source</span>
          <ChevronDown className="h-3.5 w-3.5 text-[#62635D] transition-transform group-open:rotate-180" />
        </summary>

        <div className="mt-3 space-y-3 border-t border-[#232421]/8 pt-3">
          <div className="instrument-well grid grid-cols-3 gap-1 p-1">
            {(Object.keys(PRINTER_PROFILES) as PrinterProfileId[]).map((id) => {
              const prof = PRINTER_PROFILES[id];
              const active = printer === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPrinter(id)}
                  className={`rounded-md px-2 py-1 text-[10.5px] font-medium transition cursor-pointer ${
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

          <div className="space-y-1.5">
            {lint.checks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-[#FCFBF8] px-2.5 py-1.5 text-[10.5px]"
              >
                <span className="font-medium text-[#232421]">{chk.label}</span>
                <span
                  className={`mono-num shrink-0 text-[10px] ${
                    chk.status === "pass" ? "text-[#347252]" : "text-[#AA3108]"
                  }`}
                >
                  {chk.status === "pass" ? "PASS" : "CHECK"}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopyScad()}
            className="tactile-key flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-medium text-[#232421] cursor-pointer"
          >
            {copiedScad ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#347252]" />
                <span>OpenSCAD Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#62635D]" />
                <span>Copy OpenSCAD Source</span>
              </>
            )}
          </button>
        </div>
      </details>
    </div>
  );
}
