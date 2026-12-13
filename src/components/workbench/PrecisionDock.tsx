"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Link2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Unlink2,
} from "lucide-react";
import type {
  CatalogComponent,
  DeviceDesign,
  DisplayTech,
  FormFactorId,
} from "@/types/hardware";
import {
  COMPONENT_BY_ID,
  getComponentsByCategory,
} from "@/data/components";
import { MATERIAL_META, MATERIAL_ORDER } from "@/lib/cad/materials";
import { TactileKnob } from "@/components/ui/TactileKnob";
import { TactileSwitch } from "@/components/ui/TactileSwitch";
import { ExplodeFader } from "@/components/ui/ExplodeFader";

export type DimensionKey = "width" | "depth" | "height" | "radius" | "wall";

export interface PrecisionDockProps {
  design: DeviceDesign;
  onChangeDesign: (updater: (prev: DeviceDesign) => DeviceDesign) => void;
  explode: number;
  onExplodeChange: (v: number) => void;
  compact: boolean;
  onToggleCompact: () => void;
  onActiveDimensionDrag: (dim: DimensionKey | null) => void;
}

const FORM_PRESET_DIMS: Record<
  FormFactorId,
  {
    width: number;
    depth: number;
    height: number;
    radius: number;
    wall: number;
    label: string;
  }
> = {
  lantern: { width: 78, depth: 78, height: 142, radius: 39, wall: 2.4, label: "Lantern" },
  gauge: { width: 118, depth: 36, height: 118, radius: 59, wall: 2.4, label: "Gauge" },
  wand: { width: 148, depth: 36, height: 28, radius: 14, wall: 2.0, label: "Wand" },
  tray: { width: 116, depth: 116, height: 16, radius: 58, wall: 2.0, label: "Tray" },
  field: { width: 118, depth: 74, height: 24, radius: 12, wall: 2.4, label: "Field" },
  desk: { width: 116, depth: 78, height: 34, radius: 10, wall: 2.4, label: "Desk" },
  dial: { width: 82, depth: 82, height: 32, radius: 41, wall: 2.4, label: "Dial" },
  tile: { width: 124, depth: 84, height: 15, radius: 9, wall: 2.2, label: "Tile" },
};

const FORM_ORDER: FormFactorId[] = [
  "lantern",
  "gauge",
  "wand",
  "tray",
  "field",
  "desk",
  "dial",
  "tile",
];

function FormSilhouette({
  form,
  active,
}: {
  form: FormFactorId;
  active: boolean;
}) {
  const stroke = active ? "#232421" : "#62635d";
  const accent = active ? "#FA511B" : "#767770";

  if (form === "lantern") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {/* Domed fluted opal chimney */}
        <path
          d="M7.6 14.3V8.2C7.6 5.1 9.4 3.3 12 3.3C14.6 3.3 16.4 5.1 16.4 8.2V14.3"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <line x1="10.1" y1="5.6" x2="10.1" y2="13.4" stroke={stroke} strokeWidth="0.95" strokeOpacity="0.6" strokeLinecap="round" />
        <line x1="12" y1="4.8" x2="12" y2="13.4" stroke={stroke} strokeWidth="0.95" strokeOpacity="0.6" strokeLinecap="round" />
        <line x1="13.9" y1="5.6" x2="13.9" y2="13.4" stroke={stroke} strokeWidth="0.95" strokeOpacity="0.6" strokeLinecap="round" />
        {/* Hairline brass dimmer collar */}
        <line x1="7.1" y1="15.5" x2="16.9" y2="15.5" stroke={accent} strokeWidth="1.65" strokeLinecap="round" />
        {/* Turned walnut pedestal foot */}
        <path
          d="M7.1 17.2H16.9L17.8 19.7C17.9 20.1 17.6 20.6 17.1 20.6H6.9C6.4 20.6 6.1 20.1 6.2 19.7L7.1 17.2Z"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (form === "gauge") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {/* Circular brass bezel */}
        <circle cx="12" cy="11.1" r="7.4" stroke={stroke} strokeWidth="1.5" />
        {/* Printed scale arc */}
        <path
          d="M7.6 9.8A4.8 4.8 0 0 1 16.4 9.8"
          stroke={stroke}
          strokeWidth="1.0"
          strokeOpacity="0.55"
          strokeLinecap="round"
        />
        {/* Angled vermilion needle */}
        <line
          x1="11.4"
          y1="12.2"
          x2="15.3"
          y2="7.3"
          stroke={accent}
          strokeWidth="1.65"
          strokeLinecap="round"
        />
        <circle cx="12" cy="11.4" r="1.35" fill={stroke} />
        {/* Two tiny folded easel feet */}
        <path
          d="M8.3 18.1L7.1 20.6M15.7 18.1L16.9 20.6"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (form === "wand") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {/* Ergonomic tapered baton with oblique optical nose */}
        <path
          d="M4.6 16.9L14.1 6.6C14.7 5.9 15.6 5.6 16.5 6.0L19.1 8.5C19.6 9.1 19.4 10.1 18.7 10.7L9.3 19.6C8.3 20.5 6.8 20.5 5.8 19.6L4.6 18.4C4.1 17.9 4.1 17.4 4.6 16.9Z"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Oblique optical nose divider */}
        <line
          x1="15.2"
          y1="6.4"
          x2="18.7"
          y2="9.8"
          stroke={stroke}
          strokeWidth="1.15"
          strokeOpacity="0.65"
          strokeLinecap="round"
        />
        {/* Vermilion thumb trigger dot */}
        <circle cx="12.3" cy="11.4" r="1.55" fill={accent} />
      </svg>
    );
  }

  if (form === "tray") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {/* Wide shallow concave dish rim */}
        <ellipse cx="12" cy="11.4" rx="8.6" ry="4.3" stroke={stroke} strokeWidth="1.5" />
        {/* Shallow curved underside */}
        <path
          d="M3.5 12.1C4.0 16.1 7.6 17.8 12 17.8C16.4 17.8 20.0 16.1 20.5 12.1"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        {/* Subtle glowing inner bevel arc */}
        <path
          d="M6.5 12.5C8.0 14.0 10.0 14.6 12 14.6C14.0 14.6 16.0 14.0 17.5 12.5"
          stroke={accent}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Center optical eye dot */}
        <circle cx="12" cy="11.2" r="1.25" fill={stroke} />
      </svg>
    );
  }

  if (form === "field") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="3.5"
          y="5.5"
          width="17"
          height="13"
          rx="3"
          stroke={stroke}
          strokeWidth="1.5"
        />
        <rect
          x="6"
          y="8"
          width="8.5"
          height="5.5"
          rx="1"
          stroke={stroke}
          strokeWidth="1.2"
        />
        <circle cx="17.2" cy="10.8" r="1.7" stroke={accent} strokeWidth="1.3" />
        <line x1="6.5" y1="15.8" x2="10.5" y2="15.8" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  if (form === "desk") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4.5 16.5L7 7.5C7.25 6.6 8 6 8.9 6H15.1C16 6 16.75 6.6 17 7.5L19.5 16.5C19.7 17.3 19.1 18 18.3 18H5.7C4.9 18 4.3 17.3 4.5 16.5Z"
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="8.2"
          y="8.7"
          width="7.6"
          height="4.6"
          rx="0.9"
          stroke={stroke}
          strokeWidth="1.2"
        />
        <circle cx="15.5" cy="15.6" r="1.1" fill={accent} />
      </svg>
    );
  }

  if (form === "dial") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8" stroke={stroke} strokeWidth="1.5" />
        <circle cx="12" cy="12" r="4.5" stroke={stroke} strokeWidth="1.2" />
        <line
          x1="12"
          y1="7.8"
          x2="12"
          y2="10.4"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // tile
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="4"
        y="4.5"
        width="16"
        height="15"
        rx="2.2"
        stroke={stroke}
        strokeWidth="1.5"
      />
      <rect
        x="6.5"
        y="7"
        width="11"
        height="7.5"
        rx="0.9"
        stroke={stroke}
        strokeWidth="1.2"
      />
      <circle cx="15.8" cy="17" r="1" fill={accent} />
      <line x1="6.8" y1="17" x2="11.5" y2="17" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function inferDisplayTech(id: string): DisplayTech {
  if (id.includes("eink")) return "eink";
  if (id.includes("ips") || id.includes("tft")) return "ips";
  return "oled";
}

