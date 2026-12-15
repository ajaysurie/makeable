import * as THREE from "three";
import type { MaterialId } from "@/types/hardware";

export interface MaterialMeta {
  id: MaterialId;
  label: string;
  shortLabel: string;
  swatchCss: string;
  description: string;
  finishSpec: string;
}

export const MATERIAL_ORDER: MaterialId[] = [
  "ceramic",
  "aluminum",
  "pla",
  "polycarbonate",
  "walnut",
];

export const MATERIAL_META: Record<MaterialId, MaterialMeta> = {
  ceramic: {
    id: "ceramic",
    label: "Matte Ceramic",
    shortLabel: "Ceramic",
    swatchCss:
      "radial-gradient(circle at 32% 28%, #FAF9F4 0%, #EDEBE2 58%, #D8D5C9 100%)",
    description: "Warm matte stoneware glaze with soft satin clearcoat.",
    finishSpec: "Glazed porcelain · Ra 0.8µm · Matte 34%",
  },
  aluminum: {
    id: "aluminum",
    label: "Bead-Blasted Aluminum",
    shortLabel: "Aluminum",
    swatchCss:
      "linear-gradient(135deg, #D9DCDC 0%, #BEC1BF 46%, #999E9C 76%, #C8CBC9 100%)",
    description: "CNC 6061-T6 aluminum blasted with 120-grit glass media.",
    finishSpec: "6061-T6 · 120-grit bead blast · Clear anodize",
  },
  pla: {
    id: "pla",
    label: "3D-Printed Matte PLA",
    shortLabel: "Matte PLA",
    swatchCss:
      "repeating-linear-gradient(0deg, #DBD7CC 0px, #DBD7CC 1.5px, #D1CDC1 1.5px, #D1CDC1 3px)",
    description: "Desktop FDM matte bone filament at 0.20mm layer height.",
    finishSpec: "Bambu PLA Matte · 0.20mm layer · 0.4mm nozzle",
  },
  polycarbonate: {
    id: "polycarbonate",
    label: "Frosted Polycarbonate",
    shortLabel: "Frosted PC",
    swatchCss:
      "radial-gradient(circle at 30% 25%, rgba(246,251,249,0.96) 0%, rgba(214,227,221,0.88) 54%, rgba(162,179,173,0.92) 100%)",
    description: "Vapor-frosted translucent shell revealing the PCB & battery.",
    finishSpec: "Clear PC · Fine frost · IOR 1.56 · T 78%",
  },
  walnut: {
    id: "walnut",
    label: "Oiled Walnut",
    shortLabel: "Walnut",
    swatchCss:
      "linear-gradient(115deg, #5A361F 0%, #7D5031 34%, #643D23 58%, #8F5E3B 82%, #52301A 100%)",
    description: "CNC-milled American black walnut finished in tung oil.",
    finishSpec: "Juglans nigra · Hand-rubbed matte tung oil",
  },
};

/** Deterministic seeded PRNG for repeatable procedural textures */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canUseCanvas(): boolean {
  return typeof document !== "undefined";
}

function configureTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

interface TextureCache {
  ceramicRoughness?: THREE.CanvasTexture;
  ceramicBump?: THREE.CanvasTexture;
  aluminumBump?: THREE.CanvasTexture;
  aluminumRoughness?: THREE.CanvasTexture;
  plaBump?: THREE.CanvasTexture;
  plaRoughness?: THREE.CanvasTexture;
  polyRoughness?: THREE.CanvasTexture;
  walnutColor?: THREE.CanvasTexture;
  walnutBump?: THREE.CanvasTexture;
  walnutRoughness?: THREE.CanvasTexture;
  pcbColor?: THREE.CanvasTexture;
  pcbRoughness?: THREE.CanvasTexture;
  peiColor?: THREE.CanvasTexture;
  peiBump?: THREE.CanvasTexture;
  scaleCardColor?: THREE.CanvasTexture;
  radialAluminumBump?: THREE.CanvasTexture;
  radialAluminumRoughness?: THREE.CanvasTexture;
  satinBrassRoughness?: THREE.CanvasTexture;
  analogDials?: Map<string, THREE.CanvasTexture>;
}

const cache: TextureCache = {};

function getCeramicTextures(): {
  roughnessMap?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.ceramicRoughness || !cache.ceramicBump) {
    const size = 256;
    const rng = mulberry32(104729);

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext("2d");

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext("2d");

    if (rCtx && bCtx) {
      const rImg = rCtx.createImageData(size, size);
      const bImg = bCtx.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        // Subtle isotropic micro-roughness noise (±0.025 around ~0.34 => ~87 ± 7)
        const n = (rng() - 0.5) * 2;
        const micro = (rng() - 0.5) * 0.5;
        const rVal = Math.max(0, Math.min(255, Math.round(236 + n * 16)));
        const bVal = Math.max(0, Math.min(255, Math.round(128 + (n + micro) * 14)));
        const idx = i * 4;
        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;

        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
      rCtx.putImageData(rImg, 0, 0);
      bCtx.putImageData(bImg, 0, 0);
    }

    cache.ceramicRoughness = configureTexture(
      new THREE.CanvasTexture(roughCanvas),
      3,
      3,
    );
    cache.ceramicBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 3, 3);
  }
  return {
    roughnessMap: cache.ceramicRoughness,
    bumpMap: cache.ceramicBump,
  };
}

