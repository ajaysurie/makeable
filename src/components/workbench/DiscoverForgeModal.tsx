"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  Cpu,
  Layers,
  Loader2,
  Radio,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import type { ByokSettings, DeviceDesign } from "@/types/hardware";
import {
  ANTI_FEATURE_OPTIONS,
  FORM_ARCHETYPE_OPTIONS,
  FRICTION_MOMENTS,
  HARDWARE_CAPABILITIES,
  type CapabilityCategory,
} from "@/data/capabilities";
import { STARTER_PRESETS } from "@/data/presets";
import {
  generateIdeationProposals,
  type IdeationInput,
  type IdeationProposal,
  type RefinementPrompt,
} from "@/lib/hardware/ideationEngine";
import { MATERIAL_META } from "@/lib/cad/materials";

export interface DiscoverForgeModalProps {
  open: boolean;
  onClose: () => void;
  activeDesign: DeviceDesign;
  byok: ByokSettings;
  drawerItems: string[];
  onSelectDesign: (design: DeviceDesign, openLiveShop?: boolean) => void;
}

const CATEGORY_TABS: Array<{
  id: CapabilityCategory;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "sense",
    label: "Sense",
    subtitle: "What it can perceive",
    icon: Compass,
  },
  {
    id: "express",
    label: "Express",
    subtitle: "How it communicates",
    icon: Sparkles,
  },
  {
    id: "connect",
    label: "Connect",
    subtitle: "Radios & independence",
    icon: Radio,
  },
];

