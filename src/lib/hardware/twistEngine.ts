import { COMPONENT_BY_ID } from "@/data/components";
import { STARTER_PRESETS } from "@/data/presets";
import { analyzeBom, generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import { ensureProductBrief } from "@/lib/hardware/vibeEngine";
import type {
  DeviceDesign,
  DistinctiveHardwareFeatures,
  FormFactorId,
  ProductBrief,
  TwistMutationId,
} from "@/types/hardware";

export interface TwistMutationMeta {
  id: TwistMutationId;
  label: string;
  shortHint: string;
}

export interface TwistAvailability {
  alreadySatisfied: boolean;
  statusNote: string;
}

export interface TwistResult {
  design: DeviceDesign;
  summary: string;
  addedPartNote: string;
  priceDeltaUsd: number;
  partnerId?: string;
  partnerName?: string;
}

export const TWIST_MUTATIONS: TwistMutationMeta[] = [
  {
    id: "kinetic",
    label: "Make it kinetic",
    shortHint: "Add a sweeping servo needle or moving indicator",
  },
  {
    id: "screenless",
    label: "Make it screenless",
    shortHint: "Remove screens; communicate with light, needle, or sound",
  },
  {
    id: "kid-friendly",
    label: "For a 6-year-old",
    shortHint: "Single big tactile action, soft TPU bumper, no loose magnets",
  },
  {
    id: "wall-mount",
    label: "Wall mount",
    shortHint: "Flush rear keyhole mount, remove stand feet",
  },
  {
    id: "crossbreed",
    label: "Crossbreed",
    shortHint: "Graft a second object's sensor or output onto this shell",
  },
];

interface CuratedCrossbreedSpec {
  partnerId: string;
  literalTitle: string;
  hook: string;
  summary: string;
  addedPartNote: string;
}

const CURATED_CROSSBREED_PAIRS: Record<string, CuratedCrossbreedSpec> = {
  wane: {
    partnerId: "magpie",
    literalTitle: "Color-Stealing Reading Lamp",
    hook: "Set Flip Lamp on any object to steal its color into the whole fluted glow column",
    summary:
      "Set Flip Lamp on any object to steal its color into the whole fluted glow column.",
    addedPartNote: "+ TCS34725 color eye",
  },
  omen: {
    partnerId: "sip",
    literalTitle: "Mug-Temp & Weather Needle",
    hook: "Park your mug beside Rain Dial and the vermilion needle sweeps HOT · SIP · COLD",
    summary:
      "Park your mug beside Rain Dial and the vermilion needle sweeps HOT · SIP · COLD.",
    addedPartNote: "+ MLX90614 IR eye",
  },
  sip: {
    partnerId: "omen",
    literalTitle: "Rain-Warning Coffee Coaster",
    hook: "Coffee Coaster's ceramic halo fills as rain approaches — knock the table to check",
    summary:
      "Coffee Coaster's ceramic halo fills as rain approaches — knock the table to check.",
    addedPartNote: "+ knock IMU & rain feed",
  },
  magpie: {
    partnerId: "loom",
    literalTitle: "Color-Stealing 4-Chord Stick",
    hook: "Every stolen color plays a four-voice chord through Color Wand's tail speaker",
    summary:
      "Every stolen color plays a four-voice chord through Color Wand's tail speaker.",
    addedPartNote: "+ 4 chord pads",
  },
  hearth: {
    partnerId: "sip",
    literalTitle: "Radar Glow & Mug-Temp Pad",
    hook: "Set your mug on Presence Light's frosted tile — its warm wash shifts from amber hot to ready",
    summary:
      "Set your mug on Presence Light's frosted tile — its warm wash shifts from amber hot to ready.",
    addedPartNote: "+ MLX90614 IR eye",
  },
  loom: {
    partnerId: "magpie",
    literalTitle: "Color-Tuned 4-Key Chord Synth",
    hook: "Touch Chord Pad to any paint, leaf, or book spine to retune its four chord keys by color",
    summary:
      "Touch Chord Pad to any paint, leaf, or book spine to retune its four chord keys by color.",
    addedPartNote: "+ TCS34725 color eye",
  },
  touchstone: {
    partnerId: "chit",
    literalTitle: "NFC Story & Receipt Keepsake Dock",
    hook: "Drop a wooden token on Story Dock to hear the story and print a 58mm paper keepsake",
    summary:
      "Drop a wooden token on Story Dock to hear the story and print a 58mm paper keepsake.",
    addedPartNote: "+ 58mm thermal printer",
  },
  chit: {
    partnerId: "touchstone",
    literalTitle: "NFC Token Receipt & Voice Printer",
    hook: "Tap a wooden NFC token onto Chit Printer's top deck to speak and print its dedicated slip",
    summary:
      "Tap a wooden NFC token onto Chit Printer's top deck to speak and print its dedicated slip.",
    addedPartNote: "+ NFC reader & I2S speaker",
  },
  plinth: {
    partnerId: "omen",
    literalTitle: "e-Ink & Brass-Needle Focus Timer",
    hook: "A physical brass needle sweeps remaining focus minutes alongside Focus Wedge's e-Ink face",
    summary:
      "A physical brass needle sweeps remaining focus minutes alongside Focus Wedge's e-Ink face.",
    addedPartNote: "+ SG90 brass needle",
  },
  beacon: {
    partnerId: "wane",
    literalTitle: "Glowing Off-Grid LoRa Pager",
    hook: "Trail Pager's warm light spine swells as teammates enter LoRa range — flip to ping camp",
    summary:
      "Trail Pager's warm light spine swells as teammates enter LoRa range — flip to ping camp.",
    addedPartNote: "+ RGBW glow spine & flip IMU",
  },
};

interface PartnerContributionSpec {
  partNote: string;
  literalSuffix: string;
  describeOnHost: (hostName: string, hostForm: FormFactorId) => string;
}

const PARTNER_PHYSICAL_CONTRIBUTION: Record<string, PartnerContributionSpec> = {
  wane: {
    partNote: "+ warm glow & flip IMU",
    literalSuffix: "Reading Glow",
    describeOnHost: (hostName) =>
      `Flip ${hostName} over to pour a 20-minute warm RGBW countdown along its shell.`,
  },
  omen: {
    partNote: "+ SG90 needle & knock IMU",
    literalSuffix: "Rain Needle",
    describeOnHost: (hostName) =>
      `Knock ${hostName} twice to sweep its grafted SG90 brass needle to live rain timing.`,
  },
  magpie: {
    partNote: "+ TCS34725 color eye",
    literalSuffix: "Color Sensor",
    describeOnHost: (hostName) =>
      `Touch ${hostName} against any surface to steal its color through Color Wand's TCS34725 eye.`,
  },
  sip: {
    partNote: "+ MLX90614 IR eye",
    literalSuffix: "Mug-Temp Eye",
    describeOnHost: (hostName) =>
      `${hostName} measures contactless mug and surface heat through Coffee Coaster's MLX90614 IR eye.`,
  },
  chit: {
    partNote: "+ 58mm thermal printer",
    literalSuffix: "Receipt Printer",
    describeOnHost: (hostName) =>
      `${hostName} feeds an ink-free 58mm thermal paper slip on every trigger.`,
  },
  touchstone: {
    partNote: "+ NFC reader & I2S speaker",
    literalSuffix: "NFC Audio",
    describeOnHost: (hostName) =>
      `Tap wooden NTAG215 tokens onto ${hostName} to switch rituals or play spoken audio.`,
  },
  beacon: {
    partNote: "+ 915MHz LoRa radio",
    literalSuffix: "LoRa Radio",
    describeOnHost: (hostName) =>
      `${hostName} sends 2-mile off-grid 915MHz LoRa pings to sibling units without Wi-Fi.`,
  },
  hearth: {
    partNote: "+ 24GHz mmWave radar",
    literalSuffix: "Presence Radar",
    describeOnHost: (hostName) =>
      `${hostName} wakes silently as you enter the room via Presence Light's 24GHz presence radar.`,
  },
  loom: {
    partNote: "+ 4 chord pads",
    literalSuffix: "4-Chord Synth",
    describeOnHost: (hostName) =>
      `${hostName} answers every trigger with four-voice polyphonic synth chords over I2S audio.`,
  },
  plinth: {
    partNote: "+ haptic detent dial",
    literalSuffix: "Focus Dial",
    describeOnHost: (hostName) =>
      `${hostName} gains Focus Wedge's weighted focus detents and silent DRV2605L haptic ticks.`,
  },
};

const FORM_FALLBACK_PARTNER: Record<FormFactorId, string> = {
  lantern: "magpie",
  gauge: "sip",
  wand: "loom",
  tray: "omen",
  desk: "omen",
  dial: "chit",
  field: "wane",
  tile: "sip",
};

const SIGNATURE_SENSOR_PRIORITY = [
  "micro-servo-sg90",
  "mmwave-24ghz-radar",
  "lora-915-radio",
  "mlx90614-ir-temp",
  "vl53l0x",
  "tcs34725-color",
  "ntag215-pack",
  "mpu6050-imu",
  "bme680",
  "lsm303agr",
  "neopixel-ring-24",
  "neopixel-stick-8",
  "neopixel-jewel",
] as const;

const GAUGE_SCALE_BY_ID: Record<string, { unit: string; max: number }> = {
  plinth: { unit: "MIN", max: 60 },
  hearth: { unit: "AIR", max: 100 },
  beacon: { unit: "KM", max: 5 },
  chit: { unit: "TASKS", max: 10 },
  loom: { unit: "BPM", max: 160 },
  touchstone: { unit: "VOL", max: 100 },
};

const SHOPPING_SLOT_BY_PART: Record<string, ProductBrief["shoppingSlots"][number]> = {
  "micro-servo-sg90": {
    slotId: "twist-servo",
    role: "Physical Needle Servo",
    query: "SG90 micro servo",
    preferredVendor: "adafruit",
    why: "180° micro servo sweeps a physical brass indicator needle without needing a glowing screen.",
    quantity: 1,
    meshPartId: "servo",
  },
  "neopixel-ring-24": {
    slotId: "twist-ring-24",
    role: "24-LED Warm Diffuser Ring",
    query: "NeoPixel Ring 24 RGBW warm white",
    preferredVendor: "adafruit",
    why: "Smooth warm-white + RGB halo communicates state cleanly without pixels or menus.",
    quantity: 1,
    meshPartId: "light-ring",
  },
  "neopixel-stick-8": {
    slotId: "twist-stick-8",
    role: "8-LED Warm Light Column",
    query: "NeoPixel Stick 8 RGBW warm white",
    preferredVendor: "adafruit",
    why: "Linear warm-white + RGB status bar conveys progress and alerts without a screen.",
    quantity: 1,
    meshPartId: "light-ring",
  },
  "drv2605l-haptic": {
    slotId: "twist-haptic",
    role: "Tactile Haptic Engine",
    query: "DRV2605L haptic",
    preferredVendor: "adafruit",
    why: "Delivers crisp physical clicks and pulses so you feel feedback without looking at glass.",
    quantity: 1,
    meshPartId: "audio",
  },
  "mmwave-24ghz-radar": {
    slotId: "twist-mmwave",
    role: "24GHz Presence Radar",
    query: "mmwave radar sensor",
    preferredVendor: "any",
    why: "Detects human approach and quiet room presence right through the shell with zero camera.",
    quantity: 1,
    meshPartId: "sensor",
  },
  "lora-915-radio": {
    slotId: "twist-lora",
    role: "915MHz Off-Grid LoRa Radio",
    query: "RFM95W LoRa 915MHz breakout",
    preferredVendor: "adafruit",
    why: "Exchanges 2-mile off-grid check-ins and status beacons without cell towers.",
    quantity: 1,
    meshPartId: "sensor",
  },
  "mlx90614-ir-temp": {
    slotId: "twist-mlx90614",
    role: "Contactless IR Temp Eye",
    query: "MLX90614 IR temperature sensor",
    preferredVendor: "adafruit",
    why: "Measures surface and mug temperature without contact through an open aperture.",
    quantity: 1,
    meshPartId: "optics",
  },
  "vl53l0x": {
    slotId: "twist-vl53l0x",
    role: "ToF Laser Distance Ranger",
    query: "VL53L0X time of flight",
    preferredVendor: "adafruit",
    why: "Measures millimeter range with an eye-safe 940nm infrared laser.",
    quantity: 1,
    meshPartId: "optics",
  },
  "tcs34725-color": {
    slotId: "twist-tcs34725",
    role: "RGB Pigment Sensor",
    query: "TCS34725 RGB color sensor",
    preferredVendor: "adafruit",
    why: "Captures real-world paint, leaf, and fabric colors with calibrated photodiodes.",
    quantity: 1,
    meshPartId: "optics",
  },
  "mpu6050-imu": {
    slotId: "twist-imu",
    role: "6-DoF Tilt & Flip IMU",
    query: "LSM6DS3TR-C IMU STEMMA QT",
    preferredVendor: "adafruit",
    why: "Senses hourglass flips, gentle taps, and tilt gestures over I2C.",
    quantity: 1,
    meshPartId: "sensor",
  },
  "ntag215-pack": {
    slotId: "twist-nfc",
    role: "NFC Token Reader",
    query: "RFID NFC reader",
    preferredVendor: "adafruit",
    why: "Triggers physical routines when wooden or paper NTAG215 tokens tap the surface.",
    quantity: 1,
    meshPartId: "sensor",
  },
  "thermal-printer-58mm": {
    slotId: "twist-printer",
    role: "58mm Thermal Receipt Printer",
    query: "mini thermal receipt printer",
    preferredVendor: "adafruit",
    why: "Prints crisp ink-free 58mm paper slips on demand.",
    quantity: 1,
    meshPartId: "display",
  },
  "max98357a-speaker": {
    slotId: "twist-speaker",
    role: "I2S Speaker & Amp",
    query: "MAX98357A I2S speaker",
    preferredVendor: "adafruit",
    why: "Drives rich spoken voice, chimes, and polyphonic synth chords from a compact speaker.",
    quantity: 1,
    meshPartId: "audio",
  },
  "bme680": {
    slotId: "twist-bme680",
    role: "Barometer & Air Sensor",
    query: "BME680 STEMMA",
    preferredVendor: "adafruit",
    why: "Tracks barometric pressure, humidity, and indoor air freshness on one I2C cable.",
    quantity: 1,
    meshPartId: "sensor",
  },
};

function cloneDesign(design: DeviceDesign): DeviceDesign {
  return {
    ...design,
    dimensions: { ...design.dimensions },
    display: {
      ...design.display,
      resolution: [design.display.resolution[0], design.display.resolution[1]],
    },
    controls: {
      ...design.controls,
      keyLabels: [...design.controls.keyLabels],
    },
    modules: {
      ...design.modules,
      sensorIds: [...design.modules.sensorIds],
    },
    features: design.features ? { ...design.features } : undefined,
    productBrief: design.productBrief
      ? {
          ...design.productBrief,
          antiFeatures: [...design.productBrief.antiFeatures],
          capabilityIds: [...design.productBrief.capabilityIds],
          howItWorks: [...design.productBrief.howItWorks],
          shoppingSlots: design.productBrief.shoppingSlots.map((slot) => ({ ...slot })),
        }
      : undefined,
    honestLimits: [...design.honestLimits],
    appliedTwists: design.appliedTwists ? [...design.appliedTwists] : undefined,
    stage1Tests: design.stage1Tests ? [...design.stage1Tests] : undefined,
  };
}

function getBaseLiteralTitle(design: DeviceDesign): string {
  if (design.literalTitle && design.literalTitle.trim().length > 0) {
    return design.literalTitle.trim();
  }
  return design.categoryLabel
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function withLiteralPrefix(base: string, prefix: string): string {
  if (base.toLowerCase().startsWith(prefix.toLowerCase())) {
    return base;
  }
  return `${prefix} ${base}`;
}

function getBaseId(designId: string): string {
  return designId.split("-x-")[0] ?? designId;
}

function getBaseName(name: string): string {
  return name.split("×")[0].trim() || name;
}

function hasActiveScreen(design: DeviceDesign): boolean {
  if (design.display.enabled) return true;
  return Boolean(
    design.modules.displayId && design.modules.displayId !== "thermal-printer-58mm"
  );
}

function appendUnique(list: string[], item: string): string[] {
  return list.includes(item) ? list : [...list, item];
}

function addShoppingSlotForPart(design: DeviceDesign, partId: string): void {
  const slot = SHOPPING_SLOT_BY_PART[partId];
  if (!slot || !design.productBrief) return;
  const exists = design.productBrief.shoppingSlots.some(
    (existing) =>
      existing.slotId === slot.slotId ||
      existing.query.toLowerCase() === slot.query.toLowerCase()
  );
  if (!exists) {
    design.productBrief.shoppingSlots = [
      ...design.productBrief.shoppingSlots.slice(0, 6),
      { ...slot },
    ];
  }
}

function recordAppliedTwist(design: DeviceDesign, mutation: TwistMutationId): void {
  const existing = design.appliedTwists ?? [];
  if (!existing.includes(mutation)) {
    design.appliedTwists = [...existing, mutation];
  }
}

function withTagSuffix(existingTag: string | undefined, suffix: string): string {
  if (!existingTag) return suffix;
  if (existingTag.toUpperCase().includes(suffix.toUpperCase())) return existingTag;
  const firstSegment = existingTag.split("·")[0]?.trim() || existingTag;
  return `${firstSegment} · ${suffix}`;
}

export function getSuggestedCrossbreedPartner(
  design: DeviceDesign,
  pool: DeviceDesign[] = STARTER_PRESETS,
  offset = 0
): DeviceDesign {
  const baseId = getBaseId(design.id);
  const candidates = pool.filter(
    (item) => item.id !== design.id && item.id !== baseId
  );
  if (candidates.length === 0) {
    return pool[0] ?? design;
  }

  const curatedId =
    CURATED_CROSSBREED_PAIRS[design.id]?.partnerId ??
    CURATED_CROSSBREED_PAIRS[baseId]?.partnerId ??
    FORM_FALLBACK_PARTNER[design.form];

  const preferred = candidates.find((item) => item.id === curatedId);
  const ordered = preferred
    ? [preferred, ...candidates.filter((item) => item.id !== preferred.id)]
    : candidates;

  const normalizedIdx = ((offset % ordered.length) + ordered.length) % ordered.length;
  return ordered[normalizedIdx];
}

export function getTwistAvailability(
  design: DeviceDesign,
  mutation: TwistMutationId,
  pool: DeviceDesign[] = STARTER_PRESETS
): TwistAvailability {
  switch (mutation) {
    case "kinetic": {
      const satisfied =
        design.form === "gauge" || Boolean(design.features?.hasServoNeedle);
      return {
        alreadySatisfied: satisfied,
        statusNote: satisfied
          ? "Already uses a sweeping brass needle"
          : "Adds an SG90 servo needle for physical motion",
      };
    }
    case "screenless": {
      const hasScreen = hasActiveScreen(design);
      const alreadyQuieted = Boolean(design.appliedTwists?.includes("screenless")) && !hasScreen;
      return {
        alreadySatisfied: alreadyQuieted,
        statusNote: alreadyQuieted
          ? "Quieted — reduced to subtle haptic or single-pulse cue"
          : !hasScreen
            ? "Already screenless — drop one rung to quieter touch/pulse"
            : "Removes the screen in favor of warm light and tactile feedback",
      };
    }
    case "kid-friendly": {
      const satisfied = Boolean(design.kidSafe && design.features?.hasKidBumper);
      return {
        alreadySatisfied: satisfied,
        statusNote: satisfied
          ? "Already simplified with soft bumper & no loose magnets"
          : "Adds a soft TPU bumper, thicker walls, and removes loose magnets",
      };
    }
    case "wall-mount": {
      const satisfied = Boolean(design.features?.wallMounted);
      return {
        alreadySatisfied: satisfied,
        statusNote: satisfied
          ? "Already configured with flush rear wall mount"
          : "Adds a flush rear brass keyhole bracket and removes stand feet",
      };
    }
    case "crossbreed": {
      const suggested = getSuggestedCrossbreedPartner(design, pool, 0);
      return {
        alreadySatisfied: false,
        statusNote: `Suggested pair: ${getBaseName(design.name)} × ${suggested.name}`,
      };
    }
  }
}

export function applyTwistMutation(
  design: DeviceDesign,
  mutation: TwistMutationId,
  partner?: DeviceDesign
): TwistResult {
  const beforeUsd = analyzeBom(design).totalPartsUsd;
  const next = cloneDesign(design);
  next.features = { ...(next.features ?? {}) };
  next.productBrief = ensureProductBrief(next);

  let summary = "";
  let addedPartNote = "No part changes";
  let partnerId: string | undefined;
  let partnerName: string | undefined;

  if (mutation === "kinetic") {
    if (next.form === "gauge" || next.features.hasServoNeedle) {
      return {
        design: next,
        summary: `${next.name} already uses a sweeping SG90 brass needle.`,
        addedPartNote: "No part changes",
        priceDeltaUsd: 0,
      };
    }

    const preserveOrganicSilhouette =
      next.form === "lantern" || next.form === "tray" || next.form === "wand";

    if (!next.modules.sensorIds.includes("micro-servo-sg90")) {
      next.modules.sensorIds.push("micro-servo-sg90");
    }
    next.features.hasServoNeedle = true;

    if (preserveOrganicSilhouette) {
      const unitByForm: Record<"lantern" | "tray" | "wand", { unit: string; max: number }> = {
        lantern: { unit: "MIN", max: 60 },
        tray: { unit: "°C", max: 90 },
        wand: { unit: "MM", max: 100 },
      };
      const scale = unitByForm[next.form as "lantern" | "tray" | "wand"];
      next.features.gaugeUnitLabel = next.features.gaugeUnitLabel ?? scale.unit;
      next.features.gaugeScaleMax = next.features.gaugeScaleMax ?? scale.max;
      next.physicalTag = withTagSuffix(next.physicalTag, "SERVO");
      next.literalTitle = withLiteralPrefix(
        getBaseLiteralTitle(next),
        "Servo-Needle",
      );
      next.tagline = `${next.tagline.replace(/\.$/, "")} — paired with a sweeping SG90 brass indicator needle.`;
      next.productBrief.howItWorks = appendUnique(
        next.productBrief.howItWorks,
        "A TowerPro SG90 9g micro servo translates live sensor state into quiet physical pointer motion."
      );
      addShoppingSlotForPart(next, "micro-servo-sg90");
      summary = `Added a physical SG90 servo needle to ${next.name} while preserving its ${next.form} silhouette.`;
      addedPartNote = "+ SG90 servo";
    } else {
      const removedScreen = hasActiveScreen(next);
      const removedPrinter =
        next.modules.displayId === "thermal-printer-58mm" ||
        Boolean(next.features.hasThermalPaperSlot);
      const scale = GAUGE_SCALE_BY_ID[getBaseId(next.id)] ?? { unit: "LVL", max: 100 };

      next.form = "gauge";
      next.world = "kinetic";
      next.dimensions = { width: 118, depth: 36, height: 118, radius: 59, wall: 2.4 };
      next.display = {
        ...next.display,
        enabled: false,
        theme: "gauge",
        subline: "ANALOG SERVO DIAL",
      };
      next.modules.displayId = null;
      if (
        next.modules.computeId === "feather-esp32s3-tft" ||
        next.modules.computeId === "m5stack-dial"
      ) {
        next.modules.computeId = "feather-esp32s3";
      }
      if (removedPrinter) {
        next.features.hasThermalPaperSlot = false;
        next.modules.sensorIds = next.modules.sensorIds.filter(
          (id) => id !== "thermal-printer-58mm"
        );
      }
      next.features.standAngleDeg = next.features.wallMounted ? 0 : 12;
      next.features.gaugeUnitLabel = scale.unit;
      next.features.gaugeScaleMax = scale.max;
      next.physicalTag = "NO SCREEN · SERVO";
      next.galleryHook = "Sweep every reading in brass";
      next.categoryLabel = "KINETIC SERVO DIAL";
      const strippedKineticBase = removedPrinter
        ? "Daily Task Dial"
        : getBaseLiteralTitle(next)
            .replace(/\b(e-?ink|oled|ips|screen)\b\s*/gi, "")
            .replace(/\s{2,}/g, " ")
            .trim();
      next.literalTitle = withLiteralPrefix(
        strippedKineticBase || "Analog Gauge",
        "Servo-Needle",
      );
      next.tagline = `${next.name} reimagined as an upright analog dial — a silent SG90 brass needle replaces pixels with physical motion.`;
      next.productBrief.antiFeatures = appendUnique(
        next.productBrief.antiFeatures,
        "No screen — ambient only"
      );
      next.productBrief.howItWorks = [
        `An SG90 9g micro servo sweeps a physical brass needle across a debossed ${scale.unit} arc and detaches PWM between moves so it rests silent.`,
        ...next.productBrief.howItWorks.slice(0, 3),
      ];
      next.productBrief.shoppingSlots = next.productBrief.shoppingSlots.filter(
        (slot) => slot.meshPartId !== "display"
      );
      addShoppingSlotForPart(next, "micro-servo-sg90");
      summary = `Transformed ${next.name} into an upright analog gauge driven by a sweeping SG90 servo needle.`;
      addedPartNote = removedPrinter
        ? "- thermal printer + SG90 servo"
        : removedScreen
        ? "- screen + SG90 servo"
        : "+ SG90 servo";
    }

    next.honestLimits = appendUnique(
      next.honestLimits,
      "Calibrate SG90 180° pulse bounds (500–2400µs) before seating the needle and detach PWM after each move to eliminate gear buzz."
    );
    recordAppliedTwist(next, "kinetic");
  } else if (mutation === "screenless") {
    if (!hasActiveScreen(next)) {
      // Fable 5.2 "Make it quieter": drop informing channel one rung (light/sound -> haptic or subtle pulse)
      const hasI2c0x5a = next.modules.sensorIds.includes("mlx90614-ir-temp");
      const removedSpeaker = next.modules.audioId === "max98357a-speaker";
      next.modules.audioId = hasI2c0x5a ? "piezo-buzzer" : "drv2605l-haptic";
      if (!hasI2c0x5a) {
        addShoppingSlotForPart(next, "drv2605l-haptic");
      }
      if (next.form === "tray") {
        next.features.hasThermalRing = false;
        next.modules.sensorIds = next.modules.sensorIds.filter((id) => id !== "neopixel-ring-24");
      } else if (next.form === "wand") {
        next.modules.sensorIds = next.modules.sensorIds.filter((id) => id !== "neopixel-stick-8");
      }
      next.physicalTag = withTagSuffix(next.physicalTag, "QUIETER");
      next.literalTitle = withLiteralPrefix(
        getBaseLiteralTitle(next),
        "Quiet-Pulse",
      );
      next.galleryHook =
        next.form === "gauge"
          ? "Knocks its answer like wood"
          : next.form === "tray"
            ? "One soft chime; zero glow"
            : "Whisper-quiet tactile pulse only";
      next.honestLimits = appendUnique(
        next.honestLimits,
        "Quieted mode drops visual/audio bandwidth — reports coarse state (ready vs. waiting) rather than exact numbers."
      );
      summary = `Quieted ${next.name} by one sensory rung — replacing bright output with subtle ${hasI2c0x5a ? "single chime" : "DRV2605L haptic pulse"}.`;
      addedPartNote = removedSpeaker
        ? "- speaker + silent haptic"
        : next.form === "tray"
          ? "- LED ring + quiet chime"
          : "+ silent haptic";
      recordAppliedTwist(next, "screenless");
    } else {
      const removedDisplayLabel =
        next.modules.displayId && COMPONENT_BY_ID[next.modules.displayId]
          ? COMPONENT_BY_ID[next.modules.displayId].shortName
          : next.display.tech === "eink"
          ? "e-Ink"
          : next.display.tech === "ips"
          ? "IPS screen"
          : "OLED";

      next.display.enabled = false;
      if (next.modules.displayId !== "thermal-printer-58mm") {
        next.modules.displayId = null;
      }
      if (next.modules.computeId === "feather-esp32s3-tft") {
        next.modules.computeId = "feather-esp32s3";
      } else if (next.modules.computeId === "m5stack-dial") {
        next.modules.computeId = "feather-esp32s3";
        next.modules.encoderId = "stemma-encoder";
        next.controls.hasEncoder = true;
      }

      const hasLightOrMotionOutput =
        next.modules.sensorIds.some((id) =>
          ["neopixel-ring-24", "neopixel-stick-8", "neopixel-jewel", "micro-servo-sg90"].includes(id)
        ) ||
        Boolean(
          next.features.hasServoNeedle ||
            next.features.hasFlutedChimney ||
            next.features.hasThermalRing ||
            next.features.hasThermalPaperSlot
        );

      const addedParts: string[] = [];
      if (!hasLightOrMotionOutput) {
        const innerDia = Math.min(next.dimensions.width, next.dimensions.depth) - 2 * next.dimensions.wall;
        const lightPart =
          (next.form === "dial" || next.form === "tray") && innerDia >= 76
            ? "neopixel-ring-24"
            : "neopixel-stick-8";
        next.modules.sensorIds.push(lightPart);
        next.features.hasAmbientLightMatrix = true;
        next.features.ambientGlowHex = next.features.ambientGlowHex ?? "#FF954B";
        addShoppingSlotForPart(next, lightPart);
        addedParts.push(lightPart === "neopixel-ring-24" ? "warm light ring" : "warm light bar");
      }

      if (!next.modules.audioId) {
        const hasI2c0x5a = next.modules.sensorIds.includes("mlx90614-ir-temp");
        next.modules.audioId = hasI2c0x5a ? "piezo-buzzer" : "drv2605l-haptic";
        if (!hasI2c0x5a) {
          addShoppingSlotForPart(next, "drv2605l-haptic");
        }
        addedParts.push(hasI2c0x5a ? "piezo chime" : "haptics");
      }

      next.physicalTag = "NO SCREEN · AMBIENT";
      next.galleryHook = "Feel the signal without pixels";
      const screenlessBase = getBaseLiteralTitle(next)
        .replace(/\b(e-?ink|oled|ips|screen-?free|screen)\b\s*/gi, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      next.literalTitle = withLiteralPrefix(
        screenlessBase || "Ambient Object",
        "Screen-Free",
      );
      next.productBrief.antiFeatures = appendUnique(
        next.productBrief.antiFeatures,
        "No screen — ambient only"
      );
      next.productBrief.shoppingSlots = next.productBrief.shoppingSlots.filter(
        (slot) => slot.meshPartId !== "display"
      );
      next.honestLimits = appendUnique(
        next.honestLimits,
        "Screenless feedback relies on diffused RGBW light and tactile pulses — keep NeoPixel brightness ≤45% for warm diffusion."
      );
      summary = `Removed the ${removedDisplayLabel} from ${next.name} and routed all feedback through warm light and touch.`;
      addedPartNote =
        addedParts.length > 0
          ? `- ${removedDisplayLabel} + ${addedParts.join(" & ")}`
          : `- ${removedDisplayLabel}`;
      recordAppliedTwist(next, "screenless");
    }
  } else if (mutation === "kid-friendly") {
    if (next.kidSafe && next.features.hasKidBumper) {
      return {
        design: next,
        summary: `${next.name} is already simplified with a soft TPU bumper and no loose magnets.`,
        addedPartNote: "No part changes",
        priceDeltaUsd: 0,
      };
    }

    const removedMagnets = next.modules.useMagnets;
    next.kidSafe = true;
    next.features.hasKidBumper = true;
    next.modules.useMagnets = false;
    next.printFilament = "PETG + TPU Bumper";
    next.dimensions.wall = Math.max(next.dimensions.wall, 2.8);

    // Round box corners cleanly without distorting circular/tubular silhouettes
    if (next.form === "field" || next.form === "desk" || next.form === "tile") {
      const maxCornerR = Math.floor(Math.min(next.dimensions.width, next.dimensions.depth) / 2);
      next.dimensions.radius = Math.min(maxCornerR, Math.max(next.dimensions.radius, 12));
    }

    // Simplify multi-key controls to one giant vermilion action button
    if (next.form !== "lantern" && next.form !== "tray" && next.form !== "gauge") {
      if (next.controls.keyCount > 1 || (next.controls.keyCount === 0 && next.form !== "dial")) {
        next.controls.keyCount = 1;
        next.controls.keyLabels = ["GO"];
        next.controls.accentKeyIndex = 0;
      }
    }

    if (next.finish !== "pla" && next.finish !== "ceramic") {
      next.finish = "ceramic";
    }

    next.physicalTag = "KID-SAFE · TPU BUMPER";
    next.literalTitle = withLiteralPrefix(
      getBaseLiteralTitle(next),
      "Kid-Friendly",
    );
    next.productBrief.antiFeatures = appendUnique(
      next.productBrief.antiFeatures,
      "Kid-droppable (no loose magnets)"
    );
    next.honestLimits = [
      "Concept design — prototype fit & durability must be verified before child use.",
      ...(next.form === "tray"
        ? [
            "Cocoa thermal guard: because mug bottoms read cooler than the drink inside, apply the mug offset minus an extra 10 °F caution margin and never label a drink 'safe'.",
          ]
        : []),
      "Kid-Safe shell: soft TPU perimeter bumper, >=2.8mm walls, captive M2.5 battery cover, and zero loose magnets.",
      ...next.honestLimits.filter(
        (line) =>
          !line.startsWith("Concept design — prototype fit") &&
          !line.startsWith("Kid-Safe shell:") &&
          !line.startsWith("Cocoa thermal guard:")
      ),
    ];
    summary = `Simplified ${next.name} for smaller hands with a soft TPU bumper, thicker walls, and zero loose magnets.`;
    addedPartNote = removedMagnets
      ? "- N52 magnets + TPU bumper"
      : "+ TPU bumper · 1-button shell";
    recordAppliedTwist(next, "kid-friendly");
  } else if (mutation === "wall-mount") {
    if (next.features.wallMounted) {
      return {
        design: next,
        summary: `${next.name} is already configured with a flush rear wall mount.`,
        addedPartNote: "No part changes",
        priceDeltaUsd: 0,
      };
    }

    next.features.wallMounted = true;
    next.features.standAngleDeg = 0;
    next.physicalTag = withTagSuffix(next.physicalTag, "WALL MOUNT");
    const wallBase = getBaseLiteralTitle(next)
      .replace(/\bwall-mounted\b\s*/gi, "")
      .replace(/\bwall\b\s*/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    next.literalTitle = withLiteralPrefix(
      wallBase || getBaseLiteralTitle(next),
      "Wall-Mounted",
    );
    next.productBrief.ritual = `${next.productBrief.ritual} Hang flush on a studio wall or entryway using the rear brass keyhole mount.`;
    next.honestLimits = appendUnique(
      next.honestLimits,
      "Flush rear keyhole mount accepts a single #6 wall screw or heavy-duty mounting strip; M2.5 inserts secure the backplate and desk stand feet are omitted."
    );
    summary = `Converted ${next.name} to a flush wall-mounted edition with a recessed rear keyhole bracket.`;
    addedPartNote =
      next.form === "gauge" ? "- stand feet + keyhole mount" : "+ rear keyhole mount";
    recordAppliedTwist(next, "wall-mount");
  } else if (mutation === "crossbreed") {
    const actualPartner =
      partner ?? getSuggestedCrossbreedPartner(design, STARTER_PRESETS, 0);
    partnerId = actualPartner.id;
    partnerName = actualPartner.name;

    const baseId = getBaseId(next.id);
    const baseName = getBaseName(next.name);
    const baseCodePrefix = next.code.split(/[–×-]/)[0]?.trim() || "DT";
    const partnerCodePrefix = actualPartner.code.split(/[–×-]/)[0]?.trim() || "XB";

    const graftedParts: string[] = [];
    const pf: DistinctiveHardwareFeatures = actualPartner.features ?? {};

    // Graft partner's defining hardware superpower while preserving host silhouette & dimensions
    if (pf.hasServoNeedle) {
      next.features.hasServoNeedle = true;
      next.features.gaugeUnitLabel =
        next.features.gaugeUnitLabel ?? pf.gaugeUnitLabel ?? "LVL";
      next.features.gaugeScaleMax =
        next.features.gaugeScaleMax ?? pf.gaugeScaleMax ?? 100;
      if (!next.modules.sensorIds.includes("micro-servo-sg90")) {
        next.modules.sensorIds.push("micro-servo-sg90");
        addShoppingSlotForPart(next, "micro-servo-sg90");
        graftedParts.push("SG90 servo");
      }
    }

    if (pf.hasThermalPaperSlot) {
      next.features.hasThermalPaperSlot = true;
      if (
        next.modules.displayId !== "thermal-printer-58mm" &&
        !next.modules.sensorIds.includes("thermal-printer-58mm")
      ) {
        if (!next.modules.displayId && !next.display.enabled) {
          next.modules.displayId = "thermal-printer-58mm";
        } else {
          next.modules.sensorIds.push("thermal-printer-58mm");
        }
        addShoppingSlotForPart(next, "thermal-printer-58mm");
        graftedParts.push("58mm thermal printer");
      }
    }

    if (pf.hasNfcLandingPad) {
      next.features.hasNfcLandingPad = true;
      if (!next.modules.sensorIds.includes("ntag215-pack")) {
        next.modules.sensorIds.push("ntag215-pack");
        addShoppingSlotForPart(next, "ntag215-pack");
        graftedParts.push("NFC token reader");
      }
    }

    if (pf.hasAntenna) {
      next.features.hasAntenna = true;
      if (!next.modules.sensorIds.includes("lora-915-radio")) {
        next.modules.sensorIds.push("lora-915-radio");
        addShoppingSlotForPart(next, "lora-915-radio");
        graftedParts.push("915MHz LoRa radio");
      }
    }

    if (pf.hasOpticalHead) {
      next.features.hasOpticalHead = true;
      if (!next.modules.sensorIds.includes("vl53l0x")) {
        next.modules.sensorIds.push("vl53l0x");
        addShoppingSlotForPart(next, "vl53l0x");
        graftedParts.push("VL53L0X ToF laser");
      }
    }

    if (pf.hasThermalRing) {
      next.features.hasThermalRing = true;
      next.features.ambientGlowHex = next.features.ambientGlowHex ?? pf.ambientGlowHex ?? "#FFB03E";
      if (!next.modules.sensorIds.includes("mlx90614-ir-temp")) {
        next.modules.sensorIds.push("mlx90614-ir-temp");
        addShoppingSlotForPart(next, "mlx90614-ir-temp");
        graftedParts.push("MLX90614 IR eye");
      }
    }

    if (pf.hasAmbientLightMatrix || pf.hasFlutedChimney) {
      next.features.hasAmbientLightMatrix = true;
      next.features.ambientGlowHex = next.features.ambientGlowHex ?? pf.ambientGlowHex ?? "#FF954B";
    }

    // Graft partner's signature sensor(s) not yet covered above
    const hostHasLightModule = next.modules.sensorIds.some((id) =>
      ["neopixel-ring-24", "neopixel-stick-8", "neopixel-jewel"].includes(id)
    );
    for (const candidateId of SIGNATURE_SENSOR_PRIORITY) {
      if (!actualPartner.modules.sensorIds.includes(candidateId)) continue;
      if (next.modules.sensorIds.includes(candidateId)) continue;
      // Avoid stacking two redundant LED bars/rings when host already glows
      if (
        hostHasLightModule &&
        ["neopixel-ring-24", "neopixel-stick-8", "neopixel-jewel"].includes(candidateId)
      ) {
        continue;
      }
      next.modules.sensorIds.push(candidateId);
      addShoppingSlotForPart(next, candidateId);
      const comp = COMPONENT_BY_ID[candidateId];
      graftedParts.push(comp?.shortName ?? candidateId);
      if (graftedParts.length >= 2) break;
    }

    // Graft partner's signature audio output (e.g., Chord Pad / Story Dock I2S synth & voice)
    if (
      actualPartner.modules.audioId === "max98357a-speaker" &&
      next.modules.audioId !== "max98357a-speaker"
    ) {
      next.modules.audioId = "max98357a-speaker";
      addShoppingSlotForPart(next, "max98357a-speaker");
      graftedParts.push("I2S speaker");
    }

    // Prevent magnet + compass saturation if crossbreeding introduces LSM303AGR
    if (next.modules.useMagnets && next.modules.sensorIds.includes("lsm303agr")) {
      next.modules.useMagnets = false;
    }

    next.id = `${baseId}-x-${actualPartner.id}`;
    next.name = `${baseName} × ${actualPartner.name}`;
    next.code = `${baseCodePrefix}×${partnerCodePrefix}`;
    next.silkscreenTop = `${next.code} // ${next.name.toUpperCase()}`;
    next.features.crossbreedPartnerName = actualPartner.name;

    const partnerBaseId = getBaseId(actualPartner.id);
    const exactCurated =
      CURATED_CROSSBREED_PAIRS[baseId]?.partnerId === partnerBaseId
        ? CURATED_CROSSBREED_PAIRS[baseId]
        : undefined;
    const partnerContrib = PARTNER_PHYSICAL_CONTRIBUTION[partnerBaseId];
    const graftedLabel = graftedParts.slice(0, 2).join(" & ");

    const concreteSummary = exactCurated
      ? exactCurated.summary
      : partnerContrib
      ? partnerContrib.describeOnHost(baseName, next.form)
      : graftedParts.length > 0
      ? `Grafted ${graftedParts.slice(0, 2).join(" and ")} from ${actualPartner.name} into ${baseName}'s ${next.form} shell.`
      : `Wired ${actualPartner.name}'s ${actualPartner.categoryLabel.toLowerCase()} ritual into ${baseName}'s ${next.form} body.`;

    const curatedHook = exactCurated
      ? exactCurated.hook
      : concreteSummary.replace(/\.$/, "");

    next.galleryHook = curatedHook;
    const hostLiteralBase = getBaseLiteralTitle(next).split(" + ")[0]?.trim() || getBaseLiteralTitle(next);
    next.literalTitle = exactCurated
      ? exactCurated.literalTitle
      : partnerContrib
      ? `${hostLiteralBase} + ${partnerContrib.literalSuffix}`
      : `${hostLiteralBase} + ${actualPartner.literalTitle ?? actualPartner.name}`;
    const baseTagHead = (next.physicalTag ?? next.form.toUpperCase()).split("·")[0].trim();
    const partnerTagHead = (actualPartner.physicalTag ?? actualPartner.form.toUpperCase())
      .split("·")[0]
      .trim();
    next.physicalTag = `${baseTagHead} × ${partnerTagHead}`;
    next.categoryLabel = `${baseName.toUpperCase()} × ${actualPartner.name.toUpperCase()} HYBRID`;
    next.tagline = `${curatedHook} — keeps ${baseName}'s ${next.form} geometry while grafting ${actualPartner.name}'s defining hardware.`;
    next.display = {
      ...next.display,
      headline: next.name.toUpperCase().slice(0, 18),
      subline: `${baseCodePrefix} × ${partnerCodePrefix} HYBRID`,
    };

    const mergedCaps = Array.from(
      new Set([
        ...next.productBrief.capabilityIds,
        ...(actualPartner.productBrief?.capabilityIds ?? []),
      ])
    ).slice(0, 5);
    next.productBrief.capabilityIds = mergedCaps;
    next.productBrief.moment = `${curatedHook}. Combines ${baseName}'s tactile ritual with ${actualPartner.name}'s sensing and expression.`;
    next.productBrief.ritual = `${next.productBrief.ritual} Now enriched with ${actualPartner.name}'s signature capability (${graftedParts.join(", ") || actualPartner.categoryLabel.toLowerCase()}).`;
    next.productBrief.howItWorks = [
      ...next.productBrief.howItWorks.slice(0, 2),
      ...(actualPartner.productBrief?.howItWorks.slice(0, 2) ?? []),
    ];

    next.honestLimits = [
      `Crossbreed fusion (${baseName} × ${actualPartner.name}): preserves ${baseName}'s ${next.form} shell; verify internal wire routing and I2C addresses before slicing.`,
      ...next.honestLimits.slice(0, 2),
    ];

    summary = concreteSummary;
    addedPartNote = exactCurated
      ? exactCurated.addedPartNote
      : partnerContrib
      ? partnerContrib.partNote
      : graftedLabel
      ? `+ ${graftedLabel}`
      : `+ ${actualPartner.name} firmware mode`;
    recordAppliedTwist(next, "crossbreed");
  }

  next.firmwareSnippet = generateFirmwareForDesign(next);
  const afterUsd = analyzeBom(next).totalPartsUsd;

  return {
    design: next,
    summary,
    addedPartNote,
    priceDeltaUsd: Math.round(afterUsd - beforeUsd),
    partnerId,
    partnerName,
  };
}
