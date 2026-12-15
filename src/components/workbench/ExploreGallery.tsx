"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Globe,
  Heart,
  Layers,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import type {
  ByokSettings,
  DeviceDesign,
  DeviceSimulationState,
  MaterialId,
  ObjectWorld,
  TwistMutationId,
} from "@/types/hardware";
import type { IdeationProposal } from "@/lib/hardware/ideationEngine";
import type { StudioStageProps } from "@/components/studio/StudioStage";
import { MATERIAL_META } from "@/lib/cad/materials";
import {
  getPortraitCacheKey,
  renderObjectPortrait,
} from "@/lib/cad/portraitRenderer";
import { analyzeBom } from "@/lib/hardware/bomEngine";
import { buildPrototypePlan } from "@/lib/hardware/prototypeStages";
import {
  applyTwistMutation,
  getSuggestedCrossbreedPartner,
  getTwistAvailability,
  TWIST_MUTATIONS,
  type TwistMutationMeta,
} from "@/lib/hardware/twistEngine";
import { ObjectSvgFallback } from "@/components/workbench/ObjectSvgFallback";
import {
  AiQuotaPill,
  type AiServerStatus,
} from "@/components/workbench/AiKeyModal";

const StudioStage = dynamic<StudioStageProps>(
  () => import("@/components/studio/StudioStage").then((m) => m.StudioStage),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#E8E5DC]/70">
        <div className="flex flex-col items-center gap-2.5">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#232421]/15 border-t-[#FA511B]" />
          <span className="engraved-label">LOADING LIVE 3D</span>
        </div>
      </div>
    ),
  },
);

export interface CommunityCardMeta {
  id: string;
  creatorName: string | null;
  hearts: number;
  createdAt: string;
}

export interface ExploreGalleryProps {
  presets: DeviceDesign[];
  customIds?: Set<string>;
  communityMetaById?: Map<string, CommunityCardMeta>;
  activeDesignId: string;
  onOpenInStudio: (
    design: DeviceDesign,
    options?: { openShop?: boolean },
  ) => void;
  onOpenDiscover: () => void;
  onSwitchToStudio: () => void;
  /** Optional prompt submission right from the Gallery header/spark trigger */
  onQuickPrompt?: (prompt: string) => void;
  savedIds: string[];
  onToggleSaved: (id: string) => void;
  onAddToGallery?: (
    design: DeviceDesign,
  ) => Promise<{ status: "published" | "local"; sharePath?: string } | void> | void;
  onRemoveCustomObject?: (id: string) => void;
  byok: ByokSettings;
  serverStatus: AiServerStatus | null;
  onOpenAiKeyModal: () => void;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

function buildContributeIssueUrl(design: DeviceDesign): string {
  const title = `[Object Submission] ${design.name} — ${design.literalTitle ?? design.categoryLabel}`;
  const summary = [
    `### ${design.name}`,
    `**What it is:** ${design.literalTitle ?? design.categoryLabel}`,
    `**How it works:** ${design.galleryHook ?? design.tagline}`,
    `**Form & Finish:** \`${design.form}\` · \`${design.finish}\` (${design.dimensions.width}×${design.dimensions.depth}×${design.dimensions.height}mm)`,
    ``,
    `\`\`\`json`,
    JSON.stringify(
      {
        name: design.name,
        literalTitle: design.literalTitle,
        tagline: design.tagline,
        form: design.form,
        finish: design.finish,
        dimensions: design.dimensions,
        modules: design.modules,
        features: design.features,
      },
      null,
      2,
    ),
    `\`\`\``,
  ].join("\n");
  return `https://github.com/ajaysurie/makeable/issues/new?title=${encodeURIComponent(
    title,
  )}&body=${encodeURIComponent(summary)}`;
}

const WORLD_FILTERS: Array<{ id: "all" | ObjectWorld; label: string }> = [
  { id: "all", label: "All" },
  { id: "light", label: "Light & Atmosphere" },
  { id: "kinetic", label: "Kinetic & Mechanical" },
  { id: "surface", label: "Smart Surfaces" },
  { id: "paper", label: "Paper & Ink" },
  { id: "field", label: "Pocket & Field" },
  { id: "sound", label: "Sound & Play" },
];

const FALLBACK_WORLD: Record<string, ObjectWorld> = {
  wane: "light",
  lantern: "light",
  omen: "kinetic",
  gauge: "kinetic",
  magpie: "field",
  wand: "field",
  sip: "surface",
  tray: "surface",
  chit: "surface",
  touchstone: "sound",
  beacon: "field",
  hearth: "light",
  loom: "sound",
  plinth: "paper",
};

const FALLBACK_LITERAL: Record<string, string> = {
  wane: "20-Min Reading Hourglass",
  lantern: "20-Min Reading Hourglass",
  omen: "Knock-to-Check Weather Needle",
  gauge: "Knock-to-Check Weather Needle",
  magpie: "Color-Stealing Musical Stick",
  wand: "Color-Stealing Musical Stick",
  sip: "Mug-Temp Light Dish",
  tray: "Mug-Temp Light Dish",
  chit: "Live Office Air & VOC Display",
  touchstone: "Screen-Free NFC Audio Player",
  beacon: "2-Mile Off-Grid LoRa Radio",
  hearth: "Radar Ambient Wall Glow",
  loom: "4-Key Pocket Chord Synth",
  plinth: "e-Ink Pomodoro Desk Timer",
};

const FALLBACK_HOOK: Record<string, string> = {
  wane: "Flip it over for 20 minutes of warm reading light that slowly drains away",
  lantern: "Flip it over for 20 minutes of warm reading light that slowly drains away",
  omen: "Knock twice on the bezel and the brass needle points to minutes until rain",
  gauge: "Knock twice on the bezel and the brass needle points to minutes until rain",
  magpie: "Point at any surface to sample its color and play it back as a synth note",
  wand: "Point at any surface to sample its color and play it back as a synth note",
  sip: "Set your mug down and the light ring glows when it hits sipping temperature",
  tray: "Set your mug down and the light ring glows when it hits sipping temperature",
  chit: "Tracks stuffy office air, temp, and humidity — glows amber when you need fresh air",
  touchstone: "Tap a wooden NFC token on top to play stories or music with zero screen",
  beacon: "Send off-grid messages and compass pings up to 2 miles with no cell service",
  hearth: "Soft wall lamp that wakes gently when mmWave radar senses you enter",
  loom: "Tap four mechanical keys to play pocket chords and loop quick riffs",
  plinth: "Twist the brass dial to start a silent e-ink focus block on your desk",
};

const FALLBACK_TAG: Record<string, string> = {
  wane: "FLUTED LAMP · FLIP SENSOR",
  lantern: "FLUTED LAMP · FLIP SENSOR",
  omen: "NO SCREEN · SERVO NEEDLE",
  gauge: "NO SCREEN · SERVO NEEDLE",
  magpie: "COLOR SENSOR · SYNTH",
  wand: "COLOR SENSOR · SYNTH",
  sip: "TEMP SENSOR · LED RING",
  tray: "TEMP SENSOR · LED RING",
  chit: "BME680 VOC · 1.3\" OLED",
  touchstone: "NFC READER · SPEAKER",
  beacon: "915MHZ LORA · NO CELL",
  hearth: "24GHZ RADAR · WALL LED",
  loom: "4 MECH KEYS · AUDIO",
  plinth: "E-INK SCREEN · BRASS DIAL",
};

const FALLBACK_BACKDROP: Record<string, string> = {
  wane: "#DDD4C5",
  lantern: "#DDD4C5",
  omen: "#E8E5DA",
  gauge: "#E8E5DA",
  magpie: "#DBE1DE",
  wand: "#DBE1DE",
  sip: "#E6DCD0",
  tray: "#E6DCD0",
  chit: "#DFECE5",
  touchstone: "#E0D5C4",
  beacon: "#D8DFDF",
  hearth: "#D5D0C8",
  loom: "#D4D6D0",
  plinth: "#EAE5D9",
};

const SWATCH_STYLES: Record<MaterialId, React.CSSProperties> = {
  walnut: {
    backgroundImage:
      "repeating-linear-gradient(108deg, rgba(44,23,11,0.22) 0px, rgba(44,23,11,0.22) 1.4px, transparent 1.4px, transparent 4px), linear-gradient(118deg, #56321C 0%, #825333 34%, #643D23 58%, #93623F 82%, #4D2C18 100%)",
  },
  ceramic: {
    backgroundImage:
      "radial-gradient(circle at 32% 28%, #FDFCF8 0%, #EFECE3 56%, #D7D3C7 100%)",
  },
  aluminum: {
    backgroundImage:
      "repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0px, rgba(255,255,255,0.18) 1px, transparent 1px, transparent 2.5px), linear-gradient(135deg, #E2E5E4 0%, #C0C4C2 46%, #999E9C 76%, #CED1CF 100%)",
  },
  polycarbonate: {
    backgroundImage:
      "radial-gradient(circle at 30% 24%, rgba(250,253,252,0.95) 0%, rgba(212,225,220,0.86) 52%, rgba(154,172,166,0.92) 100%)",
  },
  pla: {
    backgroundImage:
      "repeating-linear-gradient(0deg, #DCD8CD 0px, #DCD8CD 1.5px, #CFCCC0 1.5px, #CFCCC0 3px)",
  },
};

const PORTRAIT_OPTS = { width: 720, height: 540, transparent: true } as const;

function resolveObjectWorld(design: DeviceDesign): ObjectWorld {
  if (design.world) return design.world;
  if (FALLBACK_WORLD[design.id]) return FALLBACK_WORLD[design.id];
  if (design.form === "lantern") return "light";
  if (design.form === "gauge") return "kinetic";
  if (design.form === "tray") return "surface";
  if (design.form === "wand") return "field";
  if (design.features?.hasThermalPaperSlot) return "paper";
  if (design.features?.hasAmbientLightMatrix) return "light";
  return "field";
}

function resolveLiteralTitle(design: DeviceDesign): string {
  return (
    design.literalTitle ?? FALLBACK_LITERAL[design.id] ?? design.categoryLabel
  );
}

function resolveGalleryHook(design: DeviceDesign): string {
  return design.galleryHook ?? FALLBACK_HOOK[design.id] ?? design.tagline;
}

function resolvePhysicalTag(design: DeviceDesign): string {
  return design.physicalTag ?? FALLBACK_TAG[design.id] ?? design.categoryLabel;
}

function resolveBackdropHex(design: DeviceDesign): string {
  return design.backdropHex ?? FALLBACK_BACKDROP[design.id] ?? "#E3DFD6";
}

function createInitialTwistSim(
  design?: DeviceDesign,
): DeviceSimulationState {
  const base: DeviceSimulationState = {
    encoderSteps: 0,
    timerMinutes: design?.display?.theme === "plinth" ? 45 : 25,
    isRunning: true,
    completedCount: 1,
    activePage: 0,
    activeKeyIndex: null,
    lastInteractionLabel: null,
  };

  if (!design) return base;

  if (design.form === "lantern") {
    return {
      ...base,
      lanternLevel: 0.68,
      lanternWarmth: 0.65,
      lanternFlipped: false,
    };
  }
  if (design.form === "gauge") {
    return {
      ...base,
      gaugeTarget: 0.63,
    };
  }
  if (design.form === "tray") {
    return {
      ...base,
      trayMugPlaced: false,
      trayTempState: "ready",
    };
  }
  if (design.form === "wand") {
    return {
      ...base,
      wandPulseNonce: 0,
      wandDistanceMm: 420,
    };
  }
  return base;
}

function getInteractiveHint(design: DeviceDesign): string {
  const partner = design.features?.crossbreedPartnerName;
  switch (design.form) {
    case "lantern":
      if (partner === "Color Wand" || partner === "Magpie") {
        return "Click chimney to steal pigment · Drag brass ring";
      }
      return "Click chimney to dim · Drag brass ring";
    case "gauge":
      if (partner === "Coffee Coaster" || partner === "Sip") {
        return "Click dial to sweep HOT · SIP · COLD";
      }
      return "Click dial to sweep needle";
    case "tray":
      if (partner === "Rain Dial" || partner === "Omen") {
        return "Click dish to check rain halo";
      }
      return "Click dish to set espresso mug";
    case "wand":
      if (partner === "Chord Pad" || partner === "Loom") {
        return "Press orange trigger to steal color & play chord";
      }
      if (design.features?.hasServoNeedle) {
        return "Press orange trigger to steal color & sweep needle";
      }
      return "Press orange trigger to steal color";
    default:
      if (design.features?.hasThermalPaperSlot) {
        return "Tap orange key to feed ticket · Drag to orbit";
      }
      if (design.features?.hasServoNeedle) {
        return "Click dial to sweep needle · Drag to orbit";
      }
      if (design.controls.hasEncoder) {
        return "Drag dial to twist · Drag backdrop to orbit";
      }
      return "Drag to orbit · Click controls";
  }
}

function MaterialSwatch({
  finish,
  size = "md",
}: {
  finish: MaterialId;
  size?: "sm" | "md";
}) {
  const meta = MATERIAL_META[finish];
  const dims = size === "sm" ? "h-3 w-3" : "h-[20px] w-[20px]";
  return (
    <span
      title={`${meta.label} — ${meta.finishSpec}`}
      aria-label={meta.label}
      className={`relative inline-block ${dims} shrink-0 rounded-full border border-[#232421]/18 shadow-[inset_0_1px_1px_rgba(255,255,255,0.82),0_1px_2px_rgba(35,36,33,0.1)]`}
      style={SWATCH_STYLES[finish]}
    />
  );
}

/**
 * Progressive portrait viewer: renders the architectural SVG silhouette immediately on frame 0
 * and smoothly crossfades (300ms) to the real offscreen WebGL PNG once decoded.
 */
function CardPortraitMedia({
  design,
  hook,
  portraitUrl,
}: {
  design: DeviceDesign;
  hook: string;
  portraitUrl?: string;
}) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const isDecoded = Boolean(portraitUrl && loadedUrl === portraitUrl);

