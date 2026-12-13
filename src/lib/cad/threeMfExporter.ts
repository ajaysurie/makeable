import * as THREE from "three";
import type { DeviceDesign } from "@/types/hardware";
import {
  computePlatePacking,
  createHollowShellGeometry,
  createRoundedRectShape,
  getEnclosureSplitMetrics,
  orientShellForSlicerZUp,
} from "@/lib/cad/enclosureGeometry";
import { isNonBoxForm } from "@/lib/cad/nonBoxGeometry";

/* ============================================================================
 * ZERO-DEPENDENCY PURE TYPESCRIPT ZIP BUILDER (STORE / METHOD 0 + IEEE CRC32)
 * Produces 100% spec-compliant ZIP archives readable by Bambu Studio,
 * OrcaSlicer, PrusaSlicer, macOS Finder, and standard unzip tools.
 * ========================================================================== */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  path: string;
  content: string | Uint8Array;
}

function buildUncompressedZip(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();

  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes =
      typeof entry.content === "string"
        ? encoder.encode(entry.content)
        : entry.content;
    return {
      nameBytes,
      dataBytes,
      crc: crc32(dataBytes),
      localOffset: 0,
    };
  });

  // Compute total byte size
  let localSectionSize = 0;
  let centralDirSize = 0;
  for (const item of prepared) {
    item.localOffset = localSectionSize;
    localSectionSize += 30 + item.nameBytes.length + item.dataBytes.length;
    centralDirSize += 46 + item.nameBytes.length;
  }

  const eocdSize = 22;
  const totalSize = localSectionSize + centralDirSize + eocdSize;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // Valid DOS timestamp (2025-01-01 00:00:00)
  const dosTime = 0x0000;
  const dosDate = 0x5a21;

  // 1. Write Local File Headers + Uncompressed File Data
  let offset = 0;
  for (const item of prepared) {
    view.setUint32(offset, 0x04034b50, true); // Local header signature
    view.setUint16(offset + 4, 20, true); // Version needed (2.0)
    view.setUint16(offset + 6, 0, true); // Flags
    view.setUint16(offset + 8, 0, true); // Compression: 0 (STORE)
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, item.crc, true);
    view.setUint32(offset + 18, item.dataBytes.length, true); // Compressed size
    view.setUint32(offset + 22, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(offset + 26, item.nameBytes.length, true); // Filename len
    view.setUint16(offset + 28, 0, true); // Extra field len
    offset += 30;

    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;

    out.set(item.dataBytes, offset);
    offset += item.dataBytes.length;
  }

  // 2. Write Central Directory Headers
  const centralDirOffset = offset;
  for (const item of prepared) {
    view.setUint32(offset, 0x02014b50, true); // Central dir signature
    view.setUint16(offset + 4, 20, true); // Version made by
    view.setUint16(offset + 6, 20, true); // Version needed
    view.setUint16(offset + 8, 0, true); // Flags
    view.setUint16(offset + 10, 0, true); // Compression: 0 (STORE)
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, item.crc, true);
    view.setUint32(offset + 20, item.dataBytes.length, true);
    view.setUint32(offset + 24, item.dataBytes.length, true);
    view.setUint16(offset + 28, item.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true); // Extra len
    view.setUint16(offset + 32, 0, true); // Comment len
    view.setUint16(offset + 34, 0, true); // Disk number start
    view.setUint16(offset + 36, 0, true); // Internal attrs
    view.setUint32(offset + 38, 0, true); // External attrs
    view.setUint32(offset + 42, item.localOffset, true);
    offset += 46;

    out.set(item.nameBytes, offset);
    offset += item.nameBytes.length;
  }

  // 3. End of Central Directory Record (EOCD)
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true); // Disk number
  view.setUint16(offset + 6, 0, true); // Start disk
  view.setUint16(offset + 8, prepared.length, true); // Entries on disk
  view.setUint16(offset + 10, prepared.length, true); // Total entries
  view.setUint32(offset + 12, centralDirSize, true);
  view.setUint32(offset + 16, centralDirOffset, true);
  view.setUint16(offset + 20, 0, true); // Comment len

  return out;
}

