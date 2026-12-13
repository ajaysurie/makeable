"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import type {
  CameraPresetId,
  CatalogComponent,
  DeviceDesign,
  DeviceSimulationState,
} from "@/types/hardware";
import {
  createEnclosureMaterial,
  createPrintFilamentMaterial,
  getPcbTextures,
  getPeiPlateTextures,
  getRadialBrushedAluminumTextures,
} from "@/lib/cad/materials";
import { drawDeviceDisplay } from "@/lib/cad/displayCanvas";
import {
  createHollowShellGeometry,
  createRoundedRectShape,
  createSeamGasketGeometry,
  getEnclosureSplitMetrics,
  MM_TO_WORLD,
} from "@/lib/cad/enclosureGeometry";
import { isNonBoxForm } from "@/lib/cad/nonBoxGeometry";
import { NonBoxModels } from "@/components/studio/NonBoxModels";

export type MeshPartId = CatalogComponent["meshPartId"];
export type DimensionDragKey = "width" | "depth" | "height" | "radius" | "wall" | null;

export interface HardwareModelProps {
  design: DeviceDesign;
  sim: DeviceSimulationState;
  explode: number;
  cameraPreset: CameraPresetId;
  printBedMode: boolean;
  hoveredPart: MeshPartId | null;
  selectedPart: MeshPartId | null;
  activeDimensionDrag?: DimensionDragKey;
  partLabels?: Partial<Record<MeshPartId, { name: string; priceUsd?: number }>>;
  onHoverPart?: (part: MeshPartId | null) => void;
  onSelectPart?: (part: MeshPartId | null) => void;
  onTurnEncoder?: (deltaSteps: number) => void;
  onPressKey?: (keyIndex: number) => void;
  onSimPatch?: (patch: Partial<DeviceSimulationState>) => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
}

interface LayoutSpec {
  w: number;
  d: number;
  bottomH: number;
  topH: number;
  seamMm: number;
  deskTiltRad: number;
  deskExtraRearMm: number;
  display: { x: number; z: number; w: number; d: number } | null;
  encoder: { x: number; z: number; radius: number; height: number } | null;
  keys: Array<{ x: number; z: number; w: number; d: number; index: number }>;
  led: { x: number; z: number };
  speakerSlots: { x: number; z: number; count: number } | null;
  badge: { x: number; z: number };
  thermalSlot: { x: number; z: number; width: number } | null;
  nfcPad: { x: number; z: number; radius: number } | null;
  ambientMatrix: { x: number; z: number; w: number; d: number } | null;
  antenna: { x: number; z: number } | null;
  cornerInsetX: number;
  cornerInsetZ: number;
  pcbW: number;
  pcbD: number;
  batteryW: number;
  batteryD: number;
}

const DEFAULT_PART_NAMES: Record<MeshPartId, string> = {
  mcu: "MCU & MAIN PCB",
  display: "DISPLAY MODULE",
  encoder: "KNURLED ENCODER",
  keys: "TACTILE KEYCAPS",
  sensor: "SENSOR ARRAY",
  audio: "MICRO SPEAKER",
  battery: "LIPO BATTERY",
  inserts: "M2.5 BRASS INSERTS",
  magnets: "N52 MAGNETS",
  switch: "LOW-PROFILE SWITCHES",
  servo: "SG90 MICRO SERVO",
  optics: "TOF OPTICAL HEAD",
  "light-ring": "ANNULAR LIGHT RING",
};

function computeDeviceLayout(design: DeviceDesign): LayoutSpec {
  const m = getEnclosureSplitMetrics(design);
  const w = m.effectiveWidth;
  const d = m.effectiveDepth;
  const wall = design.dimensions.wall;

  const hasDisp = design.display.enabled;
  const hasEnc = design.controls.hasEncoder;
  const keyCount = design.controls.keyCount;
  const hasRightControls = hasEnc || keyCount > 0;
  const hasThermal = Boolean(design.features?.hasThermalPaperSlot);
  const hasNfcPad = Boolean(design.features?.hasNfcLandingPad) && !hasDisp;
  const hasAmbient = Boolean(design.features?.hasAmbientLightMatrix) && !hasDisp;
  const hasAntenna = Boolean(design.features?.hasAntenna);
  const hasPrimaryFaceFeature = hasDisp || hasNfcPad || hasAmbient;

  let display: LayoutSpec["display"] = null;
  let encoder: LayoutSpec["encoder"] = null;
  const keys: LayoutSpec["keys"] = [];
  let led = { x: -w * 0.36, z: -d * 0.36 };
  let badge = { x: -w * 0.3, z: d * 0.39 };
  let speakerSlots: LayoutSpec["speakerSlots"] = design.modules.audioId
    ? { x: w * 0.25, z: -d * 0.37, count: 6 }
    : null;
  let thermalSlot: LayoutSpec["thermalSlot"] = null;
  let nfcPad: LayoutSpec["nfcPad"] = null;
  let ambientMatrix: LayoutSpec["ambientMatrix"] = null;
  let antenna: LayoutSpec["antenna"] = null;

  if (design.form === "dial") {
    const r = w * 0.5;
    if (hasDisp) {
      const dw = r * 1.12;
      const dd = r * (hasEnc ? 0.72 : 1.05);
      display = { x: 0, z: hasEnc ? -r * 0.22 : 0, w: dw, d: dd };
    } else if (hasNfcPad) {
      nfcPad = {
        x: 0,
        z: hasEnc ? -r * 0.24 : 0,
        radius: hasEnc ? Math.min(18, r * 0.42) : Math.min(26, r * 0.6),
      };
    } else if (hasAmbient) {
      ambientMatrix = {
        x: 0,
        z: hasEnc ? -r * 0.22 : 0,
        w: r * 1.08,
        d: r * (hasEnc ? 0.68 : 1.0),
      };
    }
    if (hasEnc) {
      encoder = {
        x: 0,
        z: hasPrimaryFaceFeature ? r * 0.42 : 0,
        radius: hasPrimaryFaceFeature ? Math.min(12, r * 0.28) : Math.min(18, r * 0.44),
        height: 9.5,
      };
    }
    if (keyCount > 0) {
      const kw = 11.5;
      const pitch = 14.2;
      for (let i = 0; i < keyCount; i++) {
        const offset = (i - (keyCount - 1) * 0.5) * pitch;
        keys.push({
          x: hasEnc ? offset * 1.15 : offset,
          z: r * 0.52,
          w: kw,
          d: 9.5,
          index: i,
        });
      }
    }
    if (hasThermal) {
      thermalSlot = {
        x: 0,
        z: -r * 0.44,
        width: Math.min(58, w * 0.62),
      };
    }
    if (hasAntenna) {
      antenna = { x: -r * 0.54, z: -r * 0.54 };
    }
    led = { x: 0, z: -r * 0.74 };
    badge = { x: 0, z: r * 0.76 };
    speakerSlots = design.modules.audioId
      ? { x: 0, z: -r * 0.62, count: 5 }
      : null;
  } else if (design.form === "tile") {
    if (hasDisp) {
      display = {
        x: 0,
        z: keyCount > 0 || hasEnc ? -d * 0.1 : 0,
        w: w - wall * 2 - 11,
        d: d - wall * 2 - (keyCount > 0 || hasEnc ? 24 : 14),
      };
    } else if (hasNfcPad) {
      nfcPad = {
        x: 0,
        z: keyCount > 0 || hasEnc ? -d * 0.1 : 0,
        radius: Math.min(26, Math.min(w, d) * 0.28),
      };
    } else if (hasAmbient) {
      ambientMatrix = {
        x: 0,
        z: keyCount > 0 || hasEnc ? -d * 0.1 : 0,
        w: w - wall * 2 - 16,
        d: d - wall * 2 - (keyCount > 0 || hasEnc ? 28 : 18),
      };
    }
    if (hasEnc) {
      encoder = {
        x: keyCount > 0 ? -w * 0.22 : 0,
        z: d * 0.34,
        radius: 8.5,
        height: 6.2,
      };
    }
    if (keyCount > 0) {
      const kw = Math.min(15, (w - 28) / Math.max(2, keyCount) - 3);
      const pitch = kw + 3.6;
      const baseX = hasEnc ? w * 0.14 : 0;
      for (let i = 0; i < keyCount; i++) {
        keys.push({
          x: baseX + (i - (keyCount - 1) * 0.5) * pitch,
          z: d * 0.34,
          w: kw,
          d: 10.5,
          index: i,
        });
      }
    }
    if (hasThermal) {
      thermalSlot = {
        x: 0,
        z: -d * 0.34,
        width: Math.min(58, w - wall * 2 - 14),
      };
    }
    if (hasAntenna) {
      antenna = { x: -w * 0.36, z: -d * 0.38 };
    }
    led = { x: w * 0.38, z: -d * 0.41 };
    badge = { x: -w * 0.28, z: -d * 0.41 };
    speakerSlots = design.modules.audioId
      ? { x: w * 0.24, z: d * 0.41, count: 5 }
      : null;
  } else {
    // "field" and "desk": iconic landscape Dieter Rams / Teenage Engineering composition
    const innerW = w - wall * 2 - 7;
    const innerD = d - wall * 2 - 7;

    if (hasDisp) {
      if (hasRightControls) {
        const dispW = innerW * 0.57;
        const dispD = innerD * 0.76;
        display = {
          x: -innerW * 0.21,
          z: 0,
          w: dispW,
          d: dispD,
        };
      } else {
        display = {
          x: 0,
          z: 0,
          w: innerW * 0.86,
          d: innerD * 0.78,
        };
      }
    } else if (hasNfcPad) {
      const padRadius = hasRightControls
        ? Math.min(23, innerW * 0.27, innerD * 0.4)
        : Math.min(26, innerW * 0.34, innerD * 0.42);
      nfcPad = {
        x: hasRightControls ? -innerW * 0.21 : 0,
        z: 0,
        radius: padRadius,
      };
    } else if (hasAmbient) {
      ambientMatrix = hasRightControls
        ? {
            x: -innerW * 0.21,
            z: 0,
            w: innerW * 0.56,
            d: innerD * 0.76,
          }
        : {
            x: 0,
            z: 0,
            w: innerW * 0.82,
            d: innerD * 0.76,
          };
    }

    const rightCenterX = hasPrimaryFaceFeature ? innerW * 0.31 : 0;
    const rightSpanW = hasPrimaryFaceFeature ? innerW * 0.34 : innerW * 0.78;

    if (hasThermal) {
      thermalSlot = {
        x: hasPrimaryFaceFeature && hasRightControls ? -innerW * 0.12 : 0,
        z: hasPrimaryFaceFeature ? -d * 0.38 : -innerD * 0.22,
        width: Math.min(58, innerW * 0.74),
      };
    }

    if (hasEnc) {
      const knobR = Math.max(
        8.2,
        Math.min(13.2, rightSpanW * 0.36, innerD * 0.24),
      );
      encoder = {
        x: rightCenterX,
        z: keyCount > 0 ? -innerD * 0.18 : hasThermal && !hasPrimaryFaceFeature ? innerD * 0.2 : 0,
        radius: knobR,
        height: 9.8,
      };
    }

    if (keyCount > 0) {
      const zCenter = hasEnc
        ? innerD * 0.26
        : hasThermal && !hasPrimaryFaceFeature
          ? innerD * 0.24
          : 0;
      if (keyCount === 4) {
        // 2x2 neat tactile matrix
        const kw = Math.min(12.2, rightSpanW * 0.42);
        const kd = Math.min(10.8, innerD * 0.2);
        const gx = kw + 2.8;
        const gz = kd + 2.8;
        for (let i = 0; i < 4; i++) {
          const col = i % 2;
          const row = Math.floor(i / 2);
          keys.push({
            x: rightCenterX + (col - 0.5) * gx,
            z: zCenter + (row - 0.5) * gz,
            w: kw,
            d: kd,
            index: i,
          });
        }
      } else {
        // 1 or 3 crisp horizontal keys
        const kw =
          keyCount === 1
            ? Math.min(18, rightSpanW * 0.56)
            : Math.min(11.4, (rightSpanW - 5) / 3);
        const kd = keyCount === 1 ? 13.0 : 11.4;
        const pitch = kw + 2.6;
        for (let i = 0; i < keyCount; i++) {
          keys.push({
            x: rightCenterX + (i - (keyCount - 1) * 0.5) * pitch,
            z: zCenter,
            w: kw,
            d: kd,
            index: i,
          });
        }
      }
    }

    if (hasAntenna) {
      antenna = {
        x: -w * 0.36,
        z: -d * 0.36,
      };
    }

    led = {
      x: hasAntenna
        ? -innerW * 0.2
        : hasPrimaryFaceFeature
          ? -innerW * 0.46
          : -innerW * 0.4,
      z: -innerD * 0.45,
    };
    badge = {
      x: -innerW * 0.3,
      z: innerD * 0.46,
    };
    speakerSlots = design.modules.audioId
      ? { x: rightCenterX, z: -innerD * 0.45, count: 6 }
      : null;
  }

  const cornerInset = Math.max(5.5, Math.min(9, wall + 4.2));
  const pcbMargin = wall + 3.2;
  const dialInscribe = design.form === "dial" ? 0.63 : 1;

  return {
    w,
    d,
    bottomH: m.bottomH,
    topH: m.topH,
    seamMm: m.seamMm,
    deskTiltRad: m.deskTiltRad,
    deskExtraRearMm: m.deskExtraRearMm,
    display,
    encoder,
    keys,
    led,
    speakerSlots,
    badge,
    thermalSlot,
    nfcPad,
    ambientMatrix,
    antenna,
    cornerInsetX: (w * 0.5 - cornerInset) * dialInscribe,
    cornerInsetZ: (d * 0.5 - cornerInset) * dialInscribe,
    pcbW: Math.max(24, (w - pcbMargin * 2) * dialInscribe),
    pcbD: Math.max(24, (d - pcbMargin * 2) * dialInscribe),
    batteryW: Math.max(18, (w - pcbMargin * 2) * 0.58 * dialInscribe),
    batteryD: Math.max(16, (d - pcbMargin * 2) * 0.56 * dialInscribe),
  };
}

