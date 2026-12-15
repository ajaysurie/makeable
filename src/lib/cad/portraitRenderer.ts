import * as THREE from "three";
import type { DeviceDesign, DeviceSimulationState } from "@/types/hardware";
import {
  createAnalogDialTexture,
  createChampagneAluminumMaterial,
  createEnclosureMaterial,
  createOpalMaterial,
  createSatinBrassMaterial,
  createSmokedOpticsMaterial,
  createWandGripMaterial,
  createWandNoseMaterial,
  createWandShellMaterial,
  getPcbTextures,
} from "@/lib/cad/materials";
import {
  createHollowShellGeometry,
  createRoundedRectShape,
  createSeamGasketGeometry,
  getEnclosureSplitMetrics,
  MM_TO_WORLD,
} from "@/lib/cad/enclosureGeometry";
import {
  buildNonBoxAssembly,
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
  isNonBoxForm,
} from "@/lib/cad/nonBoxGeometry";
import { drawDeviceDisplay } from "@/lib/cad/displayCanvas";

export interface PortraitRenderOptions {
  width?: number;
  height?: number;
  /** Transparent alpha PNG (default true) so cards control their own studio tint backdrop */
  transparent?: boolean;
  /** Optional backdrop hex fill when transparent === false */
  backdropHex?: string;
}

interface SharedRendererState {
  renderer: THREE.WebGLRenderer;
  pmremEnv: THREE.Texture;
  contactShadowTex: THREE.CanvasTexture | null;
}

const MAX_CACHE_ENTRIES = 64;
const portraitCache = new Map<string, string>();
let sharedState: SharedRendererState | null = null;
let webglUnavailable = false;
let renderQueue: Promise<void> = Promise.resolve();

/** Stable fingerprint key for LRU portrait caching */
export function getPortraitCacheKey(
  design: DeviceDesign,
  opts?: PortraitRenderOptions,
): string {
  const w = opts?.width ?? 640;
  const h = opts?.height ?? 480;
  const transparent = opts?.transparent ?? true;
  const bg = transparent ? "alpha" : (opts?.backdropHex ?? design.backdropHex ?? "#F3F1EC");
  const d = design.dimensions;
  const f = design.features ?? {};
  return [
    design.id,
    design.form,
    design.finish,
    `${d.width}x${d.depth}x${d.height}r${d.radius}w${d.wall}`,
    design.display.enabled ? `${design.display.tech}:${design.display.theme}:${design.display.headline}` : "nodisp",
    `${design.controls.hasEncoder ? 1 : 0}:${design.controls.keyCount}:${design.controls.accentKeyIndex}`,
    `${f.hasAntenna ? 1 : 0}${f.hasThermalPaperSlot ? 1 : 0}${f.hasNfcLandingPad ? 1 : 0}${f.hasAmbientLightMatrix ? 1 : 0}${f.wallMounted ? 1 : 0}${f.hasKidBumper ? 1 : 0}${f.hasServoNeedle ? 1 : 0}`,
    `${f.fluteCount ?? ""}:${f.standAngleDeg ?? ""}:${f.dishDepthMm ?? ""}:${f.headAngleDeg ?? ""}:${f.gaugeUnitLabel ?? ""}:${f.gaugeScaleMax ?? ""}:${f.ambientGlowHex ?? ""}:${f.crossbreedPartnerName ?? ""}`,
    `${w}x${h}:${bg}`,
  ].join("|");
}

export function clearPortraitCache(): void {
  portraitCache.clear();
}

export function disposePortraitRenderer(): void {
  if (sharedState) {
    sharedState.pmremEnv.dispose();
    sharedState.contactShadowTex?.dispose();
    sharedState.renderer.dispose();
    sharedState = null;
  }
}

/** Builds a crisp studio softbox PMREM environment once on the shared offscreen renderer */
function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#D5D2CA");

  const addPanel = (
    color: string,
    intensity: number,
    scale: [number, number],
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(scale[0], scale[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Upper-left warm key softbox
  addPanel("#FFF9EE", 2.8, [6.5, 4.5], [-3.8, 4.8, 2.8]);
  // Right cool rim strip separating light ceramics from backdrop
  addPanel("#DCEBFF", 2.1, [1.6, 4.5], [4.2, 2.5, 0.9]);
  // Rear narrow rim highlight to articulate silhouettes
  addPanel("#FFFFFF", 3.1, [6.5, 1.0], [0.6, 3.2, -4.2]);
  // Front-right dim broad fill
  addPanel("#F5F2EA", 0.9, [5.0, 2.4], [1.4, 1.0, 4.5]);
  // Warm lower bounce card so walnut bases & satin brass rings read legibly
  addPanel("#F3E4CC", 0.78, [4.8, 2.2], [-1.4, -0.6, 3.2], [0, 0.3, 0]);
  // Overhead silk diffuser
  addPanel("#FAF8F2", 1.15, [6.0, 6.0], [0, 5.4, 0]);
  // Negative-fill dark reflection card for metallic contrast
  addPanel("#161817", 0.08, [2.8, 3.8], [3.6, 1.4, -1.2]);

  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

/** Tight grounded dual-layer radial shadow (0.22 tight core + 0.11 soft outer falloff) */
function createContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const half = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // Soft outer ambient falloff (0.11)
  const broad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.96);
  broad.addColorStop(0, "rgba(40, 36, 30, 0.11)");
  broad.addColorStop(0.5, "rgba(40, 36, 30, 0.045)");
  broad.addColorStop(1, "rgba(40, 36, 30, 0)");
  ctx.fillStyle = broad;
  ctx.fillRect(0, 0, size, size);

  // Tight grounded contact core (0.22) hugging bases & rubber feet
  const tight = ctx.createRadialGradient(half, half, 0, half, half, half * 0.48);
  tight.addColorStop(0, "rgba(32, 29, 25, 0.22)");
  tight.addColorStop(0.62, "rgba(32, 29, 25, 0.08)");
  tight.addColorStop(1, "rgba(32, 29, 25, 0)");
  ctx.fillStyle = tight;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getSharedRenderer(): SharedRendererState | null {
  if (webglUnavailable || typeof document === "undefined") return null;
  if (sharedState) return sharedState;

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = false;

    const pmremEnv = createStudioEnvironment(renderer);
    const contactShadowTex = createContactShadowTexture();
    sharedState = { renderer, pmremEnv, contactShadowTex };
    return sharedState;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

interface Disposables {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

function trackGeo<T extends THREE.BufferGeometry>(d: Disposables, g: T): T {
  d.geometries.push(g);
  return g;
}

function trackMat<T extends THREE.Material>(d: Disposables, m: T): T {
  d.materials.push(m);
  return m;
}

function trackTex<T extends THREE.Texture>(d: Disposables, t: T): T {
  d.textures.push(t);
  return t;
}

/**
 * Computes exact world-space bounding box from actual transformed mesh vertices rather than
 * local AABB corners (critical for tilted circular forms like Omen so phantom AABB corners
 * never lift rubber easel feet off Y = 0).
 */
function computeExactWorldBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !child.geometry) return;
    const pos = child.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(child.matrixWorld);
      box.expandByPoint(v);
    }
  });
  return box;
}

