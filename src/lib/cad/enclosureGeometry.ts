import * as THREE from "three";
import type { DeviceDesign } from "@/types/hardware";
import {
  buildNonBoxShellGeometry,
  getGaugeMetrics,
  getLanternMetrics,
  getTrayMetrics,
  getWandMetrics,
  isNonBoxForm,
} from "@/lib/cad/nonBoxGeometry";

/** 1 world unit in the 3D scene equals 100 millimeters */
export const MM_TO_WORLD = 0.01;
export const WORLD_TO_MM = 100;

export const DESK_WEDGE_DEG = 14;
export const DESK_WEDGE_RAD = (DESK_WEDGE_DEG * Math.PI) / 180;
export const PARTING_SEAM_MM = 0.35;

export interface EnclosureSplitMetrics {
  bottomH: number;
  topH: number;
  seamMm: number;
  effectiveWidth: number;
  effectiveDepth: number;
  effectiveRadius: number;
  deskTiltRad: number;
  deskExtraRearMm: number;
}

export function getEnclosureSplitMetrics(
  design: DeviceDesign,
): EnclosureSplitMetrics {
  const { width, depth, height, radius, wall } = design.dimensions;
  const isDial = design.form === "dial";
  const isTile = design.form === "tile";
  const isDesk = design.form === "desk";

  const effectiveWidth = isDial ? Math.min(width, depth) : width;
  const effectiveDepth = isDial ? effectiveWidth : depth;
  const effectiveRadius = isDial
    ? effectiveWidth * 0.5
    : Math.min(radius, effectiveWidth * 0.46, effectiveDepth * 0.46);

  const safeHeight = Math.max(wall * 3 + 4, height);
  const splitRatio = isTile ? 0.52 : isDesk ? 0.46 : 0.56;
  const bottomH = Number((safeHeight * splitRatio).toFixed(2));
  const topH = Number(Math.max(wall + 2.2, safeHeight - bottomH).toFixed(2));
  const deskTiltRad = isDesk ? DESK_WEDGE_RAD : 0;
  const deskExtraRearMm = isDesk
    ? Math.min(22, Math.tan(DESK_WEDGE_RAD) * effectiveDepth)
    : 0;

  return {
    bottomH,
    topH,
    seamMm: PARTING_SEAM_MM,
    effectiveWidth,
    effectiveDepth,
    effectiveRadius,
    deskTiltRad,
    deskExtraRearMm,
  };
}

/**
 * Creates a centered 2D rounded rectangle THREE.Shape in XY coordinates (millimeters).
 */
export function createRoundedRectShape(
  width: number,
  depth: number,
  radius: number,
): THREE.Shape {
  const w = Math.max(4, width);
  const d = Math.max(4, depth);
  const r = Math.max(0.2, Math.min(radius, w * 0.495, d * 0.495));

  const hw = w * 0.5;
  const hd = d * 0.5;
  const shape = new THREE.Shape();

  // If virtually circular, build a smooth circle arc
  if (Math.abs(w - d) < 0.05 && r >= hw * 0.97) {
    shape.absarc(0, 0, hw, 0, Math.PI * 2, false);
    return shape;
  }

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

function createRoundedRectPath(
  width: number,
  depth: number,
  radius: number,
): THREE.Path {
  const w = Math.max(2, width);
  const d = Math.max(2, depth);
  const r = Math.max(0.2, Math.min(radius, w * 0.495, d * 0.495));
  const hw = w * 0.5;
  const hd = d * 0.5;
  const path = new THREE.Path();

  if (Math.abs(w - d) < 0.05 && r >= hw * 0.97) {
    path.absarc(0, 0, hw, 0, Math.PI * 2, true);
    return path;
  }

  path.moveTo(-hw + r, -hd);
  path.lineTo(hw - r, -hd);
  path.quadraticCurveTo(hw, -hd, hw, -hd + r);
  path.lineTo(hw, hd - r);
  path.quadraticCurveTo(hw, hd, hw - r, hd);
  path.lineTo(-hw + r, hd);
  path.quadraticCurveTo(-hw, hd, -hw, hd - r);
  path.lineTo(-hw, -hd + r);
  path.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return path;
}

/** Merge an array of BufferGeometries into a single clean non-indexed BufferGeometry */
function mergeBufferGeometries(
  geometries: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  const nonIndexed = geometries.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute("normal")) {
      out.computeVertexNormals();
    }
    return out;
  });

  let totalVertices = 0;
  for (const g of nonIndexed) {
    totalVertices += g.getAttribute("position").count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute("position");
    const norm = g.getAttribute("normal");
    const uv = g.getAttribute("uv");

    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);

      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);

      if (uv) {
        uvs[i2] = uv.getX(i);
        uvs[i2 + 1] = uv.getY(i);
      }
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return merged;
}

/**
 * Applies triplanar millimeter-scale UVs so wood grain runs cleanly along X
 * and 0.20mm FDM PLA layer lines run horizontally along Y on side walls.
 */
function applyBoxMillimeterUvs(
  geo: THREE.BufferGeometry,
  isWalnut = false,
): void {
  geo.computeVertexNormals();
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      // Top / bottom surfaces: longitudinal grain along X
      u = x / (isWalnut ? 110 : 72) + 0.5;
      v = z / (isWalnut ? 110 : 72) + 0.5;
    } else if (nx >= nz) {
      // Left / right walls: end-grain scale for walnut, horizontal FDM layers for PLA
      u = z / (isWalnut ? 92 : 68) + 0.5;
      v = y / (isWalnut ? 86 : 17.2);
    } else {
      // Front / back walls: continuous longitudinal walnut grain, FDM layers for PLA
      u = x / (isWalnut ? 110 : 68) + 0.5;
      v = y / (isWalnut ? 88 : 17.2);
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

export interface ShellApertureSpec {
  display?: { x: number; z: number; w: number; d: number } | null;
  encoder?: { x: number; z: number; radius: number } | null;
  keys?: Array<{ x: number; z: number; w: number; d: number }>;
}

/** Creates an offset rounded rectangular hole Path in 2D shape XY coordinates (note shapeY = -worldZ) */
function createOffsetRoundedHolePath(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number,
): THREE.Path {
  const w = Math.max(2, width);
  const h = Math.max(2, height);
  const r = Math.max(0.2, Math.min(radius, w * 0.45, h * 0.45));
  const hw = w * 0.5;
  const hh = h * 0.5;
  const path = new THREE.Path();
  // Clockwise hole winding for THREE.Shape
  path.moveTo(cx - hw + r, cy - hh);
  path.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + r);
  path.lineTo(cx - hw, cy + hh - r);
  path.quadraticCurveTo(cx - hw, cy + hh, cx - hw + r, cy + hh);
  path.lineTo(cx + hw - r, cy + hh);
  path.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - r);
  path.lineTo(cx + hw, cy - hh + r);
  path.quadraticCurveTo(cx + hw, cy - hh, cx + hw - r, cy - hh);
  path.lineTo(cx - hw + r, cy - hh);
  return path;
}