function getAluminumTextures(): {
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.aluminumBump || !cache.aluminumRoughness) {
    const size = 512;
    const rng = mulberry32(42197);

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext("2d");

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext("2d");

    if (bCtx && rCtx) {
      const bImg = bCtx.createImageData(size, size);
      const rImg = rCtx.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        const g1 = rng();
        const g2 = rng();
        const bead = (g1 + g2 - 1) * 0.85;
        const sparkle = rng() > 0.985 ? 24 : 0;
        const bVal = Math.max(0, Math.min(255, Math.round(128 + bead * 42 + sparkle)));
        const rVal = Math.max(0, Math.min(255, Math.round(230 + bead * 28 - sparkle * 0.4)));
        const idx = i * 4;
        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;

        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;
      }
      bCtx.putImageData(bImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    }

    cache.aluminumBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 3.5, 3.5);
    cache.aluminumRoughness = configureTexture(
      new THREE.CanvasTexture(roughCanvas),
      3.5,
      3.5,
    );
  }
  return {
    bumpMap: cache.aluminumBump,
    roughnessMap: cache.aluminumRoughness,
  };
}

function getPlaTextures(): {
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.plaBump || !cache.plaRoughness) {
    const size = 512;
    const rng = mulberry32(88317);

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext("2d");

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext("2d");

    if (bCtx && rCtx) {
      const bImg = bCtx.createImageData(size, size);
      const rImg = rCtx.createImageData(size, size);
      // 0.20mm horizontal FDM layer lines across UV v-axis (~85 layers per texture tile)
      const layerFreq = 86;
      const rowJitter = new Float32Array(size);
      for (let y = 0; y < size; y++) {
        rowJitter[y] = (rng() - 0.5) * 14;
      }

      for (let y = 0; y < size; y++) {
        const phase = (y / size) * layerFreq * Math.PI * 2;
        // Rounded stadium-like filament cross section per FDM layer
        const ridge = Math.pow(0.5 + 0.5 * Math.sin(phase), 0.65);
        const groove = Math.sin(phase) < -0.75 ? -26 : 0;
        const layerVar = rowJitter[Math.floor((y * layerFreq) / size) % size];

        for (let x = 0; x < size; x++) {
          const micro = (rng() - 0.5) * 14;
          const bVal = Math.max(
            0,
            Math.min(255, Math.round(74 + ridge * 136 + groove + layerVar + micro)),
          );
          const rVal = Math.max(
            0,
            Math.min(255, Math.round(218 + (1 - ridge) * 32 + micro * 0.5)),
          );
          const idx = (y * size + x) * 4;
          bImg.data[idx] = bVal;
          bImg.data[idx + 1] = bVal;
          bImg.data[idx + 2] = bVal;
          bImg.data[idx + 3] = 255;

          rImg.data[idx] = rVal;
          rImg.data[idx + 1] = rVal;
          rImg.data[idx + 2] = rVal;
          rImg.data[idx + 3] = 255;
        }
      }
      bCtx.putImageData(bImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    }

    cache.plaBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 1, 1);
    cache.plaRoughness = configureTexture(new THREE.CanvasTexture(roughCanvas), 1, 1);
  }
  return {
    bumpMap: cache.plaBump,
    roughnessMap: cache.plaRoughness,
  };
}

function getPolycarbonateRoughness(): THREE.CanvasTexture | undefined {
  if (!canUseCanvas()) return undefined;
  if (!cache.polyRoughness) {
    const size = 256;
    const rng = mulberry32(91321);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const img = ctx.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        const v = Math.max(0, Math.min(255, Math.round(232 + (rng() - 0.5) * 26)));
        const idx = i * 4;
        img.data[idx] = v;
        img.data[idx + 1] = v;
        img.data[idx + 2] = v;
        img.data[idx + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    cache.polyRoughness = configureTexture(new THREE.CanvasTexture(canvas), 4, 4);
  }
  return cache.polyRoughness;
}

function getWalnutTextures(): {
  map?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.walnutColor || !cache.walnutBump || !cache.walnutRoughness) {
    const size = 512;
    const rng = mulberry32(55109);

    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext("2d");

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext("2d");

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext("2d");

    if (cCtx && bCtx && rCtx) {
      const cImg = cCtx.createImageData(size, size);
      const bImg = bCtx.createImageData(size, size);
      const rImg = rCtx.createImageData(size, size);

      // Multi-octave longitudinal American black walnut heartwood grain
      const p1 = rng() * 10;
      const p2 = rng() * 10;
      const p3 = rng() * 10;

      for (let y = 0; y < size; y++) {
        const ny = (y / size) * Math.PI * 2;
        for (let x = 0; x < size; x++) {
          const nx = (x / size) * Math.PI * 2;
          // Muted, realistic American black walnut: halved contrast, desaturated red, subtle longitudinal grain
          const warp =
            Math.sin(nx * 1.0 + p1) * 0.38 +
            Math.sin(nx * 2.0 + ny * 0.4 + p2) * 0.18 +
            Math.cos(nx * 3.0 - ny * 0.7 + p3) * 0.08;

          const ringCoord = ny * 4.2 + warp * 2.1;
          const ring1 = 0.5 + 0.5 * Math.sin(ringCoord);
          const ring2 = 0.5 + 0.5 * Math.sin(ringCoord * 2.1 + Math.sin(nx * 3.0) * 0.3);
          const fineFiber = 0.5 + 0.5 * Math.sin(ny * 36.0 + Math.sin(nx * 2.0) * 1.4);
          const pore =
            rng() > 0.976 && Math.sin(nx * 14.0 + ny * 42.0) > 0.45 ? -0.18 : 0;

          const tone =
            ring1 * 0.46 + ring2 * 0.24 + fineFiber * 0.22 + (rng() - 0.5) * 0.03 + pore;

          // Warm legible oiled American black walnut (#64412B to #9E6E4C)
          const r = Math.max(76, Math.min(176, Math.round(98 + tone * 62)));
          const g = Math.max(52, Math.min(128, Math.round(66 + tone * 46)));
          const b = Math.max(34, Math.min(92, Math.round(44 + tone * 32)));

          const bump = Math.max(
            0,
            Math.min(255, Math.round(132 + fineFiber * 18 + pore * 120)),
          );
          const rough = Math.max(
            0,
            Math.min(255, Math.round(210 - ring1 * 18 - pore * 50)),
          );

          const idx = (y * size + x) * 4;
          cImg.data[idx] = r;
          cImg.data[idx + 1] = g;
          cImg.data[idx + 2] = b;
          cImg.data[idx + 3] = 255;

          bImg.data[idx] = bump;
          bImg.data[idx + 1] = bump;
          bImg.data[idx + 2] = bump;
          bImg.data[idx + 3] = 255;

          rImg.data[idx] = rough;
          rImg.data[idx + 1] = rough;
          rImg.data[idx + 2] = rough;
          rImg.data[idx + 3] = 255;
        }
      }

      cCtx.putImageData(cImg, 0, 0);
      bCtx.putImageData(bImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    }

    cache.walnutColor = configureTexture(
      new THREE.CanvasTexture(colorCanvas),
      1.3,
      1.3,
      THREE.SRGBColorSpace,
    );
    cache.walnutBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 1.3, 1.3);
    cache.walnutRoughness = configureTexture(
      new THREE.CanvasTexture(roughCanvas),
      1.3,
      1.3,
    );
  }
  return {
    map: cache.walnutColor,
    bumpMap: cache.walnutBump,
    roughnessMap: cache.walnutRoughness,
  };
}

