"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Dices,
  FileText,
  GitMerge,
  Grid,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import type {
  BuildDepth,
  DeviceDesign,
  LivingPlace,
  RadioProfile,
  TactileFeel,
  VibeDialState,
} from "@/types/hardware";
import { COMPONENT_BY_ID } from "@/data/components";
import { STARTER_PRESETS } from "@/data/presets";
import { MATERIAL_META } from "@/lib/cad/materials";
import {
  VIBE_DIAL_META,
  breedDesigns,
  dealSparkConcepts,
  extractConceptsFromBrainstorm,
  type SparkConceptCard,
} from "@/lib/hardware/vibeEngine";
import { TactileSwitch } from "@/components/ui/TactileSwitch";

export interface SparkDeckModalProps {
  open: boolean;
  onClose: () => void;
  activeDesignId: string;
  dials: VibeDialState;
  onDialsChange: (dials: VibeDialState) => void;
  onSelectDesign: (design: DeviceDesign) => void;
}

type DeckTab = "starters" | "dials" | "brainstorm";

const SAMPLE_BRAINSTORMS = [
  {
    label: "Family morning & quiet desk",
    text: "- A calm screen-free morning routine checklist tile for my kids on the fridge\n- A weighted walnut desk tea timer with a clicky brass knob and soft chime\n- A pocket trail compass for weekend hikes with NFC checkpoints",
  },
  {
    label: "Tiny synth & plant guardian",
    text: "- Handheld pocket chord synthesizer with 4 mechanical keys and a tiny OLED\n- Translucent bedside humidity & air-quality sensor cube that glows gently when dry",
  },
];

function estimatePresetQuickStats(design: DeviceDesign): {
  priceEst: number;
  tierLabel: string;
  tierColor: string;
} {
  const ids = [
    design.modules.computeId,
    design.modules.displayId,
    design.modules.encoderId,
    design.modules.keysId,
    design.modules.audioId,
    design.modules.batteryId,
    ...design.modules.sensorIds,
  ].filter((id): id is string => Boolean(id));

  let price = 6.5; // fasteners/cables baseline
  let joints = 0;
  for (const id of ids) {
    const comp = COMPONENT_BY_ID[id];
    if (comp) {
      price += comp.priceUsd;
      joints += comp.solderJoints;
    }
  }

  if (joints === 0) {
    return {
      priceEst: Math.round(price),
      tierLabel: "Snap · 0 solder",
      tierColor: "#347252",
    };
  }
  if (joints <= 12) {
    return {
      priceEst: Math.round(price),
      tierLabel: `Light · ${joints} joints`,
      tierColor: "#b86c16",
    };
  }
  return {
    priceEst: Math.round(price),
    tierLabel: `Bench · ${joints} joints`,
    tierColor: "#62635d",
  };
}

