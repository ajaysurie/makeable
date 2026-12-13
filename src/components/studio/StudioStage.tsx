"use client";

import React, {
  Component,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import type {
  CameraPresetId,
  DeviceDesign,
  DeviceSimulationState,
  FormFactorId,
  RenderStudioSettings,
} from "@/types/hardware";
import { getScaleCardTexture, MATERIAL_META } from "@/lib/cad/materials";
import { createRoundedRectShape, MM_TO_WORLD } from "@/lib/cad/enclosureGeometry";
import {
  HardwareModel,
  type DimensionDragKey,
  type MeshPartId,
} from "@/components/studio/HardwareModel";

export interface StudioStageHandle {
  captureSnapshot: (
    options: RenderStudioSettings,
    design: DeviceDesign,
  ) => Promise<string | null>;
  resetCamera: () => void;
}

export interface StudioStageProps {
  design: DeviceDesign;
  sim: DeviceSimulationState;
  explode: number;
  cameraPreset: CameraPresetId;
  renderTreatment: RenderStudioSettings["treatment"];
  printBedMode: boolean;
  sheetOpen: boolean;
  dockCompact: boolean;
  hoveredPart: MeshPartId | null;
  selectedPart: MeshPartId | null;
  activeDimensionDrag?: DimensionDragKey;
  partLabels?: Partial<Record<MeshPartId, { name: string; priceUsd?: number }>>;
  stageRef?: React.Ref<StudioStageHandle>;
  /** Compact container-filling preview mode (e.g. 390px inline Twist This drawer) */
  embedded?: boolean;
  /** Optional custom backdrop tint hex (especially for embedded gallery previews) */
  backdropHex?: string;
  onHoverPart?: (part: MeshPartId | null) => void;
  onSelectPart?: (part: MeshPartId | null) => void;
  onTurnEncoder?: (deltaSteps: number) => void;
  onPressKey?: (keyIndex: number) => void;
  onSimPatch?: (patch: Partial<DeviceSimulationState>) => void;
  onCameraUserOrbit?: () => void;
}

const CAMERA_FOV = 30;

const TREATMENT_BG: Record<RenderStudioSettings["treatment"], string> = {
  catalog: "#E8E6E0",
  desk: "#DFDCD4",
  translucent: "#E2E6E5",
  assembly: "#E4E2DB",
};

/** Procedurally modeled ISO-7810 Scale Card (85.6 × 53.98 × 0.8 mm) & Cedar Drafting Pencil (175 × 7 mm) */
function DeskScaleProps({
  deviceWidthMm,
  deviceDepthMm,
}: {
  deviceWidthMm: number;
  deviceDepthMm: number;
}) {
  const cardTexture = useMemo(() => getScaleCardTexture(), []);

  const cardGeo = useMemo(() => {
    const shape = createRoundedRectShape(85.6, 53.98, 3.18);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.8,
      bevelEnabled: false,
      curveSegments: 16,
    });
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      geo.translate(0, -geo.boundingBox.min.y, 0);
    }
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      cardGeo.dispose();
    };
  }, [cardGeo]);

  const cardX = -(deviceWidthMm * 0.5 + 58) * MM_TO_WORLD;
  const cardZ = (deviceDepthMm * 0.14) * MM_TO_WORLD;
  const pencilX = (deviceWidthMm * 0.5 + 34) * MM_TO_WORLD;
  const pencilZ = 0.04;

  return (
    <group>
      {/* ISO-7810 Standard Scale Reference Card (85.6 × 53.98 × 0.8 mm) */}
      <group position={[cardX, 0.001, cardZ]} rotation={[0, 0.09, 0]}>
        <mesh geometry={cardGeo} scale={MM_TO_WORLD} castShadow receiveShadow>
          <meshStandardMaterial color="#E6E1D4" roughness={0.74} />
        </mesh>
        <mesh position={[0, 0.0085, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[85.6 * MM_TO_WORLD, 53.98 * MM_TO_WORLD]} />
          <meshStandardMaterial
            map={cardTexture ?? null}
            roughness={0.78}
            metalness={0.02}
          />
        </mesh>
      </group>

      {/* Hexagonal Cedar Drafting Pencil (175 × 7 mm) */}
      <group position={[pencilX, 0.035, pencilZ]} rotation={[0, -0.14, 0]}>
        {/* Painted sage-graphite hexagonal cedar shaft (142 mm) */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.035, 0.035, 1.42, 6]} />
          <meshStandardMaterial color="#3E433E" roughness={0.48} metalness={0.05} />
        </mesh>
        {/* Sharpened natural cedar wood cone (18 mm) */}
        <mesh position={[0, 0, 0.8]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.011, 0.035, 0.18, 16]} />
          <meshStandardMaterial color="#CFA173" roughness={0.68} />
        </mesh>
        {/* Dark graphite lead point (6 mm) */}
        <mesh position={[0, 0, 0.92]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.002, 0.011, 0.06, 12]} />
          <meshStandardMaterial color="#212221" roughness={0.35} metalness={0.28} />
        </mesh>
        {/* Crimped brass ferrule (12 mm) */}
        <mesh position={[0, 0, -0.77]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.12, 20]} />
          <meshStandardMaterial color="#CFA64B" metalness={0.88} roughness={0.26} />
        </mesh>
        {/* Muted terracotta rubber eraser (9 mm) */}
        <mesh position={[0, 0, -0.87]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.033, 0.034, 0.09, 18]} />
          <meshStandardMaterial color="#C86D58" roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