/** Procedural Black FR4 matte solder-mask PCB with copper traces, ENIG pads, and silkscreen */
export function getPcbTextures(): {
  map?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.pcbColor || !cache.pcbRoughness) {
    const w = 1024;
    const h = 768;
    const rng = mulberry32(314159);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    const rCanvas = document.createElement("canvas");
    rCanvas.width = w;
    rCanvas.height = h;
    const rCtx = rCanvas.getContext("2d");

    if (ctx && rCtx) {
      // Matte black FR4 base
      ctx.fillStyle = "#1B211E";
      ctx.fillRect(0, 0, w, h);

      rCtx.fillStyle = "#B8B8B8";
      rCtx.fillRect(0, 0, w, h);

      // Subtle copper pour plane grid & mitered 45° routing traces
      ctx.strokeStyle = "#252E29";
      ctx.lineWidth = 4;
      rCtx.strokeStyle = "#8A8A8A";
      rCtx.lineWidth = 4;

      const traceGroups: Array<Array<[number, number]>> = [
        [
          [110, 140],
          [260, 140],
          [310, 190],
          [520, 190],
        ],
        [
          [110, 165],
          [248, 165],
          [298, 215],
          [520, 215],
        ],
        [
          [110, 190],
          [236, 190],
          [286, 240],
          [520, 240],
        ],
        [
          [140, 560],
          [320, 560],
          [380, 500],
          [660, 500],
          [720, 560],
          [860, 560],
        ],
        [
          [140, 588],
          [332, 588],
          [392, 528],
          [648, 528],
          [708, 588],
          [860, 588],
        ],
        [
          [540, 270],
          [690, 270],
          [750, 210],
          [890, 210],
        ],
        [
          [540, 300],
          [704, 300],
          [764, 240],
          [890, 240],
        ],
        [
          [540, 330],
          [718, 330],
          [778, 270],
          [890, 270],
        ],
        [
          [220, 310],
          [220, 440],
          [270, 490],
          [460, 490],
        ],
        [
          [248, 310],
          [248, 428],
          [288, 468],
          [460, 468],
        ],
      ];

      for (const pts of traceGroups) {
        ctx.beginPath();
        rCtx.beginPath();
        pts.forEach(([px, py], i) => {
          if (i === 0) {
            ctx.moveTo(px, py);
            rCtx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
            rCtx.lineTo(px, py);
          }
        });
        ctx.stroke();
        rCtx.stroke();
      }

      // Scattered stitched ground vias with subtle ENIG rings
      for (let i = 0; i < 64; i++) {
        const vx = 72 + rng() * (w - 144);
        const vy = 72 + rng() * (h - 144);
        ctx.beginPath();
        ctx.arc(vx, vy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#B68F40";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(vx, vy, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#101412";
        ctx.fill();
      }

      // Gold ENIG test pads & header rows
      const drawPadRow = (startX: number, y: number, count: number, pitch: number) => {
        for (let i = 0; i < count; i++) {
          const px = startX + i * pitch;
          ctx.fillStyle = "#D8AC52";
          ctx.beginPath();
          ctx.roundRect(px - 8, y - 13, 16, 26, 4);
          ctx.fill();
          ctx.fillStyle = "#141816";
          ctx.beginPath();
          ctx.arc(px, y, 4.5, 0, Math.PI * 2);
          ctx.fill();

          rCtx.fillStyle = "#3C3C3C";
          rCtx.beginPath();
          rCtx.roundRect(px - 8, y - 13, 16, 26, 4);
          rCtx.fill();
        }
      };

      drawPadRow(150, 92, 12, 26);
      drawPadRow(150, 676, 12, 26);
      drawPadRow(610, 676, 8, 28);

      // 4 corner M2.5 mounting hole gold annular rings
      const corners: Array<[number, number]> = [
        [62, 62],
        [w - 62, 62],
        [62, h - 62],
        [w - 62, h - 62],
      ];
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fillStyle = "#D8AC52";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fillStyle = "#0F1210";
        ctx.fill();

        rCtx.beginPath();
        rCtx.arc(cx, cy, 26, 0, Math.PI * 2);
        rCtx.fillStyle = "#383838";
        rCtx.fill();
      }

      // Crisp matte white PCB silkscreen markings
      ctx.strokeStyle = "rgba(232, 234, 226, 0.72)";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, w - 48, h - 48);

      // Component outline silkscreen boxes
      ctx.strokeStyle = "rgba(232, 234, 226, 0.42)";
      ctx.strokeRect(180, 210, 260, 210);
      ctx.strokeRect(585, 160, 260, 180);

      ctx.fillStyle = "rgba(238, 240, 233, 0.85)";
      ctx.font = "600 26px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("MAKEABLE REV.A", 116, 466);
      ctx.font = "500 16px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "rgba(238, 240, 233, 0.62)";
      ctx.fillText("3V3 · I2C STEMMA · ENIG 2U\"", 116, 492);
      ctx.fillText("U1 MCU", 192, 234);
      ctx.fillText("J1 BATT", 740, 620);
      ctx.fillText("J2 QWIIC", 612, 620);
    }

    cache.pcbColor = configureTexture(
      new THREE.CanvasTexture(canvas),
      1,
      1,
      THREE.SRGBColorSpace,
    );
    cache.pcbColor.wrapS = THREE.ClampToEdgeWrapping;
    cache.pcbColor.wrapT = THREE.ClampToEdgeWrapping;

    cache.pcbRoughness = configureTexture(new THREE.CanvasTexture(rCanvas), 1, 1);
    cache.pcbRoughness.wrapS = THREE.ClampToEdgeWrapping;
    cache.pcbRoughness.wrapT = THREE.ClampToEdgeWrapping;
  }
  return {
    map: cache.pcbColor,
    roughnessMap: cache.pcbRoughness,
  };
}

