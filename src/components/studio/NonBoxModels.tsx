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
  createAnalogDialTexture,
  createChampagneAluminumMaterial,
  createEnclosureMaterial,
  createMugCeramicMaterial,
  createOpalMaterial,
  createPrintFilamentMaterial,
  createSatinBrassMaterial,
  createSmokedOpticsMaterial,
  createWandGripMaterial,
  createWandNoseMaterial,
  createWandShellMaterial,
  getPcbTextures,
  getPeiPlateTextures,
} from "@/lib/cad/materials";
import {
  computePlatePacking,
  getShellPrintTransform,
  MM_TO_WORLD,
  orientShellForScenePlate,
  orientShellForSlicerZUp,
} from "@/lib/cad/enclosureGeometry";
import {
  buildNonBoxAssembly,
  createEspressoMugBodyGeometry,
  createEspressoMugHandleGeometry,
  createGaugeNeedleGeometry,
  createLanternBrassCollarGeometry,
  createWandNoseBackingGeometry,
  createWandOpticalBezelGeometry,
  createWandSideLedBezelGeometry,
  createWandTriggerGeometry,
  createWandTriggerSocketGeometry,
  evaluateWandSpineSlopeRad,
  evaluateWandSurfaceY,
  evaluateWandSurfaceZ,
  getGaugeMetrics,
  getLanternMetrics,
  getTrayMetrics,
  getWandMetrics,
} from "@/lib/cad/nonBoxGeometry";

type MeshPartId = CatalogComponent["meshPartId"];

export interface NonBoxModelsProps {
  design: DeviceDesign;
  sim: DeviceSimulationState;
  explode: number;
  cameraPreset: CameraPresetId;
  printBedMode: boolean;
  hoveredPart: MeshPartId | null;
  selectedPart: MeshPartId | null;
  partLabels?: Partial<Record<MeshPartId, { name: string; priceUsd?: number }>>;
  onHoverPart?: (part: MeshPartId | null) => void;
  onSelectPart?: (part: MeshPartId | null) => void;
  onSimPatch?: (patch: Partial<DeviceSimulationState>) => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: () => void;
}

const NON_BOX_PART_NAMES: Record<MeshPartId, string> = {
  mcu: "MCU & CARRIER PCB",
  display: "ANALOG DIAL PLATE",
  encoder: "BRASS DIMMER COLLAR",
  keys: "THUMB TRIGGER SWITCH",
  sensor: "OPTICAL / THERMAL SENSOR",
  audio: "ACOUSTIC TRANSDUCER",
  battery: "LIPO CELL",
  inserts: "BRASS HARDWARE",
  magnets: "N52 MAGNETS",
  switch: "TACTILE SWITCH",
  servo: "SG90 MICRO SERVO",
  optics: "TOF OPTICAL HEAD",
  "light-ring": "ANNULAR LIGHT RING",
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/* ============================================================================
 * SHARED BAMBU 256×256MM PRINT BED PREVIEW FOR ALL 4 NON-BOX FORMS
 * Matches STL & 3MF export orientations and parallel-Z Wand packing 1:1
 * ========================================================================== */

function NonBoxPrintBed({ design }: { design: DeviceDesign }) {
  const peiTextures = useMemo(() => getPeiPlateTextures(), []);
  const printFilamentMaterial = useMemo(() => createPrintFilamentMaterial(), []);
  useEffect(() => () => printFilamentMaterial.dispose(), [printFilamentMaterial]);

  const packed = useMemo(() => {
    const asm = buildNonBoxAssembly(design);
    asm.bottom.computeBoundingBox();
    asm.top.computeBoundingBox();
    const rawTopBox = asm.top.boundingBox!.clone();
    const rawTopOffset: [number, number, number] = [
      -(rawTopBox.min.x + rawTopBox.max.x) * 0.5,
      -rawTopBox.min.y,
      -(rawTopBox.min.z + rawTopBox.max.z) * 0.5,
    ];
    // For wand lower half rotated Math.PI around X, compute matching X/Z/Y centering offset
    const bottomRotGeo = asm.bottom.clone();
    const bTransform = getShellPrintTransform(design, "bottom");
    bottomRotGeo.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(
          bTransform.sceneRotation[0],
          bTransform.sceneRotation[1],
          bTransform.sceneRotation[2],
          "XYZ",
        ),
      ),
    );
    bottomRotGeo.computeBoundingBox();
    const rotBotBox = bottomRotGeo.boundingBox!.clone();
    const rawBottomOffset: [number, number, number] = [
      -(rotBotBox.min.x + rotBotBox.max.x) * 0.5,
      -rotBotBox.min.y,
      -(rotBotBox.min.z + rotBotBox.max.z) * 0.5,
    ];
    bottomRotGeo.dispose();

    const sceneBottom = orientShellForScenePlate(asm.bottom, design, "bottom");
    const sceneTop = orientShellForScenePlate(asm.top, design, "top");

    const zBottom = orientShellForSlicerZUp(asm.bottom, design, "bottom");
    const zTop = orientShellForSlicerZUp(asm.top, design, "top");
    const layout = computePlatePacking(
      design,
      zBottom.boundingBox!,
      zTop.boundingBox!,
      12,
      256,
    );
    asm.bottom.dispose();
    asm.top.dispose();
    zBottom.dispose();
    zTop.dispose();

    const bottomMeta = getShellPrintTransform(design, "bottom");
    const topMeta = getShellPrintTransform(design, "top");

    const bBox = sceneBottom.boundingBox!;
    const tBox = sceneTop.boundingBox!;
    const bDepth = bBox.max.z - bBox.min.z;
    const tDepth = tBox.max.z - tBox.min.z;
    const wandMetrics = design.form === "wand" ? getWandMetrics(design) : null;
    const wandTriggerCutoutGeo = wandMetrics ? createWandTriggerSocketGeometry(wandMetrics) : null;
    const wandSideLedCutoutGeo = wandMetrics ? createWandSideLedBezelGeometry(wandMetrics) : null;

    return {
      sceneBottom,
      sceneTop,
      layout,
      bottomLabel: bottomMeta.plateLabel,
      topLabel: topMeta.plateLabel,
      bDepth,
      tDepth,
      rawTopOffset,
      rawBottomOffset,
      wandMetrics,
      wandTriggerCutoutGeo,
      wandSideLedCutoutGeo,
    };
  }, [
    design.form,
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.fluteCount,
    design.features?.dishDepthMm,
    design.features?.headAngleDeg,
  ]);

  useEffect(() => {
    return () => {
      packed.sceneBottom.dispose();
      packed.sceneTop.dispose();
      packed.wandTriggerCutoutGeo?.dispose();
      packed.wandSideLedCutoutGeo?.dispose();
    };
  }, [packed]);

  const [bx, bz] = packed.layout.bottomSceneOffset;
  const [tx, tz] = packed.layout.topSceneOffset;
  const isParallelZPack = packed.layout.packAxis === "z";
  // For parallel-Z layouts (Wand), push back shell label behind/above and front shell label below so zero overlap occurs
  const bottomLabelZ = isParallelZPack
    ? bz - packed.bDepth * 0.5 - 24
    : bz + packed.bDepth * 0.5 + 11;
  const topLabelZ = isParallelZPack
    ? tz + packed.tDepth * 0.5 + 22
    : tz + packed.tDepth * 0.5 + 11;
  const wm = packed.wandMetrics;
  const wandHasCrossbreedKeys =
    design.form === "wand" &&
    (Boolean(design.features?.crossbreedPartnerName) || design.controls.keyCount >= 3);

  return (
    <group>
      {/* Textured 256×256mm spring-steel PEI plate */}
      <group position={[0, -0.004, 0]}>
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
        <mesh receiveShadow position={[0, -0.015, 0]}>
          <boxGeometry args={[2.62, 0.032, 2.62]} />
          <meshStandardMaterial color="#272928" roughness={0.48} metalness={0.78} />
        </mesh>
        <mesh position={[0, 0.002, -1.32]}>
          <boxGeometry args={[0.42, 0.006, 0.09]} />
          <meshStandardMaterial color="#34332E" roughness={0.5} metalness={0.65} />
        </mesh>
      </group>

      {/* Bottom printable shell */}
      <mesh
        geometry={packed.sceneBottom}
        material={printFilamentMaterial}
        scale={MM_TO_WORLD}
        position={[bx * MM_TO_WORLD, 0.002, bz * MM_TO_WORLD]}
        castShadow
        receiveShadow
      />

      {/* Wand lower shell rear lanyard through-bore cutout detail */}
      {wm && (
        <group
          position={[
            (bx + packed.rawBottomOffset[0]) * MM_TO_WORLD,
            0.002 + packed.rawBottomOffset[1] * MM_TO_WORLD,
            (bz + packed.rawBottomOffset[2]) * MM_TO_WORLD,
          ]}
        >
          <mesh
            position={[
              wm.lanyardCenter[0] * MM_TO_WORLD,
              (-evaluateWandSurfaceY(wm, wm.lanyardCenter[0], 0, "lower") - 0.15) * MM_TO_WORLD,
              0,
            ]}
          >
            <cylinderGeometry args={[0.024, 0.024, 0.014, 20]} />
            <meshStandardMaterial color="#242624" roughness={0.92} />
          </mesh>
        </group>
      )}

      {/* Top printable shell */}
      <mesh
        geometry={packed.sceneTop}
        material={printFilamentMaterial}
        scale={MM_TO_WORLD}
        position={[tx * MM_TO_WORLD, 0.002, tz * MM_TO_WORLD]}
        castShadow
        receiveShadow
      />

      {/* Wand upper shell real printable apertures: trigger slot, speaker vents, side LED window, twin oblique nose ports */}
      {wm && (
        <group
          position={[
            (tx + packed.rawTopOffset[0]) * MM_TO_WORLD,
            0.002 + packed.rawTopOffset[1] * MM_TO_WORLD,
            (tz + packed.rawTopOffset[2]) * MM_TO_WORLD,
          ]}
        >
          {/* Recessed thumb-trigger cutout pocket on upper spine */}
          {packed.wandTriggerCutoutGeo && (
            <mesh geometry={packed.wandTriggerCutoutGeo} scale={MM_TO_WORLD}>
              <meshStandardMaterial color="#252725" roughness={0.92} />
            </mesh>
          )}
          {/* Recessed 5-LED side indicator slot on +Z flank */}
          {packed.wandSideLedCutoutGeo && (
            <mesh geometry={packed.wandSideLedCutoutGeo} scale={MM_TO_WORLD}>
              <meshStandardMaterial color="#262826" roughness={0.9} />
            </mesh>
          )}
          {/* Acoustic speaker vent slots on upper rear spine */}
          {[-2, -1, 0, 1, 2].map((i) => {
            const sx = (-50 + i * 2.8) * wm.xScale;
            const sy = evaluateWandSurfaceY(wm, sx, 0, "upper") + 0.06;
            const slope = evaluateWandSpineSlopeRad(wm, sx);
            return (
              <mesh
                key={i}
                position={[sx * MM_TO_WORLD, sy * MM_TO_WORLD, 0]}
                rotation={[0, 0, slope]}
              >
                <boxGeometry args={[0.011, 0.006, 0.072]} />
                <meshStandardMaterial color="#242624" roughness={0.92} />
              </mesh>
            );
          })}
          {/* Optional crossbreed chord keycap aperture cutouts along spine */}
          {wandHasCrossbreedKeys &&
            [-31, -20, -9, 2].map((cxCanon, idx) => {
              const kx = cxCanon * wm.xScale;
              const ky = evaluateWandSurfaceY(wm, kx, 0, "upper") + 0.06;
              const slope = evaluateWandSpineSlopeRad(wm, kx);
              return (
                <mesh
                  key={idx}
                  position={[kx * MM_TO_WORLD, ky * MM_TO_WORLD, 0]}
                  rotation={[0, 0, slope]}
                >
                  <boxGeometry args={[0.074, 0.008, 0.078]} />
                  <meshStandardMaterial color="#232523" roughness={0.92} />
                </mesh>
              );
            })}
          {/* Rear Ø4.5mm lanyard hole through-bore */}
          <mesh
            position={[
              wm.lanyardCenter[0] * MM_TO_WORLD,
              (evaluateWandSurfaceY(wm, wm.lanyardCenter[0], 0, "upper") - 0.15) * MM_TO_WORLD,
              0,
            ]}
          >
            <cylinderGeometry args={[0.024, 0.024, 0.014, 20]} />
            <meshStandardMaterial color="#242624" roughness={0.92} />
          </mesh>
          {/* Twin oblique nose optical port recesses */}
          <group
            position={[
              (wm.noseCenter[0] + wm.noseNormal[0] * 0.28) * MM_TO_WORLD,
              Math.max(wm.noseCenter[1], 3.2 * wm.yScale) * MM_TO_WORLD,
              (wm.noseCenter[2] + wm.noseNormal[2] * 0.28) * MM_TO_WORLD,
            ]}
            rotation={[0, Math.atan2(wm.noseNormal[0], wm.noseNormal[2]), 0]}
          >
            {[-0.06, 0.06].map((ox, i) => (
              <mesh key={i} position={[ox, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.041, 0.041, 0.012, 24]} />
                <meshStandardMaterial color="#232523" roughness={0.9} />
              </mesh>
            ))}
            <mesh position={[0, 0, 0.001]}>
              <boxGeometry args={[0.016, 0.062, 0.01]} />
              <meshStandardMaterial color="#2C2E2B" roughness={0.85} />
            </mesh>
          </group>
        </group>
      )}

      {/* Crisp build-plate orientation badges */}
      <Html
        position={[
          bx * MM_TO_WORLD,
          isParallelZPack ? 0.015 : 0.04,
          bottomLabelZ * MM_TO_WORLD,
        ]}
        center
        zIndexRange={[12, 0]}
      >
        <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#232421]/18 bg-[#FCFBF8]/92 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-[#232421] shadow-xs">
          {packed.bottomLabel}
        </div>
      </Html>
      <Html
        position={[
          tx * MM_TO_WORLD,
          isParallelZPack ? 0.015 : 0.04,
          topLabelZ * MM_TO_WORLD,
        ]}
        center
        zIndexRange={[12, 0]}
      >
        <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-[#232421]/18 bg-[#FCFBF8]/92 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] text-[#232421] shadow-xs">
          {packed.topLabel}
        </div>
      </Html>
    </group>
  );
}

