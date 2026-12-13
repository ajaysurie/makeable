import { buildShoppingSlotsForDesign } from "@/data/capabilities";
import { DEFAULT_DESIGN, getPresetById } from "@/data/presets";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import type {
  BuildDepth,
  DeviceDesign,
  DisplayTech,
  DistinctiveHardwareFeatures,
  FormFactorId,
  LivingPlace,
  MaterialId,
  ObjectWorld,
  ProductBrief,
  RadioProfile,
  SparkVibeLevel,
  TactileFeel,
  VibeDialState,
} from "@/types/hardware";

export interface DialOption<T extends string> {
  id: T;
  label: string;
  short: string;
  hint: string;
}

export const VIBE_DIAL_META: {
  place: { label: string; prompt: string; options: DialOption<LivingPlace>[] };
  feel: { label: string; prompt: string; options: DialOption<TactileFeel>[] };
  depth: { label: string; prompt: string; options: DialOption<BuildDepth>[] };
  radio: { label: string; prompt: string; options: DialOption<RadioProfile>[] };
} = {
  place: {
    label: "Where it lives",
    prompt: "Pick the natural habitat for this object",
    options: [
      { id: "pocket", label: "Pocket", short: "Pocket", hint: "Everyday carry field companion" },
      { id: "desk", label: "Desk", short: "Desk", hint: "Weighted wedge or counter printer" },
      { id: "wall", label: "Wall / Room", short: "Wall", hint: "Slim magnetic tile or ambient light totem" },
      { id: "trail", label: "Trail", short: "Trail", hint: "Rugged off-grid radio or field scanner" },
    ],
  },
  feel: {
    label: "How it feels",
    prompt: "Choose the primary physical interaction",
    options: [
      { id: "still", label: "Still", short: "Still", hint: "Calm glanceable e-paper or warm ambient glow" },
      { id: "detent", label: "Detent", short: "Detent", hint: "Crisp 24-step rotary dial twist & click" },
      { id: "clack", label: "Clack", short: "Clack", hint: "Low-profile mechanical Choc switches" },
      { id: "point", label: "Point / Tap", short: "Point", hint: "Aim, scan, compass, or tap wooden NFC tokens" },
    ],
  },
  depth: {
    label: "Build depth",
    prompt: "Match your comfort at the workbench",
    options: [
      { id: "snap", label: "Snap (0 Solder)", short: "Snap", hint: "Plug-and-play STEMMA QT or M5 Dial" },
      { id: "tin", label: "Light Tin", short: "Tin", hint: "A handful of tidy header/switch joints" },
      { id: "wire", label: "Full Wire", short: "Wire", hint: "Point-to-point bench build with speaker/keys" },
      { id: "board", label: "Custom PCB", short: "PCB", hint: "2-layer JLCPCB handoff for a 15mm shell" },
    ],
  },
  radio: {
    label: "Radio life",
    prompt: "Decide how connected it should be",
    options: [
      { id: "hermit", label: "Hermit", short: "Hermit", hint: "100% offline — zero accounts, zero Wi-Fi" },
      { id: "glancer", label: "Glancer", short: "Glancer", hint: "Wakes briefly on Wi-Fi, sleeps for weeks" },
      { id: "companion", label: "Companion", short: "BLE", hint: "Pairs over BLE with your phone or laptop" },
      { id: "swarm", label: "Swarm", short: "Swarm", hint: "Direct ESP-NOW or off-grid LoRa between units" },
    ],
  },
};

export const SPARK_VIBE_META: Record<
  SparkVibeLevel,
  { level: SparkVibeLevel; label: string; subtitle: string; summary: string }
> = {
  1: {
    level: 1,
    label: "Braun Calm",
    subtitle: "Quiet restraint",
    summary: "Monochrome matte restraint, oiled walnut or ceramic, and zero visual noise.",
  },
  2: {
    level: 2,
    label: "Workshop Crisp",
    subtitle: "Honest instrument",
    summary: "Machined precision with clear legends and warm amber accents.",
  },
  3: {
    level: 3,
    label: "Field Studio",
    subtitle: "Tactile balance",
    summary: "Ceramic-matte casing paired with a single high-contrast vermilion action key.",
  },
  4: {
    level: 4,
    label: "Lab Translucent",
    subtitle: "Show the guts",
    summary: "Frosted polycarbonate shell celebrating the PCB, battery, and diffused glow inside.",
  },
  5: {
    level: 5,
    label: "Relic Playful",
    subtitle: "Bold & curious",
    summary: "Expressive translucent silhouette, vivid display or glow, and tactile playfulness.",
  },
};

export const DEFAULT_VIBE_DIALS: VibeDialState = {
  place: "desk",
  feel: "detent",
  depth: "tin",
  radio: "hermit",
  locks: {},
  kidSafe: false,
};

export interface SparkConceptCard {
  id: string;
  title: string;
  code: string;
  pitch: string;
  badge: string;
  nudge?: string;
  design: DeviceDesign;
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function makeCode(name: string, seedOffset = 0): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let prefix = "DT";
  if (words.length >= 2) {
    prefix = `${words[0][0]}${words[1][0]}`.toUpperCase();
  } else if (words.length === 1 && words[0].length >= 2) {
    prefix = `${words[0][0]}${words[0][Math.min(2, words[0].length - 1)]}`.toUpperCase();
  }
  const num = 8 + ((hashString(name) + seedOffset) % 88);
  return `${prefix}–${String(num).padStart(2, "0")}`;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "custom-device"
  );
}

function inferCapabilityIdsFromDesign(design: DeviceDesign): string[] {
  const caps = new Set<string>(design.productBrief?.capabilityIds ?? []);
  if (
    design.features?.hasThermalPaperSlot ||
    design.modules.displayId === "thermal-printer-58mm"
  ) {
    caps.add("thermal-printer");
  }
  if (design.features?.hasNfcLandingPad || design.modules.sensorIds.includes("ntag215-pack")) {
    caps.add("nfc-tokens");
  }
  if (
    design.features?.hasAmbientLightMatrix ||
    design.features?.hasFlutedChimney ||
    design.features?.hasThermalRing ||
    design.modules.sensorIds.includes("neopixel-jewel") ||
    design.modules.sensorIds.includes("neopixel-stick-8") ||
    design.modules.sensorIds.includes("neopixel-ring-24")
  ) {
    caps.add("ambient-glow");
  }
  if (design.features?.hasAntenna || design.modules.sensorIds.includes("lora-915-radio")) {
    caps.add("lora-offgrid");
  }
  if (design.modules.sensorIds.includes("mmwave-24ghz-radar")) {
    caps.add("mmwave-radar");
  }
  if (design.modules.sensorIds.includes("mlx90614-ir-temp")) {
    caps.add("thermal-ir");
  }
  if (design.display.enabled && design.display.tech === "eink") caps.add("epaper-ink");
  if (design.controls.hasEncoder) caps.add("rotary-ring");
  if (design.modules.audioId === "max98357a-speaker") caps.add("i2s-voice");
  if (design.modules.audioId === "drv2605l-haptic") caps.add("haptic-clicks");
  if (design.modules.sensorIds.includes("bme680")) caps.add("air-atmosphere");
  if (design.features?.hasOpticalHead || design.modules.sensorIds.includes("vl53l0x")) {
    caps.add("tof-laser");
  }
  if (
    design.modules.sensorIds.includes("lsm303agr") ||
    design.modules.sensorIds.includes("mpu6050-imu")
  ) {
    caps.add("imu-compass");
  }
  if (design.modules.computeId === "feather-rp2040") caps.add("offline-hermit");
  return Array.from(caps);
}

export function ensureProductBrief(
  design: DeviceDesign,
  overrides?: Partial<ProductBrief>
): ProductBrief {
  const existing = design.productBrief;
  const capabilityIds = Array.from(
    new Set(
      overrides?.capabilityIds ??
        (existing?.capabilityIds?.length
          ? existing.capabilityIds
          : inferCapabilityIdsFromDesign(design))
    )
  );

  const antiFeatures =
    overrides?.antiFeatures ??
    existing?.antiFeatures ??
    [
      "Zero phone app",
      ...(design.display.enabled ? [] : ["No screen — ambient only"]),
      ...(design.kidSafe ? ["Kid-droppable (no loose magnets)"] : []),
    ];

  const howItWorks =
    overrides?.howItWorks ??
    existing?.howItWorks ??
    [
      design.features?.hasFlutedChimney
        ? "Diffuses an 8-LED RGBW warm column through a 32-flute opal chimney with IMU flip-to-pour control."
        : design.features?.hasServoNeedle
        ? "Sweeps a physical brass pointer with an SG90 micro servo and detaches PWM so the dial rests silent."
        : design.features?.hasOpticalHead
        ? "Aims an 11-degree dual-lens optical nose for millimeter ToF ranging and RGB surface pigment sampling."
        : design.features?.hasThermalRing
        ? "Reads mug underside warmth via a contactless MLX90614 infrared eye and glows through a 24-LED bezel ring."
        : design.features?.hasThermalPaperSlot
        ? "Prints physical 58mm thermal tickets on demand with zero ink cartridges."
        : design.features?.hasNfcLandingPad
        ? "Reads passive NTAG215 wooden tokens right through the top landing pad."
        : design.features?.hasAmbientLightMatrix && !design.display.enabled
        ? "Expresses state silently through warm diffused RGBW light instead of a screen."
        : design.display.tech === "eink" && design.display.enabled
        ? "Holds printed-ink clarity on e-paper while drawing zero power between updates."
        : "Combines tactile physical controls with instant-boot embedded firmware.",
      design.features?.hasAntenna
        ? "Exchanges off-grid 915MHz LoRa packets miles across open terrain without cell towers."
        : "Runs self-contained on off-the-shelf breakouts with USB-C recharging.",
    ];

  return {
    moment: overrides?.moment ?? existing?.moment ?? design.tagline,
    ritual:
      overrides?.ritual ??
      existing?.ritual ??
      `Pick up ${design.name}, interact directly with its physical controls, and keep your phone in your pocket.`,
    antiFeatures,
    capabilityIds,
    howItWorks,
    shoppingSlots:
      overrides?.shoppingSlots && overrides.shoppingSlots.length > 0
        ? overrides.shoppingSlots
        : buildShoppingSlotsForDesign(design, capabilityIds),
  };
}

