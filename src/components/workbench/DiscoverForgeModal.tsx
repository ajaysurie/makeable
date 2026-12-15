"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Cable,
  Check,
  ChevronDown,
  CircleDot,
  CircleHelp,
  CloudSun,
  Compass,
  Cpu,
  Disc3,
  Eye,
  Globe,
  KeyRound,
  KeyboardMusic,
  Loader2,
  Moon,
  Mountain,
  Plus,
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
import {
  generateIdeationProposals,
  type IdeationInput,
  type IdeationProposal,
  type RefinementPrompt,
} from "@/lib/hardware/ideationEngine";
import { MATERIAL_META } from "@/lib/cad/materials";
import { getPortraitCacheKey, renderObjectPortrait } from "@/lib/cad/portraitRenderer";
import { ObjectSvgFallback } from "@/components/workbench/ObjectSvgFallback";
import {
  detectByokSummary,
  type AiServerStatus,
} from "@/components/workbench/AiKeyModal";

export interface DiscoverForgeModalProps {
  open: boolean;
  onClose: () => void;
  activeDesign: DeviceDesign;
  byok: ByokSettings;
  drawerItems: string[];
  onSelectDesign: (design: DeviceDesign, openLiveShop?: boolean) => void;
  onAddToGallery?: (
    design: DeviceDesign,
  ) => Promise<{ status: "published" | "local"; sharePath?: string } | void> | void;
  galleryIds?: Set<string>;
  serverStatus?: AiServerStatus | null;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
  onOpenAiKeyModal?: () => void;
}

const PORTRAIT_OPTS = { width: 520, height: 390, transparent: true } as const;

const FORM_BACKDROPS: Record<string, string> = {
  lantern: "#DDD4C5",
  gauge: "#E8E5DA",
  wand: "#DBE1DE",
  tray: "#E6DCD0",
  desk: "#E9DED3",
  dial: "#E0D5C4",
  field: "#D8DFDF",
  tile: "#D5D0C8",
};

const CATEGORY_TABS: { id: CapabilityCategory; label: string; icon: LucideIcon }[] = [
  { id: "sense", label: "Sense", icon: Compass },
  { id: "express", label: "Express", icon: Sparkles },
  { id: "connect", label: "Connect", icon: Radio },
];

const MOMENTS: Record<string, [string, LucideIcon]> = {
  "kids-bedtime-magic": ["Screen-free kids", Moon],
  "phone-out-of-room": ["No-phone desk", Disc3],
  "paper-tickets-counter": ["Kitchen & paper", StickyNote],
  "offgrid-adventure": ["Off-grid trail", Mountain],
  "ambient-home-sense": ["Ambient home", CloudSun],
  "pocket-instrument": ["Pocket music", KeyboardMusic],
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
  "refine-superpower": "Add flavor",
  "ritual-token": "Tap a token",
  "ritual-presence": "Walk by",
  "ritual-paper": "Press a key",
  "ritual-dial": "Turn a dial",
  "anti-zerosolder": "No solder",
  "anti-offline": "Offline",
  "anti-budget": "Under $65",
  "twist-printer": "+ Paper printer",
  "twist-lora": "+ LoRa radio",
  "twist-thermal": "+ Heat sensor",
  "twist-sibling": "+ Pair two",
  "twist-voice": "+ Voice",
};

const LOCAL_HOOKS: Record<string, string> = {
  "NFC TACTILE DOCK": "Set down a wooden token to start a story or song with zero screen.",
  "SCREENLESS AMBIENT TOTEM": "Walk in and a frosted stone wakes softly with warm ambient light.",
  "THERMAL TICKET PRINTER": "Press once to tear off a tactile paper note for your pocket.",
  "EXPOSED-PCB INSTRUMENT": "Play pocket chords and quick rhythms on four mechanical keys.",
  "OFF-GRID FIELD INSTRUMENT": "Sense and ping on the trail even miles outside cell service.",
  "WALNUT E-PAPER MONOLITH": "Glance at a calm, paper-like display set in oiled walnut.",
};

