"use client";

import React from "react";

export default function MakeableErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#E8E6E0] p-6 text-[#232421]">
      <div className="instrument-sheet max-w-md space-y-3 p-6 text-center">
        <div className="engraved-label">MAKEABLE RECOVERY</div>
        <h1 className="font-display text-[20px] font-semibold tracking-[-0.03em]">
          Something went sideways on the workbench
        </h1>
        <p className="text-[13px] text-[#62635D]">
          Reload to restore the Makeable Gallery and 3D Studio cleanly.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="tactile-key-signal mt-2 inline-flex h-10 items-center justify-center rounded-xl px-5 text-[13px] font-medium cursor-pointer"
        >
          Reload Makeable
        </button>
      </div>
    </div>
  );
}