/** Procedural Bambu-style 256×256mm Textured PEI Build Plate */
export function getPeiPlateTextures(): {
  map?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.peiColor || !cache.peiBump) {
    const size = 1024;
    const rng = mulberry32(256256);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext("2d");

    if (ctx && bCtx) {
      // Matte charcoal-slate textured PEI base with subtle fine grain (70% less gold noise)
      const img = ctx.createImageData(size, size);
      const bImg = bCtx.createImageData(size, size);
      for (let i = 0; i < size * size; i++) {
        const n = rng();
        const fleck = rng() > 0.986 ? rng() * 18 : 0;
        const r = Math.min(255, Math.round(36 + n * 10 + fleck * 0.9));
        const g = Math.min(255, Math.round(35 + n * 10 + fleck * 0.72));
        const b = Math.min(255, Math.round(32 + n * 9 + fleck * 0.3));
        const bump = Math.min(255, Math.round(108 + n * 48 + fleck));

        const idx = i * 4;
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 255;

        bImg.data[idx] = bump;
        bImg.data[idx + 1] = bump;
        bImg.data[idx + 2] = bump;
        bImg.data[idx + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      bCtx.putImageData(bImg, 0, 0);

      // 10mm grid lines across 256mm plate (4px per mm)
      const pxPerMm = size / 256;
      for (let mm = 10; mm < 256; mm += 10) {
        const pos = Math.round(mm * pxPerMm) + 0.5;
        const isMajor = mm % 50 === 0;
        ctx.strokeStyle = isMajor
          ? "rgba(218, 186, 108, 0.24)"
          : "rgba(218, 186, 108, 0.10)";
        ctx.lineWidth = isMajor ? 1.5 : 1;

        ctx.beginPath();
        ctx.moveTo(pos, 18);
        ctx.lineTo(pos, size - 18);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(18, pos);
        ctx.lineTo(size - 18, pos);
        ctx.stroke();
      }

      // Outer printable boundary margin
      ctx.strokeStyle = "rgba(226, 198, 128, 0.42)";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(20, 20, size - 40, size - 40);

      // Front calibration purge line
      ctx.strokeStyle = "rgba(235, 212, 152, 0.34)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(120, size - 42);
      ctx.lineTo(size - 120, size - 42);
      ctx.stroke();

      // Silkscreen typography
      ctx.fillStyle = "rgba(238, 214, 156, 0.72)";
      ctx.font = "600 24px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("256 × 256 MM PEI", 44, size - 68);
      ctx.font = "500 16px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "rgba(238, 214, 156, 0.48)";
      ctx.fillText("TEXTURED PEI · PLA 60°C · PETG 75°C", 44, size - 44);
      ctx.fillText("MAKEABLE SLICER PLATE", size - 278, 54);
    }

    cache.peiColor = configureTexture(
      new THREE.CanvasTexture(canvas),
      1,
      1,
      THREE.SRGBColorSpace,
    );
    cache.peiColor.wrapS = THREE.ClampToEdgeWrapping;
    cache.peiColor.wrapT = THREE.ClampToEdgeWrapping;

    cache.peiBump = configureTexture(new THREE.CanvasTexture(bCanvas), 1, 1);
    cache.peiBump.wrapS = THREE.ClampToEdgeWrapping;
    cache.peiBump.wrapT = THREE.ClampToEdgeWrapping;
  }
  return {
    map: cache.peiColor,
    bumpMap: cache.peiBump,
  };
}

/** Procedural ISO-7810 Scale Reference Card texture (85.6 × 53.98 mm) */
export function getScaleCardTexture(): THREE.CanvasTexture | undefined {
  if (!canUseCanvas()) return undefined;
  if (!cache.scaleCardColor) {
    const w = 512;
    const h = 324;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.fillStyle = "#ECE7DB";
      ctx.fillRect(0, 0, w, h);

      // Subtle border
      ctx.strokeStyle = "rgba(44, 43, 38, 0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, w - 32, h - 32);

      // Millimeter ruler ticks along top edge (85.6 mm wide)
      const pxPerMm = (w - 48) / 85.6;
      ctx.strokeStyle = "rgba(38, 39, 34, 0.52)";
      ctx.lineWidth = 1.5;
      for (let mm = 0; mm <= 85; mm++) {
        const x = 24 + mm * pxPerMm;
        const tickH = mm % 10 === 0 ? 18 : mm % 5 === 0 ? 12 : 7;
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x, 16 + tickH);
        ctx.stroke();
      }

      // Vermilion reference square
      ctx.fillStyle = "#FA511B";
      ctx.fillRect(30, h - 78, 16, 16);

      ctx.fillStyle = "#262722";
      ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("85.6 MM SCALE CARD", 58, h - 62);

      ctx.fillStyle = "#696A62";
      ctx.font = "500 15px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillText("ISO/IEC 7810 ID-1 · 85.60 × 53.98 MM", 30, h - 34);
      ctx.fillText("MAKEABLE STUDIO REFERENCE", 30, 88);
    }

    cache.scaleCardColor = configureTexture(
      new THREE.CanvasTexture(canvas),
      1,
      1,
      THREE.SRGBColorSpace,
    );
    cache.scaleCardColor.wrapS = THREE.ClampToEdgeWrapping;
    cache.scaleCardColor.wrapT = THREE.ClampToEdgeWrapping;
  }
  return cache.scaleCardColor;
}