export function DiscoverForgeModal({
  open,
  onClose,
  activeDesign,
  byok,
  drawerItems,
  onSelectDesign,
}: DiscoverForgeModalProps) {
  const [view, setView] = useState<"forge" | "starters">("forge");
  const [capCategory, setCapCategory] = useState<CapabilityCategory>("sense");
  const [selectedCaps, setSelectedCaps] = useState<string[]>([
    "nfc-tokens",
    "i2s-voice",
  ]);
  const [selectedMoment, setSelectedMoment] = useState<string | undefined>(
    undefined,
  );
  const [freeformIdea, setFreeformIdea] = useState("");
  const [antiFeatures, setAntiFeatures] = useState<string[]>([
    "Zero phone app",
    "No screen — ambient only",
  ]);
  const [formArchetype, setFormArchetype] = useState<string | undefined>(
    undefined,
  );
  const [ritualChoice, setRitualChoice] = useState<string | undefined>(
    undefined,
  );
  const [budgetCeilingUsd, setBudgetCeilingUsd] = useState<number>(95);

  const [proposals, setProposals] = useState<IdeationProposal[]>([]);
  const [refinements, setRefinements] = useState<RefinementPrompt[]>([]);
  const [insight, setInsight] = useState<string>("");
  const [modeLabel, setModeLabel] = useState<string>("LOCAL");
  const [isLoading, setIsLoading] = useState(false);

  const ideationInput: IdeationInput = useMemo(
    () => ({
      capabilityIds: selectedCaps,
      frictionMomentId: selectedMoment,
      freeformIdea: freeformIdea.trim() || undefined,
      antiFeatures,
      formArchetype,
      ritualChoice,
      budgetCeilingUsd,
      drawerItems,
    }),
    [
      selectedCaps,
      selectedMoment,
      freeformIdea,
      antiFeatures,
      formArchetype,
      ritualChoice,
      budgetCeilingUsd,
      drawerItems,
    ],
  );

  // Instant deterministic preview whenever inputs change
  useEffect(() => {
    const local = generateIdeationProposals(ideationInput);
    setProposals(local.proposals);
    setRefinements(local.refinementQuestions);
    setInsight(local.capabilityInsight);
    setModeLabel("INSTANT");
  }, [ideationInput]);

  // Run /api/ideate (uses live LLM if server env or BYOK key is configured!)
  const runAiIdeation = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/ideate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: ideationInput,
          provider: byok.provider,
          apiKey: byok.apiKey || undefined,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        proposals: IdeationProposal[];
        refinementQuestions: RefinementPrompt[];
        capabilityInsight: string;
        mode?: string;
      };
      if (data.proposals?.length) {
        setProposals(data.proposals);
        setRefinements(data.refinementQuestions ?? []);
        setInsight(data.capabilityInsight ?? "");
        setModeLabel((data.mode ?? "local").toUpperCase());
      }
    } catch {
      const fallback = generateIdeationProposals(ideationInput);
      setProposals(fallback.proposals);
      setRefinements(fallback.refinementQuestions);
      setInsight(fallback.capabilityInsight);
      setModeLabel("LOCAL");
    } finally {
      setIsLoading(false);
    }
  }, [byok.apiKey, byok.provider, ideationInput]);

  const toggleCapability = (id: string) => {
    setSelectedCaps((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const applyMoment = (momentId: string) => {
    const found = FRICTION_MOMENTS.find((m) => m.id === momentId);
    if (!found) return;
    setSelectedMoment(momentId);
    setSelectedCaps(found.recommendedCapabilityIds.slice(0, 3));
    setFormArchetype(found.suggestedFormArchetype);
    setAntiFeatures(found.suggestedAntiFeatures);
    setRitualChoice(undefined);
  };

  const toggleAntiFeature = (label: string) => {
    setAntiFeatures((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
    );
  };

  const applyRefinementOption = (patch: Partial<IdeationInput>) => {
    if (patch.capabilityIds) setSelectedCaps(patch.capabilityIds);
    if (patch.antiFeatures) setAntiFeatures(patch.antiFeatures);
    if (patch.formArchetype) setFormArchetype(patch.formArchetype);
    if (patch.ritualChoice) setRitualChoice(patch.ritualChoice);
    if (typeof patch.budgetCeilingUsd === "number") {
      setBudgetCeilingUsd(patch.budgetCeilingUsd);
    }
    if (patch.freeformIdea) setFreeformIdea(patch.freeformIdea);
  };

  if (!open) return null;

  const visibleCapabilities = HARDWARE_CAPABILITIES.filter(
    (c) => c.category === capCategory,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#232421]/30 p-5 backdrop-blur-[6px]"
      onClick={onClose}
    >
      <div
        className="instrument-sheet flex h-[min(820px,92dvh)] w-[min(1180px,96vw)] flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#232421]/10 bg-[#F6F5F0] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FA511B]" />
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-[18px] font-semibold tracking-[-0.03em] text-[#232421]">
                  Discover &amp; Refine
                </h2>
                <span className="engraved-label">
                  WHAT OFF-THE-SHELF HARDWARE CAN ACTUALLY DO
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="instrument-well flex items-center gap-1 p-1">
              <button
                type="button"
                onClick={() => setView("forge")}
                className={`rounded-md px-3 py-1.5 text-[11.5px] font-medium transition ${
                  view === "forge"
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                Capability Forge
              </button>
              <button
                type="button"
                onClick={() => setView("starters")}
                className={`rounded-md px-3 py-1.5 text-[11.5px] font-medium transition ${
                  view === "starters"
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                6 Bold Archetypes
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Discover & Refine"
              className="tactile-key flex h-8 w-8 items-center justify-center rounded-lg text-[#232421]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {view === "starters" ? (
          <div className="studio-scroll flex-1 overflow-y-auto p-6">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <div className="engraved-label">NO SAFE ROUNDED-BOX CLONES</div>
                <p className="mt-1 text-[13px] text-[#62635D]">
                  Six intentionally divergent hardware forms — screenless radar totems, thermal paper ticket printers, 2-mile off-grid LoRa pagers, NFC wooden-token audio docks, and walnut e-paper monoliths.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {STARTER_PRESETS.map((preset) => {
                const isActive = preset.id === activeDesign.id;
                const finishMeta = MATERIAL_META[preset.finish];
                return (
                  <div
                    key={preset.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      isActive
                        ? "border-[#FA511B]/50 bg-[#FFFDF9] shadow-sm"
                        : "border-[#232421]/10 bg-[#F6F5F0]/70 hover:border-[#232421]/25 hover:bg-[#FCFBF8]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="mono-num text-[10.5px] font-semibold tracking-[0.08em] text-[#62635D]">
                          {preset.code} · {preset.categoryLabel}
                        </span>
                        <span
                          className="h-4 w-4 rounded-full border border-[#232421]/20"
                          style={{ background: finishMeta.swatchCss }}
                          title={finishMeta.label}
                        />
                      </div>

                      <h3 className="font-display mt-1.5 text-[18px] font-semibold tracking-[-0.03em] text-[#232421]">
                        {preset.name}
                      </h3>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-[#4C4D48]">
                        {preset.tagline}
                      </p>

                      {preset.productBrief && (
                        <div className="mt-3 rounded-xl bg-[#E7E5DF]/60 p-2.5 text-[11.5px] leading-snug text-[#232421]">
                          <span className="engraved-label mr-1.5 text-[#AA3108]">
                            5s Ritual:
                          </span>
                          {preset.productBrief.ritual}
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {!preset.display.enabled && (
                          <span className="rounded-md bg-[#232421] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#FCFBF8]">
                            Screenless
                          </span>
                        )}
                        {preset.features?.hasThermalPaperSlot && (
                          <span className="rounded-md bg-[#FA511B]/12 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#AA3108]">
                            Thermal Printer
                          </span>
                        )}
                        {preset.features?.hasAntenna && (
                          <span className="rounded-md bg-[#347252]/12 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#347252]">
                            915MHz LoRa
                          </span>
                        )}
                        {preset.features?.hasNfcLandingPad && (
                          <span className="rounded-md bg-[#B86C16]/12 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#8F520E]">
                            NFC Brass Pad
                          </span>
                        )}
                        <span className="rounded-md border border-[#232421]/10 bg-[#FCFBF8] px-2 py-0.5 font-mono text-[9.5px] text-[#62635D]">
                          {finishMeta.shortLabel}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-[#232421]/8 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDesign(preset, false);
                          onClose();
                        }}
                        className="tactile-key flex-1 rounded-xl px-3 py-2 text-[11.5px] font-medium text-[#232421]"
                      >
                        Open in 3D
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDesign(preset, true);
                          onClose();
                        }}
                        className="tactile-key-signal flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-medium"
                      >
                        <span>Shop Live Parts</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.15fr_0.95fr]">
            {/* LEFT COLUMN: Hardware Superpowers + Friction Moments + Constraints */}
            <div className="studio-scroll overflow-y-auto border-r border-[#232421]/10 p-5">
              {/* Step 1: Real-Life Friction Sparks */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="engraved-label">
                    01 · START FROM A REAL MOMENT (WHERE A PHONE FAILS YOU)
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {FRICTION_MOMENTS.map((m) => {
                    const active = selectedMoment === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => applyMoment(m.id)}
                        className={`rounded-full border px-3 py-1.5 text-left text-[11.5px] transition ${
                          active
                            ? "border-[#FA511B] bg-[#FA511B]/10 font-medium text-[#AA3108]"
                            : "border-[#232421]/12 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/28"
                        }`}
                      >
                        {m.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Hardware Superpowers Wall */}
              <div className="mt-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="engraved-label">
                      02 · PICK 1–4 HARDWARE SUPERPOWERS
                    </span>
                    <p className="mt-0.5 text-[11.5px] text-[#62635D]">
                      Combine real $7–$45 off-the-shelf capabilities to discover products you didn&apos;t know were easy to build.
                    </p>
                  </div>
                  <span className="mono-num shrink-0 rounded-full bg-[#232421] px-2.5 py-0.5 text-[10px] font-medium text-[#FCFBF8]">
                    {selectedCaps.length} / 4 PICKED
                  </span>
                </div>

                {/* Category switcher */}
                <div className="mt-3 flex gap-1.5">
                  {CATEGORY_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = capCategory === tab.id;
                    const pickedInTab = HARDWARE_CAPABILITIES.filter(
                      (c) =>
                        c.category === tab.id && selectedCaps.includes(c.id),
                    ).length;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCapCategory(tab.id)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-[12px] font-medium transition ${
                          active
                            ? "border-[#232421] bg-[#232421] text-[#FCFBF8]"
                            : "border-[#232421]/12 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/25"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{tab.label}</span>
                        {pickedInTab > 0 && (
                          <span
                            className={`mono-num rounded-full px-1.5 text-[10px] ${
                              active
                                ? "bg-[#FA511B] text-white"
                                : "bg-[#FA511B]/15 text-[#AA3108]"
                            }`}
                          >
                            {pickedInTab}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Superpower cards */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleCapabilities.map((cap) => {
                    const picked = selectedCaps.includes(cap.id);
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => toggleCapability(cap.id)}
                        className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                          picked
                            ? "border-[#FA511B] bg-[#FFFBF8] shadow-xs ring-1 ring-[#FA511B]/25"
                            : "border-[#232421]/10 bg-[#F6F5F0]/75 hover:border-[#232421]/25 hover:bg-[#FCFBF8]"
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[12.5px] font-semibold leading-tight text-[#232421]">
                              {cap.name}
                            </span>
                            <span
                              className={`mono-num shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                picked
                                  ? "bg-[#FA511B] text-white"
                                  : "bg-[#E7E5DF] text-[#4C4D48]"
                              }`}
                            >
                              {cap.typicalPriceUsd}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-snug text-[#4C4D48]">
                            {cap.plainEnglish}
                          </p>
                        </div>

                        <div className="mt-2 border-t border-[#232421]/8 pt-1.5 text-[10.5px] text-[#62635D]">
                          <span className="font-medium text-[#347252]">
                            Unlocks:
                          </span>{" "}
                          {cap.unlocks}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Anti-Features & Form Archetype & Freeform Note */}
              <div className="mt-5 space-y-3.5 border-t border-[#232421]/10 pt-4">
                <div>
                  <span className="engraved-label">
                    03 · HARD ANTI-FEATURES (WHAT IT MUST NEVER DO)
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ANTI_FEATURE_OPTIONS.map((item) => {
                      const on = antiFeatures.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleAntiFeature(item)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            on
                              ? "border-[#232421] bg-[#232421] text-[#FCFBF8]"
                              : "border-[#232421]/12 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/28"
                          }`}
                        >
                          {on && <Check className="h-3 w-3 text-[#FA511B]" />}
                          <span>{item}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="engraved-label">
                    04 · PHYSICAL FORM DIRECTION (ANTI-GENERIC)
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {FORM_ARCHETYPE_OPTIONS.map((arch) => {
                      const active = formArchetype === arch.id;
                      return (
                        <button
                          key={arch.id}
                          type="button"
                          onClick={() =>
                            setFormArchetype((prev) =>
                              prev === arch.id ? undefined : arch.id,
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-left transition ${
                            active
                              ? "border-[#FA511B] bg-[#FA511B]/10 text-[#AA3108]"
                              : "border-[#232421]/10 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/25"
                          }`}
                        >
                          <div className="text-[11px] font-semibold">
                            {arch.name}
                          </div>
                          <div className="truncate text-[10px] opacity-75">
                            {arch.tagline}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="engraved-label">
                    05 · ADD YOUR OWN TWIST OR CONTEXT (OPTIONAL)
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={freeformIdea}
                      onChange={(e) => setFreeformIdea(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void runAiIdeation();
                        }
                      }}
                      placeholder="e.g. for my 7-year-old's morning routine, or sourdough fold timer…"
                      className="instrument-well flex-1 px-3 py-2 text-[12.5px] text-[#232421] outline-none placeholder:text-[#767770]"
                    />
                    <button
                      type="button"
                      onClick={() => void runAiIdeation()}
                      disabled={isLoading}
                      className="tactile-key-signal flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-medium disabled:opacity-60"
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" />
                      )}
                      <span>Forge Ideas</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Hardware Insight + 3 Divergent Concepts + Refinement Questions */}
            <div className="studio-scroll flex flex-col gap-4 overflow-y-auto bg-[#F3F1EC]/65 p-5">
              {/* Physics & Capability Reality Check */}
              <div className="rounded-xl border border-[#347252]/25 bg-[#FCFBF8] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#347252]">
                    <Cpu className="h-3.5 w-3.5" />
                    HARDWARE REALITY CHECK
                  </span>
                  <span className="mono-num rounded-full bg-[#E7E5DF] px-2 py-0.5 text-[9.5px] font-medium text-[#62635D]">
                    {modeLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-[#232421]">
                  {insight}
                </p>
              </div>

              {/* 3 Divergent Product Proposals */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="engraved-label">
                    3 DIVERGENT PRODUCT CONCEPTS FROM YOUR SUPERPOWERS
                  </span>
                </div>

                <div className="space-y-3">
                  {proposals.map((prop) => (
                    <div
                      key={prop.id}
                      className="rounded-2xl border border-[#232421]/12 bg-[#FCFBF8] p-4 shadow-xs transition hover:border-[#FA511B]/45"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FA511B]/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#AA3108]">
                            <Zap className="h-2.5 w-2.5" />
                            {prop.angle}
                          </span>
                          <h3 className="font-display mt-1 text-[17px] font-semibold tracking-[-0.03em] text-[#232421]">
                            {prop.title}
                          </h3>
                        </div>
                        <span className="mono-num rounded-lg bg-[#E7E5DF] px-2 py-1 text-[11px] font-semibold text-[#232421]">
                          ~${Math.round(prop.estCostUsd)}
                        </span>
                      </div>

                      <p className="mt-1 text-[12px] leading-relaxed text-[#4C4D48]">
                        {prop.pitch}
                      </p>

                      <div className="mt-2.5 rounded-xl bg-[#F6F5F0] px-3 py-2 text-[11.5px] text-[#232421]">
                        <span className="engraved-label mr-1.5">RITUAL:</span>
                        {prop.ritual}
                      </div>

                      <div className="mt-2 text-[11px] text-[#347252]">
                        <span className="font-semibold">Why hardware wins:</span>{" "}
                        {prop.whyHardwareWins}
                      </div>

                      <div className="mt-3 flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDesign(prop.design, false);
                            onClose();
                          }}
                          className="tactile-key flex-1 rounded-xl px-3 py-2 text-[11.5px] font-medium text-[#232421]"
                        >
                          Open 3D Prototype
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDesign(prop.design, true);
                            onClose();
                          }}
                          className="tactile-key-signal flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11.5px] font-medium"
                        >
                          <span>Build &amp; Shop Live Parts</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Product Refinement Questions */}
              {refinements.length > 0 && (
                <div className="border-t border-[#232421]/10 pt-3">
                  <div className="mb-2 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[#FA511B]" />
                    <span className="engraved-label">
                      SHARPEN THE PRODUCT IDEA (CLICK TO REFINE)
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {refinements.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-[#232421]/10 bg-[#FCFBF8] p-3"
                      >
                        <div className="text-[12px] font-semibold text-[#232421]">
                          {q.question}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-[#62635D]">
                          {q.whyItMatters}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {q.options.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => applyRefinementOption(opt.patch)}
                              className="rounded-lg border border-[#232421]/12 bg-[#F6F5F0] px-2.5 py-1.5 text-left text-[11px] transition hover:border-[#FA511B] hover:bg-[#FFFBF8]"
                            >
                              <div className="font-medium text-[#232421]">
                                {opt.label}
                              </div>
                              <div className="text-[9.5px] text-[#62635D]">
                                {opt.effectSummary}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
