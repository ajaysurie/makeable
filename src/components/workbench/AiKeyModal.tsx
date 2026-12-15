"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ByokSettings } from "@/types/hardware";

export interface AiServerStatus {
  serverKeyConfigured: boolean;
  provider: string | null;
  model: string | null;
  limit: number;
  remaining: number;
  resetAt: string;
  isLocalhost?: boolean;
}

export function detectByokSummary(byok: ByokSettings): {
  active: boolean;
  providerLabel: string;
  modelHint: string;
} {
  const trimmed = byok.apiKey.trim();
  if (byok.provider === "ollama") {
    return { active: true, providerLabel: "Ollama", modelHint: "Local model" };
  }
  if (byok.provider === "claude-cli") {
    return { active: true, providerLabel: "Claude CLI", modelHint: "Local subscription" };
  }
  if (byok.provider === "codex-cli") {
    return { active: true, providerLabel: "Codex CLI", modelHint: "Local subscription" };
  }
  if (!trimmed) {
    return { active: false, providerLabel: "None", modelHint: "" };
  }
  if (byok.provider === "gateway" || (byok.provider === "auto" && trimmed.startsWith("vck_"))) {
    return { active: true, providerLabel: "AI Gateway", modelHint: "google/gemini-4-hydrogen" };
  }
  if (byok.provider === "openrouter" || (byok.provider === "auto" && trimmed.startsWith("sk-or-"))) {
    return { active: true, providerLabel: "OpenRouter", modelHint: "google/gemini-3.8-flash" };
  }
  if (byok.provider === "anthropic" || (byok.provider === "auto" && trimmed.startsWith("sk-ant-"))) {
    return { active: true, providerLabel: "Anthropic", modelHint: "claude-sonnet-5-5" };
  }
  if (byok.provider === "gemini" || (byok.provider === "auto" && trimmed.startsWith("AIza"))) {
    return { active: true, providerLabel: "Gemini", modelHint: "gemini-4-neon" };
  }
  return { active: true, providerLabel: "OpenAI", modelHint: "gpt-6.3-astra" };
}

export interface AiQuotaPillProps {
  byok: ByokSettings;
  serverStatus: AiServerStatus | null;
  onClick: () => void;
  variant?: "gallery" | "studio";
}

export function AiQuotaPill({
  byok,
  serverStatus,
  onClick,
  variant = "gallery",
}: AiQuotaPillProps) {
  const ownKey = useMemo(() => detectByokSummary(byok), [byok]);
  const hasServer = Boolean(serverStatus?.serverKeyConfigured);
  const remaining = serverStatus?.remaining ?? 0;
  const limit = serverStatus?.limit ?? 5;

  let dotColor = "#FA511B";
  let desktopLabel = "Add AI Key";
  let mobileLabel = "AI Key";
  let titleText =
    "Plug in your OpenAI, Gemini, or Anthropic API key for frontier AI invention & remixes";

  if (ownKey.active) {
    dotColor = "#347252";
    desktopLabel = `Own Key · ${ownKey.providerLabel}`;
    mobileLabel = "Own Key";
    titleText = `Using your ${ownKey.providerLabel} key (${ownKey.modelHint}) — unlimited AI runs`;
  } else if (hasServer) {
    if (remaining > 0) {
      dotColor = "#347252";
      desktopLabel = `${remaining}/${limit} AI left`;
      mobileLabel = `${remaining}/${limit}`;
      titleText = `${remaining} of ${limit} free daily frontier AI runs left (${serverStatus?.model ?? "frontier"}) — click to add your own key`;
    } else {
      dotColor = "#FA511B";
      desktopLabel = `0/${limit} AI · Add Key`;
      mobileLabel = `0/${limit}`;
      titleText =
        "Daily free AI quota reached — click to add your own API key for unlimited runs";
    }
  }

  const heightClass =
    variant === "studio"
      ? "h-9 rounded-xl px-2 min-[440px]:px-2.5"
      : "h-[34px] md:h-[36px] rounded-full px-2.5 sm:px-3";

  return (
    <button
      type="button"
      onClick={onClick}
      title={titleText}
      aria-label={titleText}
      className={`tactile-key flex ${heightClass} shrink-0 items-center gap-1.5 whitespace-nowrap text-[11.5px] font-medium text-[#232421] cursor-pointer`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: dotColor }}
      />
      <KeyRound
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: ownKey.active ? "#347252" : "#FA511B" }}
      />
      <span className="hidden lg:inline">{desktopLabel}</span>
      <span
        className={`mono-num text-[11px] lg:hidden ${
          variant === "studio" ? "hidden min-[440px]:inline" : ""
        }`}
      >
        {mobileLabel}
      </span>
    </button>
  );
}