/** Procedural concentric radial lathe-turned brushed aluminum textures for the CNC knob cap */
export function getRadialBrushedAluminumTextures(): {
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
} {
  if (!canUseCanvas()) return {};
  if (!cache.radialAluminumBump || !cache.radialAluminumRoughness) {
    const size = 512;
    const half = size * 0.5;
    const rng = mulberry32(90210);

    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext("2d");

    const rCanvas = document.createElement("canvas");
    rCanvas.width = size;
    rCanvas.height = size;
    const rCtx = rCanvas.getContext("2d");

    if (bCtx && rCtx) {
      const bImg = bCtx.createImageData(size, size);
      const rImg = rCtx.createImageData(size, size);
      const ringNoise = new Float32Array(size);
      for (let i = 0; i < size; i++) {
        ringNoise[i] = (rng() - 0.5) * 2;
      }

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - half;
          const dy = y - half;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx);
          const ringIdx = Math.min(size - 1, Math.floor(dist * 1.4));
          const groove =
            Math.sin(dist * 1.65) * 0.55 +
            ringNoise[ringIdx] * 0.45;
          // Anisotropic satin sheen bowtie across radial brushed aluminum
          const aniso = Math.cos(angle * 2 - 0.7) * 22;

          const bVal = Math.max(0, Math.min(255, Math.round(128 + groove * 28)));
          const rVal = Math.max(
            0,
            Math.min(255, Math.round(214 + groove * 16 + aniso)),
          );
          const idx = (y * size + x) * 4;
          bImg.data[idx] = bVal;
          bImg.data[idx + 1] = bVal;
          bImg.data[idx + 2] = bVal;
          bImg.data[idx + 3] = 255;

          rImg.data[idx] = rVal;
          rImg.data[idx + 1] = rVal;
          rImg.data[idx + 2] = rVal;
          rImg.data[idx + 3] = 255;
        }
      }
      bCtx.putImageData(bImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    }

    cache.radialAluminumBump = configureTexture(
      new THREE.CanvasTexture(bCanvas),
      1,
      1,
    );
    cache.radialAluminumRoughness = configureTexture(
      new THREE.CanvasTexture(rCanvas),
      1,
      1,
    );
  }
  return {
    bumpMap: cache.radialAluminumBump,
    roughnessMap: cache.radialAluminumRoughness,
  };
}

/** Opaque matte PLA filament material for dedicated Print Bed slicer preview */
export function createPrintFilamentMaterial(): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = getPlaTextures();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DDD9CE"),
    roughness: 0.68,
    metalness: 0.0,
    clearcoat: 0.04,
    clearcoatRoughness: 0.6,
    bumpMap: bumpMap ?? null,
    bumpScale: 0.0042,
    roughnessMap: roughnessMap ?? null,
  });
}

/**
 * Creates a physical material instance for an enclosure finish.
 * Callers may dispose the returned material safely; shared procedural textures stay cached.
 */
