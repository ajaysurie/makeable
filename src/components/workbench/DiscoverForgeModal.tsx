"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Box,
  Cable,
  Check,
  ChevronDown,
  CircleDot,
  CircleHelp,
  CloudSun,
  Compass,
  Cpu,
  Disc3,
  KeyboardMusic,
  Loader2,
  Moon,
  Mountain,
  Printer,
  Radar,
  Radio,
  Ruler,
  ScanLine,
  Sparkles,
  StickyNote,
  Thermometer,
  Vibrate,
  Wand2,
  Wifi,
  Wind,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ByokSettings, DeviceDesign } from "@/types/hardware";
import {
  ANTI_FEATURE_OPTIONS,
  CAPABILITY_BY_ID,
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

const CATEGORY_TABS: { id: CapabilityCategory; label: string; icon: LucideIcon }[] = [
  { id: "sense", label: "Sense", icon: Compass },
  { id: "express", label: "Express", icon: Sparkles },
  { id: "connect", label: "Connect", icon: Radio },
];

const MOMENTS: Record<string, [string, LucideIcon]> = {
  "kids-bedtime-magic": ["Screen-free kids", Moon],
  "phone-out-of-room": ["No-phone desk", Disc3],
  "paper-tickets-counter": ["Paper kitchen ritual", StickyNote],
  "offgrid-adventure": ["Off-grid hike", Mountain],
  "ambient-home-sense": ["Ambient home", CloudSun],
  "pocket-instrument": ["Pocket synth", KeyboardMusic],
};

const CAPABILITIES: Record<string, [string, LucideIcon]> = {
  "mmwave-radar": ["mmWave Radar", Radar],
  "nfc-tokens": ["NFC Tap Tokens", ScanLine],
  "tof-laser": ["Laser Ruler", Ruler],
  "thermal-ir": ["IR Heat Vision", Thermometer],
  "air-atmosphere": ["Air Quality", Wind],
  "imu-compass": ["Tilt & Compass", Compass],
  "thermal-printer": ["Thermal Printer", Printer],
  "epaper-ink": ["E-Paper Ink", StickyNote],
  "ambient-glow": ["Diffused LEDs", Sparkles],
  "i2s-voice": ["I2S Audio", AudioLines],
  "haptic-clicks": ["Haptic Pulses", Vibrate],
  "rotary-ring": ["Rotary Dial", Disc3],
  "lora-offgrid": ["915MHz LoRa", Radio],
  "esp-now": ["ESP-NOW Pairing", CircleDot],
  "wifi-glance": ["Wi-Fi Updates", Wifi],
  "offline-hermit": ["Offline Core", Cable],
};

const SHORT_LABELS: Record<string, string> = {
  "Zero phone app": "No app",
  "No screen — ambient only": "No screen",
  "Weeks of battery life": "Long battery",
  "Zero soldering (plug & play)": "No solder",
  "Kid-droppable (no loose magnets)": "Drop resistant",
  "Under $65 total": "Under $65",
  "refine-ritual": "Trigger",
  "refine-antifeature": "Constraints",
  "refine-superpower": "Add a twist",
  "ritual-token": "Tap a token",
  "ritual-presence": "Walk by",
  "ritual-paper": "Press a key",
  "ritual-dial": "Turn a dial",
  "anti-zerosolder": "No solder",
  "anti-offline": "Offline",
  "anti-budget": "Under $65",
  "twist-printer": "+ Printer",
  "twist-lora": "+ LoRa",
  "twist-thermal": "+ Heat vision",
  "twist-sibling": "+ Pair devices",
  "twist-voice": "+ Voice",
};

const LOCAL_HOOKS: Record<string, string> = {
  "NFC TACTILE DOCK": "Set down a wooden token to start a story or a song.",
  "SCREENLESS AMBIENT TOTEM": "Walk in and a frosted stone wakes up with a warm glow.",
  "THERMAL TICKET PRINTER": "Press once and tear off a note to take with you.",
  "EXPOSED-PCB INSTRUMENT": "Play a tune on four mechanical keys in your pocket.",
  "OFF-GRID FIELD INSTRUMENT": "Take readings on the trail, even beyond Wi-Fi.",
  "WALNUT E-PAPER MONOLITH": "Glance at a paper-like display set in oiled walnut.",
};

function ConceptCard({
  proposal,
  onOpen,
}: {
  proposal: IdeationProposal;
  onOpen: (design: DeviceDesign, shop: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { design, title, angle, pitch, estCostUsd, ritual, whyHardwareWins } = proposal;
  const hook = design.synthesizedBy === "local" ? LOCAL_HOOKS[design.categoryLabel] : undefined;
  return (
    <article className="rounded-2xl border border-[#232421]/10 bg-[#FCFBF8] px-4 py-3 shadow-xs">
      <div className="flex items-center gap-2">
        <h3
          className="font-display min-w-0 truncate max-sm:max-w-[65%] max-sm:shrink-0 text-[17px] font-semibold tracking-[-0.035em]"
          title={title}
        >
          {title}
        </h3>
        <span
          className="min-w-0 truncate rounded-full bg-[#FA511B]/10 px-2 py-0.5 text-[10px] font-medium text-[#AA3108]"
          title={angle}
        >
          {angle}
        </span>
        <span
          className="mono-num ml-auto shrink-0 text-[12px] font-medium text-[#347252]"
          title="Estimated parts cost"
        >
          ~${Math.round(estCostUsd)}
        </span>
      </div>
      <p className={`mt-1 text-[12px] text-[#62635D] ${expanded ? "" : "truncate"}`}>
        {expanded ? pitch : (hook ?? pitch)}
      </p>
      {expanded && (
        <div className="mt-3 space-y-2 border-t border-[#232421]/10 pt-3 text-[12px] leading-relaxed">
          <p>
            <strong className="mr-1.5 font-semibold">Ritual</strong>
            {ritual}
          </p>
          <p>
            <strong className="mr-1.5 font-semibold text-[#347252]">Why hardware wins</strong>
            {whyHardwareWins}
          </p>
        </div>
      )}
      <div className="mt-3 flex items-center gap-2 text-[11.5px] font-medium max-sm:gap-1 max-sm:[&_button]:px-1.5">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mr-auto flex h-8 cursor-pointer items-center gap-1 text-[#62635D] hover:text-[#232421]"
        >
          Details{" "}
          <ChevronDown className={`size-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
        <button
          type="button"
          onClick={() => onOpen(design, false)}
          className="tactile-key flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] px-3"
        >
          <Box className="size-3.5" />
          3D
        </button>
        <button
          type="button"
          onClick={() => onOpen(design, true)}
          className="tactile-key-signal flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] px-3"
        >
          Shop Live Parts <ArrowRight className="size-3.5 max-sm:hidden" />
        </button>
      </div>
    </article>
  );
}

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
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const infoRef = React.useRef<HTMLElement>(null);
  const [infoId, setInfoId] = useState<string | null>(null);
  const [selectedCaps, setSelectedCaps] = useState<string[]>(["nfc-tokens", "i2s-voice"]);
  const [selectedMoment, setSelectedMoment] = useState<string | undefined>(undefined);
  const [freeformIdea, setFreeformIdea] = useState("");
  const [antiFeatures, setAntiFeatures] = useState<string[]>([
    "Zero phone app",
    "No screen — ambient only",
  ]);
  const [formArchetype, setFormArchetype] = useState<string | undefined>(undefined);
  const [ritualChoice, setRitualChoice] = useState<string | undefined>(undefined);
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
    setInfoId(null);
    setCapCategory(CAPABILITY_BY_ID[found.recommendedCapabilityIds[0]].category);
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

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) setInfoId(null);
    else if (infoId) infoRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, infoId]);

  if (!open) return null;
  const info = infoId ? CAPABILITY_BY_ID[infoId] : undefined;
  const formName = FORM_ARCHETYPE_OPTIONS.find((form) => form.id === formArchetype)?.name;
  const summary = [
    ...(formName ? [formName] : []),
    ...antiFeatures.map((item) => SHORT_LABELS[item] ?? item),
  ];

  const openDesign = (design: DeviceDesign, shop: boolean) => {
    onSelectDesign(design, shop);
    onClose();
  };

  const visibleCapabilities = HARDWARE_CAPABILITIES.filter((c) => c.category === capCategory);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Discover & Refine"
      className="fixed inset-0 m-auto h-dvh max-h-none w-screen max-w-none items-center justify-center bg-transparent p-2 text-[#232421] open:flex backdrop:bg-[#232421]/30 backdrop:backdrop-blur-[6px] sm:p-5"
      onClick={onClose}
      onCancel={onClose}
    >
      <div
        className="instrument-sheet flex h-[min(760px,94dvh)] w-[min(1140px,96vw)] flex-col overflow-hidden [&_button]:cursor-pointer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#232421]/10 bg-[#F6F5F0] px-3 py-3 sm:px-6">
          <h2 className="font-display flex items-center gap-2.5 text-[18px] font-semibold tracking-[-0.035em] max-sm:hidden">
            <span className="size-2 rounded-full bg-[#FA511B]" /> Discover &amp; Refine
          </h2>
          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
            <div className="instrument-well flex items-center gap-1 p-1">
              <button
                type="button"
                aria-pressed={view === "forge"}
                onClick={() => setView("forge")}
                className={`rounded-md px-3 max-sm:px-2 py-1.5 text-[11.5px] font-medium transition ${
                  view === "forge"
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                Capability Forge
              </button>
              <button
                type="button"
                aria-pressed={view === "starters"}
                onClick={() => setView("starters")}
                className={`rounded-md px-3 max-sm:px-2 py-1.5 text-[11.5px] font-medium transition ${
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
                        <details className="group mt-2 text-[12px] text-[#62635D]">
                          <summary className="flex cursor-pointer list-none items-center gap-1 font-medium">
                            Ritual <ChevronDown className="size-3 group-open:rotate-180" />
                          </summary>
                          <p className="mt-1.5">{preset.productBrief.ritual}</p>
                        </details>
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
          <div className="studio-scroll flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
            <div className="flex shrink-0 items-center gap-5 border-b border-[#232421]/10 px-4 py-4 lg:px-6">
              <span className="engraved-label hidden xl:block">Start with a moment</span>
              <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {FRICTION_MOMENTS.map((moment) => {
                  const [label, Icon] = MOMENTS[moment.id] ?? [moment.title, Sparkles];
                  const active = selectedMoment === moment.id;
                  return (
                    <button
                      key={moment.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyMoment(moment.id)}
                      className={`flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-1 text-[11.5px] font-medium transition ${
                        active
                          ? "border-[#FA511B]/60 bg-[#FA511B]/10 text-[#AA3108]"
                          : "border-[#232421]/10 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/30"
                      }`}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:min-h-0 lg:flex-1 lg:grid-cols-[1.12fr_1fr]">
              <div className="studio-scroll min-w-0 border-r border-[#232421]/10 p-4 lg:overflow-y-auto lg:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-display text-[17px] font-semibold tracking-[-0.03em]">
                    Hardware superpowers
                  </h3>
                  <span className="mono-num text-[11px] text-[#62635D]">
                    {selectedCaps.length} / 4 picked
                  </span>
                </div>
                <div className="instrument-well flex gap-1 p-1">
                  {CATEGORY_TABS.map(({ id, label, icon: Icon }) => {
                    const active = capCategory === id;
                    const count = selectedCaps.filter(
                      (cap) => CAPABILITY_BY_ID[cap]?.category === id,
                    ).length;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setCapCategory(id);
                          setInfoId(null);
                        }}
                        className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition ${
                          active ? "bg-[#FCFBF8] shadow-sm" : "text-[#62635D] hover:text-[#232421]"
                        }`}
                      >
                        <Icon className="size-3.5 max-sm:hidden" />
                        {label}
                        {count > 0 && (
                          <span className="mono-num rounded-full bg-[#FA511B]/15 px-1.5 text-[10px] text-[#AA3108]">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {visibleCapabilities.map((cap) => {
                    const picked = selectedCaps.includes(cap.id);
                    const [label, Icon] = CAPABILITIES[cap.id] ?? [cap.name, Cpu];
                    return (
                      <div key={cap.id} className="relative">
                        <button
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleCapability(cap.id)}
                          className={`flex h-[104px] w-full flex-col justify-between rounded-[14px] border p-3 text-left transition hover:-translate-y-px active:translate-y-px ${
                            picked
                              ? "border-[#FA511B] bg-[#FFF6EF] shadow-sm ring-1 ring-[#FA511B]/15"
                              : "border-[#232421]/10 bg-gradient-to-b from-[#FCFBF8] to-[#F5F3ED] shadow-xs hover:border-[#232421]/25"
                          }`}
                        >
                          <Icon
                            strokeWidth={1.6}
                            className={`size-6 ${picked ? "text-[#FA511B]" : "text-[#4C4D48]"}`}
                          />
                          <span className="text-[12.5px] font-semibold tracking-[-0.015em]">
                            {label}
                          </span>
                          <span
                            className={`mono-num inline-flex items-center self-start gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] ${
                              picked
                                ? "bg-[#FA511B]/10 text-[#AA3108]"
                                : "bg-[#E7E5DF] text-[#62635D]"
                            }`}
                          >
                            {picked && <Check className="size-3" />}
                            {cap.typicalPriceUsd}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Learn about ${label}`}
                          aria-expanded={infoId === cap.id}
                          onClick={() => setInfoId(infoId === cap.id ? null : cap.id)}
                          className="absolute top-1 right-1 grid size-8 place-items-center rounded-full text-[#767770] hover:bg-[#232421]/5 hover:text-[#232421] aria-expanded:text-[#FA511B]"
                        >
                          <CircleHelp className="size-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {info && (
                  <section
                    ref={infoRef}
                    className="mt-3 space-y-2 rounded-xl border border-[#232421]/10 bg-[#F6F5F0] p-4 text-[12px] leading-relaxed text-[#4C4D48]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h4 className="font-semibold text-[#232421]">{info.name}</h4>
                      <button
                        type="button"
                        aria-label="Close hardware details"
                        onClick={() => setInfoId(null)}
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <p>{info.plainEnglish}</p>
                    <p>
                      <strong className="mr-1.5 font-semibold text-[#347252]">Unlocks</strong>
                      {info.unlocks}
                    </p>
                    <p>
                      <strong className="mr-1.5 font-semibold">Hardware</strong>
                      {info.hardwareExample}
                    </p>
                    <p>
                      <strong className="mr-1.5 font-semibold text-[#AA3108]">Tradeoff</strong>
                      {info.tradeoff}
                    </p>
                  </section>
                )}

                <details className="group mt-5 border-y border-[#232421]/10 py-3.5">
                  <summary className="flex cursor-pointer list-none items-center gap-2">
                    <span className="shrink-0 text-[13px] font-semibold">
                      Shape &amp; Constraints
                    </span>
                    <div className="ml-auto flex min-w-0 items-center gap-1 group-open:hidden">
                      {summary.slice(0, 2).map((item) => (
                        <span
                          key={item}
                          className="truncate rounded-full bg-[#E7E5DF] px-2 py-1 text-[10.5px] text-[#4C4D48]"
                        >
                          {item}
                        </span>
                      ))}
                      {summary.length > 2 && (
                        <span className="text-[11px] text-[#62635D]">+{summary.length - 2}</span>
                      )}
                    </div>
                    <ChevronDown className="size-4 shrink-0 group-open:ml-auto group-open:rotate-180" />
                  </summary>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {ANTI_FEATURE_OPTIONS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={antiFeatures.includes(item)}
                        onClick={() => toggleAntiFeature(item)}
                        className="rounded-full border border-[#232421]/12 px-2.5 py-1 text-[11px] hover:border-[#232421]/30 aria-pressed:bg-[#232421] aria-pressed:text-[#FCFBF8]"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {FORM_ARCHETYPE_OPTIONS.map((arch) => (
                      <button
                        key={arch.id}
                        type="button"
                        aria-pressed={formArchetype === arch.id}
                        onClick={() =>
                          setFormArchetype(formArchetype === arch.id ? undefined : arch.id)
                        }
                        title={arch.tagline}
                        className="rounded-lg border border-[#232421]/10 bg-[#F6F5F0] px-2 py-2 text-[11px] font-medium hover:border-[#232421]/25 aria-pressed:border-[#FA511B] aria-pressed:bg-[#FA511B]/10 aria-pressed:text-[#AA3108]"
                      >
                        {arch.name}
                      </button>
                    ))}
                  </div>
                </details>

                <form
                  className="mt-5 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!isLoading) void runAiIdeation();
                  }}
                >
                  <input
                    type="text"
                    value={freeformIdea}
                    onChange={(e) => setFreeformIdea(e.target.value)}
                    aria-label="Add your own twist"
                    placeholder="Add your own twist…"
                    className="instrument-well min-w-0 flex-1 px-3 py-2.5 text-[13px] outline-none placeholder:text-[#767770] focus:ring-1 focus:ring-[#FA511B]"
                  />
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="tactile-key-signal flex shrink-0 items-center gap-1.5 rounded-xl px-4 text-[12px] font-medium disabled:opacity-60"
                  >
                    {isLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="size-3.5" />
                    )}
                    Forge Ideas
                  </button>
                </form>
                {insight && (
                  <details className="group mt-4 text-[12px] leading-relaxed">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-[#347252]">
                      <Cpu className="size-3.5" />
                      Hardware reality check{" "}
                      <ChevronDown className="size-3 group-open:rotate-180" />
                    </summary>
                    <p className="mt-2 text-[#4C4D48]">{insight}</p>
                  </details>
                )}
              </div>

              <section className="studio-scroll min-w-0 bg-[#F3F1EC]/80 p-4 lg:overflow-y-auto lg:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-[17px] font-semibold tracking-[-0.03em]">
                    Concepts
                  </h3>
                  <span className="engraved-label flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-[#347252]" />
                    {isLoading ? "Forging" : modeLabel}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {proposals.map((proposal) => (
                    <ConceptCard key={proposal.id} proposal={proposal} onOpen={openDesign} />
                  ))}
                </div>
                {refinements.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {refinements.map((q) => (
                      <div key={q.id} className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="min-w-[74px] text-[11.5px] font-medium text-[#62635D]"
                          title={q.whyItMatters}
                        >
                          {SHORT_LABELS[q.id] ?? q.question}
                        </span>
                        {q.options.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => applyRefinementOption(opt.patch)}
                            title={opt.effectSummary}
                            className="rounded-full border border-[#232421]/10 bg-[#FCFBF8] px-2.5 py-1.5 text-[11px] font-medium transition hover:border-[#FA511B] hover:text-[#AA3108] active:bg-[#FA511B]/10"
                          >
                            {opt.id === "anti-noscreen"
                              ? antiFeatures.includes("No screen — ambient only")
                                ? "Add e-paper"
                                : "No screen"
                              : (SHORT_LABELS[opt.id] ?? opt.label)}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
