import { DEFAULT_DESIGN, STARTER_PRESETS } from "@/data/presets";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import type {
  BuildDepth,
  DeviceDesign,
  DisplayTech,
  FormFactorId,
  LivingPlace,
  MaterialId,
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
      { id: "desk", label: "Desk", short: "Desk", hint: "Weighted wedge under the monitor" },
      { id: "wall", label: "Wall / Fridge", short: "Wall", hint: "Slim magnetic glanceable tile" },
      { id: "trail", label: "Trail", short: "Trail", hint: "Rugged outdoor relic or scanner" },
    ],
  },
  feel: {
    label: "How it feels",
    prompt: "Choose the primary physical interaction",
    options: [
      { id: "still", label: "Still", short: "Still", hint: "Calm glanceable surface, minimal buttons" },
      { id: "detent", label: "Detent", short: "Detent", hint: "Crisp 24-step rotary dial twist & click" },
      { id: "clack", label: "Clack", short: "Clack", hint: "Low-profile mechanical Choc switches" },
      { id: "point", label: "Point", short: "Point", hint: "Aim, scan, compass, or tap NFC" },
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
      { id: "glancer", label: "Glancer", short: "Glancer", hint: "Wakes briefly on Wi-Fi, sleeps for days" },
      { id: "companion", label: "Companion", short: "BLE", hint: "Pairs over BLE with your phone or laptop" },
      { id: "swarm", label: "Swarm", short: "Swarm", hint: "Direct ESP-NOW radio between sibling units" },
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
    summary: "Monochrome matte restraint, soft radii, and zero visual noise.",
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
    summary: "Frosted polycarbonate shell celebrating the PCB, battery, and brass inserts inside.",
  },
  5: {
    level: 5,
    label: "Relic Playful",
    subtitle: "Bold & curious",
    summary: "Expressive translucent silhouette, vivid display color, and tactile playfulness.",
  },
};

