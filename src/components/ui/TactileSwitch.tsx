"use client";

import React from "react";

export interface TactileSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function TactileSwitch({ checked, onChange, label }: TactileSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="group relative inline-flex h-[18px] w-[34px] shrink-0 items-center rounded-full p-[2px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[#FA511B]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[#f6f5f0] cursor-pointer"
      style={{
        backgroundColor: checked ? "#FA511B" : "#30312d",
        boxShadow: checked
          ? "inset 0 1.5px 3px rgba(130, 32, 2, 0.42), 0 1px 0 rgba(255, 255, 255, 0.85)"
          : "inset 0 1.5px 3px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.85)",
      }}
    >
      {/* Subtle engraved off/on indicator inside track */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-[6px] h-[4px] w-[1.5px] rounded-full transition-opacity duration-150"
        style={{
          backgroundColor: "rgba(255, 248, 244, 0.72)",
          opacity: checked ? 1 : 0,
        }}
      />

      {/* Molded sliding ceramic cap */}
      <span
        aria-hidden="true"
        className="relative flex h-[14px] w-[14px] items-center justify-center rounded-full transition-transform duration-150"
        style={{
          transform: checked ? "translateX(16px)" : "translateX(0px)",
          transitionTimingFunction: "cubic-bezier(0.22, 0.78, 0.25, 1)",
          background: "linear-gradient(180deg, #fdfcf9 0%, #eae7df 100%)",
          boxShadow:
            "inset 0 1px 0.5px rgba(255, 255, 255, 0.96), 0 1px 2px rgba(20, 21, 18, 0.35), 0 0.5px 0.5px rgba(20, 21, 18, 0.25)",
          border: "0.5px solid rgba(35, 36, 33, 0.16)",
        }}
      >
        {/* Micro-machined tactile dimple */}
        <span
          className="h-[4px] w-[1.5px] rounded-full"
          style={{
            backgroundColor: "rgba(35, 36, 33, 0.18)",
            boxShadow: "0.5px 0 0 rgba(255, 255, 255, 0.75)",
          }}
        />
      </span>
    </button>
  );
}
