import * as THREE from "three";
import type { DeviceDesign, FormFactorId } from "@/types/hardware";

export type NonBoxFormId = "lantern" | "gauge" | "tray" | "wand";

export function isNonBoxForm(form: FormFactorId): form is NonBoxFormId {
  return (
    form === "lantern" ||
    form === "gauge" ||
    form === "tray" ||
    form === "wand"
  );
}

/**
 * Shared procedural CAD contract for all non-box industrial hardware forms.
 * All coordinates and dimensions are in real-world millimeters (mm).
 * Presentation components apply `MM_TO_WORLD = 0.01` once at the root group.
 */
export interface ProceduralAssembly {
  bottom: THREE.BufferGeometry;
  top: THREE.BufferGeometry;
  splitAxis: "y" | "z";
  explodeDirection: [number, number, number];
  /** Euler XYZ rotation in Y-up scene space to lay the bottom shell flat on the PEI plate */
  printBottomRotation: [number, number, number];
  /** Euler XYZ rotation in Y-up scene space to lay the top shell flat on the PEI plate */
  printTopRotation: [number, number, number];
  anchors: Record<string, [number, number, number]>;
  boundsMm: {
    width: number;
    depth: number;
    height: number;
  };
}

export const NON_BOX_SEAM_MM = 0.35;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Monotone cubic Hermite interpolation (Fritsch-Carlson) for smooth, overshoot-free
 * industrial design profiles (chimneys, concave dishes, ergonomic lofts).
 */
function createMonotoneSpline(
  xs: number[],
  ys: number[],
): (x: number) => number {
  const n = xs.length;
  if (n === 0) return () => 0;
  if (n === 1) return () => ys[0];

  const dxs = new Array<number>(n - 1);
  const dys = new Array<number>(n - 1);
  const ms = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dxs[i] = xs[i + 1] - xs[i];
    dys[i] = ys[i + 1] - ys[i];
    ms[i] = Math.abs(dxs[i]) > 1e-9 ? dys[i] / dxs[i] : 0;
  }

  const c1s = new Array<number>(n);
  c1s[0] = ms[0];
  for (let i = 1; i < n - 1; i++) {
    const mPrev = ms[i - 1];
    const mNext = ms[i];
    if (mPrev * mNext <= 0) {
      c1s[i] = 0;
    } else {
      const common = dxs[i - 1] + dxs[i];
      c1s[i] =
        (3 * common) /
        ((common + dxs[i]) / mPrev + (common + dxs[i - 1]) / mNext);
    }
  }
  c1s[n - 1] = ms[n - 2];

  return (x: number): number => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0;
    let hi = n - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (x < xs[mid]) hi = mid - 1;
      else if (x > xs[mid + 1]) lo = mid + 1;
      else {
        lo = mid;
        break;
      }
    }
    const i = clamp(lo, 0, n - 2);
    const h = dxs[i];
    if (Math.abs(h) < 1e-9) return ys[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * ys[i] + h10 * h * c1s[i] + h01 * ys[i + 1] + h11 * h * c1s[i + 1];
  };
}

/**
 * Computes signed enclosed volume of an indexed BufferGeometry using the divergence theorem.
 * Positive volume guarantees outward-pointing triangle winding.
 */
function computeSignedVolumeMm3(geo: THREE.BufferGeometry): number {
  const pos = geo.getAttribute("position");
  const idx = geo.index;
  let vol6 = 0;

  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  for (let t = 0; t < triCount; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3;
    const b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const ax = pos.getX(a);
    const ay = pos.getY(a);
    const az = pos.getZ(a);
    const bx = pos.getX(b);
    const by = pos.getY(b);
    const bz = pos.getZ(b);
    const cx = pos.getX(c);
    const cy = pos.getY(c);
    const cz = pos.getZ(c);

    const bxcX = by * cz - bz * cy;
    const bxcY = bz * cx - bx * cz;
    const bxcZ = bx * cy - by * cx;
    vol6 += ax * bxcX + ay * bxcY + az * bxcZ;
  }

  return vol6 / 6;
}

/** Ensures strictly positive signed volume (outward normals) and populates normals + bounds */
function finalizeManifoldGeometry(
  geo: THREE.BufferGeometry,
  isWalnut = false,
): THREE.BufferGeometry {
  const vol = computeSignedVolumeMm3(geo);
  if (vol < 0) {
    const idx = geo.index;
    if (idx) {
      const arr = idx.array as Uint16Array | Uint32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    } else {
      const pos = geo.getAttribute("position");
      for (let i = 0; i < pos.count; i += 3) {
        const bx = pos.getX(i + 1);
        const by = pos.getY(i + 1);
        const bz = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, bx, by, bz);
      }
      pos.needsUpdate = true;
    }
  }

  geo.computeVertexNormals();
  applySeamlessMillimeterUvs(geo, isWalnut);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Seamless millimeter-scale UVs that work cleanly on welded indexed meshes
 * without introducing UV wrap discontinuities across the angular seam.
 */
function applySeamlessMillimeterUvs(
  geo: THREE.BufferGeometry,
  isWalnut = false,
): void {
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

    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x / (isWalnut ? 110 : 72) + 0.5;
      uvs[i * 2 + 1] = z / (isWalnut ? 110 : 72) + 0.5;
    } else {
      // Mirrored periodic angle in [0, 1] -> zero UV jump across welded theta = 0/2pi seam
      const angle = Math.atan2(x, z); // -pi..pi
      const uPeriodic = Math.abs(angle) / Math.PI;
      uvs[i * 2] = uPeriodic * (isWalnut ? 1.6 : 2.0);
      // 17.2mm per tile matches 0.20mm FDM PLA layer lines horizontally along Y
      uvs[i * 2 + 1] = y / (isWalnut ? 86 : 17.2);
    }
  }

  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

interface ProfilePoint {
  r: number;
  y: number;
}

/** Removes duplicate consecutive points in a 2D (r, y) profile to avoid zero-area triangles */
function cleanProfile(points: ProfilePoint[]): ProfilePoint[] {
  const out: ProfilePoint[] = [];
  for (const pt of points) {
    const r = Math.max(0, pt.r);
    const y = pt.y;
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(r - prev.r, y - prev.y) > 1e-3) {
      out.push({ r, y });
    }
  }
  return out;
}

/**
 * Builds a closed, welded, strictly 2-manifold revolved solid (S^2 topology)
 * between two axial poles: profile[0] has r=0, profile[last] has r=0,
 * and every intermediate ring has r > 0.
 * Optional `radiusModulator` supports fluted exteriors (e.g. Lantern chimney).
 */
function buildPoleToPoleRevolvedSolid(
  rawProfile: ProfilePoint[],
  radialSegs: number,
  radiusModulator?: (ringIdx: number, r: number, y: number, theta: number) => number,
  isWalnut = false,
): THREE.BufferGeometry {
  const profile = cleanProfile(rawProfile);
  if (profile.length < 3) {
    throw new Error("Pole-to-pole revolved profile needs at least 3 points.");
  }

  const startPole = profile[0];
  const endPole = profile[profile.length - 1];
  const rings = profile.slice(1, profile.length - 1).filter((p) => p.r > 1e-4);
  const ringCount = rings.length;

  const vertCount = 2 + ringCount * radialSegs;
  const positions = new Float32Array(vertCount * 3);

  // Vertex 0: start axial pole
  positions[0] = 0;
  positions[1] = startPole.y;
  positions[2] = 0;

  // Rings 0..ringCount-1
  for (let ri = 0; ri < ringCount; ri++) {
    const { r: baseR, y } = rings[ri];
    for (let j = 0; j < radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const r = radiusModulator ? radiusModulator(ri, baseR, y, theta) : baseR;
      const vIdx = 1 + ri * radialSegs + j;
      positions[vIdx * 3] = r * Math.sin(theta);
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = r * Math.cos(theta);
    }
  }

  // Last vertex: end axial pole
  const endPoleIdx = vertCount - 1;
  positions[endPoleIdx * 3] = 0;
  positions[endPoleIdx * 3 + 1] = endPole.y;
  positions[endPoleIdx * 3 + 2] = 0;

  const indices: number[] = [];

  // Start pole fan -> ring 0
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    indices.push(0, 1 + jn, 1 + j);
  }

  // Ring-to-ring quads
  for (let ri = 0; ri < ringCount - 1; ri++) {
    const rowA = 1 + ri * radialSegs;
    const rowB = 1 + (ri + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      const a0 = rowA + j;
      const a1 = rowA + jn;
      const b0 = rowB + j;
      const b1 = rowB + jn;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
    }
  }

  // Last ring -> end pole fan
  const lastRow = 1 + (ringCount - 1) * radialSegs;
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    indices.push(lastRow + j, lastRow + jn, endPoleIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalizeManifoldGeometry(geo, isWalnut);
}

/**
 * Builds a closed, welded, strictly 2-manifold revolved ring solid (T^2 topology)
 * where every profile ring has r > 0 and wraps last -> first.
 * Ideal for parts with a real axial through-aperture (Gauge faceplate shaft bore,
 * Tray central optical eye opening).
 */