export interface AiKeyModalProps {
  open: boolean;
  onClose: () => void;
  byok: ByokSettings;
  onChangeByok: (next: ByokSettings) => void;
  serverStatus: AiServerStatus | null;
}

export function AiKeyModal({
  open,
  onClose,
  byok,
  onChangeByok,
  serverStatus,
}: AiKeyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draftProvider, setDraftProvider] = useState<ByokSettings["provider"]>(byok.provider);
  const [draftKey, setDraftKey] = useState<string>(byok.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftProvider(byok.provider);
      setDraftKey(byok.apiKey);
      setJustSaved(false);
    }
  }, [open, byok.apiKey, byok.provider]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  const draftSummary = useMemo(
    () => detectByokSummary({ provider: draftProvider, apiKey: draftKey }),
    [draftProvider, draftKey]
  );
  const savedSummary = useMemo(() => detectByokSummary(byok), [byok]);

  if (!open) return null;

  const hasServer = Boolean(serverStatus?.serverKeyConfigured);
  const remaining = serverStatus?.remaining ?? 0;
  const limit = serverStatus?.limit ?? 5;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onChangeByok({
      provider: draftProvider,
      apiKey: draftKey.trim(),
    });
    setJustSaved(true);
    window.setTimeout(() => {
      onClose();
    }, 450);
  };

  const handleClear = () => {
    setDraftKey("");
    setDraftProvider("auto");
    onChangeByok({ provider: "auto", apiKey: "" });
    setJustSaved(false);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="AI Engine & API Key"
      className="fixed inset-0 m-auto h-dvh max-h-none w-screen max-w-none items-center justify-center bg-transparent p-3 text-[#232421] open:flex backdrop:bg-[#232421]/35 backdrop:backdrop-blur-[6px]"
      onClick={onClose}
      onCancel={onClose}
    >
      <div
        className="instrument-sheet w-[min(520px,96vw)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#232421]/10 bg-[#F6F5F0] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#232421]/12 bg-[#FCFBF8] shadow-xs">
              <Sparkles className="h-4 w-4 text-[#FA511B]" />
            </span>
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.035em] leading-tight">
                Frontier AI &amp; API Key
              </h2>
              <p className="text-[11.5px] text-[#62635D]">
                Use free daily ideas or bring your own key for unlimited runs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Key settings"
            className="tactile-key flex h-8 w-8 items-center justify-center rounded-lg text-[#232421] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 bg-[#FCFBF8] p-5">
          {/* Current Status Card */}
          {savedSummary.active ? (
            <div className="rounded-xl border border-[#347252]/30 bg-[#347252]/[0.07] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#23543A]">
                  <span className="h-2 w-2 rounded-full bg-[#347252]" />
                  Your {savedSummary.providerLabel} key is active
                </span>
                <span className="mono-num rounded-full bg-[#347252]/12 px-2 py-0.5 text-[10.5px] font-medium text-[#23543A]">
                  UNLIMITED
                </span>
              </div>
              <p className="mt-1 text-[12px] text-[#4C4D48]">
                Default model: <span className="mono-num font-medium text-[#232421]">{savedSummary.modelHint}</span>.
                Powers custom prompt synthesis, Visual-First Imagine, AI Remixes, and photoreal renders.
              </p>
            </div>
          ) : hasServer ? (
            <div className="rounded-xl border border-[#232421]/12 bg-[#F6F5F0] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold text-[#232421]">
                  Free shared AI quota today
                </span>
                <span
                  className={`mono-num rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    remaining > 0
                      ? "bg-[#347252]/12 text-[#2A5E43]"
                      : "bg-[#FA511B]/12 text-[#AA3108]"
                  }`}
                >
                  {remaining} / {limit} left
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#232421]/10">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(0, Math.min(100, (remaining / Math.max(1, limit)) * 100))}%`,
                    backgroundColor: remaining > 0 ? "#347252" : "#FA511B",
                  }}
                />
              </div>
              <p className="mt-2 text-[11.5px] text-[#62635D]">
                Running on <span className="mono-num text-[#232421]">{serverStatus?.model ?? "frontier AI"}</span>.
                Paste your own key below for unlimited generations.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#FA511B]/25 bg-[#FA511B]/[0.06] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#962A07]">
                  <span className="h-2 w-2 rounded-full bg-[#FA511B]" />
                  No server AI key configured — BYOK mode
                </span>
                <span className="mono-num rounded-full bg-[#FA511B]/12 px-2 py-0.5 text-[10px] font-medium text-[#AA3108]">
                  LOCAL ENGINE
                </span>
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#4C4D48]">
                Instant 3D Studio, physical remixes, Stage 1 live parts, and .3MF print exports work free with zero key.
                Add an OpenAI, Gemini, or Anthropic key below to unlock custom frontier AI invention and photoreal Studio renders.
              </p>
            </div>
          )}

          {/* BYOK Form */}
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="makeable-byok-key"
                  className="text-[12px] font-semibold text-[#232421]"
                >
                  Paste your API key
                </label>
                {draftKey.trim().length > 0 && (
                  <span className="mono-num rounded-full bg-[#347252]/10 px-2 py-0.5 text-[10px] font-medium text-[#2A5E43]">
                    {draftSummary.providerLabel} · {draftSummary.modelHint}
                  </span>
                )}
              </div>

              <div className="relative flex items-center">
                <input
                  id="makeable-byok-key"
                  type={showKey ? "text" : "password"}
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  placeholder="vck_... (AI Gateway), AIza... (Gemini), sk-or-... (OpenRouter), sk-..."
                  autoComplete="off"
                  spellCheck={false}
                  className="instrument-well w-full rounded-xl py-2.5 pr-10 pl-3 font-mono text-[12px] text-[#232421] outline-none placeholder:font-sans placeholder:text-[#767770] focus:ring-1.5 focus:ring-[#FA511B]/55"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-[#62635D] hover:bg-[#232421]/6 hover:text-[#232421] cursor-pointer"
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="makeable-byok-provider"
                  className="text-[11.5px] font-medium text-[#62635D]"
                >
                  Provider
                </label>
                <select
                  id="makeable-byok-provider"
                  value={draftProvider}
                  onChange={(e) =>
                    setDraftProvider(e.target.value as ByokSettings["provider"])
                  }
                  className="rounded-lg border border-[#232421]/14 bg-[#F6F5F0] px-2.5 py-1.5 text-[11.5px] font-medium text-[#232421] outline-none focus:border-[#FA511B]"
                >
                  <option value="auto">Auto-detect from key</option>
                  <option value="gateway">Vercel AI Gateway (any model)</option>
                  <option value="gemini">Google Gemini (gemini-4-neon / hydrogen)</option>
                  <option value="openrouter">OpenRouter (any model)</option>
                  <option value="openai">OpenAI (gpt-6.3-astra)</option>
                  <option value="anthropic">Anthropic (claude-sonnet-5-5)</option>
                  <option value="ollama">Local Ollama (localhost)</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                {savedSummary.active && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="tactile-key flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium text-[#AA3108] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
                <button
                  type="submit"
                  className="tactile-key-signal flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12px] font-medium cursor-pointer"
                >
                  {justSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-3.5 w-3.5" />
                      Save Key
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Privacy + Quick Key Links */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232421]/10 pt-3 text-[11px] text-[#62635D]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#347252]" />
              Saved only in your browser · never stored on our server
            </span>
            <div className="flex items-center gap-2.5">
              <a
                href="https://platform.openai.com/api-keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-[#232421] hover:text-[#FA511B]"
              >
                OpenAI <ExternalLink className="h-2.5 w-2.5" />
              </a>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-[#232421] hover:text-[#FA511B]"
              >
                Gemini <ExternalLink className="h-2.5 w-2.5" />
              </a>
              <a
                href="https://console.anthropic.com/settings/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-[#232421] hover:text-[#FA511B]"
              >
                Anthropic <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