export function applyKidSafeMode(design: DeviceDesign, enabled: boolean): DeviceDesign {
  const isOrganicForm =
    design.form === "dial" ||
    design.form === "lantern" ||
    design.form === "gauge" ||
    design.form === "tray" ||
    design.form === "wand";
  const maxR = Math.floor(Math.min(design.dimensions.width, design.dimensions.depth) / 2);
  const nextLimits = design.honestLimits.filter(
    (line) => !line.startsWith("Kid-Safe shell:")
  );

  if (!enabled) {
    return {
      ...design,
      kidSafe: false,
      printFilament:
        design.printFilament === "PETG + TPU Bumper" ? "PLA Matte" : design.printFilament,
      honestLimits: nextLimits,
    };
  }

  return {
    ...design,
    kidSafe: true,
    modules: {
      ...design.modules,
      useMagnets: false,
    },
    dimensions: {
      ...design.dimensions,
      radius: isOrganicForm
        ? design.dimensions.radius
        : Math.min(maxR, Math.max(design.dimensions.radius, 12)),
      wall: Math.max(design.dimensions.wall, 2.6),
    },
    printFilament: "PETG + TPU Bumper",
    honestLimits: [
      "Kid-Safe shell: captive M2.5 battery door, >=12mm drop-safe corners, no loose magnets, TPU perimeter bumper, and 50% LED ceiling.",
      ...nextLimits,
    ],
  };
}

export function applySparkVibeLevel(
  design: DeviceDesign,
  level: SparkVibeLevel
): DeviceDesign {
  const finishByLevel: Record<SparkVibeLevel, MaterialId> = {
    1:
      design.form === "desk" || design.form === "dial" || design.form === "lantern"
        ? "walnut"
        : "ceramic",
    2: design.form === "tile" ? "pla" : "aluminum",
    3: "ceramic",
    4: "polycarbonate",
    5: design.form === "desk" ? "aluminum" : "polycarbonate",
  };

  const accentByLevel: Record<SparkVibeLevel, string> = {
    1: "#1F2937",
    2: "#D97706",
    3: "#FF5A1F",
    4: "#38BDF8",
    5: "#10B981",
  };

  const isOrganicForm =
    design.form === "dial" ||
    design.form === "lantern" ||
    design.form === "gauge" ||
    design.form === "tray" ||
    design.form === "wand";
  const maxR = Math.floor(Math.min(design.dimensions.width, design.dimensions.depth) / 2);
  const radiusByLevel: Record<SparkVibeLevel, number> = {
    1: isOrganicForm ? design.dimensions.radius : 6,
    2: isOrganicForm ? design.dimensions.radius : 8,
    3: isOrganicForm ? design.dimensions.radius : 10,
    4: isOrganicForm ? design.dimensions.radius : 12,
    5: isOrganicForm ? design.dimensions.radius : 14,
  };

  const nextRadius = isOrganicForm
    ? design.dimensions.radius
    : design.kidSafe
    ? Math.max(12, Math.min(maxR, radiusByLevel[level]))
    : Math.min(maxR, radiusByLevel[level]);

  return {
    ...design,
    sparkVibe: level,
    finish: finishByLevel[level],
    dimensions: {
      ...design.dimensions,
      radius: nextRadius,
    },
    controls: {
      ...design.controls,
      encoderKnurled: design.controls.hasEncoder ? level >= 2 : false,
    },
    display: {
      ...design.display,
      accentHex: accentByLevel[level],
    },
  };
}

function tuneDesignForDials(
  base: DeviceDesign,
  dials: VibeDialState
): { design: DeviceDesign; nudge?: string } {
  let design: DeviceDesign = {
    ...base,
    dimensions: { ...base.dimensions },
    display: { ...base.display },
    controls: { ...base.controls, keyLabels: [...base.controls.keyLabels] },
    modules: { ...base.modules, sensorIds: [...base.modules.sensorIds] },
    features: base.features ? { ...base.features } : undefined,
    productBrief: base.productBrief
      ? {
          ...base.productBrief,
          antiFeatures: [...base.productBrief.antiFeatures],
          capabilityIds: [...base.productBrief.capabilityIds],
          howItWorks: [...base.productBrief.howItWorks],
          shoppingSlots: base.productBrief.shoppingSlots.map((s) => ({ ...s })),
        }
      : undefined,
    honestLimits: [...base.honestLimits],
  };

  const nudges: string[] = [];

  const formByPlace: Record<LivingPlace, FormFactorId> = {
    pocket: "field",
    desk: "desk",
    wall: "tile",
    trail: dials.feel === "detent" ? "dial" : "field",
  };
  design.form = formByPlace[dials.place];

  if (design.form === "tile") {
    design.dimensions = { width: 104, depth: 104, height: 20, radius: 14, wall: 2.2 };
    design.modules.useMagnets = true;
  } else if (design.form === "desk") {
    design.dimensions = design.features?.hasThermalPaperSlot
      ? { width: 96, depth: 82, height: 52, radius: 8, wall: 2.8 }
      : { width: 128, depth: 62, height: 40, radius: 7, wall: 2.8 };
    design.modules.useMagnets = false;
  } else if (design.form === "dial") {
    design.dimensions = { width: 92, depth: 92, height: 34, radius: 46, wall: 2.6 };
    design.modules.useMagnets = false;
  } else {
    design.dimensions = { width: 114, depth: 66, height: 24, radius: 9, wall: 2.4 };
    design.modules.useMagnets = false;
  }

  if (dials.depth === "board") {
    design.buildMode = "custom-pcb";
    design.dimensions.height = Math.max(15, design.dimensions.height - 6);
  } else {
    design.buildMode = "breakouts";
  }

  if (dials.depth === "snap") {
    if (design.form === "dial" || dials.feel === "detent") {
      design.modules.computeId = "m5stack-dial";
      design.modules.displayId = null;
      design.modules.encoderId = null;
      design.modules.keysId = null;
      design.modules.audioId = null;
      design.display.enabled = true;
      design.display.tech = "ips";
      design.display.resolution = [240, 240];
      design.controls = {
        hasEncoder: true,
        encoderKnurled: true,
        keyCount: 0,
        keyLabels: [],
        accentKeyIndex: 0,
      };
      if (design.form !== "dial") {
        design.dimensions = { width: 88, depth: 88, height: 34, radius: 44, wall: 2.6 };
        design.form = "dial";
      }
      if (dials.feel === "clack") {
        nudges.push(
          "Snap (0-solder) mode swaps hand-soldered Choc keys for M5Stack Dial's touch + detent ring."
        );
      }
    } else {
      design.modules.computeId = "feather-esp32s3-tft";
      design.modules.displayId = null;
      design.modules.keysId = null;
      design.modules.encoderId = null;
      design.modules.audioId = null;
      design.display.enabled = true;
      design.display.tech = "ips";
      design.display.resolution = [240, 135];
      design.controls = {
        hasEncoder: false,
        encoderKnurled: false,
        keyCount: 3,
        keyLabels: ["PREV", "MODE", "OK"],
        accentKeyIndex: 2,
      };
      if (dials.feel === "clack") {
        nudges.push(
          "Snap (0-solder) uses Reverse TFT Feather's 3 onboard tactile buttons — flip Build Depth to Light Tin for Kailh Choc keys."
        );
      }
    }
  } else if (dials.feel === "clack") {
    design.modules.keysId = "kailh-choc-keys";
    design.controls.keyCount = design.controls.keyCount >= 1 ? design.controls.keyCount : 3;
    if (design.controls.keyLabels.length === 0) {
      design.controls.keyLabels =
        design.controls.keyCount === 1 ? ["PRINT"] : ["PREV", "NEXT", "GO"];
    }
  } else if (dials.feel === "detent") {
    design.controls.hasEncoder = true;
    design.controls.encoderKnurled = true;
    if (design.modules.computeId !== "m5stack-dial" && !design.modules.encoderId) {
      design.modules.encoderId = dials.depth === "wire" ? "bourns-pec11r" : "stemma-encoder";
    }
  } else if (dials.feel === "still") {
    design.controls.hasEncoder = false;
    design.controls.keyCount = 1;
    design.controls.keyLabels = design.features?.hasAmbientLightMatrix ? ["PULSE"] : ["WAKE"];
    design.modules.encoderId = null;
    design.modules.keysId = null;
    if (!design.features?.hasAmbientLightMatrix && !design.features?.hasThermalPaperSlot) {
      design.display.enabled = true;
      if (design.form === "tile") {
        design.modules.computeId = "xiao-esp32s3";
        design.modules.displayId = "eink-42-waveshare";
        design.display.tech = "eink";
        design.display.resolution = [400, 300];
      } else if (design.modules.computeId !== "m5stack-dial") {
        design.modules.displayId = "eink-29-wing";
        design.display.tech = "eink";
        design.display.resolution = [296, 128];
      }
    }
  } else if (dials.feel === "point") {
    if (
      !design.modules.sensorIds.includes("vl53l0x") &&
      !design.modules.sensorIds.includes("lsm303agr") &&
      !design.modules.sensorIds.includes("ntag215-pack")
    ) {
      design.modules.sensorIds.push(dials.place === "trail" ? "lsm303agr" : "vl53l0x");
    }
  }

  if (dials.radio === "hermit") {
    if (design.form === "tile" && design.modules.displayId === "eink-42-waveshare") {
      if (!design.modules.sensorIds.includes("bme680")) {
        design.modules.sensorIds.push("bme680");
      }
      nudges.push(
        "Hermit (offline) mode replaces Wi-Fi forecasts with a local BME680 barometric weather trend — flip Radio to Glancer for live transit/weather."
      );
    }
    if (
      dials.depth === "wire" &&
      design.form === "field" &&
      design.modules.audioId === "max98357a-speaker"
    ) {
      design.modules.computeId = "feather-rp2040";
    }
  } else if (dials.radio === "swarm") {
    if (design.modules.computeId === "feather-rp2040") {
      design.modules.computeId = "feather-esp32s3";
      nudges.push("Swarm peer-to-peer radio needs ESP-NOW/LoRa — upgraded MCU from RP2040 to ESP32-S3.");
    }
  } else if (dials.radio === "glancer" || dials.radio === "companion") {
    if (design.modules.computeId === "feather-rp2040") {
      design.modules.computeId = "feather-esp32s3";
      nudges.push("Wi-Fi / BLE sync switched compute from RP2040 to ESP32-S3.");
    }
  }

  if (design.modules.useMagnets && design.modules.sensorIds.includes("lsm303agr")) {
    design.modules.useMagnets = false;
    nudges.push("Disabled rear N52 magnets so they never skew the LSM303AGR compass heading.");
  }

  if (dials.kidSafe) {
    design = applyKidSafeMode(design, true);
  }

  design.productBrief = ensureProductBrief(design);
  design.firmwareSnippet = generateFirmwareForDesign(design);
  return { design, nudge: nudges.length > 0 ? nudges[0] : undefined };
}