export const DEFAULT_VIBE_DIALS: VibeDialState = {
  place: "pocket",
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

export function applyKidSafeMode(design: DeviceDesign, enabled: boolean): DeviceDesign {
  const maxR = Math.floor(Math.min(design.dimensions.width, design.dimensions.depth) / 2);
  const nextLimits = design.honestLimits.filter(
    (line) => !line.startsWith("Kid-Safe shell:")
  );

  if (!enabled) {
    return {
      ...design,
      kidSafe: false,
      printFilament: design.printFilament === "PETG + TPU Bumper" ? "PLA Matte" : design.printFilament,
      honestLimits: nextLimits,
    };
  }

  return {
    ...design,
    kidSafe: true,
    dimensions: {
      ...design.dimensions,
      radius: Math.min(maxR, Math.max(design.dimensions.radius, 12)),
      wall: Math.max(design.dimensions.wall, 2.6),
    },
    printFilament: "PETG + TPU Bumper",
    honestLimits: [
      "Kid-Safe shell: captive M2.5 battery door, >=12mm drop-safe corners, TPU perimeter bumper, and 50% LED ceiling.",
      ...nextLimits,
    ],
  };
}

export function applySparkVibeLevel(
  design: DeviceDesign,
  level: SparkVibeLevel
): DeviceDesign {
  const finishByLevel: Record<SparkVibeLevel, MaterialId> = {
    1: design.form === "desk" ? "walnut" : "ceramic",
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

  const maxR = Math.floor(Math.min(design.dimensions.width, design.dimensions.depth) / 2);
  const radiusByLevel: Record<SparkVibeLevel, number> = {
    1: design.form === "dial" ? maxR : 6,
    2: design.form === "dial" ? maxR : 8,
    3: design.form === "dial" ? maxR : 10,
    4: design.form === "dial" ? maxR : 12,
    5: design.form === "dial" ? maxR : 14,
  };

  const nextRadius = design.kidSafe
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
    honestLimits: [...base.honestLimits],
  };

  const nudges: string[] = [];

  // Map place -> form factor defaults
  const formByPlace: Record<LivingPlace, FormFactorId> = {
    pocket: "field",
    desk: "desk",
    wall: "tile",
    trail: dials.feel === "detent" ? "dial" : "field",
  };
  design.form = formByPlace[dials.place];

  if (design.form === "tile") {
    design.dimensions = { width: 112, depth: 112, height: 17, radius: 12, wall: 2.2 };
    design.modules.useMagnets = true;
  } else if (design.form === "desk") {
    design.dimensions = { width: 128, depth: 62, height: 40, radius: 7, wall: 2.8 };
    design.modules.useMagnets = false;
  } else if (design.form === "dial") {
    design.dimensions = { width: 86, depth: 86, height: 35, radius: 43, wall: 2.6 };
    design.modules.useMagnets = false;
  } else {
    design.dimensions = { width: 118, depth: 72, height: 24, radius: 10, wall: 2.4 };
    design.modules.useMagnets = false;
  }

  // Map build depth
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
        nudges.push("Snap (0-solder) mode swaps hand-soldered Choc keys for M5Stack Dial's touch + detent ring.");
      }
    } else {
      design.modules.computeId = "feather-esp32s3-tft";
      design.modules.displayId = null;
      design.modules.keysId = null;
      design.modules.encoderId = null;
      design.modules.audioId = null;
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
        nudges.push("Snap (0-solder) uses Reverse TFT Feather's 3 onboard tactile buttons — flip Build Depth to Light Tin for Kailh Choc keys.");
      }
    }
  } else if (dials.feel === "clack") {
    design.modules.keysId = "kailh-choc-keys";
    design.controls.keyCount = design.controls.keyCount >= 3 ? design.controls.keyCount : 3;
    if (design.controls.keyLabels.length === 0) {
      design.controls.keyLabels = ["PREV", "NEXT", "GO"];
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
    design.controls.keyLabels = ["WAKE"];
    design.modules.encoderId = null;
    design.modules.keysId = null;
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
  } else if (dials.feel === "point") {
    if (!design.modules.sensorIds.includes("vl53l0x") && !design.modules.sensorIds.includes("lsm303agr")) {
      design.modules.sensorIds.push(dials.place === "trail" ? "lsm303agr" : "vl53l0x");
    }
  }

  // Radio constraints & honest nudges
  if (dials.radio === "hermit") {
    if (design.form === "tile" && design.modules.displayId === "eink-42-waveshare") {
      if (!design.modules.sensorIds.includes("bme680")) {
        design.modules.sensorIds.push("bme680");
      }
      nudges.push(
        "Hermit (offline) mode replaces Wi-Fi forecasts with a local BME680 barometric weather trend — flip Radio to Glancer for live transit/weather."
      );
    }
    if (dials.depth === "wire" && design.form === "field" && design.modules.audioId === "max98357a-speaker") {
      design.modules.computeId = "feather-rp2040";
    }
  } else if (dials.radio === "swarm") {
    if (design.modules.computeId === "feather-rp2040") {
      design.modules.computeId = "feather-esp32s3";
      nudges.push("Swarm peer-to-peer radio needs ESP-NOW — upgraded MCU from RP2040 to ESP32-S3.");
    }
  } else if (dials.radio === "glancer" || dials.radio === "companion") {
    if (design.modules.computeId === "feather-rp2040") {
      design.modules.computeId = "feather-esp32s3";
      nudges.push("Wi-Fi / BLE companion sync switched compute from RP2040 to ESP32-S3.");
    }
  }

  // Prevent magnet + compass clash automatically with an honest nudge
  if (design.modules.useMagnets && design.modules.sensorIds.includes("lsm303agr")) {
    design.modules.useMagnets = false;
    nudges.push("Disabled rear N52 magnets so they never skew the LSM303AGR compass heading.");
  }

  if (dials.kidSafe) {
    design = applyKidSafeMode(design, true);
  }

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
  basePresetIndex: number;
  extraSensors?: string[];
  preferredAudio?: string | null;
  keyLabels?: string[];
}

