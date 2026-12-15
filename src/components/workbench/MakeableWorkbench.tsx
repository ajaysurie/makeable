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
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Plus,
  RotateCcw,
  Ruler,
  Undo2,
  Redo2,
} from "lucide-react";
import type {
  ByokSettings,
  CameraPresetId,
  DeviceDesign,
  DeviceSimulationState,
  RenderStudioSettings,
  SparkVibeLevel,
  StudioSheetTab,
  VibeDialState,
} from "@/types/hardware";
import { DEFAULT_DESIGN, STARTER_PRESETS } from "@/data/presets";
import { analyzeBom } from "@/lib/hardware/bomEngine";
import {
  applySparkVibeLevel,
  DEFAULT_VIBE_DIALS,
  synthesizeLocalDesign,
} from "@/lib/hardware/vibeEngine";
import type {
  StudioStageHandle,
  StudioStageProps,
} from "@/components/studio/StudioStage";
import type { DimensionDragKey, MeshPartId } from "@/components/studio/HardwareModel";
import { SparkBar } from "@/components/workbench/SparkBar";
import { DiscoverForgeModal } from "@/components/workbench/DiscoverForgeModal";
import { PrecisionDock } from "@/components/workbench/PrecisionDock";
import { StudioSheet } from "@/components/workbench/StudioSheet";
import {
  ExploreGallery,
  type CommunityCardMeta,
} from "@/components/workbench/ExploreGallery";
import {
  AiKeyModal,
  AiQuotaPill,
  type AiServerStatus,
} from "@/components/workbench/AiKeyModal";
import type { CommunityObjectRecord } from "@/lib/db/communityStore";

const StudioStage = dynamic<StudioStageProps>(
  () => import("@/components/studio/StudioStage").then((m) => m.StudioStage),
  {
    ssr: false,
    loading: () => (
      <div className="fixed inset-0 flex items-center justify-center bg-[#E8E6E0]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#232421]/15 border-t-[#FA511B]" />
          <span className="engraved-label">INITIALIZING STUDIO STAGE</span>
        </div>
      </div>
    ),
  },
);

const CAMERA_PRESETS: Array<{
  id: CameraPresetId;
  keyNum: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "hero", keyNum: "1", label: "Hero", icon: Camera },
  { id: "isometric", keyNum: "2", label: "CAD", icon: Maximize2 },
  { id: "assembly", keyNum: "3", label: "Explode", icon: Layers },
];

const INITIAL_SIM: DeviceSimulationState = {
  encoderSteps: 0,
  timerMinutes: 25,
  isRunning: true,
  completedCount: 2,
  activePage: 0,
  activeKeyIndex: null,
  lastInteractionLabel: null,
  lanternLevel: 0.75,
  lanternFlipped: false,
  lanternWarmth: 0.62,
  gaugeTarget: 0.63,
  trayMugPlaced: false,
  trayTempState: "empty",
  wandPulseNonce: 0,
  wandDistanceMm: 342,
};

const FORM_INTERACTION_HINTS: Partial<Record<DeviceDesign["form"], string>> = {
  lantern: "Click the lamp to preview morning glow",
  gauge: "Click the dial to flip HUNGRY / AM FED / PM FED",
  tray: "Click the dish to preview status",
  wand: "Press the orange trigger to check moisture",
};

function defaultSimForDesign(design: DeviceDesign): DeviceSimulationState {
  if (design.form === "lantern") {
    return {
      ...INITIAL_SIM,
      timerMinutes: 25,
      lanternLevel: 0.75,
      lanternWarmth: 0.62,
      lanternFlipped: false,
    };
  }
  if (design.form === "gauge") {
    const isDogFed = design.features?.gaugeUnitLabel === "DOG FED";
    return {
      ...INITIAL_SIM,
      gaugeTarget: isDogFed ? 0.1 : 0.63,
    };
  }
  if (design.form === "tray") {
    return {
      ...INITIAL_SIM,
      trayMugPlaced: false,
      trayTempState: "empty",
    };
  }
  if (design.form === "wand") {
    return {
      ...INITIAL_SIM,
      wandPulseNonce: 0,
      wandDistanceMm: 342,
    };
  }
  switch (design.display.theme) {
    case "plinth":
      return {
        ...INITIAL_SIM,
        timerMinutes: 24,
        isRunning: true,
      };
    case "beacon":
      return {
        ...INITIAL_SIM,
        timerMinutes: 15,
        isRunning: true,
      };
    case "loom":
      return {
        ...INITIAL_SIM,
        timerMinutes: 12,
        isRunning: true,
      };
    default:
      return {
        ...INITIAL_SIM,
        timerMinutes: 18,
        isRunning: true,
      };
  }
}

export interface MakeableWorkbenchProps {
  initialDesign?: DeviceDesign;
  initialViewMode?: "gallery" | "studio";
  initialCommunityRecords?: CommunityObjectRecord[];
}