/* ============================================================================
 * 3MF MESH SERIALIZATION & MULTI-BODY BAMBU / ORCASLICER PACKER
 * ========================================================================== */

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Builds a crisp beveled accent keycap geometry already oriented Z-up flat at Z = 0 */
function createAccentKeycapZUpGeometry(design: DeviceDesign): THREE.BufferGeometry {
  const keyW = design.controls.keyCount === 1 ? 15.5 : 11.4;
  const keyD = design.controls.keyCount === 1 ? 12.2 : 11.4;
  const keyH = 4.6;
  const shape = createRoundedRectShape(keyW, keyD, Math.min(2.2, keyW * 0.2));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1.2, keyH - 1.1),
    bevelEnabled: true,
    bevelThickness: 0.55,
    bevelSize: 0.55,
    bevelOffset: -0.55,
    bevelSegments: 3,
    curveSegments: 12,
  });

  // ExtrudeGeometry already extrudes along +Z; center X/Y and seat Z=0
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const cx = (geo.boundingBox.min.x + geo.boundingBox.max.x) * 0.5;
    const cy = (geo.boundingBox.min.y + geo.boundingBox.max.y) * 0.5;
    geo.translate(-cx, -cy, -geo.boundingBox.min.z);
  }
  geo.computeBoundingBox();
  return geo;
}

/**
 * Converts a Three.js BufferGeometry into indexed 3MF XML `<mesh>` markup with
 * quantized vertex deduplication for compact, manifold-clean slicer import.
 */