export function SparkDeckModal({
  open,
  onClose,
  activeDesignId,
  dials,
  onDialsChange,
  onSelectDesign,
}: SparkDeckModalProps) {
  const [tab, setTab] = useState<DeckTab>("starters");
  const [breedMode, setBreedMode] = useState(false);
  const [breedParents, setBreedParents] = useState<DeviceDesign[]>([]);
  const [bredDesign, setBredDesign] = useState<DeviceDesign | null>(null);

  const [dealSeed, setDealSeed] = useState(0);
  const [brainstormText, setBrainstormText] = useState("");
  const [extractedCards, setExtractedCards] = useState<SparkConceptCard[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const dealtCards = useMemo(
    () => dealSparkConcepts(dials, dealSeed),
    [dials, dealSeed],
  );

  if (!open) return null;

  const handlePresetClick = (preset: DeviceDesign) => {
    if (!breedMode) {
      onSelectDesign(preset);
      onClose();
      return;
    }

    const exists = breedParents.some((p) => p.id === preset.id);
    if (exists) {
      setBreedParents((prev) => prev.filter((p) => p.id !== preset.id));
      setBredDesign(null);
      return;
    }

    if (breedParents.length === 0) {
      setBreedParents([preset]);
      setBredDesign(null);
    } else if (breedParents.length === 1) {
      const hybrid = breedDesigns(breedParents[0], preset);
      setBreedParents([breedParents[0], preset]);
      setBredDesign(hybrid);
    } else {
      setBreedParents([preset]);
      setBredDesign(null);
    }
  };

  const handleLockAndRoll = () => {
    const pickRandom = <T extends string>(opts: Array<{ id: T }>, cur: T): T => {
      const others = opts.filter((o) => o.id !== cur);
      const source = others.length > 0 ? others : opts;
      return source[Math.floor(Math.random() * source.length)].id;
    };

    const nextDials: VibeDialState = {
      ...dials,
      place: dials.locks.place
        ? dials.place
        : pickRandom<LivingPlace>(VIBE_DIAL_META.place.options, dials.place),
      feel: dials.locks.feel
        ? dials.feel
        : pickRandom<TactileFeel>(VIBE_DIAL_META.feel.options, dials.feel),
      depth: dials.locks.depth
        ? dials.depth
        : pickRandom<BuildDepth>(VIBE_DIAL_META.depth.options, dials.depth),
      radio: dials.locks.radio
        ? dials.radio
        : pickRandom<RadioProfile>(VIBE_DIAL_META.radio.options, dials.radio),
    };

    onDialsChange(nextDials);
    setDealSeed((s) => s + 1);
  };

  const handleExtractBrainstorm = () => {
    const cards = extractConceptsFromBrainstorm(brainstormText, dials);
    setExtractedCards(cards);
  };

  const toggleLock = (key: keyof VibeDialState["locks"]) => {
    onDialsChange({
      ...dials,
      locks: {
        ...dials.locks,
        [key]: !dials.locks[key],
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#232421]/25 backdrop-blur-[2px] pt-[74px] px-4 pb-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Spark Deck — Hardware Concept Studio"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="instrument-sheet flex max-h-[calc(100vh-100px)] w-full max-w-[820px] flex-col overflow-hidden"
      >
        {/* Top Modal Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[#f6f5f0] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="h-[7px] w-[7px] rounded-full bg-[#FA511B]" />
            <h2 className="font-display text-[15px] font-semibold tracking-tight text-[#232421]">
              Spark Deck
            </h2>
            <span className="mono-num hidden text-[10px] text-[#767770] sm:inline">
              Twist an idea until it clicks
            </span>
          </div>

          {/* 3 Internal Tabs */}
          <div className="instrument-well inline-flex p-[3px]">
            {(
              [
                { id: "starters", label: "Starter Blueprints (7)", icon: Grid },
                { id: "dials", label: "Vibe Dials", icon: SlidersHorizontal },
                { id: "brainstorm", label: "Paste Brainstorm", icon: FileText },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? "#fcfbf8" : "transparent",
                    color: active ? "#232421" : "#62635d",
                    boxShadow: active
                      ? "0 1px 2px rgba(35,36,33,0.1)"
                      : "none",
                  }}
                >
                  <Icon
                    className="h-3 w-3"
                    style={{ color: active ? "#FA511B" : "#767770" }}
                  />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Spark Deck"
            className="tactile-key flex h-[30px] w-[30px] items-center justify-center rounded-[8px] text-[#62635d] hover:text-[#232421] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="studio-scroll flex-1 overflow-y-auto p-4">
          {/* TAB 1: STARTER BLUEPRINTS (7) + BREED TWO */}
          {tab === "starters" && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-[#62635d]">
                  {breedMode
                    ? "Pick any two starter gadgets below to crossbreed a brand-new hybrid hardware blueprint."
                    : "Seven engineered starter blueprints — real parts, verified clearances, instant 3D & BOM."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBreedMode((m) => !m);
                    setBreedParents([]);
                    setBredDesign(null);
                  }}
                  className={
                    breedMode
                      ? "tactile-key-signal inline-flex h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[11.5px] font-medium cursor-pointer"
                      : "tactile-key inline-flex h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[11.5px] font-medium text-[#232421] cursor-pointer"
                  }
                >
                  <GitMerge className="h-3.5 w-3.5" />
                  <span>{breedMode ? "Breeding Mode Active" : "Breed Two"}</span>
                </button>
              </div>

              {/* Bred Hybrid Result Banner */}
              {breedMode && (
                <div
                  className="rounded-[12px] p-3"
                  style={{
                    backgroundColor: "#f6f5f0",
                    border: bredDesign
                      ? "1px solid rgba(250, 81, 27, 0.5)"
                      : "1px dashed rgba(35, 36, 33, 0.22)",
                  }}
                >
                  {bredDesign ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="mono-num rounded bg-[#FA511B]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#aa3108]">
                            {bredDesign.code} · HYBRID
                          </span>
                          <span className="font-display text-[14px] font-semibold text-[#232421]">
                            {bredDesign.name}
                          </span>
                          <span className="mono-num text-[10px] text-[#767770]">
                            ({breedParents[0]?.name} × {breedParents[1]?.name})
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#62635d]">
                          {bredDesign.tagline}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDesign(bredDesign);
                          onClose();
                        }}
                        className="tactile-key-signal inline-flex h-[34px] items-center gap-1.5 rounded-[8px] px-3.5 text-[12px] font-medium cursor-pointer"
                      >
                        <span>Load Hybrid in Studio</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11.5px] text-[#62635d]">
                      <span>
                        {breedParents.length === 0
                          ? "Select Parent A from the cards below…"
                          : `Parent A: ${breedParents[0].name} — now select Parent B to crossbreed!`}
                      </span>
                      <span className="mono-num text-[10px] text-[#767770]">
                        {breedParents.length} / 2 selected
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* 7 Starter Cards */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {STARTER_PRESETS.map((preset) => {
                  const stats = estimatePresetQuickStats(preset);
                  const finishMeta = MATERIAL_META[preset.finish];
                  const isActive = preset.id === activeDesignId;
                  const breedIdx = breedParents.findIndex(
                    (p) => p.id === preset.id,
                  );

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className="group relative flex flex-col justify-between rounded-[12px] p-3 text-left transition-all hover:-translate-y-[1px] cursor-pointer"
                      style={{
                        backgroundColor:
                          breedIdx !== -1 || isActive ? "#fcfbf8" : "#f6f5f0",
                        border:
                          breedIdx !== -1
                            ? "1.5px solid #FA511B"
                            : isActive
                              ? "1px solid rgba(35, 36, 33, 0.35)"
                              : "1px solid var(--hairline)",
                        boxShadow:
                          breedIdx !== -1 || isActive
                            ? "0 4px 14px rgba(35,36,33,0.08)"
                            : "inset 0 1px 0 rgba(255,255,255,0.85)",
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="mono-num text-[10.5px] font-semibold text-[#62635d]">
                            {preset.code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {breedIdx !== -1 && (
                              <span className="mono-num rounded bg-[#FA511B] px-1.5 py-[1px] text-[9px] font-semibold text-white">
                                PARENT {breedIdx === 0 ? "A" : "B"}
                              </span>
                            )}
                            {!breedMode && isActive && (
                              <span className="inline-flex items-center gap-0.5 mono-num text-[9.5px] font-medium text-[#FA511B]">
                                <Check className="h-3 w-3" /> Active
                              </span>
                            )}
                            <span
                              className="h-[11px] w-[11px] rounded-full border border-[rgba(35,36,33,0.2)]"
                              style={{ background: finishMeta.swatchCss }}
                              title={finishMeta.label}
                            />
                          </div>
                        </div>

                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-[15px] font-semibold text-[#232421] group-hover:text-[#FA511B] transition-colors">
                            {preset.name}
                          </h3>
                          <span className="mono-num text-[11.5px] font-semibold text-[#232421]">
                            ~${stats.priceEst}
                          </span>
                        </div>

                        <p className="mt-1 text-[11.5px] leading-[1.4] text-[#62635d] line-clamp-2">
                          {preset.tagline}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[rgba(35,36,33,0.08)] pt-2">
                        <span className="mono-num rounded bg-[#e7e5df]/80 px-1.5 py-0.5 text-[9.5px] text-[#62635d] capitalize">
                          {preset.form} · {finishMeta.shortLabel}
                        </span>
                        <span
                          className="mono-num text-[9.5px] font-medium"
                          style={{ color: stats.tierColor }}
                        >
                          {stats.tierLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: VIBE DIALS (TWIST UNTIL IT CLICKS) */}
          {tab === "dials" && (
            <div className="flex flex-col gap-4">
              {/* Top Action Row: Kid-Safe 6+ + Lock & Roll */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#f6f5f0] px-3.5 py-2.5 border border-[var(--hairline)]">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck
                    className="h-4 w-4"
                    style={{ color: dials.kidSafe ? "#347252" : "#767770" }}
                  />
                  <div>
                    <div className="text-[12px] font-medium text-[#232421]">
                      Kid-Safe 6+ Mode
                    </div>
                    <div className="text-[10.5px] text-[#62635d]">
                      Rounded corners, zero loose magnets, screw-shut battery bay
                    </div>
                  </div>
                  <TactileSwitch
                    checked={dials.kidSafe}
                    onChange={(checked) =>
                      onDialsChange({ ...dials, kidSafe: checked })
                    }
                    label="Toggle Kid-Safe 6+ Mode"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleLockAndRoll}
                  className="tactile-key-signal inline-flex h-[34px] items-center gap-1.5 rounded-[9px] px-3.5 text-[12px] font-medium cursor-pointer"
                >
                  <Dices className="h-3.5 w-3.5" />
                  <span>Lock &amp; Roll</span>
                </button>
              </div>

              {/* 4 Physical Dial Selectors */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      key: "place",
                      meta: VIBE_DIAL_META.place,
                      value: dials.place,
                      locked: Boolean(dials.locks.place),
                      onPick: (id: LivingPlace) =>
                        onDialsChange({ ...dials, place: id }),
                    },
                    {
                      key: "feel",
                      meta: VIBE_DIAL_META.feel,
                      value: dials.feel,
                      locked: Boolean(dials.locks.feel),
                      onPick: (id: TactileFeel) =>
                        onDialsChange({ ...dials, feel: id }),
                    },
                    {
                      key: "depth",
                      meta: VIBE_DIAL_META.depth,
                      value: dials.depth,
                      locked: Boolean(dials.locks.depth),
                      onPick: (id: BuildDepth) =>
                        onDialsChange({ ...dials, depth: id }),
                    },
                    {
                      key: "radio",
                      meta: VIBE_DIAL_META.radio,
                      value: dials.radio,
                      locked: Boolean(dials.locks.radio),
                      onPick: (id: RadioProfile) =>
                        onDialsChange({ ...dials, radio: id }),
                    },
                  ] as const
                ).map((dial) => {
                  const activeOpt = dial.meta.options.find(
                    (o) => o.id === dial.value,
                  );
                  return (
                    <div
                      key={dial.key}
                      className="rounded-[12px] bg-[#f6f5f0] p-3 border border-[var(--hairline)]"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="engraved-label !text-[#232421]">
                          {dial.meta.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleLock(dial.key)}
                          title={
                            dial.locked
                              ? "Unlock this dial for Lock & Roll"
                              : "Lock this dial during Lock & Roll"
                          }
                          className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 mono-num text-[9.5px] transition-colors cursor-pointer"
                          style={{
                            backgroundColor: dial.locked
                              ? "rgba(250, 81, 27, 0.12)"
                              : "rgba(35, 36, 33, 0.06)",
                            color: dial.locked ? "#aa3108" : "#62635d",
                          }}
                        >
                          {dial.locked ? (
                            <>
                              <Lock className="h-2.5 w-2.5" />
                              <span>Locked</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-2.5 w-2.5" />
                              <span>Free</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="instrument-well grid grid-cols-4 gap-1 p-1">
                        {dial.meta.options.map((opt) => {
                          const active = opt.id === dial.value;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                (dial.onPick as (v: string) => void)(opt.id)
                              }
                              className="rounded-[6px] py-1.5 text-[10.5px] font-medium transition-all cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "#fcfbf8"
                                  : "transparent",
                                color: active ? "#232421" : "#62635d",
                                boxShadow: active
                                  ? "0 1px 2px rgba(35,36,33,0.12)"
                                  : "none",
                              }}
                            >
                              {opt.short}
                            </button>
                          );
                        })}
                      </div>

                      {activeOpt && (
                        <p className="mt-1.5 text-[10.5px] text-[#62635d]">
                          {activeOpt.hint}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 3 Live-Dealt Concept Cards */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="engraved-label">
                    Live-Dealt Concepts · Click Any to Load in Studio
                  </span>
                  <button
                    type="button"
                    onClick={() => setDealSeed((s) => s + 1)}
                    className="mono-num text-[10px] text-[#62635d] hover:text-[#FA511B] cursor-pointer"
                  >
                    Deal 3 fresh →
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {dealtCards.map((card) => {
                    const finish = MATERIAL_META[card.design.finish];
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          onSelectDesign(card.design);
                          onClose();
                        }}
                        className="group flex flex-col justify-between rounded-[12px] bg-[#fcfbf8] p-3 text-left border border-[var(--hairline)] hover:border-[#FA511B]/55 transition-all hover:-translate-y-[1px] cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="mono-num text-[10px] font-semibold text-[#FA511B]">
                              {card.code}
                            </span>
                            <span
                              className="h-[10px] w-[10px] rounded-full border border-[rgba(35,36,33,0.2)]"
                              style={{ background: finish.swatchCss }}
                              title={finish.label}
                            />
                          </div>
                          <h4 className="mt-1 font-display text-[14.5px] font-semibold text-[#232421] group-hover:text-[#FA511B] transition-colors">
                            {card.title}
                          </h4>
                          <p className="mt-1 text-[11px] leading-[1.4] text-[#62635d]">
                            {card.pitch}
                          </p>
                          {card.nudge && (
                            <p className="mt-1.5 rounded bg-[#f6f5f0] px-2 py-1 text-[10px] text-[#62635d]">
                              {card.nudge}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-[rgba(35,36,33,0.08)] pt-2">
                          <span className="mono-num text-[9.5px] text-[#767770]">
                            {card.badge}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#232421] group-hover:text-[#FA511B]">
                            Load <ArrowUpRight className="h-3 w-3" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PASTE A BRAINSTORM */}
          {tab === "brainstorm" && (
            <div className="flex flex-col gap-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="detent-brainstorm-textarea"
                    className="engraved-label !text-[#232421]"
                  >
                    Paste Messy Notes, Chat Snippets, or Bullet Lists
                  </label>
                  <div className="flex items-center gap-1.5">
                    {SAMPLE_BRAINSTORMS.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => setBrainstormText(sample.text)}
                        className="rounded-full bg-[#e7e5df] px-2 py-0.5 text-[10px] text-[#62635d] hover:text-[#232421] transition-colors cursor-pointer"
                      >
                        Try: {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  id="detent-brainstorm-textarea"
                  rows={5}
                  value={brainstormText}
                  onChange={(e) => setBrainstormText(e.target.value)}
                  placeholder="Paste anything… e.g. 'I want something for my kids' morning routine, or maybe a silent e-ink desk widget that tracks coffee brews, or a pocket trail compass…'"
                  className="instrument-well w-full resize-none rounded-[10px] p-3 text-[12.5px] leading-relaxed text-[#232421] placeholder:text-[#767770]/75 outline-none focus:ring-1.5 focus:ring-[#FA511B]/60"
                />

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#767770]">
                    Runs locally with zero API key needed — extracts concrete
                    buildable specs.
                  </span>
                  <button
                    type="button"
                    onClick={handleExtractBrainstorm}
                    className="tactile-key-signal inline-flex h-[36px] items-center gap-1.5 rounded-[9px] px-4 text-[12px] font-medium cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Extract Hardware Ideas</span>
                  </button>
                </div>
              </div>

              {extractedCards.length > 0 && (
                <div>
                  <span className="engraved-label block mb-2">
                    Extracted Buildable Concepts ({extractedCards.length})
                  </span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {extractedCards.map((card) => {
                      const finish = MATERIAL_META[card.design.finish];
                      const stats = estimatePresetQuickStats(card.design);
                      return (
                        <div
                          key={card.id}
                          className="flex flex-col justify-between rounded-[12px] bg-[#f6f5f0] p-3 border border-[var(--hairline)]"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="mono-num text-[10px] font-semibold text-[#62635d]">
                                {card.code} · {card.badge}
                              </span>
                              <span className="mono-num text-[11px] font-semibold text-[#232421]">
                                ~${stats.priceEst}
                              </span>
                            </div>
                            <h4 className="mt-1 font-display text-[14.5px] font-semibold text-[#232421]">
                              {card.title}
                            </h4>
                            <p className="mt-1 text-[11px] leading-[1.4] text-[#62635d]">
                              {card.pitch}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(35,36,33,0.08)] pt-2">
                            <span className="mono-num text-[9.5px] text-[#767770] capitalize">
                              {card.design.form} · {finish.shortLabel} ·{" "}
                              {stats.tierLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectDesign(card.design);
                                onClose();
                              }}
                              className="tactile-key inline-flex items-center gap-1 rounded-[7px] px-2.5 py-1 text-[11px] font-medium text-[#232421] hover:text-[#FA511B] cursor-pointer"
                            >
                              <span>Load in Studio</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