export function createEnclosureMaterial(
  finish: MaterialId,
): THREE.MeshPhysicalMaterial {
  switch (finish) {
    case "ceramic": {
      const { roughnessMap, bumpMap } = getCeramicTextures();
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#F1EFE7"),
        roughness: 0.31,
        metalness: 0.0,
        clearcoat: 0.28,
        clearcoatRoughness: 0.22,
        roughnessMap: roughnessMap ?? null,
        bumpMap: bumpMap ?? null,
        bumpScale: 0.0012,
      });
    }
    case "aluminum": {
      const { bumpMap, roughnessMap } = getAluminumTextures();
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#C2C5C3"),
        roughness: 0.26,
        metalness: 0.94,
        clearcoat: 0.08,
        clearcoatRoughness: 0.3,
        bumpMap: bumpMap ?? null,
        bumpScale: 0.0026,
        roughnessMap: roughnessMap ?? null,
        envMapIntensity: 1.24,
      });
    }
    case "pla": {
      const { bumpMap, roughnessMap } = getPlaTextures();
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#DAD6CB"),
        roughness: 0.72,
        metalness: 0.0,
        clearcoat: 0.02,
        clearcoatRoughness: 0.7,
        bumpMap: bumpMap ?? null,
        bumpScale: 0.0048,
        roughnessMap: roughnessMap ?? null,
      });
    }
    case "polycarbonate": {
      const roughnessMap = getPolycarbonateRoughness();
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#E5EDE9"),
        transmission: 0.8,
        ior: 1.58,
        roughness: 0.25,
        metalness: 0.0,
        thickness: 0.28,
        clearcoat: 0.24,
        clearcoatRoughness: 0.18,
        attenuationColor: new THREE.Color("#cddbd4"),
        attenuationDistance: 0.55,
        transparent: true,
        opacity: 0.96,
        roughnessMap: roughnessMap ?? null,
        envMapIntensity: 1.22,
      });
    }
    case "walnut": {
      const { map, bumpMap, roughnessMap } = getWalnutTextures();
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#E2CDB9"),
        map: map ?? null,
        roughness: 0.48,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.34,
        bumpMap: bumpMap ?? null,
        bumpScale: 0.0028,
        roughnessMap: roughnessMap ?? null,
        envMapIntensity: 1.18,
      });
    }
  }
}

/* ============================================================================
 * V4 NON-BOX INDUSTRIAL MATERIALS & ANALOG DIAL FACEPLATE
 * Satin Brass, Fluted Translucent Opal, Smoked Optics, Champagne Aluminum,
 * Ergonomic Wand Elastomers, Ivory Glaze Mug, and 2048×2048 Analog Dial
 * ========================================================================== */

function getSatinBrassRoughness(): THREE.CanvasTexture | undefined {
  if (!canUseCanvas()) return undefined;
  if (!cache.satinBrassRoughness) {
    const size = 256;
    const rng = mulberry32(73313);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        const streak = (rng() - 0.5) * 18;
        for (let x = 0; x < size; x++) {
          const micro = (rng() - 0.5) * 10;
          const v = Math.max(0, Math.min(255, Math.round(234 + streak + micro)));
          const idx = (y * size + x) * 4;
          img.data[idx] = v;
          img.data[idx + 1] = v;
          img.data[idx + 2] = v;
          img.data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    cache.satinBrassRoughness = configureTexture(new THREE.CanvasTexture(canvas), 2, 2);
  }
  return cache.satinBrassRoughness;
}

/** Satin architectural brass (#BA9257, roughness 0.31, metalness 0.87) */
export function createSatinBrassMaterial(): THREE.MeshPhysicalMaterial {
  const roughnessMap = getSatinBrassRoughness();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#BA9257"),
    roughness: 0.31,
    metalness: 0.87,
    clearcoat: 0.1,
    clearcoatRoughness: 0.28,
    roughnessMap: roughnessMap ?? null,
    envMapIntensity: 1.2,
  });
}

/**
 * Translucent warm opal glass/PETG diffuser for the Lantern fluted chimney.
 * Supports full physical transmission or an inexpensive translucent fallback.
 */
export function createOpalMaterial(opts?: {
  lowCost?: boolean;
  emissiveIntensity?: number;
}): THREE.MeshPhysicalMaterial {
  const lowCost = opts?.lowCost ?? false;
  const emissiveIntensity = opts?.emissiveIntensity ?? 0.14;
  const { roughnessMap } = getCeramicTextures();

  if (lowCost) {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#FFF6E4"),
      roughness: 0.44,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
      emissive: new THREE.Color("#FFAD5C"),
      emissiveIntensity,
      clearcoat: 0.2,
      clearcoatRoughness: 0.26,
      envMapIntensity: 1.32,
    });
  }

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#FFF6E5"),
    roughness: 0.44,
    metalness: 0.0,
    transmission: 0.52,
    thickness: 0.03,
    ior: 1.49,
    attenuationColor: new THREE.Color("#FFCC84"),
    attenuationDistance: 0.16,
    emissive: new THREE.Color("#FFAD5C"),
    emissiveIntensity,
    roughnessMap: roughnessMap ?? null,
    clearcoat: 0.18,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.25,
  });
}

/** Subtle sapphire-tinted smoked optical convex lens glass (#162936, roughness 0.06, clearcoat 1.0) */
export function createSmokedOpticsMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#162936"),
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.54,
    reflectivity: 0.96,
    envMapIntensity: 1.55,
  });
}

/** Champagne anodized aluminum for Wand optical bezel & precision collars (#B8AC94) */
export function createChampagneAluminumMaterial(): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = getAluminumTextures();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#B8AC94"),
    roughness: 0.28,
    metalness: 0.88,
    clearcoat: 0.1,
    clearcoatRoughness: 0.26,
    bumpMap: bumpMap ?? null,
    bumpScale: 0.0014,
    roughnessMap: roughnessMap ?? null,
    envMapIntensity: 1.22,
  });
}

/** Warm light-gray tactical polymer for Wand upper spine (#DCDCD3, roughness 0.56) */
export function createWandShellMaterial(): THREE.MeshPhysicalMaterial {
  const { roughnessMap, bumpMap } = getCeramicTextures();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#DCDCD3"),
    roughness: 0.56,
    metalness: 0.0,
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    roughnessMap: roughnessMap ?? null,
    bumpMap: bumpMap ?? null,
    bumpScale: 0.0008,
  });
}

