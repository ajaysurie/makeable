"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface TactileKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue?: number;
  size?: number;
  onChange: (val: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

function getDecimalPlaces(step: number): number {
  const s = step.toString();
  const dot = s.indexOf(".");
  return dot === -1 ? 0 : s.length - dot - 1;
}

function clampAndStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const decimals = getDecimalPlaces(step);
  const snapped = Math.round((clamped - min) / step) * step + min;
  const bounded = Math.min(max, Math.max(min, snapped));
  return Number(bounded.toFixed(decimals));
}

export function TactileKnob({
  label,
  value,
  min,
  max,
  step,
  unit,
  defaultValue,
  size = 48,
  onChange,
  onDragStateChange,
}: TactileKnobProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startValue: number;
  } | null>(null);

  const decimals = getDecimalPlaces(step);
  const range = Math.max(max - min, 0.0001);
  const normalized = Math.min(1, Math.max(0, (value - min) / range));
  const angleDeg = -135 + normalized * 270;

  const dialSize = size + 18;
  const center = dialSize / 2;
  const outerTickRadius = dialSize / 2 - 2;
  const totalIntervals = 24;

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startValue: value,
      };
      setIsDragging(true);
      onDragStateChange?.(true);
    },
    [value, onDragStateChange],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;

      const dy = state.startY - e.clientY;
      const dx = e.clientX - state.startX;
      const pixelDelta = dy + dx * 0.65;
      const fineMultiplier = e.shiftKey ? 0.1 : 1;
      const pixelsForFullSweep = 165;
      const deltaValue = (pixelDelta / pixelsForFullSweep) * range * fineMultiplier;
      const next = clampAndStep(state.startValue + deltaValue, min, max, step);
      if (next !== value) {
        onChange(next);
      }
    },
    [min, max, range, step, value, onChange],
  );

  const endDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      dragStateRef.current = null;
      setIsDragging(false);
      onDragStateChange?.(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    [onDragStateChange],
  );

  const handleDoubleClick = useCallback(() => {
    const target = defaultValue !== undefined ? defaultValue : min;
    onChange(clampAndStep(target, min, max, step));
  }, [defaultValue, min, max, step, onChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const fine = e.shiftKey ? 0.1 : 1;
      const baseStep = Math.max(step, step * fine);
      const bigStep = Math.max(step, clampAndStep(min + range * 0.1, min, max, step) - min);

      let next: number | null = null;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") {
        next = clampAndStep(value + (e.shiftKey ? step : baseStep), min, max, step);
      } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
        next = clampAndStep(value - (e.shiftKey ? step : baseStep), min, max, step);
      } else if (e.key === "PageUp") {
        next = clampAndStep(value + bigStep, min, max, step);
      } else if (e.key === "PageDown") {
        next = clampAndStep(value - bigStep, min, max, step);
      } else if (e.key === "Home") {
        next = min;
      } else if (e.key === "End") {
        next = max;
      }

      if (next !== null) {
        e.preventDefault();
        onChange(next);
      }
    },
    [value, min, max, range, step, onChange],
  );

  const startEditing = () => {
    setDraftText(value.toFixed(decimals));
    setIsEditing(true);
  };

  const commitEdit = () => {
    const parsed = Number.parseFloat(draftText);
    if (!Number.isNaN(parsed)) {
      onChange(clampAndStep(parsed, min, max, step));
    }
    setIsEditing(false);
  };

  const formattedValue = value.toFixed(decimals);

  return (
    <div className="flex flex-col items-center select-none">
      <span className="engraved-label mb-1 text-center">{label}</span>

      <div
        role="slider"
        tabIndex={0}
        aria-label={`${label} (${unit})`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${formattedValue} ${unit}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={handleDoubleClick}
        onKeyDown={handleKeyDown}
        title="Drag vertically to adjust · Hold Shift for fine control · Double-click to reset"
        className="relative flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#FA511B]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[#f6f5f0] cursor-ns-resize touch-none"
        style={{ width: dialSize, height: dialSize }}
      >
        {/* Outer 270-degree engraved dial ring */}
        <svg
          width={dialSize}
          height={dialSize}
          viewBox={`0 0 ${dialSize} ${dialSize}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          {Array.from({ length: totalIntervals + 1 }).map((_, idx) => {
            const frac = idx / totalIntervals;
            const deg = -135 + frac * 270;
            const rad = ((deg - 90) * Math.PI) / 180;
            const isMajor = idx % 6 === 0;
            const isActive = frac <= normalized + 0.001;
            const tickLen = isMajor ? 5 : 2.75;
            const x1 = center + Math.cos(rad) * (outerTickRadius - tickLen);
            const y1 = center + Math.sin(rad) * (outerTickRadius - tickLen);
            const x2 = center + Math.cos(rad) * outerTickRadius;
            const y2 = center + Math.sin(rad) * outerTickRadius;

            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  isActive
                    ? isMajor
                      ? "#FA511B"
                      : "rgba(35, 36, 33, 0.52)"
                    : isMajor
                      ? "rgba(35, 36, 33, 0.34)"
                      : "rgba(35, 36, 33, 0.16)"
                }
                strokeWidth={isMajor ? 1.3 : 0.9}
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* Recessed dark machined collar */}
        <div
          className="relative flex items-center justify-center rounded-full transition-shadow duration-100"
          style={{
            width: size,
            height: size,
            background: "radial-gradient(circle at 50% 60%, #2a2b28 0%, #1c1d1a 100%)",
            boxShadow: isDragging
              ? "inset 0 2px 4px rgba(0,0,0,0.45), 0 0 0 1.5px rgba(250, 81, 27, 0.4)"
              : "inset 0 2px 4px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.85)",
          }}
        >
          {/* Rotating machined aluminum/ceramic cap */}
          <div
            className="relative flex items-center justify-center rounded-full"
            style={{
              width: size - 6,
              height: size - 6,
              transform: `rotate(${angleDeg}deg)`,
              background:
                "repeating-conic-gradient(from 0deg, rgba(35,36,33,0.06) 0deg 4deg, rgba(255,255,255,0.16) 4deg 8deg), radial-gradient(circle at 32% 28%, #fcfbf7 0%, #ebe8e0 58%, #d7d3c8 100%)",
              boxShadow:
                "inset 0 1.5px 1.5px rgba(255,255,255,0.92), inset 0 -1.5px 2px rgba(35,36,33,0.16), 0 2px 4px rgba(0,0,0,0.34)",
              border: "1px solid rgba(35, 36, 33, 0.18)",
            }}
          >
            {/* Inner smooth ceramic dish + top-left specular crescent */}
            <div
              className="pointer-events-none absolute rounded-full"
              style={{
                inset: 3,
                background:
                  "linear-gradient(145deg, rgba(255,255,255,0.92) 0%, rgba(242,240,234,0.88) 48%, rgba(220,217,208,0.92) 100%)",
                boxShadow: "inset 0 1px 1px rgba(255,255,255,0.9), inset 0 -1px 1.5px rgba(35,36,33,0.08)",
              }}
            />

            {/* Crisp 2px Vermilion index line */}
            <span
              className="pointer-events-none absolute top-[3px] left-1/2 -translate-x-1/2 rounded-full"
              style={{
                width: 2.2,
                height: Math.max(9, Math.round(size * 0.24)),
                backgroundColor: "#FA511B",
                boxShadow: "0 0 1px rgba(170, 49, 8, 0.5)",
              }}
            />
          </div>
        </div>
      </div>

      {/* Clickable mono numeric readout / inline direct input */}
      <div className="mt-1 h-[18px] flex items-center justify-center">
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitEdit();
              } else if (e.key === "Escape") {
                setIsEditing(false);
              }
            }}
            aria-label={`Enter ${label} value`}
            className="mono-num w-[56px] h-[18px] rounded px-1 text-center text-[11px] text-[#232421] bg-[#fcfbf8] border border-[#FA511B] outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={startEditing}
            title="Click to type exact value"
            className="mono-num text-[11px] leading-none text-[#232421] hover:text-[#FA511B] px-1 py-0.5 rounded hover:bg-[#e7e5df]/70 transition-colors cursor-text"
          >
            {formattedValue}
            <span className="text-[#767770] ml-0.5 text-[10px]">{unit}</span>
          </button>
        )}
      </div>
    </div>
  );
}