function serializeGeometryToThreeMfMeshXml(geo: THREE.BufferGeometry): string {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIndexed.getAttribute("position");
  const triCount = Math.floor(pos.count / 3);

  const vertMap = new Map<string, number>();
  const vertXml: string[] = [];
  const triXml: string[] = [];

  const getOrAddVertex = (x: number, y: number, z: number): number => {
    const qx = Math.round(x * 1000);
    const qy = Math.round(y * 1000);
    const qz = Math.round(z * 1000);
    const key = `${qx},${qy},${qz}`;
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = vertMap.size;
    vertMap.set(key, idx);
    vertXml.push(
      `          <vertex x="${(qx / 1000).toFixed(3)}" y="${(qy / 1000).toFixed(3)}" z="${(qz / 1000).toFixed(3)}" />`,
    );
    return idx;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const v1 = getOrAddVertex(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
    const v2 = getOrAddVertex(pos.getX(i0 + 1), pos.getY(i0 + 1), pos.getZ(i0 + 1));
    const v3 = getOrAddVertex(pos.getX(i0 + 2), pos.getY(i0 + 2), pos.getZ(i0 + 2));
    if (v1 === v2 || v2 === v3 || v3 === v1) continue;
    triXml.push(`          <triangle v1="${v1}" v2="${v2}" v3="${v3}" />`);
  }

  if (nonIndexed !== geo) {
    nonIndexed.dispose();
  }

  return [
    "      <mesh>",
    "        <vertices>",
    ...vertXml,
    "        </vertices>",
    "        <triangles>",
    ...triXml,
    "        </triangles>",
    "      </mesh>",
  ].join("\n");
}

function getShellHexForFinish(finish: DeviceDesign["finish"]): string {
  switch (finish) {
    case "ceramic":
      return "#F2EFE9";
    case "aluminum":
      return "#C9CDCB";
    case "pla":
      return "#E8E5DC";
    case "polycarbonate":
      return "#D6E2E6";
    case "walnut":
      return "#76543A";
  }
}

/**
 * Exports a 100% valid Bambu Studio / OrcaSlicer `.3mf` multi-body archive using
 * the shared form-aware print orientations and real oriented bounding-box packing:
 * - Standard forms: Bottom & Top laid side-by-side (or auto-stacked when >250mm wide)
 * - Wand: Two longitudinal halves arranged in parallel Y rows (~148×86mm) so they
 *   fit comfortably inside a 256×256mm Bambu build plate!
 * - Optional Accent_Keycap body when tactile keys are present on box forms.
 */
export function exportBambuThreeMfBlob(design: DeviceDesign): Blob {
  const metrics = getEnclosureSplitMetrics(design);
  const rawBottom = createHollowShellGeometry(design, "bottom");
  const rawTop = createHollowShellGeometry(design, "top");

  const bottomGeo = orientShellForSlicerZUp(rawBottom, design, "bottom");
  const topGeo = orientShellForSlicerZUp(rawTop, design, "top");
  rawBottom.dispose();
  rawTop.dispose();

  const bottomBox = bottomGeo.boundingBox!;
  const topBox = topGeo.boundingBox!;
  const packing = computePlatePacking(design, bottomBox, topBox, 14, 256);

  // Center packed layout on a standard 256×256mm Bambu build plate
  const plateCenter = 128;
  const bottomX = plateCenter + packing.bottomSlicerOffset[0];
  const bottomY = plateCenter + packing.bottomSlicerOffset[1];
  const topX = plateCenter + packing.topSlicerOffset[0];
  const topY = plateCenter + packing.topSlicerOffset[1];

  const hasKeys = !isNonBoxForm(design.form) && design.controls.keyCount > 0;
  const keyGeo = hasKeys ? createAccentKeycapZUpGeometry(design) : null;

  const usesMagnets = Boolean(
    !isNonBoxForm(design.form) && (design.modules.useMagnets || design.form === "tile"),
  );
  const floorThick = Math.min(Math.max(1.4, design.dimensions.wall), metrics.bottomH * 0.45);
  const pauseZMm = usesMagnets
    ? (Math.round((floorThick + 3.2) / 0.2) * 0.2).toFixed(2)
    : null;

  const shellHex = getShellHexForFinish(design.finish);
  const bottomName =
    design.form === "lantern"
      ? "Lantern_Pedestal"
      : design.form === "gauge"
        ? "Gauge_Rear_Case"
        : design.form === "tray"
          ? "Tray_Base"
          : design.form === "wand"
            ? "Wand_Lower_Grip"
            : "Bottom_Shell";
  const topName =
    design.form === "lantern"
      ? "Lantern_Fluted_Chimney"
      : design.form === "gauge"
        ? "Gauge_Bezel_Faceplate"
        : design.form === "tray"
          ? "Tray_Dish_Shell"
          : design.form === "wand"
            ? "Wand_Upper_Spine"
            : "Top_Shell";

  // Assign distinct AMS base material slots for multi-material forms (e.g. Wand charcoal grip / Lantern opal)
  const bottomMatIdx = design.form === "wand" ? 2 : 0;
  const topMatIdx = design.form === "lantern" ? 3 : 0;

  const objectBlocks: string[] = [];
  const buildItems: string[] = [];

  objectBlocks.push(
    [
      `    <object id="2" name="${bottomName}" type="model" pid="1" pindex="${bottomMatIdx}">`,
      serializeGeometryToThreeMfMeshXml(bottomGeo),
      `    </object>`,
    ].join("\n"),
  );
  buildItems.push(
    `    <item objectid="2" transform="1 0 0 0 1 0 0 0 1 ${bottomX.toFixed(3)} ${bottomY.toFixed(3)} 0" />`,
  );

  objectBlocks.push(
    [
      `    <object id="3" name="${topName}" type="model" pid="1" pindex="${topMatIdx}">`,
      serializeGeometryToThreeMfMeshXml(topGeo),
      `    </object>`,
    ].join("\n"),
  );
  buildItems.push(
    `    <item objectid="3" transform="1 0 0 0 1 0 0 0 1 ${topX.toFixed(3)} ${topY.toFixed(3)} 0" />`,
  );

  if (keyGeo) {
    const keyY = plateCenter + packing.footprintY * 0.5 + 16;
    objectBlocks.push(
      [
        `    <object id="4" name="Accent_Keycap" type="model" pid="1" pindex="1">`,
        serializeGeometryToThreeMfMeshXml(keyGeo),
        `    </object>`,
      ].join("\n"),
    );
    buildItems.push(
      `    <item objectid="4" transform="1 0 0 0 1 0 0 0 1 ${plateCenter.toFixed(3)} ${keyY.toFixed(3)} 0" />`,
    );
    keyGeo.dispose();
  }

  bottomGeo.dispose();
  topGeo.dispose();

  const metadataLines = [
    `  <metadata name="Title">${escapeXml(`${design.name} (${design.code})`)}</metadata>`,
    `  <metadata name="Designer">Makeable Studio</metadata>`,
    `  <metadata name="Application">Makeable CAD Pipeline</metadata>`,
    `  <metadata name="FormFactor">${escapeXml(design.form)}</metadata>`,
    `  <metadata name="PackAxis">${packing.packAxis}</metadata>`,
    `  <metadata name="Filament">${escapeXml(design.printFilament)}</metadata>`,
  ];
  if (pauseZMm) {
    metadataLines.push(`  <metadata name="PauseZ_mm">${pauseZMm}</metadata>`);
  }

  const modelXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">`,
    ...metadataLines,
    `  <resources>`,
    `    <basematerials id="1">`,
    `      <base name="Shell_Body" displaycolor="${shellHex}" />`,
    `      <base name="Accent_Vermilion" displaycolor="#FA511B" />`,
    `      <base name="Grip_Charcoal" displaycolor="#30332F" />`,
    `      <base name="Opal_Diffuser" displaycolor="#FFF4DB" />`,
    `    </basematerials>`,
    ...objectBlocks,
    `  </resources>`,
    `  <build>`,
    ...buildItems,
    `  </build>`,
    `</model>`,
    "",
  ].join("\n");

  const contentTypesXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`,
    `  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />`,
    `  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />`,
    `</Types>`,
    "",
  ].join("\n");

  const relsXml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    `  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2010/11/3dmodel" />`,
    `</Relationships>`,
    "",
  ].join("\n");

  const zipBytes = buildUncompressedZip([
    { path: "[Content_Types].xml", content: contentTypesXml },
    { path: "_rels/.rels", content: relsXml },
    { path: "3D/3dmodel.model", content: modelXml },
  ]);

  const copy = new Uint8Array(zipBytes.byteLength);
  copy.set(zipBytes);
  return new Blob([copy.buffer], { type: "model/3mf" });
}

