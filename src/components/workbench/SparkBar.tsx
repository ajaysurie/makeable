"use client";

import React from "react";
import { ArrowRight, Layers, Loader2, Shuffle } from "lucide-react";
import type { SparkVibeLevel } from "@/types/hardware";

export interface SparkBarProps {
  prompt: string;
  onPromptChange: (v: string) => void;
  onSynthesize: (prompt: string) => void;
  isSynthesizing: boolean;
  sparkVibe?: SparkVibeLevel;
  onSparkVibeChange?: (level: SparkVibeLevel) => void;
  onOpenSparkDeck: () => void;
  onShuffle: () => void;
  sparkDeckOpen: boolean;
  synthBadge?: string;
}

export function SparkBar({
  prompt,
  onPromptChange,
  onSynthesize,
  isSynthesizing,
  onOpenSparkDeck,
  onShuffle,
  sparkDeckOpen,
  synthBadge,
}: SparkBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSynthesizing) return;
    onSynthesize(prompt);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="instrument @container relative flex h-[54px] w-full max-w-[620px] items-center gap-2 px-2.5 select-none"
      role="search"
      aria-label="Hardware idea prompt bar"
    >
      {/* Left: Imagine trigger */}
      <button
        type="button"
        onClick={onOpenSparkDeck}
        aria-label="Imagine & Invent"
        aria-expanded={sparkDeckOpen}
        title="Imagine new hardware ideas (D)"
        className="tactile-key relative flex h-[38px] shrink-0 items-center gap-1.5 rounded-[10px] px-2.5 text-[12px] font-medium text-[#232421] cursor-pointer"
        style={{
          borderColor: sparkDeckOpen ? "rgba(250, 81, 27, 0.55)" : undefined,
        }}
      >
        <Layers className="h-3.5 w-3.5 text-[#FA511B]" />
        <span className="hidden @min-[480px]:inline">Imagine</span>
      </button>

      {/* Center: Recessed warm-white input well */}
      <div
        className="@container/input relative flex h-[38px] min-w-0 flex-1 items-center rounded-[10px] px-3 transition-shadow focus-within:ring-1.5 focus-within:ring-[#FA511B]/55"
        style={{
          backgroundColor: "#fcfbf8",
          boxShadow:
            "inset 0 1.5px 3px rgba(37, 38, 33, 0.11), 0 1px 0 rgba(255, 255, 255, 0.9)",
          border: "1px solid rgba(37, 38, 33, 0.1)",
        }}
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Describe something to build or remix…"
          aria-label="Describe a hardware gadget"
          className="peer min-w-0 flex-1 bg-transparent text-[13px] text-[#232421] placeholder:text-transparent @min-[200px]/input:placeholder:text-[#767770] outline-none"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 hidden text-[13px] text-[#767770] peer-placeholder-shown:block @min-[200px]/input:peer-placeholder-shown:hidden"
        >
          <span className="hidden @min-[110px]/input:inline">Describe an idea…</span>
          <span className="@min-[110px]/input:hidden">Idea…</span>
        </span>
        {synthBadge && prompt && (
          <span className="mono-num ml-2 hidden shrink-0 rounded bg-[#e7e5df] px-1.5 py-0.5 text-[9.5px] font-medium text-[#62635d] @min-[420px]:inline-block">
            {synthBadge}
          </span>
        )}
      </div>

      {/* Right controls: Shuffle + Submit */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onShuffle}
          title="Next build"
          aria-label="Next build"
          className="tactile-key flex h-[38px] w-[36px] items-center justify-center rounded-[10px] text-[#62635d] hover:text-[#232421] cursor-pointer"
        >
          <Shuffle className="h-3.5 w-3.5" />
        </button>

        <button
          type="submit"
          disabled={isSynthesizing}
          title="Generate build (Enter)"
          aria-label="Generate build"
          className="tactile-key-signal flex h-[38px] w-[38px] items-center justify-center rounded-[10px] cursor-pointer disabled:opacity-75"
        >
          {isSynthesizing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowRight className="h-4 w-4 stroke-[2.25]" />
          )}
        </button>
      </div>
    </form>
  );
}