/** Matte charcoal elastomer grip for Wand lower half (#30332F, roughness 0.77) */
export function createWandGripMaterial(): THREE.MeshPhysicalMaterial {
  const { bumpMap } = getCeramicTextures();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#30332F"),
    roughness: 0.77,
    metalness: 0.02,
    clearcoat: 0.02,
    bumpMap: bumpMap ?? null,
    bumpScale: 0.0016,
  });
}

/** Smoked graphite optical nose cap (#202A2C) */
export function createWandNoseMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#202A2C"),
    roughness: 0.42,
    metalness: 0.16,
    clearcoat: 0.22,
    clearcoatRoughness: 0.34,
  });
}

/** Warm ivory stoneware glaze for Tray interactive espresso mug */
export function createMugCeramicMaterial(): THREE.MeshPhysicalMaterial {
  const { roughnessMap } = getCeramicTextures();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#F3EFE4"),
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
    roughnessMap: roughnessMap ?? null,
    transparent: true,
    opacity: 1,
  });
}

export interface AnalogDialTextureOptions {
  unitLabel?: string;
  scaleMax?: number;
  makerMark?: string;
}

/**
 * Generates and caches a crisp 2048 × 2048 sRGB vintage-voltmeter analog dial
 * CanvasTexture mapped planar to the Ø101.2mm Gauge faceplate.
 * Pure printed archival paper (#EEE9DB) & charcoal ink (#272820) — zero digital glow.
 */