/** Builds a crisp portrait assembly for the Lantern form (vertical, glowing lower two-thirds) */
function buildLanternPortraitObject(
  design: DeviceDesign,
  disp: Disposables,
): THREE.Group {
  const root = new THREE.Group();
  const asm = buildNonBoxAssembly(design);
  const m = getLanternMetrics(design);
  trackGeo(disp, asm.bottom);
  trackGeo(disp, asm.top);

  const pedMat = trackMat(disp, createEnclosureMaterial(design.finish));
  if (design.finish === "walnut") {
    // Rich warm oiled walnut (#7A4E34 effective) without crushing the wood-grain texture
    pedMat.color.set(pedMat.map ? "#E8CBB0" : "#7A4E34");
    pedMat.roughness = 0.48;
    pedMat.clearcoat = 0.22;
    pedMat.clearcoatRoughness = 0.34;
    pedMat.envMapIntensity = 1.25;
  }
  const brassMat = trackMat(disp, createSatinBrassMaterial());
  const opalMat = trackMat(disp, createOpalMaterial({ lowCost: true, emissiveIntensity: 0.14 }));

  const pedMesh = new THREE.Mesh(asm.bottom, pedMat);
  pedMesh.scale.setScalar(MM_TO_WORLD);
  root.add(pedMesh);

  // Brass weight reveal hairline at base
  const weightGeo = trackGeo(
    disp,
    new THREE.CylinderGeometry(38.5 * m.rScale * MM_TO_WORLD, 38.5 * m.rScale * MM_TO_WORLD, 0.022, 64),
  );
  const weightMesh = new THREE.Mesh(weightGeo, brassMat);
  weightMesh.position.y = 5.5 * MM_TO_WORLD;
  root.add(weightMesh);

  // 96-knurl brass dimmer collar + dark enamel index line
  const collarGeo = trackGeo(disp, createLanternBrassCollarGeometry(m.collarOuterR, 4.8));
  const collarMesh = new THREE.Mesh(collarGeo, brassMat);
  collarMesh.scale.setScalar(MM_TO_WORLD);
  collarMesh.position.y = m.collarCenterY * MM_TO_WORLD;
  root.add(collarMesh);

  const idxGeo = trackGeo(disp, new THREE.BoxGeometry(0.008, 0.032, 0.012));
  const idxMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#1E1E1C", roughness: 0.6 }));
  const idxMesh = new THREE.Mesh(idxGeo, idxMat);
  idxMesh.position.set(0, m.collarCenterY * MM_TO_WORLD, m.collarOuterR * MM_TO_WORLD + 0.002);
  root.add(idxMesh);

  // Internal glowing lower two-thirds light tube with rich ember-to-ivory luminosity
  const tubeH = Math.max(20, m.tubeTopY - m.tubeBottomY);
  const tubeGeo = trackGeo(
    disp,
    new THREE.CylinderGeometry(
      m.tubeRadiusMm * MM_TO_WORLD,
      m.tubeRadiusMm * MM_TO_WORLD,
      tubeH * MM_TO_WORLD,
      40,
      24,
      false,
    ),
  );
  const tubeMat = trackMat(
    disp,
    new THREE.ShaderMaterial({
      uniforms: {
        uFill: { value: 0.72 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uFill;
        varying vec2 vUv;
        void main() {
          float y = vUv.y;
          vec3 lower = vec3(1.0, 0.541, 0.208);   // #FF8A35
          vec3 core  = vec3(1.0, 0.800, 0.431);   // #FFCC6E
          vec3 menis = vec3(1.0, 0.953, 0.831);   // #FFF3D4
          vec3 unlit = vec3(0.95, 0.84, 0.675);
          vec3 litCol = mix(lower, core, smoothstep(0.0, 0.48, y));
          float menisBand = exp(-pow((y - uFill) / 0.058, 2.0));
          litCol = mix(litCol, menis, menisBand * 0.9);
          float litMask = 1.0 - smoothstep(uFill - 0.045, uFill + 0.052, y);
          float upperScatter = exp(-max(0.0, y - uFill) * 3.6);
          vec3 unlitWarm = mix(unlit * 0.58, core * 0.96, upperScatter * 0.55);
          vec3 col = mix(unlitWarm, litCol * 2.15, litMask);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
  tubeMesh.position.y = (m.tubeBottomY + tubeH * 0.5) * MM_TO_WORLD;
  root.add(tubeMesh);

  // Internal warm lantern point light illuminating the 32 fluted opal ridges from within
  const innerLight = new THREE.PointLight("#FFA84C", 2.2, 2.2, 2);
  innerLight.position.set(0, (m.tubeBottomY + tubeH * 0.46) * MM_TO_WORLD, 0);
  root.add(innerLight);

  // Gentle warm lower fill light so the oiled walnut pedestal grain & brass dimmer collar gleam
  const baseFillLight = new THREE.PointLight("#FFE1BA", 0.65, 2.2, 2);
  baseFillLight.position.set(0.38, 0.24, 0.62);
  root.add(baseFillLight);

  // Fluted translucent opal chimney
  const chimneyMesh = new THREE.Mesh(asm.top, opalMat);
  chimneyMesh.scale.setScalar(MM_TO_WORLD);
  root.add(chimneyMesh);

  // Crossbreed Lantern × Gauge optional brass pointer hand
  if (design.features?.hasServoNeedle) {
    const handGeo = trackGeo(disp, createGaugeNeedleGeometry(0.45));
    const handMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#D94B2B", roughness: 0.35 }));
    const hand = new THREE.Mesh(handGeo, handMat);
    hand.scale.setScalar(MM_TO_WORLD);
    hand.position.set(0, m.collarCenterY * MM_TO_WORLD + 0.05, m.collarOuterR * MM_TO_WORLD + 0.025);
    hand.rotation.z = -0.35;
    root.add(hand);
  }

  return root;
}

/** Builds a crisp portrait assembly for the Gauge form (almost frontal, needle at 63%) */
function buildGaugePortraitObject(
  design: DeviceDesign,
  disp: Disposables,
): THREE.Group {
  const root = new THREE.Group();
  const asm = buildNonBoxAssembly(design);
  const m = getGaugeMetrics(design);
  trackGeo(disp, asm.bottom);
  trackGeo(disp, asm.top);

  const dialGroup = new THREE.Group();
  const tiltRad = THREE.MathUtils.degToRad(m.standAngleDeg);
  dialGroup.rotation.x = -tiltRad;

  const rearMat = trackMat(disp, createEnclosureMaterial(design.finish));
  const bezelMat = trackMat(
    disp,
    design.finish === "walnut" || design.finish === "aluminum"
      ? createEnclosureMaterial(design.finish)
      : createSatinBrassMaterial(),
  );
  const brassMat = trackMat(disp, createSatinBrassMaterial());

  const rearMesh = new THREE.Mesh(asm.bottom, rearMat);
  rearMesh.scale.setScalar(MM_TO_WORLD);
  dialGroup.add(rearMesh);

  const frontMesh = new THREE.Mesh(asm.top, bezelMat);
  frontMesh.scale.setScalar(MM_TO_WORLD);
  dialGroup.add(frontMesh);

  // Crisp 2048×2048 archival cream paper analog dial faceplate
  const dialTex = createAnalogDialTexture({
    unitLabel: design.features?.gaugeUnitLabel ?? "CM",
    scaleMax: design.features?.gaugeScaleMax ?? 100,
    makerMark: `${design.code || "RD–02"} · MAKEABLE`,
  });
  const faceGeo = trackGeo(
    disp,
    new THREE.CircleGeometry(m.faceplateOuterR * MM_TO_WORLD, 96),
  );
  const faceMat = trackMat(
    disp,
    new THREE.MeshStandardMaterial({
      color: "#FFFFFF",
      map: dialTex ?? null,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.z = (m.faceplateFrontZ + 0.08) * MM_TO_WORLD;
  dialGroup.add(faceMesh);

  // Beveled vermilion needle poised at HUNGRY (-60°) for Dog Fed Dial, or 63% (+19.5°) default
  const scale = m.diameterMm / 118;
  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0, m.needleZ * MM_TO_WORLD);
  const needleAngleRad = THREE.MathUtils.degToRad(
    design.features?.gaugeUnitLabel === "DOG FED" ? -60 : -75 + 150 * 0.63,
  );
  needlePivot.rotation.z = -needleAngleRad;

  const needleGeo = trackGeo(disp, createGaugeNeedleGeometry(scale));
  const needleMat = trackMat(
    disp,
    new THREE.MeshPhysicalMaterial({
      color: "#D94B2B",
      roughness: 0.32,
      metalness: 0.05,
      clearcoat: 0.35,
    }),
  );
  const needleMesh = new THREE.Mesh(needleGeo, needleMat);
  needleMesh.scale.setScalar(MM_TO_WORLD);
  needlePivot.add(needleMesh);

  // Ø11.2mm satin brass center hub + Ø5.6mm black screw cap
  const hubGeo = trackGeo(disp, new THREE.CylinderGeometry(5.6 * MM_TO_WORLD, 5.6 * MM_TO_WORLD, 2.5 * MM_TO_WORLD, 32));
  const hubMesh = new THREE.Mesh(hubGeo, brassMat);
  hubMesh.rotation.x = Math.PI / 2;
  hubMesh.position.z = 0.008;
  needlePivot.add(hubMesh);

  const capGeo = trackGeo(disp, new THREE.CylinderGeometry(2.8 * MM_TO_WORLD, 2.8 * MM_TO_WORLD, 1.0 * MM_TO_WORLD, 24));
  const capMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#1C1D1B", roughness: 0.55 }));
  const capMesh = new THREE.Mesh(capGeo, capMat);
  capMesh.rotation.x = Math.PI / 2;
  capMesh.position.z = 0.021;
  needlePivot.add(capMesh);

  dialGroup.add(needlePivot);

  // Subtle mineral crystal glass front reflection
  const glassGeo = trackGeo(disp, new THREE.CircleGeometry((m.faceplateOuterR + 0.3) * MM_TO_WORLD, 96));
  const glassMat = trackMat(
    disp,
    new THREE.MeshPhysicalMaterial({
      color: "#FFFFFF",
      transparent: true,
      opacity: 0.11,
      roughness: 0.05,
      clearcoat: 1,
      depthWrite: false,
    }),
  );
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.z = m.glazingFrontZ * MM_TO_WORLD;
  dialGroup.add(glassMesh);

  // Dead-level folded brass easel stand legs + horizontal rubber foot pads compensating for stand tiltRad
  if (!design.features?.wallMounted) {
    const legX = 32 * scale;
    const cosT = Math.cos(tiltRad);
    const sinT = Math.sin(tiltRad);
    const caseLowestWorldY = -m.outerR * cosT + (m.caseBackZ + 4.4) * sinT;
    const floorWorldY = caseLowestWorldY - 1.4 * scale;
    const railWorldY = floorWorldY + 2.4 * scale;
    const padCenterWorldY = floorWorldY + 1.0;
    const frontFootZ = m.caseBackZ - 11 * scale;
    const rearFootZ = m.caseBackZ - 38 * scale;
    const yLocalAt = (zLoc: number, wy: number) => (wy - zLoc * sinT) / cosT;

    const footMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#222422", roughness: 0.9 }));
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * legX, -24 * scale, m.caseBackZ + 2),
        new THREE.Vector3(side * legX, yLocalAt(frontFootZ, railWorldY + 0.6), frontFootZ),
        new THREE.Vector3(side * legX, yLocalAt(rearFootZ, railWorldY), rearFootZ),
        new THREE.Vector3(side * (legX * 0.92), yLocalAt(rearFootZ - 3 * scale, railWorldY), rearFootZ - 3 * scale),
      ]);
      const legGeo = trackGeo(disp, new THREE.TubeGeometry(curve, 24, 2.0, 14, false));
      const legMesh = new THREE.Mesh(legGeo, brassMat);
      legMesh.scale.setScalar(MM_TO_WORLD);
      dialGroup.add(legMesh);

      // Rear horizontal rubber foot pad resting squarely on Y = 0
      const rearPadGeo = trackGeo(disp, new THREE.CylinderGeometry(0.04, 0.042, 0.02, 20));
      const rearPadMesh = new THREE.Mesh(rearPadGeo, footMat);
      rearPadMesh.position.set(
        side * legX * MM_TO_WORLD,
        yLocalAt(rearFootZ, padCenterWorldY) * MM_TO_WORLD,
        rearFootZ * MM_TO_WORLD,
      );
      rearPadMesh.rotation.x = tiltRad;
      dialGroup.add(rearPadMesh);

      // Front horizontal rubber foot pad resting squarely on Y = 0
      const frontPadGeo = trackGeo(disp, new THREE.CylinderGeometry(0.036, 0.038, 0.02, 20));
      const frontPadMesh = new THREE.Mesh(frontPadGeo, footMat);
      frontPadMesh.position.set(
        side * legX * MM_TO_WORLD,
        yLocalAt(frontFootZ, padCenterWorldY) * MM_TO_WORLD,
        frontFootZ * MM_TO_WORLD,
      );
      frontPadMesh.rotation.x = tiltRad;
      dialGroup.add(frontPadMesh);
    }
  }

  root.add(dialGroup);

  // Seat exact transformed assembly (including tilted easel legs & rubber foot pads) cleanly at Y = 0
  const box = computeExactWorldBounds(root);
  if (Number.isFinite(box.min.y)) {
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  }
  return root;
}

/** Builds a crisp portrait assembly for the Tray form (3/4 overhead, warm amber light ring) */
function buildTrayPortraitObject(
  design: DeviceDesign,
  disp: Disposables,
): THREE.Group {
  const root = new THREE.Group();
  const asm = buildNonBoxAssembly(design);
  const m = getTrayMetrics(design);
  trackGeo(disp, asm.bottom);
  trackGeo(disp, asm.top);

  const shellMat = trackMat(disp, createEnclosureMaterial(design.finish));
  const opticsMat = trackMat(disp, createSmokedOpticsMaterial());

  const bottomMesh = new THREE.Mesh(asm.bottom, shellMat);
  bottomMesh.scale.setScalar(MM_TO_WORLD);
  root.add(bottomMesh);

  const topMesh = new THREE.Mesh(asm.top, shellMat);
  topMesh.scale.setScalar(MM_TO_WORLD);
  root.add(topMesh);

  // Smoked optical eye bezel & sensor window at dish center
  const bezelGeo = trackGeo(disp, new THREE.CylinderGeometry(0.06, 0.062, 0.012, 48));
  const bezelMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#22292D", roughness: 0.35, metalness: 0.3 }));
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.y = (m.landingY - 0.15) * MM_TO_WORLD;
  root.add(bezelMesh);

  const eyeGeo = trackGeo(disp, new THREE.CylinderGeometry(0.042, 0.042, 0.011, 48));
  const eyeMesh = new THREE.Mesh(eyeGeo, opticsMat);
  eyeMesh.position.y = (m.landingY - 0.08) * MM_TO_WORLD;
  root.add(eyeMesh);

  // Warm glowing Ready amber annular light ring (#FFB03E) tucked beneath inner bevel
  const ringGeo = trackGeo(
    disp,
    new THREE.TorusGeometry(m.lightRingR * MM_TO_WORLD, 0.0072, 16, 128),
  );
  const ringMat = trackMat(
    disp,
    new THREE.MeshStandardMaterial({
      color: "#FFE0A8",
      emissive: "#FFB03E",
      emissiveIntensity: 1.85,
      roughness: 0.25,
    }),
  );
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = (m.lightRingY + 0.15) * MM_TO_WORLD;
  root.add(ringMesh);

  return root;
}

/** Builds a crisp portrait assembly for the Wand form (diagonal, graphite nose forward) */
function buildWandPortraitObject(
  design: DeviceDesign,
  disp: Disposables,
): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const asm = buildNonBoxAssembly(design);
  const m = getWandMetrics(design);
  trackGeo(disp, asm.bottom);
  trackGeo(disp, asm.top);

  const upperMat = trackMat(
    disp,
    design.finish === "pla" || design.finish === "ceramic"
      ? createWandShellMaterial()
      : createEnclosureMaterial(design.finish),
  );
  const lowerMat = trackMat(disp, createWandGripMaterial());
  const noseMat = trackMat(disp, createWandNoseMaterial());
  const champagneMat = trackMat(disp, createChampagneAluminumMaterial());
  const opticsMat = trackMat(disp, createSmokedOpticsMaterial());

  const lowerMesh = new THREE.Mesh(asm.bottom, lowerMat);
  lowerMesh.scale.setScalar(MM_TO_WORLD);
  body.add(lowerMesh);

  const upperMesh = new THREE.Mesh(asm.top, upperMat);
  upperMesh.scale.setScalar(MM_TO_WORLD);
  body.add(upperMesh);

  // Flush oblique smoked graphite optical nose plate + champagne shroud collar + twin sapphire-tinted lenses
  const noseGroup = new THREE.Group();
  noseGroup.position.set(
    (m.noseCenter[0] + m.noseNormal[0] * 0.35) * MM_TO_WORLD,
    m.noseCenter[1] * MM_TO_WORLD,
    (m.noseCenter[2] + m.noseNormal[2] * 0.35) * MM_TO_WORLD,
  );
  // Align +Z of noseGroup with outward noseNormal (nx, 0, nz)
  const noseYaw = Math.atan2(m.noseNormal[0], m.noseNormal[2]);
  noseGroup.rotation.y = noseYaw;
  noseGroup.scale.set(m.zScale, m.yScale, 1);

  const backingGeo = trackGeo(disp, createWandNoseBackingGeometry());
  const backingMesh = new THREE.Mesh(backingGeo, noseMat);
  backingMesh.scale.setScalar(MM_TO_WORLD);
  noseGroup.add(backingMesh);

  const dividerGeo = trackGeo(disp, new THREE.BoxGeometry(0.018, 0.105, 0.01));
  const dividerMesh = new THREE.Mesh(dividerGeo, noseMat);
  dividerMesh.position.set(0, 0, 0.008);
  noseGroup.add(dividerMesh);

  const bezelGeo = trackGeo(disp, createWandOpticalBezelGeometry());
  const bezelMesh = new THREE.Mesh(bezelGeo, champagneMat);
  bezelMesh.scale.setScalar(MM_TO_WORLD);
  noseGroup.add(bezelMesh);

  // Twin recessed dark optical barrels + Ø8.4mm sapphire-tinted convex glass lenses
  const barrelGeo = trackGeo(disp, new THREE.CylinderGeometry(0.043, 0.043, 0.01, 28));
  const barrelMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#101518", roughness: 0.78, metalness: 0.15 }));
  const lensGeo = trackGeo(disp, new THREE.SphereGeometry(0.042, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45));
  for (const ox of [-0.06, 0.06]) {
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(ox, 0, 0.0085);
    noseGroup.add(barrel);

    const lens = new THREE.Mesh(lensGeo, opticsMat);
    lens.rotation.x = Math.PI / 2;
    lens.scale.set(1, 0.25, 1);
    lens.position.set(ox, 0, 0.011);
    noseGroup.add(lens);
  }

  // Clean recessed white illumination ring around right optic
  const illumGeo = trackGeo(disp, new THREE.RingGeometry(0.0435, 0.054, 36));
  const illumMat = trackMat(
    disp,
    new THREE.MeshStandardMaterial({
      color: "#FAF7F0",
      emissive: "#FFF2D8",
      emissiveIntensity: 0.7,
      roughness: 0.2,
    }),
  );
  const illumMesh = new THREE.Mesh(illumGeo, illumMat);
  illumMesh.position.set(0.06, 0, 0.0162);
  noseGroup.add(illumMesh);
  body.add(noseGroup);

  // Conformal curved dark trigger socket ring seated flush on upper loft spine
  const socketGeo = trackGeo(disp, createWandTriggerSocketGeometry(m));
  const socketMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#161816", roughness: 0.92 }));
  const socketMesh = new THREE.Mesh(socketGeo, socketMat);
  socketMesh.scale.setScalar(MM_TO_WORLD);
  body.add(socketMesh);

  // Vermilion thumb trigger (#F2572B) seated cleanly inside conformal socket
  const trigGeo = trackGeo(disp, createWandTriggerGeometry());
  const trigMat = trackMat(
    disp,
    new THREE.MeshPhysicalMaterial({
      color: "#F2572B",
      roughness: 0.34,
      clearcoat: 0.22,
    }),
  );
  const trigMesh = new THREE.Mesh(trigGeo, trigMat);
  trigMesh.scale.setScalar(MM_TO_WORLD);
  trigMesh.position.set(
    m.triggerCenter[0] * MM_TO_WORLD,
    (m.triggerCenter[1] - 2.1) * MM_TO_WORLD,
    0,
  );
  body.add(trigMesh);

  // Conformal flush charcoal side LED bezel + 5 surface-aligned emissive segments along +Z flank
  const ledBezelGeo = trackGeo(disp, createWandSideLedBezelGeometry(m));
  const ledBezelMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#191B19", roughness: 0.86 }));
  const ledBezelMesh = new THREE.Mesh(ledBezelGeo, ledBezelMat);
  ledBezelMesh.scale.setScalar(MM_TO_WORLD);
  body.add(ledBezelMesh);

  const yLed = 2.6 * m.yScale;
  const segGeo = trackGeo(disp, new THREE.BoxGeometry(0.031, 0.016, 0.004));
  for (let i = 0; i < 5; i++) {
    const segX = (25 + i * 4.5) * m.xScale;
    const zSurf = evaluateWandSurfaceZ(m, segX, yLed);
    const dzDx =
      (evaluateWandSurfaceZ(m, segX + 1.5, yLed) - evaluateWandSurfaceZ(m, segX - 1.5, yLed)) / 3.0;
    const dzDy =
      (evaluateWandSurfaceZ(m, segX, yLed + 1.0) - evaluateWandSurfaceZ(m, segX, yLed - 1.0)) / 2.0;
    const active = i < 3;
    const segMat = trackMat(
      disp,
      new THREE.MeshStandardMaterial({
        color: active ? "#FF7C4D" : "#383B37",
        emissive: active ? "#FA511B" : "#000000",
        emissiveIntensity: active ? 1.2 : 0,
        roughness: 0.32,
      }),
    );
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.position.set(segX * MM_TO_WORLD, yLed * MM_TO_WORLD, (zSurf + 0.19) * MM_TO_WORLD);
    seg.rotation.set(Math.atan(dzDy), -Math.atan(dzDx), 0);
    body.add(seg);
  }

  // Crossbreed (e.g. Magpie × Loom): 4 recessed tactile chord keycaps along spine behind trigger
  if (Boolean(design.features?.crossbreedPartnerName) || design.controls.keyCount >= 3) {
    const collarBoxGeo = trackGeo(disp, new THREE.BoxGeometry(0.088, 0.016, 0.098));
    const keyBoxGeo = trackGeo(disp, new THREE.BoxGeometry(0.068, 0.018, 0.078));
    const pipGeo = trackGeo(disp, new THREE.CylinderGeometry(0.011, 0.011, 0.004, 16));
    const keyDarkMat = trackMat(disp, new THREE.MeshPhysicalMaterial({ color: "#2D302D", roughness: 0.44, clearcoat: 0.22 }));
    const keyAccentMat = trackMat(disp, new THREE.MeshPhysicalMaterial({ color: "#F2572B", roughness: 0.34, clearcoat: 0.22 }));
    for (const [idx, xCanon] of [-31, -20, -9, 2].entries()) {
      const kx = xCanon * m.xScale;
      const ky = evaluateWandSurfaceY(m, kx, 0, "upper");
      const slope = evaluateWandSpineSlopeRad(m, kx);
      const kGroup = new THREE.Group();
      kGroup.position.set(kx * MM_TO_WORLD, (ky - 0.35) * MM_TO_WORLD, 0);
      kGroup.rotation.z = slope;
      const collar = new THREE.Mesh(collarBoxGeo, champagneMat);
      collar.position.y = 0.002;
      kGroup.add(collar);
      const cap = new THREE.Mesh(keyBoxGeo, idx === 0 ? keyAccentMat : keyDarkMat);
      cap.position.y = 0.015;
      kGroup.add(cap);
      const pip = new THREE.Mesh(pipGeo, champagneMat);
      pip.position.y = 0.025;
      kGroup.add(pip);
      body.add(kGroup);
    }
  }

  // Subtle acoustic speaker vents on rear spine when audio is equipped
  if (Boolean(design.modules.audioId)) {
    const ventGeo = trackGeo(disp, new THREE.BoxGeometry(0.01, 0.006, 0.066));
    const ventMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#1B1D1B", roughness: 0.92 }));
    for (const i of [-2, -1, 0, 1, 2]) {
      const sx = (-50 + i * 2.7) * m.xScale;
      const sy = evaluateWandSurfaceY(m, sx, 0, "upper") + 0.06;
      const slope = evaluateWandSpineSlopeRad(m, sx);
      const vent = new THREE.Mesh(ventGeo, ventMat);
      vent.position.set(sx * MM_TO_WORLD, sy * MM_TO_WORLD, 0);
      vent.rotation.z = slope;
      body.add(vent);
    }
  }

  // Diagonal exhibition yaw (-14°)
  body.rotation.y = THREE.MathUtils.degToRad(-14);
  root.add(body);

  const box = computeExactWorldBounds(root);
  if (Number.isFinite(box.min.y)) {
    root.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  }
  return root;
}

/** Builds a crisp portrait assembly for the 6 existing forms (Chit, Touchstone, Beacon, Hearth, Loom, Plinth) */
function buildClassicPortraitObject(
  design: DeviceDesign,
  disp: Disposables,
): THREE.Group {
  const root = new THREE.Group();
  const m = getEnclosureSplitMetrics(design);
  const w = m.effectiveWidth;
  const d = m.effectiveDepth;
  const wall = design.dimensions.wall;

  const bottomGeo = trackGeo(disp, createHollowShellGeometry(design, "bottom"));
  const topGeo = trackGeo(disp, createHollowShellGeometry(design, "top"));
  const seamGeo = trackGeo(disp, createSeamGasketGeometry(w, d, m.effectiveRadius, wall));

  const shellMat = trackMat(disp, createEnclosureMaterial(design.finish));
  const seamMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#1E201D", roughness: 0.92 }));

  const bottomMesh = new THREE.Mesh(bottomGeo, shellMat);
  bottomMesh.scale.setScalar(MM_TO_WORLD);
  root.add(bottomMesh);

  const topBaseY = (m.bottomH + m.seamMm) * MM_TO_WORLD;
  const topMesh = new THREE.Mesh(topGeo, shellMat);
  topMesh.scale.setScalar(MM_TO_WORLD);
  topMesh.position.y = topBaseY;
  root.add(topMesh);

  if (design.finish !== "polycarbonate") {
    const seamMesh = new THREE.Mesh(seamGeo, seamMat);
    seamMesh.scale.setScalar(MM_TO_WORLD);
    seamMesh.position.y = topBaseY - 0.0018;
    root.add(seamMesh);
  } else {
    // Expose matte black FR4 PCB inside translucent polycarbonate (Loom / Hearth)
    const pcbTex = getPcbTextures();
    const pcbGeo = trackGeo(
      disp,
      new THREE.BoxGeometry((w - wall * 2 - 6) * MM_TO_WORLD, 0.016, (d - wall * 2 - 6) * MM_TO_WORLD),
    );
    const pcbMat = trackMat(
      disp,
      new THREE.MeshStandardMaterial({
        color: "#FFFFFF",
        map: pcbTex.map ?? null,
        roughness: 0.55,
      }),
    );
    const pcb = new THREE.Mesh(pcbGeo, pcbMat);
    pcb.position.y = (m.bottomH - 2.2) * MM_TO_WORLD;
    root.add(pcb);
  }

  const getTopY = (zMm: number): number => {
    const baseTop = m.bottomH + m.seamMm + m.topH;
    if (m.deskExtraRearMm <= 0.01) return baseTop;
    const t = Math.max(0, Math.min(1, (d * 0.5 - zMm) / d));
    return baseTop + t * m.deskExtraRearMm;
  };

  const hasDisp = design.display.enabled;
  const hasEnc = design.controls.hasEncoder;
  const keyCount = design.controls.keyCount;
  const hasRight = hasEnc || keyCount > 0;
  const innerW = w - wall * 2 - 7;
  const innerD = d - wall * 2 - 7;

  // 1. Live drawn OLED / E-Ink Display
  if (hasDisp && typeof document !== "undefined") {
    let dispX = 0;
    let dispZ = 0;
    let dispW = innerW * 0.84;
    let dispD = innerD * 0.76;
    if (design.form === "dial") {
      const r = w * 0.5;
      dispZ = hasEnc ? -r * 0.22 : 0;
      dispW = r * 1.1;
      dispD = r * (hasEnc ? 0.7 : 1.02);
    } else if (design.form === "tile") {
      dispZ = hasRight ? -d * 0.1 : 0;
      dispW = w - wall * 2 - 11;
      dispD = d - wall * 2 - (hasRight ? 24 : 14);
    } else if (hasRight) {
      dispX = -innerW * 0.21;
      dispW = innerW * 0.57;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    const defaultSim: DeviceSimulationState = {
      encoderSteps: 0,
      timerMinutes: 45,
      isRunning: false,
      completedCount: 1,
      activePage: 0,
      activeKeyIndex: null,
      lastInteractionLabel: null,
    };
    if (ctx) {
      drawDeviceDisplay(ctx, 512, 360, design, defaultSim, 1.2);
    }
    const dispTex = trackTex(disp, new THREE.CanvasTexture(canvas));
    dispTex.colorSpace = THREE.SRGBColorSpace;
    dispTex.needsUpdate = true;

    const dispGroup = new THREE.Group();
    dispGroup.position.set(dispX * MM_TO_WORLD, (getTopY(dispZ) + 0.08) * MM_TO_WORLD, dispZ * MM_TO_WORLD);
    dispGroup.rotation.x = m.deskTiltRad;

    const bezelGeo = trackGeo(disp, new THREE.BoxGeometry((dispW + 1.8) * MM_TO_WORLD, 0.012, (dispD + 1.8) * MM_TO_WORLD));
    const bezelMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#191C1A", roughness: 0.48 }));
    dispGroup.add(new THREE.Mesh(bezelGeo, bezelMat));

    const screenGeo = trackGeo(disp, new THREE.PlaneGeometry(dispW * MM_TO_WORLD, dispD * MM_TO_WORLD));
    const screenMat = trackMat(disp, new THREE.MeshBasicMaterial({ map: dispTex, toneMapped: false }));
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.rotation.x = -Math.PI / 2;
    screenMesh.position.y = 0.007;
    dispGroup.add(screenMesh);
    root.add(dispGroup);
  }

  // 2. Encoder Knob (Brass for Plinth/walnut, CNC Aluminum otherwise)
  if (hasEnc) {
    const isDial = design.form === "dial";
    const isTile = design.form === "tile";
    const r = w * 0.5;
    const encX = isDial
      ? 0
      : isTile
        ? keyCount > 0
          ? -w * 0.22
          : 0
        : hasDisp || design.features?.hasNfcLandingPad || design.features?.hasAmbientLightMatrix
          ? innerW * 0.31
          : 0;
    const encZ = isDial
      ? r * 0.42
      : isTile
        ? d * 0.34
        : keyCount > 0
          ? -innerD * 0.18
          : 0;
    const knobR = isDial ? Math.min(12, r * 0.28) : isTile ? 8.5 : 11.4;
    const knobH = isTile ? 6.2 : 9.6;

    const knobGroup = new THREE.Group();
    knobGroup.position.set(encX * MM_TO_WORLD, (getTopY(encZ) + 0.5) * MM_TO_WORLD, encZ * MM_TO_WORLD);
    knobGroup.rotation.x = m.deskTiltRad;

    const knobGeo = trackGeo(disp, new THREE.CylinderGeometry(knobR * 0.96 * MM_TO_WORLD, knobR * MM_TO_WORLD, knobH * MM_TO_WORLD, 48));
    const knobMat = trackMat(
      disp,
      design.finish === "walnut"
        ? createSatinBrassMaterial()
        : new THREE.MeshPhysicalMaterial({ color: "#CFD3D1", metalness: 0.92, roughness: 0.25 }),
    );
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.y = knobH * 0.5 * MM_TO_WORLD;
    knobGroup.add(knob);

    // Vermilion enamel index mark
    const idxGeo = trackGeo(disp, new THREE.BoxGeometry(0.013, 0.005, knobR * 0.44 * MM_TO_WORLD));
    const idxMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#FA511B", roughness: 0.3 }));
    const idx = new THREE.Mesh(idxGeo, idxMat);
    idx.position.set(0, knobH * MM_TO_WORLD + 0.002, -knobR * 0.44 * MM_TO_WORLD);
    knobGroup.add(idx);
    root.add(knobGroup);
  }

  // 3. Sculpted Keycaps (accent vermilion + charcoal)
  if (keyCount > 0) {
    const rightCenterX =
      design.form === "field" || design.form === "desk"
        ? hasDisp || design.features?.hasNfcLandingPad || design.features?.hasAmbientLightMatrix
          ? innerW * 0.31
          : 0
        : 0;
    const rightSpanW = hasDisp ? innerW * 0.34 : innerW * 0.78;
    const zCenter =
      design.form === "tile"
        ? d * 0.34
        : hasEnc
          ? innerD * 0.26
          : design.features?.hasThermalPaperSlot
            ? innerD * 0.24
            : 0;

    const keyPositions: Array<{ x: number; z: number; kw: number; kd: number; idx: number }> = [];
    if (keyCount === 4 && (design.form === "field" || design.form === "desk")) {
      const kw = Math.min(12.2, rightSpanW * 0.42);
      const kd = Math.min(10.8, innerD * 0.2);
      for (let i = 0; i < 4; i++) {
        keyPositions.push({
          x: rightCenterX + ((i % 2) - 0.5) * (kw + 2.8),
          z: zCenter + (Math.floor(i / 2) - 0.5) * (kd + 2.8),
          kw,
          kd,
          idx: i,
        });
      }
    } else {
      const kw = keyCount === 1 ? Math.min(18, rightSpanW * 0.56) : Math.min(11.4, (rightSpanW - 5) / keyCount);
      const kd = keyCount === 1 ? 13 : 11.4;
      const pitch = kw + 2.6;
      for (let i = 0; i < keyCount; i++) {
        keyPositions.push({
          x: rightCenterX + (i - (keyCount - 1) * 0.5) * pitch,
          z: zCenter,
          kw,
          kd,
          idx: i,
        });
      }
    }

    const accentMat = trackMat(disp, new THREE.MeshPhysicalMaterial({ color: "#FA511B", roughness: 0.36, clearcoat: 0.14 }));
    const darkMat = trackMat(disp, new THREE.MeshPhysicalMaterial({ color: "#343734", roughness: 0.48, clearcoat: 0.12 }));

    for (const kp of keyPositions) {
      const shape = createRoundedRectShape(kp.kw, kp.kd, 2.0);
      const kGeo = trackGeo(
        disp,
        new THREE.ExtrudeGeometry(shape, {
          depth: 3.4,
          bevelEnabled: true,
          bevelThickness: 0.55,
          bevelSize: 0.55,
          bevelOffset: -0.55,
          bevelSegments: 2,
          curveSegments: 8,
        }),
      );
      kGeo.rotateX(-Math.PI / 2);
      kGeo.computeBoundingBox();
      if (kGeo.boundingBox) kGeo.translate(0, -kGeo.boundingBox.min.y, 0);

      const km = new THREE.Mesh(kGeo, kp.idx === design.controls.accentKeyIndex ? accentMat : darkMat);
      km.scale.setScalar(MM_TO_WORLD);
      km.position.set(kp.x * MM_TO_WORLD, (getTopY(kp.z) + 0.25) * MM_TO_WORLD, kp.z * MM_TO_WORLD);
      km.rotation.x = m.deskTiltRad;
      root.add(km);
    }
  }

  // 4. Distinctive Archetype: Thermal Receipt Paper Slot (Chit)
  if (design.features?.hasThermalPaperSlot) {
    const slotZ = hasDisp ? -d * 0.38 : -innerD * 0.22;
    const slotW = Math.min(58, innerW * 0.74);
    const slotGroup = new THREE.Group();
    slotGroup.position.set(0, (getTopY(slotZ) + 0.1) * MM_TO_WORLD, slotZ * MM_TO_WORLD);
    slotGroup.rotation.x = m.deskTiltRad;

    const barGeo = trackGeo(disp, new THREE.BoxGeometry((slotW + 5) * MM_TO_WORLD, 0.012, 0.088));
    const barMat = trackMat(disp, new THREE.MeshPhysicalMaterial({ color: "#C9CCCA", metalness: 0.9, roughness: 0.26 }));
    slotGroup.add(new THREE.Mesh(barGeo, barMat));

    const brassLipGeo = trackGeo(disp, new THREE.BoxGeometry((slotW + 2) * MM_TO_WORLD, 0.006, 0.018));
    const brassMat = trackMat(disp, createSatinBrassMaterial());
    const brassLip = new THREE.Mesh(brassLipGeo, brassMat);
    brassLip.position.set(0, 0.005, 0.022);
    slotGroup.add(brassLip);

    // Curled cream thermal paper ticket emerging
    const paperW = slotW - 4.5;
    const peekH = 22;
    const pGeo = trackGeo(disp, new THREE.PlaneGeometry(paperW, peekH, 6, 18));
    const pos = pGeo.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const t = (pos.getY(i) + peekH * 0.5) / peekH;
      const curl = t * t * 0.78;
      pos.setXYZ(i, px, t * peekH * Math.cos(curl * 0.52), Math.pow(t, 2.05) * 7.5);
    }
    pos.needsUpdate = true;
    pGeo.computeVertexNormals();
    const paperMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#F7F2E6", roughness: 0.84, side: THREE.DoubleSide }));
    const paperMesh = new THREE.Mesh(pGeo, paperMat);
    paperMesh.scale.setScalar(MM_TO_WORLD);
    paperMesh.position.y = 0.005;
    slotGroup.add(paperMesh);

    root.add(slotGroup);
  }

  // 5. Distinctive Archetype: NFC Landing Pad + Suspended Wooden Story Token (Touchstone)
  if (design.features?.hasNfcLandingPad && !hasDisp) {
    const r = w * 0.5;
    const padZ = design.form === "dial" && hasEnc ? -r * 0.24 : 0;
    const padR = (design.form === "dial" ? Math.min(19, r * 0.42) : 22) * MM_TO_WORLD;
    const padGroup = new THREE.Group();
    padGroup.position.set(0, (getTopY(padZ) + 0.08) * MM_TO_WORLD, padZ * MM_TO_WORLD);
    padGroup.rotation.x = m.deskTiltRad;

    const bedGeo = trackGeo(disp, new THREE.CircleGeometry(padR, 48));
    const bedMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#27211C", roughness: 0.78 }));
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.rotation.x = -Math.PI / 2;
    padGroup.add(bed);

    const brassMat = trackMat(disp, createSatinBrassMaterial());
    for (const sc of [0.85, 0.56, 0.28]) {
      const tGeo = trackGeo(disp, new THREE.TorusGeometry(padR * sc, 0.0042, 10, 48));
      const tMesh = new THREE.Mesh(tGeo, brassMat);
      tMesh.rotation.x = Math.PI / 2;
      tMesh.position.y = 0.003;
      padGroup.add(tMesh);
    }

    const haloGeo = trackGeo(disp, new THREE.TorusGeometry(padR * 1.02, 0.004, 10, 48));
    const haloMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#F5B257", emissive: "#FA9732", emissiveIntensity: 1.1 }));
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.002;
    padGroup.add(halo);

    // Suspended turned wooden story token hovering gently above the brass NFC pad
    const tokGeo = trackGeo(disp, new THREE.CylinderGeometry(padR * 0.76, padR * 0.78, 0.048, 48));
    const tokMat = trackMat(disp, createEnclosureMaterial("walnut"));
    const tok = new THREE.Mesh(tokGeo, tokMat);
    tok.position.set(0, 0.14, -0.01);
    tok.rotation.set(0.14, 0, -0.08);
    padGroup.add(tok);

    const inlayGeo = trackGeo(disp, new THREE.TorusGeometry(padR * 0.36, 0.0045, 10, 36));
    const inlay = new THREE.Mesh(inlayGeo, brassMat);
    inlay.rotation.x = Math.PI / 2;
    inlay.position.y = 0.025;
    tok.add(inlay);

    root.add(padGroup);
  }

  // 6. Distinctive Archetype: Diffused Warm Amber Light Matrix (Hearth)
  if (design.features?.hasAmbientLightMatrix && !hasDisp) {
    const matZ = design.form === "tile" && hasRight ? -d * 0.1 : 0;
    const matW = (w - wall * 2 - 16) * MM_TO_WORLD;
    const matD = (d - wall * 2 - (hasRight ? 28 : 18)) * MM_TO_WORLD;
    const glowHex = design.features.ambientGlowHex ?? "#FA8231";

    const glowGeo = trackGeo(disp, new THREE.BoxGeometry(matW, 0.008, matD));
    const glowMat = trackMat(
      disp,
      new THREE.MeshStandardMaterial({
        color: "#FFB86C",
        emissive: glowHex,
        emissiveIntensity: 1.15,
        roughness: 0.5,
      }),
    );
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.set(0, (getTopY(matZ) - 0.05) * MM_TO_WORLD, matZ * MM_TO_WORLD);
    glow.rotation.x = m.deskTiltRad;
    root.add(glow);
  }

  // 7. Distinctive Archetype: Stubby 915MHz LoRa SMA Antenna Mast (Beacon)
  if (design.features?.hasAntenna) {
    const antX = -w * 0.36 * MM_TO_WORLD;
    const antZ = -d * 0.36 * MM_TO_WORLD;
    const antGroup = new THREE.Group();
    antGroup.position.set(antX, getTopY(-d * 0.36) * MM_TO_WORLD, antZ);

    const brassMat = trackMat(disp, createSatinBrassMaterial());
    const mastMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#232524", roughness: 0.68 }));
    const bandMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#FA511B", roughness: 0.38 }));

    const collarGeo = trackGeo(disp, new THREE.CylinderGeometry(0.042, 0.042, 0.06, 24));
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.03;
    antGroup.add(collar);

    const mastGeo = trackGeo(disp, new THREE.CylinderGeometry(0.029, 0.043, 0.42, 24));
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.y = 0.27;
    antGroup.add(mast);

    const bandGeo = trackGeo(disp, new THREE.CylinderGeometry(0.031, 0.031, 0.015, 24));
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = 0.445;
    antGroup.add(band);

    const tipGeo = trackGeo(disp, new THREE.SphereGeometry(0.029, 20, 14));
    const tip = new THREE.Mesh(tipGeo, mastMat);
    tip.position.y = 0.48;
    antGroup.add(tip);

    root.add(antGroup);
  }

  // Optional kid-friendly soft bumper ring
  if (design.features?.hasKidBumper) {
    const bumperShape = createRoundedRectShape(w + 5.5, d + 5.5, m.effectiveRadius + 2.5);
    const hole = createRoundedRectShape(w - 0.5, d - 0.5, m.effectiveRadius);
    const holePath = new THREE.Path(hole.getPoints(32));
    bumperShape.holes.push(holePath);
    const bGeo = trackGeo(
      disp,
      new THREE.ExtrudeGeometry(bumperShape, {
        depth: Math.max(5, m.bottomH * 0.72),
        bevelEnabled: true,
        bevelThickness: 1.4,
        bevelSize: 1.2,
        bevelSegments: 3,
        curveSegments: 24,
      }),
    );
    bGeo.rotateX(-Math.PI / 2);
    const bMat = trackMat(disp, new THREE.MeshStandardMaterial({ color: "#363A38", roughness: 0.85 }));
    const bMesh = new THREE.Mesh(bGeo, bMat);
    bMesh.scale.setScalar(MM_TO_WORLD);
    bMesh.position.y = 0.015;
    root.add(bMesh);
  }

  return root;
}

/** Per-object exhibition camera angles (azimuth°, elevation°) matching Astra Section 07 */
function getPortraitCameraAngles(design: DeviceDesign): {
  azimuthDeg: number;
  elevationDeg: number;
  fillFraction: number;
} {
  if (design.form === "lantern") {
    return { azimuthDeg: 27, elevationDeg: 13, fillFraction: 0.78 };
  }
  if (design.form === "gauge") {
    return { azimuthDeg: 16, elevationDeg: 9, fillFraction: 0.76 };
  }
  if (design.form === "wand") {
    return { azimuthDeg: 35, elevationDeg: 26, fillFraction: 0.78 };
  }
  if (design.form === "tray") {
    return { azimuthDeg: -34, elevationDeg: 47, fillFraction: 0.76 };
  }
  if (design.features?.hasAntenna) {
    // Beacon: lower perspective emphasizing mast
    return { azimuthDeg: 28, elevationDeg: 26, fillFraction: 0.76 };
  }
  if (design.features?.hasThermalPaperSlot) {
    // Chit: show curled ticket emerging
    return { azimuthDeg: 24, elevationDeg: 34, fillFraction: 0.76 };
  }
  if (design.form === "tile") {
    return { azimuthDeg: 26, elevationDeg: 42, fillFraction: 0.75 };
  }
  if (design.form === "desk") {
    return { azimuthDeg: 30, elevationDeg: 34, fillFraction: 0.76 };
  }
  return { azimuthDeg: 26, elevationDeg: 38, fillFraction: 0.75 };
}

function renderPortraitSync(
  design: DeviceDesign,
  width: number,
  height: number,
  transparent: boolean,
  backdropHex?: string,
): string | null {
  const state = getSharedRenderer();
  if (!state) return null;

  const { renderer, pmremEnv, contactShadowTex } = state;
  const disp: Disposables = { geometries: [], materials: [], textures: [] };

  try {
    renderer.setSize(width, height, false);
    const scene = new THREE.Scene();
    scene.environment = pmremEnv;
    if (transparent) {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
    } else {
      const bg = new THREE.Color(backdropHex ?? design.backdropHex ?? "#F3F1EC");
      scene.background = bg;
      renderer.setClearColor(bg, 1);
    }

    // Exhibition lighting: soft upper-left key, dim right fill, crisp rear rim
    const keyLight = new THREE.DirectionalLight("#FFF9F0", 1.5);
    keyLight.position.set(-2.6, 5.2, 2.4);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#F4F1EA", 0.45);
    fillLight.position.set(3.2, 1.4, 2.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight("#DDEBFB", 0.72);
    rimLight.position.set(2.4, 2.8, -3.4);
    scene.add(rimLight);

    const hemi = new THREE.HemisphereLight("#FAF8F3", "#DDD3C2", 0.48);
    scene.add(hemi);

    // Build actual procedural 3D hardware object
    let objectRoot: THREE.Group;
    if (isNonBoxForm(design.form)) {
      switch (design.form) {
        case "lantern":
          objectRoot = buildLanternPortraitObject(design, disp);
          break;
        case "gauge":
          objectRoot = buildGaugePortraitObject(design, disp);
          break;
        case "tray":
          objectRoot = buildTrayPortraitObject(design, disp);
          break;
        case "wand":
          objectRoot = buildWandPortraitObject(design, disp);
          break;
      }
    } else {
      objectRoot = buildClassicPortraitObject(design, disp);
    }
    scene.add(objectRoot);

    // Universal exact vertex-level grounding: shift entire transformed object so its true lowest vertex touches Y = 0
    const preBox = computeExactWorldBounds(objectRoot);
    if (Number.isFinite(preBox.min.y) && Math.abs(preBox.min.y) > 1e-5) {
      objectRoot.position.y -= preBox.min.y;
      objectRoot.updateMatrixWorld(true);
    }

    const objBox = computeExactWorldBounds(objectRoot);
    const objSize = new THREE.Vector3();
    const objCenter = new THREE.Vector3();
    objBox.getSize(objSize);
    objBox.getCenter(objCenter);

    // Tight grounded two-tier contact shadow anchored directly to the actual floor-contact footprint
    if (contactShadowTex) {
      let cMinX = Infinity;
      let cMaxX = -Infinity;
      let cMinZ = Infinity;
      let cMaxZ = -Infinity;
      const contactThresholdY = objBox.min.y + 0.08;
      const vTmp = new THREE.Vector3();
      objectRoot.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !child.geometry) return;
        const posAttr = child.geometry.getAttribute("position");
        if (!posAttr) return;
        const stride = Math.max(1, Math.floor(posAttr.count / 800));
        for (let i = 0; i < posAttr.count; i += stride) {
          vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
          if (vTmp.y <= contactThresholdY) {
            if (vTmp.x < cMinX) cMinX = vTmp.x;
            if (vTmp.x > cMaxX) cMaxX = vTmp.x;
            if (vTmp.z < cMinZ) cMinZ = vTmp.z;
            if (vTmp.z > cMaxZ) cMaxZ = vTmp.z;
          }
        }
      });

      const hasContact = Number.isFinite(cMinX) && Number.isFinite(cMinZ);
      const footCx = hasContact ? (cMinX + cMaxX) * 0.5 : objCenter.x;
      const footCz = hasContact ? (cMinZ + cMaxZ) * 0.5 : objCenter.z;
      const footW = hasContact ? Math.max(0.28, cMaxX - cMinX) : objSize.x;
      const footD = hasContact ? Math.max(0.28, cMaxZ - cMinZ) : objSize.z;

      const shadowW = Math.max(footW * 1.24, objSize.x * 0.82, 0.42);
      const shadowD = Math.max(footD * 1.24, objSize.z * 0.82, 0.42);
      const shadowGeo = trackGeo(disp, new THREE.PlaneGeometry(shadowW, shadowD));
      const shadowMat = trackMat(
        disp,
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          depthWrite: false,
        }),
      );
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(footCx, objBox.min.y - 0.0005, footCz);
      scene.add(shadowMesh);
    }

    // Orthographic camera dynamically framed to 74-78% of image bounds using exact projected vertices
    const { azimuthDeg, elevationDeg, fillFraction } = getPortraitCameraAngles(design);
    const az = THREE.MathUtils.degToRad(azimuthDeg);
    const el = THREE.MathUtils.degToRad(elevationDeg);
    const dist = 5.0;
    const camPos = new THREE.Vector3(
      objCenter.x + Math.sin(az) * Math.cos(el) * dist,
      objCenter.y + Math.sin(el) * dist,
      objCenter.z + Math.cos(az) * Math.cos(el) * dist,
    );

    const aspect = width / height;
    const camera = new THREE.OrthographicCamera(-aspect, aspect, 1, -1, 0.1, 30);
    camera.position.copy(camPos);
    camera.lookAt(objCenter);
    camera.updateMatrixWorld(true);

    // Project all 8 corners of the object bounding box into camera space to fit cleanly
    const invCam = new THREE.Matrix4().copy(camera.matrixWorld).invert();
    const pt = new THREE.Vector3();
    let minCx = Infinity;
    let maxCx = -Infinity;
    let minCy = Infinity;
    let maxCy = -Infinity;
    const xs = [objBox.min.x, objBox.max.x];
    const ys = [objBox.min.y, objBox.max.y];
    const zs = [objBox.min.z, objBox.max.z];
    for (const x of xs) {
      for (const y of ys) {
        for (const z of zs) {
          pt.set(x, y, z).applyMatrix4(invCam);
          if (pt.x < minCx) minCx = pt.x;
          if (pt.x > maxCx) maxCx = pt.x;
          if (pt.y < minCy) minCy = pt.y;
          if (pt.y > maxCy) maxCy = pt.y;
        }
      }
    }

    const spanX = Math.max(0.1, maxCx - minCx);
    const spanY = Math.max(0.1, maxCy - minCy);
    const midCx = (minCx + maxCx) * 0.5;
    const midCy = (minCy + maxCy) * 0.5 - spanY * 0.02; // slight optical lift

    const halfH = Math.max(spanY / (2 * fillFraction), spanX / (2 * fillFraction * aspect));
    const halfW = halfH * aspect;

    camera.left = midCx - halfW;
    camera.right = midCx + halfW;
    camera.top = midCy + halfH;
    camera.bottom = midCy - halfH;
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  } catch {
    return null;
  } finally {
    for (const g of disp.geometries) g.dispose();
    for (const m of disp.materials) m.dispose();
    for (const t of disp.textures) t.dispose();
  }
}

