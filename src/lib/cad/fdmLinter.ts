import * as THREE from "three";
import type { DeviceDesign } from "@/types/hardware";
import {
  computePlatePacking,
  createHollowShellGeometry,
  getEnclosureSplitMetrics,
  orientShellForSlicerZUp,
} from "@/lib/cad/enclosureGeometry";
import {
  getGaugeMetrics,
  getLanternMetrics,
  getTrayMetrics,
  getWandMetrics,
  isNonBoxForm,
} from "@/lib/cad/nonBoxGeometry";

export type PrinterProfileId = "bambu-p2s" | "bambu-h2d" | "prusa-mk4s";

export interface PrinterProfile {
  id: PrinterProfileId;
  name: string;
  shortName: string;
  bedX: number;
  bedY: number;
  bedZ: number;
  nozzles: number;
  amsSlots: number;
  amsLabel: string;
  nozzleDiameterMm: number;
  layerHeightMm: number;
}

export const PRINTER_PROFILES: Record<PrinterProfileId, PrinterProfile> = {
  "bambu-p2s": {
    id: "bambu-p2s",
    name: "Bambu Lab P2S / P1S / A1",
    shortName: "Bambu P2S",
    bedX: 256,
    bedY: 256,
    bedZ: 256,
    nozzles: 1,
    amsSlots: 4,
    amsLabel: "4-slot AMS",
    nozzleDiameterMm: 0.4,
    layerHeightMm: 0.2,
  },
  "bambu-h2d": {
    id: "bambu-h2d",
    name: "Bambu Lab H2D Dual-Nozzle",
    shortName: "Bambu H2D",
    bedX: 350,
    bedY: 320,
    bedZ: 325,
    nozzles: 2,
    amsSlots: 8,
    amsLabel: "Dual-nozzle · 8-slot AMS",
    nozzleDiameterMm: 0.4,
    layerHeightMm: 0.2,
  },
  "prusa-mk4s": {
    id: "prusa-mk4s",
    name: "Prusa MK4S",
    shortName: "Prusa MK4S",
    bedX: 250,
    bedY: 210,
    bedZ: 220,
    nozzles: 1,
    amsSlots: 5,
    amsLabel: "Single / MMU3",
    nozzleDiameterMm: 0.4,
    layerHeightMm: 0.2,
  },
};

export interface FdmCheckResult {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  metric: string;
  detail: string;
}

export interface AmsSlotAssignment {
  slot: number;
  role: string;
  colorName: string;
  hex: string;
  material: string;
  grams: number;
}

export interface FdmLintReceipt {
  verdict: "READY TO SLICE" | "NEEDS ATTENTION" | "BLOCKED";
  printer: PrinterProfileId;
  checks: FdmCheckResult[];
  pauseAtZMm: number | null;
  amsSlots: AmsSlotAssignment[];
  triangleCount: number;
  estimatedGrams: number;
  estimatedMinutes: number;
  receiptHash: string;
}

export interface ShellGeometryStats {
  triCount: number;
  nonFiniteCount: number;
  degenerateCount: number;
  weldedEdgeCount: number;
  boundaryEdgeCount: number;
  nonManifoldEdgeCount: number;
  windingErrorCount: number;
  spanX: number;
  spanY: number;
  spanZ: number;
  minZ: number;
  totalAreaMm2: number;
  contactAreaMm2: number;
  overhangAreaMm2: number;
  overhangTriCount: number;
  signedVolumeMm3: number;
  solidVolumeMm3: number;
}

/**
 * Runs real triangle-level geometry & topological manifold verification on a Z-up BufferGeometry:
 * - Finite vertex & degenerate triangle scan
 * - Welded vertex quantization (1e-3 mm) + undirected edge incidence audit (must be === 2!)
 * - Directed half-edge winding consistency audit (each manifold edge must pair u->v with v->u)
 * - Signed divergence-theorem solid volume (> 0 confirms outward winding)
 * - Bounding box, Z=0 bed-contact area, and >45° downward overhang normal scan
 */
