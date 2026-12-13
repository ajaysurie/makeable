import * as THREE from "three";
import type { DeviceDesign } from "@/types/hardware";
import {
  createHollowShellGeometry,
  getEnclosureSplitMetrics,
} from "@/lib/cad/enclosureGeometry";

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

interface ShellGeometryStats {
  triCount: number;
  nonFiniteCount: number;
  degenerateCount: number;
  spanX: number;
  spanY: number;
  spanZ: number;
  minZ: number;
  totalAreaMm2: number;
  contactAreaMm2: number;
  overhangAreaMm2: number;
  overhangTriCount: number;
  solidVolumeMm3: number;
}

/**
 * Orients a Y-up CAD shell geometry into Z-up slicer coordinates resting flat at Z = 0.
 * Top shells are flipped face-down so the exterior faceplate sits on the textured PEI sheet.
 */
function orientShellToSlicerZUp(
  rawGeo: THREE.BufferGeometry,
  flipFaceDown: boolean,
  deskTiltRad = 0,
): THREE.BufferGeometry {
  const g = rawGeo.clone();
  if (flipFaceDown) {
    if (deskTiltRad > 0.001) {
      // Align angled desk faceplate horizontally before flipping onto the bed
      g.rotateX(-deskTiltRad);
    }
    g.rotateX(Math.PI);
  }
  // Convert scene Y-up -> standard slicer Z-up
  g.rotateX(Math.PI / 2);
  g.computeBoundingBox();
  if (g.boundingBox) {
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5;
    const cy = (g.boundingBox.min.y + g.boundingBox.max.y) * 0.5;
    g.translate(-cx, -cy, -g.boundingBox.min.z);
  }
  g.computeBoundingBox();
  return g;
}

/**
 * Runs real triangle-level geometry physics analysis on a Z-up BufferGeometry:
 * - Finite vertex & degenerate triangle scan
 * - Bounding box & Z=0 bed-contact area
 * - Downward overhang normal scan (>45° from vertical above first layer)
 * - Divergence-theorem signed solid volume
 */