  return (
    <>
      <div
        className={`absolute inset-0 flex items-center justify-center p-2 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035] ${
          isDecoded ? "opacity-0" : "opacity-100"
        }`}
      >
        <ObjectSvgFallback design={design} className="h-full w-full" />
      </div>

      {portraitUrl && (
        <img
          src={portraitUrl}
          alt={`${design.name} — ${hook}`}
          draggable={false}
          onLoad={() => setLoadedUrl(portraitUrl)}
          className={`absolute inset-0 h-full w-full object-contain p-1.5 transition-[opacity,transform] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035] ${
            isDecoded ? "opacity-100 duration-[180ms]" : "opacity-0 duration-300"
          }`}
          style={{
            transitionProperty: "opacity, transform",
            transitionDuration: isDecoded ? "300ms, 180ms" : "300ms, 180ms",
          }}
        />
      )}
    </>
  );
}

interface TwistRemixContentProps {
  sourcePreset: DeviceDesign;
  twistDraft: DeviceDesign;
  twistHistory: DeviceDesign[];
  twistSim: DeviceSimulationState;
  twistExplode: number;
  isMutated: boolean;
  hintDismissed: boolean;
  lastTwistNote: string | null;
  lastAddedPartNote: string | null;
  sourcePriceUsd: number;
  draftPriceUsd: number;
  suggestedPartner: DeviceDesign;
  isMobile: boolean;
  aiRemixIdeas: IdeationProposal[];
  isGeneratingRemixes: boolean;
  aiRemixModeLabel: string | null;
  isDraftSavedToGallery: boolean;
  isPublishingDraft: boolean;
  onGenerateAiRemixes: () => void;
  onApplyAiRemixIdea: (proposal: IdeationProposal) => void;
  onSaveDraftToGallery?: () => void;
  onToggleExplode: () => void;
  onSimPatch: (patch: Partial<DeviceSimulationState>) => void;
  onTurnEncoder: (deltaSteps: number) => void;
  onPressKey: (keyIndex: number) => void;
  onApplyMutation: (mutation: TwistMutationId) => void;
  onCyclePartner: () => void;
  onUndo: () => void;
  onResetOriginal: () => void;
  onClose: () => void;
  onCommitToStudio: () => void;
}