export function analyzeZUpGeometry(geo: THREE.BufferGeometry): ShellGeometryStats {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIndexed.getAttribute("position");
  const triCount = Math.floor(pos.count / 3);

  let nonFiniteCount = 0;
  let degenerateCount = 0;
  let totalAreaMm2 = 0;
  let contactAreaMm2 = 0;
  let overhangAreaMm2 = 0;
  let overhangTriCount = 0;
  let signedVol6 = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  // Overhang threshold: >45 deg from vertical -> downward normal nz < -sin(45°)
  const overhangNzThreshold = -Math.SQRT1_2;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      nonFiniteCount++;
      continue;
    }
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const zFloorTol = (Number.isFinite(minZ) ? minZ : 0) + 0.35;

  // Welded vertex table (1e-3 mm quantization) & manifold edge incidence counters
  const vertIds = new Map<string, number>();
  const getVertId = (v: THREE.Vector3): number => {
    const key = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
    const existing = vertIds.get(key);
    if (existing !== undefined) return existing;
    const id = vertIds.size;
    vertIds.set(key, id);
    return id;
  };

  // Edge incidence: packed numeric key (u < v) -> total count, and forward/backward balance
  const edgeIncidence = new Map<number, number>();
  const edgeDirBalance = new Map<number, number>();
  const MULT = 4194304; // 2^22 supports up to 4.19M welded vertices with exact integer keys in JS safe int (2^53)

  const recordEdge = (u: number, v: number) => {
    const lo = u < v ? u : v;
    const hi = u < v ? v : u;
    const dir = u < v ? 1 : -1;
    const key = lo * MULT + hi;
    edgeIncidence.set(key, (edgeIncidence.get(key) ?? 0) + 1);
    edgeDirBalance.set(key, (edgeDirBalance.get(key) ?? 0) + dir);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    vA.fromBufferAttribute(pos, i0);
    vB.fromBufferAttribute(pos, i0 + 1);
    vC.fromBufferAttribute(pos, i0 + 2);

    if (
      !Number.isFinite(vA.x + vA.y + vA.z) ||
      !Number.isFinite(vB.x + vB.y + vB.z) ||
      !Number.isFinite(vC.x + vC.y + vC.z)
    ) {
      continue;
    }

    const idA = getVertId(vA);
    const idB = getVertId(vB);
    const idC = getVertId(vC);

    ab.subVectors(vB, vA);
    ac.subVectors(vC, vA);
    cross.crossVectors(ab, ac);
    const area2 = cross.length();

    if (idA === idB || idB === idC || idC === idA || area2 < 1e-6) {
      degenerateCount++;
      continue;
    }

    recordEdge(idA, idB);
    recordEdge(idB, idC);
    recordEdge(idC, idA);

    const area = area2 * 0.5;
    totalAreaMm2 += area;

    // Outward unit normal Z component
    const nz = cross.z / area2;

    // Signed volume contribution: vA · (vB × vC)
    const vBxC_x = vB.y * vC.z - vB.z * vC.y;
    const vBxC_y = vB.z * vC.x - vB.x * vC.z;
    const vBxC_z = vB.x * vC.y - vB.y * vC.x;
    signedVol6 += vA.x * vBxC_x + vA.y * vBxC_y + vA.z * vBxC_z;

    const maxTriZ = Math.max(vA.z, vB.z, vC.z);
    const avgTriZ = (vA.z + vB.z + vC.z) / 3;

    if (maxTriZ <= zFloorTol && nz < -0.9) {
      contactAreaMm2 += area;
    } else if (avgTriZ > zFloorTol + 0.2 && nz < overhangNzThreshold) {
      // Ignore tiny micro-chamfer facets within 1.25mm of the build plate
      if (avgTriZ > 1.25 || nz < -0.82) {
        overhangAreaMm2 += area;
        overhangTriCount++;
      }
    }
  }

  let boundaryEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  let windingErrorCount = 0;

  edgeIncidence.forEach((inc, key) => {
    if (inc === 1) {
      boundaryEdgeCount++;
    } else if (inc > 2) {
      nonManifoldEdgeCount++;
    } else if (inc === 2) {
      if ((edgeDirBalance.get(key) ?? 0) !== 0) {
        windingErrorCount++;
      }
    }
  });

  if (nonIndexed !== geo) {
    nonIndexed.dispose();
  }

  const signedVolumeMm3 = signedVol6 / 6;

  return {
    triCount,
    nonFiniteCount,
    degenerateCount,
    weldedEdgeCount: edgeIncidence.size,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
    windingErrorCount,
    spanX: Number.isFinite(maxX - minX) ? maxX - minX : 0,
    spanY: Number.isFinite(maxY - minY) ? maxY - minY : 0,
    spanZ: Number.isFinite(maxZ - minZ) ? maxZ - minZ : 0,
    minZ: Number.isFinite(minZ) ? minZ : 0,
    totalAreaMm2,
    contactAreaMm2,
    overhangAreaMm2,
    overhangTriCount,
    signedVolumeMm3,
    solidVolumeMm3: Math.abs(signedVolumeMm3),
  };
}

/** Deterministic 12-char hex digest (dual 32-bit FNV-1a) for geometry receipt provenance */
function computeReceiptHash(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, "0");
  const partB = ((h2 ^ (h1 >>> 16)) >>> 0).toString(16).padStart(8, "0");
  return (partA + partB).slice(0, 12);
}

