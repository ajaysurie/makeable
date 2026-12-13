"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code,
  Copy,
  Download,
  Layers,
  Loader2,
} from "lucide-react";
import type { DeviceDesign } from "@/types/hardware";
import {
  exportEnclosureStlBlob,
  generateOpenScadSource,
  getEnclosureClearanceReport,
} from "@/lib/cad/enclosureGeometry";

export interface PrintEnclosureTabProps {
  design: DeviceDesign;
}

type StlPart = "top" | "bottom" | "combined";

export function PrintEnclosureTab({ design }: PrintEnclosureTabProps) {
  const [exportingPart, setExportingPart] = useState<StlPart | null>(null);
  const [exportedPart, setExportedPart] = useState<StlPart | null>(null);
  const [scadOpen, setScadOpen] = useState(false);
  const [copiedScad, setCopiedScad] = useState(false);

  const report = useMemo(() => getEnclosureClearanceReport(design), [design]);
  const scadSource = useMemo(() => generateOpenScadSource(design), [design]);

  const slug = useMemo(
    () =>
      `${design.code}-${design.name}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, ""),
    [design.code, design.name],
  );

  const handleDownloadStl = (part: StlPart) => {
    setExportingPart(part);
    window.setTimeout(() => {
      try {
        const blob = exportEnclosureStlBlob(design, part);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${slug}-${part}-shell.stl`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setExportedPart(part);
        window.setTimeout(() => setExportedPart(null), 1800);
      } finally {
        setExportingPart(null);
      }
    }, 30);
  };

  const handleCopyScad = async () => {
    try {
      await navigator.clipboard.writeText(scadSource);
      setCopiedScad(true);
      window.setTimeout(() => setCopiedScad(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadScad = () => {
    const blob = new Blob([scadSource], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-enclosure.scad`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const profilePills = [
    { label: "Filament", value: design.printFilament },
    { label: "Wall", value: `${design.dimensions.wall.toFixed(1)} mm` },
    { label: "Infill", value: "15% Gyroid" },
    { label: "Est. Weight", value: `~${design.printGramsEst} g` },
    { label: "Print Time", value: `~${design.printHoursEst} h (A1/P1S)` },
    { label: "Inserts", value: "M2.5 · 4.0mm hole" },
  ];

  return (
    <div className="flex flex-col gap-3.5 pb-3">
      {/* Clearance & Fit Verification Card */}
      <section
        className="rounded-[12px] p-3"
        style={{
          backgroundColor: report.ok ? "#f6f5f0" : "rgba(184, 108, 22, 0.08)",
          border: report.ok
            ? "1px solid var(--hairline)"
            : "1px solid rgba(184, 108, 22, 0.32)",
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {report.ok ? (
              <CheckCircle2 className="h-4 w-4 text-[#347252]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[#b86c16]" />
            )}
            <div>
              <div className="text-[12px] font-semibold text-[#232421]">
                {report.ok
                  ? "Clearance & Fit Verified"
                  : "Tight Enclosure Clearance"}
              </div>
              <div className="mono-num text-[10px] text-[#62635d]">
                Outer {design.dimensions.width}×{design.dimensions.depth}×
                {design.dimensions.height} mm · R{design.dimensions.radius}
              </div>
            </div>
          </div>

          <span
            className="mono-num rounded-full px-2 py-0.5 text-[9.5px] font-medium"
            style={{
              backgroundColor: report.ok
                ? "rgba(52, 114, 82, 0.12)"
                : "rgba(184, 108, 22, 0.16)",
              color: report.ok ? "#347252" : "#b86c16",
            }}
          >
            {report.ok ? "PASS" : "CHECK"}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <div className="rounded-[8px] bg-[#fcfbf8] px-2.5 py-1.5 border border-[rgba(35,36,33,0.08)]">
            <span className="engraved-label block !text-[8.5px]">
              Internal Cavity
            </span>
            <span className="mono-num text-[13px] font-semibold text-[#232421]">
              {report.internalVolumeCm3.toFixed(1)}{" "}
              <span className="text-[10px] font-normal text-[#767770]">cm³</span>
            </span>
          </div>
          <div className="rounded-[8px] bg-[#fcfbf8] px-2.5 py-1.5 border border-[rgba(35,36,33,0.08)]">
            <span className="engraved-label block !text-[8.5px]">
              Z-Stack Clearance
            </span>
            <span
              className="mono-num text-[13px] font-semibold"
              style={{
                color:
                  report.clearanceMm >= 1.5
                    ? "#347252"
                    : report.clearanceMm >= 0
                      ? "#b86c16"
                      : "#aa3108",
              }}
            >
              {report.clearanceMm >= 0 ? "+" : ""}
              {report.clearanceMm.toFixed(1)}{" "}
              <span className="text-[10px] font-normal text-[#767770]">mm</span>
            </span>
          </div>
        </div>

        {report.warnings.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-1">
            {report.warnings.map((warn, idx) => (
              <li
                key={idx}
                className="flex items-start gap-1.5 text-[10.5px] leading-[1.35] text-[#62635d]"
              >
                <span className="mt-[5px] h-[4px] w-[4px] shrink-0 rounded-full bg-[#b86c16]" />
                <span>{warn}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Print Profile Summary Pills */}
      <section>
        <div className="flex items-center justify-between mb-1.5">
          <span className="engraved-label">Slicer Profile</span>
          <span className="mono-num text-[9.5px] text-[#767770]">
            0.20mm Layer · 0.4mm Nozzle
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {profilePills.map((pill) => (
            <div
              key={pill.label}
              className="rounded-[9px] px-2.5 py-1.5"
              style={{
                backgroundColor: "#f6f5f0",
                border: "1px solid var(--hairline)",
              }}
            >
              <span className="engraved-label block !text-[8.5px]">
                {pill.label}
              </span>
              <span className="mono-num text-[11px] font-medium text-[#232421]">
                {pill.value}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Real Binary .STL Downloads */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <span className="engraved-label">3D-Printable Binary STL (1:1 mm)</span>
          <span className="mono-num text-[9.5px] text-[#767770]">
            Slicer-Ready Z=0
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  part: "top",
                  title: "Top Shell",
                  sub: "Face-down on PEI",
                },
                {
                  part: "bottom",
                  title: "Bottom Shell",
                  sub: "M2.5 bosses + vents",
                },
              ] as const
            ).map((item) => {
              const loading = exportingPart === item.part;
              const done = exportedPart === item.part;
              return (
                <button
                  key={item.part}
                  type="button"
                  onClick={() => handleDownloadStl(item.part)}
                  disabled={exportingPart !== null}
                  className="tactile-key flex flex-col items-start rounded-[10px] p-2.5 text-left cursor-pointer disabled:opacity-60"
                >
                  <div className="flex w-full items-center justify-between">
                    <Box className="h-3.5 w-3.5 text-[#62635d]" />
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FA511B]" />
                    ) : done ? (
                      <Check className="h-3.5 w-3.5 text-[#347252]" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[#767770]" />
                    )}
                  </div>
                  <span className="mt-1.5 text-[11.5px] font-medium text-[#232421]">
                    {item.title} (.STL)
                  </span>
                  <span className="text-[10px] text-[#767770]">{item.sub}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleDownloadStl("combined")}
            disabled={exportingPart !== null}
            className="tactile-key-signal flex h-[38px] w-full items-center justify-center gap-2 rounded-[10px] text-[12px] font-medium cursor-pointer disabled:opacity-60"
          >
            {exportingPart === "combined" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Generating Binary STL…</span>
              </>
            ) : exportedPart === "combined" ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Downloaded Complete Enclosure (.STL)</span>
              </>
            ) : (
              <>
                <Layers className="h-3.5 w-3.5" />
                <span>Download Complete Enclosure (.STL)</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Parametric OpenSCAD (.SCAD) */}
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
            onClick={() => setScadOpen((o) => !o)}
            className="flex items-center gap-1.5 text-left cursor-pointer"
          >
            <Code className="h-3.5 w-3.5 text-[#62635d]" />
            <span className="engraved-label !text-[#232421]">
              Parametric OpenSCAD
            </span>
            {scadOpen ? (
              <ChevronUp className="h-3 w-3 text-[#767770]" />
            ) : (
              <ChevronDown className="h-3 w-3 text-[#767770]" />
            )}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyScad}
              className="tactile-key inline-flex h-[24px] items-center gap-1 rounded-[6px] px-2 text-[10px] font-medium text-[#232421] cursor-pointer"
            >
              {copiedScad ? (
                <>
                  <Check className="h-2.5 w-2.5 text-[#347252]" />
                  <span className="text-[#347252]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-2.5 w-2.5 text-[#62635d]" />
                  <span>Copy .SCAD</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadScad}
              className="tactile-key inline-flex h-[24px] items-center gap-1 rounded-[6px] px-2 text-[10px] font-medium text-[#232421] cursor-pointer"
            >
              <Download className="h-2.5 w-2.5 text-[#62635d]" />
              <span>.SCAD</span>
            </button>
          </div>
        </div>

        {scadOpen && (
          <div className="border-t border-[rgba(35,36,33,0.08)] bg-[#151916] p-3">
            <pre className="studio-scroll max-h-[220px] overflow-auto mono-num text-[10.5px] leading-[1.5] text-[#d9f2dc] whitespace-pre">
              {scadSource}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
