"use client";

import React, { useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Sparkles,
} from "lucide-react";
import type {
  ByokSettings,
  DeviceDesign,
  RenderStudioSettings,
} from "@/types/hardware";
import { TactileSwitch } from "@/components/ui/TactileSwitch";

export interface RenderStudioTabProps {
  design: DeviceDesign;
  settings: RenderStudioSettings;
  onChangeSettings: (next: RenderStudioSettings) => void;
  onCaptureSnapshot: () => Promise<string | null> | string | null | void;
  byok: ByokSettings;
  onChangeByok: (next: ByokSettings) => void;
  lastSnapshotUrl?: string | null;
}

const TREATMENTS: Array<{
  id: RenderStudioSettings["treatment"];
  label: string;
  caption: string;
}> = [
  {
    id: "catalog",
    label: "Catalog",
    caption: "Clean cyclorama studio sweep",
  },
  {
    id: "desk",
    label: "Desk Context",
    caption: "Warm oak & daylight reference",
  },
  {
    id: "translucent",
    label: "Translucent X-Ray",
    caption: "Ghost shell revealing PCB & LiPo",
  },
  {
    id: "assembly",
    label: "Exploded Plate",
    caption: "Orthographic stack breakdown",
  },
];

const ASPECTS: Array<{
  id: RenderStudioSettings["aspect"];
  label: string;
  sub: string;
}> = [
  { id: "1:1", label: "1:1", sub: "Square" },
  { id: "4:5", label: "4:5", sub: "Portrait / X" },
  { id: "16:9", label: "16:9", sub: "Widescreen" },
];

const PROVIDERS: Array<{ id: ByokSettings["provider"]; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "claude-cli", label: "Claude Sub" },
  { id: "codex-cli", label: "Codex Sub" },
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "gemini", label: "Gemini" },
];