/** Computes exact Y height (mm) on the top faceplate plane for a given local Z (mm) */
function getTopSurfaceYMm(layout: LayoutSpec, zMm: number): number {
  const baseTop = layout.bottomH + layout.seamMm + layout.topH;
  if (layout.deskExtraRearMm <= 0.01) return baseTop;
  const t = Math.max(0, Math.min(1, (layout.d * 0.5 - zMm) / layout.d));
  return baseTop + t * layout.deskExtraRearMm;
}

/** Procedural softly-rounded 72-flute knurled cylinder with CNC crown chamfer */
function createKnurledKnobGeometry(
  radiusMm: number,
  heightMm: number,
): THREE.BufferGeometry {
  const flutes = 72;
  const pts = flutes * 3;
  const shape = new THREE.Shape();

  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const fluteDepth = radiusMm * 0.018;
    const r =
      radiusMm -
      fluteDepth * 0.5 +
      Math.cos(a * flutes) * fluteDepth * 0.5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(2, heightMm - 1.9),
    bevelEnabled: true,
    bevelThickness: 0.95,
    bevelSize: 0.85,
    bevelSegments: 5,
    curveSegments: 1,
  });

  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Procedural beveled low-profile keycap geometry */
function createKeycapGeometry(wMm: number, dMm: number, hMm: number): THREE.BufferGeometry {
  const shape = createRoundedRectShape(wMm, dMm, Math.min(2.4, Math.min(wMm, dMm) * 0.22));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1.2, hMm - 1.1),
    bevelEnabled: true,
    bevelThickness: 0.65,
    bevelSize: 0.6,
    bevelOffset: -0.6,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tiny crisp engraved silkscreen texture for the top bezel badge */
function createBadgeTexture(text: string, isDarkShell: boolean): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 56;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = isDarkShell ? "rgba(235, 232, 224, 0.78)" : "rgba(52, 54, 48, 0.62)";
  ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textBaseline = "middle";
  ctx.fillText(text.slice(0, 28).toUpperCase(), 8, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Instanced 0603 SMD passives across the FR4 PCB */
function SmdPassives({
  pcbW,
  pcbD,
}: {
  pcbW: number;
  pcbD: number;
}) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);

  const placements = useMemo(() => {
    const items: Array<{ x: number; z: number; rotY: number }> = [];
    const cols = 6;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Keep center clear for MCU shield can
        const nx = -0.38 + (c / (cols - 1)) * 0.76;
        const nz = -0.36 + (r / (rows - 1)) * 0.72;
        if (Math.abs(nx + 0.08) < 0.22 && Math.abs(nz) < 0.22) continue;
        items.push({
          x: nx * pcbW * MM_TO_WORLD,
          z: nz * pcbD * MM_TO_WORLD,
          rotY: (r + c) % 2 === 0 ? 0 : Math.PI / 2,
        });
      }
    }
    return items;
  }, [pcbW, pcbD]);

  useEffect(() => {
    const body = bodyRef.current;
    const cap = capRef.current;
    if (!body || !cap) return;
    const dummy = new THREE.Object3D();

    placements.forEach((p, idx) => {
      dummy.position.set(p.x, 0.004, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      body.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(1.22, 0.92, 1.02);
      dummy.updateMatrix();
      cap.setMatrixAt(idx, dummy.matrix);
    });
    body.instanceMatrix.needsUpdate = true;
    cap.instanceMatrix.needsUpdate = true;
  }, [placements]);

  return (
    <group>
      <instancedMesh
        ref={capRef}
        args={[undefined, undefined, placements.length]}
        castShadow
      >
        <boxGeometry args={[0.016, 0.006, 0.008]} />
        <meshStandardMaterial color="#D4D8DA" metalness={0.9} roughness={0.22} />
      </instancedMesh>
      <instancedMesh
        ref={bodyRef}
        args={[undefined, undefined, placements.length]}
        castShadow
      >
        <boxGeometry args={[0.011, 0.0065, 0.0085]} />
        <meshStandardMaterial color="#6A482B" metalness={0.05} roughness={0.55} />
      </instancedMesh>
    </group>
  );
}