/* ============================================================================
 * STEPPED FIT-TEST CALIBRATION COUPON (.STL) — INSPIRED BY PANDA-PANDA-PANDA
 * 58 × 28 × 6.5 mm (~8 min, ~6g print)
 * - 3 stepped M2.5 heat-set holes: Ø3.9mm, Ø4.0mm, Ø4.1mm
 * - 1 USB-C overmold clearance test slot: 9.5 × 3.8mm
 * - 1 press-fit Ø10.15mm N52 magnet blind pocket (when useMagnets or tile)
 * ========================================================================== */

function createOffsetRoundedSlotHole(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number,
): THREE.Path {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.95, hh * 0.95);
  const path = new THREE.Path();
  // Clockwise winding for THREE.Shape hole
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

function createCircleHole(cx: number, cy: number, radius: number): THREE.Path {
  const hole = new THREE.Path();
  hole.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  return hole;
}

function mergeNonIndexedGeometries(
  geometries: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  const normalized = geometries.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of normalized) {
    totalVerts += g.getAttribute("position").count;
  }

  const positions = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of normalized) {
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
    }
    offset += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.computeVertexNormals();
  return merged;
}

function serializeZUpGeometryToBinaryStl(
  geo: THREE.BufferGeometry,
  headerLabel: string,
): Blob {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const pos = nonIndexed.getAttribute("position");
  const triCount = Math.floor(pos.count / 3);

  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);

  const headerBytes = new TextEncoder().encode(headerLabel.slice(0, 79));
  for (let i = 0; i < headerBytes.length && i < 80; i++) {
    view.setUint8(i, headerBytes[i]);
  }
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

    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);

    view.setFloat32(offset + 12, vA.x, true);
    view.setFloat32(offset + 16, vA.y, true);
    view.setFloat32(offset + 20, vA.z, true);

    view.setFloat32(offset + 24, vB.x, true);
    view.setFloat32(offset + 28, vB.y, true);
    view.setFloat32(offset + 32, vB.z, true);

    view.setFloat32(offset + 36, vC.x, true);
    view.setFloat32(offset + 40, vC.y, true);
    view.setFloat32(offset + 44, vC.z, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  if (nonIndexed !== geo) {
    nonIndexed.dispose();
  }

  return new Blob([buffer], { type: "model/stl" });
}