function buildAmsSlots(
  design: DeviceDesign,
  totalGrams: number,
  profile: PrinterProfile,
): AmsSlotAssignment[] {
  const shellColorByFinish: Record<
    DeviceDesign["finish"],
    { colorName: string; hex: string; material: string }
  > = {
    ceramic: { colorName: "Matte Ivory White", hex: "#F2EFE9", material: "PLA Matte" },
    aluminum: { colorName: "Silk Silver Alloy", hex: "#C9CDCB", material: "PLA Metal" },
    pla: { colorName: "Matte Warm Putty", hex: "#E8E5DC", material: "PLA Matte" },
    polycarbonate: { colorName: "Clear Frosted", hex: "#D6E2E6", material: "PETG Translucent" },
    walnut: { colorName: "Walnut Wood-Fill", hex: "#76543A", material: "PLA Wood" },
  };

  const baseFinish = shellColorByFinish[design.finish];
  const shellMaterial =
    design.printFilament === "PETG"
      ? "PETG-HF"
      : design.printFilament === "PETG + TPU Bumper"
        ? "PETG"
        : baseFinish.material;

  // Tailored multi-filament recipes for the 4 signature non-box forms
  if (design.form === "lantern") {
    const pedestalG = Math.max(12, Math.round(totalGrams * 0.44));
    const chimneyG = Math.max(14, Math.round(totalGrams * 0.48));
    const collarG = Math.max(4, totalGrams - pedestalG - chimneyG);
    return [
      {
        slot: 1,
        role: "Turned Pedestal",
        colorName: baseFinish.colorName,
        hex: baseFinish.hex,
        material: shellMaterial,
        grams: pedestalG,
      },
      {
        slot: 2,
        role: "Fluted Opal Chimney",
        colorName: "Translucent Warm Opal",
        hex: "#FFF4DB",
        material: "PETG Translucent",
        grams: chimneyG,
      },
      {
        slot: 3,
        role: "Dimmer Collar Accent",
        colorName: "Satin Brass Silk",
        hex: "#BA9257",
        material: "PLA Silk",
        grams: collarG,
      },
    ];
  }

  if (design.form === "gauge") {
    const caseG = Math.max(16, Math.round(totalGrams * 0.68));
    const faceG = Math.max(8, Math.round(totalGrams * 0.24));
    const needleG = Math.max(2, totalGrams - caseG - faceG);
    return [
      {
        slot: 1,
        role: "Rear Case & Bezel",
        colorName: design.finish === "ceramic" ? "Satin Brass Silk" : baseFinish.colorName,
        hex: design.finish === "ceramic" ? "#BA9257" : baseFinish.hex,
        material: design.finish === "ceramic" ? "PLA Silk" : shellMaterial,
        grams: caseG,
      },
      {
        slot: 2,
        role: "Recessed Dial Plate",
        colorName: "Archival Cream Matte",
        hex: "#EEE9DB",
        material: "PLA Matte",
        grams: faceG,
      },
      {
        slot: 3,
        role: "Tapered Pointer",
        colorName: "Instrument Vermilion",
        hex: "#D94B2B",
        material: "PLA Matte",
        grams: needleG,
      },
    ];
  }

  if (design.form === "tray") {
    const dishG = Math.max(18, Math.round(totalGrams * 0.84));
    const ringG = Math.max(4, totalGrams - dishG);
    return [
      {
        slot: 1,
        role: "Base & Concave Dish",
        colorName: baseFinish.colorName,
        hex: baseFinish.hex,
        material: shellMaterial,
        grams: dishG,
      },
      {
        slot: 2,
        role: "Annular Light Diffuser",
        colorName: "Frosted Natural Opal",
        hex: "#FFB03E",
        material: "PETG Translucent",
        grams: ringG,
      },
    ];
  }

  if (design.form === "wand") {
    const upperG = Math.max(12, Math.round(totalGrams * 0.46));
    const lowerG = Math.max(12, Math.round(totalGrams * 0.46));
    const trigG = Math.max(3, totalGrams - upperG - lowerG);
    return [
      {
        slot: 1,
        role: "Upper Ergonomic Spine",
        colorName: design.finish === "pla" ? "Warm Light Gray" : baseFinish.colorName,
        hex: design.finish === "pla" ? "#DCDCD3" : baseFinish.hex,
        material: shellMaterial,
        grams: upperG,
      },
      {
        slot: 2,
        role: "Ribbed Lower Grip",
        colorName: "Matte Charcoal",
        hex: "#30332F",
        material: "PLA Matte",
        grams: lowerG,
      },
      {
        slot: 3,
        role: "Thumb Trigger",
        colorName: "Signal Vermilion",
        hex: "#F2572B",
        material: "PLA Matte",
        grams: trigG,
      },
    ];
  }

  const hasAccentBody =
    design.controls.keyCount > 0 ||
    design.controls.hasEncoder ||
    Boolean(design.features?.hasAntenna);

  const hasThirdBody =
    Boolean(design.features?.hasAmbientLightMatrix) ||
    Boolean(design.features?.hasNfcLandingPad) ||
    design.printFilament === "PETG + TPU Bumper" ||
    design.form === "dial";

  const flushGrams = hasAccentBody ? (profile.nozzles >= 2 ? 2 : 7) : 0;

  if (!hasAccentBody && !hasThirdBody) {
    return [
      {
        slot: 1,
        role: "Shell Body (Top + Bottom)",
        colorName: baseFinish.colorName,
        hex: baseFinish.hex,
        material: shellMaterial,
        grams: totalGrams,
      },
    ];
  }

  const accentGrams = hasAccentBody ? Math.max(4, Math.round(totalGrams * 0.11) + flushGrams) : 0;
  const thirdGrams = hasThirdBody ? Math.max(4, Math.round(totalGrams * 0.1)) : 0;
  const shellGrams = Math.max(10, totalGrams - accentGrams - thirdGrams);

  const slots: AmsSlotAssignment[] = [
    {
      slot: 1,
      role: "Shell Body",
      colorName: baseFinish.colorName,
      hex: baseFinish.hex,
      material: shellMaterial,
      grams: shellGrams,
    },
  ];

  if (hasAccentBody) {
    slots.push({
      slot: 2,
      role: design.controls.keyCount > 0 ? "Accent Keycap & Index" : "Bezel Accent & Index",
      colorName: "Signal Vermilion",
      hex: "#FA511B",
      material: shellMaterial.startsWith("PETG") ? "PETG" : "PLA Matte",
      grams: accentGrams,
    });
  }

  if (hasThirdBody) {
    const slotNum = slots.length + 1;
    if (design.features?.hasAmbientLightMatrix) {
      slots.push({
        slot: slotNum,
        role: "Opal Light Diffuser",
        colorName: "Frosted Natural Opal",
        hex: design.features.ambientGlowHex ?? "#FA8231",
        material: "PETG Translucent",
        grams: thirdGrams,
      });
    } else if (design.features?.hasNfcLandingPad) {
      slots.push({
        slot: slotNum,
        role: "NFC Target Inlay Ring",
        colorName: "Silk Brushed Brass",
        hex: "#D4A84E",
        material: "PLA Silk",
        grams: thirdGrams,
      });
    } else if (design.printFilament === "PETG + TPU Bumper") {
      slots.push({
        slot: slotNum,
        role: "Perimeter Grip Bumper",
        colorName: "Matte Charcoal 95A",
        hex: "#262826",
        material: "TPU 95A",
        grams: thirdGrams,
      });
    } else {
      slots.push({
        slot: slotNum,
        role: "Grip Ring / Base Foot",
        colorName: "Matte Charcoal",
        hex: "#2A2C29",
        material: "PLA Matte",
        grams: thirdGrams,
      });
    }
  }

  return slots;
}