function inferResolution(id: string): [number, number] {
  if (id === "eink-29-wing") return [296, 128];
  if (id === "eink-42-waveshare") return [400, 300];
  if (id === "oled-13") return [128, 64];
  if (id === "oled-091") return [128, 32];
  if (id === "ips-154-st7789") return [240, 240];
  return [128, 64];
}

type ModuleSlot = "display" | "controls" | "sensors" | "audio";

export function PrecisionDock({
  design,
  onChangeDesign,
  explode,
  onExplodeChange,
  compact,
  onToggleCompact,
  onActiveDimensionDrag,
}: PrecisionDockProps) {
  const [dimsLinked, setDimsLinked] = useState(true);
  const [openModule, setOpenModule] = useState<ModuleSlot | null>(null);

  // Remember previous choices when toggling a module off and back on
  const lastDisplayIdRef = useRef<string>(design.modules.displayId ?? "oled-13");
  const lastEncoderIdRef = useRef<string>(
    design.modules.encoderId ?? "stemma-encoder",
  );
  const lastSensorsRef = useRef<string[]>(
    design.modules.sensorIds.length > 0 ? design.modules.sensorIds : ["bme680"],
  );
  const lastAudioIdRef = useRef<string>(
    design.modules.audioId ?? "piezo-buzzer",
  );

  const displayOptions = useMemo(() => getComponentsByCategory("display"), []);
  const controlOptions = useMemo(
    () =>
      getComponentsByCategory("controls").filter(
        (c) =>
          c.meshPartId === "encoder" ||
          c.id === "kailh-choc-keys" ||
          c.meshPartId === "servo",
      ),
    [],
  );
  const sensorOptions = useMemo(() => getComponentsByCategory("sensors"), []);
  const audioOptions = useMemo(() => getComponentsByCategory("audio"), []);

  const activeFinishMeta = MATERIAL_META[design.finish];

  const handleSelectForm = (form: FormFactorId) => {
    const preset = FORM_PRESET_DIMS[form];
    onChangeDesign((prev) => {
      const baseDims = {
        ...prev.dimensions,
        width: preset.width,
        depth: preset.depth,
        height: preset.height,
        radius: preset.radius,
        wall: preset.wall,
      };
      const baseFeatures = {
        ...prev.features,
        hasFlutedChimney: false,
        hasServoNeedle: false,
        hasThermalRing: false,
        hasOpticalHead: false,
      };

      if (form === "lantern") {
        const hasLight = prev.modules.sensorIds.some(
          (id) =>
            id === "neopixel-stick-8" ||
            id === "neopixel-ring-24" ||
            id === "neopixel-jewel",
        );
        return {
          ...prev,
          form,
          dimensions: baseDims,
          display: { ...prev.display, enabled: false },
          controls: { ...prev.controls, hasEncoder: true, encoderKnurled: true, keyCount: 0 },
          modules: {
            ...prev.modules,
            displayId: null,
            keysId: null,
            sensorIds: hasLight
              ? prev.modules.sensorIds
              : [...prev.modules.sensorIds, "neopixel-stick-8"],
          },
          features: {
            ...baseFeatures,
            hasThermalPaperSlot: false,
            hasAntenna: false,
            hasNfcLandingPad: false,
            hasFlutedChimney: true,
            hasAmbientLightMatrix: true,
            fluteCount: prev.features?.fluteCount ?? 32,
            ambientGlowHex: prev.features?.ambientGlowHex ?? "#FFE3AB",
          },
        };
      }

      if (form === "gauge") {
        return {
          ...prev,
          form,
          dimensions: baseDims,
          display: { ...prev.display, enabled: false },
          controls: { ...prev.controls, hasEncoder: false, keyCount: 0 },
          modules: {
            ...prev.modules,
            displayId: null,
            encoderId: null,
            keysId: null,
          },
          features: {
            ...baseFeatures,
            hasThermalPaperSlot: false,
            hasAntenna: false,
            hasNfcLandingPad: false,
            hasAmbientLightMatrix: false,
            hasServoNeedle: true,
            standAngleDeg: prev.features?.standAngleDeg ?? 12,
            gaugeUnitLabel: prev.features?.gaugeUnitLabel ?? "CM",
            gaugeScaleMax: prev.features?.gaugeScaleMax ?? 100,
          },
        };
      }

      if (form === "tray") {
        const nextSensors = [...prev.modules.sensorIds];
        if (!nextSensors.includes("mlx90614-ir-temp")) {
          nextSensors.push("mlx90614-ir-temp");
        }
        if (
          !nextSensors.some(
            (id) => id === "neopixel-ring-24" || id === "neopixel-jewel",
          )
        ) {
          nextSensors.push("neopixel-ring-24");
        }
        return {
          ...prev,
          form,
          dimensions: baseDims,
          display: { ...prev.display, enabled: false },
          controls: { ...prev.controls, hasEncoder: false, keyCount: 0 },
          modules: {
            ...prev.modules,
            displayId: null,
            encoderId: null,
            keysId: null,
            sensorIds: nextSensors,
          },
          features: {
            ...baseFeatures,
            hasThermalPaperSlot: false,
            hasAntenna: false,
            hasNfcLandingPad: false,
            hasThermalRing: true,
            dishDepthMm: prev.features?.dishDepthMm ?? 5.6,
            ambientGlowHex: prev.features?.ambientGlowHex ?? "#FFB03E",
          },
        };
      }

      if (form === "wand") {
        const hasOptics = prev.modules.sensorIds.some(
          (id) => id === "vl53l0x" || id === "tcs34725-color",
        );
        return {
          ...prev,
          form,
          dimensions: baseDims,
          display: { ...prev.display, enabled: false },
          controls: {
            ...prev.controls,
            hasEncoder: false,
            keyCount: 1,
            keyLabels: ["SCAN"],
            accentKeyIndex: 0,
          },
          modules: {
            ...prev.modules,
            displayId: null,
            encoderId: null,
            sensorIds: hasOptics
              ? prev.modules.sensorIds
              : [...prev.modules.sensorIds, "vl53l0x"],
          },
          features: {
            ...baseFeatures,
            hasThermalPaperSlot: false,
            hasAntenna: false,
            hasNfcLandingPad: false,
            hasAmbientLightMatrix: false,
            hasOpticalHead: true,
            headAngleDeg: prev.features?.headAngleDeg ?? 11,
          },
        };
      }

      return {
        ...prev,
        form,
        dimensions: baseDims,
        features: baseFeatures,
      };
    });
  };

  const handleWidthChange = (nextWidth: number) => {
    onChangeDesign((prev) => {
      if (!dimsLinked) {
        return {
          ...prev,
          dimensions: {
            ...prev.dimensions,
            width: nextWidth,
            radius: Math.min(prev.dimensions.radius, Math.floor(nextWidth / 2)),
          },
        };
      }
      const ratio = prev.dimensions.depth / Math.max(prev.dimensions.width, 1);
      const nextDepth =
        prev.form === "dial"
          ? nextWidth
          : Math.min(150, Math.max(44, Math.round(nextWidth * ratio)));
      const maxR = Math.floor(Math.min(nextWidth, nextDepth) / 2);
      const nextRadius =
        prev.form === "dial" ? maxR : Math.min(prev.dimensions.radius, maxR);
      return {
        ...prev,
        dimensions: {
          ...prev.dimensions,
          width: nextWidth,
          depth: nextDepth,
          radius: nextRadius,
        },
      };
    });
  };

  const stepDimension = (key: "depth" | "height", delta: number) => {
    const bounds = key === "depth" ? { min: 44, max: 150 } : { min: 11, max: 52 };
    onActiveDimensionDrag(key);
    onChangeDesign((prev) => {
      const nextVal = Math.min(
        bounds.max,
        Math.max(bounds.min, prev.dimensions[key] + delta),
      );
      return {
        ...prev,
        dimensions: {
          ...prev.dimensions,
          [key]: nextVal,
        },
      };
    });
    window.setTimeout(() => onActiveDimensionDrag(null), 900);
  };

  const displayEnabled = Boolean(
    design.display.enabled || design.modules.displayId === "thermal-printer-58mm",
  );
  const controlsEnabled = Boolean(
    design.controls.hasEncoder ||
      design.modules.encoderId ||
      design.controls.keyCount > 0 ||
      design.modules.keysId ||
      design.features?.hasServoNeedle,
  );
  const sensorsEnabled = design.modules.sensorIds.length > 0;
  const audioEnabled = Boolean(design.modules.audioId);

  const activeDisplayName =
    design.modules.displayId === "thermal-printer-58mm"
      ? COMPONENT_BY_ID["thermal-printer-58mm"]?.shortName ?? "58mm Thermal Printer"
      : !design.display.enabled
        ? "None"
        : design.modules.displayId
          ? COMPONENT_BY_ID[design.modules.displayId]?.shortName ?? "Display"
          : "Integrated Screen";

  const activeControlsName = (() => {
    const parts: string[] = [];
    if (design.features?.hasServoNeedle || design.form === "gauge") {
      parts.push("SG90 Servo");
    }
    if (design.modules.encoderId) {
      parts.push(COMPONENT_BY_ID[design.modules.encoderId]?.shortName ?? "Encoder");
    }
    if (design.modules.keysId && design.controls.keyCount > 0) {
      parts.push(`${design.controls.keyCount}× Choc`);
    }
    return parts.length > 0 ? parts.join(" + ") : "None";
  })();

  const activeSensorsName = (() => {
    if (design.modules.sensorIds.length === 0) return "None";
    const first =
      COMPONENT_BY_ID[design.modules.sensorIds[0]]?.shortName ??
      design.modules.sensorIds[0];
    return design.modules.sensorIds.length > 1
      ? `${first} +${design.modules.sensorIds.length - 1}`
      : first;
  })();

  const activeAudioName = design.modules.audioId
    ? COMPONENT_BY_ID[design.modules.audioId]?.shortName ?? "Audio"
    : "None";

  const toggleDisplay = (checked: boolean) => {
    onChangeDesign((prev) => {
      if (!checked) {
        if (prev.modules.displayId) lastDisplayIdRef.current = prev.modules.displayId;
        return {
          ...prev,
          display: { ...prev.display, enabled: false },
          modules: { ...prev.modules, displayId: null },
        };
      }
      const nextId = lastDisplayIdRef.current || "oled-13";
      return {
        ...prev,
        display: {
          ...prev.display,
          enabled: true,
          tech: inferDisplayTech(nextId),
          resolution: inferResolution(nextId),
        },
        modules: { ...prev.modules, displayId: nextId },
      };
    });
  };

  const toggleControls = (checked: boolean) => {
    onChangeDesign((prev) => {
      if (!checked) {
        if (prev.modules.encoderId) lastEncoderIdRef.current = prev.modules.encoderId;
        return {
          ...prev,
          controls: { ...prev.controls, hasEncoder: false, keyCount: 0 },
          modules: { ...prev.modules, encoderId: null, keysId: null },
        };
      }
      const encId = lastEncoderIdRef.current || "stemma-encoder";
      return {
        ...prev,
        controls: {
          ...prev.controls,
          hasEncoder: true,
          keyCount: prev.controls.keyCount > 0 ? prev.controls.keyCount : 3,
        },
        modules: {
          ...prev.modules,
          encoderId: encId,
          keysId: prev.modules.keysId ?? "kailh-choc-keys",
        },
      };
    });
  };

  const toggleSensors = (checked: boolean) => {
    onChangeDesign((prev) => {
      if (!checked) {
        if (prev.modules.sensorIds.length > 0) {
          lastSensorsRef.current = prev.modules.sensorIds;
        }
        return {
          ...prev,
          modules: { ...prev.modules, sensorIds: [] },
        };
      }
      const nextSensors =
        lastSensorsRef.current.length > 0 ? lastSensorsRef.current : ["bme680"];
      return {
        ...prev,
        modules: { ...prev.modules, sensorIds: nextSensors },
      };
    });
  };

  const toggleAudio = (checked: boolean) => {
    onChangeDesign((prev) => {
      if (!checked) {
        if (prev.modules.audioId) lastAudioIdRef.current = prev.modules.audioId;
        return {
          ...prev,
          modules: { ...prev.modules, audioId: null },
        };
      }
      const nextId = lastAudioIdRef.current || "piezo-buzzer";
      return {
        ...prev,
        modules: { ...prev.modules, audioId: nextId },
      };
    });
  };

  const selectComponentInSlot = (slot: ModuleSlot, comp: CatalogComponent) => {
    if (slot === "display") {
      lastDisplayIdRef.current = comp.id;
      if (comp.id === "thermal-printer-58mm") {
        onChangeDesign((prev) => ({
          ...prev,
          display: { ...prev.display, enabled: false },
          modules: { ...prev.modules, displayId: comp.id },
          features: { ...prev.features, hasThermalPaperSlot: true },
        }));
      } else {
        onChangeDesign((prev) => ({
          ...prev,
          display: {
            ...prev.display,
            enabled: true,
            tech: inferDisplayTech(comp.id),
            resolution: inferResolution(comp.id),
          },
          modules: { ...prev.modules, displayId: comp.id },
        }));
      }
      setOpenModule(null);
      return;
    }

    if (slot === "controls") {
      if (comp.meshPartId === "servo") {
        onChangeDesign((prev) => ({
          ...prev,
          features: {
            ...prev.features,
            hasServoNeedle: !prev.features?.hasServoNeedle,
          },
        }));
        return;
      }
      if (comp.meshPartId === "encoder") {
        lastEncoderIdRef.current = comp.id;
        onChangeDesign((prev) => ({
          ...prev,
          controls: { ...prev.controls, hasEncoder: true },
          modules: { ...prev.modules, encoderId: comp.id },
        }));
      } else {
        onChangeDesign((prev) => {
          const currentlyActive = Boolean(
            prev.modules.keysId && prev.controls.keyCount > 0,
          );
          return {
            ...prev,
            controls: {
              ...prev.controls,
              keyCount: currentlyActive ? 0 : 3,
            },
            modules: {
              ...prev.modules,
              keysId: currentlyActive ? null : comp.id,
            },
          };
        });
      }
      return;
    }

    if (slot === "sensors") {
      onChangeDesign((prev) => {
        const exists = prev.modules.sensorIds.includes(comp.id);
        const nextIds = exists
          ? prev.modules.sensorIds.filter((id) => id !== comp.id)
          : [...prev.modules.sensorIds, comp.id];
        if (nextIds.length > 0) lastSensorsRef.current = nextIds;
        return {
          ...prev,
          modules: { ...prev.modules, sensorIds: nextIds },
        };
      });
      return;
    }

    if (slot === "audio") {
      lastAudioIdRef.current = comp.id;
      onChangeDesign((prev) => ({
        ...prev,
        modules: { ...prev.modules, audioId: comp.id },
      }));
      setOpenModule(null);
    }
  };

  if (compact) {
    return (
      <aside
        aria-label="Precision Dock (Compact)"
        className="instrument flex w-[56px] flex-col items-center gap-3 py-3 px-2 transition-all duration-200 select-none"
      >
        <button
          type="button"
          onClick={onToggleCompact}
          title="Expand Precision Dock"
          aria-label="Expand Precision Dock"
          className="tactile-key flex h-[34px] w-[34px] items-center justify-center rounded-[9px] text-[#232421] cursor-pointer"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <div className="h-[1px] w-7 bg-[rgba(37,38,33,0.12)]" />

        <button
          type="button"
          onClick={onToggleCompact}
          title={`Form: ${FORM_PRESET_DIMS[design.form].label}`}
          className="flex h-[36px] w-[36px] flex-col items-center justify-center rounded-[8px] bg-[#e7e5df]/80 hover:bg-[#e7e5df] transition-colors cursor-pointer"
        >
          <FormSilhouette form={design.form} active />
        </button>

        <button
          type="button"
          onClick={onToggleCompact}
          title={`Finish: ${activeFinishMeta.label}`}
          className="flex h-[30px] w-[30px] items-center justify-center rounded-full ring-1 ring-[#232421]/60 ring-offset-2 ring-offset-[#f6f5f0] cursor-pointer"
          style={{ background: activeFinishMeta.swatchCss }}
        />

        <button
          type="button"
          onClick={onToggleCompact}
          title={`${design.dimensions.width}×${design.dimensions.depth}×${design.dimensions.height} mm`}
          className="mono-num flex flex-col items-center text-[9.5px] leading-tight text-[#62635d] hover:text-[#232421] cursor-pointer"
        >
          <span>
            {design.form === "lantern" ||
            design.form === "gauge" ||
            design.form === "tray"
              ? `Ø${design.dimensions.width}`
              : design.dimensions.width}
          </span>
          <span className="text-[8px] text-[#767770]">MM</span>
        </button>

        <div className="h-[1px] w-7 bg-[rgba(37,38,33,0.12)]" />

        <button
          type="button"
          onClick={onToggleCompact}
          title="Modules"
          className="grid grid-cols-2 gap-1.5 p-1 cursor-pointer"
        >
          {[displayEnabled, controlsEnabled, sensorsEnabled, audioEnabled].map(
            (on, idx) => (
              <span
                key={idx}
                className="h-[6px] w-[6px] rounded-full"
                style={{
                  backgroundColor: on ? "#FA511B" : "rgba(35,36,33,0.18)",
                }}
              />
            ),
          )}
        </button>

        <div className="h-[1px] w-7 bg-[rgba(37,38,33,0.12)]" />

        <button
          type="button"
          onClick={onToggleCompact}
          title={`Exploded view: ${Math.round(explode * 100)}%`}
          className="mono-num text-[9.5px] text-[#62635d] hover:text-[#FA511B] cursor-pointer"
        >
          {Math.round(explode * 100)}%
        </button>
      </aside>
    );
  }

  const moduleRows: Array<{
    slot: ModuleSlot;
    label: string;
    checked: boolean;
    onToggle: (next: boolean) => void;
    activeLabel: string;
    options: CatalogComponent[];
  }> = [
    {
      slot: "display",
      label: "Display",
      checked: displayEnabled,
      onToggle: toggleDisplay,
      activeLabel: activeDisplayName,
      options: displayOptions,
    },
    {
      slot: "controls",
      label: "Controls",
      checked: controlsEnabled,
      onToggle: toggleControls,
      activeLabel: activeControlsName,
      options: controlOptions,
    },
    {
      slot: "sensors",
      label: "Sensors",
      checked: sensorsEnabled,
      onToggle: toggleSensors,
      activeLabel: activeSensorsName,
      options: sensorOptions,
    },
    {
      slot: "audio",
      label: "Audio",
      checked: audioEnabled,
      onToggle: toggleAudio,
      activeLabel: activeAudioName,
      options: audioOptions,
    },
  ];

  const isOptionSelected = (slot: ModuleSlot, id: string): boolean => {
    if (slot === "display") return design.modules.displayId === id;
    if (slot === "controls") {
      if (id === "micro-servo-sg90") {
        return Boolean(design.features?.hasServoNeedle || design.form === "gauge");
      }
      return (
        design.modules.encoderId === id ||
        (design.modules.keysId === id && design.controls.keyCount > 0)
      );
    }
    if (slot === "sensors") return design.modules.sensorIds.includes(id);
    return design.modules.audioId === id;
  };

  const isSignatureForm =
    design.form === "lantern" ||
    design.form === "gauge" ||
    design.form === "tray" ||
    design.form === "wand";

  const signatureDimReadout =
    design.form === "lantern"
      ? `Ø${design.dimensions.width} × ${design.dimensions.height}`
      : design.form === "gauge"
        ? `Ø${design.dimensions.width} × ${design.dimensions.depth}`
        : design.form === "tray"
          ? `Ø${design.dimensions.width} × ${design.dimensions.height}`
          : `${design.dimensions.width} × ${design.dimensions.depth}`;

  return (
    <aside
      aria-label="Precision Dock"
      className="instrument studio-scroll flex max-h-[calc(100vh-116px)] w-[228px] flex-col overflow-y-auto select-none transition-all duration-200"
    >
      {/* Dock header bar */}
      <div className="flex items-center justify-between px-3.5 pt-3 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="h-[6px] w-[6px] rounded-full bg-[#FA511B]" />
          <span className="engraved-label !text-[#232421]">Workbench</span>
        </div>
        <button
          type="button"
          onClick={onToggleCompact}
          title="Collapse to icon strip"
          aria-label="Collapse Precision Dock"
          className="flex h-[24px] w-[24px] items-center justify-center rounded-[6px] text-[#767770] hover:bg-[#e7e5df] hover:text-[#232421] transition-colors cursor-pointer"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 1. FORM */}
      <section className="px-3.5 pb-3 pt-1">
        <div className="flex items-center justify-between mb-2">
          <span className="engraved-label">Form</span>
          <span className="mono-num text-[10px] text-[#62635d]">
            {FORM_PRESET_DIMS[design.form].label}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {FORM_ORDER.map((form) => {
            const active = design.form === form;
            return (
              <button
                key={form}
                type="button"
                onClick={() => handleSelectForm(form)}
                title={FORM_PRESET_DIMS[form].label}
                aria-pressed={active}
                className="relative flex h-[42px] w-[42px] flex-col items-center justify-center rounded-[9px] transition-all cursor-pointer"
                style={{
                  backgroundColor: active ? "#fcfbf8" : "#e7e5df",
                  boxShadow: active
                    ? "inset 0 1px 0 rgba(255,255,255,0.95), 0 1px 2px rgba(35,36,33,0.1)"
                    : "inset 0 1px 2.5px rgba(35,36,33,0.12), 0 1px 0 rgba(255,255,255,0.8)",
                  border: active
                    ? "1px solid rgba(35,36,33,0.18)"
                    : "1px solid transparent",
                }}
              >
                <FormSilhouette form={form} active={active} />
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[3px] h-[3px] w-[18px] rounded-full bg-[#FA511B]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="mx-3.5 h-[1px] bg-[var(--hairline)]" />

      {/* 2. FINISH */}
      <section className="px-3.5 py-3">
        <div className="flex items-center justify-between mb-2.5">
          <span className="engraved-label">Finish</span>
          <span className="mono-num text-[10px] text-[#62635d]">
            {activeFinishMeta.shortLabel}
          </span>
        </div>
        <div className="flex items-center justify-between px-0.5">
          {MATERIAL_ORDER.map((matId) => {
            const meta = MATERIAL_META[matId];
            const active = design.finish === matId;
            return (
              <button
                key={matId}
                type="button"
                onClick={() =>
                  onChangeDesign((prev) => ({ ...prev, finish: matId }))
                }
                title={meta.label}
                aria-label={meta.label}
                aria-pressed={active}
                className="relative flex h-[30px] w-[30px] items-center justify-center rounded-full transition-transform hover:scale-[1.06] cursor-pointer"
                style={{
                  background: meta.swatchCss,
                  boxShadow: active
                    ? "inset 0 1px 1.5px rgba(255,255,255,0.75), 0 0 0 2px #f6f5f0, 0 0 0 3.5px #232421"
                    : "inset 0 1px 1.5px rgba(255,255,255,0.65), inset 0 -1px 2px rgba(35,36,33,0.22), 0 1px 2px rgba(35,36,33,0.14)",
                }}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-[6px] h-[4px] w-[4px] rounded-full bg-[#FA511B]"
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-2.5 text-center mono-num text-[10px] text-[#62635d] truncate">
          {activeFinishMeta.label}
        </div>
      </section>

      <div className="mx-3.5 h-[1px] bg-[var(--hairline)]" />

      {/* 3. DIMENSIONS */}
      <section className="px-3.5 py-3">
        <div className="flex items-center justify-between mb-2">
          <span className="engraved-label">Dimensions</span>
          {isSignatureForm ? (
            <span className="mono-num text-[9.5px] text-[#62635d]">
              {signatureDimReadout}mm
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setDimsLinked((l) => !l)}
              title={
                dimsLinked
                  ? "Proportional lock on — click to edit Depth & Height"
                  : "Depth & Height unlocked — click to lock proportion"
              }
              className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[9.5px] mono-num transition-colors cursor-pointer"
              style={{
                backgroundColor: dimsLinked
                  ? "rgba(35,36,33,0.06)"
                  : "rgba(250,81,27,0.12)",
                color: dimsLinked ? "#62635d" : "#aa3108",
              }}
            >
              {dimsLinked ? (
                <>
                  <Link2 className="h-2.5 w-2.5" />
                  <span>Linked</span>
                </>
              ) : (
                <>
                  <Unlink2 className="h-2.5 w-2.5" />
                  <span>D / H</span>
                </>
              )}
            </button>
          )}
        </div>

        {design.form === "lantern" && (
          <div className="grid grid-cols-2 gap-x-1 gap-y-2">
            <TactileKnob
              label="Diameter"
              value={design.dimensions.width}
              min={68}
              max={100}
              step={1}
              unit="mm"
              defaultValue={78}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: {
                    ...prev.dimensions,
                    width: val,
                    depth: val,
                    radius: Math.round(val / 2),
                  },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "width" : null)}
            />
            <TactileKnob
              label="Height"
              value={design.dimensions.height}
              min={110}
              max={185}
              step={1}
              unit="mm"
              defaultValue={142}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, height: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "height" : null)}
            />
            <TactileKnob
              label="Flutes"
              value={design.features?.fluteCount ?? 32}
              min={16}
              max={48}
              step={4}
              unit="×"
              defaultValue={32}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  features: {
                    ...prev.features,
                    hasFlutedChimney: true,
                    fluteCount: val,
                  },
                }))
              }
            />
            <TactileKnob
              label="Wall"
              value={design.dimensions.wall}
              min={1.8}
              max={4.0}
              step={0.2}
              unit="mm"
              defaultValue={2.4}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, wall: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "wall" : null)}
            />
          </div>
        )}

        {design.form === "gauge" && (
          <div className="grid grid-cols-2 gap-x-1 gap-y-2">
            <TactileKnob
              label="Diameter"
              value={design.dimensions.width}
              min={100}
              max={155}
              step={1}
              unit="mm"
              defaultValue={118}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: {
                    ...prev.dimensions,
                    width: val,
                    height: val,
                    radius: Math.round(val / 2),
                  },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "width" : null)}
            />
            <TactileKnob
              label="Case Depth"
              value={design.dimensions.depth}
              min={36}
              max={50}
              step={1}
              unit="mm"
              defaultValue={36}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, depth: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "depth" : null)}
            />
            <TactileKnob
              label="Stand Tilt"
              value={design.features?.standAngleDeg ?? 12}
              min={0}
              max={18}
              step={1}
              unit="°"
              defaultValue={12}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  features: {
                    ...prev.features,
                    standAngleDeg: val,
                  },
                }))
              }
            />
            <TactileKnob
              label="Wall"
              value={design.dimensions.wall}
              min={1.8}
              max={4.0}
              step={0.2}
              unit="mm"
              defaultValue={2.4}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, wall: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "wall" : null)}
            />
          </div>
        )}

        {design.form === "tray" && (
          <div className="grid grid-cols-2 gap-x-1 gap-y-2">
            <TactileKnob
              label="Diameter"
              value={design.dimensions.width}
              min={96}
              max={150}
              step={1}
              unit="mm"
              defaultValue={116}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: {
                    ...prev.dimensions,
                    width: val,
                    depth: val,
                    radius: Math.round(val / 2),
                  },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "width" : null)}
            />
            <TactileKnob
              label="Height"
              value={design.dimensions.height}
              min={16}
              max={28}
              step={1}
              unit="mm"
              defaultValue={16}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, height: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "height" : null)}
            />
            <TactileKnob
              label="Dish Depth"
              value={design.features?.dishDepthMm ?? 5.6}
              min={2}
              max={6}
              step={0.2}
              unit="mm"
              defaultValue={5.6}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  features: {
                    ...prev.features,
                    hasThermalRing: true,
                    dishDepthMm: val,
                  },
                }))
              }
            />
            <TactileKnob
              label="Wall"
              value={design.dimensions.wall}
              min={1.6}
              max={3.5}
              step={0.2}
              unit="mm"
              defaultValue={2.0}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, wall: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "wall" : null)}
            />
          </div>
        )}

        {design.form === "wand" && (
          <div className="grid grid-cols-2 gap-x-1 gap-y-2">
            <TactileKnob
              label="Length"
              value={design.dimensions.width}
              min={128}
              max={180}
              step={1}
              unit="mm"
              defaultValue={148}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, width: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "width" : null)}
            />
            <TactileKnob
              label="Grip Width"
              value={design.dimensions.depth}
              min={30}
              max={44}
              step={1}
              unit="mm"
              defaultValue={36}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: {
                    ...prev.dimensions,
                    depth: val,
                    radius: Math.min(prev.dimensions.radius, Math.floor(val / 2)),
                  },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "depth" : null)}
            />
            <TactileKnob
              label="Nose Angle"
              value={design.features?.headAngleDeg ?? 11}
              min={0}
              max={18}
              step={1}
              unit="°"
              defaultValue={11}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  features: {
                    ...prev.features,
                    hasOpticalHead: true,
                    headAngleDeg: val,
                  },
                }))
              }
            />
            <TactileKnob
              label="Wall"
              value={design.dimensions.wall}
              min={1.6}
              max={3.5}
              step={0.2}
              unit="mm"
              defaultValue={2.0}
              size={44}
              onChange={(val) =>
                onChangeDesign((prev) => ({
                  ...prev,
                  dimensions: { ...prev.dimensions, wall: val },
                }))
              }
              onDragStateChange={(d) => onActiveDimensionDrag(d ? "wall" : null)}
            />
          </div>
        )}

        {!isSignatureForm && (
          <>
            <div className="grid grid-cols-3 gap-0.5">
              <TactileKnob
                label="Width"
                value={design.dimensions.width}
                min={56}
                max={160}
                step={1}
                unit="mm"
                defaultValue={FORM_PRESET_DIMS[design.form].width}
                size={44}
                onChange={handleWidthChange}
                onDragStateChange={(d) => onActiveDimensionDrag(d ? "width" : null)}
              />
              <TactileKnob
                label="Corner"
                value={design.dimensions.radius}
                min={2}
                max={Math.min(
                  44,
                  Math.floor(
                    Math.min(design.dimensions.width, design.dimensions.depth) / 2,
                  ),
                )}
                step={1}
                unit="mm"
                defaultValue={FORM_PRESET_DIMS[design.form].radius}
                size={44}
                onChange={(val) =>
                  onChangeDesign((prev) => ({
                    ...prev,
                    dimensions: { ...prev.dimensions, radius: val },
                  }))
                }
                onDragStateChange={(d) => onActiveDimensionDrag(d ? "radius" : null)}
              />
              <TactileKnob
                label="Wall"
                value={design.dimensions.wall}
                min={1.6}
                max={4.0}
                step={0.2}
                unit="mm"
                defaultValue={2.4}
                size={44}
                onChange={(val) =>
                  onChangeDesign((prev) => ({
                    ...prev,
                    dimensions: { ...prev.dimensions, wall: val },
                  }))
                }
                onDragStateChange={(d) => onActiveDimensionDrag(d ? "wall" : null)}
              />
            </div>

            {/* Unlocked Depth & Height Steppers */}
            {!dimsLinked && (
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: "depth", label: "Depth", val: design.dimensions.depth },
                    { key: "height", label: "Height", val: design.dimensions.height },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="instrument-well flex flex-col items-center px-1.5 py-1.5"
                  >
                    <span className="engraved-label !text-[8.5px] mb-1">
                      {item.label}
                    </span>
                    <div className="flex w-full items-center justify-between">
                      <button
                        type="button"
                        onClick={() => stepDimension(item.key, -2)}
                        aria-label={`Decrease ${item.label}`}
                        className="tactile-key flex h-[18px] w-[18px] items-center justify-center rounded-[4px] text-[#232421] cursor-pointer"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <span className="mono-num text-[10.5px] text-[#232421]">
                        {item.val}
                        <span className="text-[9px] text-[#767770]">mm</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => stepDimension(item.key, 2)}
                        aria-label={`Increase ${item.label}`}
                        className="tactile-key flex h-[18px] w-[18px] items-center justify-center rounded-[4px] text-[#232421] cursor-pointer"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <div className="mx-3.5 h-[1px] bg-[var(--hairline)]" />

      {/* 4. MODULES */}
      <section className="px-3.5 py-3">
        <span className="engraved-label block mb-2">Modules</span>
        <div className="flex flex-col gap-1.5">
          {moduleRows.map((row) => {
            const isOpen = openModule === row.slot;
            return (
              <div
                key={row.slot}
                className="rounded-[9px] transition-colors"
                style={{
                  backgroundColor: isOpen ? "#fcfbf8" : "transparent",
                  border: isOpen
                    ? "1px solid rgba(35,36,33,0.12)"
                    : "1px solid transparent",
                }}
              >
                <div className="flex items-center justify-between gap-2 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenModule((cur) => (cur === row.slot ? null : row.slot))
                    }
                    className="flex min-w-0 flex-1 flex-col items-start text-left group cursor-pointer"
                  >
                    <div className="flex items-center gap-1">
                      <span className="text-[11.5px] font-medium text-[#232421] group-hover:text-[#FA511B] transition-colors">
                        {row.label}
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 text-[#767770] transition-transform ${
                          isOpen ? "rotate-180 text-[#FA511B]" : ""
                        }`}
                      />
                    </div>
                    <span className="mono-num w-full truncate text-[9.5px] text-[#767770]">
                      {row.activeLabel}
                    </span>
                  </button>
                  <TactileSwitch
                    checked={row.checked}
                    onChange={row.onToggle}
                    label={`Toggle ${row.label}`}
                  />
                </div>

                {/* Inline component swap popover */}
                {isOpen && (
                  <div className="border-t border-[rgba(35,36,33,0.08)] p-1.5 flex flex-col gap-1">
                    {row.options.map((opt) => {
                      const selected = isOptionSelected(row.slot, opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => selectComponentInSlot(row.slot, opt)}
                          className="flex items-center justify-between gap-1.5 rounded-[6px] px-2 py-1.5 text-left transition-colors cursor-pointer"
                          style={{
                            backgroundColor: selected
                              ? "rgba(250, 81, 27, 0.08)"
                              : "transparent",
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10.5px] font-medium text-[#232421]">
                              {opt.shortName}
                            </div>
                            <div className="mono-num text-[9px] text-[#767770]">
                              ${opt.priceUsd.toFixed(2)} ·{" "}
                              {opt.solderJoints === 0
                                ? "0 solder"
                                : `${opt.solderJoints} joints`}
                            </div>
                          </div>
                          {selected && (
                            <Check className="h-3 w-3 shrink-0 text-[#FA511B]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="mx-3.5 h-[1px] bg-[var(--hairline)]" />

      {/* 5. ASSEMBLY */}
      <section className="px-3.5 py-3">
        <span className="engraved-label block mb-2">Assembly</span>
        <ExplodeFader value={explode} onChange={onExplodeChange} />
      </section>
    </aside>
  );
}