/** Builds a continuous rounded-perimeter shadow parting seam gasket that never pokes out of rounded corners */
export function createSeamGasketGeometry(
  width: number,
  depth: number,
  radius: number,
  wall: number,
): THREE.BufferGeometry {
  const outer = createRoundedRectShape(
    Math.max(6, width - 0.5),
    Math.max(6, depth - 0.5),
    Math.max(0.4, radius - 0.25),
  );
  const innerW = Math.max(4, width - wall * 2 - 0.8);
  const innerD = Math.max(4, depth - wall * 2 - 0.8);
  const innerR = Math.max(0.4, radius - wall);
  outer.holes.push(createRoundedRectPath(innerW, innerD, innerR));
  const geo = extrudeShapeAlongY(outer, 0.42, -0.21, 0, 0, 28);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Extrudes a 2D shape in XY along +Y (vertical height) starting at yBase.
 * Maps shape (x, y) -> world (x, yBase..yBase+extrudeHeight, -y).
 */
function extrudeShapeAlongY(
  shape: THREE.Shape,
  extrudeHeight: number,
  yBase: number,
  bevelSize: number,
  bevelThickness: number,
  curveSegments = 28,
): THREE.BufferGeometry {
  const safeH = Math.max(0.4, extrudeHeight);
  const safeBevelT = Math.min(bevelThickness, safeH * 0.42);
  const safeBevelS = Math.max(0, bevelSize);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.2, safeH - safeBevelT * 2),
    bevelEnabled: safeBevelS > 0.05 && safeBevelT > 0.05,
    bevelSize: safeBevelS,
    bevelThickness: safeBevelT,
    bevelOffset: -safeBevelS,
    bevelSegments: 4,
    curveSegments,
  });

  // Rotate from +Z extrusion to +Y extrusion: (x, y, z) -> (x, z, -y)
  geo.rotateX(-Math.PI / 2);
  // Shift so lowest point is exactly at yBase
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, yBase - geo.boundingBox.min.y, 0);
  }
  return geo;
}

/**
 * Applies the 15° angled desk wedge top slope to vertices above the horizontal split seam.
 * Front (+Z) stays at nominal topH; rear (-Z) rises cleanly by deskExtraRearMm.
 */
function applyDeskWedgeSlope(
  geo: THREE.BufferGeometry,
  depth: number,
  topH: number,
  extraRearMm: number,
): void {
  const pos = geo.getAttribute("position");
  const halfD = Math.max(1, depth * 0.5);
  const splitThreshold = 0.6;

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > splitThreshold) {
      const z = pos.getZ(i);
      // t = 0 at front (+halfD), t = 1 at rear (-halfD)
      const t = Math.max(0, Math.min(1, (halfD - z) / depth));
      const yFactor = Math.min(1, y / Math.max(1, topH));
      pos.setY(i, y + t * extraRearMm * yFactor);
    }
  }
  pos.needsUpdate = true;
}

/**
 * Builds a real hollow, beveled 3D-printable enclosure half in millimeter units (Y-up).
 * - half === "bottom": cavity opens toward +Y, rests flat at Y = 0.
 * - half === "top": cavity opens toward -Y, sits at Y = 0..topH in local space.
 */
function computeDefaultApertures(design: DeviceDesign): ShellApertureSpec {
  const m = getEnclosureSplitMetrics(design);
  const w = m.effectiveWidth;
  const d = m.effectiveDepth;
  const wall = design.dimensions.wall;
  const hasDisp = design.display.enabled;
  const hasEnc = design.controls.hasEncoder;
  const keyCount = design.controls.keyCount;
  const hasRight = hasEnc || keyCount > 0;

  if (design.form === "dial") {
    const r = w * 0.5;
    return {
      display: hasDisp
        ? { x: 0, z: hasEnc ? -r * 0.22 : 0, w: r * 1.12, d: r * (hasEnc ? 0.72 : 1.05) }
        : null,
      encoder: hasEnc ? { x: 0, z: hasDisp ? r * 0.42 : 0, radius: 10 } : null,
      keys: [],
    };
  }
  if (design.form === "tile") {
    return {
      display: hasDisp
        ? {
            x: 0,
            z: keyCount > 0 || hasEnc ? -d * 0.1 : 0,
            w: w - wall * 2 - 11,
            d: d - wall * 2 - (keyCount > 0 || hasEnc ? 24 : 14),
          }
        : null,
      encoder: hasEnc ? { x: keyCount > 0 ? -w * 0.22 : 0, z: d * 0.34, radius: 8.5 } : null,
      keys: [],
    };
  }

  const innerW = w - wall * 2 - 7;
  const innerD = d - wall * 2 - 7;
  const rightCenterX = hasDisp ? innerW * 0.31 : 0;
  const rightSpanW = hasDisp ? innerW * 0.34 : innerW * 0.78;
  const keys: Array<{ x: number; z: number; w: number; d: number }> = [];
  if (keyCount > 0) {
    const zCenter = hasEnc ? innerD * 0.26 : 0;
    const kw =
      keyCount === 1
        ? Math.min(16, rightSpanW * 0.56)
        : Math.min(11.4, (rightSpanW - 5) / Math.min(3, keyCount));
    const kd = keyCount === 1 ? 12.5 : 11.4;
    const pitch = kw + 2.6;
    const count = Math.min(3, keyCount);
    for (let i = 0; i < count; i++) {
      keys.push({
        x: rightCenterX + (i - (count - 1) * 0.5) * pitch,
        z: zCenter,
        w: kw,
        d: kd,
      });
    }
  }

  return {
    display: hasDisp
      ? hasRight
        ? { x: -innerW * 0.21, z: 0, w: innerW * 0.57, d: innerD * 0.76 }
        : { x: 0, z: 0, w: innerW * 0.86, d: innerD * 0.78 }
      : null,
    encoder: hasEnc
      ? { x: rightCenterX, z: keyCount > 0 ? -innerD * 0.18 : 0, radius: 11 }
      : null,
    keys,
  };
}

export interface ShellPrintTransform {
  /** Euler XYZ rotation in scene Y-up space so the shell rests flat on the build plate (Y=0) */
  sceneRotation: [number, number, number];
  /** Preferred build plate packing axis ("x" side-by-side, "z" parallel rows) */
  packAxis: "x" | "z";
  /** Concise human label for Print Bed Mode PEI callouts */
  plateLabel: string;
}

/**
 * Single authoritative print-bed orientation table shared by Studio Print Bed Mode,
 * binary STL export, Bambu 3MF packer, and the FDM Physics Linter.
 */
