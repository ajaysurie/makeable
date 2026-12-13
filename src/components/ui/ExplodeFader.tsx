"use client";

import React, { useCallback, useRef, useState } from "react";

export interface ExplodeFaderProps {
  value: number;
  onChange: (val: number) => void;
}

const MAGNETIC_STOPS = [0, 0.5, 1];
const MAGNETIC_THRESHOLD = 0.02;
const TICKS = [0, 25, 50, 75, 100];

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function ExplodeFader({ value, onChange }: ExplodeFaderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const clampedValue = clamp01(value);
  const pct = Math.round(clampedValue * 100);

  const computeFromClientX = useCallback((clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const usable = Math.max(rect.width - 22, 1);
    const raw = (clientX - rect.left - 11) / usable;
    return clamp01(raw);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      onChange(computeFromClientX(e.clientX));
    },
    [computeFromClientX, onChange],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      onChange(computeFromClientX(e.clientX));
    },
    [dragging, computeFromClientX, onChange],
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const next = computeFromClientX(e.clientX);
      for (const stop of MAGNETIC_STOPS) {
        if (Math.abs(next - stop) <= MAGNETIC_THRESHOLD) {
          onChange(stop);
          return;
        }
      }
      onChange(Number(next.toFixed(3)));
    },
    [dragging, computeFromClientX, onChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 0.01 : 0.05;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        onChange(clamp01(Number((clampedValue + step).toFixed(3))));
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        onChange(clamp01(Number((clampedValue - step).toFixed(3))));
      } else if (e.key === "Home") {
        e.preventDefault();
        onChange(0);
      } else if (e.key === "End") {
        e.preventDefault();
        onChange(1);
      }
    },
    [clampedValue, onChange],
  );

  const isSnappedStop = MAGNETIC_STOPS.some((s) => Math.abs(clampedValue - s) < 0.005);

  return (
    <div className="w-full select-none">
      {/* Header labels & live mono readout */}
      <div className="flex items-center justify-between mb-1.5">
        <span className="engraved-label !text-[9px]">Assembled</span>
        <span
          className="mono-num text-[10px] font-medium px-1.5 py-[1px] rounded"
          style={{
            backgroundColor: clampedValue > 0.01 ? "rgba(250, 81, 27, 0.1)" : "rgba(35, 36, 33, 0.06)",
            color: clampedValue > 0.01 ? "#aa3108" : "#62635d",
          }}
        >
          {pct}%
        </span>
        <span className="engraved-label !text-[9px]">Exploded</span>
      </div>

      {/* Interactive fader track area */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Assembly explosion fader"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}% exploded`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        className="relative h-[32px] w-full flex items-center cursor-ew-resize touch-none outline-none rounded-md focus-visible:ring-2 focus-visible:ring-[#FA511B]/60"
      >
        {/* 6px recessed dark fader slot */}
        <div
          className="relative w-full h-[6px] rounded-full overflow-hidden mx-[4px]"
          style={{
            backgroundColor: "#2c2d29",
            boxShadow: "inset 0 1.5px 3px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255, 255, 255, 0.85)",
          }}
        >
          {/* Subtle vermilion fill */}
          <div
            className="h-full rounded-full"
            style={{
              width: `${clampedValue * 100}%`,
              background: "linear-gradient(90deg, rgba(250,81,27,0.72) 0%, #FA511B 100%)",
            }}
          />
        </div>

        {/* 22 x 30px machined ceramic/aluminum handle with 3 vertical grip cuts */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 flex items-center justify-center gap-[3px] rounded-[5px]"
          style={{
            width: 22,
            height: 30,
            left: `calc(${clampedValue} * (100% - 22px))`,
            background: "linear-gradient(180deg, #fcfbf7 0%, #efede6 52%, #dedbd2 100%)",
            border: dragging
              ? "1px solid rgba(250, 81, 27, 0.55)"
              : "1px solid rgba(35, 36, 33, 0.22)",
            boxShadow: dragging
              ? "inset 0 1px 0 rgba(255,255,255,0.95), 0 3px 8px rgba(35,36,33,0.22), 0 1px 2px rgba(35,36,33,0.16)"
              : "inset 0 1px 0 rgba(255,255,255,0.95), 0 2px 4px rgba(35,36,33,0.16), 0 1px 1.5px rgba(35,36,33,0.12)",
          }}
        >
          {/* Three machined vertical grip grooves */}
          <span
            className="w-[1.5px] h-[16px] rounded-full"
            style={{
              backgroundColor: "rgba(35, 36, 33, 0.22)",
              boxShadow: "0.75px 0 0 rgba(255, 255, 255, 0.85)",
            }}
          />
          <span
            className="w-[1.5px] h-[18px] rounded-full"
            style={{
              backgroundColor: isSnappedStop && clampedValue > 0 ? "#FA511B" : "rgba(35, 36, 33, 0.34)",
              boxShadow: "0.75px 0 0 rgba(255, 255, 255, 0.85)",
            }}
          />
          <span
            className="w-[1.5px] h-[16px] rounded-full"
            style={{
              backgroundColor: "rgba(35, 36, 33, 0.22)",
              boxShadow: "0.75px 0 0 rgba(255, 255, 255, 0.85)",
            }}
          />
        </div>
      </div>

      {/* Engraved 0, 25, 50, 75, 100 calibration ticks */}
      <div className="flex items-start justify-between px-[8px] mt-0.5">
        {TICKS.map((tick) => {
          const isStop = tick === 0 || tick === 50 || tick === 100;
          return (
            <button
              key={tick}
              type="button"
              onClick={() => onChange(tick / 100)}
              className="flex flex-col items-center group cursor-pointer"
              title={`Snap to ${tick}%`}
            >
              <span
                className="block rounded-full mb-0.5 transition-colors"
                style={{
                  width: 1,
                  height: isStop ? 5 : 3.5,
                  backgroundColor:
                    Math.abs(pct - tick) <= 2 ? "#FA511B" : "rgba(35, 36, 33, 0.24)",
                }}
              />
              <span className="mono-num text-[8.5px] leading-none text-[#767770] group-hover:text-[#232421]">
                {tick}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