/** Live architectural CAD dimension callouts while dragging Width / Corner / Wall sliders */
function LiveDimensionCallout({
  layout,
  design,
  activeDrag,
}: {
  layout: LayoutSpec;
  design: DeviceDesign;
  activeDrag: DimensionDragKey;
}) {
  if (!activeDrag) return null;

  const w = layout.w * MM_TO_WORLD;
  const d = layout.d * MM_TO_WORLD;
  const h = (layout.bottomH + layout.seamMm + layout.topH + layout.deskExtraRearMm * 0.5) * MM_TO_WORLD;
  const yFloor = 0.012;
  const ext = 0.14;

  let p1: [number, number, number] = [-w * 0.5, yFloor, d * 0.5 + ext];
  let p2: [number, number, number] = [w * 0.5, yFloor, d * 0.5 + ext];
  let tickA1: [number, number, number] = [-w * 0.5, yFloor, d * 0.5 + 0.02];
  let tickA2: [number, number, number] = [-w * 0.5, yFloor, d * 0.5 + ext + 0.03];
  let tickB1: [number, number, number] = [w * 0.5, yFloor, d * 0.5 + 0.02];
  let tickB2: [number, number, number] = [w * 0.5, yFloor, d * 0.5 + ext + 0.03];
  let labelPos: [number, number, number] = [0, yFloor + 0.02, d * 0.5 + ext + 0.06];
  let labelText = `${design.dimensions.width.toFixed(1)} MM`;

  if (activeDrag === "depth") {
    p1 = [w * 0.5 + ext, yFloor, -d * 0.5];
    p2 = [w * 0.5 + ext, yFloor, d * 0.5];
    tickA1 = [w * 0.5 + 0.02, yFloor, -d * 0.5];
    tickA2 = [w * 0.5 + ext + 0.03, yFloor, -d * 0.5];
    tickB1 = [w * 0.5 + 0.02, yFloor, d * 0.5];
    tickB2 = [w * 0.5 + ext + 0.03, yFloor, d * 0.5];
    labelPos = [w * 0.5 + ext + 0.08, yFloor + 0.02, 0];
    labelText = `${design.dimensions.depth.toFixed(1)} MM`;
  } else if (activeDrag === "height") {
    p1 = [w * 0.5 + ext, 0, d * 0.5];
    p2 = [w * 0.5 + ext, h, d * 0.5];
    tickA1 = [w * 0.5 + 0.02, 0, d * 0.5];
    tickA2 = [w * 0.5 + ext + 0.03, 0, d * 0.5];
    tickB1 = [w * 0.5 + 0.02, h, d * 0.5];
    tickB2 = [w * 0.5 + ext + 0.03, h, d * 0.5];
    labelPos = [w * 0.5 + ext + 0.08, h * 0.5, d * 0.5];
    labelText = `H ${design.dimensions.height.toFixed(1)} MM`;
  } else if (activeDrag === "radius") {
    const r = Math.min(design.dimensions.radius, layout.w * 0.45) * MM_TO_WORLD;
    p1 = [w * 0.5 - r, h + 0.02, d * 0.5 - r];
    p2 = [w * 0.5, h + 0.02, d * 0.5];
    tickA1 = p1;
    tickA2 = p1;
    tickB1 = p2;
    tickB2 = p2;
    labelPos = [w * 0.5 + 0.08, h + 0.06, d * 0.5 + 0.06];
    labelText = `R ${design.dimensions.radius.toFixed(1)} MM`;
  } else if (activeDrag === "wall") {
    const wallW = design.dimensions.wall * MM_TO_WORLD;
    p1 = [-w * 0.5, h + 0.025, 0];
    p2 = [-w * 0.5 + wallW, h + 0.025, 0];
    tickA1 = [-w * 0.5, h + 0.01, -0.04];
    tickA2 = [-w * 0.5, h + 0.01, 0.04];
    tickB1 = [-w * 0.5 + wallW, h + 0.01, -0.04];
    tickB2 = [-w * 0.5 + wallW, h + 0.01, 0.04];
    labelPos = [-w * 0.5 - 0.1, h + 0.07, 0];
    labelText = `WALL ${design.dimensions.wall.toFixed(1)} MM`;
  }

  return (
    <group>
      <Line points={[p1, p2]} color="#FA511B" lineWidth={1.6} />
      <Line points={[tickA1, tickA2]} color="#62635D" lineWidth={1} />
      <Line points={[tickB1, tickB2]} color="#62635D" lineWidth={1} />
      <Html position={labelPos} center distanceFactor={2.6} zIndexRange={[20, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#FA511B]/35 bg-[#FCFBF8]/95 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#232421] shadow-sm">
          {labelText}
        </div>
      </Html>
    </group>
  );
}

export function HardwareModel(props: HardwareModelProps) {
  if (isNonBoxForm(props.design.form)) {
    return (
      <NonBoxModels
        design={props.design}
        sim={props.sim}
        explode={props.explode}
        cameraPreset={props.cameraPreset}
        printBedMode={props.printBedMode}
        hoveredPart={props.hoveredPart}
        selectedPart={props.selectedPart}
        partLabels={props.partLabels}
        onHoverPart={props.onHoverPart}
        onSelectPart={props.onSelectPart}
        onSimPatch={props.onSimPatch}
        onInteractionStart={props.onInteractionStart}
        onInteractionEnd={props.onInteractionEnd}
      />
    );
  }
  return <ClassicBoxHardwareModel {...props} />;
}

function ClassicBoxHardwareModel({
  design,
  sim,
  explode,
  cameraPreset,
  printBedMode,
  hoveredPart,
  selectedPart,
  activeDimensionDrag = null,
  partLabels,
  onHoverPart,
  onSelectPart,
  onTurnEncoder,
  onPressKey,
  onInteractionStart,
  onInteractionEnd,
}: HardwareModelProps) {
  const layout = useMemo(() => computeDeviceLayout(design), [design]);

  // Procedural hollow shell geometries with real apertures & corner screw bosses
  const bottomShellGeo = useMemo(
    () => createHollowShellGeometry(design, "bottom"),
    [
      design.form,
      design.finish,
      design.dimensions.width,
      design.dimensions.depth,
      design.dimensions.height,
      design.dimensions.radius,
      design.dimensions.wall,
    ],
  );

  const topShellGeo = useMemo(
    () =>
      createHollowShellGeometry(design, "top", {
        display: layout.display,
        encoder: layout.encoder,
        keys: layout.keys,
      }),
    [
      design.form,
      design.finish,
      design.dimensions.width,
      design.dimensions.depth,
      design.dimensions.height,
      design.dimensions.radius,
      design.dimensions.wall,
      design.display.enabled,
      design.controls.hasEncoder,
      design.controls.keyCount,
      layout.display,
      layout.encoder,
      layout.keys,
    ],
  );

  const seamGasketGeo = useMemo(() => {
    const m = getEnclosureSplitMetrics(design);
    return createSeamGasketGeometry(
      m.effectiveWidth,
      m.effectiveDepth,
      m.effectiveRadius,
      design.dimensions.wall,
    );
  }, [
    design.form,
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.radius,
    design.dimensions.wall,
  ]);

  useEffect(() => {
    return () => {
      bottomShellGeo.dispose();
    };
  }, [bottomShellGeo]);

  useEffect(() => {
    return () => {
      topShellGeo.dispose();
    };
  }, [topShellGeo]);

  useEffect(() => {
    return () => {
      seamGasketGeo.dispose();
    };
  }, [seamGasketGeo]);

  // Enclosure material matching finish (+ opaque matte filament material for Print Bed Mode)
  const enclosureMaterial = useMemo(
    () => createEnclosureMaterial(design.finish),
    [design.finish],
  );
  const printFilamentMaterial = useMemo(() => createPrintFilamentMaterial(), []);
  const radialAluminumTex = useMemo(() => getRadialBrushedAluminumTextures(), []);

  useEffect(() => {
    return () => {
      enclosureMaterial.dispose();
    };
  }, [enclosureMaterial]);

  useEffect(() => {
    return () => {
      printFilamentMaterial.dispose();
    };
  }, [printFilamentMaterial]);

  // Procedural knurled encoder knob geometry
  const knobGeo = useMemo(() => {
    if (!layout.encoder) return null;
    return createKnurledKnobGeometry(layout.encoder.radius, layout.encoder.height);
  }, [layout.encoder]);

  useEffect(() => {
    return () => {
      knobGeo?.dispose();
    };
  }, [knobGeo]);

  // Procedural concave keycap geometry
  const keycapGeo = useMemo(() => {
    const first = layout.keys[0];
    if (!first) return null;
    return createKeycapGeometry(first.w, first.d, 4.6);
  }, [layout.keys]);

  useEffect(() => {
    return () => {
      keycapGeo?.dispose();
    };
  }, [keycapGeo]);

  const kidBumperGeo = useMemo(() => {
    if (!design.features?.hasKidBumper) return null;
    const m = getEnclosureSplitMetrics(design);
    const outer = createRoundedRectShape(
      m.effectiveWidth + 5.6,
      m.effectiveDepth + 5.6,
      m.effectiveRadius + 2.6,
    );
    const innerShape = createRoundedRectShape(
      Math.max(6, m.effectiveWidth - 0.6),
      Math.max(6, m.effectiveDepth - 0.6),
      Math.max(0.8, m.effectiveRadius - 0.3),
    );
    outer.holes.push(new THREE.Path(innerShape.getPoints(36)));
    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: Math.max(4.5, m.bottomH * 0.72),
      bevelEnabled: true,
      bevelThickness: 1.4,
      bevelSize: 1.2,
      bevelSegments: 3,
      curveSegments: 28,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      geo.translate(0, -geo.boundingBox.min.y, 0);
    }
    geo.computeVertexNormals();
    return geo;
  }, [
    design.features?.hasKidBumper,
    design.form,
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.height,
    design.dimensions.radius,
    design.dimensions.wall,
  ]);

  useEffect(() => {
    return () => {
      kidBumperGeo?.dispose();
    };
  }, [kidBumperGeo]);

  // Engraved silkscreen badge texture
  const badgeTexture = useMemo(
    () =>
      createBadgeTexture(
        design.silkscreenTop || design.code,
        design.finish === "walnut",
      ),
    [design.silkscreenTop, design.code, design.finish],
  );

  useEffect(() => {
    return () => {
      badgeTexture?.dispose();
    };
  }, [badgeTexture]);

  // Live 2D display canvas & CanvasTexture
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayTexture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 360;
    displayCanvasRef.current = canvas;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      displayTexture?.dispose();
    };
  }, [displayTexture]);

  // Keep latest design & sim in refs for smooth 24fps canvas updates inside useFrame
  const latestDesignRef = useRef(design);
  const latestSimRef = useRef(sim);
  latestDesignRef.current = design;
  latestSimRef.current = sim;

  const lastDrawTimeRef = useRef(-1);
  const lastStateKeyRef = useRef("");

  // Shared PCB & PEI textures
  const pcbTextures = useMemo(() => getPcbTextures(), []);
  const peiTextures = useMemo(() => getPeiPlateTextures(), []);

  // Layer refs for smooth lerped assembly explosion & print-bed choreography
  const bottomGroupRef = useRef<THREE.Group>(null);
  const batteryGroupRef = useRef<THREE.Group>(null);
  const pcbGroupRef = useRef<THREE.Group>(null);
  const switchGroupRef = useRef<THREE.Group>(null);
  const displayGroupRef = useRef<THREE.Group>(null);
  const topShellGroupRef = useRef<THREE.Group>(null);
  const controlsGroupRef = useRef<THREE.Group>(null);
  const encoderCapRef = useRef<THREE.Group>(null);

  const explodeCurRef = useRef(explode);
  const keyPressDepthRef = useRef<number[]>([0, 0, 0, 0]);
  const knobAngleRef = useRef(sim.encoderSteps * ((Math.PI * 2) / 24));
  const paperAdvanceRef = useRef(0);
  const [ticketCount, setTicketCount] = useState(0);
  const [draggingKnob, setDraggingKnob] = useState(false);

  // Sync external encoderSteps changes smoothly
  const targetKnobAngle = sim.encoderSteps * ((Math.PI * 2) / 24);

  // Interactive knob pointer drag
  const handleKnobPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setDraggingKnob(true);
    onInteractionStart?.();
    if (typeof document !== "undefined") {
      document.body.style.cursor = "grabbing";
    }

    let lastX = e.clientX;
    let lastY = e.clientY;
    let accumPx = 0;
    const pxPerDetent = 14;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      const dy = lastY - ev.clientY;
      lastX = ev.clientX;
      lastY = ev.clientY;

      accumPx += dx + dy * 0.45;
      const steps = Math.trunc(accumPx / pxPerDetent);
      if (steps !== 0) {
        accumPx -= steps * pxPerDetent;
        onTurnEncoder?.(steps);
      }
    };

    const onUp = () => {
      setDraggingKnob(false);
      onInteractionEnd?.();
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Interactive tactile key depression
  const handleKeyDown = (e: ThreeEvent<PointerEvent>, idx: number) => {
    e.stopPropagation();
    keyPressDepthRef.current[idx] = 1.2 * MM_TO_WORLD;
    if (design.features?.hasThermalPaperSlot) {
      paperAdvanceRef.current = 1;
      setTicketCount((c) => c + 1);
    }
    onPressKey?.(idx);
    onSelectPart?.("keys");
  };

  // Highlight helper for bidirectional BOM selection
  const isPartHighlighted = (part: MeshPartId): boolean =>
    hoveredPart === part || selectedPart === part;

  const partEmissive = (part: MeshPartId): string =>
    isPartHighlighted(part) ? "#FA511B" : "#000000";

  const partEmissiveIntensity = (part: MeshPartId): number =>
    selectedPart === part ? 0.34 : hoveredPart === part ? 0.22 : 0;

  const makeHoverProps = (part: MeshPartId) => ({
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHoverPart?.(part);
      if (typeof document !== "undefined" && !draggingKnob) {
        document.body.style.cursor = part === "encoder" ? "grab" : "pointer";
      }
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (hoveredPart === part) {
        onHoverPart?.(null);
      }
      if (typeof document !== "undefined" && !draggingKnob) {
        document.body.style.cursor = "auto";
      }
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelectPart?.(part);
    },
  });

  // Main animation loop: smooth explode lerp, print-bed slide, knob spring, keycap return, live screen draw
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpAlpha = 1 - Math.exp(-dt * 9.5);

    // 1. Live display canvas redraw (immediately on state change, or ~24fps when running)
    if (displayCanvasRef.current && displayTexture && latestDesignRef.current.display.enabled) {
      const s = latestSimRef.current;
      const d = latestDesignRef.current;
      const stateKey = `${d.id}:${d.display.tech}:${d.display.theme}:${d.display.headline}:${d.display.subline}:${s.encoderSteps}:${s.timerMinutes}:${s.isRunning}:${s.completedCount}:${s.activePage}:${s.activeKeyIndex}`;
      const elapsed = state.clock.getElapsedTime();
      const shouldRedraw =
        stateKey !== lastStateKeyRef.current ||
        elapsed - lastDrawTimeRef.current >= (s.isRunning ? 0.042 : 0.14);

      if (shouldRedraw) {
        const ctx = displayCanvasRef.current.getContext("2d");
        if (ctx) {
          drawDeviceDisplay(ctx, 512, 360, d, s, elapsed);
          displayTexture.needsUpdate = true;
          lastDrawTimeRef.current = elapsed;
          lastStateKeyRef.current = stateKey;
        }
      }
    }

    // 2. Smooth vertical explosion with staggered lead
    explodeCurRef.current = THREE.MathUtils.lerp(
      explodeCurRef.current,
      printBedMode ? 0 : explode,
      lerpAlpha,
    );
    const ex = explodeCurRef.current;

    // Foot clearance above Y=0 table floor
    const footH = design.form === "tile" ? 0.004 : 0.014;
    const bottomY = printBedMode ? 0.004 : footH;
    const printSpreadX = (layout.w * 0.5 + 8) * MM_TO_WORLD;

    if (bottomGroupRef.current) {
      bottomGroupRef.current.position.x = THREE.MathUtils.lerp(
        bottomGroupRef.current.position.x,
        printBedMode ? -printSpreadX : 0,
        lerpAlpha,
      );
      bottomGroupRef.current.position.y = THREE.MathUtils.lerp(
        bottomGroupRef.current.position.y,
        bottomY,
        lerpAlpha,
      );
    }

    // Layer 1: Battery (+18 mm at 100% explode)
    if (batteryGroupRef.current) {
      const baseY = footH + (design.dimensions.wall + 0.6) * MM_TO_WORLD;
      const targetY = baseY + ex * 18 * MM_TO_WORLD;
      batteryGroupRef.current.position.y = THREE.MathUtils.lerp(
        batteryGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
    }

    // Layer 2: Populated PCB (+38 mm at 100% explode)
    if (pcbGroupRef.current) {
      const baseY = footH + (layout.bottomH - 2.6) * MM_TO_WORLD;
      const targetY = baseY + ex * 38 * MM_TO_WORLD;
      pcbGroupRef.current.position.y = THREE.MathUtils.lerp(
        pcbGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
    }

    // Layer 3: Switch & Encoder bodies (+56 mm at 100% explode)
    if (switchGroupRef.current) {
      const baseY = footH + (layout.bottomH - 0.8) * MM_TO_WORLD;
      const targetY = baseY + ex * 56 * MM_TO_WORLD;
      switchGroupRef.current.position.y = THREE.MathUtils.lerp(
        switchGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
    }

    // Layer 4: Display Assembly (+76 mm at 100% explode)
    if (displayGroupRef.current) {
      const targetY = footH + ex * 76 * MM_TO_WORLD;
      displayGroupRef.current.position.y = THREE.MathUtils.lerp(
        displayGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
    }

    // Layer 5: Upper Bezel & Top Shell (+98 mm at 100% explode, or laid flat on PEI plate!)
    if (topShellGroupRef.current) {
      const assembledTopBaseY =
        footH + (layout.bottomH + layout.seamMm) * MM_TO_WORLD;
      const isDeskWedge = design.form === "desk";
      const topMaxY = topShellGeo.boundingBox
        ? topShellGeo.boundingBox.max.y
        : layout.topH;
      const targetX = printBedMode ? printSpreadX : 0;
      const targetY = printBedMode
        ? isDeskWedge
          ? 0.004
          : 0.004 + topMaxY * MM_TO_WORLD
        : assembledTopBaseY + ex * 98 * MM_TO_WORLD;
      const targetRotX = printBedMode ? (isDeskWedge ? 0 : Math.PI) : 0;

      topShellGroupRef.current.position.x = THREE.MathUtils.lerp(
        topShellGroupRef.current.position.x,
        targetX,
        lerpAlpha,
      );
      topShellGroupRef.current.position.y = THREE.MathUtils.lerp(
        topShellGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
      topShellGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        topShellGroupRef.current.rotation.x,
        targetRotX,
        lerpAlpha,
      );
    }

    // Layer 6: Encoder Cap & Keycaps (+118 mm at 100% explode)
    if (controlsGroupRef.current) {
      const targetY = footH + ex * 118 * MM_TO_WORLD;
      controlsGroupRef.current.position.y = THREE.MathUtils.lerp(
        controlsGroupRef.current.position.y,
        targetY,
        lerpAlpha,
      );
    }

    // Smooth encoder knob angular detent rotation
    knobAngleRef.current = THREE.MathUtils.lerp(
      knobAngleRef.current,
      targetKnobAngle,
      1 - Math.exp(-dt * 18),
    );
    if (encoderCapRef.current) {
      encoderCapRef.current.rotation.y = -knobAngleRef.current;
    }

    // Smooth keycap spring return
    for (let i = 0; i < keyPressDepthRef.current.length; i++) {
      keyPressDepthRef.current[i] = THREE.MathUtils.lerp(
        keyPressDepthRef.current[i],
        0,
        1 - Math.exp(-dt * 16),
      );
    }

    // Smooth thermal paper advance spring settle
    if (paperAdvanceRef.current > 0.001) {
      paperAdvanceRef.current = THREE.MathUtils.lerp(
        paperAdvanceRef.current,
        0,
        1 - Math.exp(-dt * 5.2),
      );
    }
  });

  // Hide upper bezel & caps in PCB top-down camera mode so internals are unobstructed
  const hideTopForPcb = cameraPreset === "pcb" && !printBedMode;
  const showElectronics = !printBedMode;

  // Floating hover/selection pill metadata
  const activeTagPart = hoveredPart ?? selectedPart;
  const activeTagInfo = activeTagPart
    ? {
        name: partLabels?.[activeTagPart]?.name ?? DEFAULT_PART_NAMES[activeTagPart],
        priceUsd: partLabels?.[activeTagPart]?.priceUsd,
      }
    : null;

  const getTagAnchorY = (part: MeshPartId): number => {
    const ex = explode;
    const base = (layout.bottomH + layout.topH) * MM_TO_WORLD + 0.08;
    switch (part) {
      case "inserts":
      case "magnets":
        return 0.09;
      case "battery":
        return 0.14 + ex * 0.18;
      case "mcu":
      case "sensor":
      case "audio":
      case "servo":
        return 0.22 + ex * 0.38;
      case "switch":
        return 0.28 + ex * 0.56;
      case "display":
      case "optics":
      case "light-ring":
        return base + ex * 0.76;
      case "encoder":
      case "keys":
        return base + 0.09 + ex * 1.18;
    }
  };

  const footYOffset = design.form === "tile" ? -0.002 : -0.011;
  const showMagnets = design.modules.useMagnets || design.form === "tile";
  const hasSensors = design.modules.sensorIds.length > 0;
  const hasAudio = Boolean(design.modules.audioId);

  return (
    <group>
      {/* ===================== PRINT BED PEI PLATE ===================== */}
      {printBedMode && (
        <group position={[0, -0.004, 0]}>
          {/* Textured 256×256mm spring-steel PEI top surface */}
          <mesh receiveShadow position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.56, 2.56]} />
            <meshStandardMaterial
              map={peiTextures.map ?? null}
              bumpMap={peiTextures.bumpMap ?? null}
              bumpScale={0.004}
              roughness={0.62}
              metalness={0.32}
            />
          </mesh>
          {/* Machined anodized aluminum heated bed base */}
          <mesh receiveShadow position={[0, -0.015, 0]}>
            <boxGeometry args={[2.62, 0.032, 2.62]} />
            <meshStandardMaterial color="#272928" roughness={0.48} metalness={0.78} />
          </mesh>
          {/* Rear alignment tab */}
          <mesh position={[0, 0.002, -1.32]}>
            <boxGeometry args={[0.42, 0.006, 0.09]} />
            <meshStandardMaterial color="#34332E" roughness={0.5} metalness={0.65} />
          </mesh>

          {/* Compact print orientation callouts */}
          <Html
            position={[-(layout.w * 0.5 + 8) * MM_TO_WORLD, 0.03, (layout.d * 0.5 + 12) * MM_TO_WORLD]}
            center
            zIndexRange={[12, 0]}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#232421]/18 bg-[#FCFBF8]/92 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-[#232421] shadow-xs">
              BOTTOM SHELL · M2.5 BOSSES
            </div>
          </Html>
          <Html
            position={[(layout.w * 0.5 + 8) * MM_TO_WORLD, 0.03, (layout.d * 0.5 + 12) * MM_TO_WORLD]}
            center
            zIndexRange={[12, 0]}
          >
            <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#232421]/18 bg-[#FCFBF8]/92 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-[#232421] shadow-xs">
              TOP SHELL · FACE DOWN
            </div>
          </Html>
        </group>
      )}

      {/* Faint dashed architectural alignment guides through M2.5 mounting holes during explode */}
      {!printBedMode && explode > 0.14 && !hideTopForPcb && (
        <group>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], idx) => {
            const insetFactor = design.form === "dial" ? 0.65 : 1;
            const gx = sx * layout.cornerInsetX * insetFactor * MM_TO_WORLD;
            const gz = sz * layout.cornerInsetZ * insetFactor * MM_TO_WORLD;
            const yTop = (layout.bottomH + layout.topH + explode * 98) * MM_TO_WORLD;
            return (
              <Line
                key={idx}
                points={[
                  [gx, 0.06, gz],
                  [gx, yTop, gz],
                ]}
                color="#767770"
                lineWidth={1}
                dashed
                dashSize={0.03}
                gapSize={0.025}
                transparent
                opacity={Math.min(0.45, explode * 0.55)}
              />
            );
          })}
        </group>
      )}

      {/* ===================== LAYER 0: BOTTOM SHELL ===================== */}
      <group ref={bottomGroupRef}>
        <mesh
          geometry={bottomShellGeo}
          material={printBedMode ? printFilamentMaterial : enclosureMaterial}
          scale={MM_TO_WORLD}
          castShadow
          receiveShadow
        />

        {/* M2.5 Knurled Brass Heat-Set Inserts (4 corners) */}
        {showElectronics && (
          <group {...makeHoverProps("inserts")}>
            {[
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ].map(([sx, sz], idx) => (
              <group
                key={idx}
                position={[
                  sx * layout.cornerInsetX * MM_TO_WORLD,
                  (layout.bottomH - 1.8) * MM_TO_WORLD,
                  sz * layout.cornerInsetZ * MM_TO_WORLD,
                ]}
              >
                <mesh castShadow>
                  <cylinderGeometry args={[0.022, 0.021, 0.036, 20]} />
                  <meshStandardMaterial
                    color="#D2A34A"
                    metalness={0.88}
                    roughness={0.28}
                    emissive={partEmissive("inserts")}
                    emissiveIntensity={partEmissiveIntensity("inserts")}
                  />
                </mesh>
                <mesh position={[0, 0.002, 0]}>
                  <cylinderGeometry args={[0.011, 0.011, 0.038, 14]} />
                  <meshStandardMaterial color="#23211D" roughness={0.85} />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* Rubber Silicone Feet OR N52 Neodymium Magnets */}
        {showElectronics && (
          <group {...makeHoverProps(showMagnets ? "magnets" : "inserts")}>
            {[
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ].map(([sx, sz], idx) => {
              const insetScale = design.form === "dial" ? 0.56 : 0.78;
              return (
                <mesh
                  key={idx}
                  position={[
                    sx * layout.cornerInsetX * insetScale * MM_TO_WORLD,
                    footYOffset,
                    sz * layout.cornerInsetZ * insetScale * MM_TO_WORLD,
                  ]}
                  castShadow
                >
                  <cylinderGeometry
                    args={
                      showMagnets ? [0.04, 0.04, 0.008, 24] : [0.032, 0.036, 0.014, 18]
                    }
                  />
                  {showMagnets ? (
                    <meshStandardMaterial
                      color="#D4D8DB"
                      metalness={0.94}
                      roughness={0.18}
                      emissive={partEmissive("magnets")}
                      emissiveIntensity={partEmissiveIntensity("magnets")}
                    />
                  ) : (
                    <meshStandardMaterial color="#252725" roughness={0.88} metalness={0.04} />
                  )}
                </mesh>
              );
            })}
          </group>
        )}

        {/* Flush CNC-Recessed Brushed-Steel USB-C Port Sleeve on right side edge */}
        {showElectronics && (
          <group
            position={[
              (layout.w * 0.5 - 0.12) * MM_TO_WORLD,
              (design.dimensions.wall + 3.0) * MM_TO_WORLD,
              0,
            ]}
          >
            {/* Outer stainless USB-C stadium bezel flush with right wall */}
            <mesh rotation={[Math.PI / 2, 0, 0]} scale={[0.26, 1, 1]}>
              <capsuleGeometry args={[0.017, 0.056, 6, 14]} />
              <meshStandardMaterial color="#B5B9BA" metalness={0.9} roughness={0.26} />
            </mesh>
            {/* Dark recessed port cavity */}
            <mesh position={[0.0025, 0, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.22, 1, 1]}>
              <capsuleGeometry args={[0.012, 0.046, 4, 10]} />
              <meshStandardMaterial color="#111312" roughness={0.92} />
            </mesh>
            {/* Center contact tongue */}
            <mesh position={[0.002, 0, 0]}>
              <boxGeometry args={[0.004, 0.0035, 0.042]} />
              <meshStandardMaterial color="#3A3D3B" roughness={0.58} />
            </mesh>
          </group>
        )}

        {/* Soft protective matte TPU bumper ring when hasKidBumper twist is active */}
        {showElectronics && kidBumperGeo && (
          <mesh
            geometry={kidBumperGeo}
            scale={MM_TO_WORLD}
            position={[0, 0.006, 0]}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color="#343734"
              roughness={0.86}
              metalness={0.0}
              clearcoat={0.04}
            />
          </mesh>
        )}

        {/* Discreet machined brass keyhole wall-mount bracket when wallMounted twist is active */}
        {showElectronics && design.features?.wallMounted && (
          <group
            position={[
              0,
              (layout.bottomH * 0.55) * MM_TO_WORLD,
              -(layout.d * 0.5 + 0.8) * MM_TO_WORLD,
            ]}
          >
            <mesh castShadow>
              <boxGeometry args={[0.24, 0.14, 0.02]} />
              <meshStandardMaterial color="#BA9257" metalness={0.86} roughness={0.32} />
            </mesh>
            <mesh position={[0, 0.02, -0.011]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.028, 20]} />
              <meshStandardMaterial color="#1A1B19" roughness={0.92} />
            </mesh>
          </group>
        )}
      </group>

      {/* ===================== LAYER 1: SILVER FOIL LIPO BATTERY ===================== */}
      {showElectronics && design.modules.batteryId && (
        <group ref={batteryGroupRef} {...makeHoverProps("battery")}>
          {/* Silver metallic foil pouch body */}
          <mesh castShadow receiveShadow position={[-layout.w * 0.08 * MM_TO_WORLD, 0.02, 0]}>
            <boxGeometry
              args={[
                layout.batteryW * MM_TO_WORLD,
                0.042,
                layout.batteryD * MM_TO_WORLD,
              ]}
            />
            <meshStandardMaterial
              color="#CFD4D7"
              metalness={0.78}
              roughness={0.26}
              emissive={partEmissive("battery")}
              emissiveIntensity={partEmissiveIntensity("battery")}
            />
          </mesh>

          {/* Folded foil crimp flange around perimeter */}
          <mesh position={[-layout.w * 0.08 * MM_TO_WORLD, 0.02, 0]}>
            <boxGeometry
              args={[
                (layout.batteryW + 2.8) * MM_TO_WORLD,
                0.008,
                (layout.batteryD + 2.4) * MM_TO_WORLD,
              ]}
            />
            <meshStandardMaterial color="#BDC3C7" metalness={0.82} roughness={0.32} />
          </mesh>

          {/* Amber translucent Kapton tape band across terminal end */}
          <mesh
            position={[
              (-layout.w * 0.08 + layout.batteryW * 0.5 - 2.4) * MM_TO_WORLD,
              0.022,
              0,
            ]}
          >
            <boxGeometry
              args={[0.052, 0.046, (layout.batteryD + 0.6) * MM_TO_WORLD]}
            />
            <meshPhysicalMaterial
              color="#D4921D"
              roughness={0.22}
              metalness={0.05}
              transparent
              opacity={0.86}
            />
          </mesh>

          {/* Subtle printed capacity stripe on top of pouch */}
          <mesh
            position={[-layout.w * 0.1 * MM_TO_WORLD, 0.042, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry
              args={[layout.batteryW * 0.56 * MM_TO_WORLD, layout.batteryD * 0.28 * MM_TO_WORLD]}
            />
            <meshStandardMaterial color="#42474A" roughness={0.7} />
          </mesh>

          {/* Red (+) & Black (-) LiPo wire leads terminating into white JST-PH plug */}
          <mesh
            position={[
              (-layout.w * 0.08 + layout.batteryW * 0.5 + 4.2) * MM_TO_WORLD,
              0.024,
              -0.014,
            ]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.0042, 0.0042, 0.088, 8]} />
            <meshStandardMaterial color="#D93626" roughness={0.55} />
          </mesh>
          <mesh
            position={[
              (-layout.w * 0.08 + layout.batteryW * 0.5 + 4.2) * MM_TO_WORLD,
              0.024,
              0.014,
            ]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.0042, 0.0042, 0.088, 8]} />
            <meshStandardMaterial color="#1C1E1D" roughness={0.62} />
          </mesh>
          {/* Molded white 2-pin JST-PH battery plug housing */}
          <mesh
            position={[
              (-layout.w * 0.08 + layout.batteryW * 0.5 + 9.2) * MM_TO_WORLD,
              0.024,
              0,
            ]}
          >
            <boxGeometry args={[0.036, 0.024, 0.046]} />
            <meshStandardMaterial color="#F2F0EA" roughness={0.48} />
          </mesh>
        </group>
      )}

      {/* ===================== LAYER 2: POPULATED BLACK FR4 PCB ===================== */}
      {showElectronics && (
        <group ref={pcbGroupRef}>
          {/* Main matte black 1.6mm FR4 PCB with procedural ENIG pads & traces */}
          <group {...makeHoverProps("mcu")}>
            <mesh castShadow receiveShadow>
              <boxGeometry
                args={[
                  layout.pcbW * MM_TO_WORLD,
                  0.016,
                  layout.pcbD * MM_TO_WORLD,
                ]}
              />
              <meshStandardMaterial
                color="#FFFFFF"
                map={pcbTextures.map ?? null}
                roughnessMap={pcbTextures.roughnessMap ?? null}
                roughness={0.52}
                metalness={0.14}
                emissive={partEmissive("mcu")}
                emissiveIntensity={partEmissiveIntensity("mcu")}
              />
            </mesh>

            {/* Stamped Metallic ESP32-S3 / RP2040 RF Shield Can */}
            <group position={[-layout.pcbW * 0.12 * MM_TO_WORLD, 0.02, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.16, 0.026, 0.14]} />
                <meshStandardMaterial
                  color="#C7CBCD"
                  metalness={0.9}
                  roughness={0.24}
                  emissive={partEmissive("mcu")}
                  emissiveIntensity={partEmissiveIntensity("mcu")}
                />
              </mesh>
              {/* Dark PCB ceramic/meander RF antenna keepout zone */}
              <mesh position={[0.105, -0.006, 0]}>
                <boxGeometry args={[0.055, 0.012, 0.135]} />
                <meshStandardMaterial color="#151917" roughness={0.65} />
              </mesh>
              {/* Gold RF antenna trace bars */}
              <mesh position={[0.108, 0.001, 0]}>
                <boxGeometry args={[0.036, 0.002, 0.095]} />
                <meshStandardMaterial color="#D8AC52" metalness={0.85} roughness={0.3} />
              </mesh>
            </group>

            {/* Instanced 0603 SMD passives */}
            <SmdPassives pcbW={layout.pcbW} pcbD={layout.pcbD} />

            {/* White JST-PH 2-pin Battery Header */}
            <mesh
              castShadow
              position={[layout.pcbW * 0.34 * MM_TO_WORLD, 0.024, layout.pcbD * 0.28 * MM_TO_WORLD]}
            >
              <boxGeometry args={[0.068, 0.034, 0.048]} />
              <meshStandardMaterial color="#F1EFE9" roughness={0.52} />
            </mesh>

            {/* 4-Pin STEMMA QT / Qwiic I2C Connector */}
            <mesh
              castShadow
              position={[layout.pcbW * 0.12 * MM_TO_WORLD, 0.02, layout.pcbD * 0.32 * MM_TO_WORLD]}
            >
              <boxGeometry args={[0.058, 0.026, 0.036]} />
              <meshStandardMaterial color="#E9E7DF" roughness={0.48} />
            </mesh>
          </group>

          {/* Active Sensor Breakout Modules (BME680 / VL53L0X / LSM303AGR) */}
          {hasSensors && (
            <group
              position={[layout.pcbW * 0.24 * MM_TO_WORLD, 0.022, -layout.pcbD * 0.22 * MM_TO_WORLD]}
              {...makeHoverProps("sensor")}
            >
              {/* Compact sensor carrier IC */}
              <mesh castShadow>
                <boxGeometry args={[0.11, 0.016, 0.09]} />
                <meshStandardMaterial
                  color="#262A34"
                  roughness={0.48}
                  emissive={partEmissive("sensor")}
                  emissiveIntensity={partEmissiveIntensity("sensor")}
                />
              </mesh>
              {/* Metallic MEMS BME680 gas sensor can with pinhole */}
              <mesh position={[-0.022, 0.013, 0]}>
                <boxGeometry args={[0.032, 0.012, 0.032]} />
                <meshStandardMaterial color="#D5D9DB" metalness={0.92} roughness={0.2} />
              </mesh>
              {/* VL53L0X optical twin-aperture ToF laser package */}
              <mesh position={[0.026, 0.012, 0]}>
                <boxGeometry args={[0.034, 0.01, 0.024]} />
                <meshStandardMaterial color="#181A1C" roughness={0.32} metalness={0.2} />
              </mesh>
            </group>
          )}

          {/* Micro Oval Speaker Capsule & MAX98357A I2S Amp */}
          {hasAudio && (
            <group
              position={[layout.pcbW * 0.26 * MM_TO_WORLD, 0.024, layout.pcbD * 0.06 * MM_TO_WORLD]}
              {...makeHoverProps("audio")}
            >
              <mesh castShadow>
                <boxGeometry args={[0.13, 0.026, 0.075]} />
                <meshStandardMaterial
                  color="#212322"
                  roughness={0.62}
                  emissive={partEmissive("audio")}
                  emissiveIntensity={partEmissiveIntensity("audio")}
                />
              </mesh>
              {/* Metallic speaker voice-coil diaphragm */}
              <mesh position={[0, 0.014, 0]}>
                <cylinderGeometry args={[0.024, 0.026, 0.005, 20]} />
                <meshStandardMaterial color="#B8BCBE" metalness={0.86} roughness={0.25} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* ===================== LAYER 3: SWITCH & ENCODER BODIES ===================== */}
      {showElectronics && (
        <group ref={switchGroupRef}>
          {/* Low-Profile Kailh Choc Switch Housings */}
          {layout.keys.length > 0 && (
            <group {...makeHoverProps("switch")}>
              {layout.keys.map((k) => (
                <group
                  key={k.index}
                  position={[k.x * MM_TO_WORLD, 0.024, k.z * MM_TO_WORLD]}
                >
                  <mesh castShadow>
                    <boxGeometry args={[0.11, 0.038, 0.11]} />
                    <meshStandardMaterial
                      color="#2A2C2A"
                      roughness={0.58}
                      emissive={partEmissive("switch")}
                      emissiveIntensity={partEmissiveIntensity("switch")}
                    />
                  </mesh>
                  {/* Choc tactile stem */}
                  <mesh position={[0, 0.028, 0]}>
                    <boxGeometry args={[0.048, 0.024, 0.022]} />
                    <meshStandardMaterial
                      color={k.index === design.controls.accentKeyIndex ? "#FA511B" : "#C4A876"}
                      roughness={0.42}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          )}

          {/* EC11 Rotary Encoder Body & Threaded Bushing */}
          {layout.encoder && (
            <group
              position={[
                layout.encoder.x * MM_TO_WORLD,
                0.028,
                layout.encoder.z * MM_TO_WORLD,
              ]}
              {...makeHoverProps("encoder")}
            >
              <mesh castShadow>
                <boxGeometry args={[0.115, 0.052, 0.115]} />
                <meshStandardMaterial
                  color="#30485E"
                  roughness={0.48}
                  metalness={0.22}
                  emissive={partEmissive("encoder")}
                  emissiveIntensity={partEmissiveIntensity("encoder")}
                />
              </mesh>
              {/* Threaded brass/steel bushing & D-shaft */}
              <mesh position={[0, 0.046, 0]}>
                <cylinderGeometry args={[0.032, 0.032, 0.042, 20]} />
                <meshStandardMaterial color="#C8AC6B" metalness={0.85} roughness={0.28} />
              </mesh>
              <mesh position={[0, 0.082, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 0.045, 16]} />
                <meshStandardMaterial color="#D4D8DA" metalness={0.92} roughness={0.22} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* ===================== LAYER 4: SEATED RECESSED DISPLAY ASSEMBLY ===================== */}
      {showElectronics && design.display.enabled && layout.display && !hideTopForPcb && (
        <group ref={displayGroupRef} {...makeHoverProps("display")}>
          <group
            position={[
              layout.display.x * MM_TO_WORLD,
              (getTopSurfaceYMm(layout, layout.display.z) - 0.12) * MM_TO_WORLD,
              layout.display.z * MM_TO_WORLD,
            ]}
            rotation={[layout.deskTiltRad, 0, 0]}
          >
            {/* Recessed narrow charcoal optical gasket seated inside top aperture */}
            <mesh position={[0, -0.007, 0]} castShadow>
              <boxGeometry
                args={[
                  (layout.display.w + 1.8) * MM_TO_WORLD,
                  0.018,
                  (layout.display.d + 1.8) * MM_TO_WORLD,
                ]}
              />
              <meshStandardMaterial
                color="#191C1A"
                roughness={0.48}
                metalness={0.14}
                emissive={partEmissive("display")}
                emissiveIntensity={partEmissiveIntensity("display")}
              />
            </mesh>

            {/* Golden flexible FPC ribbon tail descending toward PCB */}
            <mesh position={[0, -0.026, layout.display.d * 0.34 * MM_TO_WORLD]}>
              <boxGeometry args={[layout.display.w * 0.38 * MM_TO_WORLD, 0.028, 0.008]} />
              <meshStandardMaterial color="#C88226" roughness={0.42} metalness={0.35} />
            </mesh>

            {/* Live animated CanvasTexture display panel recessed cleanly below glass */}
            <mesh position={[0, 0.0024, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry
                args={[layout.display.w * MM_TO_WORLD, layout.display.d * MM_TO_WORLD]}
              />
              <meshBasicMaterial
                map={displayTexture ?? null}
                toneMapped={false}
              />
            </mesh>

            {/* Flush optical cover glass catching crisp grazing studio highlights */}
            <mesh position={[0, 0.0046, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry
                args={[
                  (layout.display.w + 1.1) * MM_TO_WORLD,
                  (layout.display.d + 1.1) * MM_TO_WORLD,
                ]}
              />
              <meshPhysicalMaterial
                color="#FFFFFF"
                transparent
                opacity={design.display.tech === "eink" ? 0.05 : 0.16}
                roughness={design.display.tech === "eink" ? 0.38 : 0.06}
                metalness={0}
                clearcoat={1}
                clearcoatRoughness={0.05}
                reflectivity={0.92}
                depthWrite={false}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* ===================== LAYER 5: UPPER BEZEL & FACEPLATE ===================== */}
      {!hideTopForPcb && (
        <group ref={topShellGroupRef}>
          <mesh
            geometry={topShellGeo}
            material={printBedMode ? printFilamentMaterial : enclosureMaterial}
            scale={MM_TO_WORLD}
            castShadow
            receiveShadow
          />

          {/* Continuous 0.35mm architectural shadow seam gasket following exact rounded perimeter */}
          {!printBedMode && design.finish !== "polycarbonate" && (
            <mesh
              geometry={seamGasketGeo}
              scale={MM_TO_WORLD}
              position={[0, -0.0018, 0]}
            >
              <meshStandardMaterial color="#1E201D" roughness={0.92} />
            </mesh>
          )}

          {/* Faceplate micro-details (hidden when flipped upside down on PEI bed) */}
          {!printBedMode && (
            <group>
              {/* Recessed CNC-milled speaker grille channel & slots */}
              {layout.speakerSlots && (
                <group
                  position={[
                    layout.speakerSlots.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.speakerSlots.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.06) *
                      MM_TO_WORLD,
                    layout.speakerSlots.z * MM_TO_WORLD,
                  ]}
                  rotation={[layout.deskTiltRad, 0, 0]}
                >
                  {/* Subtle chamfered channel recess around speaker vents */}
                  <mesh position={[0, -0.001, 0]}>
                    <boxGeometry
                      args={[
                        layout.speakerSlots.count * 0.025 + 0.02,
                        0.002,
                        0.056,
                      ]}
                    />
                    <meshStandardMaterial
                      color={design.finish === "walnut" ? "#3D2A1F" : "#C9C6BD"}
                      roughness={0.78}
                    />
                  </mesh>
                  {Array.from({ length: layout.speakerSlots.count }).map((_, i) => {
                    const offset = (i - (layout.speakerSlots!.count - 1) * 0.5) * 0.024;
                    return (
                      <mesh key={i} position={[offset, 0.0005, 0]}>
                        <boxGeometry args={[0.009, 0.0035, 0.04]} />
                        <meshStandardMaterial color="#1A1B19" roughness={0.95} />
                      </mesh>
                    );
                  })}
                </group>
              )}

              {/* Translucent Green LED Status Light Pipe */}
              <mesh
                position={[
                  layout.led.x * MM_TO_WORLD,
                  (getTopSurfaceYMm(layout, layout.led.z) -
                    layout.bottomH -
                    layout.seamMm +
                    0.12) *
                    MM_TO_WORLD,
                  layout.led.z * MM_TO_WORLD,
                ]}
                rotation={[layout.deskTiltRad, 0, 0]}
              >
                <cylinderGeometry args={[0.011, 0.011, 0.008, 16]} />
                <meshStandardMaterial
                  color={sim.isRunning ? "#57D48C" : "#347252"}
                  emissive={sim.isRunning ? "#43C87B" : "#26593D"}
                  emissiveIntensity={sim.isRunning ? 1.5 : 0.45}
                  roughness={0.22}
                />
              </mesh>

              {/* Full Unclipped Engraved Model Silkscreen Badge */}
              {badgeTexture && (
                <mesh
                  position={[
                    (layout.badge.x + 5) * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.badge.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.14) *
                      MM_TO_WORLD,
                    layout.badge.z * MM_TO_WORLD,
                  ]}
                  rotation={[-Math.PI / 2 + layout.deskTiltRad, 0, 0]}
                >
                  <planeGeometry args={[0.42, 0.046]} />
                  <meshBasicMaterial map={badgeTexture} transparent depthWrite={false} />
                </mesh>
              )}

              {/* Individual Recessed Dark Key Sockets (0.4mm clearance well per keycap) */}
              {layout.keys.map((k) => (
                <group
                  key={`well-${k.index}`}
                  position={[
                    k.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, k.z) -
                      layout.bottomH -
                      layout.seamMm -
                      0.05) *
                      MM_TO_WORLD,
                    k.z * MM_TO_WORLD,
                  ]}
                  rotation={[layout.deskTiltRad, 0, 0]}
                >
                  <mesh>
                    <boxGeometry
                      args={[
                        (k.w + 1.1) * MM_TO_WORLD,
                        0.014,
                        (k.d + 1.1) * MM_TO_WORLD,
                      ]}
                    />
                    <meshStandardMaterial color="#181A18" roughness={0.92} />
                  </mesh>
                </group>
              ))}

              {/* Distinctive Hardware Archetype 1: Thermal Receipt Printer Slot & Curled Paper */}
              {layout.thermalSlot && (
                <ThermalReceiptSlot
                  position={[
                    layout.thermalSlot.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.thermalSlot.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.08) *
                      MM_TO_WORLD,
                    layout.thermalSlot.z * MM_TO_WORLD,
                  ]}
                  tiltRad={layout.deskTiltRad}
                  slotWidthMm={layout.thermalSlot.width}
                  ticketNumber={42 + ticketCount + sim.completedCount}
                  advanceRef={paperAdvanceRef}
                />
              )}

              {/* Distinctive Hardware Archetype 2: NFC Wooden-Token Brass Landing Pad */}
              {layout.nfcPad && (
                <NfcLandingPad
                  position={[
                    layout.nfcPad.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.nfcPad.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.08) *
                      MM_TO_WORLD,
                    layout.nfcPad.z * MM_TO_WORLD,
                  ]}
                  tiltRad={layout.deskTiltRad}
                  radiusMm={layout.nfcPad.radius}
                  isDarkShell={design.finish === "walnut"}
                  isRunning={sim.isRunning}
                  activePulseKey={sim.completedCount + sim.encoderSteps}
                />
              )}

              {/* Distinctive Hardware Archetype 3: Screenless Diffused 5×5 Ambient Light Matrix */}
              {layout.ambientMatrix && (
                <AmbientLightMatrix
                  position={[
                    layout.ambientMatrix.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.ambientMatrix.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.06) *
                      MM_TO_WORLD,
                    layout.ambientMatrix.z * MM_TO_WORLD,
                  ]}
                  tiltRad={layout.deskTiltRad}
                  widthMm={layout.ambientMatrix.w}
                  depthMm={layout.ambientMatrix.d}
                  baseGlowHex={design.features?.ambientGlowHex ?? "#FA8231"}
                  warmthStep={sim.encoderSteps + design.sparkVibe - 4}
                  isRunning={sim.isRunning}
                />
              )}

              {/* Distinctive Hardware Archetype 4: Off-Grid LoRa 915MHz Knurled Brass SMA Antenna */}
              {layout.antenna && (
                <LoraSmaAntenna
                  position={[
                    layout.antenna.x * MM_TO_WORLD,
                    (getTopSurfaceYMm(layout, layout.antenna.z) -
                      layout.bottomH -
                      layout.seamMm +
                      0.04) *
                      MM_TO_WORLD,
                    layout.antenna.z * MM_TO_WORLD,
                  ]}
                />
              )}
            </group>
          )}
        </group>
      )}

      {/* ===================== LAYER 6: INTERACTIVE KNURLED ENCODER & KEYCAPS ===================== */}
      {showElectronics && !hideTopForPcb && (
        <group ref={controlsGroupRef}>
          {/* CNC-Machined Radial-Brushed Aluminum Rotary Encoder (Interactive Drag!) */}
          {layout.encoder && knobGeo && (
            <group
              position={[
                layout.encoder.x * MM_TO_WORLD,
                (getTopSurfaceYMm(layout, layout.encoder.z) + 0.65) * MM_TO_WORLD,
                layout.encoder.z * MM_TO_WORLD,
              ]}
              rotation={[layout.deskTiltRad, 0, 0]}
              {...makeHoverProps("encoder")}
              onPointerDown={handleKnobPointerDown}
            >
              {/* Deep dark recessed shadow collar + 0.6mm hover gap beneath knob skirt */}
              <mesh position={[0, -0.0055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[(layout.encoder.radius + 1.1) * MM_TO_WORLD, 48]} />
                <meshStandardMaterial color="#1D1F1C" roughness={0.92} />
              </mesh>
              <mesh position={[0, -0.0025, 0]}>
                <cylinderGeometry
                  args={[
                    layout.encoder.radius * 0.72 * MM_TO_WORLD,
                    layout.encoder.radius * 0.72 * MM_TO_WORLD,
                    0.008,
                    32,
                  ]}
                />
                <meshStandardMaterial color="#252725" roughness={0.75} metalness={0.4} />
              </mesh>

              {/* Rotating 72-flute CNC aluminum dial */}
              <group ref={encoderCapRef}>
                <mesh geometry={knobGeo} scale={MM_TO_WORLD} castShadow receiveShadow>
                  <meshPhysicalMaterial
                    color="#CFD3D1"
                    metalness={0.92}
                    roughness={0.26}
                    clearcoat={0.12}
                    clearcoatRoughness={0.28}
                    emissive={partEmissive("encoder")}
                    emissiveIntensity={partEmissiveIntensity("encoder")}
                  />
                </mesh>

                {/* Continuous CNC 45° top chamfer ring catching crisp softbox highlights */}
                <mesh
                  position={[0, (layout.encoder.height - 0.32) * MM_TO_WORLD, 0]}
                >
                  <cylinderGeometry
                    args={[
                      layout.encoder.radius * 0.85 * MM_TO_WORLD,
                      layout.encoder.radius * 0.96 * MM_TO_WORLD,
                      0.007,
                      64,
                    ]}
                  />
                  <meshPhysicalMaterial
                    color="#D9DDDB"
                    metalness={0.96}
                    roughness={0.18}
                    clearcoat={0.18}
                  />
                </mesh>

                {/* Radial lathe-brushed aluminum top face */}
                <mesh
                  position={[0, (layout.encoder.height + 0.04) * MM_TO_WORLD, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <circleGeometry args={[layout.encoder.radius * 0.85 * MM_TO_WORLD, 64]} />
                  <meshPhysicalMaterial
                    color="#D2D6D4"
                    metalness={0.94}
                    roughness={0.26}
                    bumpMap={radialAluminumTex.bumpMap ?? null}
                    bumpScale={0.0018}
                    roughnessMap={radialAluminumTex.roughnessMap ?? null}
                    clearcoat={0.1}
                  />
                </mesh>

                {/* Flush Recessed Vermilion (#FA511B) Enamel Radial Index Groove */}
                <mesh
                  position={[
                    0,
                    (layout.encoder.height + 0.08) * MM_TO_WORLD,
                    -layout.encoder.radius * 0.44 * MM_TO_WORLD,
                  ]}
                >
                  <boxGeometry
                    args={[
                      0.013,
                      0.005,
                      layout.encoder.radius * 0.44 * MM_TO_WORLD,
                    ]}
                  />
                  <meshPhysicalMaterial
                    color="#FA511B"
                    roughness={0.28}
                    clearcoat={0.5}
                    clearcoatRoughness={0.15}
                  />
                </mesh>
              </group>
            </group>
          )}

          {/* Interactive Sculpted Concave Low-Profile Keycaps */}
          {layout.keys.length > 0 && keycapGeo && (
            <group {...makeHoverProps("keys")}>
              {layout.keys.map((k) => {
                const isAccent = k.index === design.controls.accentKeyIndex;
                return (
                  <KeycapMesh
                    key={k.index}
                    geo={keycapGeo}
                    position={[
                      k.x * MM_TO_WORLD,
                      (getTopSurfaceYMm(layout, k.z) + 0.25) * MM_TO_WORLD,
                      k.z * MM_TO_WORLD,
                    ]}
                    tiltRad={layout.deskTiltRad}
                    isAccent={isAccent}
                    depthRef={keyPressDepthRef}
                    keyIndex={k.index}
                    emissive={partEmissive("keys")}
                    emissiveIntensity={partEmissiveIntensity("keys")}
                    onPointerDown={(e) => handleKeyDown(e, k.index)}
                  />
                );
              })}
            </group>
          )}
        </group>
      )}

      {/* ===================== FLOATING BIDIRECTIONAL PART LABEL ===================== */}
      {!printBedMode && activeTagPart && activeTagInfo && !activeDimensionDrag && (
        <Html
          position={[0, getTagAnchorY(activeTagPart), 0]}
          center
          distanceFactor={2.6}
          zIndexRange={[15, 0]}
        >
          <div className="pointer-events-none flex select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[#232421]/15 bg-[#FCFBF8]/95 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wider text-[#232421] shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FA511B]" />
            <span>{activeTagInfo.name}</span>
            {typeof activeTagInfo.priceUsd === "number" && (
              <span className="text-[#62635D]">
                · ${activeTagInfo.priceUsd.toFixed(2)}
              </span>
            )}
          </div>
        </Html>
      )}

      {/* ===================== LIVE 3D ARCHITECTURAL DIMENSION CALLOUTS ===================== */}
      {!printBedMode && (
        <LiveDimensionCallout
          layout={layout}
          design={design}
          activeDrag={activeDimensionDrag}
        />
      )}
    </group>
  );
}

/** Individual interactive keycap with spring-return travel */
function KeycapMesh({
  geo,
  position,
  tiltRad,
  isAccent,
  depthRef,
  keyIndex,
  emissive,
  emissiveIntensity,
  onPointerDown,
}: {
  geo: THREE.BufferGeometry;
  position: [number, number, number];
  tiltRad: number;
  isAccent: boolean;
  depthRef: React.MutableRefObject<number[]>;
  keyIndex: number;
  emissive: string;
  emissiveIntensity: number;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (!meshRef.current) return;
    const travel = depthRef.current[keyIndex] ?? 0;
    meshRef.current.position.y = -travel;
  });

  return (
    <group position={position} rotation={[tiltRad, 0, 0]}>
      <mesh
        ref={meshRef}
        geometry={geo}
        scale={MM_TO_WORLD}
        castShadow
        receiveShadow
        onPointerDown={onPointerDown}
      >
        <meshPhysicalMaterial
          color={isAccent ? "#FA511B" : "#343734"}
          roughness={isAccent ? 0.36 : 0.48}
          metalness={0.02}
          clearcoat={0.12}
          clearcoatRoughness={0.32}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
    </group>
  );
}

/* ============================================================================
 * DISTINCTIVE 3D HARDWARE ARCHETYPE COMPONENTS
 * 1. ThermalReceiptSlot — Brushed stainless/brass tear bar + serrated teeth + curled paper
 * 2. NfcLandingPad — Heirloom recessed circular pad with concentric milled brass target rings
 * 3. AmbientLightMatrix — Frosted-opal diffuser window over live breathing 5×5 warm LED array
 * 4. LoraSmaAntenna — Knurled brass SMA bulkhead collar + stubby 915MHz rubber-ducky mast
 * ========================================================================== */

/** Softly curled 58mm thermal paper ribbon rising ~18mm out of the tear-bar slot */
function createCurledReceiptGeometry(
  paperWidthMm: number,
  peekHeightMm: number,
): THREE.BufferGeometry {
  const segsY = 20;
  const segsX = 6;
  const geo = new THREE.PlaneGeometry(paperWidthMm, peekHeightMm, segsX, segsY);
  const pos = geo.getAttribute("position");

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Normalize t = 0 at base inside slot, t = 1 at top serrated edge
    const t = (pos.getY(i) + peekHeightMm * 0.5) / peekHeightMm;
    // Graceful natural thermal-roll forward curl (+Z) with slight paper crown
    const curlAngle = t * t * 0.72;
    const y = t * peekHeightMm * Math.cos(curlAngle * 0.52);
    const z = Math.pow(t, 2.05) * 6.8 + Math.sin((x / paperWidthMm) * Math.PI) * 0.28 * t;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Crisp procedural monospace thermal receipt texture */
function createThermalPaperTexture(ticketNumber: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Warm cream matte thermal paper stock
  ctx.fillStyle = "#F7F2E6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top serrated tear shadow & paper grain
  ctx.fillStyle = "rgba(42, 39, 32, 0.05)";
  for (let y = 0; y < canvas.height; y += 6) {
    ctx.fillRect(0, y, canvas.width, 1);
  }
  ctx.fillStyle = "rgba(38, 35, 29, 0.14)";
  for (let x = 0; x < canvas.width; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 5, 5);
    ctx.lineTo(x + 10, 0);
    ctx.closePath();
    ctx.fill();
  }

  const pad = 20;
  const numStr = String(ticketNumber).padStart(3, "0");
  const missionCycle = [
    ["BREW POUR-OVER", "NO PHONE TIL 9AM"],
    ["SHIP ONE THING", "WALK 20 MIN"],
    ["SKETCH IN INK", "READ 1 CHAPTER"],
    ["BREW POUR-OVER", "NO PHONE TIL 9AM"],
  ];
  const pair = missionCycle[Math.abs(ticketNumber) % missionCycle.length];

  // Crisp charcoal thermal print
  ctx.fillStyle = "#22211E";
  ctx.font = "700 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textBaseline = "top";
  ctx.fillText(`CHIT #${numStr}`, pad, 16);

  ctx.textAlign = "right";
  ctx.fillStyle = "#5B5850";
  ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("07:45 AM", canvas.width - pad, 20);
  ctx.textAlign = "left";

  // Dotted thermal rule
  ctx.fillStyle = "#48453E";
  ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("---------------------------", pad, 44);

  ctx.fillStyle = "#22211E";
  ctx.font = "700 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("TODAY'S MISSION", pad, 66);

  ctx.font = "600 15px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`· ${pair[0]}`, pad, 94);
  ctx.fillText(`· ${pair[1]}`, pad, 120);

  // Subtle monospace footer barcode
  const barY = 158;
  ctx.fillStyle = "#2C2B27";
  for (let i = 0; i < 34; i++) {
    const bw = (i * 7 + ticketNumber) % 3 === 0 ? 4 : 2;
    const bx = pad + i * 8;
    if (bx + bw < canvas.width - pad) {
      ctx.fillRect(bx, barY, bw, 22);
    }
  }

  ctx.fillStyle = "#6C685F";
  ctx.font = "500 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("MAKEABLE · 58MM THERMAL · NO CLOUD", pad, 190);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function ThermalReceiptSlot({
  position,
  tiltRad,
  slotWidthMm,
  ticketNumber,
  advanceRef,
}: {
  position: [number, number, number];
  tiltRad: number;
  slotWidthMm: number;
  ticketNumber: number;
  advanceRef: React.MutableRefObject<number>;
}) {
  const paperGroupRef = useRef<THREE.Group>(null);
  const paperWidthMm = Math.max(24, slotWidthMm - 4.5);
  const peekHeightMm = 18.5;

  const paperGeo = useMemo(
    () => createCurledReceiptGeometry(paperWidthMm, peekHeightMm),
    [paperWidthMm],
  );
  const paperTex = useMemo(
    () => createThermalPaperTexture(ticketNumber),
    [ticketNumber],
  );

  useEffect(() => {
    return () => {
      paperGeo.dispose();
    };
  }, [paperGeo]);

  useEffect(() => {
    return () => {
      paperTex?.dispose();
    };
  }, [paperTex]);

  useFrame((state) => {
    if (!paperGroupRef.current) return;
    const feedLift = advanceRef.current * 4.5 * MM_TO_WORLD;
    const microFlutter = Math.sin(state.clock.getElapsedTime() * 1.6) * 0.004;
    paperGroupRef.current.position.y = 0.002 + feedLift;
    paperGroupRef.current.rotation.x = microFlutter;
  });

  const toothCount = Math.max(12, Math.min(26, Math.floor(slotWidthMm / 2.4)));
  const slotW = slotWidthMm * MM_TO_WORLD;

  return (
    <group position={position} rotation={[tiltRad, 0, 0]}>
      {/* Recessed brushed stainless / warm brass outer tear-bar surround */}
      <mesh position={[0, -0.002, 0]} castShadow receiveShadow>
        <boxGeometry args={[slotW + 0.055, 0.012, 0.088]} />
        <meshPhysicalMaterial
          color="#C9CCCA"
          metalness={0.92}
          roughness={0.26}
          clearcoat={0.14}
        />
      </mesh>

      {/* Warm machined brass inner tear-bar blade lip */}
      <mesh position={[0, 0.0045, 0.022]} castShadow>
        <boxGeometry args={[slotW + 0.02, 0.005, 0.018]} />
        <meshStandardMaterial color="#D4A84E" metalness={0.9} roughness={0.22} />
      </mesh>

      {/* Dark recessed paper feed throat */}
      <mesh position={[0, 0.002, -0.002]}>
        <boxGeometry args={[slotW, 0.014, 0.032]} />
        <meshStandardMaterial color="#151614" roughness={0.95} />
      </mesh>

      {/* Fine serrated brass tear teeth along front lip */}
      <group position={[0, 0.0085, 0.015]}>
        {Array.from({ length: toothCount }).map((_, idx) => {
          const tx =
            ((idx / Math.max(1, toothCount - 1)) - 0.5) * (slotW - 0.024);
          return (
            <mesh key={idx} position={[tx, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[0.0065, 0.011, 3]} />
              <meshStandardMaterial
                color="#D9B15E"
                metalness={0.92}
                roughness={0.2}
              />
            </mesh>
          );
        })}
      </group>

      {/* Softly curled cream thermal paper ticket peeking 18.5mm out of slot */}
      <group ref={paperGroupRef} position={[0, 0.002, -0.002]}>
        <mesh geometry={paperGeo} scale={MM_TO_WORLD} castShadow receiveShadow>
          <meshStandardMaterial
            map={paperTex ?? null}
            color="#FAF6EC"
            roughness={0.84}
            metalness={0.0}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Heirloom Braun / B&O recessed circular NFC token landing pad with milled brass target rings */
function NfcLandingPad({
  position,
  tiltRad,
  radiusMm,
  isDarkShell,
  isRunning,
  activePulseKey,
}: {
  position: [number, number, number];
  tiltRad: number;
  radiusMm: number;
  isDarkShell: boolean;
  isRunning: boolean;
  activePulseKey: number;
}) {
  const glowMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const pulseBoostRef = useRef(0);
  const lastPulseKeyRef = useRef(activePulseKey);

  if (lastPulseKeyRef.current !== activePulseKey) {
    lastPulseKeyRef.current = activePulseKey;
    pulseBoostRef.current = 1;
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    pulseBoostRef.current = THREE.MathUtils.lerp(
      pulseBoostRef.current,
      0,
      1 - Math.exp(-dt * 3.5),
    );
    if (glowMatRef.current) {
      const t = state.clock.getElapsedTime();
      const breathe = 0.5 + 0.5 * Math.sin(t * (isRunning ? 2.4 : 1.2));
      glowMatRef.current.emissiveIntensity =
        (isRunning ? 0.85 : 0.38) + breathe * 0.45 + pulseBoostRef.current * 1.4;
    }
  });

  const r = radiusMm * MM_TO_WORLD;

  return (
    <group position={position} rotation={[tiltRad, 0, 0]}>
      {/* Outer chamfered dark recess dish */}
      <mesh position={[0, -0.004, 0]} receiveShadow>
        <cylinderGeometry args={[r * 1.04, r * 1.0, 0.012, 64]} />
        <meshStandardMaterial
          color={isDarkShell ? "#1D1916" : "#2B2926"}
          roughness={0.62}
          metalness={0.18}
        />
      </mesh>

      {/* Subtle warm glowing indicator halo tucked cleanly around the outer perimeter */}
      <mesh position={[0, 0.0025, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r * 0.99, 0.0042, 12, 64]} />
        <meshStandardMaterial
          ref={glowMatRef}
          color="#F5B257"
          emissive="#FA9732"
          emissiveIntensity={0.65}
          roughness={0.25}
        />
      </mesh>

      {/* Recessed velvet-matte ceramic/slate token landing bed */}
      <mesh position={[0, 0.0028, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[r * 0.95, 64]} />
        <meshPhysicalMaterial
          color={isDarkShell ? "#27211C" : "#35332E"}
          roughness={0.76}
          metalness={0.08}
          clearcoat={0.08}
        />
      </mesh>

      {/* 3 Concentric Precision-Milled Brass Target Rings (#D4A84E) */}
      {[0.82, 0.56, 0.3].map((scale, idx) => (
        <mesh
          key={idx}
          position={[0, 0.0038, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
        >
          <torusGeometry
            args={[r * scale, idx === 0 ? 0.0048 : 0.0034, 12, 64]}
          />
          <meshStandardMaterial
            color="#D4A84E"
            metalness={0.93}
            roughness={0.22}
          />
        </mesh>
      ))}

      {/* Center Milled Brass Pinpoint & 4 Cardinal Hairline Ticks */}
      <mesh position={[0, 0.0042, 0]}>
        <cylinderGeometry args={[r * 0.065, r * 0.065, 0.003, 24]} />
        <meshStandardMaterial color="#D4A84E" metalness={0.94} roughness={0.2} />
      </mesh>
      {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((angle, idx) => (
        <mesh
          key={idx}
          position={[
            Math.cos(angle) * r * 0.69,
            0.0039,
            Math.sin(angle) * r * 0.69,
          ]}
          rotation={[0, -angle, 0]}
        >
          <boxGeometry args={[r * 0.12, 0.0022, 0.004]} />
          <meshStandardMaterial color="#D4A84E" metalness={0.92} roughness={0.24} />
        </mesh>
      ))}
    </group>
  );
}

/** Bake the light falloff once. Each emitter has a hot core and a wider overlapping halo. */
function createDiffuserTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 640;
  const ctx = canvas.getContext("2d")!;
  const pitch = canvas.width / 5;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const x = (col + 0.5) * pitch;
      const y = (row + 0.5) * pitch;
      const radius = pitch * 0.83;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, "#fffdeaff");
      glow.addColorStop(0.16, "#fff2caff");
      glow.addColorStop(0.34, "#ffda88ed");
      glow.addColorStop(0.55, "#ffad4e88");
      glow.addColorStop(0.8, "#ff91382e");
      glow.addColorStop(1, "#ff913800");
      ctx.fillStyle = glow;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function AmbientLightMatrix({
  position,
  tiltRad,
  widthMm,
  depthMm,
  baseGlowHex,
  warmthStep,
  isRunning,
}: {
  position: [number, number, number];
  tiltRad: number;
  widthMm: number;
  depthMm: number;
  baseGlowHex: string;
  warmthStep: number;
  isRunning: boolean;
}) {
  const w = widthMm * MM_TO_WORLD;
  const d = depthMm * MM_TO_WORLD;
  const field = useMemo(createDiffuserTexture, []);
  useEffect(() => () => field.dispose(), [field]);

  const lens = useRef<THREE.MeshStandardMaterial>(null);
  const lights = useRef<THREE.MeshBasicMaterial>(null);
  const warmth = useMemo(() => {
    const palette = ["#ff783e", "#ffa758", "#ffcb82", "#fff8dd", "#ffdaaa"];
    const step = THREE.MathUtils.euclideanModulo(warmthStep + (isRunning ? 3 : 1), palette.length);
    return new THREE.Color(palette[step]);
  }, [warmthStep, isRunning]);

  useFrame(({ clock }, delta) => {
    if (!lights.current || !lens.current) return;
    const breath = Math.sin(clock.elapsedTime * (isRunning ? 1.15 : 0.63));
    lights.current.color.lerp(warmth, 1 - Math.exp(-delta * 6));
    lights.current.opacity = 0.94 + 0.055 * breath;
    lens.current.emissiveIntensity = 0.55 + 0.12 * breath;
  });

  return (
    <group position={position} rotation={[tiltRad, 0, 0]}>
      <mesh position={[0, -0.004, 0]} receiveShadow>
        <boxGeometry args={[w + 0.018, 0.014, d + 0.018]} />
        <meshStandardMaterial color="#84705A" roughness={0.45} metalness={0.42} />
      </mesh>
      <mesh position={[0, 0.0034, 0]}>
        <boxGeometry args={[w, 0.005, d]} />
        <meshStandardMaterial
          ref={lens}
          color="#935632"
          emissive={baseGlowHex}
          emissiveIntensity={0.55}
          roughness={0.64}
        />
      </mesh>
      <mesh position={[0, 0.0062, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial ref={lights} map={field} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Machined knurled brass SMA bulkhead collar + stubby 915MHz rubber-ducky LoRa antenna */
function LoraSmaAntenna({
  position,
}: {
  position: [number, number, number];
}) {
  return (
    <group position={position}>
      {/* Recessed dark EPDM bulkhead sealing washer */}
      <mesh position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.048, 0.052, 0.008, 24]} />
        <meshStandardMaterial color="#1D1F1E" roughness={0.82} />
      </mesh>

      {/* Machined Hex Brass SMA Bulkhead Locknut */}
      <mesh position={[0, 0.018, 0]} castShadow>
        <cylinderGeometry args={[0.044, 0.044, 0.022, 6]} />
        <meshStandardMaterial color="#D4A84E" metalness={0.92} roughness={0.24} />
      </mesh>

      {/* Knurled Brass SMA Coupling Collar */}
      <mesh position={[0, 0.048, 0]} castShadow>
        <cylinderGeometry args={[0.041, 0.041, 0.038, 32]} />
        <meshStandardMaterial color="#DFB664" metalness={0.94} roughness={0.28} />
      </mesh>
      {/* Fine collar groove rings */}
      {[0.036, 0.06].map((ry, i) => (
        <mesh key={i} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.0415, 0.0025, 8, 28]} />
          <meshStandardMaterial color="#B98D3B" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}

      {/* Matte Black Elastomer Strain-Relief Boot with Flex Ribs */}
      <mesh position={[0, 0.092, 0]} castShadow>
        <cylinderGeometry args={[0.044, 0.046, 0.052, 24]} />
        <meshStandardMaterial color="#1E201F" roughness={0.78} metalness={0.05} />
      </mesh>
      {[0.08, 0.094, 0.108].map((ry, i) => (
        <mesh key={i} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.045, 0.0032, 8, 24]} />
          <meshStandardMaterial color="#151716" roughness={0.85} />
        </mesh>
      ))}

      {/* Tapered Stubby 915MHz Matte Black Rubber-Ducky Mast (~42mm tall) */}
      <mesh position={[0, 0.295, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.029, 0.043, 0.36, 28]} />
        <meshStandardMaterial color="#232524" roughness={0.68} metalness={0.06} />
      </mesh>

      {/* Vermilion 915MHz RF Band Accent Ring near Crown */}
      <mesh position={[0, 0.445, 0]}>
        <cylinderGeometry args={[0.0305, 0.031, 0.014, 28]} />
        <meshStandardMaterial color="#FA511B" roughness={0.38} />
      </mesh>

      {/* Rounded Elastomer Tip Dome */}
      <mesh position={[0, 0.475, 0]} castShadow>
        <sphereGeometry args={[0.029, 24, 16]} />
        <meshStandardMaterial color="#232524" roughness={0.66} metalness={0.06} />
      </mesh>
    </group>
  );
}