/** Shared bidirectional floating part label pill */
function FloatingPartPill({
  part,
  position,
  partLabels,
}: {
  part: MeshPartId | null;
  position: [number, number, number];
  partLabels?: Partial<Record<MeshPartId, { name: string; priceUsd?: number }>>;
}) {
  if (!part) return null;
  const name = partLabels?.[part]?.name ?? NON_BOX_PART_NAMES[part];
  const priceUsd = partLabels?.[part]?.priceUsd;

  return (
    <Html position={position} center distanceFactor={2.6} zIndexRange={[15, 0]}>
      <div className="pointer-events-none flex select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[#232421]/15 bg-[#FCFBF8]/95 px-2.5 py-1 font-mono text-[10px] font-medium tracking-wider text-[#232421] shadow-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-[#FA511B]" />
        <span>{name}</span>
        {typeof priceUsd === "number" && (
          <span className="text-[#62635D]">· ${priceUsd.toFixed(2)}</span>
        )}
      </div>
    </Html>
  );
}

/* ============================================================================
 * 01 — LANTERN INTERACTIVE ASSEMBLY
 * Click chimney -> 25% / 50% / 75% / 100%
 * Drag brass collar -> 24 detents, 1800K..3000K + level
 * Double-click -> 780ms end-over-end hourglass flip clearing ground plane
 * ========================================================================== */