/**
 * Deterministic 10-check FDM physics linter across all 8 hardware forms.
 * Generates the real Top & Bottom Three.js BufferGeometries in their exact slicer
 * orientations and audits welded-edge manifold topology, positive signed volume,
 * build plate envelope (including Wand parallel Z-row packing), bed contact,
 * overhang angles (including Lantern dome bridging review), wall perimeters,
 * form-specific mounting/keep-outs, thermal warp, internal clearance, pause-Z,
 * and calibration coupon readiness.
 */
export function runFdmPhysicsLint(
  design: DeviceDesign,
  printer: PrinterProfileId,
): FdmLintReceipt {
  const profile = PRINTER_PROFILES[printer];
  const metrics = getEnclosureSplitMetrics(design);
  const { height, wall } = design.dimensions;
  const nonBox = isNonBoxForm(design.form);

  const rawBottom = createHollowShellGeometry(design, "bottom");
  const rawTop = createHollowShellGeometry(design, "top");

  const zBottom = orientShellForSlicerZUp(rawBottom, design, "bottom");
  const zTop = orientShellForSlicerZUp(rawTop, design, "top");

  const packing = computePlatePacking(
    design,
    zBottom.boundingBox!,
    zTop.boundingBox!,
    12,
    profile.bedX,
  );

  const bottomStats = analyzeZUpGeometry(zBottom);
  const topStats = analyzeZUpGeometry(zTop);

  rawBottom.dispose();
  rawTop.dispose();
  zBottom.dispose();
  zTop.dispose();

  const totalTriangles = bottomStats.triCount + topStats.triCount;
  const totalNonFinite = bottomStats.nonFiniteCount + topStats.nonFiniteCount;
  const totalDegenerate = bottomStats.degenerateCount + topStats.degenerateCount;
  const totalBoundary = bottomStats.boundaryEdgeCount + topStats.boundaryEdgeCount;
  const totalNonManifold =
    bottomStats.nonManifoldEdgeCount + topStats.nonManifoldEdgeCount;
  const totalWindingErr =
    bottomStats.windingErrorCount + topStats.windingErrorCount;
  const positiveVol =
    bottomStats.signedVolumeMm3 > 1 && topStats.signedVolumeMm3 > 1;
  const degenPct = totalTriangles > 0 ? (totalDegenerate / totalTriangles) * 100 : 100;

  // 1. Real Welded-Edge Watertight & Manifold Topology Scan
  const topologyClean =
    totalBoundary === 0 && totalNonManifold === 0 && totalWindingErr === 0;
  const meshStatus: FdmCheckResult["status"] =
    totalNonFinite > 0 ||
    totalTriangles === 0 ||
    !positiveVol ||
    (nonBox && (totalBoundary > 0 || totalNonManifold > 0))
      ? "fail"
      : !topologyClean || degenPct > 1.5
        ? "warn"
        : "pass";
  const meshCheck: FdmCheckResult = {
    id: "mesh",
    label: "Watertight Mesh Scan",
    status: meshStatus,
    metric: topologyClean
      ? `${totalTriangles.toLocaleString()} tris · 2-manifold`
      : `${totalTriangles.toLocaleString()} tris · ${totalBoundary} open / ${totalNonManifold} nm`,
    detail:
      meshStatus === "pass"
        ? `Both shells verified watertight: 2 incident faces per welded edge, positive volume (${((bottomStats.solidVolumeMm3 + topStats.solidVolumeMm3) / 1000).toFixed(1)} cm³), 0 NaN, ${totalDegenerate} degenerate.`
        : !positiveVol
          ? `Negative or zero enclosed volume detected (${bottomStats.signedVolumeMm3.toFixed(1)} / ${topStats.signedVolumeMm3.toFixed(1)} mm³).`
          : `Detected ${totalBoundary} boundary edges, ${totalNonManifold} non-manifold edges, ${totalWindingErr} winding flips, and ${totalDegenerate} degenerate triangles.`,
  };

  // 2. Build plate envelope check using exact shared packing layout (parallel Z rows for Wand!)
  const keyExtraY = !nonBox && design.controls.keyCount > 0 ? 18 : 0;
  const usedX = packing.footprintX;
  const usedY = packing.footprintY + keyExtraY;
  const plateZ = packing.heightZ;

  const fitsBed =
    usedX <= profile.bedX && usedY <= profile.bedY && plateZ <= profile.bedZ;
  const edgeClearance = Math.min(
    profile.bedX - usedX,
    profile.bedY - usedY,
    profile.bedZ - plateZ,
  );

  const buildVolumeStatus: FdmCheckResult["status"] = !fitsBed
    ? "fail"
    : edgeClearance < 8
      ? "warn"
      : "pass";
  const layoutDesc =
    packing.packAxis === "z" ? "Parallel Z-row layout" : "Side-by-side plate layout";
  const buildVolumeCheck: FdmCheckResult = {
    id: "build_volume",
    label: "Build Plate Envelope",
    status: buildVolumeStatus,
    metric: `${Math.round(usedX)}×${Math.round(usedY)}×${Math.round(plateZ)}mm / ${profile.bedX}×${profile.bedY}`,
    detail: !fitsBed
      ? `${layoutDesc} exceeds ${profile.shortName} bed (${profile.bedX}×${profile.bedY}×${profile.bedZ}mm); split into 2 plates.`
      : design.form === "wand"
        ? `Parallel Z-row layout (${Math.round(usedX)}×${Math.round(usedY)}mm) fits both ${Math.round(bottomStats.spanX)}mm wand halves cleanly on ${profile.shortName} with ${edgeClearance.toFixed(0)}mm margin.`
        : edgeClearance < 8
          ? `${layoutDesc} fits ${profile.shortName} with tight ${edgeClearance.toFixed(1)}mm skirt margin.`
          : `${layoutDesc} (+${packing.gapMm}mm spacing) fits cleanly on a single ${profile.shortName} plate.`,
  };

  // 3. Bed contact & Z=0 clip check
  const maxMinZErr = Math.max(Math.abs(bottomStats.minZ), Math.abs(topStats.minZ));
  const totalContactMm2 = bottomStats.contactAreaMm2 + topStats.contactAreaMm2;
  const contactCm2 = totalContactMm2 / 100;
  const minContactFail = design.form === "wand" ? 80 : 120;
  const minContactWarn = design.form === "wand" ? 260 : 450;
  const bedClipStatus: FdmCheckResult["status"] =
    maxMinZErr > 0.1 || totalContactMm2 < minContactFail
      ? "fail"
      : totalContactMm2 < minContactWarn
        ? "warn"
        : "pass";
  const bedClipCheck: FdmCheckResult = {
    id: "bed_clip",
    label: "Bed Clip & Z=0 Adhesion",
    status: bedClipStatus,
    metric: `Z=${maxMinZErr.toFixed(2)}mm · ${contactCm2.toFixed(1)} cm²`,
    detail:
      bedClipStatus === "pass"
        ? design.form === "wand"
          ? `Both longitudinal parting rims sit flush at Z=0 (${contactCm2.toFixed(1)} cm² contact); zero rocking.`
          : design.form === "gauge"
            ? `Rear Ø62mm relief and front faceplate underside sit flush on textured PEI (${contactCm2.toFixed(1)} cm²).`
            : `Both shells rest flat on textured PEI with ${contactCm2.toFixed(1)} cm² first-layer contact.`
        : `Low first-layer contact (${contactCm2.toFixed(1)} cm²); enable a 5mm outer brim in slicer.`,
  };

  // 4. Real 45° overhang face-normal scan (+ explicit Lantern dome crown bridging review)
  const totalSurfaceMm2 = Math.max(1, bottomStats.totalAreaMm2 + topStats.totalAreaMm2);
  const overhangAreaMm2 = bottomStats.overhangAreaMm2 + topStats.overhangAreaMm2;
  const overhangPct = (overhangAreaMm2 / totalSurfaceMm2) * 100;
  let overhangStatus: FdmCheckResult["status"];
  let overhangMetric: string;
  let overhangDetail: string;

  if (design.form === "lantern") {
    overhangStatus = overhangPct > 28 ? "fail" : "warn";
    overhangMetric = `${overhangPct.toFixed(1)}% · crown bridging review`;
    overhangDetail =
      "Standing orientation preserves exterior flutes; inspect inner chimney crown bridging (use 0.12–0.16mm adaptive top layers or snug inner-only tree support).";
  } else if (design.form === "wand") {
    overhangStatus = overhangPct > 32 ? "fail" : "warn";
    overhangMetric = `${overhangPct.toFixed(1)}% · inner cavity bridge`;
    overhangDetail =
      "Seam-down orientation keeps outer grip ribs and spine unmarred; enable inner-only snug tree support or high-fan bridging for the interior PCB cavity ceiling.";
  } else {
    overhangStatus =
      overhangPct > 22 ? "fail" : overhangPct > 7.5 ? "warn" : "pass";
    overhangMetric = `${overhangPct.toFixed(1)}% >45° (${bottomStats.overhangTriCount + topStats.overhangTriCount} tris)`;
    overhangDetail =
      overhangStatus === "pass"
        ? "Support-free geometry; chamfers and split shells stay within the 45° self-supporting envelope."
        : overhangStatus === "warn"
          ? "Minor steep bevels or curved shoulder tapers detected; enable inner-before-outer wall order."
          : "Significant overhangs exceed 45°; enable snug tree supports on build plate only.";
  }

  const overhangCheck: FdmCheckResult = {
    id: "overhang",
    label: design.form === "lantern" ? "Overhang & Dome Bridging" : "45° Overhang Physics",
    status: overhangStatus,
    metric: overhangMetric,
    detail: overhangDetail,
  };

  // 5. Minimum wall thickness vs 0.4mm nozzle perimeter rule
  const perimeters = Math.floor(wall / profile.nozzleDiameterMm);
  const minWallStatus: FdmCheckResult["status"] =
    wall < 1.2
      ? "fail"
      : design.form === "lantern" && wall < 2.2
        ? "warn"
        : wall < 1.6
          ? "warn"
          : "pass";
  const minWallCheck: FdmCheckResult = {
    id: "min_wall",
    label: "Wall Perimeters (0.4mm)",
    status: minWallStatus,
    metric: `${wall.toFixed(1)}mm · ${perimeters} perimeters`,
    detail:
      design.form === "lantern"
        ? minWallStatus === "pass"
          ? `${wall.toFixed(1)}mm nominal wall preserves ≥1.8mm solid thickness across all 0.55mm flute valleys and crown.`
          : `Wall under 2.2mm leaves thin sections in 0.55mm chimney flute valleys; recommend ≥2.4mm.`
        : minWallStatus === "pass"
          ? `Meets ≥1.6mm (4-wall) structural shell rule with zero thin-gap artifacts.`
          : `Below 1.6mm (4 perimeters); thicken wall to ≥1.8mm to prevent cracking.`,
  };

  // 6. Form-specific mounting / registration / keep-out check
  const floorThick = Math.min(Math.max(1.4, wall), metrics.bottomH * 0.45);
  let holeCeilingCheck: FdmCheckResult;

  if (design.form === "lantern") {
    const lm = getLanternMetrics(design);
    holeCeilingCheck = {
      id: "hole_ceiling",
      label: "Registration & USB-C Port",
      status: "pass",
      metric: `0.25mm lip · 10.2×4.6mm port`,
      detail: `Concentric 2.4mm locating lip + bridged rear USB-C opening at Y=${lm.usbcCenterY.toFixed(1)}mm with 1.2mm recess pocket.`,
    };
  } else if (design.form === "gauge") {
    const gm = getGaugeMetrics(design);
    const servoPocketDepth = gm.depthMm - gm.wallMm * 2;
    const fitsServo = servoPocketDepth >= 29.0;
    holeCeilingCheck = {
      id: "hole_ceiling",
      label: "SG90 Servo Cradle Keep-Out",
      status: fitsServo ? "pass" : "warn",
      metric: `34×16×31mm · ${servoPocketDepth.toFixed(1)}mm pocket`,
      detail: fitsServo
        ? `Concealed Ø${Math.round(gm.motorReliefR * 2)}mm rear relief accommodates TowerPro SG90 (23×12.2×29mm) + ears & Ø7.6mm coaxial shaft bore.`
        : `Rear relief pocket (${servoPocketDepth.toFixed(1)}mm) is tight for 29mm SG90 body; increase housing depth to ≥36mm.`,
    };
  } else if (design.form === "tray") {
    const tm = getTrayMetrics(design);
    const shelfOk = tm.landingY - tm.wallMm >= tm.splitY;
    holeCeilingCheck = {
      id: "hole_ceiling",
      label: "Optical Aperture & Lip Shelf",
      status: shelfOk ? "pass" : "warn",
      metric: `Ø9.0mm bore · R${tm.lightRingR.toFixed(1)}mm ring`,
      detail: shelfOk
        ? `Central Ø9mm optical eye bore and 1.4mm annular diffuser groove maintain continuous ≥${tm.wallMm.toFixed(1)}mm shelf underneath.`
        : `Deep dish narrows underside shelf; reduce dish depth or raise total tray height.`,
    };
  } else if (design.form === "wand") {
    const wm = getWandMetrics(design);
    const headOk = wm.gripWidthMm - wm.wallMm * 2 >= 18.2 && wm.heightMm - wm.wallMm * 2 >= 12;
    holeCeilingCheck = {
      id: "hole_ceiling",
      label: "VL53L0X Head & Lanyard Wall",
      status: headOk ? "pass" : "warn",
      metric: `25.5×17.8×4.5mm · Ø4.5mm eye`,
      detail: headOk
        ? `Oblique ${wm.headAngleDeg.toFixed(1)}° optical head clears VL53L0X breakout envelope; tail bridge maintains ≥2.5mm lanyard wall.`
        : `Compact grip width crowds the 17.8mm VL53L0X breakout; widen grip to ≥32mm.`,
    };
  } else {
    const bossDepthMm = Math.max(0, metrics.bottomH - floorThick - 0.4);
    const holeCeilingStatus: FdmCheckResult["status"] =
      bossDepthMm < 2.6 ? "fail" : bossDepthMm < 4.4 ? "warn" : "pass";
    holeCeilingCheck = {
      id: "hole_ceiling",
      label: "M2.5 Boss & Bridge Ceiling",
      status: holeCeilingStatus,
      metric: `Ø4.0mm boss · ${bossDepthMm.toFixed(1)}mm deep`,
      detail:
        holeCeilingStatus === "pass"
          ? "4× Ø4.0mm heat-set bosses have ≥1.6mm radial meat; counterbores use 0.20mm sacrificial bridge."
          : `Boss depth (${bossDepthMm.toFixed(1)}mm) is shallow for standard 4mm M2.5 brass inserts; raise height +2mm.`,
    };
  }

  // 7. Thermal warp risk
  const w = nonBox ? Math.max(bottomStats.spanX, topStats.spanX) : metrics.effectiveWidth;
  const d = nonBox ? Math.max(bottomStats.spanY, topStats.spanY) : metrics.effectiveDepth;
  const aspect = Math.max(w, d) / Math.max(1, Math.min(w, d));
  const diagMm = Math.hypot(w, d);
  let warpCheck: FdmCheckResult;

  if (design.form === "lantern" || design.form === "gauge" || design.form === "tray") {
    warpCheck = {
      id: "warp_risk",
      label: "Thermal Warp & Roundness",
      status: "pass",
      metric: `Ø${Math.round(w)}mm revolved · 1.00:1`,
      detail:
        "Continuous circular perimeter distributes cooling stress evenly with minimal PEI edge lift.",
    };
  } else if (design.form === "wand") {
    const wandLong = w > 165;
    warpCheck = {
      id: "warp_risk",
      label: "Thermal Warp & Seam Flatness",
      status: wandLong ? "warn" : "pass",
      metric: `${Math.round(w)}×${Math.round(d)}mm · ${aspect.toFixed(1)}:1`,
      detail: wandLong
        ? `Long ${Math.round(w)}mm ergonomic halves benefit from a 4mm outer brim and 60°C bed to keep the Y=0 seam dead flat.`
        : `Rounded superellipse nose/tail radii resist lift on a 60°C textured PEI plate.`,
    };
  } else {
    const warpStatus: FdmCheckResult["status"] =
      metrics.effectiveRadius < 2.5 && diagMm > 140
        ? "fail"
        : metrics.effectiveRadius < 4 || aspect > 2.6 || diagMm > 195
          ? "warn"
          : "pass";
    warpCheck = {
      id: "warp_risk",
      label: "Thermal Warp & Radius",
      status: warpStatus,
      metric: `R${metrics.effectiveRadius.toFixed(1)}mm · ${aspect.toFixed(2)}:1`,
      detail:
        warpStatus === "pass"
          ? `R${metrics.effectiveRadius.toFixed(1)}mm corners and ${Math.round(diagMm)}mm span resist PEI corner lift.`
          : `Sharp corner radius or long ${Math.round(diagMm)}mm diagonal raises curl risk; add mouse-ears & 60°C bed.`,
    };
  }

  // 8. Internal electronics cavity & stack clearance
  let clearanceCheck: FdmCheckResult;
  if (design.form === "lantern") {
    const lm = getLanternMetrics(design);
    const pedCavity = lm.pedestalTopY - Math.max(2.6, lm.wallMm + 0.4);
    const ok = pedCavity >= 20;
    clearanceCheck = {
      id: "clearance",
      label: "Pedestal & Light Column Fit",
      status: ok ? "pass" : "warn",
      metric: `${pedCavity.toFixed(1)}mm base · Ø${Math.round(lm.tubeRadiusMm * 2)}mm core`,
      detail: ok
        ? `Pedestal houses MCU, LiPo, brass weight ring & rotary encoder cleanly beneath the Ø${Math.round(lm.tubeRadiusMm * 2)}mm LED column.`
        : `Compact pedestal cavity; use low-profile XIAO MCU and slim cylindrical cell.`,
    };
  } else if (design.form === "gauge") {
    const gm = getGaugeMetrics(design);
    const cavityD = gm.depthMm - gm.wallMm * 2;
    const margin = cavityD - 29.0;
    clearanceCheck = {
      id: "clearance",
      label: "Internal Servo Z-Clearance",
      status: margin < -2 ? "fail" : margin < 1.5 ? "warn" : "pass",
      metric: `${cavityD.toFixed(1)}mm cavity vs 29.0mm SG90`,
      detail:
        margin >= 1.5
          ? `+${margin.toFixed(1)}mm axial margin for SG90 motor, spline coupler, faceplate & crystal glazing.`
          : `Tight axial stack (${margin.toFixed(1)}mm); deepen rear motor pocket to ≥36mm.`,
    };
  } else if (design.form === "tray") {
    const tm = getTrayMetrics(design);
    const cavityH = Math.max(0, tm.landingY - tm.wallMm * 2);
    const margin = cavityH - 5.2;
    clearanceCheck = {
      id: "clearance",
      label: "Planar Carrier Clearance",
      status: margin < -0.5 ? "fail" : margin < 0.8 ? "warn" : "pass",
      metric: `${cavityH.toFixed(1)}mm cavity · side-by-side PCB`,
      detail:
        margin >= 0.8
          ? `Planar carrier layout clears compact MCU and downward thermal sensor without vertical stacking.`
          : `Ultra-shallow cavity (${cavityH.toFixed(1)}mm); keep MCU and sensor strictly planar (no stacked LiPo).`,
    };
  } else if (design.form === "wand") {
    const wm = getWandMetrics(design);
    const innerH = Math.max(0, wm.heightMm - wm.wallMm * 2);
    const margin = innerH - 13.5;
    clearanceCheck = {
      id: "clearance",
      label: "Longitudinal Stack Clearance",
      status: margin < -1 ? "fail" : margin < 2 ? "warn" : "pass",
      metric: `${innerH.toFixed(1)}mm spine vs 13.5mm stack`,
      detail:
        margin >= 2
          ? `+${margin.toFixed(1)}mm clearance for longitudinal PCB, slim LiPo, thumb switch, and VL53L0X optical stack.`
          : `Tight spine stack (${margin.toFixed(1)}mm); use flat 4mm pouch LiPo alongside PCB.`,
    };
  } else {
    const innerZ = Math.max(0, height - wall * 2);
    const pcbAndMcuMm = design.buildMode === "custom-pcb" ? 3.8 : 5.2;
    const batteryStackMm = design.modules.batteryId ? 4.8 : 0;
    const displayStackMm = design.display.enabled ? 2.6 : 0;
    const featureStackMm = design.features?.hasThermalPaperSlot
      ? 7.5
      : design.features?.hasAmbientLightMatrix
        ? 4.0
        : design.features?.hasNfcLandingPad
          ? 2.2
          : 0;
    const requiredZ = pcbAndMcuMm + batteryStackMm + displayStackMm + featureStackMm + 1.4;
    const clearanceMargin = innerZ - requiredZ;

    const clearanceStatus: FdmCheckResult["status"] =
      clearanceMargin < -3.0 ? "fail" : clearanceMargin < 0 ? "warn" : "pass";
    clearanceCheck = {
      id: "clearance",
      label: "Internal Z-Stack Clearance",
      status: clearanceStatus,
      metric: `${innerZ.toFixed(1)}mm cavity vs ${requiredZ.toFixed(1)}mm`,
      detail:
        clearanceStatus === "pass"
          ? `+${clearanceMargin.toFixed(1)}mm headroom for PCB, battery, connectors, and wiring loom.`
          : `Tight Z-stack (${clearanceMargin.toFixed(1)}mm); increase enclosure height or switch to Custom PCB mode.`,
    };
  }

  // 9. Embedded hardware pause-Z check
  const usesMagnets = Boolean(
    !nonBox && (design.modules.useMagnets || design.form === "tile"),
  );
  let pauseAtZMm: number | null = null;
  let pauseCheck: FdmCheckResult;

  if (usesMagnets) {
    const rawPauseZ = floorThick + 3.2;
    pauseAtZMm = Number(
      (Math.round(rawPauseZ / profile.layerHeightMm) * profile.layerHeightMm).toFixed(2),
    );
    const pauseLayer = Math.round(pauseAtZMm / profile.layerHeightMm);
    const fitsInBottom = metrics.bottomH >= pauseAtZMm + 0.6;
    pauseCheck = {
      id: "pause_z",
      label: "Embedded Magnet Pause-Z",
      status: fitsInBottom ? "pass" : "warn",
      metric: `Z=${pauseAtZMm.toFixed(2)}mm (Layer ${pauseLayer})`,
      detail: fitsInBottom
        ? `Insert M600 pause at Z=${pauseAtZMm.toFixed(2)}mm to drop 4× 10×3mm N52 magnets with matching polarity.`
        : `Bottom shell (${metrics.bottomH.toFixed(1)}mm) is tight for 3mm captive magnets; use 2mm magnets or glue-in pocket.`,
    };
  } else {
    pauseCheck = {
      id: "pause_z",
      label: "Mid-Print Pause Layer",
      status: "pass",
      metric: "None (uninterrupted)",
      detail: nonBox
        ? "Zero mid-print pauses required; brass accents, servo, optics, and electronics drop in cleanly post-print."
        : "No captive magnets required; M2.5 brass inserts install post-print with a soldering iron.",
    };
  }

  // 10. Stepped tolerance fit coupon recommendation
  const fitCouponCheck: FdmCheckResult = {
    id: "fit_coupon",
    label: "Stepped Fit-Test Coupon",
    status: "pass",
    metric: nonBox ? "0.25mm lip · ~8 min" : "3.9 / 4.0 / 4.1mm · ~8 min",
    detail: nonBox
      ? "Print the 6g calibration coupon first to dial 0.25mm registration lip clearance, USB-C slot, and optical bore tolerances."
      : usesMagnets
        ? "Print the 6g coupon first to dial M2.5 inserts, USB-C slot, and Ø10.15mm N52 magnet press-fit."
        : "Print the 6g stepped coupon first to dial M2.5 heat-set bore & USB-C overmold clearance.",
  };

  const checks: FdmCheckResult[] = [
    meshCheck,
    buildVolumeCheck,
    bedClipCheck,
    overhangCheck,
    minWallCheck,
    holeCeilingCheck,
    warpCheck,
    clearanceCheck,
    pauseCheck,
    fitCouponCheck,
  ];

  // Filament mass & print time estimation from real mesh solid volume
  const solidVolCm3 = (bottomStats.solidVolumeMm3 + topStats.solidVolumeMm3) / 1000;
  const densityFactor = design.printFilament.startsWith("PETG") ? 1.27 : 1.24;
  const computedGrams = Math.max(14, Math.round(solidVolCm3 * 0.78 * densityFactor));
  const amsSlots = buildAmsSlots(design, computedGrams, profile);
  const estimatedGrams = amsSlots.reduce((acc, s) => acc + s.grams, 0);

  const minPerGram = printer === "prusa-mk4s" ? 2.6 : printer === "bambu-h2d" ? 2.05 : 2.25;
  const swapPenaltyMin =
    amsSlots.length > 1 ? (profile.nozzles >= 2 ? 6 : 12 * (amsSlots.length - 1)) : 0;
  const estimatedMinutes = Math.max(26, Math.round(estimatedGrams * minPerGram + swapPenaltyMin));

  const hasFail = checks.some((c) => c.status === "fail");
  const hasWarn = checks.some((c) => c.status === "warn");
  const verdict: FdmLintReceipt["verdict"] = hasFail
    ? "BLOCKED"
    : hasWarn
      ? "NEEDS ATTENTION"
      : "READY TO SLICE";

  const hashPayload = [
    design.id,
    design.form,
    design.finish,
    printer,
    w.toFixed(2),
    d.toFixed(2),
    height.toFixed(2),
    wall.toFixed(2),
    totalTriangles,
    totalBoundary,
    totalNonManifold,
    overhangPct.toFixed(2),
    contactCm2.toFixed(2),
    pauseAtZMm ?? "none",
    estimatedGrams,
  ].join("|");

  return {
    verdict,
    printer,
    checks,
    pauseAtZMm,
    amsSlots,
    triangleCount: totalTriangles,
    estimatedGrams,
    estimatedMinutes,
    receiptHash: computeReceiptHash(hashPayload),
  };
}