/**
 * Exports a real 1:1 millimeter binary `.STL` Blob for the 58 × 28 × 6.5 mm
 * stepped tolerance fit-test calibration bar (~8 min, ~6g print).
 */
export function exportFitTestCouponStlBlob(design: DeviceDesign): Blob {
  const includeMagnetPocket = Boolean(design.modules.useMagnets || design.form === "tile");

  // Dimensions: 58mm (X: -29..+29) × 28mm (Y: -14..+14) × 6.5mm total Z
  const barW = 58;
  const barD = 28;
  const barR = 3.0;

  // Stepped M2.5 heat-set bores (3.9mm, 4.0mm, 4.1mm) positioned cleanly along Y = -2.0mm
  const m25Bores: Array<{ x: number; y: number; r: number }> = [
    { x: -19.5, y: -2.0, r: 3.9 * 0.5 },
    { x: -9.5, y: -2.0, r: 4.0 * 0.5 },
    { x: 0.5, y: -2.0, r: 4.1 * 0.5 },
  ];

  // USB-C overmold clearance test slot (9.5 × 3.8mm)
  const usbcCenter = includeMagnetPocket ? { x: 17.5, y: 3.5 } : { x: 17.5, y: -2.0 };

  const parts: THREE.BufferGeometry[] = [];

  // Layer 1 (Z = 0..1.5mm): Base floor with M2.5 & USB-C through-bores (solid floor under magnet pocket)
  const floorShape = createRoundedRectShape(barW, barD, barR);
  for (const b of m25Bores) {
    floorShape.holes.push(createCircleHole(b.x, b.y, b.r));
  }
  floorShape.holes.push(
    createOffsetRoundedSlotHole(usbcCenter.x, usbcCenter.y, 9.5, 3.8, 1.8),
  );
  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 1.5,
    bevelEnabled: false,
    curveSegments: 24,
  });
  parts.push(floorGeo);

  // Layer 2 (Z = 1.5..4.5mm): Main 3.0mm calibration body with optional Ø10.15mm N52 magnet blind pocket
  const bodyShape = createRoundedRectShape(barW, barD, barR);
  for (const b of m25Bores) {
    bodyShape.holes.push(createCircleHole(b.x, b.y, b.r));
  }
  bodyShape.holes.push(
    createOffsetRoundedSlotHole(usbcCenter.x, usbcCenter.y, 9.5, 3.8, 1.8),
  );
  if (includeMagnetPocket) {
    bodyShape.holes.push(createCircleHole(17.5, -6.2, 10.15 * 0.5));
  }
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 3.05,
    bevelEnabled: false,
    curveSegments: 28,
  });
  bodyGeo.translate(0, 0, 1.45);
  parts.push(bodyGeo);

  // Layer 3 (Z = 4.5..6.5mm): Stepped rear caliper gauge rail (50 × 5.2 × 2.0mm)
  // Verifies Z-step accuracy (4.5mm vs 6.5mm) and gives a crisp gripping spine
  const railShape = createRoundedRectShape(50, 5.2, 1.4);
  const railGeo = new THREE.ExtrudeGeometry(railShape, {
    depth: 2.05,
    bevelEnabled: false,
    curveSegments: 12,
  });
  railGeo.translate(0, 10.6, 4.45);
  parts.push(railGeo);

  const merged = mergeNonIndexedGeometries(parts);
  for (const p of parts) p.dispose();

  merged.computeBoundingBox();
  if (merged.boundingBox) {
    merged.translate(0, 0, -merged.boundingBox.min.z);
  }

  const label = `MAKEABLE FIT COUPON ${design.code} 58x28x6.5mm M2.5(3.9/4.0/4.1) USBC${includeMagnetPocket ? " N52" : ""}`;
  const blob = serializeZUpGeometryToBinaryStl(merged, label);
  merged.dispose();
  return blob;
}