/**
 * Renders a cached orthographic studio portrait PNG data URL of ANY Detent DeviceDesign
 * (all 4 non-box forms + all 6 classic forms) on a single shared offscreen WebGLRenderer.
 * Returns `null` safely if WebGL is unavailable so SVG silhouettes render cleanly.
 */
export async function renderObjectPortrait(
  design: DeviceDesign,
  opts?: PortraitRenderOptions,
): Promise<string | null> {
  if (typeof window === "undefined" || webglUnavailable) return null;

  const width = opts?.width ?? 640;
  const height = opts?.height ?? 480;
  const transparent = opts?.transparent ?? true;
  const key = getPortraitCacheKey(design, { width, height, transparent, backdropHex: opts?.backdropHex });

  const cached = portraitCache.get(key);
  if (cached) {
    // Refresh LRU recency
    portraitCache.delete(key);
    portraitCache.set(key, cached);
    return cached;
  }

  // Serialize renders onto the single shared WebGL context
  let result: string | null = null;
  const task = renderQueue.then(async () => {
    const again = portraitCache.get(key);
    if (again) {
      result = again;
      return;
    }
    // Yield a microframe so main-thread gallery entrance stays silky 60fps
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
    result = renderPortraitSync(design, width, height, transparent, opts?.backdropHex);
    if (result) {
      if (portraitCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = portraitCache.keys().next().value;
        if (oldest) portraitCache.delete(oldest);
      }
      portraitCache.set(key, result);
    }
  });

  renderQueue = task.catch(() => {});
  await task;
  return result;
}