export function RenderStudioTab({
  design,
  settings,
  onChangeSettings,
  onCaptureSnapshot,
  byok,
  onChangeByok,
  lastSnapshotUrl,
}: RenderStudioTabProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [localSnapshotUrl, setLocalSnapshotUrl] = useState<string | null>(null);
  const [justCaptured, setJustCaptured] = useState(false);
  const [byokOpen, setByokOpen] = useState(Boolean(byok.apiKey));
  const [showKey, setShowKey] = useState(false);

  const [isRenderingConcept, setIsRenderingConcept] = useState(false);
  const [conceptImageUrl, setConceptImageUrl] = useState<string | null>(null);
  const [conceptNotice, setConceptNotice] = useState<string | null>(null);

  const previewUrl = localSnapshotUrl ?? lastSnapshotUrl ?? null;

  const specLine = `${design.code} · ${design.dimensions.width}×${design.dimensions.depth}×${design.dimensions.height} MM · DETENT STUDIO`;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const result = await onCaptureSnapshot();
      if (typeof result === "string" && result.length > 0) {
        setLocalSnapshotUrl(result);
      }
      setJustCaptured(true);
      window.setTimeout(() => setJustCaptured(false), 1800);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPreview = (url: string, suffix: string) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = `${design.code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${suffix}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRenderConcept = async () => {
    setIsRenderingConcept(true);
    setConceptNotice(null);
    try {
      const res = await fetch("/api/render-concept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          design,
          settings,
          provider: byok.provider,
          apiKey: byok.apiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        imageUrl?: string;
        note?: string;
        error?: string;
      };
      if (!res.ok) {
        setConceptNotice(data.error ?? "Concept render unavailable right now.");
      } else if (data.imageUrl) {
        setConceptImageUrl(data.imageUrl);
        setConceptNotice(data.note ?? null);
      } else {
        setConceptNotice(
          data.note ?? "Enter an OpenAI or Gemini API key to generate AI concept photography.",
        );
      }
    } catch {
      setConceptNotice("Could not reach /api/render-concept. Studio PNG export works offline.");
    } finally {
      setIsRenderingConcept(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {/* Studio Treatments */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <span className="engraved-label">Studio Treatment</span>
          <span className="mono-num text-[10px] text-[#767770]">Live 3D Stage</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {TREATMENTS.map((item) => {
            const active = settings.treatment === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  onChangeSettings({ ...settings, treatment: item.id })
                }
                className="relative flex flex-col items-start rounded-[10px] p-2.5 text-left transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "#fcfbf8" : "#f3f1ec",
                  border: active
                    ? "1px solid rgba(250, 81, 27, 0.55)"
                    : "1px solid rgba(37, 38, 33, 0.11)",
                  boxShadow: active
                    ? "inset 0 1px 0 rgba(255,255,255,0.95), 0 2px 6px rgba(250,81,27,0.08)"
                    : "inset 0 1px 0 rgba(255,255,255,0.7)",
                }}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-[12px] font-medium text-[#232421]">
                    {item.label}
                  </span>
                  <span
                    className="h-[6px] w-[6px] rounded-full transition-colors"
                    style={{
                      backgroundColor: active ? "#FA511B" : "rgba(35,36,33,0.16)",
                    }}
                  />
                </div>
                <span className="mt-1 text-[10.5px] leading-[1.35] text-[#62635d]">
                  {item.caption}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Aspect Ratio */}
      <section>
        <span className="engraved-label block mb-2">Aspect Ratio</span>
        <div className="instrument-well grid grid-cols-3 gap-1 p-1">
          {ASPECTS.map((aspect) => {
            const active = settings.aspect === aspect.id;
            return (
              <button
                key={aspect.id}
                type="button"
                onClick={() =>
                  onChangeSettings({ ...settings, aspect: aspect.id })
                }
                className="flex flex-col items-center justify-center rounded-[6px] py-1.5 transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "#fcfbf8" : "transparent",
                  boxShadow: active
                    ? "0 1px 2px rgba(35,36,33,0.1), inset 0 1px 0 rgba(255,255,255,0.95)"
                    : "none",
                }}
              >
                <span
                  className="mono-num text-[11.5px] font-medium"
                  style={{ color: active ? "#232421" : "#62635d" }}
                >
                  {aspect.label}
                </span>
                <span className="text-[9.5px] text-[#767770]">{aspect.sub}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Editorial Spec Frame Toggle */}
      <section
        className="rounded-[10px] p-3"
        style={{
          backgroundColor: "#f6f5f0",
          border: "1px solid var(--hairline)",
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-[#232421]">
              Editorial Spec Frame
            </div>
            <div className="text-[11px] text-[#62635d]">
              Braun hairline mat with device dimensions
            </div>
          </div>
          <TactileSwitch
            checked={settings.includeSpecFrame}
            onChange={(checked) =>
              onChangeSettings({ ...settings, includeSpecFrame: checked })
            }
            label="Include editorial spec frame"
          />
        </div>
        {settings.includeSpecFrame && (
          <div className="mt-2.5 rounded-[6px] border border-[rgba(35,36,33,0.12)] bg-[#fcfbf8] px-2.5 py-1.5">
            <span className="mono-num block truncate text-[9.5px] tracking-[0.07em] text-[#62635d]">
              {specLine}
            </span>
          </div>
        )}
      </section>

      {/* Primary Action: Export 2x Studio PNG */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={handleExport}
          disabled={isExporting}
          className="tactile-key-signal flex h-[40px] w-full items-center justify-center gap-2 rounded-[10px] text-[12.5px] font-medium cursor-pointer disabled:opacity-60"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Capturing 2× Studio Plate…</span>
            </>
          ) : justCaptured ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Exported 2× Studio PNG</span>
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5" />
              <span>Export 2× Studio PNG</span>
            </>
          )}
        </button>

        {/* Snapshot thumbnail preview */}
        {previewUrl && (
          <div
            className="overflow-hidden rounded-[10px] border border-[rgba(35,36,33,0.12)] bg-[#f3f1ec]"
          >
            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[rgba(35,36,33,0.08)]">
              <span className="engraved-label !text-[9px]">
                Latest Studio Capture · {settings.aspect}
              </span>
              <button
                type="button"
                onClick={() => handleDownloadPreview(previewUrl, "studio")}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#232421] hover:text-[#FA511B] cursor-pointer"
              >
                <Download className="h-3 w-3" />
                Save again
              </button>
            </div>
            <div className="p-2 flex justify-center bg-[#e8e6e0]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={`${design.name} studio snapshot`}
                className="max-h-[168px] w-auto rounded-[6px] border border-[rgba(35,36,33,0.1)] shadow-sm object-contain"
              />
            </div>
          </div>
        )}
      </div>

      {/* Optional AI Brain & Concept Render Settings (BYOK) */}
      <section
        className="rounded-[12px] overflow-hidden"
        style={{
          backgroundColor: "#f6f5f0",
          border: "1px solid var(--hairline)",
        }}
      >
        <button
          type="button"
          onClick={() => setByokOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left cursor-pointer hover:bg-[#efede6]/70 transition-colors"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-[#62635d]" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] font-medium text-[#232421]">
                  AI Brain &amp; Concept Render (BYOK)
                </span>
                {byok.apiKey.trim().length > 0 && (
                  <span className="mono-num rounded-full bg-[#347252]/12 px-1.5 py-[1px] text-[9px] font-medium text-[#347252]">
                    Active
                  </span>
                )}
              </div>
              <div className="text-[10.5px] text-[#767770]">
                Optional API key for frontier LLM synthesis &amp; concept art
              </div>
            </div>
          </div>
          {byokOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#767770]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#767770]" />
          )}
        </button>

        {byokOpen && (
          <div className="border-t border-[rgba(35,36,33,0.09)] px-3 py-3 flex flex-col gap-2.5 bg-[#fcfbf8]">
            <div>
              <label className="engraved-label block mb-1">Provider</label>
              <div className="grid grid-cols-3 gap-1">
                {PROVIDERS.map((p) => {
                  const active = byok.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangeByok({ ...byok, provider: p.id })}
                      className="rounded-[6px] py-1 text-[10.5px] font-medium transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? "#232421" : "#f1efe9",
                        color: active ? "#fcfbf8" : "#62635d",
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {byok.provider === "claude-cli" || byok.provider === "codex-cli" ? (
              <div className="rounded-lg border border-[#347252]/25 bg-[#347252]/8 px-2.5 py-2 text-[10.5px] leading-snug text-[#225138]">
                <span className="font-semibold">Localhost Subscription Bridge:</span>{" "}
                Uses your locally signed-in{" "}
                <span className="mono-num">
                  {byok.provider === "claude-cli" ? "claude -p" : "codex exec"}
                </span>{" "}
                CLI with zero API key. Automatically disabled outside{" "}
                <span className="mono-num">localhost</span>.
              </div>
            ) : byok.provider === "ollama" ? (
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="engraved-label block mb-1">Ollama URL</label>
                  <input
                    type="text"
                    value={byok.ollamaUrl ?? "http://127.0.0.1:11434/v1"}
                    onChange={(e) =>
                      onChangeByok({ ...byok, ollamaUrl: e.target.value })
                    }
                    className="instrument-well mono-num h-[30px] w-full px-2 text-[10.5px] text-[#232421] outline-none"
                  />
                </div>
                <div>
                  <label className="engraved-label block mb-1">Model</label>
                  <input
                    type="text"
                    value={byok.ollamaModel ?? "qwen2.5:1.5b"}
                    onChange={(e) =>
                      onChangeByok({ ...byok, ollamaModel: e.target.value })
                    }
                    className="instrument-well mono-num h-[30px] w-full px-2 text-[10.5px] text-[#232421] outline-none"
                  />
                </div>
              </div>
            ) : (
            <div>
              <label
                htmlFor="detent-byok-input"
                className="engraved-label block mb-1"
              >
                API Key (Stored Locally Only)
              </label>
              <div className="relative flex items-center">
                <input
                  id="detent-byok-input"
                  type={showKey ? "text" : "password"}
                  value={byok.apiKey}
                  onChange={(e) =>
                    onChangeByok({ ...byok, apiKey: e.target.value })
                  }
                  placeholder="sk-… / sk-ant-… / AIza…"
                  autoComplete="off"
                  spellCheck={false}
                  className="instrument-well mono-num h-[32px] w-full pl-2.5 pr-8 text-[11px] text-[#232421] placeholder:text-[#767770]/70 outline-none focus:ring-1 focus:ring-[#FA511B]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  className="absolute right-2 text-[#767770] hover:text-[#232421] cursor-pointer"
                >
                  {showKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-[10px] leading-[1.4] text-[#767770]">
                Kept only in your browser state/localStorage and forwarded solely
                to <span className="mono-num">/api/ideate</span>,{" "}
                <span className="mono-num">/api/synthesize</span>, and{" "}
                <span className="mono-num">/api/render-concept</span>.
              </p>
            </div>
            )}

            <button
              type="button"
              onClick={handleRenderConcept}
              disabled={isRenderingConcept}
              className="tactile-key flex h-[34px] w-full items-center justify-center gap-1.5 rounded-[8px] text-[11.5px] font-medium text-[#232421] cursor-pointer disabled:opacity-60"
            >
              {isRenderingConcept ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FA511B]" />
                  <span>Generating Concept Art…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#FA511B]" />
                  <span>Generate AI Concept Render</span>
                  <span className="mono-num ml-1 rounded bg-[#232421]/8 px-1.5 py-[1px] text-[9px] text-[#62635d]">
                    Concept Art
                  </span>
                </>
              )}
            </button>

            {conceptNotice && (
              <p className="rounded-[6px] bg-[#f3f1ec] px-2.5 py-1.5 text-[10.5px] text-[#62635d]">
                {conceptNotice}
              </p>
            )}

            {conceptImageUrl && (
              <div className="overflow-hidden rounded-[8px] border border-[rgba(35,36,33,0.12)] bg-[#f3f1ec]">
                <div className="flex items-center justify-between px-2.5 py-1 border-b border-[rgba(35,36,33,0.08)]">
                  <span className="inline-flex items-center gap-1 engraved-label !text-[9px] !text-[#aa3108]">
                    <Layers className="h-2.5 w-2.5" />
                    Concept Art · Non-CAD
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadPreview(conceptImageUrl, "concept-art")
                    }
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-[#232421] hover:text-[#FA511B] cursor-pointer"
                  >
                    <Download className="h-2.5 w-2.5" />
                    Save
                  </button>
                </div>
                <div className="p-2 flex justify-center bg-[#e8e6e0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={conceptImageUrl}
                    alt={`${design.name} AI concept render`}
                    className="max-h-[160px] w-auto rounded-[6px] object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