/** Smoothly choreographs per-form hero cameras, print-bed framing, and optical sheet-open shift */
function CameraChoreographer({
  form,
  dimensions,
  trayMugPlaced,
  cameraPreset,
  printBedMode,
  sheetOpen,
  dockCompact,
  embedded,
  hasPaper,
  hasAntenna,
  isTile,
  explode,
  deviceSpan,
  resetNonce,
  orbitEnabled,
  onUserOrbit,
}: {
  form: FormFactorId;
  dimensions: DeviceDesign["dimensions"];
  trayMugPlaced: boolean;
  cameraPreset: CameraPresetId;
  printBedMode: boolean;
  sheetOpen: boolean;
  dockCompact: boolean;
  embedded: boolean;
  hasPaper: boolean;
  hasAntenna: boolean;
  isTile: boolean;
  explode: number;
  deviceSpan: number;
  resetNonce: number;
  orbitEnabled: boolean;
  onUserOrbit?: () => void;
}) {
  const { camera, size } = useThree();
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const mobile = embedded || size.width < 768;
  const left = embedded ? 0 : mobile ? 16 : dockCompact ? 100 : 276;
  const right = embedded ? 0 : mobile ? 16 : sheetOpen ? 432 : 24;
  const padPx = embedded ? 44 : mobile ? 88 : 112;
  const available = Math.max(150, size.width - left - right - padPx);
  const focalLength = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)));
  const fitWidth = deviceSpan * (isTile ? 1.36 : 1.28) * focalLength / available;

  const hasInitializedRef = useRef(false);
  const pendingSnapRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const animRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  }>({
    active: false,
    elapsed: 0,
    duration: 0.52,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  });

  useEffect(() => {
    const scale = Math.max(0.88, Math.min(1.55, deviceSpan / 0.94));
    const target = new THREE.Vector3(0, 0.12 + explode * 0.34, 0);
    const pos = new THREE.Vector3();
    const heightScale = embedded ? 1.0 : Math.max(1, 790 / size.height);
    let usedOrbitShift = false;

    const placeOrbitCamera = (
      azimDeg: number,
      elevDeg: number,
      radius: number,
      targetY: number,
    ) => {
      usedOrbitShift = true;
      const azim = THREE.MathUtils.degToRad(azimDeg);
      const elev = THREE.MathUtils.degToRad(elevDeg);
      const shift = embedded ? 0 : ((right - left) * 0.5 * radius) / focalLength;
      target.set(shift * Math.cos(azim), targetY, -shift * Math.sin(azim));
      pos.set(
        target.x + Math.sin(azim) * Math.cos(elev) * radius,
        target.y + Math.sin(elev) * radius,
        target.z + Math.cos(azim) * Math.cos(elev) * radius,
      );
    };

    if (printBedMode) {
      target.set(0, 0.04, 0.04);
      pos.set(0.24, 3.12, 2.72);
    } else if (form === "lantern") {
      const hWorld = (dimensions.height || 142) * MM_TO_WORLD;
      // Target at Y ≈ 0.68 world units so the 142mm dome clears the top Spark Bar with 55px+ margin
      const baseTargetY = (68 / 142) * hWorld;
      const shortViewportPad = embedded ? 1.0 : Math.max(1.0, 840 / Math.max(540, size.height));
      // Full 142mm lantern occupies ~58-60% of viewport height with generous top/bottom chrome clearance
      const fitH =
        ((hWorld / (2 * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)))) /
          (embedded ? 0.68 : 0.55)) *
        shortViewportPad;
      switch (cameraPreset) {
        case "hero": {
          // Azimuth 29°, elevation 13°, generous vertical FOV framing clearing Spark Bar & pagination
          const r = Math.max(fitWidth * 0.85, fitH * (1 + explode * 0.34));
          placeOrbitCamera(29, 13, r, baseTargetY + explode * 0.34);
          break;
        }
        case "assembly": {
          const r = Math.max(fitWidth * 0.92, fitH * 1.34);
          placeOrbitCamera(32, 17, r, baseTargetY + Math.max(0.28, explode * 0.38));
          break;
        }
        case "pcb": {
          target.set(0, 0.25, 0);
          pos.set(0, 2.85, 0.28);
          break;
        }
        case "isometric": {
          placeOrbitCamera(45, 30, Math.max(fitH * 1.12, 3.6), baseTargetY + explode * 0.3);
          break;
        }
        case "scale": {
          target.set(-0.08, baseTargetY * 0.85, 0);
          pos.set(0.62, 2.05, 3.85);
          break;
        }
      }
    } else if (form === "gauge") {
      const dWorld = (dimensions.width || 118) * MM_TO_WORLD;
      const dialTargetY = dWorld * 0.52;
      const fitH =
        (dWorld / (2 * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)))) /
        (embedded ? 0.72 : 0.62);
      switch (cameraPreset) {
        case "hero": {
          // Frontal 17° when assembled; smoothly swings to 56° side 3/4 when explode > 0.15 so cobalt SG90 stands in open silhouette
          const exBlend = THREE.MathUtils.smoothstep(explode, 0.12, 0.52);
          const az = THREE.MathUtils.lerp(17, 56, exBlend);
          const el = THREE.MathUtils.lerp(9, 18, exBlend);
          const r = Math.max(
            fitWidth * THREE.MathUtils.lerp(0.88, 1.34, exBlend),
            fitH * (1 + exBlend * 0.36),
          );
          placeOrbitCamera(az, el, r, dialTargetY);
          break;
        }
        case "assembly": {
          // Dedicated crisp 3/4 side view (az=56°, el=18°) revealing every coaxial exploded layer including cobalt SG90 servo
          const r = Math.max(fitWidth * 1.34, fitH * 1.36);
          placeOrbitCamera(56, 18, r, dialTargetY);
          break;
        }
        case "pcb": {
          placeOrbitCamera(145, 18, fitH * 1.1, dialTargetY);
          break;
        }
        case "isometric": {
          placeOrbitCamera(42, 28, fitH * 1.16, dialTargetY);
          break;
        }
        case "scale": {
          target.set(-0.08, dialTargetY * 0.85, 0);
          pos.set(0.42, 1.65, 3.15);
          break;
        }
      }
    } else if (form === "tray") {
      const dWorld = (dimensions.width || 116) * MM_TO_WORLD;
      const mugLift = trayMugPlaced ? 0.16 : 0;
      const baseTargetY = 0.05 + mugLift;
      // Pulled back ~16% (2.38 -> 2.78, +6% when mug placed) so mug rim clears Spark Bar & dish clears pagination dots
      const baseDist = Math.max(
        fitWidth * 1.08,
        dWorld * (embedded ? 2.48 : 2.78) * (trayMugPlaced ? 1.06 : 1.0) * heightScale,
      );
      switch (cameraPreset) {
        case "hero": {
          // Azimuth -34°, elevation 44°, generous headroom for ceramic mug & clean bottom dish margin
          placeOrbitCamera(-34, 44, baseDist * (1 + explode * 0.18), baseTargetY + explode * 0.22);
          break;
        }
        case "assembly": {
          placeOrbitCamera(-30, 28, baseDist * 1.1, 0.24 + explode * 0.12);
          break;
        }
        case "pcb": {
          target.set(0, 0.06, 0);
          pos.set(0, 2.6, 0.08);
          break;
        }
        case "isometric": {
          placeOrbitCamera(-45, 35.26, baseDist * 1.04, baseTargetY + explode * 0.2);
          break;
        }
        case "scale": {
          target.set(-0.08, 0.08, 0.02);
          pos.set(0.28, 2.35, 2.15);
          break;
        }
      }
    } else if (form === "wand") {
      const lWorld = (dimensions.width || 148) * MM_TO_WORLD;
      const baseDist = Math.max(fitWidth * 0.96, lWorld * (embedded ? 1.85 : 2.08) * heightScale);
      switch (cameraPreset) {
        case "hero": {
          // Astra spec: Azimuth 36°, elevation 27° (with wand yawed -14°, nose points upper right)
          placeOrbitCamera(36, 27, baseDist * (1 + explode * 0.16), 0.14 + explode * 0.08);
          break;
        }
        case "assembly": {
          placeOrbitCamera(34, 22, baseDist * 1.18, 0.16 + explode * 0.1);
          break;
        }
        case "pcb": {
          target.set(0, 0.12, 0);
          pos.set(0, 2.85, 0.15);
          break;
        }
        case "isometric": {
          placeOrbitCamera(45, 35.26, baseDist * 1.08, 0.14 + explode * 0.08);
          break;
        }
        case "scale": {
          target.set(-0.08, 0.1, 0.02);
          pos.set(0.45, 2.25, 2.35);
          break;
        }
      }
    } else {
      switch (cameraPreset) {
        case "hero": {
          // Classic forms: keep silhouette cleanly framed between dock and sheet
          const distance = hasPaper ? 2.82 : hasAntenna ? 2.73 : isTile ? 2.78 : 2.57;
          const lift = hasPaper ? 0.30 : hasAntenna ? 0.26 : isTile ? 0.04 : 0.10;
          const r = Math.max(fitWidth, distance * scale * heightScale * (embedded ? 0.84 : 1));
          placeOrbitCamera(26, 40, r, lift + explode * 0.36);
          break;
        }
        case "isometric": {
          const r = 2.45 * scale;
          const elev = (35.26 * Math.PI) / 180;
          const azim = (45 * Math.PI) / 180;
          target.set(-0.06, 0.1 + explode * 0.34, 0);
          pos.set(
            target.x + Math.sin(azim) * Math.cos(elev) * r,
            Math.sin(elev) * r + 0.1 + explode * 0.35,
            target.z + Math.cos(azim) * Math.cos(elev) * r,
          );
          break;
        }
        case "pcb": {
          target.set(0, 0.08 + explode * 0.28, 0.03);
          pos.set(0, 2.48 * scale, 0.09);
          break;
        }
        case "assembly": {
          const lift = 0.14 + Math.max(0.38, explode * 0.54);
          const r = (2.74 + explode * 0.48) * scale;
          const elev = (27 * Math.PI) / 180;
          const azim = (32 * Math.PI) / 180;
          target.set(-0.06, lift, 0);
          pos.set(
            target.x + Math.sin(azim) * Math.cos(elev) * r,
            lift + Math.sin(elev) * r,
            target.z + Math.cos(azim) * Math.cos(elev) * r,
          );
          break;
        }
        case "scale": {
          target.set(-0.1, 0.06, 0.02);
          pos.set(0.28, 2.38 * scale, 2.15 * scale);
          break;
        }
      }
    }

    // Optically center the hero object in the open viewport when the right sheet is open
    if (!embedded && sheetOpen && !usedOrbitShift && (printBedMode || cameraPreset !== "hero")) {
      const viewDir = new THREE.Vector3().subVectors(target, pos).normalize();
      const rightVec = new THREE.Vector3().crossVectors(viewDir, new THREE.Vector3(0, 1, 0)).normalize();
      const shift = printBedMode ? 0.46 : cameraPreset === "pcb" ? 0.32 : 0.28;
      target.addScaledVector(rightVec, shift);
      pos.addScaledVector(rightVec, shift);
    }

    // Snap immediately on first valid layout so tall forms like Wane never appear mid-zoom from default box framing
    if (!hasInitializedRef.current && size.width > 0 && size.height > 0) {
      camera.position.copy(pos);
      camera.lookAt(target);
      if (controlsRef.current) {
        controlsRef.current.target.copy(target);
        controlsRef.current.update();
        hasInitializedRef.current = true;
        pendingSnapRef.current = null;
      } else {
        pendingSnapRef.current = { pos: pos.clone(), target: target.clone() };
      }
      animRef.current.active = false;
      return;
    }

    const currentTarget = controlsRef.current
      ? controlsRef.current.target.clone()
      : new THREE.Vector3(0, 0.12, 0);

    animRef.current = {
      active: true,
      elapsed: 0,
      duration: 0.52,
      fromPos: camera.position.clone(),
      toPos: pos,
      fromTarget: currentTarget,
      toTarget: target,
    };
  }, [
    form, dimensions.width, dimensions.depth, dimensions.height, trayMugPlaced,
    cameraPreset, printBedMode, sheetOpen, embedded, explode, deviceSpan, resetNonce, camera,
    left, right, fitWidth, focalLength, hasPaper, hasAntenna, isTile, size.width, size.height,
  ]);

  useFrame((_, delta) => {
    if (pendingSnapRef.current && controlsRef.current) {
      camera.position.copy(pendingSnapRef.current.pos);
      controlsRef.current.target.copy(pendingSnapRef.current.target);
      controlsRef.current.update();
      pendingSnapRef.current = null;
      hasInitializedRef.current = true;
      return;
    }

    const a = animRef.current;
    if (!a.active) return;

    a.elapsed += Math.min(delta, 0.05);
    const t = Math.min(1, a.elapsed / a.duration);
    // Cubic ease-out
    const ease = 1 - Math.pow(1 - t, 3);

    camera.position.lerpVectors(a.fromPos, a.toPos, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerpVectors(a.fromTarget, a.toTarget, ease);
      controlsRef.current.update();
    }

    if (t >= 1) {
      a.active = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      dampingFactor={0.075}
      minDistance={0.65}
      maxDistance={Math.max(8.5, fitWidth * 1.35)}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => {
        animRef.current.active = false;
        onUserOrbit?.();
      }}
    />
  );
}