export function MakeableWorkbench({
  initialDesign,
  initialViewMode = "gallery",
  initialCommunityRecords = [],
}: MakeableWorkbenchProps) {
  const [viewMode, setViewMode] = useState<"gallery" | "studio">(initialViewMode);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [customObjects, setCustomObjects] = useState<DeviceDesign[]>([]);
  const [communityRecords, setCommunityRecords] = useState<CommunityObjectRecord[]>(
    initialCommunityRecords,
  );
  const [isPublishingStudio, setIsPublishingStudio] = useState(false);
  const [aiKeyModalOpen, setAiKeyModalOpen] = useState(false);
  const [serverStatus, setServerStatus] = useState<AiServerStatus | null>(null);
  const [dismissedHints, setDismissedHints] = useState<Record<string, boolean>>({});
  const galleryScrollRef = useRef<HTMLDivElement | null>(null);
  const savedGalleryScrollTopRef = useRef<number>(0);

  const [design, setDesign] = useState<DeviceDesign>(initialDesign ?? DEFAULT_DESIGN);
  const [historyPast, setHistoryPast] = useState<DeviceDesign[]>([]);
  const [historyFuture, setHistoryFuture] = useState<DeviceDesign[]>([]);

  const [prompt, setPrompt] = useState<string>("");
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthBadge, setSynthBadge] = useState<string | undefined>(undefined);
  const [briefOpen, setBriefOpen] = useState(false);
  const [sparkDeckOpen, setSparkDeckOpen] = useState(false);
  const [dials] = useState<VibeDialState>(DEFAULT_VIBE_DIALS);

  const [explode, setExplode] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>("hero");
  const [activeDimensionDrag, setActiveDimensionDrag] =
    useState<DimensionDragKey>(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioSheetTab>("parts");
  const [dockCompactManual, setDockCompactManual] = useState<boolean | null>(
    null,
  );
  const [cleanView, setCleanView] = useState(false);
  const [narrowStudio, setNarrowStudio] = useState(false);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 959px)");
    const sync = () => setNarrowStudio(narrow.matches);
    sync();
    narrow.addEventListener("change", sync);
    return () => narrow.removeEventListener("change", sync);
  }, []);

  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [drawerItems, setDrawerItems] = useState<string[]>([]);
  const [hoveredPart, setHoveredPart] = useState<MeshPartId | null>(null);
  const [selectedPart, setSelectedPart] = useState<MeshPartId | null>(null);

  const [sim, setSim] = useState<DeviceSimulationState>(() =>
    initialDesign ? defaultSimForDesign(initialDesign) : INITIAL_SIM,
  );
  const [interactionToast, setInteractionToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keyReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [renderSettings, setRenderSettings] = useState<RenderStudioSettings>({
    treatment: "catalog",
    aspect: "4:5",
    includeSpecFrame: true,
  });
  const [lastSnapshotUrl, setLastSnapshotUrl] = useState<string | null>(null);
  const [byok, setByok] = useState<ByokSettings>({
    provider: "auto",
    apiKey: "",
  });

  const stageRef = useRef<StudioStageHandle | null>(null);

  // Load optional local BYOK, Hardware Drawer, Saved Objects, and deep-link query params once
  useEffect(() => {
    try {
      const saved =
        window.localStorage.getItem("makeable_byok_v1") ??
        window.localStorage.getItem("detent_byok_v1");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ByokSettings>;
        if (parsed.provider && typeof parsed.apiKey === "string") {
          setByok({
            provider: parsed.provider,
            apiKey: parsed.apiKey,
          });
        }
      }
      const savedDrawer =
        window.localStorage.getItem("makeable_hardware_drawer_v1") ??
        window.localStorage.getItem("detent_hardware_drawer_v1");
      if (savedDrawer) {
        const parsedDrawer = JSON.parse(savedDrawer) as unknown;
        if (Array.isArray(parsedDrawer)) {
          setDrawerItems(parsedDrawer.filter((x): x is string => typeof x === "string"));
        }
      }
      const savedFavs =
        window.localStorage.getItem("makeable_saved_objects_v1") ??
        window.localStorage.getItem("detent_saved_objects_v1");
      if (savedFavs) {
        const parsedFavs = JSON.parse(savedFavs) as unknown;
        if (Array.isArray(parsedFavs)) {
          setSavedIds(parsedFavs.filter((x): x is string => typeof x === "string"));
        }
      }
      const savedCustom = window.localStorage.getItem("makeable_custom_objects_v1");
      if (savedCustom) {
        const parsedCustom = JSON.parse(savedCustom) as unknown;
        if (Array.isArray(parsedCustom)) {
          const valid = parsedCustom.filter(
            (item): item is DeviceDesign =>
              Boolean(
                item &&
                  typeof item === "object" &&
                  typeof (item as DeviceDesign).id === "string" &&
                  typeof (item as DeviceDesign).name === "string" &&
                  typeof (item as DeviceDesign).form === "string",
              ),
          );
          setCustomObjects(valid.slice(0, 24));
        }
      }
      const params = new URLSearchParams(window.location.search);
      const requestedView = params.get("view");
      const requestedObject = params.get("object");
      if (requestedObject) {
        const match = STARTER_PRESETS.find(
          (p) => p.id === requestedObject || p.form === requestedObject,
        );
        if (match) {
          setDesign(match);
          setSim(defaultSimForDesign(match));
          setViewMode("studio");
        }
      } else if (requestedView === "studio") {
        setViewMode("studio");
      }
    } catch {
      // Ignore storage or URL parse failures
    }
  }, []);

  // Fetch read-only server AI availability & remaining daily quota on mount
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AiServerStatus | null) => {
        if (!cancelled && data) {
          setServerStatus(data);
        }
      })
      .catch(() => {
        // Ignore offline/network failures
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuotaUpdate = useCallback((remaining: number, limit: number) => {
    setServerStatus((prev) =>
      prev
        ? { ...prev, remaining, limit }
        : {
            serverKeyConfigured: true,
            provider: null,
            model: null,
            remaining,
            limit,
            resetAt: new Date().toISOString(),
          },
    );
  }, []);

  // Fetch live community gallery objects if none were SSR-preloaded (or refresh lightly)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/objects", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { objects?: CommunityObjectRecord[] } | null) => {
        if (!cancelled && Array.isArray(data?.objects) && data.objects.length > 0) {
          setCommunityRecords(data.objects);
        }
      })
      .catch(() => {
        // Ignore offline/network failures
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const starterIdSet = useMemo(
    () => new Set(STARTER_PRESETS.map((p) => p.id)),
    [],
  );

  const communityMetaById = useMemo(() => {
    const map = new Map<string, CommunityCardMeta>();
    for (const rec of communityRecords) {
      map.set(rec.id, {
        id: rec.id,
        creatorName: rec.creatorName,
        hearts: rec.hearts,
        createdAt: rec.createdAt,
      });
    }
    return map;
  }, [communityRecords]);

  const allGalleryObjects = useMemo(() => {
    const seen = new Set<string>();
    const merged: DeviceDesign[] = [];
    for (const rec of communityRecords) {
      if (!seen.has(rec.id)) {
        seen.add(rec.id);
        merged.push(rec.design);
      }
    }
    for (const obj of customObjects) {
      if (!seen.has(obj.id)) {
        seen.add(obj.id);
        merged.push(obj);
      }
    }
    for (const starter of STARTER_PRESETS) {
      if (!seen.has(starter.id)) {
        seen.add(starter.id);
        merged.push(starter);
      }
    }
    return merged;
  }, [communityRecords, customObjects]);

  const customIds = useMemo(
    () => new Set(customObjects.map((o) => o.id)),
    [customObjects],
  );

  const galleryIds = useMemo(
    () => new Set(allGalleryObjects.map((o) => o.id)),
    [allGalleryObjects],
  );

  const handleToggleSaved = useCallback(
    (id: string) => {
      const alreadySaved = savedIds.includes(id);
      const delta: 1 | -1 = alreadySaved ? -1 : 1;
      setSavedIds((prev) => {
        const next = prev.includes(id)
          ? prev.filter((item) => item !== id)
          : [...prev, id];
        try {
          window.localStorage.setItem("makeable_saved_objects_v1", JSON.stringify(next));
        } catch {
          // Ignore storage failures
        }
        return next;
      });

      if (communityMetaById.has(id)) {
        setCommunityRecords((prev) =>
          prev.map((rec) =>
            rec.id === id
              ? { ...rec, hearts: Math.max(0, rec.hearts + delta) }
              : rec,
          ),
        );
        void fetch(`/api/objects/${encodeURIComponent(id)}/heart`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ delta }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { hearts?: number } | null) => {
            if (typeof data?.hearts === "number") {
              setCommunityRecords((prev) =>
                prev.map((rec) =>
                  rec.id === id ? { ...rec, hearts: data.hearts! } : rec,
                ),
              );
            }
          })
          .catch(() => {
            // Keep optimistic heart count
          });
      }
    },
    [communityMetaById, savedIds],
  );

  const handleAddToGallery = useCallback(
    async (
      candidate: DeviceDesign,
    ): Promise<{ status: "published" | "local"; sharePath?: string }> => {
      // First try publishing globally to Neon Postgres community gallery
      try {
        const res = await fetch("/api/objects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ design: candidate }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            id?: string;
            sharePath?: string;
            object?: CommunityObjectRecord;
          };
          if (data.ok && data.object) {
            setCommunityRecords((prev) => [
              data.object!,
              ...prev.filter((r) => r.id !== data.object!.id),
            ]);
            if (data.sharePath) {
              const fullUrl = `${window.location.origin}${data.sharePath}`;
              void navigator.clipboard?.writeText(fullUrl);
            }
            return { status: "published", sharePath: data.sharePath };
          }
        }
      } catch {
        // Fall through to localStorage fallback if offline
      }

      // Offline / no-DB fallback: save locally to browser localStorage
      setCustomObjects((prev) => {
        const needsUniqueId =
          starterIdSet.has(candidate.id) ||
          prev.some((item) => item.id === candidate.id && item.name !== candidate.name);
        const safeId = needsUniqueId
          ? `my-${candidate.id}-${Date.now().toString(36).slice(-4)}`
          : candidate.id;
        if (prev.some((item) => item.id === safeId)) {
          return prev;
        }
        const stored: DeviceDesign = {
          ...candidate,
          id: safeId,
        };
        const next = [stored, ...prev].slice(0, 24);
        try {
          window.localStorage.setItem(
            "makeable_custom_objects_v1",
            JSON.stringify(next),
          );
        } catch {
          // Ignore storage failures
        }
        return next;
      });
      return { status: "local" };
    },
    [starterIdSet],
  );

  const isDesignModified = useMemo(() => {
    const source =
      STARTER_PRESETS.find((p) => p.id === design.id) ??
      communityRecords.find((r) => r.id === design.id)?.design;
    if (!source) return true;
    return (
      source.name !== design.name ||
      source.form !== design.form ||
      source.finish !== design.finish ||
      source.dimensions.width !== design.dimensions.width ||
      source.dimensions.depth !== design.dimensions.depth ||
      source.dimensions.height !== design.dimensions.height ||
      source.modules.computeId !== design.modules.computeId ||
      source.modules.displayId !== design.modules.displayId
    );
  }, [communityRecords, design]);

  const handleRemoveCustomObject = useCallback((id: string) => {
    setCustomObjects((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        window.localStorage.setItem(
          "makeable_custom_objects_v1",
          JSON.stringify(next),
        );
      } catch {
        // Ignore storage failures
      }
      return next;
    });
    setSavedIds((prev) => {
      if (!prev.includes(id)) return prev;
      const next = prev.filter((item) => item !== id);
      try {
        window.localStorage.setItem("makeable_saved_objects_v1", JSON.stringify(next));
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  }, []);

  const handleEnterStudio = useCallback(() => {
    if (galleryScrollRef.current) {
      savedGalleryScrollTopRef.current = galleryScrollRef.current.scrollTop;
    }
    setViewMode("studio");
  }, []);

  const handleReturnToGallery = useCallback(() => {
    setBriefOpen(false);
    setCleanView(false);
    setViewMode("gallery");
    requestAnimationFrame(() => {
      if (galleryScrollRef.current) {
        galleryScrollRef.current.scrollTop = savedGalleryScrollTopRef.current;
      }
    });
  }, []);

  const handleToggleDrawerItem = useCallback((title: string) => {
    setDrawerItems((prev) => {
      const next = prev.includes(title)
        ? prev.filter((item) => item !== title)
        : [...prev, title];
      try {
        window.localStorage.setItem("makeable_hardware_drawer_v1", JSON.stringify(next));
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  }, []);

  const handleChangeByok = useCallback((next: ByokSettings) => {
    setByok(next);
    try {
      window.localStorage.setItem("makeable_byok_v1", JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const showInteraction = useCallback((label: string) => {
    setInteractionToast(label);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setInteractionToast(null);
    }, 1800);
  }, []);

  const commitDesign = useCallback(
    (next: DeviceDesign, resetSim = false) => {
      setBriefOpen(false);
      setDesign((prev) => {
        setHistoryPast((past) => [...past.slice(-24), prev]);
        setHistoryFuture([]);
        return next;
      });
      if (resetSim) {
        setSim(defaultSimForDesign(next));
      }
    },
    [],
  );

  const handleChangeDesign = useCallback(
    (updater: (prev: DeviceDesign) => DeviceDesign) => {
      setDesign((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setHistoryPast((past) => [...past.slice(-24), prev]);
        setHistoryFuture([]);
        return next;
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setDesign((current) => {
        setHistoryFuture((future) => [current, ...future.slice(0, 24)]);
        return previous;
      });
      showInteraction("UNDO");
      return past.slice(0, -1);
    });
  }, [showInteraction]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setDesign((current) => {
        setHistoryPast((past) => [...past.slice(-24), current]);
        return next;
      });
      showInteraction("REDO");
      return future.slice(1);
    });
  }, [showInteraction]);

  // Derived BOM analysis
  const ownedSet = useMemo(() => new Set(ownedIds), [ownedIds]);
  const analysis = useMemo(
    () => analyzeBom(design, ownedSet),
    [design, ownedSet],
  );

  // Build hover labels for 3D scene from active BOM
  const partLabels = useMemo(() => {
    const map: Partial<Record<MeshPartId, { name: string; priceUsd?: number }>> =
      {};
    for (const line of analysis.lines) {
      const pid = line.component.meshPartId;
      if (!map[pid]) {
        map[pid] = {
          name: line.component.shortName,
          priceUsd: line.component.priceUsd,
        };
      }
    }
    return map;
  }, [analysis.lines]);

  // Print bed mode active whenever 3D Print tab is open
  const printBedMode = sheetOpen && activeTab === "print";

  // Left dock auto-compacts when Studio Sheet opens unless user manually overrides
  const dockCompact =
    dockCompactManual ?? (sheetOpen || narrowStudio);

  const presetIndex = STARTER_PRESETS.findIndex((preset) => preset.id === design.id);
  const canBrowse = !cleanView && !sparkDeckOpen && !printBedMode && !isSynthesizing &&
    (!sheetOpen || (activeTab === "parts" && (!narrowStudio || dockCompact)));
  const stageInsets = `${dockCompact ? "left-[100px]" : "left-[276px]"} max-md:left-4 ${
    sheetOpen
      ? dockCompact ? "right-[432px] max-md:hidden" : "right-[432px] max-[960px]:hidden"
      : "right-6 max-md:right-4"
  }`;

  // Handle tab transitions with smart camera choreography
  const handleSelectTab = useCallback((tab: StudioSheetTab) => {
    setActiveTab(tab);
    setDockCompactManual(null);
    if (tab === "wiring") {
      setCameraPreset("pcb");
    } else if (tab === "print") {
      setExplode(0);
    } else if (tab === "parts") {
      setCameraPreset((prev) => (prev === "pcb" ? "hero" : prev));
    }
  }, []);

  const handleOpenChange = useCallback((open: boolean) => {
    setSheetOpen(open);
    if (!open) {
      setDockCompactManual(null);
      setCameraPreset((prev) => (prev === "pcb" ? "hero" : prev));
    }
  }, []);

  // Handle selecting a starter / Discover & Refine Forge / Gallery design
  const handleSelectDesign = useCallback(
    (next: DeviceDesign, openLiveShop = false) => {
      if (viewMode === "gallery" && galleryScrollRef.current) {
        savedGalleryScrollTopRef.current = galleryScrollRef.current.scrollTop;
      }
      commitDesign(next, true);
      setViewMode("studio");
      setExplode(0);
      setCameraPreset("hero");
      setSelectedPart(null);
      setHoveredPart(null);
      setInteractionToast(null);
      setSynthBadge(
        next.synthesizedBy && next.synthesizedBy !== "preset"
          ? next.synthesizedBy.toUpperCase()
          : undefined,
      );
      if (openLiveShop) {
        setActiveTab("parts");
        setSheetOpen(true);
      } else if (sheetOpen && activeTab !== "parts") {
        handleOpenChange(false);
      }
    },
    [activeTab, commitDesign, handleOpenChange, sheetOpen, viewMode],
  );

  // Synthesize via /api/synthesize (LLM if key available, else rich local engine)
  const handleSynthesize = useCallback(
    async (rawPrompt: string) => {
      const cleaned = rawPrompt.trim();
      if (!cleaned) {
        setSparkDeckOpen(true);
        return;
      }
      setIsSynthesizing(true);
      try {
        const res = await fetch("/api/synthesize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: cleaned,
            currentDesign: design,
            dials,
            provider: byok.provider,
            apiKey: byok.apiKey || undefined,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          design: DeviceDesign;
          mode?: string;
          remaining?: number;
          limit?: number;
        };
        if (typeof data.remaining === "number" && typeof data.limit === "number") {
          handleQuotaUpdate(data.remaining, data.limit);
        }
        commitDesign(data.design, true);
        setPrompt("");
        setExplode(0);
        setCameraPreset("hero");
        setSynthBadge(
          data.mode && data.mode !== "local"
            ? data.mode.toUpperCase()
            : "LOCAL SYNTH",
        );
        showInteraction(`BUILT · ${data.design.name.toUpperCase()}`);
      } catch {
        const fallback = synthesizeLocalDesign(cleaned, design, dials);
        commitDesign(fallback, true);
        setPrompt("");
        setSynthBadge("LOCAL SYNTH");
        showInteraction(`BUILT · ${fallback.name.toUpperCase()}`);
      } finally {
        setIsSynthesizing(false);
      }
    },
    [byok.apiKey, byok.provider, commitDesign, design, dials, handleQuotaUpdate, showInteraction],
  );

  // Spark Bar 5-detent Vibe Dial
  const handleSparkVibeChange = useCallback(
    (level: SparkVibeLevel) => {
      handleChangeDesign((prev) => applySparkVibeLevel(prev, level));
      const labels: Record<SparkVibeLevel, string> = {
        1: "01 ESSENTIAL",
        2: "02 PLAYFUL",
        3: "03 FIELD",
        4: "04 STUDIO",
        5: "05 EXPERIMENTAL",
      };
      showInteraction(`VIBE · ${labels[level]}`);
    },
    [handleChangeDesign, showInteraction],
  );

  const browsePreset = useCallback((direction: -1 | 1) => {
    const count = STARTER_PRESETS.length;
    const start = presetIndex < 0 && direction < 0 ? 0 : presetIndex;
    handleSelectDesign(STARTER_PRESETS[(start + direction + count) % count]);
  }, [handleSelectDesign, presetIndex]);

  // Direct on-device 3D encoder interaction!
  const handleTurnEncoder = useCallback(
    (deltaSteps: number) => {
      if (deltaSteps === 0) return;
      setSim((prev) => {
        const nextSteps = prev.encoderSteps + deltaSteps;
        const nextMinutes = Math.max(
          1,
          Math.min(60, prev.timerMinutes + deltaSteps),
        );
        const nextPage =
          (((prev.activePage + deltaSteps) % 3) + 3) % 3;
        return {
          ...prev,
          encoderSteps: nextSteps,
          timerMinutes: nextMinutes,
          activePage: nextPage,
          lastInteractionLabel:
            design.display.theme === "lodestone"
              ? `BEARING · ${(((310 + nextSteps * 15) % 360) + 360) % 360}°`
              : design.display.theme === "whyfinder"
                ? `MODE · ${["AIR", "SKY", "FAR"][nextPage]}`
                : design.display.theme === "chordling"
                  ? `CHORD · ${["Am7", "Cmaj9", "Fmaj7", "Dm9", "G13"][((nextSteps % 5) + 5) % 5]}`
                  : `DIAL · ${nextMinutes} MIN`,
        };
      });
    },
    [design.display.theme],
  );

  // Direct on-device 3D keycap click!
  const handlePressKey = useCallback(
    (keyIndex: number) => {
      setSim((prev) => {
        const label = design.controls.keyLabels[keyIndex] ?? `KEY ${keyIndex + 1}`;
        let isRunning = prev.isRunning;
        let completedCount = prev.completedCount;
        let activePage = prev.activePage;

        if (keyIndex === 0) {
          isRunning = !prev.isRunning;
        } else if (keyIndex === 1) {
          activePage = (prev.activePage + 1) % 3;
        } else {
          completedCount = (prev.completedCount + 1) % 5;
          isRunning = true;
        }

        showInteraction(`${label} · TRIGGERED`);
        return {
          ...prev,
          isRunning,
          completedCount,
          activePage,
          activeKeyIndex: keyIndex,
          lastInteractionLabel: label,
        };
      });

      if (keyReleaseTimerRef.current) clearTimeout(keyReleaseTimerRef.current);
      keyReleaseTimerRef.current = setTimeout(() => {
        setSim((prev) => ({ ...prev, activeKeyIndex: null }));
      }, 210);
    },
    [design.controls.keyLabels, showInteraction],
  );

  // Direct on-device non-box 3D interactions (Lantern dimmer/flip, Gauge needle, Tray mug, Wand trigger)
  const handleSimPatch = useCallback(
    (patch: Partial<DeviceSimulationState>) => {
      setSim((prev) => ({ ...prev, ...patch }));
      setDismissedHints((prev) =>
        prev[design.form] ? prev : { ...prev, [design.form]: true },
      );
      if (patch.lastInteractionLabel) {
        showInteraction(patch.lastInteractionLabel);
      }
    },
    [design.form, showInteraction],
  );

  // Bidirectional 3D <-> BOM selection
  const handleSelectPartFrom3D = useCallback((part: MeshPartId | null) => {
    // Let the pulse key change the light without covering the diffuser with the Parts sheet.
    if (part === "keys" && design.display.theme === "hearth" && !sheetOpen) return;
    setSelectedPart(part);
    if (part) {
      setActiveTab("parts");
      setSheetOpen(true);
    }
  }, [design.display.theme, sheetOpen]);

  const handleSelectPartFromBom = useCallback(
    (meshPartId: string | null) => {
      const cast = meshPartId as MeshPartId | null;
      setSelectedPart(cast);
      if (
        cast &&
        (cast === "mcu" ||
          cast === "battery" ||
          cast === "sensor" ||
          cast === "audio" ||
          cast === "servo" ||
          cast === "optics" ||
          cast === "light-ring") &&
        explode < 0.35
      ) {
        setExplode(0.62);
        setCameraPreset("assembly");
      }
    },
    [explode],
  );

  const handleToggleOwned = useCallback((componentId: string) => {
    setOwnedIds((prev) =>
      prev.includes(componentId)
        ? prev.filter((id) => id !== componentId)
        : [...prev, componentId],
    );
  }, []);

  // Studio render treatment syncing
  const handleChangeRenderSettings = useCallback(
    (next: RenderStudioSettings) => {
      setRenderSettings(next);
      if (next.treatment === "desk") {
        setCameraPreset("scale");
        setExplode(0);
      } else if (next.treatment === "assembly") {
        setCameraPreset("assembly");
        setExplode(0.88);
      } else if (next.treatment === "translucent") {
        handleChangeDesign((prev) => ({ ...prev, finish: "polycarbonate" }));
        setCameraPreset("hero");
        setExplode(0);
      } else if (next.treatment === "catalog") {
        setCameraPreset("hero");
        setExplode(0);
      }
    },
    [handleChangeDesign],
  );

  const handleCaptureSnapshot = useCallback(async () => {
    const url = await stageRef.current?.captureSnapshot(renderSettings, design);
    if (url) {
      setLastSnapshotUrl(url);
      showInteraction("2× STUDIO PNG CAPTURED");
    }
    return url ?? null;
  }, [design, renderSettings, showInteraction]);

  const handlePeekBareParts = useCallback(() => {
    setExplode(0.88);
    setCameraPreset("assembly");
    showInteraction("STAGE 1 · BARE PARTS");
  }, [showInteraction]);

  // Camera preset button handler
  const handleSelectCameraPreset = useCallback(
    (preset: CameraPresetId) => {
      setCameraPreset(preset);
      if (preset === "assembly" && explode < 0.4) {
        setExplode(0.85);
      } else if (preset === "hero" && explode > 0.7 && activeTab !== "parts") {
        setExplode(0);
      }
    },
    [activeTab, explode],
  );

  // Studio shortcuts stay out of editing fields, the gallery, and the discovery dialog.
  useEffect(() => {
    if (viewMode !== "studio") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.closest('[role="slider"], [role="spinbutton"], [role="combobox"], [role="tablist"]') ||
          target.isContentEditable);

      if (e.defaultPrevented || e.isComposing) return;
      if (sparkDeckOpen && e.key !== "Escape") {
        if (!isInput && e.key.toLowerCase() === "d" && !e.metaKey && !e.ctrlKey) setSparkDeckOpen(false);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (!isInput) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
        return;
      }

      if (e.key === "Escape") {
        if (sparkDeckOpen) setSparkDeckOpen(false);
        else if (briefOpen) setBriefOpen(false);
        else if (sheetOpen) handleOpenChange(false);
        else if (cleanView) setCleanView(false);
        return;
      }

      if (isInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (canBrowse && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        if (!e.repeat) browsePreset(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (e.key === " " && target?.closest("button, summary")) return;

      if (e.key === " ") {
        e.preventDefault();
        setCleanView((prev) => !prev);
      } else if (e.key.toLowerCase() === "d") {
        setSparkDeckOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === "e") {
        setExplode((prev) => {
          const next = prev > 0.2 ? 0 : 0.88;
          if (next > 0.5) setCameraPreset("assembly");
          else setCameraPreset("hero");
          return next;
        });
      } else if (e.key === "1") {
        handleSelectCameraPreset("hero");
      } else if (e.key === "2") {
        handleSelectCameraPreset("isometric");
      } else if (e.key === "3") {
        handleSelectCameraPreset("assembly");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    briefOpen,
    browsePreset,
    canBrowse,
    cleanView,
    handleOpenChange,
    handleRedo,
    handleSelectCameraPreset,
    handleUndo,
    sheetOpen,
    sparkDeckOpen,
    viewMode,
  ]);

  useEffect(() => {
    if (!briefOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target as Element).closest('#product-brief, [aria-controls="product-brief"]')) {
        setBriefOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [briefOpen]);

  const activeToast = interactionToast ?? sim.lastInteractionLabel;
  const activeHint =
    !printBedMode &&
    !cleanView &&
    explode < 0.2 &&
    !dismissedHints[design.form]
      ? FORM_INTERACTION_HINTS[design.form]
      : undefined;

  const handleQuickPromptFromGallery = useCallback(
    (rawPrompt: string) => {
      handleEnterStudio();
      void handleSynthesize(rawPrompt);
    },
    [handleEnterStudio, handleSynthesize],
  );

  if (viewMode === "gallery") {
    return (
      <>
        <ExploreGallery
          presets={allGalleryObjects}
          customIds={customIds}
          communityMetaById={communityMetaById}
          activeDesignId={design.id}
          onOpenInStudio={(next, options) =>
            handleSelectDesign(next, Boolean(options?.openShop))
          }
          onOpenDiscover={() => setSparkDeckOpen(true)}
          onSwitchToStudio={handleEnterStudio}
          onQuickPrompt={handleQuickPromptFromGallery}
          savedIds={savedIds}
          onToggleSaved={handleToggleSaved}
          onAddToGallery={handleAddToGallery}
          onRemoveCustomObject={handleRemoveCustomObject}
          byok={byok}
          serverStatus={serverStatus}
          onOpenAiKeyModal={() => setAiKeyModalOpen(true)}
          onQuotaUpdate={handleQuotaUpdate}
          scrollContainerRef={galleryScrollRef}
        />
        <DiscoverForgeModal
          open={sparkDeckOpen}
          onClose={() => setSparkDeckOpen(false)}
          activeDesign={design}
          byok={byok}
          drawerItems={drawerItems}
          onSelectDesign={(next, shop) => {
            if (!shop && sheetOpen) handleOpenChange(false);
            handleSelectDesign(next, shop);
          }}
          onAddToGallery={handleAddToGallery}
          galleryIds={galleryIds}
          serverStatus={serverStatus}
          onQuotaUpdate={handleQuotaUpdate}
          onOpenAiKeyModal={() => setAiKeyModalOpen(true)}
        />
        <AiKeyModal
          open={aiKeyModalOpen}
          onClose={() => setAiKeyModalOpen(false)}
          byok={byok}
          onChangeByok={handleChangeByok}
          serverStatus={serverStatus}
        />
      </>
    );
  }

  return (
    <main className="relative h-dvh w-screen overflow-hidden select-none">
      {/* Subtle architectural drafting grid masked away from central hero */}
      <div
        aria-hidden
        className="drafting-grid pointer-events-none fixed inset-0 z-[1]"
      />

      {/* Full-Viewport Procedural 3D Hardware Stage */}
      <StudioStage
        stageRef={stageRef}
        design={design}
        sim={sim}
        explode={explode}
        cameraPreset={cameraPreset}
        renderTreatment={renderSettings.treatment}
        printBedMode={printBedMode}
        sheetOpen={sheetOpen}
        dockCompact={dockCompact}
        hoveredPart={hoveredPart}
        selectedPart={selectedPart}
        activeDimensionDrag={activeDimensionDrag}
        partLabels={partLabels}
        onHoverPart={setHoveredPart}
        onSelectPart={handleSelectPartFrom3D}
        onTurnEncoder={handleTurnEncoder}
        onPressKey={handlePressKey}
        onSimPatch={handleSimPatch}
      />

      {/* Top-Left Brand Mark + Full-Stage Mode Switch */}
      <header
        className={`fixed left-6 top-6 z-20 flex items-center gap-2 sm:gap-3 transition-opacity duration-200 max-md:left-3 max-md:top-4 ${
          cleanView ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <button
          type="button"
          onClick={handleReturnToGallery}
          className="group flex items-center gap-2 rounded-full py-1 pr-1 pl-1 sm:pr-2.5 sm:pl-1.5 transition hover:bg-[#F6F5F0]/80"
          title="Back to Explore Objects Gallery"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#232421]/15 bg-[#F6F5F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_6px_rgba(35,36,33,0.08)]">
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
          <span className="font-display text-[15px] font-semibold tracking-[-0.04em] text-[#232421] leading-none max-[1380px]:hidden">
            MAKEABLE
          </span>
        </button>

        {/* Tactile Ceramic Mode Switch: [ Gallery | 3D Studio ] */}
        <div
          role="tablist"
          aria-label="Workspace mode"
          className="instrument-well inline-flex items-center gap-0.5 rounded-full p-0.5 border border-[#232421]/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={false}
            onClick={handleReturnToGallery}
            className="cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-[#62635D] transition hover:text-[#232421] sm:px-3"
          >
            Gallery
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={true}
            className="whitespace-nowrap rounded-full bg-[#232421] px-2.5 py-1.5 text-[11.5px] font-medium text-[#FCFBF8] shadow-xs sm:px-3"
          >
            <span className="sm:hidden">Studio</span>
            <span className="hidden sm:inline">3D Studio</span>
          </button>
        </div>
      </header>

      {/* Top Centered Floating Ceramic Spark Bar */}
      <div
        className={`fixed left-1/2 top-5 z-30 w-[min(600px,calc(100vw-510px))] -translate-x-1/2 transition-all duration-200 max-lg:w-[min(480px,calc(100vw-420px))] max-md:left-4 max-md:right-4 max-md:top-16 max-md:w-auto max-md:translate-x-0 ${
          cleanView
            ? "pointer-events-none -translate-y-4 opacity-0"
            : "translate-y-0 opacity-100"
        }`}
      >
        <SparkBar
          prompt={prompt}
          onPromptChange={setPrompt}
          onSynthesize={handleSynthesize}
          isSynthesizing={isSynthesizing}
          sparkVibe={design.sparkVibe}
          onSparkVibeChange={handleSparkVibeChange}
          onOpenSparkDeck={() => setSparkDeckOpen((o) => !o)}
          onShuffle={() => browsePreset(1)}
          sparkDeckOpen={sparkDeckOpen}
          synthBadge={synthBadge}
        />
      </div>

      {/* Top-Right Utility Controls (AI Quota/Key, Undo, Redo, Reset Camera, Clean Photo Mode) */}
      <div className="fixed right-6 top-6 z-20 flex items-center gap-1.5 max-md:right-4 max-md:top-4 max-md:gap-1">
        {!cleanView && (
          <>
            <AiQuotaPill
              byok={byok}
              serverStatus={serverStatus}
              onClick={() => setAiKeyModalOpen(true)}
              variant="studio"
            />
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              title="Undo (⌘Z)"
              className="tactile-key hidden h-9 w-9 items-center justify-center rounded-xl text-[#232421] disabled:opacity-35 sm:flex"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyFuture.length === 0}
              title="Redo (⌘⇧Z)"
              className="tactile-key hidden h-9 w-9 items-center justify-center rounded-xl text-[#232421] disabled:opacity-35 sm:flex"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleCaptureSnapshot()}
              title="Save 2× PNG Snapshot"
              aria-label="Save 2x PNG Snapshot"
              className="tactile-key hidden h-9 w-9 items-center justify-center rounded-xl text-[#232421] sm:flex cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCameraPreset("hero");
                stageRef.current?.resetCamera();
              }}
              title="Reset Studio Camera"
              className="tactile-key flex h-9 w-9 items-center justify-center rounded-xl text-[#232421] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setCleanView((v) => !v)}
          title="Toggle Clean Studio Shot (Space)"
          className={`flex h-9 items-center gap-1.5 rounded-xl px-3 text-[11px] font-medium transition ${
            cleanView
              ? "tactile-key-signal"
              : "tactile-key text-[#232421]"
          }`}
        >
          {cleanView ? (
            <>
              <Eye className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px] uppercase tracking-[0.06em]">
                Show UI
              </span>
            </>
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Left Floating Ceramic Precision Dock */}
      <aside
        className={`fixed left-6 top-[96px] z-20 max-h-[calc(100dvh-120px)] transition-all duration-250 max-md:hidden ${
          cleanView
            ? "pointer-events-none -translate-x-4 opacity-0"
            : "translate-x-0 opacity-100"
        }`}
      >
        <PrecisionDock
          design={design}
          onChangeDesign={handleChangeDesign}
          explode={explode}
          onExplodeChange={setExplode}
          compact={dockCompact}
          onToggleCompact={() => setDockCompactManual((prev) => !(prev ?? dockCompact))}
          onActiveDimensionDrag={setActiveDimensionDrag}
        />
      </aside>

      {canBrowse && (
        <nav
          aria-label="Idea carousel"
          className={`pointer-events-none fixed inset-y-0 z-10 flex items-center justify-between transition-[left,right] duration-300 ${stageInsets}`}
        >
          {([-1, 1] as const).map((direction) => {
            const Icon = direction < 0 ? ChevronLeft : ChevronRight;
            const label = direction < 0 ? "Previous idea" : "Next idea";
            return (
              <button
                key={direction}
                type="button"
                aria-label={label}
                aria-keyshortcuts={direction < 0 ? "ArrowLeft" : "ArrowRight"}
                title={label + (direction < 0 ? " (←)" : " (→)")}
                onClick={() => browsePreset(direction)}
                className="tactile-key pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-full text-[#4C4D48] hover:text-[#FA511B] max-md:size-9"
              >
                <Icon className="size-5" />
              </button>
            );
          })}
        </nav>
      )}

      {/* Stage caption and preset index share the space between the dock and sheet. */}
      {printBedMode ? (
        <div
          className={`pointer-events-none fixed bottom-[86px] z-10 transition-all duration-300 max-md:left-4 ${
            dockCompact ? "left-[100px]" : "left-[276px]"
          }`}
        >
          <div className="instrument inline-flex items-center gap-2.5 rounded-full px-3.5 py-2">
            <span className="h-2 w-2 rounded-full bg-[#347252]" />
            <span className="mono-num text-[11px] font-semibold tracking-[0.06em] text-[#232421]">
              PRINT PLATE · 256×256 MM PEI
            </span>
            <span className="text-[#232421]/25">·</span>
            <span className="mono-num text-[10.5px] text-[#62635D]">
              {design.code} · {design.printFilament} · {design.dimensions.wall}mm wall
            </span>
          </div>
        </div>
      ) : (
        !cleanView && (
          <div className={`pointer-events-none fixed bottom-[82px] z-20 @container transition-[left,right] duration-300 ${stageInsets}`}>
            <section className="relative z-10 w-fit max-w-full @min-[540px]:max-w-[calc(100%-302px)] @min-[740px]:max-w-[calc(50%-152px)]">
              <h1 className="font-display truncate text-[26px] font-semibold leading-tight tracking-[-0.045em] text-[#232421]">
                {design.name}
              </h1>
              {design.literalTitle && (
                <p className="mt-0.5 truncate text-[13px] font-medium leading-snug text-[#4C4D48]">
                  {design.literalTitle}
                </p>
              )}
              <div className="mono-num mt-1 text-[11px] text-[#62635D]">
                <span className="font-medium text-[#347252]">~${Math.round(analysis.activeTotalUsd)} parts</span> · {analysis.readinessLabel}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  aria-expanded={briefOpen}
                  aria-controls="product-brief"
                  onClick={() => setBriefOpen((open) => !open)}
                  className="pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/80 px-2.5 py-1 text-[11px] font-medium text-[#4C4D48] hover:bg-[#FCFBF8]"
                >
                  Why this works
                  <ChevronDown className={`size-3 transition-transform ${briefOpen ? "rotate-180" : ""}`} />
                </button>
                {(communityMetaById.has(design.id) || starterIdSet.has(design.id)) &&
                !isDesignModified ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}/o/${design.id}`;
                      try {
                        await navigator.clipboard.writeText(url);
                        showInteraction("SHARE LINK COPIED");
                      } catch {
                        showInteraction(`/o/${design.id}`);
                      }
                    }}
                    className="pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#232421]/12 bg-[#FCFBF8]/88 px-2.5 py-1 text-[11px] font-medium text-[#232421] transition hover:border-[#347252]/50 hover:bg-[#FCFBF8]"
                  >
                    <Link2 className="size-3 text-[#347252]" />
                    <span>Share</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isPublishingStudio}
                    onClick={async () => {
                      if (isPublishingStudio) return;
                      setIsPublishingStudio(true);
                      try {
                        const res = await handleAddToGallery(design);
                        if (res.status === "published" && res.sharePath) {
                          const newId = res.sharePath.replace(/^\/o\//, "");
                          setDesign((prev) => ({ ...prev, id: newId }));
                          showInteraction("PUBLISHED · LINK COPIED");
                        } else {
                          showInteraction("SAVED LOCALLY ONLY");
                        }
                      } finally {
                        setIsPublishingStudio(false);
                      }
                    }}
                    className="pointer-events-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#232421]/12 bg-[#FCFBF8]/88 px-2.5 py-1 text-[11px] font-medium text-[#232421] transition hover:border-[#FA511B]/50 hover:bg-[#FCFBF8] disabled:opacity-60"
                  >
                    {isPublishingStudio ? (
                      <>
                        <Loader2 className="size-3 animate-spin text-[#FA511B]" />
                        <span>Publishing…</span>
                      </>
                    ) : (
                      <>
                        <Globe className="size-3 text-[#FA511B]" />
                        <span>{isDesignModified && starterIdSet.has(design.id) ? "Publish Remix" : "Publish to Gallery"}</span>
                      </>
                    )}
                  </button>
                )}
                {activeToast && (
                  <span role="status" className="mono-num truncate text-[10px] text-[#AA3108]">{activeToast}</span>
                )}
              </div>
              {briefOpen && (
                <article id="product-brief" className="instrument-sheet studio-scroll pointer-events-auto absolute bottom-[calc(100%+12px)] left-0 max-h-[calc(100dvh-330px)] w-[min(395px,100cqw)] overflow-y-auto p-4 text-[12px] leading-relaxed text-[#4C4D48]">
                  <div className="engraved-label mb-2">{design.categoryLabel} · {design.dimensions.width} × {design.dimensions.depth} × {design.dimensions.height} mm</div>
                  {design.buildMode === "custom-pcb" && <p className="mb-2 font-medium text-[#AA3108]">Custom PCB</p>}
                  <p className="text-[13px] text-[#232421]">{design.productBrief?.ritual ?? design.tagline}</p>
                  {design.productBrief && (
                    <>
                      <h2 className="engraved-label mt-4 mb-1.5">Capabilities</h2>
                      <ul className="list-disc space-y-1.5 pl-4 marker:text-[#347252]">
                        {design.productBrief.howItWorks.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    </>
                  )}
                  {design.honestLimits.length > 0 && (
                    <>
                      <h2 className="engraved-label mt-4 mb-1.5">Physical limits</h2>
                      <ul className="list-disc space-y-1.5 pl-4 marker:text-[#FA511B]">
                        {design.honestLimits.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    </>
                  )}
                </article>
              )}
            </section>
            {canBrowse && (
              <div className="pointer-events-auto absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/95 py-1.5 pr-2 pl-4 shadow-sm @max-[540px]:bottom-[calc(100%+14px)] @min-[540px]:@max-[740px]:left-auto @min-[540px]:@max-[740px]:right-0 @min-[540px]:@max-[740px]:translate-x-0">
                <span aria-live="polite" aria-atomic="true" className="flex items-center gap-2 whitespace-nowrap text-[12px] font-medium">
                  {presetIndex >= 0 ? (
                    <>
                      <span className="mono-num text-[11px] text-[#62635D]">
                        {String(presetIndex + 1).padStart(2, "0")} / {String(STARTER_PRESETS.length).padStart(2, "0")}
                      </span>
                      <span className="text-[#767770] @max-[304px]:hidden">·</span>
                      <span className="@max-[304px]:hidden">{STARTER_PRESETS[presetIndex].name}</span>
                    </>
                  ) : "Browse ideas"}
                </span>
                <div className="flex items-center">
                  {STARTER_PRESETS.map((preset, index) => (
                    <button
                      type="button"
                      key={preset.id}
                      aria-label={`Show ${preset.name}`}
                      aria-current={index === presetIndex ? "true" : undefined}
                      title={preset.name}
                      onClick={() => { if (index !== presetIndex) handleSelectDesign(preset); }}
                      className="group grid h-6 w-5 cursor-pointer place-items-center rounded-full"
                    >
                      <span className={`h-1.5 rounded-full transition-all ${index === presetIndex ? "w-3.5 bg-[#FA511B]" : "w-1.5 bg-[#C4C2BA] group-hover:bg-[#62635D]"}`} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* Subtle one-time direct interaction whisper for non-box forms */}
      {activeHint && (
        <div className="pointer-events-none fixed bottom-[134px] left-1/2 z-10 -translate-x-1/2 transition-opacity duration-300 max-md:hidden">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#232421]/10 bg-[#FCFBF8]/88 px-3.5 py-1.5 text-[11.5px] font-medium text-[#4C4D48] shadow-xs backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FA511B]" />
            <span>{activeHint}</span>
          </div>
        </div>
      )}

      {/* Bottom Camera Preset Strip */}
      <nav
        aria-label="Camera presets"
        className={`fixed bottom-[22px] z-20 transition-all duration-250 max-md:hidden ${
          dockCompact ? "left-[100px]" : "left-[276px] max-[960px]:hidden"
        } ${
          cleanView
            ? "pointer-events-none translate-y-4 opacity-0"
            : "translate-y-0 opacity-100"
        }`}
      >
        <div className="instrument flex items-center gap-1 rounded-2xl p-1.5">
          {CAMERA_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const active = !printBedMode && cameraPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  if (printBedMode) handleOpenChange(false);
                  handleSelectCameraPreset(preset.id);
                }}
                title={`${preset.label} camera (${preset.keyNum})`}
                className={`flex h-9 items-center gap-1.5 rounded-xl px-3 max-xl:px-2.5 text-[11.5px] font-medium transition ${
                  active
                    ? "bg-[#232421] text-[#FCFBF8] shadow-xs"
                    : "text-[#62635D] hover:bg-[#E7E5DF]/70 hover:text-[#232421]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="max-xl:sr-only">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom-Right Studio Sheet Rail & Expanded 396px Sheet */}
      <div
        className={`transition-opacity duration-200 ${
          cleanView ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <StudioSheet
          design={design}
          analysis={analysis}
          activeTab={activeTab}
          isOpen={sheetOpen}
          onSelectTab={handleSelectTab}
          onOpenChange={handleOpenChange}
          onChangeDesign={handleChangeDesign}
          ownedIds={ownedIds}
          onToggleOwned={handleToggleOwned}
          drawerItems={drawerItems}
          onToggleDrawerItem={handleToggleDrawerItem}
          onOpenDiscover={() => setSparkDeckOpen(true)}
          hoveredPartId={hoveredPart}
          selectedPartId={selectedPart}
          onHoverPart={(id) => setHoveredPart(id as MeshPartId | null)}
          onSelectPart={handleSelectPartFromBom}
          renderSettings={renderSettings}
          onChangeRenderSettings={handleChangeRenderSettings}
          onCaptureSnapshot={handleCaptureSnapshot}
          lastSnapshotUrl={lastSnapshotUrl}
          byok={byok}
          onChangeByok={handleChangeByok}
          onPeekBareParts={handlePeekBareParts}
        />
      </div>

      {/* Imagine & Invent Modal (Visual First & Hardware First) */}
      <DiscoverForgeModal
        open={sparkDeckOpen}
        onClose={() => setSparkDeckOpen(false)}
        activeDesign={design}
        byok={byok}
        drawerItems={drawerItems}
        onSelectDesign={(next, shop) => {
          if (!shop && sheetOpen) handleOpenChange(false);
          handleSelectDesign(next, shop);
        }}
        onAddToGallery={handleAddToGallery}
        galleryIds={galleryIds}
        serverStatus={serverStatus}
        onQuotaUpdate={handleQuotaUpdate}
        onOpenAiKeyModal={() => setAiKeyModalOpen(true)}
      />

      {/* Top-Bar Frontier AI Quota & BYOK Key Modal */}
      <AiKeyModal
        open={aiKeyModalOpen}
        onClose={() => setAiKeyModalOpen(false)}
        byok={byok}
        onChangeByok={handleChangeByok}
        serverStatus={serverStatus}
      />
    </main>
  );
}