export function getShellPrintTransform(
  design: DeviceDesign,
  part: "bottom" | "top",
): ShellPrintTransform {
  switch (design.form) {
    case "lantern":
      return part === "bottom"
        ? {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "PEDESTAL · UPRIGHT",
          }
        : {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "FLUTED CHIMNEY · STANDING",
          };
    case "gauge":
      return part === "bottom"
        ? {
            sceneRotation: [-Math.PI / 2, 0, 0],
            packAxis: "x",
            plateLabel: "REAR CASE · FLAT BACK",
          }
        : {
            sceneRotation: [-Math.PI / 2, 0, 0],
            packAxis: "x",
            plateLabel: "BEZEL & FACE · BACK DOWN",
          };
    case "tray":
      return part === "bottom"
        ? {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "TRAY BASE · FLAT",
          }
        : {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "DISH SHELL · UPRIGHT",
          };
    case "wand":
      return part === "bottom"
        ? {
            sceneRotation: [Math.PI, 0, 0],
            packAxis: "z",
            plateLabel: "LOWER GRIP · SEAM DOWN",
          }
        : {
            sceneRotation: [0, 0, 0],
            packAxis: "z",
            plateLabel: "UPPER SPINE · SEAM DOWN",
          };
    case "desk":
      return part === "bottom"
        ? {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "BOTTOM SHELL · M2.5 BOSSES",
          }
        : {
            sceneRotation: [Math.PI - DESK_WEDGE_RAD, 0, 0],
            packAxis: "x",
            plateLabel: "TOP SHELL · FACE DOWN",
          };
    default:
      return part === "bottom"
        ? {
            sceneRotation: [0, 0, 0],
            packAxis: "x",
            plateLabel: "BOTTOM SHELL · M2.5 BOSSES",
          }
        : {
            sceneRotation: [Math.PI, 0, 0],
            packAxis: "x",
            plateLabel: "TOP SHELL · FACE DOWN",
          };
  }
}

/**
 * Clones and rotates a Y-up CAD shell into Y-up build-plate orientation resting at Y=0,
 * centered on X=0 and Z=0.
 */