function VisualConceptCard({
  proposal,
  portraitUrl,
  isInGallery,
  compact = false,
  onOpen,
  onAddToGallery,
}: {
  proposal: IdeationProposal;
  portraitUrl?: string;
  isInGallery: boolean;
  compact?: boolean;
  onOpen: (design: DeviceDesign, shop: boolean) => void;
  onAddToGallery?: (
    design: DeviceDesign,
  ) => Promise<{ status: "published" | "local"; sharePath?: string } | void> | void;
}) {
  const [showHardware, setShowHardware] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishState, setPublishState] = useState<"published" | "local" | null>(null);
  const { design, title, angle, pitch, estCostUsd, ritual, whyHardwareWins } = proposal;
  const finishMeta = MATERIAL_META[design.finish];
  const backdrop = design.backdropHex ?? FORM_BACKDROPS[design.form] ?? "#E3DFD6";
  const hook = design.synthesizedBy === "local" ? LOCAL_HOOKS[design.categoryLabel] : undefined;
  const capIds = design.productBrief?.capabilityIds ?? [];
  const isDecoded = Boolean(portraitUrl && loadedUrl === portraitUrl);

  return (
    <article className="group flex flex-col overflow-hidden rounded-[16px] border border-[#232421]/10 bg-[#FCFBF8] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_14px_rgba(35,36,33,0.05)] transition hover:border-[#232421]/22 hover:shadow-[0_10px_24px_rgba(35,36,33,0.09)]">
      {/* Visual 3D Portrait Header */}
      <button
        type="button"
        onClick={() => onOpen(design, false)}
        aria-label={`Open ${title} in 3D Studio`}
        className={`relative block w-full overflow-hidden text-left cursor-pointer ${
          compact ? "aspect-[16/10]" : "aspect-[4/3]"
        }`}
        style={{ backgroundColor: backdrop }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 38% 24%, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0) 68%)",
          }}
        />
        <div
          className={`absolute inset-0 flex items-center justify-center p-2 transition-opacity duration-300 ${
            isDecoded ? "opacity-0" : "opacity-100"
          }`}
        >
          <ObjectSvgFallback design={design} className="h-full w-full" />
        </div>
        {portraitUrl && (
          <img
            src={portraitUrl}
            alt={`${title} — ${pitch}`}
            draggable={false}
            onLoad={() => setLoadedUrl(portraitUrl)}
            className={`absolute inset-0 h-full w-full object-contain p-1.5 transition-[opacity,transform] duration-300 group-hover:scale-[1.03] ${
              isDecoded ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        {/* Top-left angle + form pill */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span className="rounded-full border border-[#232421]/10 bg-[#FCFBF8]/85 px-2 py-0.5 text-[10px] font-medium text-[#232421] backdrop-blur-sm">
            {angle}
          </span>
        </div>

        {/* Top-right honest price pill */}
        <span
          className="mono-num pointer-events-none absolute right-2.5 top-2.5 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/88 px-2 py-0.5 text-[10.5px] font-semibold text-[#2A5E43] backdrop-blur-sm"
          title="Estimated off-the-shelf parts cost"
        >
          ~${Math.round(estCostUsd)}
        </span>
      </button>

      {/* Visual-First Body */}
      <div className="flex flex-1 flex-col justify-between p-3.5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3
              className="font-display min-w-0 truncate text-[18px] font-semibold tracking-[-0.035em] text-[#232421]"
              title={title}
            >
              {title}
            </h3>
            <span className="mono-num shrink-0 text-[10px] uppercase tracking-[0.06em] text-[#767770]">
              {finishMeta.shortLabel}
            </span>
          </div>

          <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.4] text-[#4C4D48]">
            {hook ?? pitch}
          </p>

          {/* Subtle collapsible Hardware Inside disclosure */}
          <button
            type="button"
            aria-expanded={showHardware}
            onClick={() => setShowHardware((s) => !s)}
            className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#767770] transition hover:text-[#232421] cursor-pointer"
          >
            <Cpu className="h-3 w-3" />
            <span>Hardware inside</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${showHardware ? "rotate-180" : ""}`}
            />
          </button>

          {showHardware && (
            <div className="mt-2 space-y-2 rounded-xl border border-[#232421]/8 bg-[#F6F5F0] p-2.5 text-[11.5px] leading-relaxed text-[#4C4D48]">
              {capIds.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {capIds.map((cid) => (
                    <span
                      key={cid}
                      className="rounded-md border border-[#232421]/10 bg-[#FCFBF8] px-1.5 py-0.5 text-[10px] font-medium text-[#232421]"
                    >
                      {CAPABILITIES[cid]?.[0] ?? CAPABILITY_BY_ID[cid]?.name ?? cid}
                    </span>
                  ))}
                </div>
              )}
              <p>
                <strong className="mr-1 font-semibold text-[#232421]">Ritual:</strong>
                {ritual}
              </p>
              <p>
                <strong className="mr-1 font-semibold text-[#347252]">Why hardware:</strong>
                {whyHardwareWins}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions: Publish to Gallery + Open in 3D */}
        <div className="mt-3 flex items-center gap-2 border-t border-[#232421]/8 pt-3">
          {onAddToGallery && (
            <button
              type="button"
              onClick={async () => {
                if (publishing || isInGallery || publishState) return;
                setPublishing(true);
                try {
                  const res = await onAddToGallery(design);
                  setPublishState(res?.status === "published" ? "published" : "local");
                } finally {
                  setPublishing(false);
                }
              }}
              disabled={isInGallery || Boolean(publishState) || publishing}
              className={`flex h-8.5 items-center justify-center gap-1 rounded-[10px] px-2.5 text-[11.5px] font-medium transition cursor-pointer ${
                isInGallery || publishState
                  ? "border border-[#347252]/30 bg-[#347252]/10 text-[#2A5E43] cursor-default"
                  : "tactile-key text-[#232421] disabled:opacity-60"
              }`}
            >
              {publishing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FA511B]" />
                  <span>Publishing…</span>
                </>
              ) : publishState === "published" || isInGallery ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Published</span>
                </>
              ) : publishState === "local" ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Saved locally</span>
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5 text-[#FA511B]" />
                  <span>Publish</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpen(design, false)}
            className="tactile-key-signal flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3 text-[11.5px] font-medium cursor-pointer"
          >
            <span>Open in 3D</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function DiscoverForgeModal({
  open,
  onClose,
  byok,
  drawerItems,
  onSelectDesign,
  onAddToGallery,
  galleryIds,
  serverStatus,
  onQuotaUpdate,
  onOpenAiKeyModal,
}: DiscoverForgeModalProps) {
  const [entryMode, setEntryMode] = useState<"visual" | "hardware">("visual");
  const [capCategory, setCapCategory] = useState<CapabilityCategory>("sense");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const infoRef = useRef<HTMLElement>(null);
  const [infoId, setInfoId] = useState<string | null>(null);

  const [selectedCaps, setSelectedCaps] = useState<string[]>(["nfc-tokens", "i2s-voice"]);
  const [selectedMoment, setSelectedMoment] = useState<string | undefined>("kids-bedtime-magic");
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
  const [modeLabel, setModeLabel] = useState<string>("INSTANT");
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Offscreen 3D portrait cache for generated proposals
  const [portraitUrls, setPortraitUrls] = useState<Record<string, string>>({});
  const portraitUrlsRef = useRef<Record<string, string>>({});
  portraitUrlsRef.current = portraitUrls;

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
    ]
  );

  // Instant deterministic visual concepts whenever inputs change
  useEffect(() => {
    const local = generateIdeationProposals(ideationInput);
    setProposals(local.proposals);
    setRefinements(local.refinementQuestions);
    setInsight(local.capabilityInsight);
    setModeLabel("INSTANT");
  }, [ideationInput]);

  // Render real 3D portraits for the 3 active proposals whenever the modal is open
  useEffect(() => {
    if (!open || proposals.length === 0) return;
    let cancelled = false;
    async function renderAll() {
      for (const prop of proposals) {
        if (cancelled) return;
        const key = getPortraitCacheKey(prop.design, PORTRAIT_OPTS);
        if (portraitUrlsRef.current[key]) continue;
        const url = await renderObjectPortrait(prop.design, PORTRAIT_OPTS);
        if (cancelled || !url) continue;
        setPortraitUrls((prev) => (prev[key] ? prev : { ...prev, [key]: url }));
      }
    }
    void renderAll();
    return () => {
      cancelled = true;
    };
  }, [open, proposals]);

  const ownKey = useMemo(() => detectByokSummary(byok), [byok]);
  const hasLiveAi =
    ownKey.active ||
    Boolean(serverStatus?.serverKeyConfigured && (serverStatus.remaining ?? 0) > 0);

  const runAiIdeation = useCallback(async () => {
    setIsLoading(true);
    setAiNote(null);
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
        remaining?: number;
        limit?: number;
        note?: string;
      };
      if (data.proposals?.length) {
        setProposals(data.proposals);
        setRefinements(data.refinementQuestions ?? []);
        setInsight(data.capabilityInsight ?? "");
        setModeLabel((data.mode ?? "local").toUpperCase());
      }
      if (typeof data.remaining === "number" && typeof data.limit === "number") {
        onQuotaUpdate?.(data.remaining, data.limit);
      }
      if (data.note) {
        setAiNote(data.note);
      } else if (data.mode === "local" && !ownKey.active && !serverStatus?.serverKeyConfigured) {
        setAiNote("Using instant offline ideas. Add your own AI key for custom frontier concepts.");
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
  }, [
    byok.apiKey,
    byok.provider,
    ideationInput,
    onQuotaUpdate,
    ownKey.active,
    serverStatus?.serverKeyConfigured,
  ]);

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
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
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
      aria-label="Imagine & Invent"
      className="fixed inset-0 m-auto h-dvh max-h-none w-screen max-w-none items-center justify-center bg-transparent p-2 text-[#232421] open:flex backdrop:bg-[#232421]/30 backdrop:backdrop-blur-[6px] sm:p-5"
      onClick={onClose}
      onCancel={onClose}
    >
      <div
        className="instrument-sheet flex h-[min(820px,95dvh)] w-[min(1180px,96vw)] flex-col overflow-hidden [&_button]:cursor-pointer"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header with Clear Entry Path Toggle */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#232421]/10 bg-[#F6F5F0] px-3 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 max-sm:hidden">
            <span className="size-2 rounded-full bg-[#FA511B]" />
            <h2 className="font-display text-[18px] font-semibold tracking-[-0.035em]">
              Imagine &amp; Invent
            </h2>
          </div>

          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
            <div
              role="tablist"
              aria-label="Invention starting path"
              className="instrument-well flex items-center gap-1 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === "visual"}
                onClick={() => setEntryMode("visual")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11.5px] font-medium transition max-sm:px-2.5 ${
                  entryMode === "visual"
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-[#FA511B]" />
                <span>Visual First</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={entryMode === "hardware"}
                onClick={() => setEntryMode("hardware")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11.5px] font-medium transition max-sm:px-2.5 ${
                  entryMode === "hardware"
                    ? "bg-[#FCFBF8] text-[#232421] shadow-xs"
                    : "text-[#62635D] hover:text-[#232421]"
                }`}
              >
                <Cpu className="h-3.5 w-3.5 text-[#347252]" />
                <span>Hardware First</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Imagine & Invent"
              className="tactile-key flex h-8 w-8 items-center justify-center rounded-lg text-[#232421]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* PATH A: VISUAL FIRST (DEFAULT) — See 3 Rendered 3D Product Concepts Immediately */}
        {entryMode === "visual" ? (
          <div className="studio-scroll flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#F3F1EC]/70">
            {/* Compact Wish Input + Moment Chips */}
            <div className="shrink-0 space-y-3 border-b border-[#232421]/10 bg-[#FCFBF8] px-4 py-4 sm:px-6">
              <form
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!isLoading) void runAiIdeation();
                }}
              >
                <input
                  type="text"
                  value={freeformIdea}
                  onChange={(e) => setFreeformIdea(e.target.value)}
                  aria-label="Describe a product you wish existed"
                  placeholder="What do you wish existed? e.g. a quiet lamp that glows when it’s time to stretch…"
                  className="instrument-well min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-[13px] outline-none placeholder:text-[#767770] focus:ring-1.5 focus:ring-[#FA511B]/55"
                />
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="tactile-key-signal flex h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-[12.5px] font-medium disabled:opacity-60 sm:flex-none"
                  >
                    {isLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" />
                    )}
                    <span>{hasLiveAi ? "Imagine 3 with AI" : "Imagine 3"}</span>
                  </button>

                  {!hasLiveAi && onOpenAiKeyModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAiKeyModal();
                      }}
                      title="Add your OpenAI, Gemini, or Anthropic API key for live frontier AI ideas"
                      className="tactile-key flex h-[40px] items-center gap-1.5 rounded-xl px-3 text-[11.5px] font-medium text-[#232421]"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#FA511B]" />
                      <span className="hidden sm:inline">Add AI Key</span>
                    </button>
                  )}
                </div>
              </form>

              {/* 6 Moment Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="engraved-label mr-1 hidden md:inline">Or pick a moment</span>
                {FRICTION_MOMENTS.map((moment) => {
                  const [label, Icon] = MOMENTS[moment.id] ?? [moment.title, Sparkles];
                  const active = selectedMoment === moment.id;
                  return (
                    <button
                      key={moment.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyMoment(moment.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition ${
                        active
                          ? "border-[#232421] bg-[#232421] text-[#FCFBF8]"
                          : "border-[#232421]/10 bg-[#F6F5F0] text-[#4C4D48] hover:border-[#232421]/25 hover:text-[#232421]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Visual Product Concept Cards */}
            <div className="flex-1 px-4 py-5 sm:px-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-[16px] font-semibold tracking-[-0.03em] text-[#232421]">
                    3 physical concepts you can actually build
                  </h3>
                  {aiNote && (
                    <p className="mt-0.5 text-[11.5px] text-[#AA3108]">{aiNote}</p>
                  )}
                </div>
                <span className="engraved-label flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-[#347252]" />
                  {isLoading ? "IMAGINING…" : modeLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {proposals.map((proposal) => {
                  const key = getPortraitCacheKey(proposal.design, PORTRAIT_OPTS);
                  return (
                    <VisualConceptCard
                      key={proposal.id}
                      proposal={proposal}
                      portraitUrl={portraitUrls[key]}
                      isInGallery={Boolean(galleryIds?.has(proposal.design.id))}
                      onOpen={openDesign}
                      onAddToGallery={onAddToGallery}
                    />
                  );
                })}
              </div>

              {/* Quick Visual Refinement Chips */}
              {refinements.length > 0 && (
                <div className="mt-5 rounded-2xl border border-[#232421]/10 bg-[#FCFBF8]/90 px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="engraved-label">Steer the 3 concepts</span>
                    <button
                      type="button"
                      onClick={() => setEntryMode("hardware")}
                      className="text-[11.5px] font-medium text-[#62635D] underline decoration-[#232421]/20 underline-offset-2 hover:text-[#232421]"
                    >
                      Prefer picking exact sensors &amp; parts? Switch to Hardware First →
                    </button>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {refinements.flatMap((q) =>
                      q.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyRefinementOption(opt.patch)}
                          title={opt.effectSummary}
                          className="rounded-full border border-[#232421]/12 bg-[#F6F5F0] px-3 py-1 text-[11.5px] font-medium text-[#232421] transition hover:border-[#FA511B] hover:bg-[#FFF6EF] hover:text-[#AA3108]"
                        >
                          {opt.id === "anti-noscreen"
                            ? antiFeatures.includes("No screen — ambient only")
                              ? "Allow screen"
                              : "No screen"
                            : SHORT_LABELS[opt.id] ?? opt.label}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* PATH B: HARDWARE FIRST — Pick Superpowers, See Visual Products Live */
          <div className="studio-scroll flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
            <div className="grid grid-cols-1 lg:min-h-0 lg:flex-1 lg:grid-cols-[1.08fr_1fr]">
              <div className="studio-scroll min-w-0 border-r border-[#232421]/10 bg-[#FCFBF8] p-4 lg:overflow-y-auto lg:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-[17px] font-semibold tracking-[-0.03em]">
                      Start from hardware superpowers
                    </h3>
                    <p className="text-[11.5px] text-[#62635D]">
                      Pick 1–4 real off-the-shelf modules and see what products they unlock.
                    </p>
                  </div>
                  <span className="mono-num shrink-0 text-[11px] text-[#62635D]">
                    {selectedCaps.length} / 4 picked
                  </span>
                </div>

                <div className="instrument-well flex gap-1 p-1">
                  {CATEGORY_TABS.map(({ id, label, icon: Icon }) => {
                    const active = capCategory === id;
                    const count = selectedCaps.filter(
                      (cap) => CAPABILITY_BY_ID[cap]?.category === id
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
                          className={`flex h-[100px] w-full flex-col justify-between rounded-[14px] border p-3 text-left transition hover:-translate-y-px active:translate-y-px ${
                            picked
                              ? "border-[#FA511B] bg-[#FFF6EF] shadow-sm ring-1 ring-[#FA511B]/15"
                              : "border-[#232421]/10 bg-gradient-to-b from-[#FCFBF8] to-[#F5F3ED] shadow-xs hover:border-[#232421]/25"
                          }`}
                        >
                          <Icon
                            strokeWidth={1.6}
                            className={`size-5 ${picked ? "text-[#FA511B]" : "text-[#4C4D48]"}`}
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

                <details className="group mt-4 border-y border-[#232421]/10 py-3">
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
                  <div className="mt-3 flex flex-wrap gap-1.5">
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
                  className="mt-4 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!isLoading) void runAiIdeation();
                  }}
                >
                  <input
                    type="text"
                    value={freeformIdea}
                    onChange={(e) => setFreeformIdea(e.target.value)}
                    aria-label="Describe a specific angle"
                    placeholder="Add a specific angle or room…"
                    className="instrument-well min-w-0 flex-1 rounded-xl px-3 py-2.5 text-[13px] outline-none placeholder:text-[#767770] focus:ring-1 focus:ring-[#FA511B]"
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
                    Invent 3
                  </button>
                </form>

                {insight && (
                  <details className="group mt-3.5 text-[12px] leading-relaxed">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-[#347252]">
                      <Cpu className="size-3.5" />
                      Hardware reality check{" "}
                      <ChevronDown className="size-3 group-open:rotate-180" />
                    </summary>
                    <p className="mt-2 text-[#4C4D48]">{insight}</p>
                  </details>
                )}
              </div>

              {/* Right Column: Visual Rendered Concept Cards */}
              <section className="studio-scroll min-w-0 bg-[#F3F1EC]/80 p-4 lg:overflow-y-auto lg:p-6">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-[17px] font-semibold tracking-[-0.03em]">
                    Visual Concepts
                  </h3>
                  <span className="engraved-label flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-[#347252]" />
                    {isLoading ? "INVENTING" : modeLabel}
                  </span>
                </div>
                <div className="space-y-3">
                  {proposals.map((proposal) => {
                    const key = getPortraitCacheKey(proposal.design, PORTRAIT_OPTS);
                    return (
                      <VisualConceptCard
                        key={proposal.id}
                        proposal={proposal}
                        portraitUrl={portraitUrls[key]}
                        isInGallery={Boolean(galleryIds?.has(proposal.design.id))}
                        compact={true}
                        onOpen={openDesign}
                        onAddToGallery={onAddToGallery}
                      />
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