interface ConceptSeed {
  title: string;
  categoryLabel: string;
  pitch: string;
  headline: string;
  subline: string;
  finish: MaterialId;
  badge: string;
  basePresetId: string;
  extraSensors?: string[];
  preferredAudio?: string | null;
  keyLabels?: string[];
  displayEnabled?: boolean;
  features?: DistinctiveHardwareFeatures;
  capabilityIds?: string[];
}

const CONCEPT_DECK: Record<LivingPlace, ConceptSeed[]> = {
  pocket: [
    {
      title: "Beacon",
      categoryLabel: "OFF-GRID LORA PAGER",
      pitch: "Anodized 2-mile 915MHz LoRa communicator with stubby antenna, compass bearing, and glove-friendly preset keys.",
      headline: "LORA 915 MHZ",
      subline: "CAMP · 1.4 KM NE",
      finish: "aluminum",
      badge: "Off-Grid Radio",
      basePresetId: "beacon",
      features: { hasAntenna: true },
      capabilityIds: ["lora-offgrid", "imu-compass", "haptic-clicks"],
      keyLabels: ["PING", "MSG", "SEND"],
    },
    {
      title: "Loom",
      categoryLabel: "EXPOSED-PCB SYNTH DECK",
      pitch: "Smoked polycarbonate pocket chord & drum machine with 4 Kailh Choc keys and instant-boot RP2040 I2S audio.",
      headline: "F MAJ7 · 96 BPM",
      subline: "LO-FI TAPE KIT",
      finish: "polycarbonate",
      badge: "Audio Toy",
      basePresetId: "loom",
      preferredAudio: "max98357a-speaker",
      capabilityIds: ["i2s-voice", "rotary-ring", "offline-hermit"],
      keyLabels: ["I", "IV", "V", "vi"],
    },
    {
      title: "Hush Pebble",
      categoryLabel: "SCREENLESS HAPTIC PACER",
      pitch: "Zero-screen palm stone that guides 4-7-8 breathing through silent LRA heartbeat pulses and warm amber shimmer.",
      headline: "BREATHE 6 BPM",
      subline: "EYES CLOSED",
      finish: "ceramic",
      badge: "Screenless Ritual",
      basePresetId: "hearth",
      displayEnabled: false,
      preferredAudio: "drv2605l-haptic",
      features: { hasAmbientLightMatrix: true, ambientGlowHex: "#F59E0B" },
      capabilityIds: ["haptic-clicks", "ambient-glow", "offline-hermit"],
      keyLabels: ["PULSE"],
    },
    {
      title: "Laser Scout",
      categoryLabel: "POCKET TOF TRICORDER",
      pitch: "Eye-safe 940nm infrared laser ruler + VOC air sniffer for curious kids, woodshops, and field notes.",
      headline: "DIST 412 MM",
      subline: "AIR 96% PURE",
      finish: "polycarbonate",
      badge: "Field Sensor",
      basePresetId: "loom",
      extraSensors: ["vl53l0x", "bme680", "neopixel-jewel"],
      capabilityIds: ["tof-laser", "air-atmosphere", "ambient-glow"],
      keyLabels: ["LASER", "AIR", "LAMP"],
    },
  ],
  desk: [
    {
      title: "Chit",
      categoryLabel: "ONE-BUTTON PAPER PRINTER",
      pitch: "Matte ceramic wedge with a 58mm thermal tear-bar and ONE giant vermilion key that prints daily paper missions.",
      headline: "PRINT CHIT",
      subline: "58MM THERMAL ROLL",
      finish: "ceramic",
      badge: "Paper Output",
      basePresetId: "chit",
      displayEnabled: false,
      features: { hasThermalPaperSlot: true },
      capabilityIds: ["thermal-printer", "wifi-glance", "haptic-clicks"],
      keyLabels: ["PRINT"],
    },
    {
      title: "Touchstone",
      categoryLabel: "NFC AUDIO & STORY DOCK",
      pitch: "Screen-free oiled-walnut dock — set a carved wooden token onto the brass ring to launch albums, stories, or ambient rain.",
      headline: "TOUCHSTONE",
      subline: "DROP TOKEN TO PLAY",
      finish: "walnut",
      badge: "NFC Ritual",
      basePresetId: "touchstone",
      displayEnabled: false,
      features: { hasNfcLandingPad: true, hasAmbientLightMatrix: true, ambientGlowHex: "#F5A65B" },
      capabilityIds: ["nfc-tokens", "i2s-voice", "ambient-glow", "rotary-ring"],
    },
    {
      title: "Plinth",
      categoryLabel: "WALNUT E-PAPER MONOLITH",
      pitch: "Glare-free e-paper deep-work wedge with a heavy brass detent dial and silent haptic clicks that lasts months.",
      headline: "45:00 DEEP",
      subline: "NO DISTRACTIONS",
      finish: "walnut",
      badge: "Calm Tech",
      basePresetId: "plinth",
      preferredAudio: "drv2605l-haptic",
      capabilityIds: ["epaper-ink", "rotary-ring", "haptic-clicks"],
    },
    {
      title: "Sip Sentinel",
      categoryLabel: "THERMAL TEA GUARDIAN",
      pitch: "Contactless IR eye aimed at your mug — glows amber until coffee cools to the exact 62°C sweet spot.",
      headline: "MUG 63°C READY",
      subline: "PERFECT SIP ZONE",
      finish: "ceramic",
      badge: "Heat Vision",
      basePresetId: "sip",
      displayEnabled: false,
      features: { hasThermalRing: true, dishDepthMm: 5.6, ambientGlowHex: "#FFB03E" },
      preferredAudio: "piezo-buzzer",
      capabilityIds: ["thermal-ir", "ambient-glow", "offline-hermit"],
    },
  ],
  wall: [
    {
      title: "Hearth",
      categoryLabel: "SCREENLESS RADAR TOTEM",
      pitch: "Frosted translucent presence stone with 24GHz mmWave radar & VOC air sense — wakes as you walk in with warm light.",
      headline: "PRESENCE WARM",
      subline: "CO2 CLEAR · 6 BPM",
      finish: "polycarbonate",
      badge: "mmWave Ambient",
      basePresetId: "hearth",
      displayEnabled: false,
      features: { hasAmbientLightMatrix: true, ambientGlowHex: "#FA8231" },
      capabilityIds: ["mmwave-radar", "ambient-glow", "air-atmosphere"],
      keyLabels: ["PULSE"],
    },
    {
      title: "Barometer Slate",
      categoryLabel: "OFFLINE STORM GLASS",
      pitch: "Zero-Wi-Fi magnetic e-paper tile plotting local 24-hour barometric storm trends using a BME680 sensor.",
      headline: "1014 HPA ↘",
      subline: "STORM APPROACHING",
      finish: "ceramic",
      badge: "Storm Glass",
      basePresetId: "plinth",
      extraSensors: ["bme680"],
      capabilityIds: ["epaper-ink", "air-atmosphere", "offline-hermit"],
      keyLabels: ["SYNC"],
    },
    {
      title: "Sibling Lantern",
      categoryLabel: "PAIRED ROOM-TO-ROOM GLOW",
      pitch: "Two frosted ESP-NOW light tiles that sync instantly across rooms — tap yours to send a warm sunset pulse downstairs.",
      headline: "SIBLING LINKED",
      subline: "DINNER READY",
      finish: "polycarbonate",
      badge: "ESP-NOW Pair",
      basePresetId: "hearth",
      displayEnabled: false,
      features: { hasAmbientLightMatrix: true, ambientGlowHex: "#F472B6" },
      capabilityIds: ["esp-now", "ambient-glow", "haptic-clicks"],
      keyLabels: ["SEND"],
    },
    {
      title: "Sun & Tide",
      categoryLabel: "COASTAL E-INK ALMANAC",
      pitch: "Minimalist astronomical tide curve, moon phase, and golden-hour countdown framed in matte ceramic.",
      headline: "HIGH 17:42",
      subline: "WAXING GIBBOUS",
      finish: "ceramic",
      badge: "Almanac",
      basePresetId: "plinth",
      capabilityIds: ["epaper-ink", "wifi-glance"],
      keyLabels: ["SYNC"],
    },
  ],
  trail: [
    {
      title: "Beacon",
      categoryLabel: "OFF-GRID LORA PAGER",
      pitch: "2-mile off-grid 915MHz LoRa transceiver with stubby antenna, compass heading, and ski-glove preset keys.",
      headline: "LORA 915 MHZ",
      subline: "LIFT 4 · 1.2 KM N",
      finish: "aluminum",
      badge: "LoRa Radio",
      basePresetId: "beacon",
      extraSensors: ["lsm303agr", "lora-915-radio"],
      features: { hasAntenna: true },
      capabilityIds: ["lora-offgrid", "imu-compass", "haptic-clicks"],
      keyLabels: ["PING", "MSG", "SEND"],
    },
    {
      title: "Wayfinder Puck",
      categoryLabel: "NFC COMPASS RELIC",
      pitch: "Frosted round compass relic that unlocks hidden park bearings whenever kids tap an NTAG215 trail sticker.",
      headline: "NORTH 014°",
      subline: "CEDAR CACHE",
      finish: "polycarbonate",
      badge: "NFC Wayfinder",
      basePresetId: "touchstone",
      extraSensors: ["lsm303agr", "ntag215-pack"],
      features: { hasNfcLandingPad: true },
      capabilityIds: ["nfc-tokens", "imu-compass", "haptic-clicks"],
    },
    {
      title: "Ridge Glass",
      categoryLabel: "ALTIMETER & STORM METER",
      pitch: "Anodized pocket barometer + laser distance scout tracking summit climb and sudden weather fronts offline.",
      headline: "ALT 1,420 M",
      subline: "PRESSURE STEADY",
      finish: "aluminum",
      badge: "Alpine Sensor",
      basePresetId: "beacon",
      extraSensors: ["bme680", "vl53l0x"],
      capabilityIds: ["air-atmosphere", "tof-laser", "offline-hermit"],
      keyLabels: ["ALT", "LASER", "LOG"],
    },
    {
      title: "Night Compass",
      categoryLabel: "STARGAZER BEACON",
      pitch: "Red-light-safe stargazing azimuth dial with dimmable NeoPixel chart lamp and silent haptic North click.",
      headline: "AZ 215° SW",
      subline: "ORION RISING",
      finish: "aluminum",
      badge: "Astro Tool",
      basePresetId: "touchstone",
      extraSensors: ["lsm303agr", "neopixel-jewel"],
      preferredAudio: "drv2605l-haptic",
      features: { hasAmbientLightMatrix: true, ambientGlowHex: "#EF4444" },
      capabilityIds: ["imu-compass", "ambient-glow", "haptic-clicks"],
    },
  ],
};