const CONCEPT_DECK: Record<LivingPlace, ConceptSeed[]> = {
  pocket: [
    {
      title: "Side Quest",
      categoryLabel: "POCKET COMPANION",
      pitch: "Twist to roll a local walk prompt, click a mechanical key to log streaks with zero phone distraction.",
      headline: "SIDE QUEST",
      subline: "PINE LOOP · 2/5",
      finish: "ceramic",
      badge: "Tactile Ritual",
      basePresetIndex: 0,
      keyLabels: ["START", "SKIP", "DONE"],
    },
    {
      title: "Pocket Dice",
      categoryLabel: "TABLETOP ORACLE",
      pitch: "Knurled polyhedral roller and initiative tracker with silent haptic thumps and crisp OLED crit flares.",
      headline: "D20 → 19!",
      subline: "ADVANTAGE · +4",
      finish: "polycarbonate",
      badge: "Tabletop Toy",
      basePresetIndex: 0,
      preferredAudio: "drv2605l-haptic",
      keyLabels: ["D6", "D20", "ROLL"],
    },
    {
      title: "Chordling Mini",
      categoryLabel: "POCKET SYNTH TOY",
      pitch: "Four Choc keys strum lush lo-fi seventh chords while the detent dial sweeps tempo and chord voicings.",
      headline: "DM9 · 92 BPM",
      subline: "WARM RHODES",
      finish: "aluminum",
      badge: "Audio Toy",
      basePresetIndex: 3,
      preferredAudio: "max98357a-speaker",
      keyLabels: ["I", "IV", "V", "vi"],
    },
    {
      title: "Air Scout",
      categoryLabel: "POCKET ENV METER",
      pitch: "Sniffs CO2-proxy VOCs, temperature, and laser distance in classrooms, workshops, or cafés.",
      headline: "AIR 94% PURE",
      subline: "21.8°C · 46% RH",
      finish: "polycarbonate",
      badge: "Field Sensor",
      basePresetIndex: 6,
      extraSensors: ["bme680", "vl53l0x"],
      keyLabels: ["SCAN", "LOG", "LAMP"],
    },
  ],
  desk: [
    {
      title: "Plinth",
      categoryLabel: "DESK FOCUS MONOLITH",
      pitch: "Glare-free e-paper deep-work wedge with a heavy knurled dial that whispers haptic clicks instead of buzzing.",
      headline: "45:00 DEEP",
      subline: "SILENT SPRINT",
      finish: "walnut",
      badge: "Calm Tech",
      basePresetIndex: 2,
      preferredAudio: "drv2605l-haptic",
    },
    {
      title: "Tempo Chess",
      categoryLabel: "TACTILE GAME CLOCK",
      pitch: "Weighted walnut-and-brass Fischer increment clock with crisp mechanical tap keys and zero phone apps.",
      headline: "05:00 | 05:00",
      subline: "+3S FISCHER",
      finish: "walnut",
      badge: "Two-Player",
      basePresetIndex: 2,
      keyLabels: ["WHITE", "PAUSE", "BLACK"],
    },
    {
      title: "Bloom Barista",
      categoryLabel: "COUNTERTOP RITUAL",
      pitch: "Stage-by-stage pour-over coffee & tea timer with 5-second encoder clicks and soft pulse-pour chimes.",
      headline: "00:45 BLOOM",
      subline: "POUR TO 60G",
      finish: "aluminum",
      badge: "Kitchen Dial",
      basePresetIndex: 5,
      preferredAudio: "piezo-buzzer",
    },
    {
      title: "Macro Deck",
      categoryLabel: "BLE STUDIO CONTROLLER",
      pitch: "Four hot-swap Choc keys and a precision scrub wheel for timeline editing, mute toggles, or synth macros.",
      headline: "TIMELINE 1×",
      subline: "MIC LIVE · REC",
      finish: "aluminum",
      badge: "Creator Tool",
      basePresetIndex: 3,
      keyLabels: ["MUTE", "MARK", "CUT", "PLAY"],
    },
  ],
  wall: [
    {
      title: "Daybreak",
      categoryLabel: "MAGNETIC WALL TILE",
      pitch: "Ultra-thin magnetic fridge e-paper showing morning rain radar and next bus departure for months per charge.",
      headline: "62°F CLEAR",
      subline: "BUS 44 IN 6M",
      finish: "pla",
      badge: "Fridge Tile",
      basePresetIndex: 4,
    },
    {
      title: "Barometer Slate",
      categoryLabel: "OFFLINE WEATHER TILE",
      pitch: "Zero-Wi-Fi magnetic weather glass that plots local 24-hour barometric storm trends using a BME680.",
      headline: "1014 HPA ↘",
      subline: "RAIN LIKELY",
      finish: "ceramic",
      badge: "Storm Glass",
      basePresetIndex: 4,
      extraSensors: ["bme680"],
    },
    {
      title: "Chore Stamp",
      categoryLabel: "FAMILY HABIT TILE",
      pitch: "Snap onto the pantry door — press to stamp watered plants, fed pets, or weekly chores with crisp e-ink.",
      headline: "PLANTS WATERED",
      subline: "2 DAYS AGO",
      finish: "pla",
      badge: "Home Ritual",
      basePresetIndex: 4,
    },
    {
      title: "Sun & Tide",
      categoryLabel: "COASTAL E-INK TILE",
      pitch: "Minimalist astronomical tide curve, moon phase, and golden-hour countdown framed in matte ceramic.",
      headline: "HIGH 17:42",
      subline: "WAXING GIBBOUS",
      finish: "ceramic",
      badge: "Almanac",
      basePresetIndex: 4,
    },
  ],
  trail: [
    {
      title: "Lodestone",
      categoryLabel: "WAYFINDER RELIC",
      pitch: "Frosted round compass puck that unlocks hidden park waypoints whenever you tap an NTAG215 sticker.",
      headline: "NORTH 014°",
      subline: "CEDAR CACHE",
      finish: "polycarbonate",
      badge: "NFC Quest",
      basePresetIndex: 1,
      extraSensors: ["lsm303agr", "ntag215-pack"],
    },
    {
      title: "Whyfinder",
      categoryLabel: "FIELD SCIENCE TRICORDER",
      pitch: "Curious-kid outdoor scanner combining a 940nm laser tape measure, altitude barometer, and specimen lamp.",
      headline: "DIST 412 MM",
      subline: "ALT 218M · CLEAR",
      finish: "polycarbonate",
      badge: "STEM Explorer",
      basePresetIndex: 6,
      extraSensors: ["bme680", "vl53l0x", "neopixel-jewel"],
    },
    {
      title: "Trail Tally",
      categoryLabel: "HIKING BIRD LOG",
      pitch: "One-handed clicker for birders and botanists — twist to select species, click to time-stamp sightings.",
      headline: "RED-TAIL HAWK",
      subline: "COUNT: 04 TODAY",
      finish: "ceramic",
      badge: "Field Log",
      basePresetIndex: 0,
      extraSensors: ["bme680"],
      keyLabels: ["PREV", "NEXT", "LOG"],
    },
    {
      title: "Night Compass",
      categoryLabel: "STARGAZER BEACON",
      pitch: "Red-light-safe stargazing azimuth dial with dimmable NeoPixel chart lamp and silent haptic North click.",
      headline: "AZ 215° SW",
      subline: "ORION RISING",
      finish: "aluminum",
      badge: "Astro Tool",
      basePresetIndex: 1,
      extraSensors: ["lsm303agr", "neopixel-jewel"],
      preferredAudio: "drv2605l-haptic",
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
    const presetBase = STARTER_PRESETS[item.basePresetIndex] ?? DEFAULT_DESIGN;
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
        headline: item.headline,
        subline: item.subline,
      },
      controls: {
        ...presetBase.controls,
        keyLabels: item.keyLabels ?? presetBase.controls.keyLabels,
      },
      modules: {
        ...presetBase.modules,
        sensorIds: item.extraSensors
          ? Array.from(new Set([...item.extraSensors]))
          : [...presetBase.modules.sensorIds],
        audioId:
          item.preferredAudio !== undefined ? item.preferredAudio : presetBase.modules.audioId,
      },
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
  const firstWord = parentA.name.split(/\s+/)[0] || "Detent";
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

  const width = Math.max(parentA.dimensions.width, parentB.dimensions.width, 92);
  const depth = Math.max(
    Math.round((parentA.dimensions.depth + parentB.dimensions.depth) / 2),
    62
  );
  const height = Math.max(parentA.dimensions.height, 24);
  const maxR = Math.floor(Math.min(width, depth) / 2);

  const hybrid: DeviceDesign = {
    ...parentA,
    id: slugify(hybridName),
    code,
    name: hybridName,
    categoryLabel: `${parentA.categoryLabel.split(" ")[0]} × ${parentB.categoryLabel.split(" ").slice(-1)[0]}`,
    tagline: `Hybrid silhouette of ${parentA.name} crossed with the tactile controls & sensors of ${parentB.name}.`,
    prompt: `Crossbreed ${parentA.name} (${parentA.form}, ${parentA.finish}) with ${parentB.name} (${parentB.display.tech}, ${parentB.controls.keyCount} keys).`,
    form: parentA.form,
    finish: parentB.finish,
    dimensions: {
      width,
      depth,
      height,
      radius: Math.min(maxR, Math.round((parentA.dimensions.radius + parentB.dimensions.radius) / 2)),
      wall: Math.max(parentA.dimensions.wall, parentB.dimensions.wall),
    },
    sparkVibe: Math.min(5, Math.max(1, Math.round((parentA.sparkVibe + parentB.sparkVibe) / 2))) as SparkVibeLevel,
    display: {
      ...(useParentBDisplay ? parentB.display : parentA.display),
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
    silkscreenTop: `${code} // ${hybridName.toUpperCase()}`,
    honestLimits: [
      `Hybrid bred from ${parentA.name} and ${parentB.name}; verify internal wiring clearance before slicing.`,
      ...parentB.honestLimits.slice(0, 2),
    ],
    kidSafe: Boolean(parentA.kidSafe || parentB.kidSafe),
    synthesizedBy: "local",
  };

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

  // Detect domain archetype
  const isCoffee = /\b(coffee|espresso|tea|brew|pour[\s-]?over|v60|kitchen|timer|bake|matcha)\b/.test(q);
  const isMusic = /\b(music|synth|chord|midi|beat|drum|lo-?fi|sound|audio|sequencer|dj|metronome)\b/.test(q);
  const isWeatherWall = /\b(weather|fridge|wall|transit|bus|train|calendar|stock|ticker|dashboard|tide|kitchen\s+board|chore)\b/.test(q);
  const isScience = /\b(science|tricorder|laser|distance|air|co2|voc|plant|soil|hike|nature|bird|explore|altitude|sensor)\b/.test(q);
  const isCompass = /\b(compass|wayfind|north|bearing|gps|nfc|sticker|treasure|geocache|relic|stars|astro)\b/.test(q);
  const isFocus = /\b(focus|pomodoro|desk|deep\s*work|chess|study|zen|calm|monolith|meditat|breath|standup)\b/.test(q);
  const isQuest = /\b(quest|kid|kids|adventure|walk|dice|dnd|rpg|habit|tally|counter|streak|game|pet)\b/.test(q);

  // Pick a strong starting baseline
  let name = "Detent Custom";
  let categoryLabel = "CUSTOM INSTRUMENT";
  let headline = "READY 01";
  let subline = "TWIST TO BEGIN";
  let theme: DeviceDesign["display"]["theme"] = "custom";
  let form: FormFactorId = base.form;
  let finish: MaterialId = base.finish;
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
  let useMagnets = false;
  let accentHex = "#FF5A1F";

  if (isCoffee) {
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
    accentHex = "#D97706";
  } else if (isMusic) {
    name = /\bdrum|beat\b/.test(q) ? "Pulse Box" : "Chord Pad";
    categoryLabel = "POCKET SYNTH TOY";
    headline = "CMAJ7 · 98 BPM";
    subline = "TAPE LO-FI KIT";
    theme = "chordling";
    form = "field";
    finish = "aluminum";
    computeId = "feather-rp2040";
    displayId = "oled-091";
    encoderId = "bourns-pec11r";
    keysId = "kailh-choc-keys";
    keyCount = 4;
    keyLabels = ["I", "IV", "V", "vi"];
    audioId = "max98357a-speaker";
    batteryId = "lipo-500";
    accentHex = "#F97316";
  } else if (isWeatherWall) {
    name = /\btransit|bus|train\b/.test(q)
      ? "Lineboard"
      : /\bstock|ticker\b/.test(q)
      ? "Ticker Tile"
      : "Daybreak Slate";
    categoryLabel = "MAGNETIC WALL TILE";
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
    accentHex = "#0F172A";
  } else if (isCompass) {
    name = /\bstars|astro\b/.test(q) ? "Star Dial" : "Lodestone Mk II";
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
    accentHex = "#38BDF8";
  } else if (isScience) {
    name = /\bair|co2|voc\b/.test(q) ? "Air Scout" : "Whyfinder Pro";
    categoryLabel = "FIELD SCIENCE TRICORDER";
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
    accentHex = "#10B981";
  } else if (isFocus) {
    name = /\bchess\b/.test(q) ? "Tempo Wedge" : "Plinth Calm";
    categoryLabel = "DESK FOCUS MONOLITH";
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
    accentHex = "#1F2937";
  } else if (isQuest) {
    name = /\bdice|dnd|rpg\b/.test(q)
      ? "Oracle Deck"
      : /\bhabit|tally|streak\b/.test(q)
      ? "Streak Clicker"
      : "Side Quest II";
    categoryLabel = "POCKET COMPANION";
    headline = /\bdice|dnd|rpg\b/.test(q)
      ? "D20 → 18"
      : /\bhabit|tally|streak\b/.test(q)
      ? "STREAK: 14D"
      : "SIDE QUEST";
    subline = /\bdice|dnd|rpg\b/.test(q)
      ? "ROLL INITIATIVE"
      : "TAP DONE TO STAMP";
    theme = "sidequest";
    form = "field";
    finish = "ceramic";
    displayTech = "oled";
    computeId = "feather-esp32s3";
    displayId = "oled-13";
    encoderId = "stemma-encoder";
    keysId = "kailh-choc-keys";
    keyCount = 3;
    keyLabels = /\bdice|dnd|rpg\b/.test(q)
      ? ["D6", "D20", "ROLL"]
      : ["START", "SKIP", "DONE"];
    audioId = "piezo-buzzer";
    batteryId = "lipo-1200";
    accentHex = "#FF5A1F";
  } else if (cleanPrompt.length > 0) {
    // Derive a clean short title from user prompt keywords
    const meaningfulWords = cleanPrompt
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length > 2 &&
          !["the", "and", "for", "with", "that", "this", "from", "make", "build", "gadget", "device", "small", "little", "want", "idea"].includes(
            w.toLowerCase()
          )
      );
    const titleWords = meaningfulWords.slice(0, 2).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    name = titleWords.length > 0 ? titleWords.join(" ") : "Detent Unit";
    headline = name.toUpperCase().slice(0, 16);
    subline = (meaningfulWords.slice(2, 5).join(" ") || "CUSTOM BUILD").toUpperCase().slice(0, 20);
  }

  // Explicit material overrides
  if (/\b(walnut|wood|oak|timber)\b/.test(q)) finish = "walnut";
  else if (/\b(aluminum|aluminium|metal|machined|anodized|steel|brass)\b/.test(q)) finish = "aluminum";
  else if (/\b(translucent|transparent|clear|frosted|polycarbonate|gameboy)\b/.test(q)) finish = "polycarbonate";
  else if (/\b(ceramic|porcelain|cream|ivory)\b/.test(q)) finish = "ceramic";
  else if (/\b(matte\s+pla|3d\s+printed|plastic)\b/.test(q)) finish = "pla";

  // Explicit form overrides
  if (/\b(wall|fridge|refrigerator|tile|flat\s+panel)\b/.test(q)) form = "tile";
  else if (/\b(desk|wedge|monitor|stand|monolith)\b/.test(q)) form = "desk";
  else if (/\b(dial|puck|round|circular|knob\s+only)\b/.test(q)) form = "dial";
  else if (/\b(pocket|handheld|field|portable|gameboy)\b/.test(q)) form = "field";

  // Explicit display overrides
  if (/\b(e-?ink|e-?paper|epaper|paper\s+screen)\b/.test(q)) {
    displayTech = "eink";
    if (computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft") {
      computeId = form === "tile" ? "xiao-esp32s3" : "feather-esp32s3";
    }
    displayId = form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
  } else if (/\b(color|colour|ips|tft|lcd)\b/.test(q)) {
    displayTech = "ips";
    if (computeId !== "m5stack-dial" && computeId !== "feather-esp32s3-tft") {
      displayId = "ips-154-st7789";
    }
  } else if (/\b(oled|monochrome)\b/.test(q)) {
    displayTech = "oled";
    if (computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft") {
      computeId = "feather-esp32s3";
    }
    displayId = "oled-13";
  }

  // Explicit sensor & peripheral overrides
  if (/\b(temp|humidity|pressure|barometer|air|voc|bme680|weather)\b/.test(q)) sensorIds.add("bme680");
  if (/\b(laser|distance|ruler|tof|rangefinder|vl53)\b/.test(q)) sensorIds.add("vl53l0x");
  if (/\b(compass|heading|north|magnetometer|lsm303)\b/.test(q)) sensorIds.add("lsm303agr");
  if (/\b(flashlight|neopixel|led\s+ring|glow|lamp|light)\b/.test(q)) sensorIds.add("neopixel-jewel");
  if (/\b(nfc|rfid|sticker|tap\s+tag)\b/.test(q)) sensorIds.add("ntag215-pack");
  if (/\b(speaker|sound|voice|synth|chord|chime\s+amp)\b/.test(q)) audioId = "max98357a-speaker";
  if (/\b(haptic|vibrat|silent|rumble)\b/.test(q)) audioId = "drv2605l-haptic";
  if (/\b(magnet|magnetic|fridge)\b/.test(q)) useMagnets = true;

  // Explicit no-solder / custom-pcb overrides
  const wantsNoSolder = /\b(no[\s-]?solder|zero[\s-]?solder|snap[\s-]?together|beginner)\b/.test(q);
  const wantsCustomPcb = /\b(custom\s+pcb|jlcpcb|thin\s+pcb|pcb\s+handoff)\b/.test(q);

  if (wantsNoSolder) {
    if (form === "dial") {
      computeId = "m5stack-dial";
      displayId = null;
      encoderId = null;
      keysId = null;
      audioId = null;
      displayTech = "ips";
      keyCount = 0;
      keyLabels = [];
    } else {
      computeId = "feather-esp32s3-tft";
      displayId = null;
      keysId = null;
      audioId = null;
      displayTech = "ips";
      if (encoderId === "bourns-pec11r") encoderId = "stemma-encoder";
      sensorIds.delete("neopixel-jewel");
    }
  }

  // Prevent magnet + compass conflict
  if (useMagnets && sensorIds.has("lsm303agr")) {
    useMagnets = false;
  }

  // Dimensions calibrated to form factor + active display
  let dimensions: DeviceDesign["dimensions"];
  if (form === "tile") {
    dimensions = { width: 112, depth: 112, height: wantsCustomPcb ? 14 : 17, radius: 12, wall: 2.2 };
  } else if (form === "desk") {
    dimensions = { width: 128, depth: 62, height: wantsCustomPcb ? 32 : 42, radius: 6, wall: 2.8 };
  } else if (form === "dial") {
    dimensions = { width: 86, depth: 86, height: wantsCustomPcb ? 28 : 35, radius: 43, wall: 2.6 };
  } else {
    dimensions = { width: 118, depth: 72, height: wantsCustomPcb ? 18 : 24, radius: 10, wall: 2.4 };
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

  let synthesized: DeviceDesign = {
    id: slugify(name),
    code,
    name,
    categoryLabel,
    tagline:
      cleanPrompt.length > 10
        ? cleanPrompt.slice(0, 130)
        : `Custom ${form} hardware instrument crafted around real off-the-shelf breakouts.`,
    prompt: cleanPrompt || base.prompt,
    form,
    finish,
    dimensions,
    sparkVibe: base.sparkVibe,
    buildMode: wantsCustomPcb ? "custom-pcb" : "breakouts",
    display: {
      enabled: true,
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
    silkscreenTop: `${code} // ${name.toUpperCase()}`,
    firmwareStack:
      computeId === "m5stack-dial"
        ? "Arduino / PlatformIO (M5Dial)"
        : computeId === "xiao-esp32s3" && displayTech === "eink"
        ? "ESPHome / Arduino Deep Sleep + GxEPD2"
        : "CircuitPython 9 (Adafruit Bundle)",
    firmwareSnippet: "",
    printFilament: kidSafe ? "PETG + TPU Bumper" : form === "dial" ? "PETG" : "PLA Matte",
    printHoursEst: form === "desk" ? 4.0 : form === "tile" ? 3.7 : form === "dial" ? 2.6 : 3.3,
    printGramsEst: form === "desk" ? 88 : form === "tile" ? 72 : form === "dial" ? 54 : 66,
    honestLimits: [
      "Synthesized locally from Detent's verified component catalog — inspect the Compatibility Checks tab before ordering.",
      displayTech === "eink"
        ? "E-ink refreshes take 1.5–2 seconds; design UI around calm per-minute updates."
        : "Adjust OLED/IPS brightness to 50% for multi-day pocket battery life.",
    ],
    kidSafe,
    synthesizedBy: "local",
  };

  if (kidSafe) {
    synthesized = applyKidSafeMode(synthesized, true);
  }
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

  // Split pasted chat transcripts, bullets, numbered lists, or blank-line paragraphs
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
    // Split a single block into sentences/clauses
    const sentences = raw
      .split(/(?<=[.!?])\s+|;\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12);
    if (sentences.length >= 2) {
      prompts = sentences.slice(0, 4);
    } else {
      // Create 3 distinct hardware interpretations of the single idea
      prompts = [
        `${raw} — pocket handheld with OLED and tactile keys`,
        `${raw} — calm walnut e-ink desk monolith with brass detent dial`,
        `${raw} — zero-solder translucent round dial relic`,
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
