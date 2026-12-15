"use client";

import React, { useMemo, useState } from "react";
import { Check, Code2, Copy, Download } from "lucide-react";
import type { BomAnalysis, DeviceDesign } from "@/types/hardware";
import { generateBuildBriefPrompt } from "@/lib/hardware/buildPrompt";

export interface WiringPcbTabProps {
  design: DeviceDesign;
  analysis: BomAnalysis;
  onChangeDesign?: (updater: (prev: DeviceDesign) => DeviceDesign) => void;
}

export function WiringPcbTab({ design, analysis }: WiringPcbTabProps) {
  const [promptMode, setPromptMode] = useState<"standalone" | "agent">("standalone");
  const [copied, setCopied] = useState(false);

  const buildPrompt = useMemo(() => {
    const base = generateBuildBriefPrompt(design, analysis, "desk-proof");
    if (promptMode === "agent") {
      return `${base}\n\n## Connection mode: AI-Connected Thin Client\nInstead of running all logic locally on the board, keep the board thin: stream sensor/button/mic events over Wi-Fi (or local Tailscale) to my AI agent / server script, and let the agent drive the display, LED, or audio output.`;
    }
    return base;
  }, [analysis, design, promptMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const slug = design.id.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const blob = new Blob([buildPrompt], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-build-prompt.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-3 pb-3">
      {/* Standalone vs AI-Connected mode switch */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="engraved-label">HOW IT RUNS</span>
          <span className="text-[10.5px] text-[#62635D]">
            Paste into Claude, Codex, or Cursor
          </span>
        </div>
        <div className="instrument-well grid grid-cols-2 gap-1 p-1">
          <button
            type="button"
            onClick={() => setPromptMode("standalone")}
            className={`rounded-[6px] py-1.5 text-[11px] font-medium transition cursor-pointer ${
              promptMode === "standalone"
                ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                : "text-[#62635D] hover:text-[#232421]"
            }`}
          >
            Standalone on board
          </button>
          <button
            type="button"
            onClick={() => setPromptMode("agent")}
            className={`rounded-[6px] py-1.5 text-[11px] font-medium transition cursor-pointer ${
              promptMode === "agent"
                ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                : "text-[#62635D] hover:text-[#232421]"
            }`}
          >
            Connected to my AI agent
          </button>
        </div>
      </div>

      {/* Build Prompt Card */}
      <section className="overflow-hidden rounded-[12px] border border-[#232421]/10 bg-[#fcfbf8]">
        <div className="flex items-center justify-between bg-[#f6f5f0] px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Code2 className="h-3.5 w-3.5 text-[#FA511B]" />
            <span className="text-[11.5px] font-semibold text-[#232421]">
              Build Prompt
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="tactile-key-signal inline-flex h-[26px] items-center gap-1 rounded-[7px] px-2.5 text-[10.5px] font-medium cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy Prompt</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="tactile-key inline-flex h-[26px] items-center gap-1 rounded-[7px] px-2 text-[10.5px] font-medium text-[#232421] cursor-pointer"
            >
              <Download className="h-3 w-3 text-[#62635d]" />
              <span>.md</span>
            </button>
          </div>
        </div>

        <div className="border-t border-[#232421]/8 bg-[#151916] p-3">
          <pre className="studio-scroll max-h-[290px] overflow-auto mono-num text-[10.5px] leading-[1.5] text-[#d9f2dc] whitespace-pre-wrap">
            {buildPrompt}
          </pre>
        </div>
      </section>

      {/* Compact Pinout & Bus Reference */}
      {analysis.wiring.length > 0 && (
        <section className="rounded-[12px] border border-[#232421]/10 bg-[#FCFBF8] p-3">
          <div className="engraved-label mb-2">CONNECTIONS</div>
          <div className="space-y-1.5">
            {analysis.wiring.map((wire) => (
              <div
                key={wire.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#F6F5F0] px-2.5 py-1.5 text-[11px]"
              >
                <span className="min-w-0 truncate text-[#232421]">
                  {wire.from} → {wire.to}
                </span>
                <span className="mono-num shrink-0 text-[10px] text-[#62635D]">
                  {wire.bus} · {wire.signal}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
