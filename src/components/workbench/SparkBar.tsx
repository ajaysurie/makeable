"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Layers,
  Loader2,
  Shuffle,
} from "lucide-react";
import type { SparkVibeLevel } from "@/types/hardware";
import { SPARK_VIBE_META } from "@/lib/hardware/vibeEngine";

export interface SparkBarProps {
  prompt: string;
  onPromptChange: (v: string) => void;
  onSynthesize: (prompt: string) => void;
  isSynthesizing: boolean;
  sparkVibe: SparkVibeLevel;
  onSparkVibeChange: (level: SparkVibeLevel) => void;
  onOpenSparkDeck: () => void;
  onShuffle: () => void;
  sparkDeckOpen: boolean;
  synthBadge?: string;
}

const VIBE_LEVELS: SparkVibeLevel[] = [1, 2, 3, 4, 5];

export function SparkBar({
  prompt,
  onPromptChange,
  onSynthesize,
  isSynthesizing,
  sparkVibe,
  onSparkVibeChange,
  onOpenSparkDeck,
  onShuffle,
  sparkDeckOpen,
  synthBadge,
}: SparkBarProps) {
  const [vibeHovered, setVibeHovered] = useState(false);

  const activeMeta = SPARK_VIBE_META[sparkVibe];
  const dialAngleDeg = -110 + ((sparkVibe - 1) / 4) * 220;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSynthesizing) return;
    onSynthesize(prompt);
  };

  const cycleVibe = () => {
    const next = ((sparkVibe % 5) + 1) as SparkVibeLevel;
    onSparkVibeChange(next);
  };

  const handleVibeWheel = (e: React.WheelEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const dir = e.deltaY > 0 ? -1 : 1;
    const next = Math.min(5, Math.max(1, sparkVibe + dir)) as SparkVibeLevel;
    if (next !== sparkVibe) {
      onSparkVibeChange(next);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="instrument @container relative flex h-[58px] w-full max-w-[680px] items-center gap-2 px-2.5 select-none"
      role="search"
      aria-label="Hardware idea prompt bar"
    >
      {/* Left: Discover & Refine Capability Forge trigger */}
      <button
        type="button"
        onClick={onOpenSparkDeck}
        aria-label="Discover & Refine"
        aria-expanded={sparkDeckOpen}
        title="Discover Hardware Superpowers & Refine Product Idea (D)"
        className="tactile-key relative flex h-[40px] shrink-0 items-center gap-1.5 rounded-[10px] px-2 @min-[380px]:px-3 text-[12px] font-medium text-[#232421] cursor-pointer"
        style={{
          borderColor: sparkDeckOpen
            ? "rgba(250, 81, 27, 0.55)"
            : undefined,
        }}
      >
        <Layers
          className="h-3.5 w-3.5"
          style={{ color: "#FA511B" }}
        />
        <span className="hidden @min-[540px]:inline">Discover &amp; Refine</span>
        <span
          aria-hidden="true"
          className="h-[5px] w-[5px] rounded-full transition-colors"
          style={{
            backgroundColor: sparkDeckOpen ? "#FA511B" : "rgba(250,81,27,0.55)",
          }}
        />
      </button>

      {/* Center: Recessed warm-white input well */}
      <div
        className="@container/input relative flex h-[40px] min-w-0 flex-1 items-center rounded-[10px] px-3 transition-shadow focus-within:ring-1.5 focus-within:ring-[#FA511B]/55"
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
          placeholder="Describe an idea or twist a preset…"
          aria-label="Describe a hardware gadget"
          className="peer min-w-0 flex-1 bg-transparent text-[13px] text-[#232421] placeholder:text-transparent @min-[224px]/input:placeholder:text-[#767770] outline-none"
        />
        <span aria-hidden className="pointer-events-none absolute left-3 hidden text-[13px] text-[#767770] peer-placeholder-shown:block @min-[224px]/input:peer-placeholder-shown:hidden">
          <span className="hidden @min-[118px]/input:inline">Describe an idea…</span>
          <span className="@min-[118px]/input:hidden">Idea…</span>
        </span>
        {synthBadge && prompt && (
          <span className="mono-num ml-2 hidden shrink-0 rounded bg-[#e7e5df] px-1.5 py-0.5 text-[9.5px] font-medium text-[#62635d] @min-[460px]:inline-block">
            {synthBadge}
          </span>
        )}
      </div>

      {/* Right controls: 5-detent Vibe Dial, Shuffle, Vermilion Execute */}
      <div className="flex shrink-0 items-center gap-1.5">
        {/* Compact 5-detent Vibe Dial */}
        <div
          className="relative"
          onMouseEnter={() => setVibeHovered(true)}
          onMouseLeave={() => setVibeHovered(false)}
        >
          <button
            type="button"
            onClick={cycleVibe}
            onWheel={handleVibeWheel}
            onFocus={() => setVibeHovered(true)}
            onBlur={() => setVibeHovered(false)}
            aria-label={`Spark Vibe detent 0${sparkVibe}: ${activeMeta.label}. Click or scroll to change.`}
            className="tactile-key flex h-[40px] items-center gap-1.5 rounded-[10px] px-1.5 @min-[380px]:px-2.5 cursor-pointer"
          >
            {/* Mini machined 5-detent rotary indicator */}
            <div
              className="relative flex h-[22px] w-[22px] items-center justify-center rounded-full"
              style={{
                background:
                  "radial-gradient(circle at 35% 30%, #fcfbf7 0%, #e7e4dc 68%, #d2cfc4 100%)",
                border: "1px solid rgba(35,36,33,0.22)",
                boxShadow: "inset 0 1px 1px rgba(255,255,255,0.9), 0 1px 2px rgba(35,36,33,0.12)",
                transform: `rotate(${dialAngleDeg}deg)`,
                transition: "transform 140ms cubic-bezier(0.22, 0.78, 0.25, 1)",
              }}
            >
              <span
                className="absolute top-[2.5px] h-[6px] w-[2px] rounded-full bg-[#FA511B]"
              />
            </div>

            <div className="hidden flex-col items-start leading-none @min-[595px]:flex">
              <span className="engraved-label !text-[8px] !leading-[10px]">
                Vibe
              </span>
              <span className="mono-num text-[10.5px] font-semibold text-[#232421]">
                0{sparkVibe}
              </span>
            </div>
          </button>

          {/* Architectural Tooltip */}
          {vibeHovered && (
            <div
              role="tooltip"
              className="instrument-sheet pointer-events-none absolute right-0 top-[48px] z-50 w-[236px] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="mono-num text-[10px] font-semibold text-[#FA511B]">
                  0{sparkVibe} / 05
                </span>
                <span className="text-[11.5px] font-semibold text-[#232421]">
                  {activeMeta.label}
                </span>
              </div>
              <p className="mt-1 text-[10.5px] leading-[1.38] text-[#62635d]">
                {activeMeta.summary}
              </p>
              <div className="mt-2 flex items-center gap-1">
                {VIBE_LEVELS.map((lvl) => (
                  <span
                    key={lvl}
                    className="h-[3px] flex-1 rounded-full transition-colors"
                    style={{
                      backgroundColor:
                        lvl <= sparkVibe ? "#FA511B" : "rgba(35,36,33,0.14)",
                    }}
                  />
                ))}
              </div>
              <div className="mt-1.5 mono-num text-[9px] text-[#767770]">
                Click or scroll wheel to twist detent
              </div>
            </div>
          )}
        </div>

        {/* Shuffle inspiration button */}
        <button
          type="button"
          onClick={onShuffle}
          title="Shuffle & remix inspiration"
          aria-label="Shuffle inspiration"
          className="tactile-key flex h-[40px] w-[38px] items-center justify-center rounded-[10px] text-[#62635d] hover:text-[#232421] cursor-pointer"
        >
          <Shuffle className="h-3.5 w-3.5" />
        </button>

        {/* 40px Vermilion Execute Key */}
        <button
          type="submit"
          disabled={isSynthesizing}
          title="Synthesize hardware concept (Enter)"
          aria-label="Synthesize hardware concept"
          className="tactile-key-signal flex h-[40px] w-[40px] items-center justify-center rounded-[10px] cursor-pointer disabled:opacity-75"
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