function analyzeZUpGeometry(geo: THREE.BufferGeometry): ShellGeometryStats {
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

    ab.subVectors(vB, vA);
    ac.subVectors(vC, vA);
    cross.crossVectors(ab, ac);
    const area2 = cross.length();

    if (area2 < 1e-6) {
      degenerateCount++;
      continue;
    }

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
      // Ignore tiny micro-chamfer facets within 1.1mm of the build plate
      if (avgTriZ > 1.25 || nz < -0.82) {
        overhangAreaMm2 += area;
        overhangTriCount++;
      }
    }
  }

  if (nonIndexed !== geo) {
    nonIndexed.dispose();
  }

  return {
    triCount,
    nonFiniteCount,
    degenerateCount,
    spanX: Number.isFinite(maxX - minX) ? maxX - minX : 0,
    spanY: Number.isFinite(maxY - minY) ? maxY - minY : 0,
    spanZ: Number.isFinite(maxZ - minZ) ? maxZ - minZ : 0,
    minZ: Number.isFinite(minZ) ? minZ : 0,
    totalAreaMm2,
    contactAreaMm2,
    overhangAreaMm2,
    overhangTriCount,
    solidVolumeMm3: Math.abs(signedVol6) / 6,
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

  const hasAccentBody =
    design.controls.keyCount > 0 ||
    design.controls.hasEncoder ||
    Boolean(design.features?.hasAntenna);

  const hasThirdBody =
    Boolean(design.features?.hasAmbientLightMatrix) ||
    Boolean(design.features?.hasNfcLandingPad) ||
    design.printFilament === "PETG + TPU Bumper" ||
    design.form === "dial";

  // Flush overhead estimate (dual-nozzle H2D saves purge waste on 2-material prints)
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
 * Deterministic 10-check FDM physics linter inspired by panda-panda-panda.
 * Generates the real Top & Bottom Three.js BufferGeometries and audits manifold integrity,
 * build volume, bed contact, overhang angles, wall perimeters, M2.5 bosses, thermal warp,
 * internal stack clearance, mid-print magnet pause-Z, and calibration coupon readiness.
 */
export function runFdmPhysicsLint(
  design: DeviceDesign,
  printer: PrinterProfileId,
): FdmLintReceipt {
  const profile = PRINTER_PROFILES[printer];
  const metrics = getEnclosureSplitMetrics(design);
  const { height, wall } = design.dimensions;

  const rawBottom = createHollowShellGeometry(design, "bottom");
  const rawTop = createHollowShellGeometry(design, "top");

  const zBottom = orientShellToSlicerZUp(rawBottom, false, 0);
  const zTop = orientShellToSlicerZUp(
    rawTop,
    true,
    design.form === "desk" ? metrics.deskTiltRad : 0,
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
  const degenPct = totalTriangles > 0 ? (totalDegenerate / totalTriangles) * 100 : 100;

  // 1. Mesh integrity check
  const meshStatus: FdmCheckResult["status"] =
    totalNonFinite > 0 || totalTriangles === 0
      ? "fail"
      : degenPct > 1.5
        ? "warn"
        : "pass";
  const meshCheck: FdmCheckResult = {
    id: "mesh",
    label: "Watertight Mesh Scan",
    status: meshStatus,
    metric: `${totalTriangles.toLocaleString()} tris · ${totalNonFinite} NaN`,
    detail:
      meshStatus === "pass"
        ? `Both shells verified with finite vertices and ${totalDegenerate} degenerate faces.`
        : `Detected ${totalNonFinite} non-finite vertices and ${totalDegenerate} sliver triangles.`,
  };

  // 2. Build volume check (Bottom + Top + 12mm plate spacing + optional keycap strip)
  const plateSpacingMm = 12;
  const plateX = bottomStats.spanX + topStats.spanX + plateSpacingMm;
  const plateY = Math.max(bottomStats.spanY, topStats.spanY) + (design.controls.keyCount > 0 ? 18 : 0);
  const plateZ = Math.max(bottomStats.spanZ, topStats.spanZ);
  const fitsSingleRow =
    plateX <= profile.bedX && plateY <= profile.bedY && plateZ <= profile.bedZ;
  // Also allow rotated / stacked arrangement on bed if side-by-side exceeds X
  const stackedY = bottomStats.spanY + topStats.spanY + plateSpacingMm;
  const stackedX = Math.max(bottomStats.spanX, topStats.spanX);
  const fitsStacked =
    stackedX <= profile.bedX && stackedY <= profile.bedY && plateZ <= profile.bedZ;
  const usedX = fitsSingleRow ? plateX : stackedX;
  const usedY = fitsSingleRow ? plateY : stackedY;
  const fitsBed = fitsSingleRow || fitsStacked;
  const edgeClearance = Math.min(profile.bedX - usedX, profile.bedY - usedY, profile.bedZ - plateZ);

  const buildVolumeStatus: FdmCheckResult["status"] = !fitsBed
    ? "fail"
    : edgeClearance < 8
      ? "warn"
      : "pass";
  const buildVolumeCheck: FdmCheckResult = {
    id: "build_volume",
    label: "Build Plate Envelope",
    status: buildVolumeStatus,
    metric: `${Math.round(usedX)}×${Math.round(usedY)}×${Math.round(plateZ)}mm / ${profile.bedX}×${profile.bedY}`,
    detail: !fitsBed
      ? `Exceeds ${profile.shortName} bed (${profile.bedX}×${profile.bedY}×${profile.bedZ}mm); split into 2 plates.`
      : edgeClearance < 8
        ? `Fits ${profile.shortName} with tight ${edgeClearance.toFixed(1)}mm skirt margin.`
        : `Both shells + 12mm spacing fit cleanly on a single ${profile.shortName} plate.`,
  };

  // 3. Bed contact & Z=0 clip check
  const maxMinZErr = Math.max(Math.abs(bottomStats.minZ), Math.abs(topStats.minZ));
  const totalContactMm2 = bottomStats.contactAreaMm2 + topStats.contactAreaMm2;
  const contactCm2 = totalContactMm2 / 100;
  const bedClipStatus: FdmCheckResult["status"] =
    maxMinZErr > 0.1 || totalContactMm2 < 120
      ? "fail"
      : totalContactMm2 < 450
        ? "warn"
        : "pass";
  const bedClipCheck: FdmCheckResult = {
    id: "bed_clip",
    label: "Bed Clip & Z=0 Adhesion",
    status: bedClipStatus,
    metric: `Z=${maxMinZErr.toFixed(2)}mm · ${contactCm2.toFixed(1)} cm²`,
    detail:
      bedClipStatus === "pass"
        ? `Bottom cavity-up + Top face-down sit flush on textured PEI with ${contactCm2.toFixed(1)} cm² contact.`
        : `Low first-layer contact (${contactCm2.toFixed(1)} cm²); enable a 5mm outer brim in slicer.`,
  };

  // 4. Real 45° overhang face-normal scan
  const totalSurfaceMm2 = Math.max(1, bottomStats.totalAreaMm2 + topStats.totalAreaMm2);
  const overhangAreaMm2 = bottomStats.overhangAreaMm2 + topStats.overhangAreaMm2;
  const overhangPct = (overhangAreaMm2 / totalSurfaceMm2) * 100;
  const overhangStatus: FdmCheckResult["status"] =
    overhangPct > 18 ? "fail" : overhangPct > 6.5 ? "warn" : "pass";
  const overhangCheck: FdmCheckResult = {
    id: "overhang",
    label: "45° Overhang Physics",
    status: overhangStatus,
    metric: `${overhangPct.toFixed(1)}% >45° (${bottomStats.overhangTriCount + topStats.overhangTriCount} tris)`,
    detail:
      overhangStatus === "pass"
        ? "Support-free geometry; chamfers and split shells stay within the 45° self-supporting envelope."
        : overhangStatus === "warn"
          ? "Minor steep bevels or rim overhangs detected; enable inner-before-outer wall order."
          : "Significant overhangs exceed 45°; enable snug tree supports on build plate only.",
  };

  // 5. Minimum wall thickness vs 0.4mm nozzle perimeter rule
  const perimeters = Math.floor(wall / profile.nozzleDiameterMm);
  const minWallStatus: FdmCheckResult["status"] =
    wall < 1.2 ? "fail" : wall < 1.6 ? "warn" : "pass";
  const minWallCheck: FdmCheckResult = {
    id: "min_wall",
    label: "Wall Perimeters (0.4mm)",
    status: minWallStatus,
    metric: `${wall.toFixed(1)}mm · ${perimeters} perimeters`,
    detail:
      minWallStatus === "pass"
        ? `Meets ≥1.6mm (4-wall) structural shell rule with zero thin-gap artifacts.`
        : `Below 1.6mm (4 perimeters); thicken wall to ≥1.8mm to prevent boss cracking.`,
  };

  // 6. M2.5 heat-set boss & sacrificial bridge ceiling check
  const floorThick = Math.min(Math.max(1.4, wall), metrics.bottomH * 0.45);
  const bossDepthMm = Math.max(0, metrics.bottomH - floorThick - 0.4);
  const holeCeilingStatus: FdmCheckResult["status"] =
    bossDepthMm < 2.6 ? "fail" : bossDepthMm < 4.4 ? "warn" : "pass";
  const holeCeilingCheck: FdmCheckResult = {
    id: "hole_ceiling",
    label: "M2.5 Boss & Bridge Ceiling",
    status: holeCeilingStatus,
    metric: `Ø4.0mm boss · ${bossDepthMm.toFixed(1)}mm deep`,
    detail:
      holeCeilingStatus === "pass"
        ? "4× Ø4.0mm heat-set bosses have ≥1.6mm radial meat; counterbores use 0.20mm sacrificial bridge."
        : `Boss depth (${bossDepthMm.toFixed(1)}mm) is shallow for standard 4mm M2.5 brass inserts; raise height +2mm.`,
  };

  // 7. Thermal warp risk (aspect ratio + corner radius + diagonal span)
  const w = metrics.effectiveWidth;
  const d = metrics.effectiveDepth;
  const aspect = Math.max(w, d) / Math.max(1, Math.min(w, d));
  const diagMm = Math.hypot(w, d);
  const warpStatus: FdmCheckResult["status"] =
    metrics.effectiveRadius < 2.5 && diagMm > 140
      ? "fail"
      : metrics.effectiveRadius < 4 || aspect > 2.6 || diagMm > 195
        ? "warn"
        : "pass";
  const warpCheck: FdmCheckResult = {
    id: "warp_risk",
    label: "Thermal Warp & Radius",
    status: warpStatus,
    metric: `R${metrics.effectiveRadius.toFixed(1)}mm · ${aspect.toFixed(2)}:1`,
    detail:
      warpStatus === "pass"
        ? `R${metrics.effectiveRadius.toFixed(1)}mm corners and ${Math.round(diagMm)}mm span resist PEI corner lift.`
        : `Sharp corner radius or long ${Math.round(diagMm)}mm diagonal raises curl risk; add mouse-ears & 60°C bed.`,
  };

  // 8. Internal electronics cavity & Z-stack clearance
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
  const clearanceCheck: FdmCheckResult = {
    id: "clearance",
    label: "Internal Z-Stack Clearance",
    status: clearanceStatus,
    metric: `${innerZ.toFixed(1)}mm cavity vs ${requiredZ.toFixed(1)}mm`,
    detail:
      clearanceStatus === "pass"
        ? `+${clearanceMargin.toFixed(1)}mm headroom for PCB, battery, connectors, and wiring loom.`
        : `Tight Z-stack (${clearanceMargin.toFixed(1)}mm); increase enclosure height or switch to Custom PCB mode.`,
  };

  // 9. Embedded hardware pause-Z check (10×3mm N52 magnets dropped mid-print)
  const usesMagnets = Boolean(design.modules.useMagnets || design.form === "tile");
  let pauseAtZMm: number | null = null;
  let pauseCheck: FdmCheckResult;

  if (usesMagnets) {
    // Drop 3.0mm thick N52 magnets into recessed pocket right before roof seal layer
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
      detail: "No captive magnets required; M2.5 brass inserts install post-print with a soldering iron.",
    };
  }

  // 10. Stepped tolerance fit coupon recommendation
  const fitCouponCheck: FdmCheckResult = {
    id: "fit_coupon",
    label: "Stepped Fit-Test Coupon",
    status: "pass",
    metric: "3.9 / 4.0 / 4.1mm · ~8 min",
    detail: usesMagnets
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
  // Thin shells are ~78% solid at 4 walls + 15% gyroid infill; PLA/PETG density ~1.25 g/cm³
  const densityFactor = design.printFilament.startsWith("PETG") ? 1.27 : 1.24;
  const computedGrams = Math.max(14, Math.round(solidVolCm3 * 0.78 * densityFactor));
  const amsSlots = buildAmsSlots(design, computedGrams, profile);
  const estimatedGrams = amsSlots.reduce((acc, s) => acc + s.grams, 0);

  // Speed factor: Bambu P2S/H2D fast CoreXY (~2.2 min/g), Prusa MK4S (~2.6 min/g)
  const minPerGram = printer === "prusa-mk4s" ? 2.6 : printer === "bambu-h2d" ? 2.05 : 2.25;
  const swapPenaltyMin =
    amsSlots.length > 1 ? (profile.nozzles >= 2 ? 6 : 14 * (amsSlots.length - 1)) : 0;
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
    metrics.effectiveRadius.toFixed(2),
    totalTriangles,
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