export function createAnalogDialTexture(
  opts?: AnalogDialTextureOptions,
): THREE.CanvasTexture | null {
  if (!canUseCanvas()) return null;

  const unitLabel = (opts?.unitLabel ?? "CM").trim().toUpperCase().slice(0, 10);
  const scaleMax = opts?.scaleMax && opts.scaleMax > 0 ? opts.scaleMax : 100;
  const makerMark = (opts?.makerMark ?? "MAKEABLE · NO. 02").trim().toUpperCase().slice(0, 24);
  const key = `${unitLabel}|${scaleMax}|${makerMark}`;

  if (!cache.analogDials) {
    cache.analogDials = new Map();
  }
  const existing = cache.analogDials.get(key);
  if (existing) return existing;

  const size = 2048;
  const half = size * 0.5;
  const faceDiameterMm = 101.2;
  const pxPerMm = size / faceDiameterMm;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // 1. Archival cream paper stock (#EEE9DB)
  ctx.fillStyle = "#EEE9DB";
  ctx.fillRect(0, 0, size, size);

  // Subtle radial paper vignette near recessed bezel edge
  const vignette = ctx.createRadialGradient(half, half, half * 0.72, half, half, half);
  vignette.addColorStop(0, "rgba(39, 40, 32, 0)");
  vignette.addColorStop(0.86, "rgba(39, 40, 32, 0.025)");
  vignette.addColorStop(1, "rgba(39, 40, 32, 0.09)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);

  // Very subtle cotton-paper fiber stipple (deterministic)
  const rng = mulberry32(204810);
  ctx.fillStyle = "rgba(39, 40, 32, 0.018)";
  for (let i = 0; i < 6000; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const r = 0.8 + rng() * 1.4;
    ctx.fillRect(px, py, r, r);
  }

  const ink = "#272820";
  const scaleOuterR = 45.0; // mm

  // Fine outer arc hairline from -75° to +75° (in canvas coords, -90° is 12 o'clock)
  const startCanvasAngle = THREE.MathUtils.degToRad(-90 - 75);
  const endCanvasAngle = THREE.MathUtils.degToRad(-90 + 75);
  ctx.strokeStyle = "rgba(39, 40, 32, 0.28)";
  ctx.lineWidth = 0.24 * pxPerMm;
  ctx.beginPath();
  ctx.arc(half, half, scaleOuterR * pxPerMm, startCanvasAngle, endCanvasAngle, false);
  ctx.stroke();

  // Inner concentric fine reference arc at R = 39.6mm
  ctx.strokeStyle = "rgba(39, 40, 32, 0.14)";
  ctx.lineWidth = 0.16 * pxPerMm;
  ctx.beginPath();
  ctx.arc(half, half, (scaleOuterR - 5.4) * pxPerMm, startCanvasAngle, endCanvasAngle, false);
  ctx.stroke();

  const isRainBarometer = unitLabel === "RAIN MIN";
  const isDogFedDial = unitLabel === "DOG FED";

  // 2. Crisp tick marks from -75° to +75°
  ctx.strokeStyle = ink;
  ctx.lineCap = "butt";
  if (isDogFedDial) {
    // 3 bold, unmistakably legible stations 60° apart: HUNGRY · AM FED · PM FED
    const dogAngles = [-60, 0, 60];
    for (let i = 0; i <= 12; i++) {
      const deg = -60 + i * 10;
      const a = THREE.MathUtils.degToRad(deg);
      const isMajor = dogAngles.includes(deg);
      const tickLen = isMajor ? 6.4 : 2.2;
      const tickW = isMajor ? 0.85 : 0.24;
      const rOuter = scaleOuterR;
      const rInner = scaleOuterR - tickLen;
      ctx.strokeStyle = deg === -60 ? "#D94B2B" : isMajor ? "#2E6F4E" : ink;
      ctx.lineWidth = tickW * pxPerMm;
      ctx.beginPath();
      ctx.moveTo(half + rOuter * Math.sin(a) * pxPerMm, half - rOuter * Math.cos(a) * pxPerMm);
      ctx.lineTo(half + rInner * Math.sin(a) * pxPerMm, half - rInner * Math.cos(a) * pxPerMm);
      ctx.stroke();
    }
  } else if (isRainBarometer) {
    // Fable 5.2 barometer scale: 7 honest stations 25° apart (matching ~3° SG90 deadband)
    for (let i = 0; i <= 24; i++) {
      const v = i / 24;
      const a = THREE.MathUtils.degToRad(-75 + 150 * v);
      const isMajor = i % 4 === 0;
      const tickLen = isMajor ? 5.8 : 2.3;
      const tickW = isMajor ? 0.65 : 0.24;
      const rOuter = scaleOuterR;
      const rInner = scaleOuterR - tickLen;
      ctx.strokeStyle = isMajor && i === 0 ? "#D94B2B" : ink;
      ctx.lineWidth = tickW * pxPerMm;
      ctx.beginPath();
      ctx.moveTo(half + rOuter * Math.sin(a) * pxPerMm, half - rOuter * Math.cos(a) * pxPerMm);
      ctx.lineTo(half + rInner * Math.sin(a) * pxPerMm, half - rInner * Math.cos(a) * pxPerMm);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i <= 60; i++) {
      const v = i / 60;
      const a = THREE.MathUtils.degToRad(-75 + 150 * v);
      const isMajor = i % 6 === 0;
      const isMid = !isMajor && i % 3 === 0;
      const tickLen = isMajor ? 5.4 : isMid ? 3.2 : 2.2;
      const tickW = isMajor ? 0.55 : isMid ? 0.3 : 0.22;

      const rOuter = scaleOuterR;
      const rInner = scaleOuterR - tickLen;

      const x0 = half + rOuter * Math.sin(a) * pxPerMm;
      const y0 = half - rOuter * Math.cos(a) * pxPerMm;
      const x1 = half + rInner * Math.sin(a) * pxPerMm;
      const y1 = half - rInner * Math.cos(a) * pxPerMm;

      ctx.lineWidth = tickW * pxPerMm;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  // 3. Crisp IBM Plex Mono labels (radius 34.0mm)
  const labelRadiusMm = isDogFedDial ? 32.2 : isRainBarometer ? 33.4 : 34.5;
  const labelFontPx = Math.round((isDogFedDial ? 4.3 : isRainBarometer ? 4.4 : 5.1) * pxPerMm);
  ctx.fillStyle = ink;
  ctx.font = `600 ${labelFontPx}px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (isDogFedDial) {
    const stations: Array<{ deg: number; label: string; color: string }> = [
      { deg: -60, label: "HUNGRY", color: "#D94B2B" },
      { deg: 0, label: "AM FED", color: "#2E6F4E" },
      { deg: 60, label: "PM FED", color: "#2E6F4E" },
    ];
    for (const s of stations) {
      const a = THREE.MathUtils.degToRad(s.deg);
      const lx = half + labelRadiusMm * Math.sin(a) * pxPerMm;
      const ly = half - labelRadiusMm * Math.cos(a) * pxPerMm;
      ctx.fillStyle = s.color;
      ctx.fillText(s.label, lx, ly);
    }
  } else if (isRainBarometer) {
    const rainLabels = ["NOW", "15", "30", "45", "60", "90", "DRY"];
    for (let step = 0; step < rainLabels.length; step++) {
      const v = step / (rainLabels.length - 1);
      const a = THREE.MathUtils.degToRad(-75 + 150 * v);
      const lx = half + labelRadiusMm * Math.sin(a) * pxPerMm;
      const ly = half - labelRadiusMm * Math.cos(a) * pxPerMm;
      ctx.fillStyle = step === 0 ? "#D94B2B" : ink;
      ctx.fillText(rainLabels[step], lx, ly);
    }
  } else {
    for (let step = 0; step <= 5; step++) {
      const v = step / 5;
      const a = THREE.MathUtils.degToRad(-75 + 150 * v);
      const val = Math.round(scaleMax * v);
      const lx = half + labelRadiusMm * Math.sin(a) * pxPerMm;
      const ly = half - labelRadiusMm * Math.cos(a) * pxPerMm;
      ctx.fillText(String(val), lx, ly);
    }
  }

  // 4. Physical unit glyph below shaft (Y = -15.5 mm)
  const unitFontPx = Math.round(3.8 * pxPerMm);
  ctx.fillStyle = "rgba(39, 40, 32, 0.82)";
  ctx.font = `500 ${unitFontPx}px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(unitLabel, half, half + 15.5 * pxPerMm);

  // Delicate short rule beneath unit glyph
  ctx.strokeStyle = "rgba(39, 40, 32, 0.22)";
  ctx.lineWidth = 0.22 * pxPerMm;
  ctx.beginPath();
  ctx.moveTo(half - 5.5 * pxPerMm, half + 20.5 * pxPerMm);
  ctx.lineTo(half + 5.5 * pxPerMm, half + 20.5 * pxPerMm);
  ctx.stroke();

  // 5. Restrained maker's mark at Y = -31 mm
  const markFontPx = Math.round(2.45 * pxPerMm);
  ctx.fillStyle = "rgba(39, 40, 32, 0.48)";
  ctx.font = `500 ${markFontPx}px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(makerMark, half, half + 31.0 * pxPerMm);

  // Subtle recessed dark circle around Ø7.6mm shaft aperture so edge reads crisp
  ctx.fillStyle = "#1E1F1B";
  ctx.beginPath();
  ctx.arc(half, half, 3.85 * pxPerMm, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  cache.analogDials.set(key, tex);
  return tex;
}