const LANTERN_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LANTERN_FRAGMENT_SHADER = `
  uniform float uFill;
  uniform float uWarmth;
  uniform float uTime;
  uniform float uFlipped;
  varying vec2 vUv;

  void main() {
    float y = mix(vUv.y, 1.0 - vUv.y, uFlipped);
    // Idle ±2.5% breathing over 5.8s period
    float breath = 1.0 + 0.025 * sin(uTime * 1.0833);

    // 1800K deep warm ember -> 3000K golden-ivory candle gradient (#FF8A35 -> #FFCC6E -> #FFF3D4)
    vec3 lower1800 = vec3(1.000, 0.435, 0.145);
    vec3 lower3000 = vec3(1.000, 0.541, 0.208); // #FF8A35
    vec3 core1800  = vec3(1.000, 0.710, 0.340);
    vec3 core3000  = vec3(1.000, 0.800, 0.431); // #FFCC6E
    vec3 menisCol  = vec3(1.000, 0.953, 0.831); // #FFF3D4
    vec3 unlitCol  = vec3(0.950, 0.840, 0.675);

    vec3 lower = mix(lower1800, lower3000, uWarmth);
    vec3 core  = mix(core1800, core3000, uWarmth);

    vec3 lit = mix(lower, core, smoothstep(0.0, 0.48, y));
    // Bright warm meniscus at fill boundary (~7mm soft transition band)
    float menisBand = exp(-pow((y - uFill) / 0.055, 2.0));
    lit = mix(lit, menisCol, menisBand * 0.9);

    float litMask = 1.0 - smoothstep(uFill - 0.045, uFill + 0.052, y);
    // Warm upward bounce scatter into upper unlit glass so chimney never reads gray
    float upperScatter = exp(-max(0.0, y - uFill) * 3.8);
    vec3 unlitWarm = mix(unlitCol * 0.56, core * 0.95, upperScatter * 0.52);
    vec3 finalCol = mix(unlitWarm, lit * (2.15 * breath), litMask);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function LanternAssembly({
  design,
  sim,
  explode,
  hoveredPart,
  selectedPart,
  partLabels,
  onHoverPart,
  onSelectPart,
  onSimPatch,
  onInteractionStart,
  onInteractionEnd,
}: NonBoxModelsProps) {
  const m = useMemo(() => getLanternMetrics(design), [
    design.dimensions.width,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.fluteCount,
  ]);

  const assembly = useMemo(() => buildNonBoxAssembly(design), [
    design.form,
    design.finish,
    design.dimensions.width,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.fluteCount,
  ]);
  useEffect(() => () => {
    assembly.bottom.dispose();
    assembly.top.dispose();
  }, [assembly]);

  const collarGeo = useMemo(
    () => createLanternBrassCollarGeometry(m.collarOuterR, 4.8),
    [m.collarOuterR],
  );
  useEffect(() => () => collarGeo.dispose(), [collarGeo]);

  const crossbreedNeedleGeo = useMemo(
    () => (design.features?.hasServoNeedle ? createGaugeNeedleGeometry(0.48) : null),
    [design.features?.hasServoNeedle],
  );
  useEffect(() => () => { crossbreedNeedleGeo?.dispose(); }, [crossbreedNeedleGeo]);

  const pedestalMat = useMemo(() => {
    const mat = createEnclosureMaterial(design.finish);
    if (design.finish === "walnut") {
      // Lift walnut base albedo cleanly without crushing the procedural wood-grain map
      mat.color.set(mat.map ? "#E8CBB0" : "#7A4E34");
      mat.roughness = 0.48;
      mat.clearcoat = 0.22;
      mat.clearcoatRoughness = 0.34;
      mat.envMapIntensity = 1.25;
    } else if (design.finish === "ceramic") {
      mat.color.set("#E9E4D8");
      mat.roughness = 0.63;
    }
    return mat;
  }, [design.finish]);
  useEffect(() => () => pedestalMat.dispose(), [pedestalMat]);

  const brassMat = useMemo(() => createSatinBrassMaterial(), []);
  useEffect(() => () => brassMat.dispose(), [brassMat]);

  const opalMat = useMemo(() => createOpalMaterial({ emissiveIntensity: 0.14 }), []);
  useEffect(() => () => opalMat.dispose(), [opalMat]);

  const tubeShaderMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uFill: { value: sim.lanternLevel ?? 0.68 },
          uWarmth: { value: sim.lanternWarmth ?? 0.62 },
          uTime: { value: 0 },
          uFlipped: { value: 0 },
        },
        vertexShader: LANTERN_VERTEX_SHADER,
        fragmentShader: LANTERN_FRAGMENT_SHADER,
      }),
    [],
  );
  useEffect(() => () => tubeShaderMat.dispose(), [tubeShaderMat]);

  const pcbTex = useMemo(() => getPcbTextures(), []);

  // Refs for smooth animation & explode choreography
  const flipRootRef = useRef<THREE.Group>(null);
  const collarGroupRef = useRef<THREE.Group>(null);
  const collarSpinRef = useRef<THREE.Group>(null);
  const tubeGroupRef = useRef<THREE.Group>(null);
  const chimneyGroupRef = useRef<THREE.Group>(null);
  const crossHandRef = useRef<THREE.Mesh>(null);
  const pointLightRef = useRef<THREE.PointLight>(null);
  const particlesRef = useRef<THREE.InstancedMesh>(null);

  const explodeCurRef = useRef(explode);
  const levelCurRef = useRef(sim.lanternLevel ?? 0.68);
  const warmthCurRef = useRef(sim.lanternWarmth ?? 0.62);
  const collarAngleCurRef = useRef((sim.lanternWarmth ?? 0.62) * Math.PI * 1.5);
  const flippedBlendRef = useRef(sim.lanternFlipped ? 1 : 0);

  // Hourglass 780ms end-over-end presentation flip animation state
  const flipAnimRef = useRef<{ active: boolean; elapsed: number }>({
    active: false,
    elapsed: 0,
  });

  // Pointer tracking for clean click vs orbit & brass collar drag cleanup
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const [draggingCollar, setDraggingCollar] = useState(false);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
    };
  }, []);

  // 36 deterministic particles inside Ø19mm glowing light tube
  const particleSeeds = useMemo(() => {
    const arr: Array<{ angle: number; radiusFrac: number; phase: number; speed: number; size: number }> = [];
    for (let i = 0; i < 36; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 1.7) * 43758.5453;
      const s3 = Math.sin(i * 39.425 + 4.1) * 43758.5453;
      const f1 = s1 - Math.floor(s1);
      const f2 = s2 - Math.floor(s2);
      const f3 = s3 - Math.floor(s3);
      arr.push({
        angle: f1 * Math.PI * 2,
        radiusFrac: 0.16 + Math.sqrt(f2) * 0.56,
        phase: f3,
        speed: 0.08 + f1 * 0.09,
        size: 0.0055 + f2 * 0.0045,
      });
    }
    return arr;
  }, []);

  const particleDummy = useMemo(() => new THREE.Object3D(), []);
  const tubeH = Math.max(20, m.tubeTopY - m.tubeBottomY);

  const targetLevel = clamp(sim.lanternLevel ?? 0.68, 0.12, 1.0);
  const targetWarmth = clamp(sim.lanternWarmth ?? 0.62, 0.0, 1.0);
  const targetCollarAngle = targetWarmth * Math.PI * 1.5;

  const handleChimneyPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleChimneyClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const down = pointerDownRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) return;

    if (explode > 0.25) {
      onSelectPart?.("light-ring");
      return;
    }

    const levels = [0.25, 0.5, 0.75, 1.0];
    const cur = sim.lanternLevel ?? 0.68;
    const next = levels.find((l) => l > cur + 0.04) ?? levels[0];
    onSimPatch?.({
      lanternLevel: next,
      lastInteractionLabel: `Lantern · ${Math.round(next * 100)}% light level`,
    });
  };

  const handleChimneyDoubleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (explode > 0.25) return;
    flipAnimRef.current = { active: true, elapsed: 0 };
    const nextFlipped = !sim.lanternFlipped;
    onSimPatch?.({
      lanternFlipped: nextFlipped,
      lanternLevel: nextFlipped ? 0.92 : 0.75,
      lastInteractionLabel: "Lantern · Hourglass inverted",
    });
  };

  const handleCollarPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (explode > 0.25) {
      onSelectPart?.("encoder");
      return;
    }

    setDraggingCollar(true);
    onInteractionStart?.();
    if (typeof document !== "undefined") {
      document.body.style.cursor = "grabbing";
    }

    let lastX = e.clientX;
    let accumPx = 0;
    const pxPerDetent = 8; // Astra spec: 1 detent per 8 horizontal CSS px, 24 detents full range
    let detentVal = Math.round(clamp(sim.lanternWarmth ?? 0.62, 0, 1) * 24);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      lastX = ev.clientX;
      accumPx += dx;
      const steps = Math.trunc(accumPx / pxPerDetent);
      if (steps !== 0) {
        accumPx -= steps * pxPerDetent;
        detentVal = clamp(detentVal + steps, 0, 24);
        const warmth = detentVal / 24;
        const level = Number((0.2 + warmth * 0.8).toFixed(2));
        const kelvin = Math.round(1800 + warmth * 1200);
        onSimPatch?.({
          lanternWarmth: warmth,
          lanternLevel: level,
          lastInteractionLabel: `Dimmer · ${kelvin}K · ${Math.round(level * 100)}%`,
        });
      }
    };

    const finish = () => {
      setDraggingCollar(false);
      onInteractionEnd?.();
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current = finish;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    // Smooth timings matching Astra spec (collar ~280ms, height ~620ms, color temp ~850ms)
    explodeCurRef.current = THREE.MathUtils.lerp(explodeCurRef.current, explode, 1 - Math.exp(-dt * 9.5));
    levelCurRef.current = THREE.MathUtils.lerp(levelCurRef.current, targetLevel, 1 - Math.exp(-dt * 5.2));
    warmthCurRef.current = THREE.MathUtils.lerp(warmthCurRef.current, targetWarmth, 1 - Math.exp(-dt * 3.8));
    collarAngleCurRef.current = THREE.MathUtils.lerp(collarAngleCurRef.current, targetCollarAngle, 1 - Math.exp(-dt * 11.5));
    flippedBlendRef.current = THREE.MathUtils.lerp(
      flippedBlendRef.current,
      sim.lanternFlipped ? 1 : 0,
      1 - Math.exp(-dt * 5.0),
    );

    const ex = explodeCurRef.current;
    const fill = levelCurRef.current;
    const warmth = warmthCurRef.current;
    const breath = 1 + 0.025 * Math.sin((t * Math.PI * 2) / 5.8);

    // Update shader uniforms
    tubeShaderMat.uniforms.uFill.value = fill;
    tubeShaderMat.uniforms.uWarmth.value = warmth;
    tubeShaderMat.uniforms.uTime.value = t;
    tubeShaderMat.uniforms.uFlipped.value = flippedBlendRef.current;

    // Subtle warm opal glow & rich internal pointLight modulation
    opalMat.emissiveIntensity = (0.04 + fill * 0.14) * breath;
    opalMat.emissive.setHSL(0.08 + warmth * 0.022, 0.94 - warmth * 0.16, 0.63 + warmth * 0.08);
    if (pointLightRef.current) {
      pointLightRef.current.intensity = (0.55 + fill * 1.45) * breath;
      pointLightRef.current.color.setHSL(0.075 + warmth * 0.028, 0.94 - warmth * 0.18, 0.66);
    }

    // Explode choreography: pedestal 0, collar +12mm, LED tube +32mm, chimney +68mm
    if (collarGroupRef.current) {
      collarGroupRef.current.position.y = (m.collarCenterY + ex * 12) * MM_TO_WORLD;
    }
    if (collarSpinRef.current) {
      collarSpinRef.current.rotation.y = -collarAngleCurRef.current;
    }
    if (tubeGroupRef.current) {
      tubeGroupRef.current.position.y = (m.tubeBottomY + tubeH * 0.5 + ex * 32) * MM_TO_WORLD;
    }
    if (chimneyGroupRef.current) {
      chimneyGroupRef.current.position.y = ex * 68 * MM_TO_WORLD;
    }
    if (crossHandRef.current) {
      crossHandRef.current.rotation.z = -THREE.MathUtils.degToRad(-75 + 150 * fill);
    }

    // 780ms end-over-end hourglass flip clearing ground plane cleanly
    if (flipRootRef.current) {
      const fa = flipAnimRef.current;
      if (fa.active) {
        fa.elapsed += dt;
        const p = Math.min(1, fa.elapsed / 0.78);
        const liftProfile = Math.sin(p * Math.PI); // 0 -> 1 -> 0
        const rotPhase = easeInOutCubic(p);
        const pivotY = m.heightMm * 0.5 * MM_TO_WORLD;
        const liftY = liftProfile * 54 * MM_TO_WORLD;
        // Rotate around object center by lifting before rotation & returning cleanly
        flipRootRef.current.position.y = pivotY + liftY;
        flipRootRef.current.rotation.z = rotPhase * Math.PI * 2;
        if (p >= 1) {
          fa.active = false;
          flipRootRef.current.position.y = pivotY;
          flipRootRef.current.rotation.z = 0;
        }
      } else {
        flipRootRef.current.position.y = m.heightMm * 0.5 * MM_TO_WORLD;
        flipRootRef.current.rotation.z = 0;
      }
    }

    // 36 descending glowing sand/light particles staying strictly inside Ø19mm frosted volume
    if (particlesRef.current) {
      const tubeHalfH = tubeH * 0.5 * MM_TO_WORLD;
      const maxR = (m.tubeRadiusMm - 1.8) * MM_TO_WORLD;
      const dir = sim.lanternFlipped ? 1 : -1;
      for (let i = 0; i < particleSeeds.length; i++) {
        const p = particleSeeds[i];
        const frac = ((p.phase + t * p.speed * dir) % 1 + 1) % 1;
        // Keep visible inside lit zone
        const clampedY = -tubeHalfH + frac * (tubeH * Math.max(0.22, fill) * MM_TO_WORLD);
        const rad = p.radiusFrac * maxR;
        const swirl = p.angle + t * 0.25;
        particleDummy.position.set(Math.cos(swirl) * rad, clampedY, Math.sin(swirl) * rad);
        const edgeFade = Math.sin(frac * Math.PI);
        particleDummy.scale.setScalar(p.size * (0.65 + 0.55 * edgeFade));
        particleDummy.updateMatrix();
        particlesRef.current.setMatrixAt(i, particleDummy.matrix);
      }
      particlesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const isHighlighted = (part: MeshPartId) => hoveredPart === part || selectedPart === part;
  const activePart = hoveredPart ?? selectedPart;
  const pivotOffsetY = -m.heightMm * 0.5 * MM_TO_WORLD;

  return (
    <group>
      {/* Dashed vertical alignment axis in exploded view */}
      {explode > 0.14 && (
        <Line
          points={[
            [0, 0.06, 0],
            [0, (m.heightMm + explode * 72) * MM_TO_WORLD, 0],
          ]}
          color="#767770"
          lineWidth={1}
          dashed
          dashSize={0.03}
          gapSize={0.025}
          transparent
          opacity={Math.min(0.45, explode * 0.55)}
        />
      )}

      <group ref={flipRootRef} position={[0, m.heightMm * 0.5 * MM_TO_WORLD, 0]}>
        <group position={[0, pivotOffsetY, 0]}>
          {/* PEDESTAL (grounded bottom shell) */}
          <group>
            <mesh
              geometry={assembly.bottom}
              material={pedestalMat}
              scale={MM_TO_WORLD}
              castShadow
              receiveShadow
              onClick={(e) => {
                if (explode > 0.25) {
                  e.stopPropagation();
                  onSelectPart?.("mcu");
                }
              }}
            />

            {/* Satin brass weight ring reveal hairline (Y = 4..7mm) */}
            <mesh position={[0, 5.5 * MM_TO_WORLD, 0]} castShadow>
              <cylinderGeometry
                args={[
                  38.7 * m.rScale * MM_TO_WORLD,
                  38.7 * m.rScale * MM_TO_WORLD,
                  2.6 * MM_TO_WORLD,
                  64,
                ]}
              />
              <primitive object={brassMat} attach="material" />
            </mesh>

            {/* Recessed stainless USB-C port tongue inside the real rear pedestal opening */}
            <group position={[0, m.usbcCenterY * MM_TO_WORLD, -(38.1 * m.rScale) * MM_TO_WORLD]}>
              <mesh>
                <boxGeometry args={[0.094, 0.038, 0.022]} />
                <meshStandardMaterial color="#181A19" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0, -0.003]}>
                <boxGeometry args={[0.066, 0.008, 0.018]} />
                <meshStandardMaterial color="#B5B9BA" metalness={0.85} roughness={0.3} />
              </mesh>
            </group>

            {/* Internal circular driver PCB + battery inside pedestal (revealed in explode) */}
            <group
              position={[0, (m.pedestalTopY * 0.55 + explode * 18) * MM_TO_WORLD, 0]}
              onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("mcu"); }}
              onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
              onClick={(e) => { e.stopPropagation(); onSelectPart?.("mcu"); }}
            >
              <mesh castShadow>
                <cylinderGeometry args={[28 * m.rScale * MM_TO_WORLD, 28 * m.rScale * MM_TO_WORLD, 0.016, 48]} />
                <meshStandardMaterial
                  map={pcbTex.map ?? null}
                  roughness={0.54}
                  emissive={isHighlighted("mcu") ? "#FA511B" : "#000000"}
                  emissiveIntensity={isHighlighted("mcu") ? 0.3 : 0}
                />
              </mesh>
              <mesh position={[0, -0.038, 0]}>
                <cylinderGeometry args={[18 * m.rScale * MM_TO_WORLD, 18 * m.rScale * MM_TO_WORLD, 0.052, 32]} />
                <meshStandardMaterial color="#CFD4D7" metalness={0.78} roughness={0.28} />
              </mesh>
            </group>

            {/* Optional kid-friendly soft protective bumper collar */}
            {design.features?.hasKidBumper && (
              <mesh position={[0, 12 * MM_TO_WORLD, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <torusGeometry args={[40.2 * m.rScale * MM_TO_WORLD, 0.038, 16, 64]} />
                <meshStandardMaterial color="#343734" roughness={0.88} />
              </mesh>
            )}

            {/* Optional rear wall-mount brass keyhole cleat */}
            {design.features?.wallMounted && (
              <group position={[0, 26 * MM_TO_WORLD, -(39.4 * m.rScale) * MM_TO_WORLD]}>
                <mesh castShadow>
                  <boxGeometry args={[0.24, 0.28, 0.025]} />
                  <primitive object={brassMat} attach="material" />
                </mesh>
                <mesh position={[0, 0.04, -0.014]}>
                  <cylinderGeometry args={[0.035, 0.035, 0.008, 18]} />
                  <meshStandardMaterial color="#1A1B19" roughness={0.9} />
                </mesh>
              </group>
            )}
          </group>

          {/* 96-KNURL BRASS DIMMER COLLAR (Interactive horizontal drag!) */}
          <group ref={collarGroupRef} position={[0, m.collarCenterY * MM_TO_WORLD, 0]}>
            <group
              ref={collarSpinRef}
              onPointerDown={handleCollarPointerDown}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverPart?.("encoder");
                if (typeof document !== "undefined" && !draggingCollar) {
                  document.body.style.cursor = "grab";
                }
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                if (hoveredPart === "encoder") onHoverPart?.(null);
                if (typeof document !== "undefined" && !draggingCollar) {
                  document.body.style.cursor = "auto";
                }
              }}
            >
              <mesh geometry={collarGeo} scale={MM_TO_WORLD} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color="#BA9257"
                  roughness={0.31}
                  metalness={0.87}
                  clearcoat={0.12}
                  emissive={isHighlighted("encoder") ? "#FA511B" : "#000000"}
                  emissiveIntensity={isHighlighted("encoder") ? 0.26 : 0}
                />
              </mesh>
              {/* Single 0.7 × 3 mm dark enamel index line */}
              <mesh position={[0, 0, (m.collarOuterR + 0.15) * MM_TO_WORLD]}>
                <boxGeometry args={[0.008, 0.032, 0.008]} />
                <meshStandardMaterial color="#1C1D1B" roughness={0.55} />
              </mesh>
              {/* Enlarged invisible hit cylinder (≥44px easy grab) */}
              <mesh visible={false}>
                <cylinderGeometry
                  args={[(m.collarOuterR + 4.5) * MM_TO_WORLD, (m.collarOuterR + 4.5) * MM_TO_WORLD, 0.14, 32]}
                />
                <meshBasicMaterial />
              </mesh>
            </group>

            {/* Crossbreed Lantern × Gauge orbiting vermilion countdown hand */}
            {crossbreedNeedleGeo && (
              <mesh
                ref={crossHandRef}
                geometry={crossbreedNeedleGeo}
                scale={MM_TO_WORLD}
                position={[0, 0.055, (m.collarOuterR + 2.2) * MM_TO_WORLD]}
                castShadow
              >
                <meshStandardMaterial color="#D94B2B" roughness={0.32} />
              </mesh>
            )}
          </group>

          {/* INTERNAL Ø19MM GLOWING LIGHT TUBE + 36 DESCENDING PARTICLES */}
          <group
            ref={tubeGroupRef}
            position={[0, (m.tubeBottomY + tubeH * 0.5) * MM_TO_WORLD, 0]}
            onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("light-ring"); }}
            onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
            onClick={(e) => {
              if (explode > 0.25) {
                e.stopPropagation();
                onSelectPart?.("light-ring");
              }
            }}
          >
            <mesh material={tubeShaderMat}>
              <cylinderGeometry
                args={[
                  m.tubeRadiusMm * MM_TO_WORLD,
                  m.tubeRadiusMm * MM_TO_WORLD,
                  tubeH * MM_TO_WORLD,
                  40,
                  32,
                  false,
                ]}
              />
            </mesh>
            {/* Brass top/bottom light tube end-caps */}
            <mesh position={[0, -tubeH * 0.5 * MM_TO_WORLD, 0]}>
              <cylinderGeometry args={[(m.tubeRadiusMm + 0.8) * MM_TO_WORLD, (m.tubeRadiusMm + 0.8) * MM_TO_WORLD, 0.022, 32]} />
              <primitive object={brassMat} attach="material" />
            </mesh>

            {/* 36 descending glowing light particles inside frosted volume */}
            <instancedMesh ref={particlesRef} args={[undefined, undefined, particleSeeds.length]}>
              <sphereGeometry args={[1, 8, 8]} />
              <meshBasicMaterial color="#FFF6DC" toneMapped={false} />
            </instancedMesh>

            <pointLight
              ref={pointLightRef}
              position={[0, -0.04, 0]}
              color="#FFBE6B"
              intensity={1.5}
              distance={2.8}
              decay={2}
            />
          </group>

          {/* Gentle warm lower-hemisphere bounce fill so walnut grain & 96-knurl brass ring catch legible highlights */}
          <pointLight
            position={[0.36, 0.24, 0.52]}
            color="#FFE1BA"
            intensity={0.52}
            distance={1.65}
            decay={2}
          />

          {/* FLUTED TRANSLUCENT OPAL CHIMNEY (Click cycles level, Double-click flips hourglass) */}
          <group ref={chimneyGroupRef}>
            <mesh
              geometry={assembly.top}
              material={opalMat}
              scale={MM_TO_WORLD}
              castShadow
              receiveShadow
              onPointerDown={handleChimneyPointerDown}
              onClick={handleChimneyClick}
              onDoubleClick={handleChimneyDoubleClick}
              onPointerOver={(e) => {
                e.stopPropagation();
                if (typeof document !== "undefined" && !draggingCollar) {
                  document.body.style.cursor = "pointer";
                }
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                if (typeof document !== "undefined" && !draggingCollar) {
                  document.body.style.cursor = "auto";
                }
              }}
            />
          </group>
        </group>
      </group>

      <FloatingPartPill
        part={activePart}
        position={[0, (m.heightMm + explode * 72 + 12) * MM_TO_WORLD, 0]}
        partLabels={partLabels}
      />
    </group>
  );
}

/* ============================================================================
 * 02 — GAUGE INTERACTIVE ASSEMBLY
 * Click anywhere on scale -> damped 2nd-order spring sweep (omega=19, zeta=0.73)
 * Explode along +Z face normal revealing cobalt-blue SG90 servo + curved wires
 * ========================================================================== */

function GaugeAssembly({
  design,
  sim,
  explode,
  hoveredPart,
  selectedPart,
  partLabels,
  onHoverPart,
  onSelectPart,
  onSimPatch,
}: NonBoxModelsProps) {
  const m = useMemo(() => getGaugeMetrics(design), [
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.wall,
    design.features?.standAngleDeg,
    design.features?.wallMounted,
  ]);
  const scale = m.diameterMm / 118;

  const assembly = useMemo(() => buildNonBoxAssembly(design), [
    design.form,
    design.finish,
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.wall,
  ]);
  useEffect(() => () => {
    assembly.bottom.dispose();
    assembly.top.dispose();
  }, [assembly]);

  const needleGeo = useMemo(() => createGaugeNeedleGeometry(scale), [scale]);
  useEffect(() => () => needleGeo.dispose(), [needleGeo]);

  // Vivid curved warm-colored SG90 servo wires (brown, red, orange) + Dupont lead harness
  const servoWireGeos = useMemo(() => {
    const offsets = [-2.5, 0, 2.5];
    return offsets.map((ox, idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ox, -11.5, -2.0),
        new THREE.Vector3(ox * 1.45 - 4, -20.0 - idx * 0.9, -4.5),
        new THREE.Vector3(ox * 1.25 - 15, -26.0, -7.5),
        new THREE.Vector3(-22 + ox * 0.9, -22.5, -10.5),
      ]);
      return new THREE.TubeGeometry(curve, 28, 0.85, 10, false);
    });
  }, []);
  useEffect(() => () => { servoWireGeos.forEach((g) => g.dispose()); }, [servoWireGeos]);

  // Grounding & dead-level folded brass easel stand legs compensating for stand tiltRad
  const tiltRad = THREE.MathUtils.degToRad(m.standAngleDeg);
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  const caseLowestWorldY = -m.outerR * cosT + (m.caseBackZ + 4.4) * sinT;
  const floorWorldY = caseLowestWorldY - 1.4 * scale;
  const yLocalAtFloor = (zLocal: number, worldY: number) => (worldY - zLocal * sinT) / cosT;
  const frontFootZ = m.caseBackZ - 11 * scale;
  const rearFootZ = m.caseBackZ - 38 * scale;
  const railWorldY = floorWorldY + 2.4 * scale;
  const padCenterWorldY = floorWorldY + 1.0;

  // Two 4mm folded brass easel legs at X = ±32mm sitting dead-level on Y = 0
  const standLegGeos = useMemo(() => {
    const legX = 32 * scale;
    const yAt = (zLoc: number, wy: number) => (wy - zLoc * Math.sin(tiltRad)) / Math.cos(tiltRad);
    return [-1, 1].map((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * legX, -24 * scale, m.caseBackZ + 2),
        new THREE.Vector3(side * legX, yAt(frontFootZ, railWorldY + 0.6), frontFootZ),
        new THREE.Vector3(side * legX, yAt(rearFootZ, railWorldY), rearFootZ),
        new THREE.Vector3(side * legX * 0.92, yAt(rearFootZ - 3 * scale, railWorldY), rearFootZ - 3 * scale),
      ]);
      return new THREE.TubeGeometry(curve, 28, 2.0, 16, false);
    });
  }, [scale, m.caseBackZ, tiltRad, frontFootZ, rearFootZ, railWorldY]);
  useEffect(() => () => { standLegGeos.forEach((g) => g.dispose()); }, [standLegGeos]);

  const rearMat = useMemo(() => createEnclosureMaterial(design.finish), [design.finish]);
  useEffect(() => () => rearMat.dispose(), [rearMat]);

  const bezelMat = useMemo(
    () =>
      design.finish === "walnut" || design.finish === "aluminum"
        ? createEnclosureMaterial(design.finish)
        : createSatinBrassMaterial(),
    [design.finish],
  );
  useEffect(() => () => bezelMat.dispose(), [bezelMat]);

  const brassMat = useMemo(() => createSatinBrassMaterial(), []);
  useEffect(() => () => brassMat.dispose(), [brassMat]);

  const dialTexture = useMemo(
    () =>
      createAnalogDialTexture({
        unitLabel: design.features?.gaugeUnitLabel ?? "CM",
        scaleMax: design.features?.gaugeScaleMax ?? 100,
        makerMark: `${design.code || "RD–02"} · MAKEABLE`,
      }),
    [design.features?.gaugeUnitLabel, design.features?.gaugeScaleMax, design.code],
  );

  // Refs for coaxial Z explode & 2nd-order damped needle spring physics
  const dialFrameRef = useRef<THREE.Group>(null);
  const rearGroupRef = useRef<THREE.Group>(null);
  const servoGroupRef = useRef<THREE.Group>(null);
  const gearGroupRef = useRef<THREE.Group>(null);
  const frontGroupRef = useRef<THREE.Group>(null);
  const needleGroupRef = useRef<THREE.Group>(null);
  const needlePivotRef = useRef<THREE.Group>(null);
  const glazingGroupRef = useRef<THREE.Group>(null);

  const explodeCurRef = useRef(explode);
  const initAngle = THREE.MathUtils.degToRad(-75 + 150 * clamp(sim.gaugeTarget ?? 0.63, 0, 1));
  const needleAngleRef = useRef(initAngle);
  const needleVelRef = useRef(0);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const targetNorm = clamp(sim.gaugeTarget ?? 0.63, 0, 1);
  const targetAngleRad = THREE.MathUtils.degToRad(-75 + 150 * targetNorm);

  // Ground vertical offset seats rubber foot pads (or wall-mounted bezel) squarely at Y = 0
  const groundLiftMm = design.features?.wallMounted ? -caseLowestWorldY : -floorWorldY;

  const handleDialPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleDialClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const down = pointerDownRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) return;

    if (explode > 0.25) {
      onSelectPart?.("display");
      return;
    }

    if (!frontGroupRef.current) return;
    const localPt = frontGroupRef.current.worldToLocal(e.point.clone());
    // Exact Astra angle mapping: atan2(x, y) clamped to [-75°, +75°]
    const angleDeg = clamp(THREE.MathUtils.radToDeg(Math.atan2(localPt.x, localPt.y)), -75, 75);
    const norm = (angleDeg + 75) / 150;
    const scaleMax = design.features?.gaugeScaleMax ?? 100;
    const unit = (design.features?.gaugeUnitLabel ?? "CM").toUpperCase();
    if (unit === "DOG FED") {
      // Snap cleanly to the 3 bold 60° stations: HUNGRY (-60° -> 0.1), AM FED (0° -> 0.5), PM FED (+60° -> 0.9)
      const station =
        angleDeg < -25
          ? { target: 0.1, label: "Dog Fed · HUNGRY" }
          : angleDeg > 25
            ? { target: 0.9, label: "Dog Fed · PM FED" }
            : { target: 0.5, label: "Dog Fed · AM FED" };
      onSimPatch?.({
        gaugeTarget: station.target,
        lastInteractionLabel: station.label,
      });
      return;
    }
    onSimPatch?.({
      gaugeTarget: Number(norm.toFixed(3)),
      lastInteractionLabel: `Gauge · ${Math.round(norm * scaleMax)} ${unit}`,
    });
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    explodeCurRef.current = THREE.MathUtils.lerp(
      explodeCurRef.current,
      explode,
      1 - Math.exp(-dt * 9.5),
    );
    const ex = explodeCurRef.current;

    // Second-order damped spring physics (omega=19, damping=0.73, fixed substeps <= 1/120s)
    const omega = 19;
    const damping = 0.73;
    const maxStep = 1 / 120;
    const minTravel = THREE.MathUtils.degToRad(-79.5);
    const maxTravel = THREE.MathUtils.degToRad(79.5);

    let rem = dt;
    let ang = needleAngleRef.current;
    let vel = needleVelRef.current;
    while (rem > 1e-6) {
      const h = Math.min(rem, maxStep);
      const accel = omega * omega * (targetAngleRad - ang) - 2 * damping * omega * vel;
      vel += accel * h;
      ang += vel * h;
      if (ang < minTravel) {
        ang = minTravel;
        vel *= -0.18;
      } else if (ang > maxTravel) {
        ang = maxTravel;
        vel *= -0.18;
      }
      rem -= h;
    }
    needleAngleRef.current = ang;
    needleVelRef.current = vel;

    if (needlePivotRef.current) {
      needlePivotRef.current.rotation.z = -ang;
    }

    // Generous coaxial +Z exploded offsets so every layer stands in crisp 3/4 open silhouette:
    // rear -46, cobalt SG90 -16, white gear hub +6, cream faceplate +32, needle +52, glazing +70
    if (rearGroupRef.current) rearGroupRef.current.position.z = ex * -46 * MM_TO_WORLD;
    if (servoGroupRef.current) servoGroupRef.current.position.z = ex * -16 * MM_TO_WORLD;
    if (gearGroupRef.current) gearGroupRef.current.position.z = ex * 6 * MM_TO_WORLD;
    if (frontGroupRef.current) frontGroupRef.current.position.z = ex * 32 * MM_TO_WORLD;
    if (needleGroupRef.current) needleGroupRef.current.position.z = ex * 52 * MM_TO_WORLD;
    if (glazingGroupRef.current) glazingGroupRef.current.position.z = ex * 70 * MM_TO_WORLD;
  });

  const isHighlighted = (part: MeshPartId) => hoveredPart === part || selectedPart === part;
  const activePart = hoveredPart ?? selectedPart;

  return (
    <group position={[0, groundLiftMm * MM_TO_WORLD, 0]}>
      <group ref={dialFrameRef} rotation={[-tiltRad, 0, 0]}>
        {/* Coaxial dashed shaft alignment axis in exploded view */}
        {explode > 0.14 && (
          <Line
            points={[
              [0, 0, (m.rearBackZ - explode * 46) * MM_TO_WORLD],
              [0, 0, (m.glazingFrontZ + explode * 74) * MM_TO_WORLD],
            ]}
            color="#767770"
            lineWidth={1}
            dashed
            dashSize={0.03}
            gapSize={0.025}
            transparent
            opacity={Math.min(0.45, explode * 0.55)}
          />
        )}

        {/* 1. REAR HOUSING + LEVEL FOLDED BRASS EASEL STAND (-46mm explode) */}
        <group ref={rearGroupRef}>
          <mesh
            geometry={assembly.bottom}
            material={rearMat}
            scale={MM_TO_WORLD}
            castShadow
            receiveShadow
          />

          {/* Folded brass easel stand legs + flat level rubber foot pads (removed when wallMounted) */}
          {!design.features?.wallMounted ? (
            <group>
              {standLegGeos.map((geo, i) => (
                <mesh key={i} geometry={geo} scale={MM_TO_WORLD} castShadow receiveShadow>
                  <primitive object={brassMat} attach="material" />
                </mesh>
              ))}
              {[-1, 1].map((side) => (
                <group key={side}>
                  {/* Rear rubber foot pad seated dead-flat on Y = 0 */}
                  <mesh
                    position={[
                      side * 32 * scale * MM_TO_WORLD,
                      yLocalAtFloor(rearFootZ, padCenterWorldY) * MM_TO_WORLD,
                      rearFootZ * MM_TO_WORLD,
                    ]}
                    rotation={[tiltRad, 0, 0]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.04, 0.042, 0.02, 24]} />
                    <meshStandardMaterial color="#222422" roughness={0.92} />
                  </mesh>
                  {/* Front rubber foot pad under easel elbow seated dead-flat on Y = 0 */}
                  <mesh
                    position={[
                      side * 32 * scale * MM_TO_WORLD,
                      yLocalAtFloor(frontFootZ, padCenterWorldY) * MM_TO_WORLD,
                      frontFootZ * MM_TO_WORLD,
                    ]}
                    rotation={[tiltRad, 0, 0]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.036, 0.038, 0.02, 24]} />
                    <meshStandardMaterial color="#222422" roughness={0.92} />
                  </mesh>
                </group>
              ))}
            </group>
          ) : (
            /* Wall-mount rear brass keyhole interface */
            <group position={[0, 14 * scale * MM_TO_WORLD, (m.rearBackZ - 1.2) * MM_TO_WORLD]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.14, 0.14, 0.024, 32]} />
                <primitive object={brassMat} attach="material" />
              </mesh>
              <mesh position={[0, 0.02, -0.014]} rotation={[Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.038, 20]} />
                <meshStandardMaterial color="#181918" roughness={0.9} />
              </mesh>
            </group>
          )}

          {/* Optional kid bumper ring */}
          {design.features?.hasKidBumper && (
            <mesh position={[0, 0, 0]} castShadow>
              <torusGeometry args={[(m.outerR + 2.6) * MM_TO_WORLD, 0.042, 16, 72]} />
              <meshStandardMaterial color="#343734" roughness={0.86} />
            </mesh>
          )}
        </group>

        {/* 2. VIBRANT TRANSLUCENT COBALT-BLUE SG90 SERVO + WHITE HORN + 3 WARM WIRES (-16mm explode) */}
        <group
          ref={servoGroupRef}
          onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("servo"); }}
          onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
          onClick={(e) => { e.stopPropagation(); onSelectPart?.("servo"); }}
        >
          {/* Internal silver DC micro-motor & brass gear silhouette visible through translucent cobalt housing */}
          <mesh
            position={[0, -9.2 * MM_TO_WORLD, (m.rearBackZ + 12.2) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.044, 0.044, 0.14, 20]} />
            <meshStandardMaterial color="#C8CFD6" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh
            position={[0, -0.5 * MM_TO_WORLD, (m.rearBackZ + 22.8) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.042, 0.042, 0.032, 18]} />
            <meshStandardMaterial color="#DFBA6A" metalness={0.85} roughness={0.3} />
          </mesh>

          {/* Translucent cobalt-blue SG90 main body (23 × 12.2 × 22.5mm) */}
          <mesh position={[0, -5.5 * MM_TO_WORLD, (m.rearBackZ + 14.5) * MM_TO_WORLD]} castShadow>
            <boxGeometry args={[0.126, 0.236, 0.228]} />
            <meshPhysicalMaterial
              color="#2563EB"
              roughness={0.14}
              metalness={0.04}
              clearcoat={0.95}
              clearcoatRoughness={0.08}
              transparent
              opacity={0.88}
              ior={1.49}
              emissive={isHighlighted("servo") ? "#FA511B" : "#1D4ED8"}
              emissiveIntensity={isHighlighted("servo") ? 0.44 : 0.18}
            />
          </mesh>
          {/* Dark navy-charcoal bottom cover plate */}
          <mesh position={[0, -5.5 * MM_TO_WORLD, (m.rearBackZ + 2.8) * MM_TO_WORLD]}>
            <boxGeometry args={[0.128, 0.238, 0.026]} />
            <meshStandardMaterial color="#141E30" roughness={0.58} />
          </mesh>
          {/* Translucent cobalt mounting ears */}
          <mesh position={[0, -5.5 * MM_TO_WORLD, (m.rearBackZ + 19.8) * MM_TO_WORLD]}>
            <boxGeometry args={[0.126, 0.33, 0.024]} />
            <meshPhysicalMaterial
              color="#2563EB"
              roughness={0.16}
              clearcoat={0.9}
              transparent
              opacity={0.88}
              emissive="#1D4ED8"
              emissiveIntensity={0.14}
            />
          </mesh>
          {/* Coaxial upper gearbox turret aligned at (0,0) — stays cleanly behind cream faceplate at rest */}
          <mesh
            position={[0, 0, (m.rearBackZ + 24.0) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.056, 0.056, 0.044, 28]} />
            <meshPhysicalMaterial
              color="#2563EB"
              roughness={0.14}
              clearcoat={0.92}
              transparent
              opacity={0.88}
              emissive="#1D4ED8"
              emissiveIntensity={0.16}
            />
          </mesh>
          {/* Crisp white nylon SG90 output spline + horn directly on servo turret */}
          <mesh
            position={[0, 0, (m.rearBackZ + 26.8) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.026, 0.026, 0.026, 20]} />
            <meshStandardMaterial color="#FAF8F2" roughness={0.34} />
          </mesh>
          <group position={[0, 0, (m.rearBackZ + 27.8) * MM_TO_WORLD]} rotation={[0, 0, 0.35]}>
            <mesh>
              <boxGeometry args={[0.036, 0.19, 0.016]} />
              <meshStandardMaterial color="#F8F6F0" roughness={0.35} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.034, 0.034, 0.018, 20]} />
              <meshStandardMaterial color="#F8F6F0" roughness={0.35} />
            </mesh>
          </group>
          {/* Three vivid warm curved wires (brown, red, orange) + 3-pin black Dupont plug */}
          {servoWireGeos.map((wGeo, i) => (
            <mesh
              key={i}
              geometry={wGeo}
              scale={MM_TO_WORLD}
              position={[0, 0, (m.rearBackZ + 14) * MM_TO_WORLD]}
              castShadow
            >
              <meshStandardMaterial
                color={i === 0 ? "#5C341E" : i === 1 ? "#E03A24" : "#F78C1E"}
                roughness={0.45}
              />
            </mesh>
          ))}
          <mesh position={[-0.22, -0.225, (m.rearBackZ + 3.5) * MM_TO_WORLD]}>
            <boxGeometry args={[0.075, 0.032, 0.085]} />
            <meshStandardMaterial color="#1C1E1D" roughness={0.72} />
          </mesh>
        </group>

        {/* 3. CRISP WHITE NYLON OUTPUT GEAR HUB (+6mm explode) */}
        <group
          ref={gearGroupRef}
          onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("servo"); }}
          onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
          onClick={(e) => { e.stopPropagation(); onSelectPart?.("servo"); }}
        >
          <mesh
            position={[0, 0, (m.faceplateFrontZ - 3.0) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
          >
            <cylinderGeometry args={[0.074, 0.074, 0.03, 32]} />
            <meshStandardMaterial color="#F8F6EE" roughness={0.36} />
          </mesh>
          {/* Crisp radial nylon gear teeth */}
          {Array.from({ length: 12 }).map((_, idx) => {
            const ang = (idx / 12) * Math.PI * 2;
            return (
              <mesh
                key={idx}
                position={[
                  Math.cos(ang) * 0.077,
                  Math.sin(ang) * 0.077,
                  (m.faceplateFrontZ - 3.0) * MM_TO_WORLD,
                ]}
                rotation={[0, 0, ang]}
              >
                <boxGeometry args={[0.014, 0.012, 0.026]} />
                <meshStandardMaterial color="#F4F1E7" roughness={0.38} />
              </mesh>
            );
          })}
          {/* Brass shaft extension passing through real Ø7.6mm faceplate bore */}
          <mesh
            position={[0, 0, (m.faceplateFrontZ - 0.5) * MM_TO_WORLD]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.022, 0.022, 0.085, 20]} />
            <primitive object={brassMat} attach="material" />
          </mesh>
        </group>

        {/* 4. FRONT BEZEL & ARCHIVAL CREAM PAPER DIAL FACEPLATE (+24mm explode) */}
        <group ref={frontGroupRef}>
          <mesh
            geometry={assembly.top}
            material={bezelMat}
            scale={MM_TO_WORLD}
            castShadow
            receiveShadow
          />

          {/* 2048×2048 printed archival cream paper dial (Click anywhere to sweep needle!) */}
          <mesh
            position={[0, 0, (m.faceplateFrontZ + 0.08) * MM_TO_WORLD]}
            receiveShadow
            onPointerDown={handleDialPointerDown}
            onClick={handleDialClick}
            onPointerOver={(e) => {
              e.stopPropagation();
              if (explode > 0.25) onHoverPart?.("display");
              if (typeof document !== "undefined") {
                document.body.style.cursor = "pointer";
              }
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              if (hoveredPart === "display") onHoverPart?.(null);
              if (typeof document !== "undefined") {
                document.body.style.cursor = "auto";
              }
            }}
          >
            <circleGeometry args={[m.faceplateOuterR * MM_TO_WORLD, 96]} />
            <meshStandardMaterial
              color="#FFFFFF"
              map={dialTexture ?? null}
              roughness={0.89}
              metalness={0.0}
              emissive={isHighlighted("display") ? "#FA511B" : "#000000"}
              emissiveIntensity={isHighlighted("display") ? 0.16 : 0}
            />
          </mesh>
        </group>

        {/* 5. BEVELED VERMILION NEEDLE + BRASS HUB + BLACK SCREW CAP (+42mm explode) */}
        <group ref={needleGroupRef}>
          <group ref={needlePivotRef} position={[0, 0, m.needleZ * MM_TO_WORLD]}>
            <mesh geometry={needleGeo} scale={MM_TO_WORLD} castShadow>
              <meshPhysicalMaterial
                color="#D94B2B"
                roughness={0.32}
                metalness={0.04}
                clearcoat={0.38}
                clearcoatRoughness={0.2}
              />
            </mesh>
            {/* Ø11.2 × 2.5 mm satin brass hub */}
            <mesh position={[0, 0, 0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[5.6 * MM_TO_WORLD, 5.6 * MM_TO_WORLD, 2.5 * MM_TO_WORLD, 36]} />
              <primitive object={brassMat} attach="material" />
            </mesh>
            {/* Ø5.6 mm black center cap + machined screw slot */}
            <mesh position={[0, 0, 0.021]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[2.8 * MM_TO_WORLD, 2.8 * MM_TO_WORLD, 0.9 * MM_TO_WORLD, 28]} />
              <meshStandardMaterial color="#1A1B19" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.026]}>
              <boxGeometry args={[4.4 * MM_TO_WORLD, 0.45 * MM_TO_WORLD, 0.4 * MM_TO_WORLD]} />
              <meshStandardMaterial color="#424440" roughness={0.4} metalness={0.4} />
            </mesh>
          </group>
        </group>

        {/* 6. CLEAR CRYSTAL GLAZING (+59mm explode) */}
        <group ref={glazingGroupRef}>
          <mesh position={[0, 0, m.glazingFrontZ * MM_TO_WORLD]}>
            <circleGeometry args={[(m.faceplateOuterR + 0.35) * MM_TO_WORLD, 96]} />
            <meshPhysicalMaterial
              color="#FFFFFF"
              transparent
              opacity={0.13}
              roughness={0.04}
              metalness={0}
              clearcoat={1}
              clearcoatRoughness={0.04}
              reflectivity={0.94}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>

      <FloatingPartPill
        part={activePart}
        position={[0, (m.outerR + 18) * MM_TO_WORLD, 0]}
        partLabels={partLabels}
      />
    </group>
  );
}

/* ============================================================================
 * 03 — TRAY INTERACTIVE ASSEMBLY
 * Click dish -> ceramic espresso mug lowers 54mm over 480ms onto Y=10.4mm
 * Annular light ring cycles Empty -> Hot (1.8s pulse) -> Ready -> Cool (4s breathe)
 * Click mug -> lifts 65mm and fades out over 360ms
 * ========================================================================== */

const TRAY_RING_COLORS: Record<"empty" | "hot" | "ready" | "cool", string> = {
  empty: "#CFC8B9",
  hot: "#F05231",
  ready: "#FFB03E",
  cool: "#83CBB2",
};

function TrayAssembly({
  design,
  sim,
  explode,
  hoveredPart,
  selectedPart,
  partLabels,
  onHoverPart,
  onSelectPart,
  onSimPatch,
}: NonBoxModelsProps) {
  const m = useMemo(() => getTrayMetrics(design), [
    design.dimensions.width,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.dishDepthMm,
  ]);

  const assembly = useMemo(() => buildNonBoxAssembly(design), [
    design.form,
    design.finish,
    design.dimensions.width,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.dishDepthMm,
  ]);
  useEffect(() => () => {
    assembly.bottom.dispose();
    assembly.top.dispose();
  }, [assembly]);

  const mugBodyGeo = useMemo(() => createEspressoMugBodyGeometry(), []);
  const mugHandleGeo = useMemo(() => createEspressoMugHandleGeometry(), []);
  useEffect(() => () => {
    mugBodyGeo.dispose();
    mugHandleGeo.dispose();
  }, [mugBodyGeo, mugHandleGeo]);

  const shellMat = useMemo(() => createEnclosureMaterial(design.finish), [design.finish]);
  useEffect(() => () => shellMat.dispose(), [shellMat]);

  const opticsMat = useMemo(() => createSmokedOpticsMaterial(), []);
  useEffect(() => () => opticsMat.dispose(), [opticsMat]);

  const mugMat = useMemo(() => createMugCeramicMaterial(), []);
  useEffect(() => () => mugMat.dispose(), [mugMat]);

  const coffeeMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#261811",
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.18,
        clearcoatRoughness: 0.34,
        envMapIntensity: 0.55,
        transparent: true,
        opacity: 1,
      }),
    [],
  );
  useEffect(() => () => coffeeMat.dispose(), [coffeeMat]);

  // Soft dark radial contact-shadow texture grounding the ceramic mug foot inside the concave dish
  const mugShadowTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, "rgba(26, 20, 16, 1.0)");
    grad.addColorStop(0.58, "rgba(26, 20, 16, 0.72)");
    grad.addColorStop(0.82, "rgba(26, 20, 16, 0.22)");
    grad.addColorStop(1, "rgba(26, 20, 16, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);
  useEffect(() => () => { mugShadowTex?.dispose(); }, [mugShadowTex]);

  const mugShadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: mugShadowTex ?? null,
        color: "#1B1511",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    [mugShadowTex],
  );
  useEffect(() => () => mugShadowMat.dispose(), [mugShadowMat]);

  const pcbTex = useMemo(() => getPcbTextures(), []);

  // Refs for explode layers & mug/ring choreography
  const pcbGroupRef = useRef<THREE.Group>(null);
  const ringGroupRef = useRef<THREE.Group>(null);
  const topGroupRef = useRef<THREE.Group>(null);
  const eyeGroupRef = useRef<THREE.Group>(null);
  const mugGroupRef = useRef<THREE.Group>(null);
  const mugShadowMeshRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ringLightRef = useRef<THREE.PointLight>(null);

  const explodeCurRef = useRef(explode);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  // Mug animation state machine (descend 54mm / 480ms with 1mm settle; lift 65mm / 360ms fade)
  const mugPlaced = Boolean(sim.trayMugPlaced);
  const mugAnimRef = useRef<{
    visible: boolean;
    mode: "hidden" | "lowering" | "seated" | "lifting";
    elapsed: number;
    cycleElapsed: number;
    lastReportedState: "empty" | "hot" | "ready" | "cool";
  }>({
    visible: mugPlaced,
    mode: mugPlaced ? "seated" : "hidden",
    elapsed: 0,
    cycleElapsed: 0,
    lastReportedState: sim.trayTempState ?? (mugPlaced ? "hot" : "empty"),
  });

  // Sync external sim.trayMugPlaced toggles into mug animation state
  useEffect(() => {
    const a = mugAnimRef.current;
    if (mugPlaced && (a.mode === "hidden" || a.mode === "lifting")) {
      a.visible = true;
      a.mode = "lowering";
      a.elapsed = 0;
      a.cycleElapsed = 0;
      a.lastReportedState = "hot";
    } else if (!mugPlaced && (a.mode === "seated" || a.mode === "lowering")) {
      a.mode = "lifting";
      a.elapsed = 0;
      a.lastReportedState = "empty";
    }
  }, [mugPlaced]);

  const handleDishPointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleDishClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const down = pointerDownRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) return;

    if (explode > 0.25) {
      onSelectPart?.("optics");
      return;
    }

    if (!mugPlaced) {
      onSimPatch?.({
        trayMugPlaced: true,
        trayTempState: "hot",
        lastInteractionLabel: "Tray · Cup detected · Hot (82°C)",
      });
    } else {
      onSimPatch?.({
        trayMugPlaced: false,
        trayTempState: "empty",
        lastInteractionLabel: "Tray · Cup lifted · Standby",
      });
    }
  };

  const ringColorTarget = useMemo(() => new THREE.Color("#CFC8B9"), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    explodeCurRef.current = THREE.MathUtils.lerp(
      explodeCurRef.current,
      explode,
      1 - Math.exp(-dt * 9.5),
    );
    const ex = explodeCurRef.current;

    // Astra's exact vertical explode offsets: base 0, PCB +11mm, diffuser +22mm, dish +34mm, eye +46mm
    if (pcbGroupRef.current) pcbGroupRef.current.position.y = (m.wallMm + 1.4 + ex * 11) * MM_TO_WORLD;
    if (ringGroupRef.current) ringGroupRef.current.position.y = (m.lightRingY + 0.12 + ex * 22) * MM_TO_WORLD;
    if (topGroupRef.current) topGroupRef.current.position.y = ex * 34 * MM_TO_WORLD;
    if (eyeGroupRef.current) eyeGroupRef.current.position.y = (m.landingY + ex * 46) * MM_TO_WORLD;

    // Mug lowering / seated / lifting choreography
    const a = mugAnimRef.current;
    const hideForExplode = ex > 0.12;
    let mugY = m.landingY;
    let mugOpacity = 0;

    if (a.mode === "lowering") {
      a.elapsed += dt;
      const p = clamp(a.elapsed / 0.48, 0, 1);
      // Descend 54mm over 480ms with gentle 1mm settling damp at landing
      const mainDescend = (1 - easeOutCubic(p)) * 54;
      const settle = p > 0.72 ? Math.sin(((p - 0.72) / 0.28) * Math.PI) * 1.0 * (1 - p) * 2.5 : 0;
      mugY = m.landingY + mainDescend + settle;
      mugOpacity = clamp(p * 3.2, 0, 1);
      if (p >= 1) {
        a.mode = "seated";
        mugY = m.landingY;
        mugOpacity = 1;
      }
    } else if (a.mode === "seated") {
      mugY = m.landingY;
      mugOpacity = 1;
      a.cycleElapsed += dt;
    } else if (a.mode === "lifting") {
      a.elapsed += dt;
      const p = clamp(a.elapsed / 0.36, 0, 1);
      mugY = m.landingY + easeOutCubic(p) * 65;
      mugOpacity = 1 - easeOutCubic(p);
      if (p >= 1) {
        a.mode = "hidden";
        a.visible = false;
        mugOpacity = 0;
      }
    }

    if (mugGroupRef.current) {
      mugGroupRef.current.visible = a.visible && !hideForExplode && mugOpacity > 0.01;
      mugGroupRef.current.position.y = mugY * MM_TO_WORLD;
      mugMat.opacity = mugOpacity;
      coffeeMat.opacity = mugOpacity;
    }
    if (mugShadowMeshRef.current) {
      const contactFactor = clamp(1 - (mugY - m.landingY) / 14, 0, 1);
      const shadowOp = 0.28 * mugOpacity * contactFactor;
      mugShadowMeshRef.current.visible = a.visible && !hideForExplode && shadowOp > 0.005;
      mugShadowMat.opacity = shadowOp;
    }

    // Determine thermal ring state (accelerated 12s cycle: 0-4s hot -> 4-8s ready -> 8-12s cool)
    let activeTemp: "empty" | "hot" | "ready" | "cool" = "empty";
    if (a.mode === "lowering") {
      activeTemp = "hot";
    } else if (a.mode === "seated") {
      const cyc = a.cycleElapsed % 14;
      if (cyc < 4.0) activeTemp = "hot";
      else if (cyc < 8.5) activeTemp = "ready";
      else activeTemp = "cool";

      if (activeTemp !== a.lastReportedState) {
        a.lastReportedState = activeTemp;
        const label =
          activeTemp === "hot"
            ? "Tray · Too hot (82°C)"
            : activeTemp === "ready"
              ? "Tray · Perfect sip (63°C)"
              : "Tray · Cooling down (48°C)";
        onSimPatch?.({
          trayTempState: activeTemp,
          lastInteractionLabel: label,
        });
      }
    } else if (sim.trayTempState && sim.trayTempState !== "empty" && mugPlaced) {
      activeTemp = sim.trayTempState;
    }

    // Drive annular light ring color & signature pulse rhythm
    ringColorTarget.set(TRAY_RING_COLORS[activeTemp]);
    let targetIntensity = 0.09; // Empty: 6% soft baseline
    if (activeTemp === "hot") {
      // 1.8-second pulse
      const pulse = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 1.8);
      targetIntensity = 0.95 + pulse * 1.35;
    } else if (activeTemp === "ready") {
      // Steady warm amber illumination
      targetIntensity = 1.65;
    } else if (activeTemp === "cool") {
      // Gentle 4-second breathing
      const breathe = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 4.0);
      targetIntensity = 0.6 + breathe * 0.7;
    }

    if (ringMatRef.current) {
      ringMatRef.current.emissive.lerp(ringColorTarget, 1 - Math.exp(-dt * 4.2));
      ringMatRef.current.color.lerp(ringColorTarget, 1 - Math.exp(-dt * 4.2));
      ringMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        ringMatRef.current.emissiveIntensity,
        targetIntensity,
        1 - Math.exp(-dt * 5.0),
      );
    }
    if (ringLightRef.current) {
      ringLightRef.current.color.copy(ringMatRef.current?.emissive ?? ringColorTarget);
      ringLightRef.current.intensity = targetIntensity * 0.24;
    }
  });

  const isHighlighted = (part: MeshPartId) => hoveredPart === part || selectedPart === part;
  const activePart = hoveredPart ?? selectedPart;

  return (
    <group>
      {explode > 0.14 && (
        <Line
          points={[
            [0, 0.02, 0],
            [0, (m.landingY + explode * 52) * MM_TO_WORLD, 0],
          ]}
          color="#767770"
          lineWidth={1}
          dashed
          dashSize={0.03}
          gapSize={0.025}
          transparent
          opacity={Math.min(0.45, explode * 0.55)}
        />
      )}

      {/* 1. GROUNDED BASE SHELL */}
      <mesh
        geometry={assembly.bottom}
        material={shellMat}
        scale={MM_TO_WORLD}
        castShadow
        receiveShadow
      />

      {/* Optional kid-friendly soft bumper ring */}
      {design.features?.hasKidBumper && (
        <mesh position={[0, 7 * MM_TO_WORLD, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[(m.outerR + 2.2) * MM_TO_WORLD, 0.035, 16, 72]} />
          <meshStandardMaterial color="#343734" roughness={0.88} />
        </mesh>
      )}

      {/* 2. PLANAR INTERNAL ELECTRONICS CARRIER PCB (+11mm explode) */}
      <group
        ref={pcbGroupRef}
        position={[0, (m.wallMm + 1.4) * MM_TO_WORLD, 0]}
        onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("mcu"); }}
        onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
        onClick={(e) => { e.stopPropagation(); onSelectPart?.("mcu"); }}
      >
        {/* Planar circular FR4 board (side-by-side compact layout, never stacked) */}
        <mesh castShadow>
          <cylinderGeometry args={[43 * m.rScale * MM_TO_WORLD, 43 * m.rScale * MM_TO_WORLD, 0.014, 48]} />
          <meshStandardMaterial
            map={pcbTex.map ?? null}
            roughness={0.54}
            emissive={isHighlighted("mcu") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("mcu") ? 0.3 : 0}
          />
        </mesh>
        {/* Side-mounted XIAO ESP32-S3 controller */}
        <mesh position={[-0.22, 0.016, 0]} castShadow>
          <boxGeometry args={[0.21, 0.022, 0.175]} />
          <meshStandardMaterial color="#C7CBCD" metalness={0.88} roughness={0.26} />
        </mesh>
        {/* Centered IR thermal sensor package aligned under Ø9mm optical eye */}
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.042, 0.028, 24]} />
          <meshStandardMaterial color="#D4D8DB" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>

      {/* 3. ANNULAR DIFFUSER LIGHT RING (+22mm explode) */}
      <group
        ref={ringGroupRef}
        position={[0, (m.lightRingY + 0.12) * MM_TO_WORLD, 0]}
        onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("light-ring"); }}
        onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
        onClick={(e) => {
          if (explode > 0.25) {
            e.stopPropagation();
            onSelectPart?.("light-ring");
          }
        }}
      >
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[m.lightRingR * MM_TO_WORLD, 0.0072, 16, 128]} />
          <meshStandardMaterial
            ref={ringMatRef}
            color="#CFC8B9"
            emissive="#CFC8B9"
            emissiveIntensity={0.09}
            roughness={0.28}
          />
        </mesh>
        <pointLight ref={ringLightRef} position={[0, 0.06, 0]} distance={1.5} decay={2} intensity={0.05} />
      </group>

      {/* 4. CONCAVE DISH TOP SHELL (+34mm explode) */}
      <group ref={topGroupRef}>
        <mesh
          geometry={assembly.top}
          material={shellMat}
          scale={MM_TO_WORLD}
          castShadow
          receiveShadow
          onPointerDown={handleDishPointerDown}
          onClick={handleDishClick}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (typeof document !== "undefined") document.body.style.cursor = "pointer";
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            if (typeof document !== "undefined") document.body.style.cursor = "auto";
          }}
        />
      </group>

      {/* 5. SMOKED OPTICAL EYE BEZEL & SENSOR WINDOW (+46mm explode) */}
      <group
        ref={eyeGroupRef}
        position={[0, m.landingY * MM_TO_WORLD, 0]}
        onPointerDown={handleDishPointerDown}
        onClick={handleDishClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (explode > 0.25) onHoverPart?.("optics");
          if (typeof document !== "undefined") document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          if (hoveredPart === "optics") onHoverPart?.(null);
          if (typeof document !== "undefined") document.body.style.cursor = "auto";
        }}
      >
        {/* Ø12 × 1.2mm smoked bezel */}
        <mesh position={[0, -0.001, 0]}>
          <cylinderGeometry args={[0.06, 0.062, 0.012, 48]} />
          <meshStandardMaterial
            color="#20282C"
            roughness={0.34}
            metalness={0.28}
            emissive={isHighlighted("optics") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("optics") ? 0.3 : 0}
          />
        </mesh>
        {/* Recessed Ø8.4mm optical window (0.25mm below landing plane) */}
        <mesh position={[0, -0.0025, 0]} material={opticsMat}>
          <cylinderGeometry args={[0.042, 0.042, 0.009, 48]} />
        </mesh>
      </group>

      {/* Subtle dark radial contact shadow disc directly beneath mug foot at Y = landingY + 0.06mm */}
      <mesh
        ref={mugShadowMeshRef}
        visible={false}
        position={[0, (m.landingY + 0.06) * MM_TO_WORLD, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mugShadowMat}
      >
        <circleGeometry args={[28.5 * MM_TO_WORLD, 48]} />
      </mesh>

      {/* 6. INTERACTIVE CERAMIC ESPRESSO MUG PROP (rests exactly on Y = landingY) */}
      <group
        ref={mugGroupRef}
        visible={false}
        position={[0, m.landingY * MM_TO_WORLD, 0]}
        rotation={[0, -0.55, 0]}
        onPointerDown={handleDishPointerDown}
        onClick={handleDishClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (typeof document !== "undefined") document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          if (typeof document !== "undefined") document.body.style.cursor = "auto";
        }}
      >
        {/* Rotate mug body Math.PI around Y so the closed lathe seam sits facing away from Hero camera */}
        <mesh
          geometry={mugBodyGeo}
          material={mugMat}
          scale={MM_TO_WORLD}
          rotation={[0, Math.PI, 0]}
          castShadow
          receiveShadow
        />
        <mesh geometry={mugHandleGeo} material={mugMat} scale={MM_TO_WORLD} castShadow receiveShadow />
        {/* Rich espresso crema surface recessed 7mm below rim (Y = 50mm) */}
        <mesh position={[0, 50 * MM_TO_WORLD, 0]} rotation={[-Math.PI / 2, 0, 0]} material={coffeeMat}>
          <circleGeometry args={[28.4 * MM_TO_WORLD, 48]} />
        </mesh>
      </group>

      <FloatingPartPill
        part={activePart}
        position={[0, (m.heightMm + explode * 52 + 12) * MM_TO_WORLD, 0]}
        partLabels={partLabels}
      />
    </group>
  );
}

/* ============================================================================
 * 04 — WAND INTERACTIVE ASSEMBLY
 * Ergonomic superellipse loft rotated -14° around Y (nose pointing upper-right)
 * Click trigger or nose -> choreographed 900ms ToF ranging pulse + beam + 5-LED chase
 * Explode -> halves ±24mm Y, longitudinal PCB/battery/VL53L0X centered, trigger +36mm, bezel +26mm normal
 * ========================================================================== */

const WAND_SAMPLE_DISTANCES_MM = [428, 612, 845, 315, 520, 760];

function WandAssembly({
  design,
  sim,
  explode,
  hoveredPart,
  selectedPart,
  partLabels,
  onHoverPart,
  onSelectPart,
  onSimPatch,
}: NonBoxModelsProps) {
  const m = useMemo(() => getWandMetrics(design), [
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.headAngleDeg,
  ]);

  const assembly = useMemo(() => buildNonBoxAssembly(design), [
    design.form,
    design.finish,
    design.dimensions.width,
    design.dimensions.depth,
    design.dimensions.height,
    design.dimensions.wall,
    design.features?.headAngleDeg,
  ]);
  useEffect(() => () => {
    assembly.bottom.dispose();
    assembly.top.dispose();
  }, [assembly]);

  const bezelGeo = useMemo(() => createWandOpticalBezelGeometry(), []);
  const noseBackingGeo = useMemo(() => createWandNoseBackingGeometry(), []);
  const triggerGeo = useMemo(() => createWandTriggerGeometry(), []);
  const triggerSocketGeo = useMemo(() => createWandTriggerSocketGeometry(m), [m]);
  const sideLedBezelGeo = useMemo(() => createWandSideLedBezelGeometry(m), [m]);
  useEffect(() => () => {
    bezelGeo.dispose();
    noseBackingGeo.dispose();
    triggerGeo.dispose();
    triggerSocketGeo.dispose();
    sideLedBezelGeo.dispose();
  }, [bezelGeo, noseBackingGeo, triggerGeo, triggerSocketGeo, sideLedBezelGeo]);

  // Exact per-segment flank coordinates & surface tangent rotations for the 5-segment side LED bar
  const sideLedSegments = useMemo(() => {
    const yLed = 2.6 * m.yScale;
    return [0, 1, 2, 3, 4].map((idx) => {
      const segX = (25 + idx * 4.5) * m.xScale;
      const zSurf = evaluateWandSurfaceZ(m, segX, yLed);
      const dzDx =
        (evaluateWandSurfaceZ(m, segX + 1.5, yLed) - evaluateWandSurfaceZ(m, segX - 1.5, yLed)) / 3.0;
      const dzDy =
        (evaluateWandSurfaceZ(m, segX, yLed + 1.0) - evaluateWandSurfaceZ(m, segX, yLed - 1.0)) / 2.0;
      return {
        idx,
        pos: [segX * MM_TO_WORLD, yLed * MM_TO_WORLD, (zSurf + 0.19) * MM_TO_WORLD] as [number, number, number],
        rot: [Math.atan(dzDy), -Math.atan(dzDx), 0] as [number, number, number],
      };
    });
  }, [m]);

  // Crossbreed visual distinction (e.g. Magpie × Loom): 4 recessed tactile chord keycaps along spine behind trigger
  const hasCrossbreedChordRail =
    Boolean(design.features?.crossbreedPartnerName) || design.controls.keyCount >= 3;
  const crossbreedChordKeys = useMemo(() => {
    if (!hasCrossbreedChordRail) return [];
    return [-31, -20, -9, 2].map((xCanon, idx) => {
      const kx = xCanon * m.xScale;
      const ky = evaluateWandSurfaceY(m, kx, 0, "upper");
      const slope = evaluateWandSpineSlopeRad(m, kx);
      return { idx, kx, ky, slope };
    });
  }, [hasCrossbreedChordRail, m]);

  const upperMat = useMemo(
    () =>
      design.finish === "pla" || design.finish === "ceramic"
        ? createWandShellMaterial()
        : createEnclosureMaterial(design.finish),
    [design.finish],
  );
  useEffect(() => () => upperMat.dispose(), [upperMat]);

  const lowerMat = useMemo(() => createWandGripMaterial(), []);
  useEffect(() => () => lowerMat.dispose(), [lowerMat]);

  const noseMat = useMemo(() => createWandNoseMaterial(), []);
  useEffect(() => () => noseMat.dispose(), [noseMat]);

  const champagneMat = useMemo(() => createChampagneAluminumMaterial(), []);
  useEffect(() => () => champagneMat.dispose(), [champagneMat]);

  const opticsMat = useMemo(() => createSmokedOpticsMaterial(), []);
  useEffect(() => () => opticsMat.dispose(), [opticsMat]);

  const pcbTex = useMemo(() => getPcbTextures(), []);

  // Refs for explode layers & 900ms ranging pulse choreography
  const lowerGroupRef = useRef<THREE.Group>(null);
  const upperGroupRef = useRef<THREE.Group>(null);
  const triggerGroupRef = useRef<THREE.Group>(null);
  const triggerMeshRef = useRef<THREE.Mesh>(null);
  const noseGroupRef = useRef<THREE.Group>(null);
  const illumMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const beamGroupRef = useRef<THREE.Group>(null);
  const beamMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const hitRingRef = useRef<THREE.Mesh>(null);
  const hitRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const segMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([null, null, null, null, null]);

  const explodeCurRef = useRef(explode);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const pulseRef = useRef<{
    active: boolean;
    elapsed: number;
    holding: boolean;
    holdRepeatTimer: number;
    readingCount: number;
    litSegments: number;
  }>({
    active: false,
    elapsed: 0,
    holding: false,
    holdRepeatTimer: 0,
    readingCount: 0,
    litSegments: 3,
  });

  const lastNonceRef = useRef(sim.wandPulseNonce ?? 0);

  const fireRangingPulse = () => {
    const p = pulseRef.current;
    p.active = true;
    p.elapsed = 0;
    p.readingCount += 1;
    const distMm =
      WAND_SAMPLE_DISTANCES_MM[p.readingCount % WAND_SAMPLE_DISTANCES_MM.length];
    p.litSegments = clamp(Math.round((distMm / 950) * 5), 1, 5);
    const hasAudio = Boolean(design.modules.audioId);
    const notes = ["C4", "E4", "G4", "B4", "D5"];
    const label = hasAudio
      ? `Wand · ${distMm} mm → Note ${notes[p.litSegments - 1]}`
      : `Wand · Range locked ${distMm} mm`;

    onSimPatch?.({
      wandPulseNonce: (sim.wandPulseNonce ?? 0) + 1,
      wandDistanceMm: distMm,
      lastInteractionLabel: label,
    });
  };

  // Trigger pulse if external button/nonce increments
  useEffect(() => {
    const nonce = sim.wandPulseNonce ?? 0;
    if (nonce > lastNonceRef.current) {
      lastNonceRef.current = nonce;
      if (!pulseRef.current.active || pulseRef.current.elapsed > 0.25) {
        pulseRef.current.active = true;
        pulseRef.current.elapsed = 0;
      }
    }
  }, [sim.wandPulseNonce]);

  useEffect(() => {
    const stopHold = () => {
      pulseRef.current.holding = false;
    };
    window.addEventListener("pointerup", stopHold);
    window.addEventListener("pointercancel", stopHold);
    window.addEventListener("blur", stopHold);
    return () => {
      window.removeEventListener("pointerup", stopHold);
      window.removeEventListener("pointercancel", stopHold);
      window.removeEventListener("blur", stopHold);
    };
  }, []);

  const handleTriggerPointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
    if (explode > 0.25) {
      onSelectPart?.("keys");
      return;
    }
    pulseRef.current.holding = true;
    pulseRef.current.holdRepeatTimer = 0;
    fireRangingPulse();
  };

  const handleNoseClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const down = pointerDownRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 5) return;
    if (explode > 0.25) {
      onSelectPart?.("optics");
      return;
    }
    fireRangingPulse();
  };

  // Compute exact resting Y offset from lower shell minimum Y
  const groundLiftMm = useMemo(() => {
    const box = assembly.bottom.boundingBox;
    return box ? -box.min.y + 0.6 : m.heightMm * 0.5;
  }, [assembly, m.heightMm]);

  const noseYaw = Math.atan2(m.noseNormal[0], m.noseNormal[2]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    explodeCurRef.current = THREE.MathUtils.lerp(
      explodeCurRef.current,
      explode,
      1 - Math.exp(-dt * 9.5),
    );
    const ex = explodeCurRef.current;

    // Explode choreography: halves ±24mm Y, PCB centered, trigger +36mm Y, lens bezel +26mm along noseNormal
    if (lowerGroupRef.current) lowerGroupRef.current.position.y = ex * -24 * MM_TO_WORLD;
    if (upperGroupRef.current) upperGroupRef.current.position.y = ex * 24 * MM_TO_WORLD;
    if (triggerGroupRef.current) {
      triggerGroupRef.current.position.set(
        m.triggerCenter[0] * MM_TO_WORLD,
        (m.triggerCenter[1] - 2.1 + ex * 36) * MM_TO_WORLD,
        0,
      );
    }
    if (noseGroupRef.current) {
      const forwardShift = 0.35 + ex * 26;
      noseGroupRef.current.position.set(
        (m.noseCenter[0] + m.noseNormal[0] * forwardShift) * MM_TO_WORLD,
        m.noseCenter[1] * MM_TO_WORLD,
        (m.noseCenter[2] + m.noseNormal[2] * forwardShift) * MM_TO_WORLD,
      );
    }

    // Choreographed 900ms optical ranging pulse (holding repeats every 650ms)
    const p = pulseRef.current;
    if (p.holding && explode <= 0.25) {
      p.holdRepeatTimer += dt;
      if (p.holdRepeatTimer >= 0.65) {
        p.holdRepeatTimer = 0;
        fireRangingPulse();
      }
    }

    let triggerTravelMm = 0;
    let illumBoost = 0.35;
    let beamScaleZ = 0.001;
    let beamOpacity = 0;
    let hitRingScale = 0.1;
    let hitRingOpacity = 0;

    if (p.active) {
      p.elapsed += dt;
      const ms = p.elapsed * 1000;

      // 0-65ms depress 1.15mm; spring return over 110ms after 140ms
      if (ms <= 65) {
        triggerTravelMm = easeOutCubic(ms / 65) * 1.15;
      } else if (ms <= 160) {
        triggerTravelMm = 1.15;
      } else if (ms <= 270) {
        triggerTravelMm = (1 - easeOutCubic((ms - 160) / 110)) * 1.15;
      }

      // 45-110ms illumination ring rises, holds, settles smoothly
      if (ms >= 45 && ms <= 110) {
        illumBoost = 0.35 + easeOutCubic((ms - 45) / 65) * 2.2;
      } else if (ms > 110 && ms <= 450) {
        illumBoost = 2.55;
      } else if (ms > 450 && ms <= 900) {
        illumBoost = 2.55 - easeOutCubic((ms - 450) / 450) * 2.2;
      }

      // 70-270ms tapered additive ranging beam extends 95mm along noseNormal (opacity 0.055)
      if (ms >= 70 && ms <= 450) {
        const ext = clamp((ms - 70) / 200, 0, 1);
        const fade = ms > 300 ? 1 - clamp((ms - 300) / 150, 0, 1) : 1;
        beamScaleZ = Math.max(0.01, easeOutCubic(ext));
        beamOpacity = 0.055 * fade * (0.4 + 0.6 * ext);
      }

      // 270-450ms faint expanding return hit ring at 95mm tip
      if (ms >= 255 && ms <= 520) {
        const rp = clamp((ms - 255) / 265, 0, 1);
        hitRingScale = 0.4 + easeOutCubic(rp) * 1.65;
        hitRingOpacity = Math.sin(rp * Math.PI) * 0.48;
      }

      // 120-320ms 5 side LED segments chase forward, 320-900ms lock to reading then settle
      for (let i = 0; i < 5; i++) {
        const mat = segMatRefs.current[i];
        if (!mat) continue;
        let inten = 0.08;
        if (ms >= 120 && ms <= 320) {
          const chaseCenter = ((ms - 120) / 200) * 4.5;
          const dist = Math.abs(i - chaseCenter);
          inten = dist < 1.1 ? 1.8 * (1 - dist * 0.75) : 0.15;
        } else if (ms > 320 && ms <= 760) {
          inten = i < p.litSegments ? 1.45 : 0.08;
        } else if (ms > 760 && ms <= 900) {
          const fadeOut = 1 - (ms - 760) / 140;
          inten = i < p.litSegments ? 0.3 + 1.15 * fadeOut : 0.06;
        }
        mat.emissiveIntensity = inten;
        mat.color.set(inten > 0.25 ? "#FF8457" : "#383B37");
      }

      if (ms >= 900) {
        p.active = false;
      }
    } else {
      // Quiet resting telemetry bar showing last locked distance softly
      for (let i = 0; i < 5; i++) {
        const mat = segMatRefs.current[i];
        if (!mat) continue;
        const lit = i < p.litSegments;
        mat.emissiveIntensity = lit ? 0.35 : 0.04;
        mat.color.set(lit ? "#D66542" : "#383B37");
      }
    }

    if (triggerMeshRef.current) {
      triggerMeshRef.current.position.y = -triggerTravelMm * MM_TO_WORLD;
    }
    if (illumMatRef.current) {
      illumMatRef.current.emissiveIntensity = illumBoost;
    }
    if (beamGroupRef.current && beamMatRef.current) {
      beamGroupRef.current.visible = beamOpacity > 0.001 && ex < 0.15;
      beamGroupRef.current.scale.set(1, 1, beamScaleZ);
      beamMatRef.current.opacity = beamOpacity;
    }
    if (hitRingRef.current && hitRingMatRef.current) {
      hitRingRef.current.visible = hitRingOpacity > 0.005 && ex < 0.15;
      hitRingRef.current.scale.setScalar(hitRingScale);
      hitRingMatRef.current.opacity = hitRingOpacity;
    }
  });

  const isHighlighted = (part: MeshPartId) => hoveredPart === part || selectedPart === part;
  const activePart = hoveredPart ?? selectedPart;

  return (
    <group position={[0, groundLiftMm * MM_TO_WORLD, 0]} rotation={[0, THREE.MathUtils.degToRad(-14), 0]}>
      {/* Vertical alignment guide during explode */}
      {explode > 0.14 && (
        <Line
          points={[
            [0, -explode * 26 * MM_TO_WORLD, 0],
            [0, explode * 38 * MM_TO_WORLD, 0],
          ]}
          color="#767770"
          lineWidth={1}
          dashed
          dashSize={0.03}
          gapSize={0.025}
          transparent
          opacity={Math.min(0.45, explode * 0.55)}
        />
      )}

      {/* 1. LOWER CHARCOAL RIBBED GRIP HALF (-24mm explode) */}
      <group ref={lowerGroupRef}>
        <mesh
          geometry={assembly.bottom}
          material={lowerMat}
          scale={MM_TO_WORLD}
          castShadow
          receiveShadow
        />
        {/* Rear Ø4.5mm lanyard eyelet metallic grommet */}
        <mesh
          position={[m.lanyardCenter[0] * MM_TO_WORLD, -0.02, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.032, 0.032, 0.075, 24]} />
          <primitive object={champagneMat} attach="material" />
        </mesh>
        <mesh position={[m.lanyardCenter[0] * MM_TO_WORLD, -0.02, 0]}>
          <cylinderGeometry args={[0.0225, 0.0225, 0.078, 20]} />
          <meshStandardMaterial color="#161715" roughness={0.92} />
        </mesh>
      </group>

      {/* 2. INTERNAL LONGITUDINAL PCB + LIPO + VL53L0X OPTICAL STACK (stays centered at Y=0!) */}
      <group
        onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("mcu"); }}
        onPointerOut={(e) => { e.stopPropagation(); onHoverPart?.(null); }}
        onClick={(e) => { e.stopPropagation(); onSelectPart?.("mcu"); }}
      >
        {/* Longitudinal black FR4 PCB */}
        <mesh position={[-4 * m.xScale * MM_TO_WORLD, 0, 0]} castShadow>
          <boxGeometry args={[96 * m.xScale * MM_TO_WORLD, 0.016, 19 * m.zScale * MM_TO_WORLD]} />
          <meshStandardMaterial
            map={pcbTex.map ?? null}
            roughness={0.54}
            emissive={isHighlighted("mcu") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("mcu") ? 0.3 : 0}
          />
        </mesh>
        {/* Slim silver foil LiPo battery nestled behind PCB */}
        <mesh
          position={[-24 * m.xScale * MM_TO_WORLD, -0.032, 0]}
          onPointerOver={(e) => { e.stopPropagation(); onHoverPart?.("battery"); }}
          onClick={(e) => { e.stopPropagation(); onSelectPart?.("battery"); }}
        >
          <boxGeometry args={[46 * m.xScale * MM_TO_WORLD, 0.042, 16 * m.zScale * MM_TO_WORLD]} />
          <meshStandardMaterial
            color="#CFD4D7"
            metalness={0.78}
            roughness={0.28}
            emissive={isHighlighted("battery") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("battery") ? 0.3 : 0}
          />
        </mesh>
        {/* Angled VL53L0X ToF optical module right behind oblique nose */}
        <mesh
          position={[56 * m.xScale * MM_TO_WORLD, 0.005, 0]}
          rotation={[0, -m.headAngleRad, 0]}
        >
          <boxGeometry args={[0.048, 0.165, 0.23]} />
          <meshStandardMaterial color="#1E2832" roughness={0.45} metalness={0.2} />
        </mesh>
      </group>

      {/* 3. UPPER WARM LIGHT GRAY ERGONOMIC SPINE (+24mm explode) */}
      <group ref={upperGroupRef}>
        <mesh
          geometry={assembly.top}
          material={upperMat}
          scale={MM_TO_WORLD}
          castShadow
          receiveShadow
        />

        {/* Flush conformal curved dark trigger socket ring (0.4mm shadow gap, zero floating corners) */}
        <mesh geometry={triggerSocketGeo} scale={MM_TO_WORLD}>
          <meshStandardMaterial color="#161816" roughness={0.92} />
        </mesh>

        {/* Conformal flush 5-segment side emissive LED indicator along +Z flank */}
        <mesh geometry={sideLedBezelGeo} scale={MM_TO_WORLD}>
          <meshStandardMaterial color="#191B19" roughness={0.86} />
        </mesh>
        {sideLedSegments.map(({ idx, pos, rot }) => (
          <mesh key={idx} position={pos} rotation={rot}>
            <boxGeometry args={[0.031, 0.016, 0.004]} />
            <meshStandardMaterial
              ref={(el) => {
                segMatRefs.current[idx] = el;
              }}
              color="#383B37"
              emissive="#FA511B"
              emissiveIntensity={0.2}
              roughness={0.32}
            />
          </mesh>
        ))}

        {/* Crossbreed (e.g. Magpie × Loom) distinctive flush 4-key tactile chord rail along spine */}
        {hasCrossbreedChordRail && (
          <group>
            {crossbreedChordKeys.map(({ idx, kx, ky, slope }) => {
              const isAccent = idx === 0;
              return (
                <group
                  key={idx}
                  position={[kx * MM_TO_WORLD, (ky - 0.35) * MM_TO_WORLD, 0]}
                  rotation={[0, 0, slope]}
                >
                  {/* Flush recessed satin-brass bezel collar */}
                  <mesh position={[0, 0.002, 0]}>
                    <boxGeometry args={[0.088, 0.016, 0.098]} />
                    <primitive object={champagneMat} attach="material" />
                  </mesh>
                  {/* Dark shadow gap */}
                  <mesh position={[0, 0.006, 0]}>
                    <boxGeometry args={[0.078, 0.012, 0.088]} />
                    <meshStandardMaterial color="#161816" roughness={0.92} />
                  </mesh>
                  {/* Miniature tactile chord keycap */}
                  <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
                    <boxGeometry args={[0.068, 0.018, 0.078]} />
                    <meshPhysicalMaterial
                      color={isAccent ? "#F2572B" : "#2D302D"}
                      roughness={isAccent ? 0.34 : 0.44}
                      clearcoat={0.22}
                    />
                  </mesh>
                  {/* Brass tactile chord pip */}
                  <mesh position={[0, 0.025, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.004, 16]} />
                    <primitive object={champagneMat} attach="material" />
                  </mesh>
                </group>
              );
            })}
          </group>
        )}

        {/* Acoustic micro-speaker vent slots flush on rear spine */}
        {Boolean(design.modules.audioId) && (
          <group>
            {[-2, -1, 0, 1, 2].map((i) => {
              const sx = (-50 + i * 2.7) * m.xScale;
              const sy = evaluateWandSurfaceY(m, sx, 0, "upper") + 0.06;
              const slope = evaluateWandSpineSlopeRad(m, sx);
              return (
                <mesh
                  key={i}
                  position={[sx * MM_TO_WORLD, sy * MM_TO_WORLD, 0]}
                  rotation={[0, 0, slope]}
                >
                  <boxGeometry args={[0.01, 0.006, 0.066]} />
                  <meshStandardMaterial color="#1B1D1B" roughness={0.92} />
                </mesh>
              );
            })}
          </group>
        )}

        {/* Optional kid-friendly protective silicone collar */}
        {design.features?.hasKidBumper && (
          <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[17.5 * m.zScale * MM_TO_WORLD, 0.034, 14, 48]} />
            <meshStandardMaterial color="#343734" roughness={0.86} />
          </mesh>
        )}
      </group>

      {/* 4. VERMILION THUMB TRIGGER (+36mm explode, 1.15mm tactile depression) */}
      <group
        ref={triggerGroupRef}
        position={[
          m.triggerCenter[0] * MM_TO_WORLD,
          (m.triggerCenter[1] - 2.1) * MM_TO_WORLD,
          0,
        ]}
        onPointerDown={handleTriggerPointerDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverPart?.("keys");
          if (typeof document !== "undefined") document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          if (hoveredPart === "keys") onHoverPart?.(null);
          if (typeof document !== "undefined") document.body.style.cursor = "auto";
        }}
      >
        <mesh ref={triggerMeshRef} geometry={triggerGeo} scale={MM_TO_WORLD} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#F2572B"
            roughness={0.34}
            metalness={0.02}
            clearcoat={0.22}
            clearcoatRoughness={0.28}
            emissive={isHighlighted("keys") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("keys") ? 0.3 : 0}
          />
        </mesh>
      </group>

      {/* 5. OBLIQUE OPTICAL NOSE + FLUSH CHAMPAGNE SHROUD COLLAR + TWIN OPTICS (+26mm along noseNormal) */}
      <group
        ref={noseGroupRef}
        position={[
          (m.noseCenter[0] + m.noseNormal[0] * 0.35) * MM_TO_WORLD,
          m.noseCenter[1] * MM_TO_WORLD,
          (m.noseCenter[2] + m.noseNormal[2] * 0.35) * MM_TO_WORLD,
        ]}
        rotation={[0, noseYaw, 0]}
        scale={[m.zScale, m.yScale, 1]}
        onPointerDown={(e) => {
          pointerDownRef.current = { x: e.clientX, y: e.clientY };
        }}
        onClick={handleNoseClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverPart?.("optics");
          if (typeof document !== "undefined") document.body.style.cursor = "pointer";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          if (hoveredPart === "optics") onHoverPart?.(null);
          if (typeof document !== "undefined") document.body.style.cursor = "auto";
        }}
      >
        {/* Exact rounded smoked-graphite optical bulkhead plate seated strictly inside bezel (zero corner overhang) */}
        <mesh geometry={noseBackingGeo} material={noseMat} scale={MM_TO_WORLD} />
        <mesh position={[0, 0, 0.008]} material={noseMat}>
          <boxGeometry args={[0.018, 0.105, 0.01]} />
        </mesh>

        {/* Continuous chamfered champagne-aluminum optical shroud collar (27.6×17.4mm, R7.4) */}
        <mesh geometry={bezelGeo} scale={MM_TO_WORLD} castShadow>
          <meshPhysicalMaterial
            color="#B8AC94"
            roughness={0.26}
            metalness={0.88}
            clearcoat={0.14}
            emissive={isHighlighted("optics") ? "#FA511B" : "#000000"}
            emissiveIntensity={isHighlighted("optics") ? 0.25 : 0}
          />
        </mesh>

        {/* Twin recessed dark optical barrels + Ø8.4mm sapphire-tinted convex glass lenses (±6.0mm) */}
        {[-0.06, 0.06].map((ox, i) => (
          <group key={i} position={[ox, 0, 0]}>
            <mesh position={[0, 0, 0.0085]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.043, 0.043, 0.01, 28]} />
              <meshStandardMaterial color="#101518" roughness={0.78} metalness={0.15} />
            </mesh>
            <mesh
              position={[0, 0, 0.011]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[1, 0.25, 1]}
              material={opticsMat}
            >
              <sphereGeometry args={[0.042, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
            </mesh>
          </group>
        ))}

        {/* Clean recessed white illumination ring around right optic */}
        <mesh position={[0.06, 0, 0.0162]}>
          <ringGeometry args={[0.0435, 0.054, 36]} />
          <meshStandardMaterial
            ref={illumMatRef}
            color="#FFFDF8"
            emissive="#FFF3DC"
            emissiveIntensity={0.35}
            roughness={0.2}
          />
        </mesh>

        {/* Faint tapered additive ToF ranging visualization beam (95mm long, R0.55 -> R2.6mm, opacity 0.055) */}
        <group ref={beamGroupRef} position={[-0.06, 0, 0.017]} visible={false}>
          <mesh position={[0, 0, 0.475]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.026, 0.0055, 0.95, 24, 1, true]} />
            <meshBasicMaterial
              ref={beamMatRef}
              color="#FFF0D6"
              transparent
              opacity={0.055}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>

        {/* Faint expanding hit confirmation ring at 95mm simulated range point */}
        <mesh ref={hitRingRef} position={[-0.06, 0, 0.96]} visible={false}>
          <ringGeometry args={[0.045, 0.056, 36]} />
          <meshBasicMaterial
            ref={hitRingMatRef}
            color="#FA511B"
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      <FloatingPartPill
        part={activePart}
        position={[0, (m.heightMm * 0.5 + explode * 36 + 14) * MM_TO_WORLD, 0]}
        partLabels={partLabels}
      />
    </group>
  );
}

/* ============================================================================
 * TOP-LEVEL DISPATCHER FOR NON-BOX INTERACTIVE 3D STUDIO MODELS
 * ========================================================================== */

export function NonBoxModels(props: NonBoxModelsProps) {
  if (props.printBedMode) {
    return <NonBoxPrintBed design={props.design} />;
  }

  switch (props.design.form) {
    case "lantern":
      return <LanternAssembly {...props} />;
    case "gauge":
      return <GaugeAssembly {...props} />;
    case "tray":
      return <TrayAssembly {...props} />;
    case "wand":
      return <WandAssembly {...props} />;
    default:
      return null;
  }
}