/** Exposes the live WebGL renderer canvas up to StudioStage for high-res snapshot exports */
function GlCaptureBridge({
  glCanvasRef,
}: {
  glCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
}) {
  const { gl } = useThree();
  useEffect(() => {
    glCanvasRef.current = gl.domElement;
    return () => {
      glCanvasRef.current = null;
    };
  }, [gl, glCanvasRef]);
  return null;
}

/** Clean WebGL Error Boundary so devices without GPU acceleration never crash */
class StageErrorBoundary extends Component<
  { children: React.ReactNode; design: DeviceDesign },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; design: DeviceDesign }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      const { design } = this.props;
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#E8E6E0] p-8">
          <div className="instrument max-w-md p-6 text-center">
            <div className="engraved-label mb-2">WEBGL VIEWPORT UNAVAILABLE</div>
            <h3 className="font-display text-lg font-semibold text-[#232421]">
              {design.name} ({design.code})
            </h3>
            <p className="mt-2 text-sm text-[#62635D]">
              Interactive 3D rendering requires hardware-accelerated WebGL. Your parametric
              BOM, OpenSCAD, and STL exports remain fully operational.
            </p>
            <div className="mono-num mt-4 rounded-lg bg-[#E7E5DF] px-3 py-2 text-xs text-[#232421]">
              {design.dimensions.width} × {design.dimensions.depth} ×{" "}
              {design.dimensions.height} mm · {MATERIAL_META[design.finish].label}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const StudioStage = forwardRef<StudioStageHandle, StudioStageProps>(
  function StudioStage(
    {
      design,
      sim,
      explode,
      cameraPreset,
      renderTreatment,
      printBedMode,
      sheetOpen,
      dockCompact,
      hoveredPart,
      selectedPart,
      activeDimensionDrag = null,
      partLabels,
      stageRef,
      embedded = false,
      backdropHex,
      onHoverPart,
      onSelectPart,
      onTurnEncoder,
      onPressKey,
      onSimPatch,
      onCameraUserOrbit,
    },
    forwardedRef,
  ) {
    const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [knobDragging, setKnobDragging] = useState(false);
    const [resetNonce, setResetNonce] = useState(0);

    const resetCamera = useCallback(() => {
      setResetNonce((n) => n + 1);
    }, []);

    const captureSnapshot = useCallback(
      async (
        options: RenderStudioSettings,
        activeDesign: DeviceDesign,
      ): Promise<string | null> => {
        const srcCanvas = glCanvasRef.current;
        if (!srcCanvas || typeof document === "undefined") return null;

        const targetDims: Record<RenderStudioSettings["aspect"], [number, number]> = {
          "1:1": [1600, 1600],
          "4:5": [1440, 1800],
          "16:9": [1920, 1080],
        };
        const [outW, outH] = targetDims[options.aspect];

        const offscreen = document.createElement("canvas");
        offscreen.width = outW;
        offscreen.height = outH;
        const ctx = offscreen.getContext("2d");
        if (!ctx) return null;

        // 1. Studio radial backdrop matching treatment
        const bgHex = TREATMENT_BG[options.treatment] ?? "#E8E6E0";
        const grad = ctx.createRadialGradient(
          outW * 0.36,
          outH * 0.28,
          outW * 0.05,
          outW * 0.5,
          outH * 0.5,
          Math.max(outW, outH) * 0.78,
        );
        grad.addColorStop(0, "#F3F1EC");
        grad.addColorStop(0.55, bgHex);
        grad.addColorStop(1, "#D5D3CB");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, outW, outH);

        // 2. Center-cover crop of the live WebGL render
        const srcW = srcCanvas.width;
        const srcH = srcCanvas.height;
        if (srcW > 0 && srcH > 0) {
          const insetPad = options.includeSpecFrame ? Math.round(outW * 0.045) : 0;
          const destW = outW - insetPad * 2;
          const destH = outH - insetPad * 2;
          const srcAspect = srcW / srcH;
          const destAspect = destW / destH;

          let sx = 0;
          let sy = 0;
          let sw = srcW;
          let sh = srcH;

          if (srcAspect > destAspect) {
            sw = srcH * destAspect;
            sx = (srcW - sw) * 0.5;
          } else {
            sh = srcW / destAspect;
            sy = (srcH - sh) * 0.5;
          }

          ctx.drawImage(srcCanvas, sx, sy, sw, sh, insetPad, insetPad, destW, destH);
        }

        // 3. Optional Braun / Dieter Rams editorial studio specification frame
        if (options.includeSpecFrame) {
          const pad = Math.round(outW * 0.045);
          const innerPad = Math.round(outW * 0.028);

          // Crisp architectural hairline frame
          ctx.strokeStyle = "rgba(35, 36, 33, 0.16)";
          ctx.lineWidth = 2;
          ctx.strokeRect(pad, pad, outW - pad * 2, outH - pad * 2);

          // Top-left: DETENT STUDIO + vermilion dot + device code
          ctx.fillStyle = "#FA511B";
          ctx.beginPath();
          ctx.arc(pad + innerPad + 7, pad + innerPad + 9, 7, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#232421";
          ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.textBaseline = "middle";
          ctx.fillText(
            `MAKEABLE STUDIO  ·  ${activeDesign.code.toUpperCase()}`,
            pad + innerPad + 24,
            pad + innerPad + 9,
          );

          // Top-right: millimeter envelope & finish spec
          const finishLabel = MATERIAL_META[activeDesign.finish].label.toUpperCase();
          const dimText = `${activeDesign.dimensions.width} × ${activeDesign.dimensions.depth} × ${activeDesign.dimensions.height} MM  ·  ${finishLabel}`;
          ctx.fillStyle = "#62635D";
          ctx.font = "500 20px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.textAlign = "right";
          ctx.fillText(dimText, outW - pad - innerPad, pad + innerPad + 9);
          ctx.textAlign = "left";

          // Bottom hairline rule inside frame
          const footerY = outH - pad - innerPad - 64;
          ctx.strokeStyle = "rgba(35, 36, 33, 0.12)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(pad + innerPad, footerY);
          ctx.lineTo(outW - pad - innerPad, footerY);
          ctx.stroke();

          // Bottom-left: Device name & tagline
          ctx.fillStyle = "#232421";
          ctx.font = "700 40px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.textBaseline = "top";
          ctx.fillText(activeDesign.name, pad + innerPad, footerY + 14);

          ctx.fillStyle = "#62635D";
          ctx.font = "400 22px -apple-system, BlinkMacSystemFont, sans-serif";
          ctx.fillText(
            activeDesign.tagline.slice(0, 62),
            pad + innerPad,
            footerY + 62,
          );

          // Bottom-right: Treatment & Revision mark
          ctx.textAlign = "right";
          ctx.fillStyle = "#767770";
          ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillText(
            `${options.treatment.toUpperCase()} · ${options.aspect} · REV.A`,
            outW - pad - innerPad,
            footerY + 26,
          );
          ctx.fillText(
            activeDesign.printFilament.toUpperCase(),
            outW - pad - innerPad,
            footerY + 54,
          );
          ctx.textAlign = "left";
        }

        return offscreen.toDataURL("image/png");
      },
      [],
    );

    const handleValue = useMemo<StudioStageHandle>(
      () => ({ captureSnapshot, resetCamera }),
      [captureSnapshot, resetCamera],
    );

    useImperativeHandle(forwardedRef, () => handleValue, [handleValue]);
    useImperativeHandle(stageRef, () => handleValue, [handleValue]);

    const bgColor = backdropHex ?? (embedded ? "#F3F1EC" : TREATMENT_BG[renderTreatment] ?? "#E8E6E0");
    const showScaleProps =
      !embedded && !printBedMode && (cameraPreset === "scale" || renderTreatment === "desk");
    const extraVerticalMm =
      (design.features?.hasThermalPaperSlot ? 28 : 0) +
      (design.features?.hasAntenna ? 44 : 0);
    const isTallNonBox = design.form === "lantern" || design.form === "gauge";
    const deviceSpan =
      Math.max(
        design.dimensions.width,
        design.dimensions.depth,
        isTallNonBox
          ? design.dimensions.height
          : design.dimensions.height * 1.65 + extraVerticalMm,
      ) * MM_TO_WORLD;

    return (
      <div className="relative h-full w-full overflow-hidden select-none">
        <StageErrorBoundary design={design}>
          <Canvas
            shadows="percentage"
            dpr={[1, 2]}
            camera={{ fov: CAMERA_FOV, near: 0.05, far: 30, position: [0.96, 1.62, 1.88] }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.03,
            }}
            onPointerMissed={() => onSelectPart?.(null)}
          >
            <color attach="background" args={[bgColor]} />

            {/* Subtle seamless studio ambient floor — restrained directional shadow */}
            <mesh
              receiveShadow
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, -0.004, 0]}
            >
              <planeGeometry args={[18, 18]} />
              <shadowMaterial transparent opacity={0.055} color="#4A453B" />
            </mesh>

            {/* Studio Softbox HDRI Environment (Astra Relight Rig for Crisp Ceramic Contrast) */}
            <Environment resolution={256} frames={1}>
              {/* Broad upper-left warm key softbox */}
              <Lightformer
                form="rect"
                intensity={3.2}
                color="#FFF9EE"
                scale={[6.2, 4.2, 1]}
                position={[-3.6, 5.0, 2.6]}
                target={[0, 0, 0]}
              />
              {/* Narrow cool right rim strip separating white ceramic from studio floor */}
              <Lightformer
                form="rect"
                intensity={2.4}
                color="#DCEBFF"
                scale={[1.4, 4.2, 1]}
                position={[4.2, 2.6, 0.8]}
                target={[0, 0, 0]}
              />
              {/* Rear crisp edge rim strip */}
              <Lightformer
                form="rect"
                intensity={3.4}
                color="#FFFFFF"
                scale={[6.5, 0.9, 1]}
                position={[0.8, 3.4, -4.0]}
                target={[0, 0, 0]}
              />
              {/* Front soft bounce card */}
              <Lightformer
                form="rect"
                intensity={0.82}
                color="#F6F3EC"
                scale={[5.0, 2.2, 1]}
                position={[0, 0.8, 4.5]}
                target={[0, 0, 0]}
              />
              {/* Warm lower bounce reflector so dark walnut bases & satin brass rings catch legible grain & highlights */}
              <Lightformer
                form="rect"
                intensity={0.72}
                color="#F3E4CC"
                scale={[4.8, 2.2, 1]}
                position={[-1.4, -0.6, 3.2]}
                target={[0, 0.3, 0]}
              />
              {/* Overhead silk diffuser */}
              <Lightformer
                form="rect"
                intensity={1.0}
                color="#FAF8F2"
                scale={[6.0, 6.0, 1]}
                position={[0, 5.2, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              />
              {/* Dark studio negative-fill reflection card for satin aluminum contrast */}
              <Lightformer
                form="rect"
                intensity={0.02}
                color="#161817"
                scale={[2.8, 3.6, 1]}
                position={[3.8, 1.4, -0.8]}
                target={[0, 0, 0]}
              />
            </Environment>

            {/* Primary soft key directional light */}
            <directionalLight
              position={[-2.2, 5.2, 2.0]}
              intensity={1.34}
              color="#FFF9F0"
              castShadow
              shadow-mapSize-width={2048}
              shadow-mapSize-height={2048}
              shadow-camera-near={0.5}
              shadow-camera-far={12}
              shadow-camera-left={-2.2}
              shadow-camera-right={2.2}
              shadow-camera-top={2.2}
              shadow-camera-bottom={-2.2}
              shadow-bias={-0.0003}
              shadow-normalBias={0.014}
              shadow-radius={5.5}
            />

            {/* Crisp cool rim directional light */}
            <directionalLight
              position={[3.4, 2.1, -2.0]}
              intensity={0.52}
              color="#DFECFA"
            />
            <hemisphereLight args={["#FAF8F3", "#DDD3C2", 0.42]} />

            {/* Tight Localized Grounded Contact Shadows hugging bases & feet cleanly */}
            <ContactShadows
              position={[0, -0.001, 0]}
              scale={3.0}
              opacity={0.26}
              blur={1.35}
              far={0.72}
              resolution={512}
              color="#3D3830"
            />

            {/* Main Photorealistic Multi-Layer Hardware Assembly */}
            <HardwareModel
              design={design}
              sim={sim}
              explode={explode}
              cameraPreset={cameraPreset}
              printBedMode={printBedMode}
              hoveredPart={hoveredPart}
              selectedPart={selectedPart}
              activeDimensionDrag={activeDimensionDrag}
              partLabels={partLabels}
              onHoverPart={onHoverPart}
              onSelectPart={onSelectPart}
              onTurnEncoder={onTurnEncoder}
              onPressKey={onPressKey}
              onSimPatch={onSimPatch}
              onInteractionStart={() => setKnobDragging(true)}
              onInteractionEnd={() => setKnobDragging(false)}
            />

            {/* Real-World Desk Scale References (ISO-7810 Card + Cedar Drafting Pencil) */}
            {showScaleProps && (
              <DeskScaleProps
                deviceWidthMm={design.dimensions.width}
                deviceDepthMm={design.dimensions.depth}
              />
            )}

            {/* Smooth Camera Choreographer + OrbitControls */}
            <CameraChoreographer
              form={design.form}
              dimensions={design.dimensions}
              trayMugPlaced={Boolean(sim.trayMugPlaced)}
              cameraPreset={cameraPreset}
              printBedMode={printBedMode}
              sheetOpen={sheetOpen}
              dockCompact={dockCompact}
              embedded={embedded}
              isTile={design.form === "tile"}
              hasPaper={!!design.features?.hasThermalPaperSlot}
              hasAntenna={!!design.features?.hasAntenna}
              explode={explode}
              deviceSpan={deviceSpan}
              resetNonce={resetNonce}
              orbitEnabled={!knobDragging}
              onUserOrbit={onCameraUserOrbit}
            />

            <GlCaptureBridge glCanvasRef={glCanvasRef} />
          </Canvas>
        </StageErrorBoundary>
      </div>
    );
  },
);