function TwistRemixContent({
  sourcePreset,
  twistDraft,
  twistHistory,
  twistSim,
  twistExplode,
  isMutated,
  hintDismissed,
  lastTwistNote,
  lastAddedPartNote,
  sourcePriceUsd,
  draftPriceUsd,
  suggestedPartner,
  isMobile,
  aiRemixIdeas,
  isGeneratingRemixes,
  aiRemixModeLabel,
  isDraftSavedToGallery,
  isPublishingDraft,
  onGenerateAiRemixes,
  onApplyAiRemixIdea,
  onSaveDraftToGallery,
  onToggleExplode,
  onSimPatch,
  onTurnEncoder,
  onPressKey,
  onApplyMutation,
  onCyclePartner,
  onUndo,
  onResetOriginal,
  onClose,
  onCommitToStudio,
}: TwistRemixContentProps) {
  const stageBackdrop = resolveBackdropHex(twistDraft);
  const priceDelta = draftPriceUsd - sourcePriceUsd;
  const activeHint =
    twistSim.lastInteractionLabel ??
    (!hintDismissed ? getInteractiveHint(twistDraft) : null);
  const isScreenlessAlready =
    !twistDraft.display.enabled &&
    (!twistDraft.modules.displayId ||
      twistDraft.modules.displayId === "thermal-printer-58mm");

  return (
    <div
      className={`grid w-full overflow-hidden bg-[#F6F5F0] ${
        isMobile
          ? "grid-cols-1"
          : "grid-cols-1 md:grid-cols-[52%_48%] md:min-h-[436px]"
      }`}
    >
      {/* Left 52%: Live interactive 3D StudioStage (embedded mode) */}
      <div
        className={`relative w-full overflow-hidden border-b border-[#232421]/10 transition-colors duration-300 md:border-r md:border-b-0 ${
          isMobile ? "h-[248px]" : "h-[320px] md:h-full md:min-h-[436px]"
        }`}
        style={{ backgroundColor: stageBackdrop }}
      >
        <StudioStage
          embedded={true}
          backdropHex={stageBackdrop}
          design={twistDraft}
          sim={twistSim}
          explode={twistExplode}
          cameraPreset={twistExplode > 0.2 ? "assembly" : "hero"}
          renderTreatment="catalog"
          printBedMode={false}
          sheetOpen={false}
          dockCompact={true}
          hoveredPart={null}
          selectedPart={null}
          onSimPatch={onSimPatch}
          onTurnEncoder={onTurnEncoder}
          onPressKey={onPressKey}
        />

        {/* Top-left subtle dimensions & live draft telemetry */}
        <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232421]/12 bg-[#FCFBF8]/88 px-2.5 py-1 text-[10.5px] font-medium text-[#232421] backdrop-blur-sm shadow-[0_1px_3px_rgba(35,36,33,0.06)]">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: isMutated ? "#FA511B" : "#347252" }}
            />
            <span className="font-display font-semibold tracking-[-0.02em]">
              {twistDraft.name}
            </span>
            <span className="mono-num text-[10px] text-[#62635D]">
              {Math.round(twistDraft.dimensions.width)}×
              {Math.round(twistDraft.dimensions.depth)}×
              {Math.round(twistDraft.dimensions.height)}mm
            </span>
          </span>
        </div>

        {/* Bottom-left contextual interactive hint or live interaction readout */}
        {activeHint && (
          <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 max-w-[70%]">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/86 px-2.5 py-1 text-[11px] font-medium text-[#232421] backdrop-blur-sm shadow-[0_2px_8px_rgba(35,36,33,0.08)]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FA511B]" />
              <span className="truncate">{activeHint}</span>
            </div>
          </div>
        )}

        {/* Bottom-right Explode peek toggle */}
        <div className="absolute bottom-3.5 right-3.5 z-10">
          <button
            type="button"
            onClick={onToggleExplode}
            aria-pressed={twistExplode > 0.2}
            className={`tactile-key flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
              twistExplode > 0.2
                ? "border-[#FA511B]/55 text-[#AA3108]"
                : "text-[#232421]"
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>{twistExplode > 0.2 ? "Assemble" : "Explode"}</span>
          </button>
        </div>
      </div>

      {/* Right 48%: Instant + Generative Remix controls */}
      <div className="flex min-h-0 flex-col justify-between p-4 md:p-5">
        {/* Top bar: Title + Undo + Original + Close */}
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="engraved-label">LIVE REMIX</div>
              <h3 className="font-display mt-0.5 truncate text-[19px] font-semibold tracking-[-0.03em] text-[#232421] leading-tight">
                Remix {sourcePreset.name}
              </h3>
              <p className="mt-0.5 truncate text-[12px] font-medium leading-tight text-[#232421]/75">
                {resolveLiteralTitle(twistDraft)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {twistHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onUndo}
                  title="Undo last remix"
                  className="tactile-key flex h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium text-[#232421] cursor-pointer"
                >
                  <Undo2 className="h-3 w-3 text-[#62635D]" />
                  <span>Undo</span>
                </button>
              )}
              {isMutated && (
                <button
                  type="button"
                  onClick={onResetOriginal}
                  title="Restore original preset"
                  className="tactile-key flex h-7 items-center gap-1 rounded-[8px] px-2 text-[11px] font-medium text-[#62635D] hover:text-[#232421] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Original</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close remix preview"
                className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-transparent text-[#62635D] transition hover:border-[#232421]/12 hover:bg-[#E7E5DF] hover:text-[#232421] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 5 Mutation Buttons */}
          <div className="mt-3 flex flex-col gap-1.5">
            {TWIST_MUTATIONS.map((mut: TwistMutationMeta) => {
              const availability = getTwistAvailability(twistDraft, mut.id);
              const isApplied = Boolean(
                twistDraft.appliedTwists?.includes(mut.id),
              );
              const isCrossbreed = mut.id === "crossbreed";
              const isDisabled = availability.alreadySatisfied && !isCrossbreed;
              const isQuieterMode =
                mut.id === "screenless" && isScreenlessAlready;
              const effectiveShortHint = isQuieterMode
                ? "Drop one rung to subtle haptic or chime"
                : mut.shortHint;

              return (
                <div key={mut.id} className="flex flex-col">
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onApplyMutation(mut.id)}
                    title={
                      availability.alreadySatisfied
                        ? availability.statusNote
                        : effectiveShortHint
                    }
                    className={`group flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-1.5 text-left transition ${
                      isDisabled
                        ? "border border-[#347252]/20 bg-[#347252]/[0.05] text-[#4E5A52] cursor-default"
                        : isApplied
                          ? "border border-[#FA511B]/55 bg-[#FA511B]/[0.08] text-[#232421] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] cursor-pointer"
                          : "tactile-key text-[#232421] cursor-pointer"
                    }`}
                  >
                    <span className="flex shrink-0 items-center gap-2">
                      {availability.alreadySatisfied ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#347252]" />
                      ) : (
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                            isApplied
                              ? "bg-[#FA511B]"
                              : "bg-[#232421]/25 group-hover:bg-[#FA511B]"
                          }`}
                        />
                      )}
                      <span className="whitespace-nowrap text-[12.5px] font-medium leading-tight">
                        {isQuieterMode ? "Make it quieter" : mut.label}
                      </span>
                    </span>

                    <span
                      className={`min-w-0 flex-1 truncate text-right text-[10.5px] ${
                        availability.alreadySatisfied
                          ? "text-[#347252]"
                          : isApplied
                            ? "mono-num font-medium text-[#AA3108]"
                            : isCrossbreed
                              ? "mono-num font-medium text-[#62635D]"
                              : "text-[#767770]"
                      }`}
                    >
                      {availability.alreadySatisfied
                        ? availability.statusNote
                        : isCrossbreed
                          ? `× ${suggestedPartner.name}`
                          : effectiveShortHint}
                    </span>
                  </button>

                  {/* Partner strip directly beneath Crossbreed */}
                  {isCrossbreed && (
                    <div className="mt-1 flex items-center justify-between gap-2 px-2 text-[11px] text-[#62635D]">
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <span className="text-[#767770]">Partner:</span>
                        <MaterialSwatch
                          finish={suggestedPartner.finish}
                          size="sm"
                        />
                        <span className="font-medium text-[#232421] truncate">
                          {suggestedPartner.name}
                        </span>
                        {twistDraft.features?.crossbreedPartnerName ===
                          suggestedPartner.name && (
                          <span className="mono-num rounded bg-[#FA511B]/10 px-1 py-0.2 text-[9px] font-medium text-[#AA3108]">
                            ACTIVE
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={onCyclePartner}
                        className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium text-[#62635D] transition hover:bg-[#E7E5DF] hover:text-[#232421] cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        <span>Change partner</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Generative Remix Ideas Strip */}
          <div className="mt-3 rounded-[11px] border border-[#232421]/10 bg-[#FCFBF8]/80 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Wand2 className="h-3.5 w-3.5 text-[#FA511B]" />
                <span className="text-[11.5px] font-semibold text-[#232421]">
                  Wilder remixes
                </span>
                {aiRemixModeLabel && (
                  <span className="mono-num rounded bg-[#E7E5DF] px-1.5 py-0.5 text-[9.5px] font-medium text-[#62635D]">
                    {aiRemixModeLabel}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={isGeneratingRemixes}
                onClick={onGenerateAiRemixes}
                className="tactile-key inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[11px] font-medium text-[#232421] disabled:opacity-60 cursor-pointer"
              >
                {isGeneratingRemixes ? (
                  <Loader2 className="h-3 w-3 animate-spin text-[#FA511B]" />
                ) : (
                  <Sparkles className="h-3 w-3 text-[#FA511B]" />
                )}
                <span>
                  {aiRemixIdeas.length > 0 ? "Spin 3 more" : "Generate 3 remix ideas"}
                </span>
              </button>
            </div>

            {aiRemixIdeas.length > 0 && (
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {aiRemixIdeas.map((idea) => {
                  const isActiveIdea = twistDraft.id === idea.design.id;
                  return (
                    <button
                      key={idea.id}
                      type="button"
                      onClick={() => onApplyAiRemixIdea(idea)}
                      title={idea.pitch}
                      className={`flex flex-col rounded-[9px] border p-2 text-left transition cursor-pointer ${
                        isActiveIdea
                          ? "border-[#FA511B]/70 bg-[#FFF6EF] shadow-xs"
                          : "border-[#232421]/10 bg-[#F6F5F0] hover:border-[#232421]/28 hover:bg-[#FCFBF8]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-[11.5px] font-semibold text-[#232421]">
                          {idea.title}
                        </span>
                        <span className="mono-num shrink-0 text-[10px] text-[#347252]">
                          ~${Math.round(idea.estCostUsd)}
                        </span>
                      </div>
                      <span className="mt-0.5 line-clamp-1 text-[10px] text-[#62635D]">
                        {idea.angle}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Delta & Commit CTA */}
        <div className="mt-2.5 border-t border-[#232421]/10 pt-2.5">
          <div className="mb-2.5 flex items-start justify-between gap-2.5 text-[11.5px] leading-[1.35]">
            <div className="min-w-0 line-clamp-2 text-[#62635D]">
              {lastAddedPartNote || lastTwistNote ? (
                <span
                  title={
                    [lastAddedPartNote, lastTwistNote]
                      .filter(Boolean)
                      .join(" · ")
                  }
                >
                  {lastAddedPartNote && (
                    <span className="mono-num mr-1.5 font-medium text-[#232421]">
                      {lastAddedPartNote}
                    </span>
                  )}
                  {lastTwistNote && (
                    <span className="text-[#62635D]">{lastTwistNote}</span>
                  )}
                </span>
              ) : (
                <span className="text-[#767770]">
                  Click any remix to transform live in 3D
                </span>
              )}
            </div>

            <div className="mono-num shrink-0 pt-0.5 text-[11px]">
              {isMutated ? (
                priceDelta === 0 ? (
                  <span className="inline-flex items-center whitespace-nowrap rounded bg-[#E7E5DF] px-1.5 py-0.5 text-[10px] font-medium text-[#62635D]">
                    ~${draftPriceUsd} · unchanged
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="text-[#767770]">
                      ~${sourcePriceUsd} → ~${draftPriceUsd}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        priceDelta > 0
                          ? "bg-[#FA511B]/10 text-[#AA3108]"
                          : "bg-[#347252]/10 text-[#347252]"
                      }`}
                    >
                      {priceDelta > 0
                        ? `(+$${priceDelta} est.)`
                        : `(-$${Math.abs(priceDelta)} est.)`}
                    </span>
                  </span>
                )
              ) : (
                <span className="whitespace-nowrap text-[#347252]">
                  ~${sourcePriceUsd} parts
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSaveDraftToGallery && (
              <button
                type="button"
                onClick={onSaveDraftToGallery}
                disabled={isDraftSavedToGallery || isPublishingDraft}
                className={`flex h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-3.5 text-[12px] font-medium transition cursor-pointer ${
                  isDraftSavedToGallery
                    ? "border border-[#347252]/30 bg-[#347252]/10 text-[#2A5E43] cursor-default"
                    : "tactile-key text-[#232421] disabled:opacity-60"
                }`}
              >
                {isPublishingDraft ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FA511B]" />
                    <span>Publishing…</span>
                  </>
                ) : isDraftSavedToGallery ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Published</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3.5 w-3.5 text-[#FA511B]" />
                    <span>Publish to Gallery</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onCommitToStudio}
              className="tactile-key-signal flex h-[40px] flex-1 items-center justify-center gap-2 rounded-[10px] px-4 text-[13px] font-medium cursor-pointer"
            >
              <span>Open in 3D Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExploreGallery({
  presets,
  customIds,
  communityMetaById,
  activeDesignId,
  onOpenInStudio,
  onOpenDiscover,
  onSwitchToStudio,
  onQuickPrompt,
  savedIds,
  onToggleSaved,
  onAddToGallery,
  onRemoveCustomObject,
  byok,
  serverStatus,
  onOpenAiKeyModal,
  onQuotaUpdate,
  scrollContainerRef,
}: ExploreGalleryProps) {
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const expandedPanelRef = useRef<HTMLDivElement | null>(null);

  const setContainerRef = useCallback(
    (node: HTMLDivElement | null) => {
      internalScrollRef.current = node;
      if (scrollContainerRef) {
        (
          scrollContainerRef as React.MutableRefObject<HTMLDivElement | null>
        ).current = node;
      }
    },
    [scrollContainerRef],
  );

  // Filter & prompt state
  const [activeWorld, setActiveWorld] = useState<"all" | "community" | ObjectWorld>("all");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isPublishingDraft, setIsPublishingDraft] = useState(false);

  // Responsive grid column count & mobile drawer detection
  const [gridCols, setGridCols] = useState<number>(4);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(false);

  useEffect(() => {
    const mq1280 = window.matchMedia("(min-width: 1280px)");
    const mq1024 = window.matchMedia("(min-width: 1024px)");
    const mq768 = window.matchMedia("(min-width: 768px)");
    const mq360 = window.matchMedia("(min-width: 360px)");

    const syncLayout = () => {
      if (mq1280.matches) setGridCols(4);
      else if (mq1024.matches) setGridCols(3);
      else if (mq360.matches) setGridCols(2);
      else setGridCols(1);
      setIsMobileViewport(!mq768.matches);
    };

    syncLayout();
    mq1280.addEventListener("change", syncLayout);
    mq1024.addEventListener("change", syncLayout);
    mq768.addEventListener("change", syncLayout);
    mq360.addEventListener("change", syncLayout);
    return () => {
      mq1280.removeEventListener("change", syncLayout);
      mq1024.removeEventListener("change", syncLayout);
      mq768.removeEventListener("change", syncLayout);
      mq360.removeEventListener("change", syncLayout);
    };
  }, []);

  // Progressive WebGL offscreen portrait queue (prioritizing the 4 non-box forms)
  const [portraitUrls, setPortraitUrls] = useState<Record<string, string>>({});
  const portraitUrlsRef = useRef<Record<string, string>>({});
  portraitUrlsRef.current = portraitUrls;

  useEffect(() => {
    let cancelled = false;
    const nonBoxForms = new Set(["lantern", "gauge", "wand", "tray"]);
    const ordered = [...presets].sort((a, b) => {
      const aNonBox = nonBoxForms.has(a.form) ? 0 : 1;
      const bNonBox = nonBoxForms.has(b.form) ? 0 : 1;
      return aNonBox - bNonBox;
    });

    async function runQueue() {
      for (const preset of ordered) {
        if (cancelled) return;
        const key = getPortraitCacheKey(preset, PORTRAIT_OPTS);
        if (portraitUrlsRef.current[key]) continue;

        const dataUrl = await renderObjectPortrait(preset, PORTRAIT_OPTS);
        if (cancelled) return;
        if (dataUrl) {
          setPortraitUrls((prev) => {
            if (prev[key]) return prev;
            return { ...prev, [key]: dataUrl };
          });
        }
      }
    }

    void runQueue();
    return () => {
      cancelled = true;
    };
  }, [presets]);

  // Memoize honest BOM analysis & Stage 1 desk-proof plan per preset
  const bomById = useMemo(() => {
    const map = new Map<
      string,
      {
        roundedUsd: number;
        totalPartsUsd: number;
        stage1Usd: number;
        stage1PartsCount: number;
        partsCount: number;
        readinessLabel: string;
        hasEstimated: boolean;
      }
    >();
    for (const preset of presets) {
      const analysis = analyzeBom(preset);
      const plan = buildPrototypePlan(preset, analysis);
      map.set(preset.id, {
        roundedUsd: Math.round(analysis.totalPartsUsd),
        totalPartsUsd: analysis.totalPartsUsd,
        stage1Usd: Math.round(plan.stages["desk-proof"].partsUsd),
        stage1PartsCount: plan.stages["desk-proof"].partCount,
        partsCount: analysis.lines.length,
        readinessLabel: analysis.readinessLabel,
        hasEstimated: analysis.lines.some(
          (line) => line.component.priceNote === "estimated",
        ),
      });
    }
    return map;
  }, [presets]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  // Count per world across full preset collection
  const worldCounts = useMemo(() => {
    const counts: Record<"all" | ObjectWorld, number> = {
      all: presets.length,
      light: 0,
      kinetic: 0,
      surface: 0,
      paper: 0,
      field: 0,
      sound: 0,
    };
    for (const p of presets) {
      const w = resolveObjectWorld(p);
      counts[w] += 1;
    }
    return counts;
  }, [presets]);

  const communityCount = useMemo(
    () => (communityMetaById ? communityMetaById.size : 0),
    [communityMetaById],
  );

  const visiblePresets = useMemo(() => {
    return presets.filter((p) => {
      if (showSavedOnly && !savedSet.has(p.id)) return false;
      if (activeWorld === "community") {
        return Boolean(communityMetaById?.has(p.id));
      }
      if (activeWorld !== "all" && resolveObjectWorld(p) !== activeWorld) {
        return false;
      }
      return true;
    });
  }, [presets, activeWorld, showSavedOnly, savedSet, communityMetaById]);

  // Subtle gallery entrance choreo (320ms fade + 8px rise, 25ms stagger across first 4 cards)
  // Clears transitionDelay right after entrance so card hover lift stays instantaneous (0ms delay).
  const [entered, setEntered] = useState(false);
  const [entranceDone, setEntranceDone] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    const timer = window.setTimeout(() => setEntranceDone(true), 460);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, []);

  // Inline Twist This gallery-local draft state (never mutates Studio until committed)
  const [expandedPresetId, setExpandedPresetId] = useState<string | null>(null);
  const [twistDraft, setTwistDraft] = useState<DeviceDesign | null>(null);
  const [twistHistory, setTwistHistory] = useState<DeviceDesign[]>([]);
  const [twistExplode, setTwistExplode] = useState<number>(0);
  const [twistSim, setTwistSim] = useState<DeviceSimulationState>(() =>
    createInitialTwistSim(presets[0]),
  );
  const [hintDismissed, setHintDismissed] = useState(false);
  const [lastTwistNote, setLastTwistNote] = useState<string | null>(null);
  const [lastAddedPartNote, setLastAddedPartNote] = useState<string | null>(
    null,
  );
  const [crossbreedPartnerOffset, setCrossbreedPartnerOffset] = useState(0);
  const [aiRemixIdeas, setAiRemixIdeas] = useState<IdeationProposal[]>([]);
  const [isGeneratingRemixes, setIsGeneratingRemixes] = useState(false);
  const [aiRemixModeLabel, setAiRemixModeLabel] = useState<string | null>(null);
  const [savedRemixStatus, setSavedRemixStatus] = useState<"published" | "local" | null>(null);

  const expandedSourcePreset = useMemo(
    () => presets.find((p) => p.id === expandedPresetId) ?? null,
    [presets, expandedPresetId],
  );

  const expandedVisibleIndex = useMemo(
    () =>
      expandedPresetId
        ? visiblePresets.findIndex((p) => p.id === expandedPresetId)
        : -1,
    [visiblePresets, expandedPresetId],
  );

  // Exact row-end index for inline col-span-full panel insertion
  const expandedRowEndIndex = useMemo(() => {
    if (expandedVisibleIndex < 0) return -1;
    const cols = Math.max(1, gridCols);
    return Math.min(
      visiblePresets.length - 1,
      Math.floor(expandedVisibleIndex / cols) * cols + cols - 1,
    );
  }, [expandedVisibleIndex, gridCols, visiblePresets.length]);

  const handleCloseTwist = useCallback(() => {
    setExpandedPresetId(null);
    setTwistDraft(null);
    setTwistHistory([]);
    setTwistExplode(0);
    setLastTwistNote(null);
    setLastAddedPartNote(null);
    setCrossbreedPartnerOffset(0);
    setHintDismissed(false);
    setAiRemixIdeas([]);
    setAiRemixModeLabel(null);
    setSavedRemixStatus(null);
  }, []);

  const handleToggleTwistCard = useCallback(
    (preset: DeviceDesign) => {
      if (expandedPresetId === preset.id) {
        handleCloseTwist();
        return;
      }
      setExpandedPresetId(preset.id);
      setTwistDraft(preset);
      setTwistHistory([]);
      setTwistExplode(0);
      setTwistSim(createInitialTwistSim(preset));
      setLastTwistNote(null);
      setLastAddedPartNote(null);
      setCrossbreedPartnerOffset(0);
      setHintDismissed(false);
      setAiRemixIdeas([]);
      setAiRemixModeLabel(null);
      setSavedRemixStatus(null);

      // Gently bring the expanded inline panel into view on desktop/tablet
      requestAnimationFrame(() => {
        expandedPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      });
    },
    [expandedPresetId, handleCloseTwist],
  );

  // Close on Escape key
  useEffect(() => {
    if (!expandedPresetId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCloseTwist();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expandedPresetId, handleCloseTwist]);

  const suggestedPartner = useMemo(() => {
    const base = twistDraft ?? expandedSourcePreset ?? presets[0];
    if (!base) return presets[0];
    return getSuggestedCrossbreedPartner(
      base,
      presets,
      crossbreedPartnerOffset,
    );
  }, [twistDraft, expandedSourcePreset, presets, crossbreedPartnerOffset]);

  const handleApplyTwistMutation = useCallback(
    (mutation: TwistMutationId) => {
      if (!twistDraft) return;
      const partner =
        mutation === "crossbreed"
          ? getSuggestedCrossbreedPartner(
              twistDraft,
              presets,
              crossbreedPartnerOffset,
            )
          : undefined;
      const result = applyTwistMutation(twistDraft, mutation, partner);
      setTwistHistory((prev) => [...prev.slice(-16), twistDraft]);
      setTwistDraft(result.design);
      setLastTwistNote(result.summary);
      setLastAddedPartNote(result.addedPartNote || null);
      if (result.design.form !== twistDraft.form) {
        setTwistSim(createInitialTwistSim(result.design));
      } else {
        setTwistSim((prev) => ({
          ...prev,
          lastInteractionLabel: null,
        }));
      }
      setHintDismissed(false);
    },
    [twistDraft, presets, crossbreedPartnerOffset],
  );

  const handleCyclePartner = useCallback(() => {
    setCrossbreedPartnerOffset((n) => n + 1);
  }, []);

  const handleUndoTwist = useCallback(() => {
    setTwistHistory((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setTwistDraft(restored);
      setTwistSim((current) =>
        twistDraft && restored.form !== twistDraft.form
          ? createInitialTwistSim(restored)
          : { ...current, lastInteractionLabel: null },
      );
      setHintDismissed(false);
      setLastTwistNote("Undid last remix");
      setLastAddedPartNote(null);
      return prev.slice(0, -1);
    });
  }, [twistDraft]);

  const handleGenerateAiRemixes = useCallback(async () => {
    if (!twistDraft || !expandedSourcePreset) return;
    setIsGeneratingRemixes(true);
    try {
      const capIds =
        twistDraft.productBrief?.capabilityIds?.slice(0, 3) ?? [];
      const res = await fetch("/api/ideate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: {
            capabilityIds: capIds,
            freeformIdea: `${expandedSourcePreset.name} remix (${resolveLiteralTitle(expandedSourcePreset)}): ${resolveGalleryHook(expandedSourcePreset)}`,
            antiFeatures: twistDraft.productBrief?.antiFeatures ?? [
              "Zero phone app",
            ],
          },
          provider: byok.provider,
          apiKey: byok.apiKey || undefined,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        proposals?: IdeationProposal[];
        mode?: string;
        remaining?: number;
        limit?: number;
        note?: string;
      };
      if (data.proposals?.length) {
        setAiRemixIdeas(data.proposals.slice(0, 3));
        setAiRemixModeLabel(
          data.mode && data.mode !== "local"
            ? data.mode.toUpperCase()
            : "INSTANT",
        );
      }
      if (typeof data.remaining === "number" && typeof data.limit === "number") {
        onQuotaUpdate?.(data.remaining, data.limit);
      }
      if (data.note) {
        setLastTwistNote(data.note);
      }
    } catch {
      setLastTwistNote("Could not generate remixes right now — try an instant remix above.");
    } finally {
      setIsGeneratingRemixes(false);
    }
  }, [byok.apiKey, byok.provider, expandedSourcePreset, onQuotaUpdate, twistDraft]);

  const handleApplyAiRemixIdea = useCallback(
    (proposal: IdeationProposal) => {
      if (!twistDraft) return;
      setTwistHistory((prev) => [...prev.slice(-16), twistDraft]);
      setTwistDraft(proposal.design);
      setLastTwistNote(proposal.pitch);
      setLastAddedPartNote(proposal.standoutCapability || null);
      if (proposal.design.form !== twistDraft.form) {
        setTwistSim(createInitialTwistSim(proposal.design));
      } else {
        setTwistSim((prev) => ({ ...prev, lastInteractionLabel: null }));
      }
      setHintDismissed(false);
    },
    [twistDraft],
  );

  const currentDraftFingerprint = twistDraft
    ? `${twistDraft.id}:${twistDraft.name}:${twistDraft.form}:${twistDraft.finish}:${(twistDraft.appliedTwists ?? []).join(",")}`
    : null;

  const isDraftSavedToGallery = Boolean(savedRemixStatus);

  const handleSaveDraftToGallery = useCallback(async () => {
    if (!twistDraft || !onAddToGallery || !currentDraftFingerprint || isPublishingDraft) return;
    setIsPublishingDraft(true);
    try {
      const res = await onAddToGallery(twistDraft);
      const status = res?.status === "published" ? "published" : "local";
      setSavedRemixStatus(status);
      setLastTwistNote(
        status === "published" && res?.sharePath
          ? `Published "${twistDraft.name}" live — share link copied (${res.sharePath})`
          : `Saved "${twistDraft.name}" locally in this browser (cloud publish unavailable)`,
      );
    } finally {
      setIsPublishingDraft(false);
    }
  }, [currentDraftFingerprint, isPublishingDraft, onAddToGallery, twistDraft]);

  const handleCopyShareLink = useCallback((id: string) => {
    const url = `${window.location.origin}/o/${id}`;
    void navigator.clipboard?.writeText(url);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1800);
  }, []);

  const handleResetOriginal = useCallback(() => {
    if (!expandedSourcePreset) return;
    setTwistDraft(expandedSourcePreset);
    setTwistHistory([]);
    setTwistExplode(0);
    setTwistSim(createInitialTwistSim(expandedSourcePreset));
    setLastTwistNote(null);
    setLastAddedPartNote(null);
  }, [expandedSourcePreset]);

  const handleTwistSimPatch = useCallback(
    (patch: Partial<DeviceSimulationState>) => {
      setHintDismissed(true);
      setTwistSim((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const handleTwistTurnEncoder = useCallback((deltaSteps: number) => {
    setHintDismissed(true);
    setTwistSim((prev) => ({
      ...prev,
      encoderSteps: prev.encoderSteps + deltaSteps,
      timerMinutes: Math.max(5, Math.min(90, prev.timerMinutes + deltaSteps * 5)),
      lastInteractionLabel: `Dial ${deltaSteps > 0 ? "+" : ""}${deltaSteps} detent`,
    }));
  }, []);

  const handleTwistPressKey = useCallback(
    (keyIndex: number) => {
      setHintDismissed(true);
      const label =
        twistDraft?.controls.keyLabels[keyIndex] ?? `KEY ${keyIndex + 1}`;
      setTwistSim((prev) => ({
        ...prev,
        activeKeyIndex: keyIndex,
        lastInteractionLabel: `Pressed ${label}`,
      }));
      window.setTimeout(() => {
        setTwistSim((prev) =>
          prev.activeKeyIndex === keyIndex
            ? { ...prev, activeKeyIndex: null }
            : prev,
        );
      }, 240);
    },
    [twistDraft],
  );

  const sourcePriceUsd = useMemo(() => {
    if (!expandedSourcePreset) return 0;
    return (
      bomById.get(expandedSourcePreset.id)?.roundedUsd ??
      Math.round(analyzeBom(expandedSourcePreset).totalPartsUsd)
    );
  }, [expandedSourcePreset, bomById]);

  const draftPriceUsd = useMemo(() => {
    if (!twistDraft) return sourcePriceUsd;
    if (expandedSourcePreset && twistDraft === expandedSourcePreset) {
      return sourcePriceUsd;
    }
    return Math.round(analyzeBom(twistDraft).totalPartsUsd);
  }, [twistDraft, expandedSourcePreset, sourcePriceUsd]);

  const isMutated = Boolean(
    expandedSourcePreset &&
      twistDraft &&
      (twistHistory.length > 0 ||
        (twistDraft.appliedTwists && twistDraft.appliedTwists.length > 0)),
  );

  const handleQuickPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed || !onQuickPrompt) return;
    onQuickPrompt(trimmed);
    setQuickPrompt("");
  };

  const handleBrandClick = () => {
    setActiveWorld("all");
    setShowSavedOnly(false);
    internalScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const showInlinePanel =
    !isMobileViewport &&
    expandedSourcePreset !== null &&
    twistDraft !== null &&
    expandedVisibleIndex >= 0;

  const showMobileDrawer =
    isMobileViewport &&
    expandedSourcePreset !== null &&
    twistDraft !== null &&
    expandedVisibleIndex >= 0;

  return (
    <div
      ref={setContainerRef}
      className="studio-scroll relative h-dvh w-full max-w-full overflow-y-auto overflow-x-hidden select-none"
      style={{
        background:
          "radial-gradient(ellipse 115% 95% at 32% 18%, #F3F1EC 0%, #E8E6E0 56%, #DCD9D1 100%)",
      }}
    >
      {/* Top Sticky Exhibition Navigation Bar (56px phone / 64px tablet / 72px desktop) */}
      <header className="sticky top-0 z-30 w-full max-w-full overflow-x-hidden border-b border-[#232421]/[0.08] bg-[#E8E6E0]/88 backdrop-blur-md">
        <div className="mx-auto flex h-[56px] w-full max-w-[1560px] items-center justify-between gap-1.5 px-3 sm:gap-3 sm:px-4 md:h-[64px] md:px-7 lg:h-[72px] lg:px-[clamp(28px,5vw,88px)]">
          {/* Left: Makeable Brand Mark */}
          <button
            type="button"
            onClick={handleBrandClick}
            aria-label="Makeable — Explore Objects"
            className="group flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full py-1 pl-1 pr-1 transition hover:bg-[#F6F5F0]/75 min-[410px]:pr-2 sm:gap-2.5 cursor-pointer"
            title="Makeable — Explore Objects"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#232421]/15 bg-[#F6F5F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_6px_rgba(35,36,33,0.08)]">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <circle
                  cx="8"
                  cy="8"
                  r="6"
                  stroke="#232421"
                  strokeWidth="1.4"
                />
                <line
                  x1="8"
                  y1="2.2"
                  x2="8"
                  y2="6"
                  stroke="#FA511B"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx="8" cy="8" r="1.4" fill="#232421" />
              </svg>
            </span>
            <span className="font-display text-[15px] font-semibold tracking-[-0.04em] text-[#232421] leading-none max-[410px]:hidden">
              MAKEABLE
            </span>
          </button>

          {/* Center: Tactile Ceramic Segmented Mode Switch [ Gallery | 3D Studio ] */}
          <nav
            aria-label="Workspace mode"
            className="instrument-well flex shrink-0 items-center rounded-full border border-[#232421]/10 p-[3px]"
          >
            <button
              type="button"
              aria-current="page"
              className="whitespace-nowrap rounded-full bg-[#232421] px-2.5 py-1.5 text-[12px] font-medium text-[#FCFBF8] shadow-[0_1px_3px_rgba(35,36,33,0.2)] transition sm:px-3.5 md:px-4 md:text-[12.5px] cursor-default"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={onSwitchToStudio}
              aria-label="3D Studio"
              className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-medium text-[#62635D] transition hover:text-[#232421] sm:px-3.5 md:px-4 md:text-[12.5px] cursor-pointer"
            >
              <span className="sm:hidden">Studio</span>
              <span className="hidden sm:inline">3D Studio</span>
            </button>
          </nav>

          {/* Right: AI Quota/Key pill + Saved filter + Imagine & Invent button */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <AiQuotaPill
              byok={byok}
              serverStatus={serverStatus}
              onClick={onOpenAiKeyModal}
              variant="gallery"
            />

            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              aria-pressed={showSavedOnly}
              aria-label={
                savedIds.length > 0
                  ? `Filter to saved objects (${savedIds.length})`
                  : "Filter to saved objects"
              }
              title="Filter to saved objects"
              className={`flex h-[34px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[12px] font-medium transition cursor-pointer sm:px-3 md:h-[36px] ${
                showSavedOnly
                  ? "border-[#232421] bg-[#232421] text-[#FCFBF8]"
                  : "border-[#232421]/12 bg-[#F3F1EC] text-[#232421] hover:border-[#232421]/25 hover:bg-[#F8F6F1]"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 shrink-0 ${
                  showSavedOnly
                    ? "fill-[#FA511B] text-[#FA511B]"
                    : savedIds.length > 0
                      ? "fill-[#FA511B]/80 text-[#FA511B]"
                      : "text-[#62635D]"
                }`}
              />
              <span className="hidden sm:inline">Saved</span>
              {savedIds.length > 0 && (
                <span
                  className={`mono-num text-[10.5px] ${
                    showSavedOnly ? "text-[#FCFBF8]/85" : "text-[#62635D]"
                  }`}
                >
                  ({savedIds.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenDiscover}
              aria-label="Imagine & Invent"
              title="Imagine & Invent new hardware concepts"
              className="tactile-key flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-medium text-[#232421] cursor-pointer max-[480px]:w-[34px] max-[480px]:px-0 max-[480px]:justify-center md:h-[36px] md:px-3.5"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FA511B]" />
              <span className="hidden md:inline">Imagine &amp; Invent</span>
              <span className="hidden min-[480px]:inline md:hidden">Imagine</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Gallery Exhibition Content */}
      <main className="mx-auto w-full max-w-[1560px] overflow-x-hidden px-4 pb-20 md:px-7 lg:px-[clamp(28px,5vw,88px)]">
        {/* Compact Airy Hero Header Strip */}
        <section className="flex flex-col justify-between gap-4 pt-6 pb-4 md:flex-row md:items-end md:pt-8 md:pb-5 lg:pt-9 lg:pb-6">
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold tracking-[-0.04em] text-[#232421] leading-[1.06] lg:text-[34px]">
              Explore Objects
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[#62635D] lg:text-[14.5px]">
              Real physical builds you can make this weekend. Try one bare on your desk for ~$20–$40,
              or remix it into something new.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 md:justify-end">
            {onQuickPrompt && (
              <form
                onSubmit={handleQuickPromptSubmit}
                className="flex h-[38px] w-full items-center gap-1.5 rounded-full border border-[#232421]/12 bg-[#FCFBF8] p-1 pl-3.5 shadow-[inset_0_1px_2px_rgba(35,36,33,0.06),0_1px_0_rgba(255,255,255,0.85)] focus-within:border-[#FA511B]/55 focus-within:ring-2 focus-within:ring-[#FA511B]/15 sm:w-[270px] lg:w-[300px]"
              >
                <input
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="Describe an object…"
                  aria-label="Describe a physical object to invent"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[#232421] placeholder:text-[#767770] outline-none"
                />
                <button
                  type="submit"
                  disabled={!quickPrompt.trim()}
                  aria-label="Invent object from prompt"
                  className="tactile-key-signal flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full disabled:opacity-45 cursor-pointer disabled:cursor-default"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </form>
            )}

            <span className="mono-num shrink-0 text-[11.5px] text-[#767770]">
              {visiblePresets.length}{" "}
              {visiblePresets.length === 1 ? "object" : "objects"}
            </span>
          </div>
        </section>

        {/* 6-World Filter Row + All */}
        <section
          aria-label="Filter objects by world"
          className="mb-5 flex max-w-full items-center gap-2 overflow-x-auto pb-1.5 studio-scroll md:mb-6 md:flex-wrap md:overflow-visible md:pb-0"
        >
          {WORLD_FILTERS.map((world) => {
            const isActive = activeWorld === world.id;
            const count = worldCounts[world.id];
            return (
              <React.Fragment key={world.id}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setActiveWorld(world.id);
                    if (world.id === "all" && showSavedOnly) {
                      setShowSavedOnly(false);
                    }
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition duration-150 cursor-pointer ${
                    isActive
                      ? "border-[#232421] bg-[#232421] text-[#FCFBF8] shadow-[0_2px_6px_rgba(35,36,33,0.14)]"
                      : "border-[#232421]/10 bg-[#F3F1EC] text-[#62635D] hover:border-[#232421]/22 hover:bg-[#F7F6F1] hover:text-[#232421]"
                  }`}
                >
                  <span>{world.label}</span>
                  <span
                    className={`mono-num text-[10.5px] ${
                      isActive ? "text-[#FCFBF8]/65" : "text-[#767770]/85"
                    }`}
                  >
                    {count}
                  </span>
                </button>
                {world.id === "all" && communityCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={activeWorld === "community"}
                    onClick={() => setActiveWorld("community")}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition duration-150 cursor-pointer ${
                      activeWorld === "community"
                        ? "border-[#232421] bg-[#232421] text-[#FCFBF8] shadow-[0_2px_6px_rgba(35,36,33,0.14)]"
                        : "border-[#347252]/25 bg-[#347252]/[0.07] text-[#23543A] hover:border-[#347252]/45 hover:bg-[#347252]/[0.12]"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Community</span>
                    <span
                      className={`mono-num text-[10.5px] ${
                        activeWorld === "community" ? "text-[#FCFBF8]/75" : "text-[#347252]"
                      }`}
                    >
                      {communityCount}
                    </span>
                  </button>
                )}
              </React.Fragment>
            );
          })}

          {showSavedOnly && (
            <button
              type="button"
              onClick={() => setShowSavedOnly(false)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FA511B]/35 bg-[#FA511B]/[0.08] px-3 py-1.5 text-[12px] font-medium text-[#AA3108] transition hover:bg-[#FA511B]/14 cursor-pointer"
            >
              <span>Saved only</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </section>

        {/* Empty State (e.g. Saved filter active with 0 hearts) */}
        {visiblePresets.length === 0 ? (
          <div className="instrument flex flex-col items-center justify-center rounded-[18px] px-6 py-16 text-center">
            <Heart className="h-7 w-7 text-[#767770]/60" />
            <h2 className="font-display mt-3 text-[19px] font-semibold tracking-[-0.03em] text-[#232421]">
              {showSavedOnly
                ? "No saved objects yet"
                : "No objects in this world"}
            </h2>
            <p className="mt-1 max-w-sm text-[13.5px] text-[#62635D]">
              {showSavedOnly
                ? "Tap the heart on any object card to keep it in your exhibition shortlist."
                : "Clear your active filter to browse all ten physical archetypes."}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveWorld("all");
                setShowSavedOnly(false);
              }}
              className="tactile-key mt-5 rounded-full px-4 py-2 text-[12.5px] font-medium text-[#232421] cursor-pointer"
            >
              Show all objects
            </button>
          </div>
        ) : (
          /* Responsive Exhibition Card Grid */
          <section
            aria-label="Physical object collection"
            className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-[20px] xl:grid-cols-4"
          >
            {visiblePresets.map((preset, idx) => {
              const globalIndex = presets.findIndex((p) => p.id === preset.id);
              const displayIndex = String(
                (globalIndex >= 0 ? globalIndex : idx) + 1,
              ).padStart(2, "0");
              const cacheKey = getPortraitCacheKey(preset, PORTRAIT_OPTS);
              const portraitUrl = portraitUrls[cacheKey];
              const isSaved = savedSet.has(preset.id);
              const isTwisting = expandedPresetId === preset.id;
              const isActiveInStudio = preset.id === activeDesignId;
              const backdropHex = resolveBackdropHex(preset);
              const literalTitle = resolveLiteralTitle(preset);
              const hook = resolveGalleryHook(preset);
              const physicalTag = resolvePhysicalTag(preset);
              const bom = bomById.get(preset.id);
              const priceText = bom ? `~$${bom.roundedUsd}` : "";
              const priceTooltip = bom
                ? `Stage 1 Desk Proof: ~$${bom.stage1Usd} (${bom.stage1PartsCount} bare parts, no printer) · Stage 2 Full: ~$${bom.roundedUsd} (${bom.partsCount} parts · ${bom.readinessLabel})`
                : undefined;

              return (
                <React.Fragment key={preset.id}>
                  <article
                    style={{
                      transitionDelay:
                        entranceDone || !entered
                          ? "0ms"
                          : idx < 4
                            ? `${idx * 25}ms`
                            : "100ms",
                    }}
                    className={`group relative flex min-w-0 flex-col overflow-hidden rounded-[14px] bg-[#F3F1EC] border transition-all ease-[cubic-bezier(0.22,1,0.36,1)] md:rounded-[16px] lg:rounded-[18px] ${
                      entranceDone ? "duration-[180ms]" : "duration-[320ms]"
                    } ${
                      entered
                        ? "opacity-100 translate-y-0"
                        : "opacity-0 translate-y-2"
                    } ${
                      isTwisting
                        ? "border-[#FA511B]/70 shadow-[0_0_0_2px_rgba(250,81,27,0.12),0_12px_28px_rgba(35,36,33,0.08)]"
                        : "border-[#232421]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_8px_rgba(35,36,33,0.035)] hover:-translate-y-0.5 hover:border-[#232421]/20 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_12px_28px_rgba(35,36,33,0.08)]"
                    }`}
                  >
                    {/* Top Portrait Frame (4:3 desktop/tablet, 1:1 mobile) */}
                    <div
                      className="relative aspect-square w-full overflow-hidden md:aspect-[4/3]"
                      style={{ backgroundColor: backdropHex }}
                    >
                      {/* Clickable Portrait Button -> Opens directly in 3D Studio */}
                      <button
                        type="button"
                        onClick={() => onOpenInStudio(preset)}
                        aria-label={`Open ${preset.name} in 3D Studio`}
                        className="relative block h-full w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FA511B] cursor-pointer"
                      >
                        {/* Soft overhead studio vignette */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              "radial-gradient(circle at 38% 24%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 68%)",
                          }}
                        />

                        <CardPortraitMedia
                          design={preset}
                          hook={hook}
                          portraitUrl={portraitUrl}
                        />
                      </button>

                      {/* Top-left monospaced index & subtle active/community/custom badges */}
                      <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5">
                        <span className="mono-num text-[10px] font-medium tracking-[0.06em] text-[#62635D]/90">
                          {displayIndex}
                        </span>
                        {communityMetaById?.has(preset.id) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2A5E43] px-1.5 py-0.5 text-[8.5px] font-mono font-semibold uppercase tracking-[0.07em] text-[#FCFBF8]">
                            Community
                          </span>
                        ) : customIds?.has(preset.id) ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FA511B] px-1.5 py-0.5 text-[8.5px] font-mono font-semibold uppercase tracking-[0.07em] text-[#FCFBF8]">
                            Yours
                          </span>
                        ) : null}
                        {isActiveInStudio && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FCFBF8]/75 px-1.5 py-0.5 text-[8.5px] font-mono uppercase tracking-[0.07em] text-[#232421] backdrop-blur-[2px]">
                            <span className="h-1 w-1 rounded-full bg-[#347252]" />
                            Studio
                          </span>
                        )}
                      </div>

                      {/* Top-right favorite heart (+ live community count or remove for local-only objects) */}
                      <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
                        {customIds?.has(preset.id) &&
                          !communityMetaById?.has(preset.id) &&
                          onRemoveCustomObject && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveCustomObject(preset.id);
                              }}
                              aria-label={`Remove ${preset.name} from gallery`}
                              title="Remove from your Gallery"
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#232421]/10 bg-[#FCFBF8]/78 text-[#62635D] backdrop-blur-sm transition hover:border-[#FA511B]/40 hover:bg-[#FCFBF8] hover:text-[#AA3108] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSaved(preset.id);
                          }}
                          aria-label={
                            isSaved
                              ? `Remove ${preset.name} from saved`
                              : `Save ${preset.name}`
                          }
                          aria-pressed={isSaved}
                          className={`flex h-8 items-center justify-center gap-1 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/78 text-[#62635D] backdrop-blur-sm transition hover:border-[#232421]/20 hover:bg-[#FCFBF8] hover:text-[#232421] cursor-pointer ${
                            communityMetaById?.has(preset.id) ? "px-2.5" : "w-8"
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 transition-transform duration-150 ${
                              isSaved
                                ? "scale-105 fill-[#FA511B] text-[#FA511B]"
                                : ""
                            }`}
                          />
                          {communityMetaById?.has(preset.id) && (
                            <span className="mono-num text-[10.5px] font-medium text-[#232421]">
                              {communityMetaById.get(preset.id)?.hearts ?? 1}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Bottom Info Area */}
                    <div className="flex flex-1 flex-col justify-between p-2.5 md:p-3.5 lg:p-4">
                      <div>
                        {/* Row 1: Material Swatch + Title + Honest BOM Price */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <MaterialSwatch finish={preset.finish} />
                            <h2 className="font-display truncate text-[16px] font-semibold tracking-[-0.03em] text-[#232421] leading-tight md:text-[19px] lg:text-[21px]">
                              {preset.name}
                            </h2>
                          </div>

                          {priceText && (
                            <span
                              title={priceTooltip}
                              className="mono-num shrink-0 text-[11.5px] font-medium text-[#347252] md:text-[12px]"
                            >
                              {priceText}
                            </span>
                          )}
                        </div>

                        {/* Row 2: Literal plain-English description */}
                        <div className="mt-1 line-clamp-2 text-[12px] font-medium leading-tight text-[#232421]/85 md:text-[13px]">
                          {literalTitle}
                        </div>

                        {/* Row 3: Plain-English hook */}
                        <p className="mt-1 line-clamp-2 min-h-[2.6em] text-[11.5px] leading-[1.35] text-[#62635D] md:min-h-0 md:text-[12.5px]">
                          {hook}
                        </p>

                        {/* Row 4: Monospaced hardware metadata + clickable Stage 1 Desk Proof badge */}
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="mono-num hidden min-w-0 truncate text-[9px] font-medium uppercase tracking-[0.08em] text-[#767770] sm:block md:text-[10px]">
                            {physicalTag}
                          </div>
                          {bom && (
                            <button
                              type="button"
                              onClick={() => onOpenInStudio(preset, { openShop: true })}
                              title={`Open Stage 1 Desk Proof parts (~$${bom.stage1Usd} est., bare on your desk over USB-C, zero 3D printing)`}
                              className="mono-num shrink-0 whitespace-nowrap rounded-full bg-[#347252]/10 px-2 py-0.5 text-[9.5px] font-medium text-[#2A5E43] transition hover:bg-[#347252]/20 cursor-pointer"
                            >
                              Desk proof ~${bom.stage1Usd} →
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Row 5: Persistent Remix + Contribute (for custom) + Open Action Footer */}
                      <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-[#232421]/[0.07] pt-2.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleTwistCard(preset)}
                          data-twist-button="true"
                          aria-label={`Remix ${preset.name}`}
                          aria-expanded={isTwisting}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[9px] px-2.5 text-[11.5px] font-medium transition md:text-[12px] cursor-pointer ${
                            isTwisting
                              ? "border border-[#FA511B]/70 bg-[#FA511B]/[0.1] text-[#AA3108] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
                              : "tactile-key text-[#232421]"
                          }`}
                        >
                          <span>Remix</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#FA511B]" />
                        </button>

                        <div className="flex items-center gap-1">
                          {communityMetaById?.has(preset.id) ? (
                            <button
                              type="button"
                              onClick={() => handleCopyShareLink(preset.id)}
                              title={`Copy shareable link (/o/${preset.id})`}
                              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-1.5 text-[11px] font-medium text-[#347252] transition hover:bg-[#347252]/10 cursor-pointer"
                            >
                              {copiedId === preset.id ? (
                                <>
                                  <Check className="h-3 w-3 shrink-0" />
                                  <span className="hidden sm:inline">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Link2 className="h-3 w-3 shrink-0" />
                                  <span className="hidden sm:inline">Share</span>
                                </>
                              )}
                            </button>
                          ) : customIds?.has(preset.id) ? (
                            <a
                              href={buildContributeIssueUrl(preset)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Submit this object to the public Makeable catalog via GitHub"
                              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-1.5 text-[11px] font-medium text-[#347252] transition hover:bg-[#347252]/10 cursor-pointer"
                            >
                              <Share2 className="h-3 w-3 shrink-0" />
                              <span className="hidden sm:inline">Contribute</span>
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onOpenInStudio(preset)}
                            title={`Open ${preset.name} in 3D Studio`}
                            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[8px] px-1.5 text-[11.5px] font-medium text-[#62635D] transition hover:bg-[#E7E5DF]/70 hover:text-[#232421] sm:px-2 md:text-[12px] cursor-pointer"
                          >
                            <span>Open</span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>

                  {/* Full-Row Inline Live-3D Remix Panel (Desktop & Tablet) */}
                  {showInlinePanel &&
                    idx === expandedRowEndIndex &&
                    expandedSourcePreset &&
                    twistDraft && (
                      <div
                        ref={expandedPanelRef}
                        className="col-span-full overflow-hidden rounded-[18px] border border-[#232421]/14 bg-[#F6F5F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_16px_42px_rgba(35,36,33,0.1)]"
                      >
                        <TwistRemixContent
                          sourcePreset={expandedSourcePreset}
                          twistDraft={twistDraft}
                          twistHistory={twistHistory}
                          twistSim={twistSim}
                          twistExplode={twistExplode}
                          isMutated={isMutated}
                          hintDismissed={hintDismissed}
                          lastTwistNote={lastTwistNote}
                          lastAddedPartNote={lastAddedPartNote}
                          sourcePriceUsd={sourcePriceUsd}
                          draftPriceUsd={draftPriceUsd}
                          suggestedPartner={suggestedPartner}
                          isMobile={false}
                          aiRemixIdeas={aiRemixIdeas}
                          isGeneratingRemixes={isGeneratingRemixes}
                          aiRemixModeLabel={aiRemixModeLabel}
                          isDraftSavedToGallery={isDraftSavedToGallery}
                          isPublishingDraft={isPublishingDraft}
                          onGenerateAiRemixes={() => void handleGenerateAiRemixes()}
                          onApplyAiRemixIdea={handleApplyAiRemixIdea}
                          onSaveDraftToGallery={
                            onAddToGallery ? () => void handleSaveDraftToGallery() : undefined
                          }
                          onToggleExplode={() =>
                            setTwistExplode((prev) => (prev > 0.2 ? 0 : 0.85))
                          }
                          onSimPatch={handleTwistSimPatch}
                          onTurnEncoder={handleTwistTurnEncoder}
                          onPressKey={handleTwistPressKey}
                          onApplyMutation={handleApplyTwistMutation}
                          onCyclePartner={handleCyclePartner}
                          onUndo={handleUndoTwist}
                          onResetOriginal={handleResetOriginal}
                          onClose={handleCloseTwist}
                          onCommitToStudio={() => onOpenInStudio(twistDraft)}
                        />
                      </div>
                    )}
                </React.Fragment>
              );
            })}
          </section>
        )}
      </main>

      {/* Mobile Bottom Sheet Drawer for Inline Remix (<768px, up to 85dvh) */}
      {showMobileDrawer && expandedSourcePreset && twistDraft && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#232421]/38 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Remix ${expandedSourcePreset.name}`}
          onClick={handleCloseTwist}
        >
          <div
            className="studio-scroll max-h-[85dvh] w-full overflow-y-auto rounded-t-[20px] border-t border-[#232421]/15 bg-[#F6F5F0] shadow-[0_-16px_42px_rgba(35,36,33,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Grab bar */}
            <div className="flex justify-center py-2">
              <span className="h-1 w-10 rounded-full bg-[#232421]/20" />
            </div>
            <TwistRemixContent
              sourcePreset={expandedSourcePreset}
              twistDraft={twistDraft}
              twistHistory={twistHistory}
              twistSim={twistSim}
              twistExplode={twistExplode}
              isMutated={isMutated}
              hintDismissed={hintDismissed}
              lastTwistNote={lastTwistNote}
              lastAddedPartNote={lastAddedPartNote}
              sourcePriceUsd={sourcePriceUsd}
              draftPriceUsd={draftPriceUsd}
              suggestedPartner={suggestedPartner}
              isMobile={true}
              aiRemixIdeas={aiRemixIdeas}
              isGeneratingRemixes={isGeneratingRemixes}
              aiRemixModeLabel={aiRemixModeLabel}
              isDraftSavedToGallery={isDraftSavedToGallery}
              isPublishingDraft={isPublishingDraft}
              onGenerateAiRemixes={() => void handleGenerateAiRemixes()}
              onApplyAiRemixIdea={handleApplyAiRemixIdea}
              onSaveDraftToGallery={
                onAddToGallery ? () => void handleSaveDraftToGallery() : undefined
              }
              onToggleExplode={() =>
                setTwistExplode((prev) => (prev > 0.2 ? 0 : 0.85))
              }
              onSimPatch={handleTwistSimPatch}
              onTurnEncoder={handleTwistTurnEncoder}
              onPressKey={handleTwistPressKey}
              onApplyMutation={handleApplyTwistMutation}
              onCyclePartner={handleCyclePartner}
              onUndo={handleUndoTwist}
              onResetOriginal={handleResetOriginal}
              onClose={handleCloseTwist}
              onCommitToStudio={() => onOpenInStudio(twistDraft)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