function buildClosedLoopRevolvedSolid(
  rawProfile: ProfilePoint[],
  radialSegs: number,
  isWalnut = false,
): THREE.BufferGeometry {
  const rings = cleanProfile(rawProfile).filter((p) => p.r > 1e-4);
  if (rings.length > 1) {
    const first = rings[0];
    const last = rings[rings.length - 1];
    if (Math.hypot(first.r - last.r, first.y - last.y) <= 1e-3) {
      rings.pop();
    }
  }
  const ringCount = rings.length;
  const positions = new Float32Array(ringCount * radialSegs * 3);

  for (let ri = 0; ri < ringCount; ri++) {
    const { r, y } = rings[ri];
    for (let j = 0; j < radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const vIdx = ri * radialSegs + j;
      positions[vIdx * 3] = r * Math.sin(theta);
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = r * Math.cos(theta);
    }
  }

  const indices: number[] = [];
  for (let ri = 0; ri < ringCount; ri++) {
    const riNext = (ri + 1) % ringCount;
    const rowA = ri * radialSegs;
    const rowB = riNext * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jn = (j + 1) % radialSegs;
      const a0 = rowA + j;
      const a1 = rowA + jn;
      const b0 = rowB + j;
      const b1 = rowB + jn;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalizeManifoldGeometry(geo, isWalnut);
}

/* ============================================================================
 * 01 — LANTERN (78 × 78 × 142 mm nominal, split Y = 36 mm)
 * - Turned pedestal with real bridged rear USB-C rounded opening + recess pocket
 * - 256×64 fluted opal chimney with monotone curve, single crown vertex, >=1.8mm wall
 * ========================================================================== */

export interface LanternMetrics {
  diameterMm: number;
  heightMm: number;
  wallMm: number;
  fluteCount: number;
  rScale: number;
  pedestalTopY: number;
  chimneyBottomY: number;
  collarCenterY: number;
  collarOuterR: number;
  weightRingY0: number;
  weightRingY1: number;
  tubeBottomY: number;
  tubeTopY: number;
  tubeRadiusMm: number;
  usbcCenterY: number;
}

export function getLanternMetrics(design: DeviceDesign): LanternMetrics {
  const diameterMm = clamp(design.dimensions.width || 78, 64, 108);
  const heightMm = clamp(design.dimensions.height || 142, 105, 195);
  const wallMm = clamp(design.dimensions.wall || 2.4, 1.8, 3.8);
  const fluteCount = Math.round(clamp(design.features?.fluteCount ?? 32, 16, 48));
  const rScale = diameterMm / 78;
  const hScale = heightMm / 142;

  const pedestalTopY = Number((35.825 * Math.min(1.18, Math.max(0.86, hScale))).toFixed(3));
  const chimneyBottomY = Number((pedestalTopY + NON_BOX_SEAM_MM).toFixed(3));

  return {
    diameterMm,
    heightMm,
    wallMm,
    fluteCount,
    rScale,
    pedestalTopY,
    chimneyBottomY,
    collarCenterY: pedestalTopY - 3.3,
    collarOuterR: 35.8 * rScale,
    weightRingY0: 4.0,
    weightRingY1: 7.0,
    tubeBottomY: chimneyBottomY + 3.8,
    tubeTopY: heightMm - 15.0,
    tubeRadiusMm: 9.5 * rScale,
    usbcCenterY: Math.min(13.0, pedestalTopY * 0.37),
  };
}

function buildLanternPedestalGeometry(
  design: DeviceDesign,
  m: LanternMetrics,
): THREE.BufferGeometry {
  const radialSegs = 128;
  const s = m.rScale;
  const topY = m.pedestalTopY;
  const yScale = topY / 35.825;
  const floorT = Math.max(2.6, m.wallMm + 0.4);
  const wall = m.wallMm;

  // Port Y rows inside the straight vertical barrel (Y = 5..23 scaled)
  const portY = m.usbcCenterY;
  const portHalfH = 2.3; // 4.6mm tall USB-C opening
  const recessHalfH = 4.0; // 8.0mm tall port recess
  const yB0 = Math.max(5.2 * yScale, portY - recessHalfH);
  const yB1 = portY - portHalfH;
  const yB2 = portY - portHalfH * 0.5;
  const yB3 = portY;
  const yB4 = portY + portHalfH * 0.5;
  const yB5 = portY + portHalfH;
  const yB6 = Math.min(22.6 * yScale, portY + recessHalfH);

  const outerRBarrel = 39.0 * s;
  const innerRBarrel = Math.max(12, outerRBarrel - wall);

  // Registration shoulder at top edge: 1.2mm thick lip, 2.4mm engagement, 0.25mm clearance
  const lipOuterR = Math.max(innerRBarrel + 1.2, 34.5 * s - wall * 0.5 - 0.25);
  const lipInnerR = Math.max(10, lipOuterR - 1.2);
  const lipTopY = topY + 2.4;

  // Build exterior profile from bottom pole (0, 0) up to top rim
  // Track exact indices of the 5 vertical port rows (yB1..yB5) on BOTH outer and inner walls!
  const profile: ProfilePoint[] = [
    { r: 0, y: 0 }, // start pole
    { r: 33.0 * s, y: 0 },
    { r: 36.0 * s, y: 0.8 * yScale },
    { r: 38.2 * s, y: 2.8 * yScale },
    { r: outerRBarrel, y: 5.0 * yScale },
    { r: outerRBarrel, y: yB0 },
  ];

  // Ring index in `rings` array (excluding start pole at index 0)
  const outerPortRingStart = profile.length - 1; // yB1 will be placed here
  profile.push(
    { r: outerRBarrel, y: yB1 },
    { r: outerRBarrel, y: yB2 },
    { r: outerRBarrel, y: yB3 },
    { r: outerRBarrel, y: yB4 },
    { r: outerRBarrel, y: yB5 },
  );
  const portRowCount = 4; // 4 quad bands across 5 rings (yB1..yB5)
  const outerRecessRowLo = outerPortRingStart - 1; // yB0
  const outerRecessRowHi = outerPortRingStart + portRowCount + 1; // yB6

  profile.push(
    { r: outerRBarrel, y: yB6 },
    { r: outerRBarrel, y: 23.0 * yScale },
    { r: 38.6 * s, y: 26.0 * yScale },
    { r: 36.8 * s, y: 29.0 * yScale },
    { r: 34.5 * s, y: 32.0 * yScale },
    { r: 34.5 * s, y: topY },
    // Step inward onto concentric registration shoulder
    { r: lipOuterR, y: topY },
    { r: lipOuterR, y: lipTopY - 0.35 },
    { r: lipOuterR - 0.35, y: lipTopY },
    { r: lipInnerR, y: lipTopY },
    { r: lipInnerR, y: 31.5 * yScale },
    { r: innerRBarrel, y: 26.0 * yScale },
    { r: innerRBarrel, y: 22.8 * yScale },
    { r: innerRBarrel, y: yB6 },
  );

  // Matching inner wall rings in DESCENDING Y order (yB5 -> yB1)
  const innerPortRingTop = profile.length - 1; // yB5 index in `rings`
  profile.push(
    { r: innerRBarrel, y: yB5 },
    { r: innerRBarrel, y: yB4 },
    { r: innerRBarrel, y: yB3 },
    { r: innerRBarrel, y: yB2 },
    { r: innerRBarrel, y: yB1 },
  );

  profile.push(
    { r: innerRBarrel, y: yB0 },
    { r: innerRBarrel, y: floorT + 1.4 },
    { r: innerRBarrel - 1.4, y: floorT },
    { r: 0, y: floorT }, // end pole
  );

  const rings = profile.slice(1, profile.length - 1);
  const ringCount = rings.length;
  const vertCount = 2 + ringCount * radialSegs;
  const positions = new Float32Array(vertCount * 3);

  // Start pole (0, 0, 0)
  positions[0] = 0;
  positions[1] = profile[0].y;
  positions[2] = 0;

  // Rear USB-C angular window centered at theta = Math.PI (-Z rear)
  const jCenter = radialSegs / 2; // 64
  const dTheta = (Math.PI * 2) / radialSegs;
  const portHalfArcRad = (10.2 * 0.5) / outerRBarrel;
  const halfCols = Math.max(2, Math.min(5, Math.round(portHalfArcRad / dTheta)));
  const jStart = jCenter - halfCols;
  const jEnd = jCenter + halfCols;
  const recessCols = halfCols + 1;

  // Populate ring vertices, sculpting the rounded stadium opening and 1.2mm outer recess pocket
  for (let ri = 0; ri < ringCount; ri++) {
    const { r: baseR, y: baseY } = rings[ri];
    for (let j = 0; j < radialSegs; j++) {
      let r = baseR;
      let y = baseY;
      const theta = (j / radialSegs) * Math.PI * 2;
      const dj = j - jCenter;

      // Sculpt rounded corners on the USB-C opening perimeter (both outer & inner rings)
      const isOuterPortRow =
        ri >= outerPortRingStart && ri <= outerPortRingStart + portRowCount;
      const isInnerPortRow =
        ri >= innerPortRingTop && ri <= innerPortRingTop + portRowCount;

      if ((isOuterPortRow || isInnerPortRow) && Math.abs(dj) <= halfCols) {
        const localRow = isOuterPortRow
          ? ri - outerPortRingStart // 0..4 (bottom -> top)
          : portRowCount - (ri - innerPortRingTop); // 0..4 (bottom -> top)
        // Slightly round the 4 corner vertices of the 10.2×4.6mm stadium (R1.8)
        const atColEdge = Math.abs(dj) === halfCols;
        const atRowEdge = localRow === 0 || localRow === portRowCount;
        if (atColEdge && atRowEdge) {
          y = localRow === 0 ? yB1 + 0.65 : yB5 - 0.65;
        }
      }

      // 15×8×1.2mm rounded recess pocket around the rear USB-C opening on outer barrel
      if (
        ri >= outerRecessRowLo &&
        ri <= outerRecessRowHi &&
        Math.abs(dj) <= recessCols
      ) {
        const isCornerOfRecess =
          (ri === outerRecessRowLo || ri === outerRecessRowHi) &&
          Math.abs(dj) === recessCols;
        const isOnRecessEdge =
          ri === outerRecessRowLo ||
          ri === outerRecessRowHi ||
          Math.abs(dj) === recessCols;
        if (!isCornerOfRecess) {
          const inset = isOnRecessEdge ? 0.45 : 1.15;
          r = Math.max(innerRBarrel + 0.9, baseR - inset);
        }
      }

      const vIdx = 1 + ri * radialSegs + j;
      positions[vIdx * 3] = r * Math.sin(theta);
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = r * Math.cos(theta);
    }
  }

  // End pole (0, floorT, 0)
  const endPoleIdx = vertCount - 1;
  positions[endPoleIdx * 3] = 0;
  positions[endPoleIdx * 3 + 1] = profile[profile.length - 1].y;
  positions[endPoleIdx * 3 + 2] = 0;

  const indices: number[] = [];

  // Start pole fan -> ring 0
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    indices.push(0, 1 + jn, 1 + j);
  }

  // Ring-to-ring quads, excluding the matching outer & inner USB-C port aperture cells
  for (let ri = 0; ri < ringCount - 1; ri++) {
    const rowA = 1 + ri * radialSegs;
    const rowB = 1 + (ri + 1) * radialSegs;
    const isOuterPortQuadBand =
      ri >= outerPortRingStart && ri < outerPortRingStart + portRowCount;
    const isInnerPortQuadBand =
      ri >= innerPortRingTop && ri < innerPortRingTop + portRowCount;

    for (let j = 0; j < radialSegs; j++) {
      if ((isOuterPortQuadBand || isInnerPortQuadBand) && j >= jStart && j < jEnd) {
        continue;
      }
      const jn = (j + 1) % radialSegs;
      const a0 = rowA + j;
      const a1 = rowA + jn;
      const b0 = rowB + j;
      const b1 = rowB + jn;
      indices.push(a0, a1, b1);
      indices.push(a0, b1, b0);
    }
  }

  // Last ring -> end pole fan
  const lastRow = 1 + (ringCount - 1) * radialSegs;
  for (let j = 0; j < radialSegs; j++) {
    const jn = (j + 1) % radialSegs;
    indices.push(lastRow + j, lastRow + jn, endPoleIdx);
  }

  // Bridge outer port perimeter loop to matching inner port perimeter loop (strictly 2-manifold tunnel!)
  const outerVert = (localRow: number, j: number): number =>
    1 + (outerPortRingStart + localRow) * radialSegs + j;
  const innerVert = (localRow: number, j: number): number =>
    1 + (innerPortRingTop + (portRowCount - localRow)) * radialSegs + j;

  const loop: Array<{ row: number; j: number }> = [];
  // Bottom edge (row = 0, j: jStart -> jEnd - 1)
  for (let j = jStart; j < jEnd; j++) loop.push({ row: 0, j });
  // Right edge (j = jEnd, row: 0 -> portRowCount - 1)
  for (let r = 0; r < portRowCount; r++) loop.push({ row: r, j: jEnd });
  // Top edge (row = portRowCount, j: jEnd -> jStart + 1)
  for (let j = jEnd; j > jStart; j--) loop.push({ row: portRowCount, j });
  // Left edge (j = jStart, row: portRowCount -> 1)
  for (let r = portRowCount; r > 0; r--) loop.push({ row: r, j: jStart });

  for (let k = 0; k < loop.length; k++) {
    const p0 = loop[k];
    const p1 = loop[(k + 1) % loop.length];
    const o0 = outerVert(p0.row, p0.j);
    const o1 = outerVert(p1.row, p1.j);
    const i0 = innerVert(p0.row, p0.j);
    const i1 = innerVert(p1.row, p1.j);
    indices.push(o0, o1, i1);
    indices.push(o0, i1, i0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalizeManifoldGeometry(geo, design.finish === "walnut");
}

function buildLanternChimneyGeometry(
  design: DeviceDesign,
  m: LanternMetrics,
): THREE.BufferGeometry {
  const radialSegs = 256;
  const outerVerticalRings = 64;
  const innerVerticalRings = 36;
  const s = m.rScale;
  const yStart = m.chimneyBottomY;
  const yEnd = m.heightMm;
  const spanY = yEnd - yStart;
  const wall = Math.max(2.35, m.wallMm); // ensures >= 1.8mm at 0.55mm flute valleys!
  const fluteAmp = 0.55 * Math.min(1.2, Math.max(0.85, s));
  const fluteCount = m.fluteCount;

  // Astra's exact chimney outer control stations mapped cleanly across yStart..yEnd
  const rawPts: Array<[number, number]> = [
    [33.4, 36.175],
    [34.0, 39.0],
    [34.0, 47.0],
    [33.6, 87.0],
    [32.8, 111.0],
    [31.5, 119.0],
    [28.0, 127.0],
    [22.0, 134.0],
    [14.0, 139.0],
    [7.0, 141.5],
    [0.0, 142.0],
  ];
  const baseSpan = 142.0 - 36.175;
  const ysCtrl = rawPts.map(([, y]) => yStart + ((y - 36.175) / baseSpan) * spanY);
  const rsCtrl = rawPts.map(([r]) => r * s);
  const rSpline = createMonotoneSpline(ysCtrl, rsCtrl);

  const profile: ProfilePoint[] = [];
  // Start pole: outer crown apex (0, yEnd)
  profile.push({ r: 0, y: yEnd });

  // Outer rings descending from near-crown down to bottom rim (yStart)
  // Denser sampling near dome crown for velvety curvature
  const outerRingStartIdx = 0; // index inside rings[]
  for (let i = 1; i <= outerVerticalRings; i++) {
    const u = i / outerVerticalRings; // 0 = crown, 1 = bottom
    // Mild ease so dome (top 25%) gets extra vertical rings
    const uMapped = Math.pow(u, 1.18);
    const y = yEnd - uMapped * spanY;
    const r = Math.max(0.45, rSpline(y));
    profile.push({ r, y });
  }
  const outerRingEndIdx = profile.length - 2; // last outer ring index in rings[]

  // Bottom rim + subtle inward registration seating ledge
  const bottomOuterR = 33.4 * s;
  const bottomInnerR = Math.max(6, bottomOuterR - wall);
  profile.push(
    { r: bottomInnerR + 0.35, y: yStart },
    { r: bottomInnerR, y: yStart + 0.35 },
  );

  // Inner smooth un-fluted cavity rising to inner crown
  const innerCrownY = yEnd - Math.max(2.0, wall);
  const innerSpan = Math.max(10, innerCrownY - (yStart + 2.4));
  for (let i = 0; i < innerVerticalRings; i++) {
    const t = i / innerVerticalRings; // 0 = bottom, 1 = near inner crown
    const y = yStart + 2.4 + t * innerSpan;
    const outerAtY = rSpline(Math.min(yEnd - 0.1, y + 1.2));
    // Guarantee >= 1.8mm thickness at flute valleys and dome crown
    const minWallAtY = wall + (y > yEnd - 22 ? 0.35 : 0.05);
    const rIn = Math.max(0.6, outerAtY - minWallAtY);
    if (rIn > 0.65) {
      profile.push({ r: rIn, y });
    }
  }

  // End pole: inner crown apex
  profile.push({ r: 0, y: innerCrownY });

  const fadeLo0 = yStart + (38.0 - 36.175) * (spanY / baseSpan);
  const fadeLo1 = yStart + (45.0 - 36.175) * (spanY / baseSpan);
  const fadeHi0 = yStart + (112.0 - 36.175) * (spanY / baseSpan);
  const fadeHi1 = yStart + (135.0 - 36.175) * (spanY / baseSpan);

  return buildPoleToPoleRevolvedSolid(
    profile,
    radialSegs,
    (ringIdx, baseR, y, theta) => {
      if (ringIdx < outerRingStartIdx || ringIdx > outerRingEndIdx) {
        return baseR;
      }
      const fade =
        smoothstep(fadeLo0, fadeLo1, y) * (1 - smoothstep(fadeHi0, fadeHi1, y));
      const flute = fluteAmp * Math.cos(fluteCount * theta) * fade;
      return Math.max(0.35, baseR + flute);
    },
    false,
  );
}

export function buildLanternAssembly(design: DeviceDesign): ProceduralAssembly {
  const m = getLanternMetrics(design);
  const bottom = buildLanternPedestalGeometry(design, m);
  const top = buildLanternChimneyGeometry(design, m);

  return {
    bottom,
    top,
    splitAxis: "y",
    explodeDirection: [0, 1, 0],
    printBottomRotation: [0, 0, 0],
    printTopRotation: [0, 0, 0],
    anchors: {
      collar: [0, m.collarCenterY, 0],
      lightTubeBase: [0, m.tubeBottomY, 0],
      lightTubeTop: [0, m.tubeTopY, 0],
      usbc: [0, m.usbcCenterY, -39 * m.rScale],
      weightRing: [0, (m.weightRingY0 + m.weightRingY1) * 0.5, 0],
    },
    boundsMm: {
      width: m.diameterMm,
      depth: m.diameterMm,
      height: m.heightMm,
    },
  };
}

/* ============================================================================
 * 02 — GAUGE (118 × 36 × 118 mm nominal, face along +Z, vertical split Z = 5)
 * - Rear shell: flat Ø62 motor relief at Z = -22, smooth shoulder taper R31..R51
 * - Front shell: integrated circular bezel & recessed faceplate with real Ø7.6mm bore
 * ========================================================================== */

export interface GaugeMetrics {
  diameterMm: number;
  outerR: number;
  depthMm: number;
  wallMm: number;
  standAngleDeg: number;
  rearBackZ: number;
  caseBackZ: number;
  splitZ: number;
  faceplateFrontZ: number;
  needleZ: number;
  glazingFrontZ: number;
  frontBezelZ: number;
  faceplateOuterR: number;
  shaftApertureR: number;
  motorReliefR: number;
}

export function getGaugeMetrics(design: DeviceDesign): GaugeMetrics {
  const diameterMm = clamp(design.dimensions.width || 118, 96, 158);
  const outerR = diameterMm * 0.5;
  const depthMm = clamp(design.dimensions.depth || 36, 32, 54);
  const wallMm = clamp(design.dimensions.wall || 2.4, 1.8, 3.8);
  const standAngleDeg = design.features?.wallMounted
    ? 0
    : clamp(design.features?.standAngleDeg ?? 12, 0, 18);

  const frontBezelZ = 14.0;
  const caseBackZ = -14.0;
  const rearBackZ = Math.min(-18.0, frontBezelZ - depthMm); // -22 at depth=36
  const scale = diameterMm / 118;

  return {
    diameterMm,
    outerR,
    depthMm,
    wallMm,
    standAngleDeg,
    rearBackZ,
    caseBackZ,
    splitZ: 5.0,
    faceplateFrontZ: 7.4,
    needleZ: 10.3,
    glazingFrontZ: 13.4,
    frontBezelZ,
    faceplateOuterR: 50.6 * scale,
    shaftApertureR: 3.8, // exact Ø7.6mm shaft aperture
    motorReliefR: 31.0 * scale, // Ø62mm flat rear relief
  };
}

function buildGaugeRearGeometry(
  design: DeviceDesign,
  m: GaugeMetrics,
): THREE.BufferGeometry {
  const radialSegs = 144;
  const R = m.outerR;
  const s = m.diameterMm / 118;
  const wall = m.wallMm;
  const zBack = m.rearBackZ; // -22
  const zMainBack = m.caseBackZ; // -14
  const zSeam = m.splitZ - NON_BOX_SEAM_MM * 0.5; // 4.825

  const rRelief = m.motorReliefR; // 31
  const rShoulder = 51.0 * s;
  const lipOuterR = R - wall * 0.5 - 0.25;
  const lipInnerR = Math.max(rRelief, lipOuterR - 1.2);
  const zInnerBack = zBack + wall;

  // Lathe around Y (where Y == local Z), then rotateX(+PI/2) so +Y -> +Z
  const profile: ProfilePoint[] = [
    { r: 0, y: zBack }, // flat rear center pole
    { r: rRelief - 1.2, y: zBack },
    { r: rRelief, y: zBack + 0.45 },
    // Smooth shoulder taper from R31 (Z=-22) to R51 (Z=-14)
    { r: rRelief + (rShoulder - rRelief) * 0.35, y: zBack + (zMainBack - zBack) * 0.36 },
    { r: rRelief + (rShoulder - rRelief) * 0.72, y: zBack + (zMainBack - zBack) * 0.75 },
    { r: rShoulder, y: zMainBack },
    { r: R - 4.2 * s, y: zMainBack + 0.8 },
    { r: R - 1.4 * s, y: zMainBack + 2.4 },
    { r: R, y: zMainBack + 4.4 },
    { r: R, y: zSeam },
    // Step to concentric locating lip (1.2mm thick, 2.2mm engagement)
    { r: lipOuterR, y: zSeam },
    { r: lipOuterR, y: zSeam + 2.0 },
    { r: lipOuterR - 0.3, y: zSeam + 2.25 },
    { r: lipInnerR, y: zSeam + 2.25 },
    { r: lipInnerR, y: zMainBack + 4.4 },
    { r: R - wall - 1.6 * s, y: zMainBack + 2.6 },
    { r: rShoulder - wall, y: zMainBack + wall * 0.7 },
    { r: rRelief - wall * 0.85, y: zInnerBack + 0.8 },
    { r: rRelief - wall - 1.2, y: zInnerBack },
    { r: 0, y: zInnerBack }, // inner cavity center pole
  ];

  const geo = buildPoleToPoleRevolvedSolid(profile, radialSegs, undefined, design.finish === "walnut");
  // Map lathe +Y to Gauge face +Z: rotateX(+PI/2) maps (x, y, z) -> (x, -z, y)
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildGaugeFrontGeometry(
  design: DeviceDesign,
  m: GaugeMetrics,
): THREE.BufferGeometry {
  const radialSegs = 144;
  const R = m.outerR;
  const rInnerBezel = m.faceplateOuterR; // 50.6 scaled
  const rShaft = m.shaftApertureR; // 3.8 (Ø7.6mm)
  const zSeam = m.splitZ + NON_BOX_SEAM_MM * 0.5; // 5.175
  const zFace = m.faceplateFrontZ; // 7.4
  const zFront = m.frontBezelZ; // 14.0
  const wall = m.wallMm;

  // Closed torus-like loop (all r >= rShaft = 3.8 > 0) forming annular bezel + recessed faceplate
  // Back underside sits completely flat on Z = zSeam for clean support-free back-down printing!
  const profile: ProfilePoint[] = [
    // Outer cylindrical barrel -> chamfered front bezel crest
    { r: R, y: zSeam },
    { r: R, y: zFront - 1.0 },
    { r: R - 0.9, y: zFront },
    { r: rInnerBezel + 1.0, y: zFront },
    { r: rInnerBezel, y: zFront - 0.9 },
    // Glazing micro-step and bezel inner drop to faceplate plane
    { r: rInnerBezel, y: zFace },
    // Recessed faceplate surface inward to real Ø7.6mm shaft aperture
    { r: rShaft + 0.5, y: zFace },
    { r: rShaft, y: zFace - 0.35 },
    // Shaft through-bore down to flat back plane
    { r: rShaft, y: zSeam },
    // Flat back underside outward to parting seam (leaves room for rear lip clearance)
    { r: Math.max(rShaft + 2, R - wall - 0.6), y: zSeam },
  ];

  const geo = buildClosedLoopRevolvedSolid(profile, radialSegs, design.finish === "walnut");
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildGaugeAssembly(design: DeviceDesign): ProceduralAssembly {
  const m = getGaugeMetrics(design);
  const bottom = buildGaugeRearGeometry(design, m);
  const top = buildGaugeFrontGeometry(design, m);

  return {
    bottom,
    top,
    splitAxis: "z",
    explodeDirection: [0, 0, 1],
    // Both shells print cleanly with their flat back (-Z) resting on the PEI plate (-Y)!
    printBottomRotation: [-Math.PI / 2, 0, 0],
    printTopRotation: [-Math.PI / 2, 0, 0],
    anchors: {
      faceplate: [0, 0, m.faceplateFrontZ],
      needlePivot: [0, 0, m.needleZ],
      glazing: [0, 0, m.glazingFrontZ],
      servoCenter: [0, 0, m.rearBackZ + 14.5],
      rearBack: [0, 0, m.rearBackZ],
    },
    boundsMm: {
      width: m.diameterMm,
      depth: m.depthMm,
      height: m.diameterMm,
    },
  };
}

/* ============================================================================
 * 03 — TRAY (116 × 116 × 16 mm nominal, split Y = 8 mm)
 * - 192-segment revolved base & concave landing dish with Ø9mm optical eye bore
 * ========================================================================== */

export interface TrayMetrics {
  diameterMm: number;
  outerR: number;
  heightMm: number;
  wallMm: number;
  dishDepthMm: number;
  landingY: number;
  splitY: number;
  opticalApertureR: number;
  lightRingR: number;
  lightRingY: number;
  rScale: number;
}

export function getTrayMetrics(design: DeviceDesign): TrayMetrics {
  const diameterMm = clamp(design.dimensions.width || 116, 92, 154);
  const outerR = diameterMm * 0.5;
  const heightMm = clamp(design.dimensions.height || 16, 15, 28);
  const wallMm = clamp(design.dimensions.wall || 2.0, 1.6, 3.4);
  const dishDepthMm = clamp(
    design.features?.dishDepthMm ?? 5.6,
    2.0,
    Math.min(6.4, heightMm - 9.8),
  );
  const landingY = Number((heightMm - dishDepthMm).toFixed(3));
  const splitY = Number(Math.min(landingY - wallMm - 0.1, heightMm * 0.5).toFixed(3));
  const rScale = diameterMm / 116;

  return {
    diameterMm,
    outerR,
    heightMm,
    wallMm,
    dishDepthMm,
    landingY,
    splitY,
    opticalApertureR: 4.5, // exact Ø9mm central optical opening
    lightRingR: 47.8 * rScale,
    lightRingY: landingY + dishDepthMm * 0.34,
    rScale,
  };
}

function buildTrayBottomGeometry(
  design: DeviceDesign,
  m: TrayMetrics,
): THREE.BufferGeometry {
  const radialSegs = 192;
  const s = m.rScale;
  const ySeam = m.splitY - NON_BOX_SEAM_MM * 0.5; // 7.825 at default
  const yScale = ySeam / 7.825;
  const wall = m.wallMm;
  const R = m.outerR;

  const lipOuterR = R - wall * 0.5 - 0.25;
  const lipInnerR = Math.max(20, lipOuterR - 1.2);
  const lipTopY = ySeam + 1.8;

  const profile: ProfilePoint[] = [
    { r: 0, y: 0 },
    { r: 48.0 * s, y: 0 },
    { r: 52.0 * s, y: 0.6 * yScale },
    { r: 55.0 * s, y: 1.8 * yScale },
    { r: 57.0 * s, y: 4.0 * yScale },
    { r: 58.0 * s, y: 6.0 * yScale },
    { r: R, y: ySeam },
    // Concentric registration lip
    { r: lipOuterR, y: ySeam },
    { r: lipOuterR, y: lipTopY - 0.25 },
    { r: lipOuterR - 0.25, y: lipTopY },
    { r: lipInnerR, y: lipTopY },
    { r: lipInnerR, y: wall + 1.2 },
    { r: Math.max(12, 48.0 * s - wall), y: wall },
    { r: 0, y: wall },
  ];

  return buildPoleToPoleRevolvedSolid(
    profile,
    radialSegs,
    undefined,
    design.finish === "walnut",
  );
}

function buildTrayTopGeometry(
  design: DeviceDesign,
  m: TrayMetrics,
): THREE.BufferGeometry {
  const radialSegs = 192;
  const s = m.rScale;
  const R = m.outerR;
  const ySeam = m.splitY + NON_BOX_SEAM_MM * 0.5; // 8.175 at default
  const yLand = m.landingY; // 10.4 at default
  const yRim = m.heightMm; // 16.0 at default
  const wall = m.wallMm;
  const rEye = m.opticalApertureR; // 4.5mm (Ø9mm)

  // Astra's dish exterior profile from flat landing pad outward to softened rim
  const dishCtrlR = [33.0, 40.0, 44.0, 47.0, 49.0, 51.0, 53.0, 55.0, 57.0, 58.0].map(
    (r) => r * s,
  );
  const dishCtrlNorm = [0.0, 0.036, 0.107, 0.25, 0.393, 0.732, 0.946, 1.0, 0.893, 0.554];
  const dishCtrlY = dishCtrlNorm.map((n) => yLand + n * (yRim - yLand));
  const dishSpline = createMonotoneSpline(dishCtrlR, dishCtrlY);

  const profile: ProfilePoint[] = [];

  // 1. Flat center landing pad (from Ø9mm optical opening out to R=33 scaled)
  profile.push({ r: rEye, y: yLand });
  profile.push({ r: rEye + 1.5, y: yLand });
  profile.push({ r: 33.0 * s, y: yLand });

  // 2. Smooth cubic concave rise up to rim crest with subtle 0.6mm diffuser recess at R=47.8
  const dishSteps = 28;
  const rStart = 33.0 * s;
  const rCrestEnd = 57.6 * s;
  const ringCenter = m.lightRingR;
  const ringHalfW = 0.75; // 1.4mm visible diffuser channel

  for (let i = 1; i <= dishSteps; i++) {
    const r = rStart + (i / dishSteps) * (rCrestEnd - rStart);
    let y = dishSpline(r);
    // Subtle recessed groove for the annular light ring while preserving continuous structural shelf
    const distFromRing = Math.abs(r - ringCenter);
    if (distFromRing < ringHalfW) {
      const groove = Math.cos((distFromRing / ringHalfW) * (Math.PI * 0.5));
      y -= 0.55 * groove;
    }
    profile.push({ r, y });
  }

  // 3. Softened outer skirt down to parting seam
  profile.push(
    { r: R, y: Math.max(ySeam + 2.0, yLand + (yRim - yLand) * 0.55) },
    { r: R, y: ySeam },
  );

  // 4. Flat parting ledge & minimum >=2mm underside returning smoothly to optical aperture bore
  const yUnderCenter = Math.max(ySeam + 0.12, yLand - wall);
  profile.push(
    { r: R - wall, y: ySeam },
    { r: 54.0 * s, y: Math.max(ySeam + 0.2, yRim - wall - 1.2) },
    { r: 47.0 * s, y: Math.max(ySeam + 0.15, dishSpline(47.0 * s) - wall - 0.35) },
    { r: 33.0 * s, y: yUnderCenter },
    { r: rEye + 1.2, y: yUnderCenter },
    { r: rEye, y: yUnderCenter },
  );

  return buildClosedLoopRevolvedSolid(
    profile,
    radialSegs,
    design.finish === "walnut",
  );
}

export function buildTrayAssembly(design: DeviceDesign): ProceduralAssembly {
  const m = getTrayMetrics(design);
  const bottom = buildTrayBottomGeometry(design, m);
  const top = buildTrayTopGeometry(design, m);

  return {
    bottom,
    top,
    splitAxis: "y",
    explodeDirection: [0, 1, 0],
    printBottomRotation: [0, 0, 0],
    printTopRotation: [0, 0, 0],
    anchors: {
      opticalEye: [0, m.landingY, 0],
      mugLanding: [0, m.landingY, 0],
      lightRing: [m.lightRingR, m.lightRingY, 0],
      pcbCenter: [0, m.wallMm + 2.0, 0],
    },
    boundsMm: {
      width: m.diameterMm,
      depth: m.diameterMm,
      height: m.heightMm,
    },
  };
}

/* ============================================================================
 * 04 — WAND (148 × 36 × 28 mm nominal, longitudinal split Y = 0)
 * - 64-vertex superellipse (exp 2.65) ergonomic loft along X (-74..+74)
 * - Oblique nose plane X = noseBaseX - tan(headAngle) * Z with 1.1mm chamfer
 * - 24 curved grip ribs integrated into X = -55..-7 (faded over top 55° spine)
 * - Upper & lower hollow halves with flat Y = ±0.175 parting rim (zero rocking on PEI bed)
 * ========================================================================== */

export interface WandMetrics {
  lengthMm: number;
  gripWidthMm: number;
  heightMm: number;
  wallMm: number;
  headAngleDeg: number;
  headAngleRad: number;
  headSlope: number;
  xScale: number;
  zScale: number;
  yScale: number;
  tailX: number;
  noseBaseX: number;
  noseCenter: [number, number, number];
  noseNormal: [number, number, number];
  triggerCenter: [number, number, number];
  lanyardCenter: [number, number, number];
}

const WAND_STATIONS_X = [-74, -70, -62, -45, -20, 5, 25, 42, 58, 70, 74];
const WAND_STATIONS_HZ = [8, 12, 14, 15.5, 15, 14.5, 15.5, 17, 18, 17.5, 15];
const WAND_STATIONS_HY = [7, 10, 11.5, 12.5, 12, 11.7, 12.5, 13, 13.5, 13, 11];
const WAND_STATIONS_CY = [0, 0, 0, 0, -0.5, -0.5, 0, 0.5, 0.5, 0.5, 0.5];

const wandHzSpline = createMonotoneSpline(WAND_STATIONS_X, WAND_STATIONS_HZ);
const wandHySpline = createMonotoneSpline(WAND_STATIONS_X, WAND_STATIONS_HY);
const wandCySpline = createMonotoneSpline(WAND_STATIONS_X, WAND_STATIONS_CY);

const SUPERELLIPSE_EXP = 2.65;
const SUPERELLIPSE_POW = 2 / SUPERELLIPSE_EXP;

function signedPow(v: number, p: number): number {
  return Math.sign(v) * Math.pow(Math.abs(v), p);
}

export function getWandMetrics(design: DeviceDesign): WandMetrics {
  const lengthMm = clamp(design.dimensions.width || 148, 124, 184);
  const gripWidthMm = clamp(design.dimensions.depth || 36, 28, 46);
  const heightMm = clamp(design.dimensions.height || 28, 22, 36);
  const wallMm = clamp(design.dimensions.wall || 2.0, 1.6, 3.2);
  const headAngleDeg = clamp(design.features?.headAngleDeg ?? 11.31, 0, 18);
  const headAngleRad = THREE.MathUtils.degToRad(headAngleDeg);
  const headSlope = Math.tan(headAngleRad);

  const xScale = lengthMm / 148;
  const zScale = gripWidthMm / 36;
  const yScale = heightMm / 28;

  const tailX = -74 * xScale;
  // Max Z at nose ~12.6 * zScale at the chamfered oblique perimeter; keep overall span exact 148 * xScale
  const maxNoseZ = 12.6 * zScale;
  const noseBaseX = 74 * xScale - headSlope * maxNoseZ;

  // Outward unit normal of plane X + headSlope * Z = noseBaseX
  const normLen = Math.hypot(1, headSlope);
  const nx = 1 / normLen;
  const nz = headSlope / normLen;

  const trigX = 21 * xScale;
  const trigY = (wandCySpline(21) + wandHySpline(21)) * yScale;

  return {
    lengthMm,
    gripWidthMm,
    heightMm,
    wallMm,
    headAngleDeg,
    headAngleRad,
    headSlope,
    xScale,
    zScale,
    yScale,
    tailX,
    noseBaseX,
    noseCenter: [noseBaseX, 0.5 * yScale, 0],
    noseNormal: [nx, 0, nz],
    triggerCenter: [trigX, trigY, 0],
    lanyardCenter: [-68.5 * xScale, 0, 0],
  };
}

/** Evaluates exact outer upper/lower Y coordinate (mm) on the Wand superellipse loft at (xMm, zMm) */
export function evaluateWandSurfaceY(
  m: WandMetrics,
  xMm: number,
  zMm: number,
  side: "upper" | "lower" = "upper",
): number {
  const xCanon = clamp(xMm / m.xScale, -74, 74);
  const hZ = Math.max(1e-3, wandHzSpline(xCanon) * m.zScale);
  const hY = Math.max(1e-3, wandHySpline(xCanon) * m.yScale);
  const cY = wandCySpline(xCanon) * m.yScale;
  const zNorm = clamp(Math.abs(zMm) / hZ, 0, 0.999);
  const yOff = hY * Math.pow(Math.max(0, 1 - Math.pow(zNorm, SUPERELLIPSE_EXP)), 1 / SUPERELLIPSE_EXP);
  return side === "upper" ? cY + yOff : cY - yOff;
}

/** Evaluates exact outer +Z flank coordinate (mm) on the Wand superellipse loft at (xMm, yMm) */
export function evaluateWandSurfaceZ(
  m: WandMetrics,
  xMm: number,
  yMm: number,
): number {
  const xCanon = clamp(xMm / m.xScale, -74, 74);
  const hZ = Math.max(1e-3, wandHzSpline(xCanon) * m.zScale);
  const hY = Math.max(1e-3, wandHySpline(xCanon) * m.yScale);
  const cY = wandCySpline(xCanon) * m.yScale;
  const yNorm = clamp(Math.abs(yMm - cY) / hY, 0, 0.999);
  return hZ * Math.pow(Math.max(0, 1 - Math.pow(yNorm, SUPERELLIPSE_EXP)), 1 / SUPERELLIPSE_EXP);
}

/** Evaluates longitudinal spine pitch slope (radians, rotation around Z) at xMm along top centerline */
export function evaluateWandSpineSlopeRad(m: WandMetrics, xMm: number): number {
  const y0 = evaluateWandSurfaceY(m, xMm - 1.2, 0, "upper");
  const y1 = evaluateWandSurfaceY(m, xMm + 1.2, 0, "upper");
  return Math.atan2(y1 - y0, 2.4);
}

/**
 * Evaluates a point on the Wand ergonomic half-shell (upper or lower) using
 * an exact (NX+1) x (NK+1) outer dome + inner cavity dome + flat Y=ySeam rim bridge.
 * Topologically a sphere S^2: strictly 2 faces per edge, zero degenerate caps,
 * flat seam rim for wobble-free FDM printing.
 */
function buildWandHalfGeometry(
  design: DeviceDesign,
  m: WandMetrics,
  half: "upper" | "lower",
): THREE.BufferGeometry {
  const isUpper = half === "upper";
  const signY = isUpper ? 1 : -1;
  const ySeam = signY * (NON_BOX_SEAM_MM * 0.5); // ±0.175mm

  const NX = 92; // ~1.6mm longitudinal interval
  const NK = 32; // 32 segments per half = 64 around full superellipse
  const cols = NX + 1;
  const rows = NK + 1;

  const wall = m.wallMm;
  const gripStartX = -55 * m.xScale;
  const gripEndX = -7 * m.xScale;
  const ribPitch = 2.0 * m.xScale;
  const ribAmp = 0.35;

  const evaluateSurfacePoint = (
    ix: number,
    ik: number,
    insetWall: number,
  ): [number, number, number] => {
    const u = ix / NX; // 0 = tail rim, 1 = nose rim
    const v = ik / NK; // 0 = +Z seam edge, 0.5 = spine apex, 1 = -Z seam edge

    // Smooth cap taper at tail (ix = 0..3) and oblique nose chamfer (ix = NX-3..NX)
    let archLift = 1.0;
    let zCapScale = 1.0;
    let uBody = u;

    if (ix === 0) {
      archLift = 0.0;
      zCapScale = 0.72;
      uBody = 0.0;
    } else if (ix === 1) {
      archLift = 0.42;
      zCapScale = 0.84;
      uBody = 0.008;
    } else if (ix === 2) {
      archLift = 0.78;
      zCapScale = 0.94;
      uBody = 0.02;
    } else if (ix === 3) {
      archLift = 0.95;
      zCapScale = 0.985;
      uBody = 0.036;
    } else if (ix === NX) {
      archLift = 0.0;
      zCapScale = 0.84;
      uBody = 1.0;
    } else if (ix === NX - 1) {
      archLift = 0.48;
      zCapScale = 0.9;
      uBody = 0.996;
    } else if (ix === NX - 2) {
      archLift = 0.88;
      zCapScale = 0.945;
      uBody = 0.99;
    } else if (ix === NX - 3) {
      archLift = 0.975;
      zCapScale = 0.985;
      uBody = 0.978;
    } else {
      uBody = 0.036 + ((ix - 3) / (NX - 6)) * (0.978 - 0.036);
    }

    // Nominal X in canonical -74..+74 space for cross-section spline lookup
    const xCanon = -74 + uBody * 148;
    const hZFull = wandHzSpline(xCanon) * m.zScale;
    const hYFull = wandHySpline(xCanon) * m.yScale;
    const cYFull = wandCySpline(xCanon) * m.yScale;

    const hZ = Math.max(2.6, (hZFull - insetWall) * zCapScale);
    const hY = Math.max(2.4, hYFull - insetWall);

    // Exact analytical start angle where superellipse crosses y = ySeam
    const rawRatio = clamp((ySeam - cYFull) / Math.max(1, hY), -0.85, 0.85);
    const sinA0 = signedPow(rawRatio, SUPERELLIPSE_EXP * 0.5);
    const a0 = Math.asin(clamp(sinA0, -0.96, 0.96));

    // Upper half sweeps a0 -> PI/2 -> PI - a0; Lower half sweeps a0 -> -PI/2 -> -PI - a0
    const thetaStart = a0;
    const thetaEnd = isUpper ? Math.PI - a0 : -Math.PI - a0;
    const theta = thetaStart + v * (thetaEnd - thetaStart);

    // Raw superellipse coordinates
    let z = hZ * signedPow(Math.cos(theta), SUPERELLIPSE_POW);
    const yArch = cYFull + hY * signedPow(Math.sin(theta), SUPERELLIPSE_POW);
    // Clamp strictly on half's side of ySeam, and blend smoothly onto ySeam at ix=0, NX
    const yDelta = Math.max(0, signY * (yArch - ySeam)) * archLift;
    let y = ySeam + signY * yDelta;

    // Oblique nose trim X_max(z) = noseBaseX - headSlope * z (minus wall/chamfer)
    const xTailActual = m.tailX + insetWall;
    const xNosePlane = m.noseBaseX - m.headSlope * z - insetWall;
    const noseChamferSetback =
      ix === NX
        ? 0.0
        : ix === NX - 1
          ? 0.25
          : ix === NX - 2
            ? 0.75
            : ix === NX - 3
              ? 1.35
              : 1.35;

    const xBodyEnd = xNosePlane - noseChamferSetback;
    let x: number;
    if (ix === 0) {
      x = xTailActual;
    } else if (ix === 1) {
      x = xTailActual + 0.55;
    } else if (ix === 2) {
      x = xTailActual + 1.45;
    } else if (ix === NX) {
      x = xNosePlane;
    } else if (ix === NX - 1) {
      x = xNosePlane - 0.25;
    } else if (ix === NX - 2) {
      x = xNosePlane - 0.75;
    } else {
      const tSpan = (uBody - 0.02) / (0.978 - 0.02);
      x = xTailActual + 1.45 + clamp(tSpan, 0, 1) * Math.max(20, xBodyEnd - (xTailActual + 1.45));
    }

    // Integrate 24 curved grip ribs directly into the outer loft (X = -55..-7, pitch 2mm)
    // Fade cleanly over the topmost 55° thumb spine AND near the Y=0 parting seam!
    if (insetWall === 0 && x >= gripStartX - 1.5 && x <= gripEndX + 1.5 && ix > 3 && ix < NX - 3) {
      const xFade =
        smoothstep(gripStartX - 1.5, gripStartX + 1.5, x) *
        (1 - smoothstep(gripEndX - 1.5, gripEndX + 1.5, x));
      // Slight ergonomic forward sweep along vertical contour
      const curvedX = x + Math.abs(z / Math.max(1, hZ)) * 1.4;
      const phase = ((curvedX - gripStartX) / ribPitch) * Math.PI * 2;
      // 0.85mm wide rib profile out of 2.0mm pitch -> crisp raised cosine lobe
      const rawWave = Math.cos(phase);
      const ribLobe = rawWave > 0.15 ? Math.pow((rawWave - 0.15) / 0.85, 1.35) : 0;

      // Fade out over topmost 55° thumb spine (within ±27.5° of +PI/2)
      let spineFade = 1.0;
      if (isUpper) {
        const distFromTopDeg = Math.abs(THREE.MathUtils.radToDeg(theta - Math.PI * 0.5));
        spineFade = smoothstep(24, 34, distFromTopDeg);
      }
      // Fade cleanly to 0 at v=0 and v=1 so parting seam rail stays crisp and flat
      const seamFade = smoothstep(0.0, 0.09, v) * smoothstep(0.0, 0.09, 1 - v);
      const disp = ribAmp * ribLobe * xFade * spineFade * seamFade;

      if (disp > 1e-4) {
        const radLen = Math.hypot(z, y - cYFull) || 1;
        z += (z / radLen) * disp;
        y += ((y - cYFull) / radLen) * disp;
        // Never cross ySeam
        if (signY * (y - ySeam) < 0) y = ySeam;
      }
    }

    return [x, y, z];
  };

  const gridCount = cols * rows;
  const positions = new Float32Array(gridCount * 2 * 3);

  // Outer dome vertices: 0 .. gridCount - 1
  for (let ix = 0; ix < cols; ix++) {
    for (let ik = 0; ik < rows; ik++) {
      const idx = ix * rows + ik;
      const [x, y, z] = evaluateSurfacePoint(ix, ik, 0);
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
    }
  }

  // Inner cavity dome vertices: gridCount .. 2*gridCount - 1
  for (let ix = 0; ix < cols; ix++) {
    for (let ik = 0; ik < rows; ik++) {
      const idx = gridCount + ix * rows + ik;
      const [x, y, z] = evaluateSurfacePoint(ix, ik, wall);
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
    }
  }

  const indices: number[] = [];

  // 1. Outer dome quads
  for (let ix = 0; ix < NX; ix++) {
    for (let ik = 0; ik < NK; ik++) {
      const a = ix * rows + ik;
      const b = (ix + 1) * rows + ik;
      const c = (ix + 1) * rows + (ik + 1);
      const d = ix * rows + (ik + 1);
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  // 2. Inner cavity dome quads (opposite winding so normals face inward into cavity)
  for (let ix = 0; ix < NX; ix++) {
    for (let ik = 0; ik < NK; ik++) {
      const a = gridCount + ix * rows + ik;
      const b = gridCount + (ix + 1) * rows + ik;
      const c = gridCount + (ix + 1) * rows + (ik + 1);
      const d = gridCount + ix * rows + (ik + 1);
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  // 3. Flat parting-rim perimeter bridge connecting outer boundary loop to inner boundary loop
  // Traverse grid perimeter counter-clockwise in (ix, ik) space so half-edges oppose outer quads
  const perimeter: Array<{ ix: number; ik: number }> = [];
  // ik = 0, ix: 0 -> NX - 1
  for (let ix = 0; ix < NX; ix++) perimeter.push({ ix, ik: 0 });
  // ix = NX, ik: 0 -> NK - 1
  for (let ik = 0; ik < NK; ik++) perimeter.push({ ix: NX, ik });
  // ik = NK, ix: NX -> 1
  for (let ix = NX; ix > 0; ix--) perimeter.push({ ix, ik: NK });
  // ix = 0, ik: NK -> 1
  for (let ik = NK; ik > 0; ik--) perimeter.push({ ix: 0, ik });

  for (let p = 0; p < perimeter.length; p++) {
    const p0 = perimeter[p];
    const p1 = perimeter[(p + 1) % perimeter.length];
    const o0 = p0.ix * rows + p0.ik;
    const o1 = p1.ix * rows + p1.ik;
    const i0 = gridCount + o0;
    const i1 = gridCount + o1;
    // Outer grid along perimeter ran o0 -> o1; bridge runs o1 -> o0 for exact 2-manifold pairing
    indices.push(o1, o0, i0);
    indices.push(o1, i0, i1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return finalizeManifoldGeometry(geo, design.finish === "walnut");
}

export function buildWandAssembly(design: DeviceDesign): ProceduralAssembly {
  const m = getWandMetrics(design);
  const bottom = buildWandHalfGeometry(design, m, "lower");
  const top = buildWandHalfGeometry(design, m, "upper");

  return {
    bottom,
    top,
    splitAxis: "y",
    explodeDirection: [0, 1, 0],
    // Lower half flips 180° around X so its flat Y=-0.175 parting rim sits on Y=0!
    printBottomRotation: [Math.PI, 0, 0],
    // Upper half sits directly on its flat Y=+0.175 parting rim at Y=0!
    printTopRotation: [0, 0, 0],
    anchors: {
      noseCenter: m.noseCenter,
      noseNormal: m.noseNormal,
      trigger: m.triggerCenter,
      lanyard: m.lanyardCenter,
      sideLedBar: [36 * m.xScale, 1.2 * m.yScale, 16.5 * m.zScale],
    },
    boundsMm: {
      width: m.lengthMm,
      depth: m.gripWidthMm,
      height: m.heightMm,
    },
  };
}

/* ============================================================================
 * DISPATCHER & SHARED AUXILIARY GEOMETRIES
 * ========================================================================== */

export function buildNonBoxAssembly(design: DeviceDesign): ProceduralAssembly {
  switch (design.form) {
    case "lantern":
      return buildLanternAssembly(design);
    case "gauge":
      return buildGaugeAssembly(design);
    case "tray":
      return buildTrayAssembly(design);
    case "wand":
      return buildWandAssembly(design);
    default:
      return buildLanternAssembly(design);
  }
}

/** Builds only the requested shell ("bottom" or "top") without wasting work on the other half */
export function buildNonBoxShellGeometry(
  design: DeviceDesign,
  half: "top" | "bottom",
): THREE.BufferGeometry {
  switch (design.form) {
    case "lantern": {
      const m = getLanternMetrics(design);
      return half === "bottom"
        ? buildLanternPedestalGeometry(design, m)
        : buildLanternChimneyGeometry(design, m);
    }
    case "gauge": {
      const m = getGaugeMetrics(design);
      return half === "bottom"
        ? buildGaugeRearGeometry(design, m)
        : buildGaugeFrontGeometry(design, m);
    }
    case "tray": {
      const m = getTrayMetrics(design);
      return half === "bottom"
        ? buildTrayBottomGeometry(design, m)
        : buildTrayTopGeometry(design, m);
    }
    case "wand": {
      const m = getWandMetrics(design);
      return buildWandHalfGeometry(design, m, half === "bottom" ? "lower" : "upper");
    }
    default: {
      const m = getLanternMetrics(design);
      return buildLanternPedestalGeometry(design, m);
    }
  }
}

/** Builds Astra's exact beveled tapered Gauge vermilion needle in millimeter XY space */
export function createGaugeNeedleGeometry(scale = 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const pts: Array<[number, number]> = [
    [-1.1, -10],
    [-1.8, 0],
    [-0.45, 42],
    [0, 44],
    [0.45, 42],
    [1.8, 0],
    [1.1, -10],
  ];
  pts.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x * scale, y * scale);
    else shape.lineTo(x * scale, y * scale);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.65,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.computeVertexNormals();
  return geo;
}

/** Builds Astra's 96-knurl Lantern brass dimmer collar in millimeter space */
export function createLanternBrassCollarGeometry(
  outerRadiusMm: number,
  heightMm = 4.8,
): THREE.BufferGeometry {
  const knurls = 96;
  const steps = knurls * 3;
  const relief = 0.32;
  const shape = new THREE.Shape();

  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = outerRadiusMm - relief * 0.5 + Math.cos(a * knurls) * (relief * 0.5);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  const innerHole = new THREE.Path();
  innerHole.absarc(0, 0, Math.max(8, outerRadiusMm - 3.6), 0, Math.PI * 2, true);
  shape.holes.push(innerHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1.2, heightMm - 0.6),
    bevelEnabled: true,
    bevelThickness: 0.3,
    bevelSize: 0.25,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const cy = (geo.boundingBox.min.y + geo.boundingBox.max.y) * 0.5;
    geo.translate(0, -cy, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds Astra's 72-segment lathed ceramic espresso mug body with welded seam normals (foot Ø45, rim Ø64, height 57mm, wall 2.6mm) */
export function createEspressoMugBodyGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(21.0, 0),
    new THREE.Vector2(22.2, 0.7),
    new THREE.Vector2(22.9, 2.1),
    new THREE.Vector2(23.4, 4.4),
    new THREE.Vector2(25.8, 16.0),
    new THREE.Vector2(29.2, 36.0),
    new THREE.Vector2(31.5, 50.5),
    new THREE.Vector2(32.0, 55.2),
    new THREE.Vector2(31.6, 56.5),
    new THREE.Vector2(30.9, 57.0),
    new THREE.Vector2(30.0, 57.0),
    new THREE.Vector2(29.3, 56.3),
    new THREE.Vector2(29.0, 54.8),
    new THREE.Vector2(26.6, 36.0),
    new THREE.Vector2(23.2, 16.0),
    new THREE.Vector2(20.4, 5.2),
    new THREE.Vector2(18.5, 3.6),
    new THREE.Vector2(0, 3.6),
  ];
  const radialSegs = 72;
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();

  // Weld/average vertex normals across the theta = 0 and theta = 2π seam so zero vertical crease appears
  const norm = geo.getAttribute("normal");
  const ringLen = pts.length;
  if (norm && norm.count >= (radialSegs + 1) * ringLen) {
    for (let j = 0; j < ringLen; j++) {
      const idx0 = j;
      const idx1 = radialSegs * ringLen + j;
      const nx = norm.getX(idx0) + norm.getX(idx1);
      const ny = norm.getY(idx0) + norm.getY(idx1);
      const nz = norm.getZ(idx0) + norm.getZ(idx1);
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(idx0, nx / len, ny / len, nz / len);
      norm.setXYZ(idx1, nx / len, ny / len, nz / len);
    }
    norm.needsUpdate = true;
  }

  return geo;
}

/** Builds the curved espresso mug handle (3.2mm radius tube) */
export function createEspressoMugHandleGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(29.4, 46.5, 0),
    new THREE.Vector3(39.5, 46.0, 0),
    new THREE.Vector3(44.2, 36.5, 0),
    new THREE.Vector3(41.8, 24.0, 0),
    new THREE.Vector3(34.5, 16.5, 0),
    new THREE.Vector3(25.2, 15.5, 0),
  ]);
  const geo = new THREE.TubeGeometry(curve, 36, 3.2, 16, false);
  geo.computeVertexNormals();
  return geo;
}

/** Helper to create a rounded stadium/lozenge 2D THREE.Shape centered at (0, 0) */
function createLozengeShape(w: number, h: number, radius: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = Math.min(radius, hw - 0.05, hh - 0.05);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.absarc(hw - r, -hh + r, r, -Math.PI * 0.5, 0, false);
  shape.lineTo(hw, hh - r);
  shape.absarc(hw - r, hh - r, r, 0, Math.PI * 0.5, false);
  shape.lineTo(-hw + r, hh);
  shape.absarc(-hw + r, hh - r, r, Math.PI * 0.5, Math.PI, false);
  shape.lineTo(-hw, -hh + r);
  shape.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

/** Samples N evenly distributed boundary points around a rounded stadium/lozenge centered at (0, 0) */
function sampleLozengePerimeter(w: number, h: number, radius: number, segments: number): Array<[number, number]> {
  const shape = createLozengeShape(w, h, radius);
  const spaced = shape.getSpacedPoints(segments);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < segments; i++) {
    out.push([spaced[i].x, spaced[i].y]);
  }
  return out;
}

/** Builds the Wand champagne-aluminum chamfered shroud collar (27.6×17.4mm, R7.4) with twin Ø8.6mm lens bores */
export function createWandOpticalBezelGeometry(): THREE.BufferGeometry {
  const shape = createLozengeShape(27.6, 17.4, 7.4);

  const leftHole = new THREE.Path();
  leftHole.absarc(-6.0, 0, 4.35, 0, Math.PI * 2, true);
  shape.holes.push(leftHole);

  const rightHole = new THREE.Path();
  rightHole.absarc(6.0, 0, 4.35, 0, Math.PI * 2, true);
  shape.holes.push(rightHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.55,
    bevelEnabled: true,
    bevelThickness: 0.38,
    bevelSize: 0.34,
    bevelOffset: -0.34,
    bevelSegments: 3,
    curveSegments: 24,
  });
  // Shift rear seating skirt slightly backward so collar seats flush against the oblique loft plane
  geo.translate(0, 0, -0.35);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the exact rounded smoked-graphite optical bulkhead plate seated strictly inside the champagne bezel */
export function createWandNoseBackingGeometry(): THREE.BufferGeometry {
  const shape = createLozengeShape(26.2, 16.0, 6.7);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.35,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.translate(0, 0, -0.45);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a low-profile curved conformal dark recessed socket well (18.8×11.8mm, R5.4)
 * that conforms directly onto the curved Wand upper spine at `evaluateWandSurfaceY`
 * leaving a razor-tight 0.4mm shadow gap around the 18×11mm trigger with zero floating edges.
 */
export function createWandTriggerSocketGeometry(m: WandMetrics): THREE.BufferGeometry {
  const segs = 64;
  const cx = m.triggerCenter[0];
  const outerPts = sampleLozengePerimeter(18.8, 11.8, 5.4, segs);
  const innerPts = sampleLozengePerimeter(17.7, 10.7, 4.85, segs);

  // Separate rings so the buried skirt & recessed cavity wall never pull normals away from the flush +Y rim
  // 0: outer buried bottom, 1: outer skirt top, 2: flush rim outer, 3: flush rim inner,
  // 4: inner wall top, 5: inner wall bottom, 6: cavity floor outer, + center vertex
  const vertCount = segs * 7 + 1;
  const positions = new Float32Array(vertCount * 3);

  const writeRing = (ringIdx: number, i: number, x: number, y: number, z: number) => {
    const v = (ringIdx * segs + i) * 3;
    positions[v] = x;
    positions[v + 1] = y;
    positions[v + 2] = z;
  };

  for (let i = 0; i < segs; i++) {
    const ox = cx + outerPts[i][0];
    const oz = outerPts[i][1];
    const oySurf = evaluateWandSurfaceY(m, ox, oz, "upper");

    const ix = cx + innerPts[i][0];
    const iz = innerPts[i][1];
    const iySurf = evaluateWandSurfaceY(m, ix, iz, "upper");

    writeRing(0, i, ox, oySurf - 2.4, oz);
    writeRing(1, i, ox, oySurf + 0.14, oz);
    writeRing(2, i, ox, oySurf + 0.14, oz);
    writeRing(3, i, ix, iySurf + 0.1, iz);
    writeRing(4, i, ix, iySurf + 0.1, iz);
    writeRing(5, i, ix, iySurf - 1.5, iz);
    writeRing(6, i, ix, iySurf - 1.5, iz);
  }

  const centerIdx = segs * 7;
  positions[centerIdx * 3] = cx;
  positions[centerIdx * 3 + 1] = evaluateWandSurfaceY(m, cx, 0, "upper") - 1.5;
  positions[centerIdx * 3 + 2] = 0;

  const indices: number[] = [];
  for (const [ringA, ringB] of [[0, 1], [2, 3], [4, 5]] as const) {
    const rowA = ringA * segs;
    const rowB = ringB * segs;
    for (let i = 0; i < segs; i++) {
      const inext = (i + 1) % segs;
      indices.push(rowA + i, rowB + inext, rowA + inext);
      indices.push(rowA + i, rowB + i, rowB + inext);
    }
  }
  const floorRow = segs * 6;
  for (let i = 0; i < segs; i++) {
    const inext = (i + 1) % segs;
    indices.push(floorRow + i, centerIdx, floorRow + inext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single conformal recessed charcoal window pill (24.8×3.6mm, R1.5) wrapped
 * directly onto the curved +Z flank of the Wand (`evaluateWandSurfaceZ`), eliminating
 * any crooked clipping or floating along the tapered side wall.
 */
export function createWandSideLedBezelGeometry(
  m: WandMetrics,
  xCenterCanon = 34,
  yCenterCanon = 2.6,
): THREE.BufferGeometry {
  const nxSegs = 20;
  const nySegs = 6;
  const cx = xCenterCanon * m.xScale;
  const cy = yCenterCanon * m.yScale;
  const halfW = 12.4 * m.xScale;
  const halfH = 1.8 * m.yScale;
  const cornerR = Math.min(halfH * 0.85, 1.45);

  const cols = nxSegs + 1;
  const rows = nySegs + 1;
  const frontCount = cols * rows;

  // Build perimeter list in CCW order around front face grid
  const perim: Array<[number, number]> = [];
  for (let iu = 0; iu < nxSegs; iu++) perim.push([iu, 0]);
  for (let iv = 0; iv < nySegs; iv++) perim.push([nxSegs, iv]);
  for (let iu = nxSegs; iu > 0; iu--) perim.push([iu, nySegs]);
  for (let iv = nySegs; iv > 0; iv--) perim.push([0, iv]);

  // Separate skirt vertex rings so the perpendicular buried wall never distorts front curved normals
  const skirtFrontBase = frontCount;
  const skirtBackBase = frontCount + perim.length;
  const positions = new Float32Array((frontCount + perim.length * 2) * 3);

  const mapGridToPill = (iu: number, iv: number): [number, number] => {
    const u = (iu / nxSegs) * 2 - 1; // -1..1
    const v = (iv / nySegs) * 2 - 1; // -1..1
    const lx = u * halfW;
    const straightX = Math.max(0, halfW - cornerR);
    const excessX = Math.max(0, Math.abs(lx) - straightX);
    const maxYAtX =
      excessX > 0
        ? Math.sqrt(Math.max(0, cornerR * cornerR - excessX * excessX)) + (halfH - cornerR)
        : halfH;
    const ly = v * maxYAtX;
    return [cx + lx, cy + ly];
  };

  for (let iu = 0; iu < cols; iu++) {
    for (let iv = 0; iv < rows; iv++) {
      const idx = iu * rows + iv;
      const [x, y] = mapGridToPill(iu, iv);
      const zSurf = evaluateWandSurfaceZ(m, x, y);
      const isEdge = iu === 0 || iu === nxSegs || iv === 0 || iv === nySegs;
      const zFront = zSurf + (isEdge ? 0.18 : 0.14);

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = zFront;
    }
  }

  for (let p = 0; p < perim.length; p++) {
    const [iu, iv] = perim[p];
    const [x, y] = mapGridToPill(iu, iv);
    const zSurf = evaluateWandSurfaceZ(m, x, y);
    const sfIdx = skirtFrontBase + p;
    positions[sfIdx * 3] = x;
    positions[sfIdx * 3 + 1] = y;
    positions[sfIdx * 3 + 2] = zSurf + 0.18;

    const sbIdx = skirtBackBase + p;
    positions[sbIdx * 3] = x;
    positions[sbIdx * 3 + 1] = y;
    positions[sbIdx * 3 + 2] = zSurf - 1.3;
  }

  const indices: number[] = [];
  // Front curved face (+Z normal, 100% smooth and unpolluted by side wall)
  for (let iu = 0; iu < nxSegs; iu++) {
    for (let iv = 0; iv < nySegs; iv++) {
      const a = iu * rows + iv;
      const b = (iu + 1) * rows + iv;
      const c = (iu + 1) * rows + (iv + 1);
      const d = iu * rows + (iv + 1);
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  // Independent perimeter skirt connecting front rim to buried back edge
  for (let p = 0; p < perim.length; p++) {
    const pn = (p + 1) % perim.length;
    const f0 = skirtFrontBase + p;
    const f1 = skirtFrontBase + pn;
    const b0 = skirtBackBase + p;
    const b1 = skirtBackBase + pn;
    indices.push(f1, f0, b0);
    indices.push(f1, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds the Wand vermilion thumb trigger cap (18×11mm, R5, contoured crown + deep seated skirt) */
export function createWandTriggerGeometry(): THREE.BufferGeometry {
  const shape = createLozengeShape(18, 11, 5);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.85,
    bevelEnabled: true,
    bevelThickness: 0.55,
    bevelSize: 0.52,
    bevelOffset: -0.52,
    bevelSegments: 4,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  // Subtle ergonomic transverse dome contour echoing the Wand spine curvature
  const pos = geo.getAttribute("position");
  const maxY = geo.boundingBox ? geo.boundingBox.max.y - geo.boundingBox.min.y : 3.95;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crownWeight = smoothstep(maxY * 0.45, maxY, y);
    const zNorm = clamp(Math.abs(z) / 5.5, 0, 1);
    pos.setY(i, y - crownWeight * 0.42 * zNorm * zNorm);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}