export function dealSparkConcepts(
  dials: VibeDialState,
  seed = 0
): SparkConceptCard[] {
  const pool = CONCEPT_DECK[dials.place];
  const cards: SparkConceptCard[] = [];

  for (let i = 0; i < 3; i++) {
    const item = pool[(i + seed) % pool.length];
    const presetBase = getPresetById(item.basePresetId) ?? DEFAULT_DESIGN;
    const code = makeCode(item.title, seed + i * 3);

    const seededDesign: DeviceDesign = {
      ...presetBase,
      id: `${slugify(item.title)}-${seed + i}`,
      code,
      name: item.title,
      categoryLabel: item.categoryLabel,
      tagline: item.pitch,
      prompt: `${item.title}: ${item.pitch}`,
      finish: item.finish,
      silkscreenTop: `${code} // ${item.title.toUpperCase()}`,
      display: {
        ...presetBase.display,
        enabled: item.displayEnabled ?? presetBase.display.enabled,
        headline: item.headline,
        subline: item.subline,
      },
      controls: {
        ...presetBase.controls,
        keyLabels: item.keyLabels ?? presetBase.controls.keyLabels,
        keyCount: (item.keyLabels
          ? ([0, 1, 3, 4].includes(item.keyLabels.length)
              ? item.keyLabels.length
              : 3)
          : presetBase.controls.keyCount) as 0 | 1 | 3 | 4,
      },
      modules: {
        ...presetBase.modules,
        sensorIds: item.extraSensors
          ? Array.from(new Set([...item.extraSensors]))
          : [...presetBase.modules.sensorIds],
        audioId:
          item.preferredAudio !== undefined ? item.preferredAudio : presetBase.modules.audioId,
      },
      features: item.features ?? presetBase.features,
      productBrief: presetBase.productBrief
        ? {
            ...presetBase.productBrief,
            moment: item.pitch,
            capabilityIds: item.capabilityIds ?? presetBase.productBrief.capabilityIds,
          }
        : undefined,
      synthesizedBy: "local",
    };

    const { design, nudge } = tuneDesignForDials(seededDesign, dials);

    cards.push({
      id: design.id,
      title: item.title,
      code,
      pitch: item.pitch,
      badge: item.badge,
      nudge,
      design,
    });
  }

  return cards;
}

export function breedDesigns(parentA: DeviceDesign, parentB: DeviceDesign): DeviceDesign {
  const firstWord = parentA.name.split(/\s+/)[0] || "Makeable";
  const secondWord =
    parentB.name.split(/\s+/).slice(-1)[0] ||
    parentB.name.split(/\s+/)[0] ||
    "Hybrid";
  const hybridName =
    firstWord.toLowerCase() === secondWord.toLowerCase()
      ? `${firstWord} Mk II`
      : `${firstWord} ${secondWord}`;
  const code = makeCode(hybridName, 7);

  const mergedSensors = Array.from(
    new Set([...parentA.modules.sensorIds, ...parentB.modules.sensorIds])
  ).slice(0, 3);

  const useMagnets =
    (parentA.modules.useMagnets || parentB.modules.useMagnets) &&
    !mergedSensors.includes("lsm303agr");

  const useParentBDisplay = parentB.modules.displayId !== null;
  const computeId =
    parentA.modules.computeId === "m5stack-dial" && parentB.modules.keysId
      ? "feather-esp32s3"
      : parentA.modules.computeId;

  const displayId =
    computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft"
      ? null
      : useParentBDisplay
      ? parentB.modules.displayId
      : parentA.modules.displayId;

  const encoderId =
    computeId === "m5stack-dial"
      ? null
      : parentA.modules.encoderId ?? parentB.modules.encoderId;

  const keysId =
    computeId === "m5stack-dial"
      ? null
      : parentB.modules.keysId ?? parentA.modules.keysId;

  const isNonBoxParentA =
    parentA.form === "lantern" ||
    parentA.form === "gauge" ||
    parentA.form === "tray" ||
    parentA.form === "wand";

  const dimensions = isNonBoxParentA
    ? { ...parentA.dimensions }
    : (() => {
        const width = Math.max(parentA.dimensions.width, parentB.dimensions.width, 92);
        const depth = Math.max(
          Math.round((parentA.dimensions.depth + parentB.dimensions.depth) / 2),
          62
        );
        const height = Math.max(parentA.dimensions.height, 24);
        const maxR = Math.floor(Math.min(width, depth) / 2);
        return {
          width,
          depth,
          height,
          radius: Math.min(
            maxR,
            Math.round((parentA.dimensions.radius + parentB.dimensions.radius) / 2)
          ),
          wall: Math.max(parentA.dimensions.wall, parentB.dimensions.wall),
        };
      })();

  const mergedFeatures: DistinctiveHardwareFeatures = {
    hasAntenna: Boolean(parentA.features?.hasAntenna || parentB.features?.hasAntenna),
    hasThermalPaperSlot: Boolean(
      parentA.features?.hasThermalPaperSlot || parentB.features?.hasThermalPaperSlot
    ),
    hasNfcLandingPad: Boolean(
      parentA.features?.hasNfcLandingPad || parentB.features?.hasNfcLandingPad
    ),
    hasAmbientLightMatrix: Boolean(
      parentA.features?.hasAmbientLightMatrix || parentB.features?.hasAmbientLightMatrix
    ),
    hasFlutedChimney: Boolean(parentA.features?.hasFlutedChimney),
    hasServoNeedle: Boolean(
      parentA.features?.hasServoNeedle || parentB.features?.hasServoNeedle
    ),
    hasOpticalHead: Boolean(
      parentA.features?.hasOpticalHead || parentB.features?.hasOpticalHead
    ),
    hasThermalRing: Boolean(
      parentA.features?.hasThermalRing || parentB.features?.hasThermalRing
    ),
    fluteCount: parentA.features?.fluteCount,
    standAngleDeg: parentA.features?.standAngleDeg ?? parentB.features?.standAngleDeg,
    dishDepthMm: parentA.features?.dishDepthMm,
    headAngleDeg: parentA.features?.headAngleDeg ?? parentB.features?.headAngleDeg,
    gaugeUnitLabel: parentA.features?.gaugeUnitLabel ?? parentB.features?.gaugeUnitLabel,
    gaugeScaleMax: parentA.features?.gaugeScaleMax ?? parentB.features?.gaugeScaleMax,
    ambientGlowHex: parentA.features?.ambientGlowHex ?? parentB.features?.ambientGlowHex,
    crossbreedPartnerName: parentB.name,
  };

  const mergedCaps = Array.from(
    new Set([
      ...(parentA.productBrief?.capabilityIds ?? []),
      ...(parentB.productBrief?.capabilityIds ?? []),
    ])
  ).slice(0, 4);

  const hybrid: DeviceDesign = {
    ...parentA,
    id: slugify(hybridName),
    code,
    name: hybridName,
    categoryLabel: `${parentA.categoryLabel.split(" ")[0]} × ${parentB.categoryLabel.split(" ").slice(-1)[0]}`,
    tagline: `Hybrid silhouette of ${parentA.name} crossed with the tactile controls & superpowers of ${parentB.name}.`,
    prompt: `Crossbreed ${parentA.name} (${parentA.form}, ${parentA.finish}) with ${parentB.name} (${parentB.controls.keyCount} keys).`,
    form: parentA.form,
    finish: parentB.finish,
    dimensions,
    sparkVibe: Math.min(
      5,
      Math.max(1, Math.round((parentA.sparkVibe + parentB.sparkVibe) / 2))
    ) as SparkVibeLevel,
    display: {
      ...(useParentBDisplay ? parentB.display : parentA.display),
      enabled: parentA.display.enabled || parentB.display.enabled,
      headline: hybridName.toUpperCase(),
      subline: `${parentA.code} × ${parentB.code}`,
    },
    controls: {
      hasEncoder: Boolean(encoderId) || computeId === "m5stack-dial",
      encoderKnurled: parentA.controls.encoderKnurled || parentB.controls.encoderKnurled,
      keyCount: keysId ? (parentB.controls.keyCount || parentA.controls.keyCount || 3) : 0,
      keyLabels: keysId
        ? parentB.controls.keyLabels.length > 0
          ? parentB.controls.keyLabels
          : ["MODE", "NEXT", "OK"]
        : [],
      accentKeyIndex: parentB.controls.accentKeyIndex,
    },
    modules: {
      computeId,
      displayId,
      encoderId,
      keysId,
      sensorIds: mergedSensors,
      audioId: parentB.modules.audioId ?? parentA.modules.audioId,
      batteryId: parentA.modules.batteryId ?? parentB.modules.batteryId ?? "lipo-1200",
      useMagnets,
    },
    features: mergedFeatures,
    silkscreenTop: `${code} // ${hybridName.toUpperCase()}`,
    honestLimits: [
      `Hybrid bred from ${parentA.name} and ${parentB.name}; verify internal wiring clearance before slicing.`,
      ...parentB.honestLimits.slice(0, 2),
    ],
    kidSafe: Boolean(parentA.kidSafe || parentB.kidSafe),
    synthesizedBy: "local",
  };

  hybrid.productBrief = ensureProductBrief(hybrid, {
    moment: `Fuses the physical ritual of ${parentA.name} with the capabilities of ${parentB.name}.`,
    capabilityIds: mergedCaps,
  });
  hybrid.firmwareSnippet = generateFirmwareForDesign(hybrid);
  return hybrid.kidSafe ? applyKidSafeMode(hybrid, true) : hybrid;
}