export function orientShellForScenePlate(
  rawGeo: THREE.BufferGeometry,
  design: DeviceDesign,
  part: "bottom" | "top",
): THREE.BufferGeometry {
  const { sceneRotation } = getShellPrintTransform(design, part);
  const g = rawGeo.clone();
  const rotMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(sceneRotation[0], sceneRotation[1], sceneRotation[2], "XYZ"),
  );
  g.applyMatrix4(rotMat);
  g.computeBoundingBox();
  if (g.boundingBox) {
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5;
    const cz = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(-cx, -g.boundingBox.min.y, -cz);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Clones and rotates a Y-up CAD shell into standard slicer Z-up coordinates resting flat at Z=0,
 * centered at X=0, Y=0.
 */
export function orientShellForSlicerZUp(
  rawGeo: THREE.BufferGeometry,
  design: DeviceDesign,
  part: "bottom" | "top",
): THREE.BufferGeometry {
  const { sceneRotation } = getShellPrintTransform(design, part);
  const g = rawGeo.clone();
  const rotMat = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(sceneRotation[0], sceneRotation[1], sceneRotation[2], "XYZ"),
  );
  g.applyMatrix4(rotMat);
  // Convert scene Y-up -> slicer Z-up
  g.rotateX(Math.PI / 2);
  g.computeBoundingBox();
  if (g.boundingBox) {
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5;
    const cy = (g.boundingBox.min.y + g.boundingBox.max.y) * 0.5;
    g.translate(-cx, -cy, -g.boundingBox.min.z);
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export interface PlatePackingLayout {
  packAxis: "x" | "z";
  gapMm: number;
  /** Offset from build plate center in slicer Z-up [x, y] mm */
  bottomSlicerOffset: [number, number];
  topSlicerOffset: [number, number];
  /** Offset from build plate center in scene Y-up [x, z] mm */
  bottomSceneOffset: [number, number];
  topSceneOffset: [number, number];
  footprintX: number;
  footprintY: number;
  heightZ: number;
}

/**
 * Computes millimeter-exact two-shell build plate packing from real oriented Z-up bounding boxes.
 * Guarantees Wand halves always pack in parallel Z rows (~148×86mm) so they fit inside 256×256mm.
 */
export function computePlatePacking(
  design: DeviceDesign,
  bottomZBox: THREE.Box3,
  topZBox: THREE.Box3,
  gapMm = 14,
  bedLimitX = 256,
): PlatePackingLayout {
  const bw = bottomZBox.max.x - bottomZBox.min.x;
  const bd = bottomZBox.max.y - bottomZBox.min.y;
  const bh = bottomZBox.max.z - bottomZBox.min.z;

  const tw = topZBox.max.x - topZBox.min.x;
  const td = topZBox.max.y - topZBox.min.y;
  const th = topZBox.max.z - topZBox.min.z;

  const preferred = getShellPrintTransform(design, "bottom").packAxis;
  const sideBySideX = bw + tw + gapMm;
  const parallelRowsY = bd + td + gapMm;

  const packAxis: "x" | "z" =
    preferred === "z"
      ? "z"
      : sideBySideX > bedLimitX - 4 && Math.max(bw, tw) <= bedLimitX - 4 && parallelRowsY <= sideBySideX
        ? "z"
        : "x";

  if (packAxis === "z") {
    const bottomShift = -(td * 0.5 + gapMm * 0.5);
    const topShift = bd * 0.5 + gapMm * 0.5;
    return {
      packAxis: "z",
      gapMm,
      // In slicer Z-up, +Y is back; in scene Y-up, +Z is front (mirror sign so scene matches plate!)
      bottomSlicerOffset: [0, -bottomShift],
      topSlicerOffset: [0, -topShift],
      bottomSceneOffset: [0, bottomShift],
      topSceneOffset: [0, topShift],
      footprintX: Math.max(bw, tw),
      footprintY: parallelRowsY,
      heightZ: Math.max(bh, th),
    };
  }

  const bottomShiftX = -(tw * 0.5 + gapMm * 0.5);
  const topShiftX = bw * 0.5 + gapMm * 0.5;
  return {
    packAxis: "x",
    gapMm,
    bottomSlicerOffset: [bottomShiftX, 0],
    topSlicerOffset: [topShiftX, 0],
    bottomSceneOffset: [bottomShiftX, 0],
    topSceneOffset: [topShiftX, 0],
    footprintX: sideBySideX,
    footprintY: Math.max(bd, td),
    heightZ: Math.max(bh, th),
  };
}

export function createHollowShellGeometry(
  design: DeviceDesign,
  half: "top" | "bottom",
  apertures?: ShellApertureSpec,
): THREE.BufferGeometry {
  if (isNonBoxForm(design.form)) {
    return buildNonBoxShellGeometry(design, half);
  }
  const effectiveApertures =
    half === "top" ? (apertures ?? computeDefaultApertures(design)) : undefined;
  const metrics = getEnclosureSplitMetrics(design);
  const { wall } = design.dimensions;
  const w = metrics.effectiveWidth;
  const d = metrics.effectiveDepth;
  const r = metrics.effectiveRadius;
  const safeWall = Math.max(1.4, Math.min(wall, Math.min(w, d) * 0.2));

  const innerW = Math.max(6, w - safeWall * 2);
  const innerD = Math.max(6, d - safeWall * 2);
  const innerR = Math.max(1.0, r - safeWall);

  const curveSegs = design.form === "dial" ? 48 : 28;
  const bevel = design.form === "tile" ? 0.9 : 1.5;

  const parts: THREE.BufferGeometry[] = [];

  if (half === "bottom") {
    const floorThick = Math.min(safeWall, metrics.bottomH * 0.45);
    const wallHeight = Math.max(1.2, metrics.bottomH - floorThick + 0.35);

    // 1. Solid beveled base floor slab
    const floorShape = createRoundedRectShape(w, d, r);
    const floorGeo = extrudeShapeAlongY(
      floorShape,
      floorThick + bevel * 0.45,
      0,
      bevel,
      Math.min(bevel, floorThick * 0.55),
      curveSegs,
    );
    parts.push(floorGeo);

    // 2. Hollow perimeter side wall rising to the parting seam
    const wallOuter = createRoundedRectShape(w, d, r);
    wallOuter.holes.push(createRoundedRectPath(innerW, innerD, innerR));
    const wallGeo = extrudeShapeAlongY(
      wallOuter,
      wallHeight,
      Math.max(0.5, floorThick - 0.35),
      0,
      0,
      curveSegs,
    );
    parts.push(wallGeo);

    // 3. Subtle stepped inner alignment lip (0.6mm tall, half wall thickness)
    if (safeWall >= 1.8 && design.form !== "tile") {
      const lipOuter = createRoundedRectShape(
        w - safeWall * 0.9,
        d - safeWall * 0.9,
        Math.max(1.2, r - safeWall * 0.45),
      );
      lipOuter.holes.push(createRoundedRectPath(innerW, innerD, innerR));
      const lipGeo = extrudeShapeAlongY(
        lipOuter,
        0.7,
        metrics.bottomH - 0.1,
        0,
        0,
        curveSegs,
      );
      parts.push(lipGeo);
    }

    // 4. Real 3D-printable M2.5 corner heat-set screw bosses + PCB standoffs
    const cornerInset = Math.max(5.5, Math.min(9, safeWall + 4.2));
    const bx = Math.max(4, w * 0.5 - cornerInset);
    const bz = Math.max(4, d * 0.5 - cornerInset);
    const bossH = Math.max(2.2, metrics.bottomH - floorThick - 0.4);
    const bossCorners: Array<[number, number]> =
      design.form === "dial"
        ? [
            [bx * 0.65, bz * 0.65],
            [-bx * 0.65, bz * 0.65],
            [bx * 0.65, -bz * 0.65],
            [-bx * 0.65, -bz * 0.65],
          ]
        : [
            [-bx, -bz],
            [bx, -bz],
            [-bx, bz],
            [bx, bz],
          ];

    for (const [cx, cz] of bossCorners) {
      const bossShape = new THREE.Shape();
      bossShape.absarc(cx, -cz, 3.6, 0, Math.PI * 2, false);
      const bossHole = new THREE.Path();
      bossHole.absarc(cx, -cz, 1.9, 0, Math.PI * 2, true);
      bossShape.holes.push(bossHole);
      parts.push(
        extrudeShapeAlongY(bossShape, bossH, floorThick - 0.2, 0, 0, 18),
      );
    }

    // 5. Internal battery cradle & structural floor ribs (visible in Print Bed + STL!)
    const ribSpan = Math.min(innerW * 0.52, 46);
    if (ribSpan > 12 && bossH > 3) {
      for (const rz of [-innerD * 0.22, innerD * 0.22]) {
        const ribShape = createRoundedRectShape(ribSpan, 1.5, 0.4);
        const ribGeo = extrudeShapeAlongY(ribShape, 2.2, floorThick - 0.15, 0, 0, 8);
        ribGeo.translate(0, 0, rz);
        parts.push(ribGeo);
      }
    }
  } else {
    // TOP SHELL
    const roofThick = Math.min(safeWall, metrics.topH * 0.45);
    const skirtHeight = Math.max(1.2, metrics.topH - roofThick + 0.35);

    // 1. Hollow perimeter skirt rising from parting seam (y = 0)
    const skirtOuter = createRoundedRectShape(w, d, r);
    skirtOuter.holes.push(createRoundedRectPath(innerW, innerD, innerR));
    const skirtGeo = extrudeShapeAlongY(
      skirtOuter,
      skirtHeight,
      0,
      0,
      0,
      curveSegs,
    );
    parts.push(skirtGeo);

    // 2. Solid beveled top faceplate slab WITH REAL CUTOUT APERTURES (display, encoder, keys)
    const roofShape = createRoundedRectShape(w, d, r);
    // Cut real optical display aperture & control bores when inside safe roof margin
    const safeLimitX = w * 0.5 - safeWall - 1.4;
    const safeLimitZ = d * 0.5 - safeWall - 1.4;

    if (effectiveApertures?.display) {
      const disp = effectiveApertures.display;
      const hw = (disp.w + 1.4) * 0.5;
      const hd = (disp.d + 1.4) * 0.5;
      if (
        Math.abs(disp.x) + hw < safeLimitX &&
        Math.abs(disp.z) + hd < safeLimitZ
      ) {
        roofShape.holes.push(
          createOffsetRoundedHolePath(
            disp.x,
            -disp.z,
            disp.w + 1.4,
            disp.d + 1.4,
            1.8,
          ),
        );
      }
    }

    if (effectiveApertures?.encoder) {
      const enc = effectiveApertures.encoder;
      const shaftR = Math.min(4.6, enc.radius * 0.45);
      if (
        Math.abs(enc.x) + shaftR < safeLimitX &&
        Math.abs(enc.z) + shaftR < safeLimitZ
      ) {
        const hole = new THREE.Path();
        hole.absarc(enc.x, -enc.z, shaftR, 0, Math.PI * 2, true);
        roofShape.holes.push(hole);
      }
    }

    if (effectiveApertures?.keys && effectiveApertures.keys.length > 0) {
      // Group adjacent keys into a single clean rounded key-plate aperture so bevels never self-intersect
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const k of effectiveApertures.keys) {
        minX = Math.min(minX, k.x - k.w * 0.5);
        maxX = Math.max(maxX, k.x + k.w * 0.5);
        minZ = Math.min(minZ, k.z - k.d * 0.5);
        maxZ = Math.max(maxZ, k.z + k.d * 0.5);
      }
      const bankCx = (minX + maxX) * 0.5;
      const bankCz = (minZ + maxZ) * 0.5;
      const bankW = maxX - minX + 1.2;
      const bankD = maxZ - minZ + 1.2;
      if (
        Math.abs(bankCx) + bankW * 0.5 < safeLimitX &&
        Math.abs(bankCz) + bankD * 0.5 < safeLimitZ
      ) {
        roofShape.holes.push(
          createOffsetRoundedHolePath(bankCx, -bankCz, bankW, bankD, 2.2),
        );
      }
    }

    const roofGeo = extrudeShapeAlongY(
      roofShape,
      roofThick + bevel * 0.45,
      Math.max(0.4, metrics.topH - roofThick - bevel * 0.45),
      bevel,
      Math.min(bevel, roofThick * 0.55),
      curveSegs,
    );
    parts.push(roofGeo);

    // 3. Dial form factor gets a crisp raised circular bezel collar
    if (design.form === "dial") {
      const collarOuter = createRoundedRectShape(w - 2.2, d - 2.2, (w - 2.2) * 0.5);
      collarOuter.holes.push(
        createRoundedRectPath(w - 8.4, d - 8.4, (w - 8.4) * 0.5),
      );
      const collarGeo = extrudeShapeAlongY(
        collarOuter,
        1.1,
        metrics.topH - 0.15,
        0.35,
        0.35,
        48,
      );
      parts.push(collarGeo);
    }
  }

  const merged = mergeBufferGeometries(parts);

  if (half === "top" && design.form === "desk" && metrics.deskExtraRearMm > 0.1) {
    applyDeskWedgeSlope(merged, d, metrics.topH, metrics.deskExtraRearMm);
  }

  applyBoxMillimeterUvs(merged, design.finish === "walnut");
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Serializes a Three.js BufferGeometry (already in millimeters, Z-up for 3D slicers)
 * into a standard IEEE binary STL Blob.
 */
function serializeGeometryToBinaryStl(
  geo: THREE.BufferGeometry,
  headerLabel: string,
): Blob {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIndexed.getAttribute("position");
  const triCount = Math.floor(pos.count / 3);

  const bufferLength = 84 + triCount * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const encoder = new TextEncoder();
  const headerBytes = encoder.encode(headerLabel.slice(0, 79));
  for (let i = 0; i < headerBytes.length && i < 80; i++) {
    view.setUint8(i, headerBytes[i]);
  }

  // uint32 triangle count (little endian)
  view.setUint32(80, triCount, true);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    vA.fromBufferAttribute(pos, i0);
    vB.fromBufferAttribute(pos, i0 + 1);
    vC.fromBufferAttribute(pos, i0 + 2);

    cb.subVectors(vC, vB);
    ab.subVectors(vA, vB);
    cb.cross(ab).normalize();

    // Face normal
    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);

    // Vertex 1
    view.setFloat32(offset + 12, vA.x, true);
    view.setFloat32(offset + 16, vA.y, true);
    view.setFloat32(offset + 20, vA.z, true);

    // Vertex 2
    view.setFloat32(offset + 24, vB.x, true);
    view.setFloat32(offset + 28, vB.y, true);
    view.setFloat32(offset + 32, vB.z, true);

    // Vertex 3
    view.setFloat32(offset + 36, vC.x, true);
    view.setFloat32(offset + 40, vC.y, true);
    view.setFloat32(offset + 44, vC.z, true);

    // Attribute byte count
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  if (nonIndexed !== geo) {
    nonIndexed.dispose();
  }

  return new Blob([buffer], { type: "model/stl" });
}

/**
 * Generates a real valid 1:1 millimeter binary STL Blob oriented flat on Z=0 for 3D slicing.
 * Uses the shared form-aware print orientation & packing layout across all 8 hardware forms.
 */
export function exportEnclosureStlBlob(
  design: DeviceDesign,
  part: "top" | "bottom" | "combined",
): Blob {
  const toExport: THREE.BufferGeometry[] = [];

  if (part === "combined") {
    const rawBottom = createHollowShellGeometry(design, "bottom");
    const rawTop = createHollowShellGeometry(design, "top");
    const zBottom = orientShellForSlicerZUp(rawBottom, design, "bottom");
    const zTop = orientShellForSlicerZUp(rawTop, design, "top");
    rawBottom.dispose();
    rawTop.dispose();

    const packing = computePlatePacking(
      design,
      zBottom.boundingBox!,
      zTop.boundingBox!,
      14,
    );
    zBottom.translate(packing.bottomSlicerOffset[0], packing.bottomSlicerOffset[1], 0);
    zTop.translate(packing.topSlicerOffset[0], packing.topSlicerOffset[1], 0);
    toExport.push(zBottom, zTop);
  } else {
    const raw = createHollowShellGeometry(design, part);
    toExport.push(orientShellForSlicerZUp(raw, design, part));
    raw.dispose();
  }

  const combined =
    toExport.length === 1 ? toExport[0] : mergeBufferGeometries(toExport);
  if (toExport.length > 1) {
    for (const g of toExport) g.dispose();
  }

  const header = `MAKEABLE CAD ${design.code} ${design.form.toUpperCase()} ${part.toUpperCase()} ${design.dimensions.width}x${design.dimensions.depth}x${design.dimensions.height}mm`;
  const blob = serializeGeometryToBinaryStl(combined, header);
  combined.dispose();
  return blob;
}

function generateNonBoxOpenScadSource(design: DeviceDesign): string {
  const header = `// ============================================================================
// MAKEABLE PARAMETRIC ENCLOSURE — ${design.name} (${design.code})
// Form Factor : ${design.form.toUpperCase()}
// Print Spec  : ${design.printFilament} · 0.20mm layer height · 15% gyroid infill
// Units       : Millimeters (mm)
// ============================================================================

$fn = 96;
render_mode = "plate"; // "plate" | "assembled" | "bottom" | "top"
`;

  if (design.form === "lantern") {
    const m = getLanternMetrics(design);
    const s = m.rScale.toFixed(4);
    return `${header}
diameter_mm   = ${m.diameterMm.toFixed(2)};
height_mm     = ${m.heightMm.toFixed(2)};
wall_mm       = ${m.wallMm.toFixed(2)};
flute_count   = ${m.fluteCount};
pedestal_h    = ${m.pedestalTopY.toFixed(2)};
seam_gap      = 0.35;
r_scale       = ${s};

module pedestal_shell() {
  difference() {
    rotate_extrude()
      polygon(points=[
        [0, 0], [33*r_scale, 0], [36*r_scale, 0.8], [38.2*r_scale, 2.8],
        [39*r_scale, 5], [39*r_scale, 23], [38.6*r_scale, 26], [36.8*r_scale, 29],
        [34.5*r_scale, 32], [34.5*r_scale, pedestal_h],
        [34.5*r_scale - wall_mm*0.5 - 0.25, pedestal_h],
        [34.5*r_scale - wall_mm*0.5 - 0.25, pedestal_h + 2.4],
        [34.5*r_scale - wall_mm*0.5 - 1.45, pedestal_h + 2.4],
        [39*r_scale - wall_mm, 26], [39*r_scale - wall_mm, 3.0], [0, 3.0]
      ]);
    // Rear USB-C 10.2x4.6mm rounded opening at Y=${m.usbcCenterY.toFixed(1)}mm
    translate([0, -(39*r_scale), ${m.usbcCenterY.toFixed(2)}])
      rotate([90, 0, 0])
        hull() {
          translate([-2.8, 0, 0]) cylinder(d=4.6, h=12, center=true);
          translate([ 2.8, 0, 0]) cylinder(d=4.6, h=12, center=true);
        }
  }
}

module chimney_shell() {
  // Standing print orientation; inspect upper dome bridging in slicer
  difference() {
    union() {
      rotate_extrude()
        polygon(points=[
          [33.4*r_scale, 0], [34.0*r_scale, 3], [34.0*r_scale, 11],
          [33.6*r_scale, 51], [32.8*r_scale, 75], [31.5*r_scale, 83],
          [28.0*r_scale, 91], [22.0*r_scale, 98], [14.0*r_scale, 103],
          [7.0*r_scale, height_mm - pedestal_h - 0.8], [0, height_mm - pedestal_h - seam_gap],
          [0, height_mm - pedestal_h - seam_gap - wall_mm],
          [33.4*r_scale - wall_mm, 74], [33.4*r_scale - wall_mm, 0]
        ]);
      // ${m.fluteCount} longitudinal flutes (0.55mm relief)
      for (i = [0 : flute_count - 1])
        rotate([0, 0, i * 360 / flute_count])
          translate([33.6*r_scale, 0, 12])
            cylinder(r=0.55, h=64, $fn=12);
    }
  }
}

if (render_mode == "plate") {
  translate([-(diameter_mm * 0.5 + 7), 0, 0]) pedestal_shell();
  translate([  diameter_mm * 0.5 + 7,  0, 0]) chimney_shell();
} else if (render_mode == "assembled") {
  pedestal_shell();
  translate([0, 0, pedestal_h + seam_gap]) chimney_shell();
} else if (render_mode == "bottom") {
  pedestal_shell();
} else {
  chimney_shell();
}
`;
  }

  if (design.form === "gauge") {
    const m = getGaugeMetrics(design);
    return `${header}
diameter_mm   = ${m.diameterMm.toFixed(2)};
depth_mm      = ${m.depthMm.toFixed(2)};
wall_mm       = ${m.wallMm.toFixed(2)};
outer_r       = diameter_mm * 0.5;
relief_r      = ${m.motorReliefR.toFixed(2)}; // Flat rear print surface for SG90 depth
face_r        = ${m.faceplateOuterR.toFixed(2)};
shaft_bore_d  = 7.6;

module rear_case() {
  rotate_extrude()
    polygon(points=[
      [0, 0], [relief_r, 0], [outer_r * 0.86, 8], [outer_r, 11.5],
      [outer_r, ${(m.splitZ - m.rearBackZ - 0.175).toFixed(2)}],
      [outer_r - wall_mm, ${(m.splitZ - m.rearBackZ - 0.175).toFixed(2)}],
      [outer_r - wall_mm, 12], [relief_r - wall_mm, wall_mm], [0, wall_mm]
    ]);
}

module front_bezel_face() {
  rotate_extrude()
    polygon(points=[
      [shaft_bore_d * 0.5, 0], [outer_r, 0], [outer_r, 8.825],
      [face_r, 8.825], [face_r, 2.225], [shaft_bore_d * 0.5, 2.225]
    ]);
}

if (render_mode == "plate") {
  translate([-(outer_r + 7), 0, 0]) rear_case();
  translate([  outer_r + 7,  0, 0]) front_bezel_face();
} else if (render_mode == "assembled") {
  rear_case();
  translate([0, 0, ${(m.splitZ - m.rearBackZ + 0.175).toFixed(2)}]) front_bezel_face();
} else if (render_mode == "bottom") {
  rear_case();
} else {
  front_bezel_face();
}
`;
  }

  if (design.form === "tray") {
    const m = getTrayMetrics(design);
    const s = m.rScale.toFixed(4);
    return `${header}
diameter_mm   = ${m.diameterMm.toFixed(2)};
height_mm     = ${m.heightMm.toFixed(2)};
dish_depth_mm = ${m.dishDepthMm.toFixed(2)};
wall_mm       = ${m.wallMm.toFixed(2)};
landing_y     = ${m.landingY.toFixed(2)};
optical_d     = 9.0;
r_scale       = ${s};

module tray_bottom() {
  rotate_extrude()
    polygon(points=[
      [0, 0], [48*r_scale, 0], [55*r_scale, 1.8], [58*r_scale, 6],
      [58*r_scale, ${(m.splitY - 0.175).toFixed(2)}],
      [58*r_scale - wall_mm, ${(m.splitY - 0.175).toFixed(2)}],
      [48*r_scale - wall_mm, wall_mm], [0, wall_mm]
    ]);
}

module tray_dish_top() {
  rotate_extrude()
    polygon(points=[
      [optical_d * 0.5, 0], [58*r_scale, 0], [58*r_scale, height_mm - ${m.splitY.toFixed(2)} - 2.5],
      [55*r_scale, height_mm - ${m.splitY.toFixed(2)}], [51*r_scale, height_mm - ${m.splitY.toFixed(2)} - 1.5],
      [47*r_scale, landing_y - ${m.splitY.toFixed(2)} + 1.4], [33*r_scale, landing_y - ${m.splitY.toFixed(2)}],
      [optical_d * 0.5, landing_y - ${m.splitY.toFixed(2)}]
    ]);
}

if (render_mode == "plate") {
  translate([-(diameter_mm * 0.5 + 7), 0, 0]) tray_bottom();
  translate([  diameter_mm * 0.5 + 7,  0, 0]) tray_dish_top();
} else if (render_mode == "assembled") {
  tray_bottom();
  translate([0, 0, ${(m.splitY + 0.175).toFixed(2)}]) tray_dish_top();
} else if (render_mode == "bottom") {
  tray_bottom();
} else {
  tray_dish_top();
}
`;
  }

  // Wand (parallel Z-row plate layout so two 148mm halves fit comfortably in 256×256mm)
  const m = getWandMetrics(design);
  return `${header}
length_mm     = ${m.lengthMm.toFixed(2)};
grip_width_mm = ${m.gripWidthMm.toFixed(2)};
height_mm     = ${m.heightMm.toFixed(2)};
wall_mm       = ${m.wallMm.toFixed(2)};
head_angle    = ${m.headAngleDeg.toFixed(1)}; // Oblique optical nose plane X = nose - tan(angle)*Z
lanyard_d     = 4.5;

module wand_half(is_upper = true) {
  difference() {
    intersection() {
      // Ergonomic loft envelope trimmed by oblique nose plane
      hull() {
        translate([-length_mm * 0.48, 0, 0]) scale([1, 0.55, 0.55]) sphere(d = grip_width_mm * 0.65);
        translate([-length_mm * 0.15, 0, 0]) scale([1, 0.86, 0.82]) sphere(d = grip_width_mm);
        translate([ length_mm * 0.36, 0, 0]) scale([1, 1.0,  0.94]) sphere(d = grip_width_mm);
      }
      // Keep half above Z=0 parting plane (flat seam-down printing)
      translate([0, 0, height_mm * 0.5])
        cube([length_mm + 4, grip_width_mm + 4, height_mm], center = true);
      // Oblique nose trim plane
      translate([${m.noseBaseX.toFixed(2)}, 0, 0])
        rotate([0, 0, -head_angle])
          translate([-length_mm, 0, 0])
            cube([length_mm * 2, grip_width_mm * 2, height_mm * 2], center = true);
    }
    // Hollow internal PCB & VL53L0X optical cavity
    translate([0, 0, -0.1])
      scale([(length_mm - wall_mm * 2) / length_mm, (grip_width_mm - wall_mm * 2) / grip_width_mm, (height_mm - wall_mm * 2) / height_mm])
        hull() {
          translate([-length_mm * 0.44, 0, 0]) scale([1, 0.55, 0.55]) sphere(d = grip_width_mm * 0.65);
          translate([ length_mm * 0.34, 0, 0]) scale([1, 0.96, 0.90]) sphere(d = grip_width_mm);
        }
    // Rear lanyard eye
    translate([${m.lanyardCenter[0].toFixed(2)}, 0, 0])
      cylinder(d = lanyard_d, h = height_mm, center = true);
  }
}

// Parallel Y rows on build plate so two ${m.lengthMm.toFixed(0)}mm halves fit cleanly in 256x256mm
if (render_mode == "plate") {
  translate([0, -(grip_width_mm * 0.5 + 7), 0]) wand_half(false);
  translate([0,   grip_width_mm * 0.5 + 7,  0]) wand_half(true);
} else if (render_mode == "assembled") {
  translate([0, 0, 0.175]) wand_half(true);
  translate([0, 0, -0.175]) mirror([0, 0, 1]) wand_half(false);
} else if (render_mode == "bottom") {
  wand_half(false);
} else {
  wand_half(true);
}
`;
}

/**
 * Generates a clean, fully parametric OpenSCAD file for the active hardware design.
 */
export function generateOpenScadSource(design: DeviceDesign): string {
  if (isNonBoxForm(design.form)) {
    return generateNonBoxOpenScadSource(design);
  }
  const m = getEnclosureSplitMetrics(design);
  const { height, wall } = design.dimensions;
  const dispW = design.display.enabled
    ? Number((m.effectiveWidth * (design.form === "field" ? 0.46 : 0.56)).toFixed(1))
    : 0;
  const dispH = design.display.enabled
    ? Number((m.effectiveDepth * 0.52).toFixed(1))
    : 0;

  return `// ============================================================================
// MAKEABLE PARAMETRIC ENCLOSURE — ${design.name} (${design.code})
// Form Factor : ${design.form.toUpperCase()}
// Print Spec  : ${design.printFilament} · 0.20mm layer height · 15% gyroid infill
// Units       : Millimeters (mm)
// ============================================================================

$fn = 48;

// --- Core Parametric Dimensions (mm) ---
width_mm        = ${m.effectiveWidth.toFixed(2)};
depth_mm        = ${m.effectiveDepth.toFixed(2)};
height_mm       = ${height.toFixed(2)};
corner_r        = ${m.effectiveRadius.toFixed(2)};
wall_mm         = ${wall.toFixed(2)};
bottom_h        = ${m.bottomH.toFixed(2)};
top_h           = ${m.topH.toFixed(2)};
seam_gap        = ${m.seamMm.toFixed(2)};
desk_wedge_deg  = ${design.form === "desk" ? DESK_WEDGE_DEG : 0};

// --- Hardware Cutouts & Fasteners (mm) ---
insert_hole_d   = 4.0;   // M2.5 brass heat-set insert bore (3.9-4.0mm)
insert_boss_od  = 7.2;   // Boss outer diameter
insert_inset    = 6.0;   // Corner boss inset from exterior
usb_cutout_w    = 9.5;   // USB-C receptacle clearance width
usb_cutout_h    = 3.8;   // USB-C receptacle clearance height
display_enabled = ${design.display.enabled ? "true" : "false"};
display_w       = ${dispW.toFixed(1)};
display_h       = ${dispH.toFixed(1)};
has_encoder     = ${design.controls.hasEncoder ? "true" : "false"};
encoder_d       = 7.2;   // EC11 threaded bushing clearance
key_count       = ${design.controls.keyCount};
key_cutout      = 14.0;  // Kailh Choc low-profile switch cutout
use_magnets     = ${design.modules.useMagnets || design.form === "tile" ? "true" : "false"};
magnet_d        = 8.2;   // N52 8x2mm neodymium magnet pocket

// --- Render Mode: "plate" | "assembled" | "bottom" | "top" ---
render_mode = "plate";

module rounded_rect(w, d, r) {
  safe_r = min(r, min(w, d) * 0.49);
  if (abs(w - d) < 0.05 && safe_r >= w * 0.48) {
    circle(d = w);
  } else {
    offset(r = safe_r)
      square([w - safe_r * 2, d - safe_r * 2], center = true);
  }
}

module screw_bosses(h) {
  dx = width_mm * 0.5 - insert_inset;
  dy = depth_mm * 0.5 - insert_inset;
  for (sx = [-1, 1], sy = [-1, 1]) {
    translate([sx * dx, sy * dy, wall_mm - 0.1])
      difference() {
        cylinder(d = insert_boss_od, h = h - wall_mm);
        translate([0, 0, -0.5])
          cylinder(d = insert_hole_d, h = h - wall_mm + 1.2);
      }
  }
}

module usb_c_cutout() {
  translate([width_mm * 0.5 - wall_mm * 0.5, 0, wall_mm + 3.2])
    rotate([0, 90, 0])
      hull() {
        translate([0, -(usb_cutout_w - usb_cutout_h) * 0.5, 0])
          cylinder(d = usb_cutout_h, h = wall_mm + 4, center = true);
        translate([0,  (usb_cutout_w - usb_cutout_h) * 0.5, 0])
          cylinder(d = usb_cutout_h, h = wall_mm + 4, center = true);
      }
}

module bottom_shell() {
  difference() {
    union() {
      // Hollow bottom housing
      difference() {
        linear_extrude(height = bottom_h)
          rounded_rect(width_mm, depth_mm, corner_r);
        translate([0, 0, wall_mm])
          linear_extrude(height = bottom_h)
            rounded_rect(
              width_mm - wall_mm * 2,
              depth_mm - wall_mm * 2,
              max(1.2, corner_r - wall_mm)
            );
      }
      screw_bosses(bottom_h - 0.4);
    }
    usb_c_cutout();
    if (use_magnets) {
      dx = width_mm * 0.5 - 11;
      dy = depth_mm * 0.5 - 11;
      for (sx = [-1, 1], sy = [-1, 1])
        translate([sx * dx, sy * dy, -0.1])
          cylinder(d = magnet_d, h = 2.1);
    }
  }
}

module top_shell() {
  difference() {
    linear_extrude(height = top_h)
      rounded_rect(width_mm, depth_mm, corner_r);

    // Interior cavity
    translate([0, 0, -0.1])
      linear_extrude(height = top_h - wall_mm + 0.1)
        rounded_rect(
          width_mm - wall_mm * 2,
          depth_mm - wall_mm * 2,
          max(1.2, corner_r - wall_mm)
        );

    // Display aperture
    if (display_enabled) {
      disp_x = ${design.form === "field" ? "-(width_mm * 0.16)" : "0"};
      translate([disp_x, 0, top_h - wall_mm - 1])
        linear_extrude(height = wall_mm + 2)
          rounded_rect(display_w, display_h, 2.2);
    }

    // Rotary encoder shaft hole
    if (has_encoder) {
      enc_x = ${design.form === "field" ? "width_mm * 0.27" : "0"};
      enc_y = ${design.form === "field" ? "depth_mm * 0.16" : "-(depth_mm * 0.2)"};
      translate([enc_x, enc_y, top_h - wall_mm - 1])
        cylinder(d = encoder_d, h = wall_mm + 2);
    }

    // Tactile switch apertures
    if (key_count > 0) {
      for (i = [0 : key_count - 1]) {
        kx = ${design.form === "field" ? "width_mm * 0.27 + (i - (key_count - 1) * 0.5) * 16.5" : "(i - (key_count - 1) * 0.5) * 18"};
        ky = ${design.form === "field" ? "-(depth_mm * 0.22)" : "-(depth_mm * 0.28)"};
        translate([kx, ky, top_h - wall_mm - 1])
          cube([key_cutout, key_cutout, wall_mm + 2], center = true);
      }
    }
  }
}

if (render_mode == "plate") {
  translate([-(width_mm * 0.5 + 6), 0, 0]) bottom_shell();
  translate([  width_mm * 0.5 + 6,  0, top_h]) rotate([180, 0, 0]) top_shell();
} else if (render_mode == "assembled") {
  bottom_shell();
  translate([0, 0, bottom_h + seam_gap]) top_shell();
} else if (render_mode == "bottom") {
  bottom_shell();
} else if (render_mode == "top") {
  translate([0, 0, top_h]) rotate([180, 0, 0]) top_shell();
}
`;
}

export interface EnclosureClearanceReport {
  ok: boolean;
  internalVolumeCm3: number;
  clearanceMm: number;
  warnings: string[];
}

/**
 * Evaluates internal cavity volume, vertical stack clearance, and printability warnings.
 */
export function getEnclosureClearanceReport(
  design: DeviceDesign,
): EnclosureClearanceReport {
  if (design.form === "lantern") {
    const m = getLanternMetrics(design);
    const innerR = Math.max(8, m.diameterMm * 0.5 - m.wallMm);
    const innerH = Math.max(10, m.heightMm - m.wallMm * 2);
    const vol = Number(((Math.PI * innerR * innerR * innerH * 0.72) / 1000).toFixed(1));
    const clearanceMm = Number((m.pedestalTopY - m.wallMm - 16.5).toFixed(1));
    const warnings: string[] = [];
    if (m.wallMm < 2.2) {
      warnings.push("Wall under 2.2mm risks thin spots in 0.55mm chimney flute valleys.");
    }
    return {
      ok: clearanceMm >= 0 && m.wallMm >= 1.8,
      internalVolumeCm3: vol,
      clearanceMm,
      warnings,
    };
  }
  if (design.form === "gauge") {
    const m = getGaugeMetrics(design);
    const innerD = m.depthMm - m.wallMm * 2;
    const requiredServoD = 29.0; // TowerPro SG90 body depth
    const clearanceMm = Number((innerD - requiredServoD).toFixed(1));
    const vol = Number(
      ((Math.PI * Math.pow(m.outerR - m.wallMm, 2) * (innerD * 0.65)) / 1000).toFixed(1),
    );
    const warnings: string[] = [];
    if (clearanceMm < 0) {
      warnings.push(
        `Rear relief depth (${innerD.toFixed(1)}mm) is tight for 29mm SG90 micro servo; raise depth to ≥36mm.`,
      );
    }
    return {
      ok: clearanceMm >= 0 && m.wallMm >= 1.8,
      internalVolumeCm3: vol,
      clearanceMm,
      warnings,
    };
  }
  if (design.form === "tray") {
    const m = getTrayMetrics(design);
    const cavityH = Math.max(0, m.landingY - m.wallMm * 2);
    const clearanceMm = Number((cavityH - 5.2).toFixed(1)); // planar XIAO + optical sensor
    const vol = Number(
      ((Math.PI * Math.pow(m.outerR - m.wallMm, 2) * cavityH) / 1000).toFixed(1),
    );
    const warnings: string[] = [];
    if (clearanceMm < 0) {
      warnings.push(
        `Shallow dish cavity (${cavityH.toFixed(1)}mm); reduce dish depth or raise tray height.`,
      );
    }
    return {
      ok: clearanceMm >= 0 && m.wallMm >= 1.6,
      internalVolumeCm3: vol,
      clearanceMm,
      warnings,
    };
  }
  if (design.form === "wand") {
    const m = getWandMetrics(design);
    const headInnerW = Math.max(0, m.gripWidthMm - m.wallMm * 2);
    const headInnerH = Math.max(0, m.heightMm - m.wallMm * 2);
    // VL53L0X optical module envelope: 25.5 × 17.8 × 4.5 mm
    const clearanceMm = Number(Math.min(headInnerW - 18.2, headInnerH - 12.0).toFixed(1));
    const vol = Number(((m.lengthMm * headInnerW * headInnerH * 0.58) / 1000).toFixed(1));
    const warnings: string[] = [];
    if (headInnerW < 22) {
      warnings.push("Narrow grip width may crowd the 17.8mm VL53L0X optical breakout.");
    }
    return {
      ok: clearanceMm >= 0 && m.wallMm >= 1.6,
      internalVolumeCm3: vol,
      clearanceMm,
      warnings,
    };
  }

  const m = getEnclosureSplitMetrics(design);
  const { height, wall } = design.dimensions;
  const innerW = Math.max(0, m.effectiveWidth - wall * 2);
  const innerD = Math.max(0, m.effectiveDepth - wall * 2);
  const innerH = Math.max(0, height - wall * 2 + m.deskExtraRearMm * 0.45);

  const areaFactor = design.form === "dial" ? Math.PI / 4 : 0.94;
  const internalVolumeCm3 = Number(
    ((innerW * innerD * innerH * areaFactor) / 1000).toFixed(1),
  );

  // Required vertical stack: battery (5.5mm) + PCB & MCU (4.2mm) + display/switches (3.6mm)
  const batteryH = design.modules.batteryId ? 5.2 : 0;
  const pcbH = design.buildMode === "custom-pcb" ? 3.0 : 4.6;
  const topStackH =
    design.controls.hasEncoder || design.controls.keyCount > 0
      ? 4.4
      : design.display.enabled
        ? 2.8
        : 1.8;
  const requiredH = batteryH + pcbH + topStackH;
  const clearanceMm = Number((innerH - requiredH).toFixed(1));

  const warnings: string[] = [];
  if (wall < 1.8) {
    warnings.push(
      `Wall thickness ${wall.toFixed(1)}mm is thin for M2.5 heat-set inserts (recommend ≥ 2.0mm).`,
    );
  }
  if (clearanceMm < 0) {
    warnings.push(
      `Vertical stack is tight by ${Math.abs(clearanceMm).toFixed(1)}mm — increase height or switch to Custom PCB.`,
    );
  } else if (clearanceMm < 1.5) {
    warnings.push(
      `Tight ${clearanceMm.toFixed(1)}mm internal Z-clearance; route battery leads along perimeter.`,
    );
  }
  if (innerW < 42 || innerD < 42) {
    warnings.push(
      "Compact interior footprint; verify breakout board length before printing.",
    );
  }
  if (m.effectiveWidth > 240 || m.effectiveDepth > 240) {
    warnings.push("Exceeds standard 256×256mm desktop build plate margin.");
  }

  return {
    ok: clearanceMm >= 0 && wall >= 1.6,
    internalVolumeCm3,
    clearanceMm,
    warnings,
  };
}