export function synthesizeLocalDesign(
  prompt: string,
  base: DeviceDesign = DEFAULT_DESIGN,
  dials?: VibeDialState
): DeviceDesign {
  const cleanPrompt = prompt.trim();
  const q = cleanPrompt.toLowerCase();

  // Detect non-box sculptural forms first before falling back to box archetypes
  const isLantern =
    /\b(lantern|hourglass|bedside\s+lamp|candle|night\s*light|fluted|chimney|mood\s+lamp|sunset\s+lamp)\b/.test(
      q
    );
  const isGauge =
    /\b(gauge|needle|voltmeter|analog\s+meter|servo\s+dial|barometer|tide\s+meter|tachometer|kinetic\s+meter|pointer)\b/.test(
      q
    );
  const isTray =
    /\b(coaster|tray|espresso\s+pad|mug\s+warmer|tea\s+dish|valet\s+dish|catchall|landing\s+dish|cup\s+sensor)\b/.test(
      q
    );
  const isWand =
    /\b(wand|baton|color\s+picker|rangefinder|laser\s+measure|scanner\s+stick|tricorder|pointer\s+tool|optical\s+scope)\b/.test(
      q
    );

  // Detect rich, non-generic hardware archetypes
  const isPrinter = /\b(print|printer|receipt|ticket|chit|paper\s+roll|fortune|thermal\s+print)\b/.test(q);
  const isRadarAmbient = /\b(mmwave|radar|presence|breathing|screenless|no\s+screen|ambient\s+light|glow\s+stone|totem|hearth|lamp)\b/.test(q);
  const isNfcAudio = /\b(nfc|rfid|token|wooden\s+block|story\s+box|bedtime|audiobook|yoto|tonie|jukebox|vinyl)\b/.test(q);
  const isLoraRadio = /\b(lora|off[\s-]?grid|915|868|meshtastic|walkie|pager|ski\s+slope|radio|antenna)\b/.test(q);
  const isThermalIr = /\b(heat\s+vision|thermal\s+cam|mlx90640|infrared\s+cam|hot\s+mug|draft)\b/.test(q);
  const isCoffee = /\b(coffee|espresso|tea|brew|pour[\s-]?over|v60|kitchen|timer|bake|matcha)\b/.test(q);
  const isMusic = /\b(music|synth|chord|midi|beat|drum|lo-?fi|sound|audio|sequencer|dj|metronome|jam)\b/.test(q);
  const isWeatherWall = /\b(weather|fridge|wall|transit|bus|train|calendar|stock|ticker|dashboard|tide|kitchen\s+board|chore)\b/.test(q);
  const isScience = /\b(science|tricorder|laser|distance|air|co2|voc|plant|soil|hike|nature|bird|explore|altitude|sensor)\b/.test(q);
  const isCompass = /\b(compass|wayfind|north|bearing|gps|sticker|treasure|geocache|relic|stars|astro)\b/.test(q);
  const isFocus = /\b(focus|pomodoro|desk|deep\s*work|chess|study|zen|calm|monolith|meditat|breath|standup)\b/.test(q);
  const isTabletop = /\b(dice|dnd|rpg|habit|tally|counter|streak|game|pet|kid|kids|adventure|walk)\b/.test(q);

  let name = "Makeable Object";
  let categoryLabel = "BESPOKE INSTRUMENT";
  let headline = "READY 01";
  let subline = "PHYSICAL RITUAL";
  let theme: DeviceDesign["display"]["theme"] = "custom";
  let form: FormFactorId = base.form;
  let finish: MaterialId = base.finish;
  let displayEnabled = true;
  let displayTech: DisplayTech = "oled";
  let computeId = "feather-esp32s3";
  let displayId: string | null = "oled-13";
  let encoderId: string | null = "stemma-encoder";
  let keysId: string | null = "kailh-choc-keys";
  let keyCount: 0 | 1 | 3 | 4 = 3;
  let keyLabels = ["PREV", "NEXT", "OK"];
  let audioId: string | null = "piezo-buzzer";
  let batteryId: string | null = "lipo-1200";
  const sensorIds = new Set<string>();
  const capabilityIds = new Set<string>();
  const features: DistinctiveHardwareFeatures = {};
  let useMagnets = false;
  let accentHex = "#FF5A1F";
  let world: ObjectWorld = "field";
  let galleryHook = "Built for one physical ritual";
  let physicalTag = "CUSTOM HARDWARE";
  let backdropHex = "#E4E1DA";

  if (isLantern) {
    name = /\bsunset|mood\b/.test(q)
      ? "Solstice Lantern"
      : /\bhourglass|timer|sleep|bedside\b/.test(q)
      ? "Vesper Lantern"
      : "Ember Chimney";
    categoryLabel = "HOURGLASS FLUTED LANTERN";
    headline = name.toUpperCase().slice(0, 16);
    subline = "1800K → 3000K";
    theme = "lantern";
    form = "lantern";
    finish = "walnut";
    displayEnabled = false;
    computeId = "xiao-esp32s3";
    displayId = null;
    encoderId = "stemma-encoder";
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = null;
    batteryId = "lipo-1200";
    sensorIds.add("neopixel-stick-8");
    sensorIds.add("mpu6050-imu");
    features.hasFlutedChimney = true;
    features.fluteCount = 32;
    features.ambientGlowHex = "#FF954B";
    capabilityIds.add("ambient-glow");
    capabilityIds.add("rotary-ring");
    capabilityIds.add("imu-compass");
    accentHex = "#FF954B";
    world = "light";
    galleryHook = "Pour time into light";
    physicalTag = "FLUTED OPAL · IMU";
    backdropHex = "#DDD4C5";
  } else if (isGauge) {
    const unitLabel = /\btide\b/.test(q)
      ? "FT"
      : /\bvolt\b/.test(q)
      ? "V"
      : /\btach|rpm\b/.test(q)
      ? "RPM"
      : "hPa";
    name = /\btide\b/.test(q)
      ? "Tide Vane"
      : /\bvolt|tach\b/.test(q)
      ? "Needle Meter"
      : "Barometer Vane";
    categoryLabel = "ANALOG SERVO DIAL INSTRUMENT";
    headline = name.toUpperCase().slice(0, 16);
    subline = "ANALOG SERVO DIAL";
    theme = "gauge";
    form = "gauge";
    finish = "ceramic";
    displayEnabled = false;
    computeId = "xiao-esp32s3";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = null;
    batteryId = "lipo-1200";
    sensorIds.add("micro-servo-sg90");
    sensorIds.add("bme680");
    features.hasServoNeedle = true;
    features.standAngleDeg = 12;
    features.gaugeUnitLabel = unitLabel;
    features.gaugeScaleMax = 100;
    capabilityIds.add("air-atmosphere");
    capabilityIds.add("offline-hermit");
    accentHex = "#D94B2B";
    world = "kinetic";
    galleryHook = "Watch readings become motion";
    physicalTag = "NO SCREEN · SERVO";
    backdropHex = "#E8E5DA";
  } else if (isTray) {
    name = /\bespresso|coffee|mug|tea\b/.test(q)
      ? "Brim Coaster"
      : /\bvalet|catchall|keys\b/.test(q)
      ? "Landing Tray"
      : "Sip Dish";
    categoryLabel = "COAXIAL THERMAL LANDING TRAY";
    headline = name.toUpperCase().slice(0, 16);
    subline = "IR MUG COAXIAL";
    theme = "tray";
    form = "tray";
    finish = "ceramic";
    displayEnabled = false;
    computeId = "xiao-esp32s3";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = "piezo-buzzer";
    batteryId = "lipo-500";
    sensorIds.add("mlx90614-ir-temp");
    sensorIds.add("neopixel-ring-24");
    features.hasThermalRing = true;
    features.dishDepthMm = 5.6;
    features.ambientGlowHex = "#FFB03E";
    capabilityIds.add("thermal-ir");
    capabilityIds.add("ambient-glow");
    capabilityIds.add("offline-hermit");
    accentHex = "#FFB03E";
    world = "surface";
    galleryHook = "Catch the perfect sip";
    physicalTag = "THERMAL · LIGHT RING";
    backdropHex = "#E6DCD0";
  } else if (isWand) {
    name = /\bcolor\s+picker|pigment|swatch\b/.test(q)
      ? "Chroma Wand"
      : /\btricorder|scanner\b/.test(q)
      ? "Scope Baton"
      : "Fathom Wand";
    categoryLabel = "OPTICAL FIELD RANGEFINDER WAND";
    headline = name.toUpperCase().slice(0, 16);
    subline = "LASER TOF + RGB";
    theme = "wand";
    form = "wand";
    finish = "ceramic";
    displayEnabled = false;
    computeId = "xiao-esp32s3";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 1;
    keyLabels = ["SCAN"];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-500";
    sensorIds.add("vl53l0x");
    sensorIds.add("tcs34725-color");
    sensorIds.add("neopixel-stick-8");
    features.hasOpticalHead = true;
    features.headAngleDeg = 11;
    features.ambientGlowHex = "#F2572B";
    capabilityIds.add("tof-laser");
    capabilityIds.add("ambient-glow");
    capabilityIds.add("haptic-clicks");
    accentHex = "#F2572B";
    world = "field";
    galleryHook = "Measure the invisible world";
    physicalTag = "OPTICAL SCOPE · TOF";
    backdropHex = "#DBE1DE";
  } else if (isPrinter) {
    name = /\bfortune|oracle\b/.test(q) ? "Oracle Chit" : /\bkitchen|grocery|recipe\b/.test(q) ? "Pantry Chit" : "Chit Press";
    categoryLabel = "THERMAL TICKET PRINTER";
    headline = "PRINT CHIT";
    subline = "58MM ZERO-INK ROLL";
    theme = "chit";
    form = "desk";
    finish = "ceramic";
    displayEnabled = false;
    displayId = "thermal-printer-58mm";
    encoderId = null;
    keysId = "kailh-choc-keys";
    keyCount = 1;
    keyLabels = ["PRINT"];
    audioId = "piezo-buzzer";
    batteryId = "lipo-2000";
    features.hasThermalPaperSlot = true;
    capabilityIds.add("thermal-printer");
    capabilityIds.add("wifi-glance");
    accentHex = "#FF5A1F";
    world = "paper";
    galleryHook = "Print a little ritual";
    physicalTag = "THERMAL PAPER";
    backdropHex = "#E9DED3";
  } else if (isNfcAudio) {
    name = /\bstory|bedtime|kid\b/.test(q) ? "Touchstone" : "Token Dock";
    categoryLabel = "NFC AUDIO & STORY DOCK";
    headline = "TOUCHSTONE";
    subline = "DROP TOKEN TO PLAY";
    theme = "touchstone";
    form = "dial";
    finish = "walnut";
    displayEnabled = false;
    displayId = null;
    encoderId = "stemma-encoder";
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = "max98357a-speaker";
    batteryId = "lipo-1200";
    sensorIds.add("ntag215-pack");
    sensorIds.add("neopixel-jewel");
    features.hasNfcLandingPad = true;
    features.hasAmbientLightMatrix = true;
    features.ambientGlowHex = "#F5A65B";
    capabilityIds.add("nfc-tokens");
    capabilityIds.add("i2s-voice");
    capabilityIds.add("ambient-glow");
    capabilityIds.add("rotary-ring");
    accentHex = "#F5A65B";
    world = "sound";
    galleryHook = "Drop a wooden story";
    physicalTag = "NFC · AUDIO";
    backdropHex = "#E0D5C4";
  } else if (isRadarAmbient) {
    name = /\bbreath|sleep|meditat\b/.test(q) ? "Ember Pulse" : "Hearth Stone";
    categoryLabel = "SCREENLESS RADAR TOTEM";
    headline = "PRESENCE WARM";
    subline = "AMBIENT LIGHT ONLY";
    theme = "hearth";
    form = "tile";
    finish = "polycarbonate";
    displayEnabled = false;
    computeId = "xiao-esp32s3";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 1;
    keyLabels = ["PULSE"];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-1200";
    sensorIds.add("mmwave-24ghz-radar");
    sensorIds.add("neopixel-jewel");
    sensorIds.add("bme680");
    useMagnets = true;
    features.hasAmbientLightMatrix = true;
    features.ambientGlowHex = "#FA8231";
    capabilityIds.add("mmwave-radar");
    capabilityIds.add("ambient-glow");
    capabilityIds.add("air-atmosphere");
    accentHex = "#FA8231";
    world = "light";
    galleryHook = "Let the room breathe";
    physicalTag = "PRESENCE · LIGHT";
    backdropHex = "#D5D0C8";
  } else if (isLoraRadio) {
    name = /\bski|mountain|hike\b/.test(q) ? "Ridge Beacon" : "Beacon 915";
    categoryLabel = "OFF-GRID LORA PAGER";
    headline = "LORA 915 MHZ";
    subline = "2-MILE OFF-GRID";
    theme = "beacon";
    form = "field";
    finish = "aluminum";
    displayEnabled = true;
    displayTech = "oled";
    computeId = "feather-esp32s3";
    displayId = "oled-13";
    encoderId = "stemma-encoder";
    keysId = "kailh-choc-keys";
    keyCount = 3;
    keyLabels = ["PING", "MSG", "SEND"];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-1200";
    sensorIds.add("lsm303agr");
    sensorIds.add("lora-915-radio");
    features.hasAntenna = true;
    capabilityIds.add("lora-offgrid");
    capabilityIds.add("imu-compass");
    capabilityIds.add("haptic-clicks");
    accentHex = "#38BDF8";
    world = "field";
    galleryHook = "Find your people offline";
    physicalTag = "LORA · FIELD";
    backdropHex = "#D8DFDF";
  } else if (isThermalIr) {
    name = "Pyro Scope";
    categoryLabel = "IR HEAT VISION SCOPE";
    headline = "MAX 68.4°C";
    subline = "32×24 IR ARRAY";
    theme = "whyfinder";
    form = "field";
    finish = "aluminum";
    displayTech = "ips";
    computeId = "feather-esp32s3-tft";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 3;
    keyLabels = ["SCAN", "HOLD", "PALETTE"];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-1200";
    capabilityIds.add("thermal-ir");
    capabilityIds.add("haptic-clicks");
    accentHex = "#F97316";
  } else if (isCoffee) {
    name = /\btea|matcha\b/.test(q) ? "Steep Dial" : "Bloom Craft";
    categoryLabel = "RITUAL BREW TIMER";
    headline = "00:45 BLOOM";
    subline = /\btea|matcha\b/.test(q) ? "OOLONG · 85°C" : "V60 · POUR 60G";
    theme = "bloom";
    form = "dial";
    finish = "aluminum";
    computeId = "xiao-esp32s3";
    displayId = "oled-13";
    encoderId = "bourns-pec11r";
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = "piezo-buzzer";
    batteryId = "lipo-500";
    capabilityIds.add("rotary-ring");
    capabilityIds.add("offline-hermit");
    accentHex = "#D97706";
  } else if (isMusic) {
    name = /\bdrum|beat\b/.test(q) ? "Pulse Loom" : "Loom Synth";
    categoryLabel = "EXPOSED-PCB SYNTH DECK";
    headline = "CMAJ7 · 98 BPM";
    subline = "TAPE LO-FI KIT";
    theme = "loom";
    form = "field";
    finish = "polycarbonate";
    computeId = "feather-rp2040";
    displayId = "oled-091";
    encoderId = "bourns-pec11r";
    keysId = "kailh-choc-keys";
    keyCount = 4;
    keyLabels = ["I", "IV", "V", "vi"];
    audioId = "max98357a-speaker";
    batteryId = "lipo-500";
    capabilityIds.add("i2s-voice");
    capabilityIds.add("rotary-ring");
    capabilityIds.add("offline-hermit");
    accentHex = "#F97316";
    world = "sound";
    galleryHook = "Play four pocket chords";
    physicalTag = "FOUR KEYS";
    backdropHex = "#D4D6D0";
  } else if (isWeatherWall) {
    name = /\btransit|bus|train\b/.test(q)
      ? "Lineboard"
      : /\bstock|ticker\b/.test(q)
      ? "Ticker Slate"
      : "Almanac Tile";
    categoryLabel = "MAGNETIC E-PAPER TILE";
    headline = /\btransit|bus|train\b/.test(q)
      ? "TRAIN IN 4 MIN"
      : /\bstock|ticker\b/.test(q)
      ? "INDEX +1.4%"
      : "64°F CLEAR";
    subline = "UPDATED 2M AGO";
    theme = "daybreak";
    form = "tile";
    finish = "pla";
    displayTech = "eink";
    computeId = "xiao-esp32s3";
    displayId = "eink-42-waveshare";
    encoderId = null;
    keysId = null;
    keyCount = 1;
    keyLabels = ["SYNC"];
    audioId = null;
    batteryId = "lipo-2000";
    useMagnets = true;
    capabilityIds.add("epaper-ink");
    capabilityIds.add("wifi-glance");
    accentHex = "#0F172A";
    world = "paper";
    galleryHook = "Calm ink on your wall";
    physicalTag = "E-INK · WALL";
    backdropHex = "#EAE5D9";
  } else if (isCompass) {
    name = /\bstars|astro\b/.test(q) ? "Star Dial" : "Wayfinder Puck";
    categoryLabel = "WAYFINDER RELIC";
    headline = "NORTH 018°";
    subline = "WAYPOINT LOCKED";
    theme = "lodestone";
    form = "dial";
    finish = "polycarbonate";
    displayTech = "ips";
    computeId = "m5stack-dial";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 0;
    keyLabels = [];
    audioId = null;
    batteryId = "lipo-500";
    sensorIds.add("lsm303agr");
    sensorIds.add("ntag215-pack");
    features.hasNfcLandingPad = true;
    capabilityIds.add("imu-compass");
    capabilityIds.add("nfc-tokens");
    accentHex = "#38BDF8";
  } else if (isScience) {
    name = /\bair|co2|voc\b/.test(q) ? "Air Scout" : "Field Tricorder";
    categoryLabel = "FIELD SCIENCE SCANNER";
    headline = "DIST 385 MM";
    subline = "21.6°C · AIR PURE";
    theme = "whyfinder";
    form = "field";
    finish = "polycarbonate";
    displayTech = "ips";
    computeId = "feather-esp32s3-tft";
    displayId = null;
    encoderId = null;
    keysId = null;
    keyCount = 3;
    keyLabels = ["LASER", "AIR", "LAMP"];
    audioId = "piezo-buzzer";
    batteryId = "lipo-1200";
    sensorIds.add("bme680");
    sensorIds.add("vl53l0x");
    sensorIds.add("neopixel-jewel");
    capabilityIds.add("tof-laser");
    capabilityIds.add("air-atmosphere");
    capabilityIds.add("ambient-glow");
    accentHex = "#10B981";
  } else if (isFocus) {
    name = /\bchess\b/.test(q) ? "Tempo Wedge" : "Plinth Calm";
    categoryLabel = "WALNUT E-PAPER MONOLITH";
    headline = /\bchess\b/.test(q) ? "05:00 | 05:00" : "45:00 DEEP";
    subline = /\bchess\b/.test(q) ? "+3S FISCHER" : "QUIET BLOCK";
    theme = "plinth";
    form = "desk";
    finish = "walnut";
    displayTech = "eink";
    computeId = "feather-esp32s3";
    displayId = "eink-29-wing";
    encoderId = "stemma-encoder";
    keysId = /\bchess\b/.test(q) ? "kailh-choc-keys" : null;
    keyCount = /\bchess\b/.test(q) ? 3 : 0;
    keyLabels = /\bchess\b/.test(q) ? ["WHITE", "PAUSE", "BLACK"] : [];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-2000";
    capabilityIds.add("epaper-ink");
    capabilityIds.add("rotary-ring");
    capabilityIds.add("haptic-clicks");
    accentHex = "#1F2937";
    world = "paper";
    galleryHook = "Give focus physical weight";
    physicalTag = "E-INK · DIAL";
    backdropHex = "#EAE5D9";
  } else if (isTabletop) {
    name = /\bdice|dnd|rpg\b/.test(q)
      ? "Oracle Roller"
      : /\bhabit|tally|streak\b/.test(q)
      ? "Tally Stone"
      : "Trail Compass";
    categoryLabel = "TACTILE POCKET OBJECT";
    headline = /\bdice|dnd|rpg\b/.test(q)
      ? "D20 → 18"
      : /\bhabit|tally|streak\b/.test(q)
      ? "STREAK: 14D"
      : "READY 01";
    subline = /\bdice|dnd|rpg\b/.test(q) ? "SHAKE OR TAP" : "TAP TO STAMP";
    theme = "beacon";
    form = "field";
    finish = "polycarbonate";
    displayTech = "oled";
    computeId = "feather-esp32s3";
    displayId = "oled-13";
    encoderId = "stemma-encoder";
    keysId = "kailh-choc-keys";
    keyCount = 3;
    keyLabels = /\bdice|dnd|rpg\b/.test(q) ? ["D6", "D20", "ROLL"] : ["PREV", "NEXT", "STAMP"];
    audioId = "drv2605l-haptic";
    batteryId = "lipo-1200";
    capabilityIds.add("haptic-clicks");
    capabilityIds.add("rotary-ring");
    accentHex = "#FF5A1F";
  } else if (cleanPrompt.length > 0) {
    const meaningfulWords = cleanPrompt
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length > 2 &&
          ![
            "the",
            "and",
            "for",
            "with",
            "that",
            "this",
            "from",
            "make",
            "build",
            "gadget",
            "device",
            "small",
            "little",
            "want",
            "idea",
          ].includes(w.toLowerCase())
      );
    const titleWords = meaningfulWords
      .slice(0, 2)
      .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    name = titleWords.length > 0 ? titleWords.join(" ") : "Makeable Unit";
    headline = name.toUpperCase().slice(0, 16);
    subline = (meaningfulWords.slice(2, 5).join(" ") || "CUSTOM BUILD")
      .toUpperCase()
      .slice(0, 20);
  }

  // Explicit material overrides
  if (/\b(walnut|wood|oak|timber)\b/.test(q)) finish = "walnut";
  else if (/\b(aluminum|aluminium|metal|machined|anodized|steel|brass)\b/.test(q)) finish = "aluminum";
  else if (/\b(translucent|transparent|clear|frosted|polycarbonate|exposed\s+pcb)\b/.test(q)) finish = "polycarbonate";
  else if (/\b(ceramic|porcelain|cream|ivory)\b/.test(q)) finish = "ceramic";
  else if (/\b(matte\s+pla|3d\s+printed|plastic)\b/.test(q)) finish = "pla";

  // Explicit form overrides (non-box silhouettes take precedence over generic habitat words)
  if (isLantern) form = "lantern";
  else if (isGauge) form = "gauge";
  else if (isTray) form = "tray";
  else if (isWand) form = "wand";
  else if (/\b(wall|fridge|refrigerator|tile|flat\s+panel|totem)\b/.test(q)) form = "tile";
  else if (/\b(desk|wedge|monitor|stand|monolith|counter|dispenser)\b/.test(q)) form = "desk";
  else if (/\b(dial|puck|round|circular|dock)\b/.test(q)) form = "dial";
  else if (/\b(pocket|handheld|field|portable|radio)\b/.test(q)) form = "field";

  // Guarantee form-defining geometry flags when form is non-box
  if (form === "lantern") {
    features.hasFlutedChimney = true;
    features.fluteCount = features.fluteCount ?? 32;
    features.ambientGlowHex = features.ambientGlowHex ?? "#FF954B";
    if (!sensorIds.has("neopixel-stick-8") && !sensorIds.has("neopixel-ring-24")) {
      sensorIds.add("neopixel-stick-8");
    }
    world = "light";
    galleryHook = "Pour time into light";
    physicalTag = "FLUTED OPAL · IMU";
    backdropHex = "#DDD4C5";
  } else if (form === "gauge") {
    features.hasServoNeedle = true;
    features.standAngleDeg = features.standAngleDeg ?? 12;
    features.gaugeUnitLabel = features.gaugeUnitLabel ?? "hPa";
    features.gaugeScaleMax = features.gaugeScaleMax ?? 100;
    sensorIds.add("micro-servo-sg90");
    world = "kinetic";
    galleryHook = "Watch readings become motion";
    physicalTag = "NO SCREEN · SERVO";
    backdropHex = "#E8E5DA";
  } else if (form === "tray") {
    features.hasThermalRing = true;
    features.dishDepthMm = features.dishDepthMm ?? 5.6;
    features.ambientGlowHex = features.ambientGlowHex ?? "#FFB03E";
    if (!sensorIds.has("neopixel-ring-24")) sensorIds.add("neopixel-ring-24");
    world = "surface";
    galleryHook = "Catch the perfect sip";
    physicalTag = "THERMAL · LIGHT RING";
    backdropHex = "#E6DCD0";
  } else if (form === "wand") {
    features.hasOpticalHead = true;
    features.headAngleDeg = features.headAngleDeg ?? 11;
    features.ambientGlowHex = features.ambientGlowHex ?? "#F2572B";
    world = "field";
    galleryHook = "Measure the invisible world";
    physicalTag = "OPTICAL SCOPE · TOF";
    backdropHex = "#DBE1DE";
  }

  // Explicit display overrides
  if (/\b(screenless|no\s+screen|without\s+a\s+screen|ambient\s+only)\b/.test(q)) {
    displayEnabled = false;
    if (displayId !== "thermal-printer-58mm") displayId = null;
    if (
      !features.hasFlutedChimney &&
      !features.hasServoNeedle &&
      !features.hasThermalRing &&
      !features.hasThermalPaperSlot
    ) {
      features.hasAmbientLightMatrix = true;
      features.ambientGlowHex = features.ambientGlowHex ?? "#FA8231";
      if (!sensorIds.has("neopixel-stick-8") && !sensorIds.has("neopixel-ring-24")) {
        sensorIds.add("neopixel-jewel");
      }
    }
    capabilityIds.add("ambient-glow");
  } else if (/\b(e-?ink|e-?paper|epaper|paper\s+screen)\b/.test(q)) {
    displayEnabled = true;
    displayTech = "eink";
    if (computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft") {
      computeId = form === "tile" ? "xiao-esp32s3" : "feather-esp32s3";
    }
    displayId = form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
    capabilityIds.add("epaper-ink");
  } else if (/\b(color|colour|ips|tft|lcd)\b/.test(q) && form !== "wand") {
    displayEnabled = true;
    displayTech = "ips";
    if (computeId !== "m5stack-dial" && computeId !== "feather-esp32s3-tft") {
      displayId = "ips-154-st7789";
    }
  } else if (/\b(oled|monochrome)\b/.test(q)) {
    displayEnabled = true;
    displayTech = "oled";
    if (computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft") {
      computeId = "feather-esp32s3";
    }
    displayId = "oled-13";
  }

  // Explicit sensor & peripheral overrides
  if (/\b(temp|humidity|pressure|barometer|air|voc|bme680|weather)\b/.test(q)) {
    sensorIds.add("bme680");
    capabilityIds.add("air-atmosphere");
  }
  if (/\b(laser|distance|ruler|tof|rangefinder|vl53)\b/.test(q)) {
    sensorIds.add("vl53l0x");
    capabilityIds.add("tof-laser");
  }
  if (/\b(compass|heading|north|magnetometer|lsm303)\b/.test(q)) {
    sensorIds.add("lsm303agr");
    capabilityIds.add("imu-compass");
  }
  if (/\b(flashlight|neopixel|led\s+ring|glow|lamp|light)\b/.test(q)) {
    if (!sensorIds.has("neopixel-stick-8") && !sensorIds.has("neopixel-ring-24")) {
      sensorIds.add("neopixel-jewel");
    }
    if (!features.hasFlutedChimney && !features.hasThermalRing) {
      features.hasAmbientLightMatrix = true;
    }
    capabilityIds.add("ambient-glow");
  }
  if (/\b(nfc|rfid|sticker|tap\s+tag|token)\b/.test(q)) {
    sensorIds.add("ntag215-pack");
    features.hasNfcLandingPad = true;
    capabilityIds.add("nfc-tokens");
  }
  if (/\b(speaker|sound|voice|synth|chord|story)\b/.test(q)) {
    audioId = "max98357a-speaker";
    capabilityIds.add("i2s-voice");
  }
  if (/\b(haptic|vibrat|silent|rumble|heartbeat)\b/.test(q)) {
    if (!sensorIds.has("mlx90614-ir-temp")) {
      audioId = "drv2605l-haptic";
      capabilityIds.add("haptic-clicks");
    }
  }
  if (/\b(magnet|magnetic|fridge)\b/.test(q)) useMagnets = true;

  const wantsNoSolder = /\b(no[\s-]?solder|zero[\s-]?solder|snap[\s-]?together|beginner)\b/.test(q);
  const wantsCustomPcb = /\b(custom\s+pcb|jlcpcb|thin\s+pcb|pcb\s+handoff)\b/.test(q);

  if (wantsNoSolder) {
    if (form === "dial") {
      computeId = "m5stack-dial";
      displayId = null;
      encoderId = null;
      keysId = null;
      audioId = null;
      displayEnabled = true;
      displayTech = "ips";
      keyCount = 0;
      keyLabels = [];
    } else if (
      form !== "lantern" &&
      form !== "gauge" &&
      form !== "tray" &&
      form !== "wand"
    ) {
      computeId = "feather-esp32s3-tft";
      displayId = null;
      keysId = null;
      audioId = null;
      displayEnabled = true;
      displayTech = "ips";
      if (encoderId === "bourns-pec11r") encoderId = "stemma-encoder";
      sensorIds.delete("neopixel-jewel");
    }
  }

  if (useMagnets && sensorIds.has("lsm303agr")) {
    useMagnets = false;
  }

  let dimensions: DeviceDesign["dimensions"];
  if (form === "lantern") {
    dimensions = {
      width: 78,
      depth: 78,
      height: wantsCustomPcb ? 136 : 142,
      radius: 39,
      wall: 2.4,
    };
  } else if (form === "gauge") {
    dimensions = { width: 118, depth: 36, height: 118, radius: 59, wall: 2.4 };
  } else if (form === "tray") {
    dimensions = { width: 116, depth: 116, height: 16, radius: 58, wall: 2.0 };
  } else if (form === "wand") {
    dimensions = { width: 148, depth: 36, height: 28, radius: 14, wall: 2.0 };
  } else if (form === "tile") {
    dimensions = { width: 102, depth: 102, height: wantsCustomPcb ? 14 : 20, radius: 14, wall: 2.4 };
  } else if (form === "desk") {
    dimensions = features.hasThermalPaperSlot
      ? { width: 96, depth: 82, height: wantsCustomPcb ? 44 : 52, radius: 8, wall: 2.8 }
      : { width: 128, depth: 62, height: wantsCustomPcb ? 32 : 42, radius: 6, wall: 2.8 };
  } else if (form === "dial") {
    dimensions = { width: 92, depth: 92, height: wantsCustomPcb ? 28 : 34, radius: 46, wall: 2.6 };
  } else {
    dimensions = { width: 114, depth: 66, height: wantsCustomPcb ? 18 : 24, radius: 9, wall: 2.4 };
  }

  const resolution: [number, number] =
    computeId === "m5stack-dial"
      ? [240, 240]
      : computeId === "feather-esp32s3-tft"
      ? [240, 135]
      : displayId === "eink-42-waveshare"
      ? [400, 300]
      : displayId === "eink-29-wing"
      ? [296, 128]
      : displayId === "oled-091"
      ? [128, 32]
      : displayId === "ips-154-st7789"
      ? [240, 240]
      : [128, 64];

  const code = makeCode(name);
  const hasEncoder = Boolean(encoderId) || computeId === "m5stack-dial";
  const kidSafe = Boolean(dials?.kidSafe || /\b(kid|kids|child|toddler|drop[\s-]?safe)\b/.test(q));
  const hasAnyFeature =
    Boolean(features.hasAntenna) ||
    Boolean(features.hasThermalPaperSlot) ||
    Boolean(features.hasNfcLandingPad) ||
    Boolean(features.hasAmbientLightMatrix) ||
    Boolean(features.hasFlutedChimney) ||
    Boolean(features.hasServoNeedle) ||
    Boolean(features.hasOpticalHead) ||
    Boolean(features.hasThermalRing) ||
    Boolean(features.wallMounted) ||
    Boolean(features.hasKidBumper);

  let synthesized: DeviceDesign = {
    id: slugify(name),
    code,
    name,
    categoryLabel,
    tagline:
      cleanPrompt.length > 10
        ? cleanPrompt.slice(0, 140)
        : `Purpose-built ${form} hardware object crafted around real off-the-shelf modules.`,
    prompt: cleanPrompt || base.prompt,
    form,
    finish,
    dimensions,
    sparkVibe: base.sparkVibe,
    buildMode: wantsCustomPcb ? "custom-pcb" : "breakouts",
    display: {
      enabled: displayEnabled,
      tech: displayTech,
      theme,
      resolution,
      headline,
      subline,
      accentHex,
    },
    controls: {
      hasEncoder,
      encoderKnurled: hasEncoder,
      keyCount,
      keyLabels,
      accentKeyIndex: Math.max(0, keyCount - 1),
    },
    modules: {
      computeId,
      displayId,
      encoderId,
      keysId,
      sensorIds: Array.from(sensorIds),
      audioId,
      batteryId,
      useMagnets,
    },
    features: hasAnyFeature ? features : undefined,
    world,
    galleryHook,
    physicalTag,
    backdropHex,
    silkscreenTop: `${code} // ${name.toUpperCase()}`,
    firmwareStack:
      computeId === "m5stack-dial"
        ? "Arduino / PlatformIO (M5Dial)"
        : features.hasAntenna
        ? "Arduino / RadioLib SX1262 LoRa 915MHz"
        : computeId === "xiao-esp32s3" && displayTech === "eink"
        ? "ESPHome / Arduino Deep Sleep + GxEPD2"
        : "CircuitPython 9 (Adafruit Bundle)",
    firmwareSnippet: "",
    printFilament: kidSafe
      ? "PETG + TPU Bumper"
      : form === "dial" || form === "tray" || form === "wand"
      ? "PETG"
      : "PLA Matte",
    printHoursEst:
      form === "lantern"
        ? 4.8
        : form === "gauge"
        ? 3.4
        : form === "tray"
        ? 2.4
        : form === "wand"
        ? 2.9
        : form === "desk"
        ? 4.2
        : form === "tile"
        ? 3.4
        : form === "dial"
        ? 2.9
        : 3.2,
    printGramsEst:
      form === "lantern"
        ? 118
        : form === "gauge"
        ? 92
        : form === "tray"
        ? 64
        : form === "wand"
        ? 68
        : form === "desk"
        ? 96
        : form === "tile"
        ? 68
        : form === "dial"
        ? 64
        : 66,
    honestLimits: [
      "Synthesized locally from Makeable's verified module catalog — inspect Compatibility & Live Shop before ordering.",
      !displayEnabled
        ? "Screenless build keeps attention in the room — tune LED diffuser thickness (2–3mm) so light spreads evenly."
        : displayTech === "eink"
        ? "E-ink refreshes take 1.5–2 seconds; design UI around calm per-minute updates."
        : "Adjust OLED/IPS brightness to 50% for multi-day pocket battery life.",
    ],
    kidSafe,
    synthesizedBy: "local",
  };

  if (kidSafe) {
    synthesized = applyKidSafeMode(synthesized, true);
  }
  synthesized.productBrief = ensureProductBrief(synthesized, {
    capabilityIds: Array.from(capabilityIds),
  });
  synthesized.firmwareSnippet = generateFirmwareForDesign(synthesized);
  return synthesized;
}

export function extractConceptsFromBrainstorm(
  notes: string,
  dials: VibeDialState = DEFAULT_VIBE_DIALS
): SparkConceptCard[] {
  const raw = notes.trim();
  if (!raw) {
    return dealSparkConcepts(dials, 1);
  }

  const candidateChunks = raw
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]+|\d+[.)]|(?:user|assistant|me|idea|note)\s*:)\s*/i, "")
        .trim()
    )
    .filter((line) => line.length >= 12);

  let prompts: string[] = [];
  if (candidateChunks.length >= 2) {
    prompts = candidateChunks.slice(0, 4);
  } else {
    const sentences = raw
      .split(/(?<=[.!?])\s+|;\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12);
    if (sentences.length >= 2) {
      prompts = sentences.slice(0, 4);
    } else {
      // Three genuinely divergent physical interpretations — never 3 variations of the same box!
      prompts = [
        `${raw} — fluted opal bedside hourglass lantern with warm amber light column and IMU flip gesture`,
        `${raw} — upright ceramic analog servo gauge with sweeping brass needle and zero screen`,
        `${raw} — matte ceramic one-button thermal receipt paper printer for tangible daily slips`,
      ];
    }
  }

  const seenNames = new Set<string>();
  return prompts.map((chunk, idx) => {
    const design = synthesizeLocalDesign(chunk, DEFAULT_DESIGN, dials);
    if (seenNames.has(design.name.toLowerCase())) {
      design.name = `${design.name} ${idx + 1}`;
      design.code = makeCode(design.name, idx + 5);
      design.id = slugify(design.name);
      design.silkscreenTop = `${design.code} // ${design.name.toUpperCase()}`;
    }
    seenNames.add(design.name.toLowerCase());

    return {
      id: `${design.id}-ex-${idx}`,
      title: design.name,
      code: design.code,
      pitch: chunk.length > 140 ? `${chunk.slice(0, 137)}…` : chunk,
      badge: design.categoryLabel,
      design,
    };
  });
}
