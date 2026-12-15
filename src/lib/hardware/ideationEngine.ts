import {
  buildShoppingSlotsForDesign,
  CAPABILITY_BY_ID,
  FORM_ARCHETYPE_OPTIONS,
  FRICTION_MOMENTS,
  type FormArchetypeId,
} from "@/data/capabilities";
import { COMPONENT_BY_ID } from "@/data/components";
import { generateFirmwareForDesign } from "@/lib/hardware/bomEngine";
import { applyKidSafeMode, ensureProductBrief } from "@/lib/hardware/vibeEngine";
import type {
  DeviceDesign,
  DistinctiveHardwareFeatures,
  FormFactorId,
  MaterialId,
  SparkVibeLevel,
} from "@/types/hardware";

export interface IdeationInput {
  capabilityIds: string[];
  frictionMomentId?: string;
  freeformIdea?: string;
  antiFeatures: string[];
  formArchetype?: string;
  ritualChoice?: string;
  budgetCeilingUsd?: number;
  drawerItems?: string[];
}

export interface IdeationProposal {
  id: string;
  angle: string;
  title: string;
  pitch: string;
  ritual: string;
  whyHardwareWins: string;
  standoutCapability: string;
  estCostUsd: number;
  design: DeviceDesign;
}

export interface RefinementPrompt {
  id: string;
  question: string;
  whyItMatters: string;
  options: Array<{
    id: string;
    label: string;
    effectSummary: string;
    patch: Partial<IdeationInput>;
  }>;
}

export interface IdeationResult {
  proposals: IdeationProposal[];
  refinementQuestions: RefinementPrompt[];
  capabilityInsight: string;
}

const CAPABILITY_EST_USD: Record<string, number> = {
  "mmwave-radar": 11,
  "nfc-tokens": 12,
  "tof-laser": 15,
  "thermal-ir": 42,
  "air-atmosphere": 19,
  "imu-compass": 13,
  "thermal-printer": 42,
  "epaper-ink": 24,
  "ambient-glow": 9,
  "i2s-voice": 10,
  "haptic-clicks": 10,
  "rotary-ring": 10,
  "lora-offgrid": 26,
  "esp-now": 14,
  "wifi-glance": 14,
  "offline-hermit": 12,
};

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "makeable-concept"
  );
}

function makeCode(name: string, offset = 0): string {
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
  const num = 10 + ((hashSeed(name) + offset * 7) % 85);
  return `${prefix}–${num}`;
}

function inferCapabilitiesFromText(text: string): string[] {
  const q = text.toLowerCase();
  const inferred: string[] = [];

  if (/\b(radar|mmwave|presence|enter|walk\s+in|breathing|sleep|posture)\b/.test(q)) {
    inferred.push("mmwave-radar");
  }
  if (/\b(nfc|rfid|token|wood|block|card|sticker|bedtime|story|kid|kids|album|vinyl)\b/.test(q)) {
    inferred.push("nfc-tokens");
  }
  if (/\b(laser|distance|ruler|gesture|wave|hover|level|height|tricorder)\b/.test(q)) {
    inferred.push("tof-laser");
  }
  if (/\b(heat|thermal\s+cam|infrared|hot|coffee|tea|mug|stove|draft|warmth)\b/.test(q)) {
    inferred.push("thermal-ir");
  }
  if (/\b(air|co2|stuffy|voc|weather|storm|barometer|altitude|plant|sourdough|humidity)\b/.test(q)) {
    inferred.push("air-atmosphere");
  }
  if (/\b(compass|north|tilt|shake|flip|cube|dice|stars|astro|heading|trail)\b/.test(q)) {
    inferred.push("imu-compass");
  }
  if (/\b(print|printer|paper|receipt|ticket|chit|fortune|grocery|checklist|note|doodle)\b/.test(q)) {
    inferred.push("thermal-printer");
  }
  if (/\b(e-?ink|e-?paper|epaper|focus|pomodoro|desk|fridge|tide|transit|calendar|monolith)\b/.test(q)) {
    inferred.push("epaper-ink");
  }
  if (/\b(glow|light|lamp|ambient|screenless|no\s+screen|sunset|candle|totem|stone|color)\b/.test(q)) {
    inferred.push("ambient-glow");
  }
  if (/\b(voice|audio|music|synth|chord|drum|story|chime|speaker|sound|jam|noise)\b/.test(q)) {
    inferred.push("i2s-voice");
  }
  if (/\b(haptic|vibrat|heartbeat|silent|buzz|meditat|breath|click|pacer)\b/.test(q)) {
    inferred.push("haptic-clicks");
  }
  if (/\b(dial|knob|rotary|wheel|turn|twist|volume|timer|brew|scrub)\b/.test(q)) {
    inferred.push("rotary-ring");
  }
  if (/\b(lora|off[\s-]?grid|mile|ski|hike|camp|festival|walkie|pager|radio|antenna)\b/.test(q)) {
    inferred.push("lora-offgrid");
  }
  if (/\b(pair|sibling|two|partner|upstairs|downstairs|room[\s-]to[\s-]room|esp[\s-]?now)\b/.test(q)) {
    inferred.push("esp-now");
  }
  if (/\b(wi-?fi|weather|train|bus|flight|news|remote|grandparent|send\s+note)\b/.test(q)) {
    inferred.push("wifi-glance");
  }
  if (/\b(offline|hermit|no\s+wi-?fi|forever|instant)\b/.test(q)) {
    inferred.push("offline-hermit");
  }

  return Array.from(new Set(inferred));
}

function extractSubjectPhrase(freeformIdea?: string, frictionTitle?: string): string {
  const clean = (freeformIdea ?? "").trim();
  if (clean.length >= 4) {
    const words = clean
      .replace(/[^a-zA-Z0-9\s'-]/g, " ")
      .split(/\s+/)
      .filter(
        (w) =>
          w.length > 2 &&
          ![
            "want",
            "build",
            "make",
            "device",
            "gadget",
            "something",
            "that",
            "with",
            "from",
            "for",
            "the",
            "and",
            "into",
            "like",
            "really",
          ].includes(w.toLowerCase())
      );
    if (words.length > 0) {
      return words.slice(0, 3).join(" ");
    }
  }
  if (frictionTitle) {
    return frictionTitle.split(" ").slice(0, 4).join(" ");
  }
  return "everyday ritual";
}

function estimateCostUsd(
  design: DeviceDesign,
  capabilityIds: string[],
  drawerItems: string[] = []
): number {
  let total = 0;

  // Base compute + enclosure filament/inserts
  const compute = COMPONENT_BY_ID[design.modules.computeId];
  total += compute ? compute.priceUsd : 16;
  total += 6; // filament + M2.5 inserts + wiring

  // Capability module costs
  for (const capId of capabilityIds) {
    if (capId === "offline-hermit" || capId === "wifi-glance" || capId === "esp-now") continue;
    if (capId === "lora-offgrid") {
      // Replaces standard MCU cost delta
      total += 12;
      continue;
    }
    total += CAPABILITY_EST_USD[capId] ?? 10;
  }

  // Battery
  if (design.modules.batteryId) {
    const bat = COMPONENT_BY_ID[design.modules.batteryId];
    total += bat ? bat.priceUsd : 9;
  }

  // Mechanical keys if present
  if (design.controls.keyCount > 0 && design.modules.keysId) {
    total += design.controls.keyCount === 1 ? 4 : 12;
  }

  // Credit for parts already sitting in the user's drawer
  if (drawerItems.length > 0) {
    const discount = Math.min(26, drawerItems.length * 9);
    total = Math.max(18, total - discount);
  }

  return Math.round(total);
}

interface ArchetypeBlueprint {
  form: FormFactorId;
  finish: MaterialId;
  dimensions: DeviceDesign["dimensions"];
  sparkVibe: SparkVibeLevel;
  displayEnabled: boolean;
  displayTech: DeviceDesign["display"]["tech"];
  features: DistinctiveHardwareFeatures;
  hasEncoder: boolean;
  keyCount: 0 | 1 | 3 | 4;
  keyLabels: string[];
  theme: DeviceDesign["display"]["theme"];
  accentHex: string;
}

function getArchetypeBlueprint(archetypeId: FormArchetypeId): ArchetypeBlueprint {
  switch (archetypeId) {
    case "screenless-totem":
      return {
        form: "tile",
        finish: "polycarbonate",
        dimensions: { width: 98, depth: 98, height: 22, radius: 14, wall: 2.4 },
        sparkVibe: 4,
        displayEnabled: false,
        displayTech: "oled",
        features: { hasAmbientLightMatrix: true, ambientGlowHex: "#FA8231" },
        hasEncoder: false,
        keyCount: 1,
        keyLabels: ["PULSE"],
        theme: "hearth",
        accentHex: "#FA8231",
      };
    case "paper-dispenser":
      return {
        form: "desk",
        finish: "ceramic",
        dimensions: { width: 96, depth: 82, height: 52, radius: 8, wall: 2.8 },
        sparkVibe: 3,
        displayEnabled: false,
        displayTech: "oled",
        features: { hasThermalPaperSlot: true },
        hasEncoder: false,
        keyCount: 1,
        keyLabels: ["PRINT"],
        theme: "chit",
        accentHex: "#FF5A1F",
      };
    case "field-radio":
      return {
        form: "field",
        finish: "aluminum",
        dimensions: { width: 114, depth: 66, height: 24, radius: 8, wall: 2.4 },
        sparkVibe: 3,
        displayEnabled: true,
        displayTech: "oled",
        features: { hasAntenna: true },
        hasEncoder: true,
        keyCount: 3,
        keyLabels: ["PING", "MODE", "SEND"],
        theme: "beacon",
        accentHex: "#38BDF8",
      };
    case "walnut-monolith":
      return {
        form: "desk",
        finish: "walnut",
        dimensions: { width: 128, depth: 62, height: 42, radius: 6, wall: 3.0 },
        sparkVibe: 1,
        displayEnabled: true,
        displayTech: "eink",
        features: {},
        hasEncoder: true,
        keyCount: 0,
        keyLabels: [],
        theme: "plinth",
        accentHex: "#1F2937",
      };
    case "rotary-dock":
      return {
        form: "dial",
        finish: "walnut",
        dimensions: { width: 94, depth: 94, height: 34, radius: 47, wall: 2.8 },
        sparkVibe: 2,
        displayEnabled: false,
        displayTech: "oled",
        features: {
          hasNfcLandingPad: true,
          hasAmbientLightMatrix: true,
          ambientGlowHex: "#F5A65B",
        },
        hasEncoder: true,
        keyCount: 0,
        keyLabels: [],
        theme: "touchstone",
        accentHex: "#F5A65B",
      };
    case "exposed-pcb":
      return {
        form: "field",
        finish: "polycarbonate",
        dimensions: { width: 112, depth: 62, height: 22, radius: 7, wall: 2.2 },
        sparkVibe: 5,
        displayEnabled: true,
        displayTech: "oled",
        features: {},
        hasEncoder: true,
        keyCount: 4,
        keyLabels: ["I", "II", "III", "GO"],
        theme: "loom",
        accentHex: "#F97316",
      };
  }
}

function buildDesignFromCapabilities(params: {
  title: string;
  categoryLabel: string;
  tagline: string;
  prompt: string;
  moment: string;
  ritual: string;
  archetypeId: FormArchetypeId;
  capabilityIds: string[];
  antiFeatures: string[];
  budgetCeilingUsd?: number;
  drawerItems?: string[];
  headline: string;
  subline: string;
  seedOffset: number;
}): DeviceDesign {
  const bp = getArchetypeBlueprint(params.archetypeId);
  const caps = new Set(params.capabilityIds);
  const anti = new Set(params.antiFeatures);

  const wantsScreenless = anti.has("No screen — ambient only");
  const wantsZeroSolder = anti.has("Zero soldering (plug & play)");
  const wantsWeeksBattery = anti.has("Weeks of battery life");
  const wantsKidSafe = anti.has("Kid-droppable (no loose magnets)");
  const wantsBudgetCap =
    anti.has("Under $65 total") ||
    (typeof params.budgetCeilingUsd === "number" && params.budgetCeilingUsd <= 65);

  const features: DistinctiveHardwareFeatures = { ...bp.features };
  const sensorIds = new Set<string>();

  if (caps.has("nfc-tokens")) {
    features.hasNfcLandingPad = true;
    sensorIds.add("ntag215-pack");
  }
  if (caps.has("thermal-printer")) {
    features.hasThermalPaperSlot = true;
  }
  if (caps.has("lora-offgrid")) {
    features.hasAntenna = true;
  }
  if (caps.has("ambient-glow") || wantsScreenless) {
    features.hasAmbientLightMatrix = true;
    features.ambientGlowHex = features.ambientGlowHex ?? bp.accentHex;
    sensorIds.add("neopixel-jewel");
  }
  if (caps.has("air-atmosphere")) sensorIds.add("bme680");
  if (caps.has("tof-laser")) sensorIds.add("vl53l0x");
  if (caps.has("imu-compass")) sensorIds.add("lsm303agr");

  // Compute selection
  let computeId = "feather-esp32s3";
  if (
    caps.has("offline-hermit") &&
    !caps.has("wifi-glance") &&
    !caps.has("esp-now") &&
    !caps.has("lora-offgrid") &&
    params.archetypeId === "exposed-pcb"
  ) {
    computeId = "feather-rp2040";
  } else if (bp.form === "tile") {
    computeId = "xiao-esp32s3";
  }

  // Display selection
  let displayEnabled = bp.displayEnabled;
  let displayTech = bp.displayTech;
  let displayId: string | null = null;

  if (wantsScreenless || caps.has("thermal-printer")) {
    displayEnabled = false;
    displayId = null;
  } else if (caps.has("epaper-ink")) {
    displayEnabled = true;
    displayTech = "eink";
    displayId = bp.form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
  } else if (caps.has("thermal-ir")) {
    displayEnabled = true;
    displayTech = "ips";
    displayId = "ips-154-st7789";
  } else if (displayEnabled) {
    displayId =
      displayTech === "eink"
        ? bp.form === "tile"
          ? "eink-42-waveshare"
          : "eink-29-wing"
        : params.archetypeId === "exposed-pcb"
        ? "oled-091"
        : "oled-13";
  }

  // Controls selection
  let hasEncoder = bp.hasEncoder || caps.has("rotary-ring");
  let encoderId: string | null = hasEncoder
    ? params.archetypeId === "exposed-pcb" && !wantsZeroSolder
      ? "bourns-pec11r"
      : "stemma-encoder"
    : null;
  let keyCount: 0 | 1 | 3 | 4 = bp.keyCount;
  let keyLabels = [...bp.keyLabels];
  let keysId: string | null = keyCount > 0 && !wantsZeroSolder ? "kailh-choc-keys" : null;

  if (features.hasThermalPaperSlot && keyCount === 0) {
    keyCount = 1;
    keyLabels = ["PRINT"];
    keysId = wantsZeroSolder ? null : "kailh-choc-keys";
  }

  // Audio / haptics
  let audioId: string | null = null;
  if (caps.has("i2s-voice")) {
    audioId = "max98357a-speaker";
  } else if (caps.has("haptic-clicks")) {
    audioId = "drv2605l-haptic";
  } else if (features.hasThermalPaperSlot || caps.has("tof-laser")) {
    audioId = "piezo-buzzer";
  }

  // Zero-solder adjustment
  if (wantsZeroSolder) {
    if (bp.form === "dial" && !features.hasThermalPaperSlot) {
      computeId = "m5stack-dial";
      displayId = null;
      encoderId = null;
      keysId = null;
      audioId = caps.has("i2s-voice") ? "max98357a-speaker" : null;
      hasEncoder = true;
      keyCount = 0;
      keyLabels = [];
    } else {
      computeId = "feather-esp32s3";
      if (encoderId === "bourns-pec11r") encoderId = "stemma-encoder";
      keysId = null;
    }
  }

  // Power & magnets
  const batteryId = wantsWeeksBattery || displayTech === "eink" || features.hasThermalPaperSlot
    ? "lipo-2000"
    : bp.form === "dial" || params.archetypeId === "exposed-pcb"
    ? "lipo-500"
    : "lipo-1200";

  const useMagnets =
    bp.form === "tile" && !wantsKidSafe && !sensorIds.has("lsm303agr");

  const dimensions = { ...bp.dimensions };
  if (features.hasThermalPaperSlot) {
    dimensions.width = Math.max(dimensions.width, 96);
    dimensions.depth = Math.max(dimensions.depth, 80);
    dimensions.height = Math.max(dimensions.height, 50);
  }

  const resolution: [number, number] =
    computeId === "m5stack-dial"
      ? [240, 240]
      : displayId === "eink-42-waveshare"
      ? [400, 300]
      : displayId === "eink-29-wing"
      ? [296, 128]
      : displayId === "oled-091"
      ? [128, 32]
      : displayId === "ips-154-st7789"
      ? [240, 240]
      : [128, 64];

  const code = makeCode(params.title, params.seedOffset);

  const howItWorks: string[] = [];
  for (const capId of caps) {
    const cap = CAPABILITY_BY_ID[capId];
    if (cap) {
      howItWorks.push(`${cap.name.split("(")[0].trim()}: ${cap.plainEnglish}`);
    }
  }
  if (params.drawerItems && params.drawerItems.length > 0) {
    howItWorks.push(
      `Reuses parts you already own (${params.drawerItems.slice(0, 3).join(", ")}) to trim build cost and bench time.`
    );
  }
  if (howItWorks.length === 0) {
    howItWorks.push(
      "Runs locally on off-the-shelf plug-and-play breakouts inside a custom 3D-printed shell."
    );
  }

  const honestLimits: string[] = [];
  for (const capId of caps) {
    const cap = CAPABILITY_BY_ID[capId];
    if (cap && honestLimits.length < 2) {
      honestLimits.push(cap.tradeoff);
    }
  }
  if (wantsBudgetCap && (caps.has("thermal-printer") || caps.has("thermal-ir"))) {
    honestLimits.push(
      "Budget ceiling note: thermal printers and MLX90640 IR cameras cost ~$38–45 alone — stay under $65 by pairing with a bare XIAO ESP32S3 or swapping to ambient light / e-paper."
    );
  }
  if (honestLimits.length === 0) {
    honestLimits.push(
      "Verify module clearances and I2C address notes in the Compatibility tab before printing the shell."
    );
  }

  const hasAnyFeature =
    Boolean(features.hasAntenna) ||
    Boolean(features.hasThermalPaperSlot) ||
    Boolean(features.hasNfcLandingPad) ||
    Boolean(features.hasAmbientLightMatrix);

  let design: DeviceDesign = {
    id: `${slugify(params.title)}-${params.seedOffset}`,
    code,
    name: params.title,
    categoryLabel: params.categoryLabel,
    tagline: params.tagline,
    prompt: params.prompt,
    form: bp.form,
    finish: bp.finish,
    dimensions,
    sparkVibe: bp.sparkVibe,
    buildMode: "breakouts",
    display: {
      enabled: displayEnabled,
      tech: displayTech,
      theme: bp.theme,
      resolution,
      headline: params.headline.toUpperCase().slice(0, 20),
      subline: params.subline.toUpperCase().slice(0, 24),
      accentHex: bp.accentHex,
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
    silkscreenTop: `${code} // ${params.title.toUpperCase()}`,
    firmwareStack: caps.has("lora-offgrid")
      ? "Arduino / RadioLib SX1262 LoRa 915MHz"
      : computeId === "m5stack-dial"
      ? "Arduino / PlatformIO (M5Dial)"
      : caps.has("mmwave-radar")
      ? "ESPHome / Arduino ESP32 (LD2410 mmWave)"
      : "CircuitPython 9 (Adafruit Bundle)",
    firmwareSnippet: "",
    printFilament: wantsKidSafe ? "PETG + TPU Bumper" : bp.form === "dial" ? "PETG" : "PLA Matte",
    printHoursEst:
      features.hasThermalPaperSlot ? 4.7 : bp.form === "desk" ? 4.0 : bp.form === "dial" ? 3.1 : 3.2,
    printGramsEst:
      features.hasThermalPaperSlot ? 116 : bp.form === "desk" ? 88 : bp.form === "dial" ? 68 : 64,
    honestLimits,
    kidSafe: wantsKidSafe,
    synthesizedBy: "local",
  };

  if (wantsKidSafe) {
    design = applyKidSafeMode(design, true);
  }

  design.productBrief = {
    moment: params.moment,
    ritual: params.ritual,
    antiFeatures: Array.from(
      new Set([
        ...params.antiFeatures,
        ...(displayEnabled ? [] : ["No screen — ambient only"]),
      ])
    ),
    capabilityIds: Array.from(caps),
    howItWorks: howItWorks.slice(0, 4),
    shoppingSlots: buildShoppingSlotsForDesign(design, Array.from(caps)),
  };

  design.firmwareSnippet = generateFirmwareForDesign(design);
  return design;
}

function buildCapabilityInsight(
  capabilityIds: string[],
  antiFeatures: string[],
  budgetCeilingUsd?: number
): string {
  const blocks = capabilityIds
    .map((id) => CAPABILITY_BY_ID[id])
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  if (blocks.length === 0) {
    return "Most people picture a screen and buttons first — try combining a silent sensor (like 24GHz mmWave radar or NFC wooden tokens) with a bold output (like a thermal ticket printer or diffused warm glow) to build something a phone can never imitate.";
  }

  const names = blocks.map((b) => b.name.split("(")[0].trim());
  const first = blocks[0];
  const powerNotes = blocks.find(
    (b) => b.id === "thermal-printer" || b.id === "mmwave-radar" || b.id === "lora-offgrid"
  );

  const unlockPart =
    blocks.length === 1
      ? `${names[0]} (${first.typicalPriceUsd}) unlocks ${first.unlocks.charAt(0).toLowerCase()}${first.unlocks.slice(1)}`
      : `Pairing ${names.slice(0, -1).join(", ")} with ${names[names.length - 1]} turns off-the-shelf modules into a focused physical ritual instead of another notification screen.`;

  const constraintPart = powerNotes
    ? ` Heads-up: ${powerNotes.tradeoff}`
    : antiFeatures.includes("No screen — ambient only")
    ? " Dropping the screen altogether cuts cost by ~$20, doubles battery life, and makes the object feel like furniture instead of electronics."
    : budgetCeilingUsd && budgetCeilingUsd <= 65
    ? ` Keeping total parts under $${budgetCeilingUsd} favors lean RP2040/XIAO boards and diffused light or haptic feedback over pricier thermal arrays.`
    : ` Real-world note: ${first.powerNote}`;

  return `${unlockPart}${constraintPart}`;
}

function buildRefinementQuestions(
  input: IdeationInput,
  activeCaps: string[]
): RefinementPrompt[] {
  const hasCap = (id: string) => activeCaps.includes(id);
  const hasAnti = (label: string) => input.antiFeatures.includes(label);

  // Q1: Interaction Ritual
  const q1: RefinementPrompt = {
    id: "refine-ritual",
    question: "How should a human trigger this in the real world?",
    whyItMatters:
      "The first 2 seconds of physical touch decide whether an object becomes a daily ritual or sits in a drawer.",
    options: [
      {
        id: "ritual-token",
        label: "Drop a wooden NFC token onto it",
        effectSummary: "Adds an NFC brass landing pad — zero menus, magical for kids & albums.",
        patch: {
          capabilityIds: Array.from(new Set([...activeCaps, "nfc-tokens"])).slice(0, 4),
          formArchetype: "rotary-dock",
          ritualChoice: "Set a physical wooden token onto the recessed pad to trigger immediately.",
        },
      },
      {
        id: "ritual-presence",
        label: "Wake silently when I walk near (mmWave)",
        effectSummary: "Adds 24GHz through-shell presence radar so you never touch a switch.",
        patch: {
          capabilityIds: Array.from(new Set([...activeCaps, "mmwave-radar", "ambient-glow"])).slice(0, 4),
          formArchetype: "screenless-totem",
          ritualChoice: "Senses presence through the frosted shell and responds with warm breathing light.",
        },
      },
      {
        id: "ritual-paper",
        label: "Slap ONE big key & tear off a paper stub",
        effectSummary: "Switches to a matte ceramic thermal receipt wedge with a single action key.",
        patch: {
          capabilityIds: Array.from(new Set([...activeCaps, "thermal-printer"])).slice(0, 4),
          formArchetype: "paper-dispenser",
          ritualChoice: "Press one vermilion mechanical key and tear off a warm 58mm paper ticket.",
        },
      },
      {
        id: "ritual-dial",
        label: "Twist a heavy brass 24-click detent wheel",
        effectSummary: "Anchors the interaction around eyes-free analog rotation + haptic click.",
        patch: {
          capabilityIds: Array.from(new Set([...activeCaps, "rotary-ring", "haptic-clicks"])).slice(0, 4),
          formArchetype: "walnut-monolith",
          ritualChoice: "Rotate the weighted brass knob by feel and click once to commit.",
        },
      },
    ],
  };

  // Q2: Bold Anti-Feature / Constraint
  const q2: RefinementPrompt = {
    id: "refine-antifeature",
    question: "What are you brave enough to leave OUT?",
    whyItMatters:
      "Great hardware isn't a miniature smartphone — removing screens, Wi-Fi, or solder joints creates unmistakable character.",
    options: [
      {
        id: "anti-noscreen",
        label: hasAnti("No screen — ambient only")
          ? "Bring back a calm e-paper display"
          : "Kill the screen completely (ambient light + touch only)",
        effectSummary: hasAnti("No screen — ambient only")
          ? "Adds glare-free e-paper while staying calm and notification-free."
          : "Removes pixels entirely — communicates through diffused RGBW glow, voice, or haptics.",
        patch: hasAnti("No screen — ambient only")
          ? {
              antiFeatures: input.antiFeatures.filter((a) => a !== "No screen — ambient only"),
              capabilityIds: Array.from(new Set([...activeCaps, "epaper-ink"])).slice(0, 4),
            }
          : {
              antiFeatures: Array.from(new Set([...input.antiFeatures, "No screen — ambient only"])),
              capabilityIds: Array.from(new Set([...activeCaps.filter((c) => c !== "epaper-ink"), "ambient-glow"])).slice(0, 4),
            },
      },
      {
        id: "anti-zerosolder",
        label: "Zero soldering — 100% plug & play weekend build",
        effectSummary: "Locks onto STEMMA QT / M5Stack Dial breakouts so anyone can assemble in 1 hour.",
        patch: {
          antiFeatures: Array.from(new Set([...input.antiFeatures, "Zero soldering (plug & play)"])),
        },
      },
      {
        id: "anti-offline",
        label: "100% offline hermit (works 10 years from now)",
        effectSummary: "Cuts cloud accounts and Wi-Fi setup — instant boot, zero subscriptions.",
        patch: {
          antiFeatures: Array.from(new Set([...input.antiFeatures, "Zero phone app"])),
          capabilityIds: Array.from(
            new Set([...activeCaps.filter((c) => c !== "wifi-glance"), "offline-hermit"])
          ).slice(0, 4),
        },
      },
      {
        id: "anti-budget",
        label: "Keep total off-the-shelf parts under $65",
        effectSummary: "Steers away from $40+ printers/thermal cameras toward lean $8–18 sensors.",
        patch: {
          budgetCeilingUsd: 65,
          antiFeatures: Array.from(new Set([...input.antiFeatures, "Under $65 total"])),
        },
      },
    ],
  };

  // Q3: Unexpected Hardware Twist
  const twistOptions: RefinementPrompt["options"] = [];
  if (!hasCap("thermal-printer")) {
    twistOptions.push({
      id: "twist-printer",
      label: "+ Micro Receipt Printer (physical paper tickets)",
      effectSummary: "Turns digital state into tear-off 58mm paper artifacts with zero ink.",
      patch: {
        capabilityIds: Array.from(new Set([...activeCaps, "thermal-printer"])).slice(0, 4),
        formArchetype: "paper-dispenser",
      },
    });
  }
  if (!hasCap("lora-offgrid")) {
    twistOptions.push({
      id: "twist-lora",
      label: "+ 2-Mile Off-Grid LoRa Radio (no cell towers)",
      effectSummary: "Lets two sibling devices ping each other across parks, trails, or ski runs.",
      patch: {
        capabilityIds: Array.from(new Set([...activeCaps, "lora-offgrid"])).slice(0, 4),
        formArchetype: "field-radio",
      },
    });
  }
  if (!hasCap("thermal-ir")) {
    twistOptions.push({
      id: "twist-thermal",
      label: "+ Heat Vision IR Array (sees warm mugs & hands)",
      effectSummary: "Adds contactless 32×24 thermal sensing for tea, stoves, or invisible heat.",
      patch: {
        capabilityIds: Array.from(new Set([...activeCaps, "thermal-ir"])).slice(0, 4),
      },
    });
  }
  if (!hasCap("esp-now")) {
    twistOptions.push({
      id: "twist-sibling",
      label: "+ Direct Sibling Pair (two linked objects across rooms)",
      effectSummary: "Uses router-free ESP-NOW so tapping one object lights or chimes its twin.",
      patch: {
        capabilityIds: Array.from(new Set([...activeCaps, "esp-now"])).slice(0, 4),
      },
    });
  }
  if (!hasCap("i2s-voice")) {
    twistOptions.push({
      id: "twist-voice",
      label: "+ Real Voice & Lo-Fi Speaker (I2S 3W audio)",
      effectSummary: "Replaces harsh beeps with warm spoken prompts, stories, or acoustic marimba chimes.",
      patch: {
        capabilityIds: Array.from(new Set([...activeCaps, "i2s-voice"])).slice(0, 4),
      },
    });
  }

  const q3: RefinementPrompt = {
    id: "refine-superpower",
    question: "Want to bolt on one unexpected $10–$40 superpower?",
    whyItMatters:
      "Combining two unlikely off-the-shelf modules is where genuinely original hardware inventions are born.",
    options: twistOptions.slice(0, 4),
  };

  return [q1, q2, q3];
}

export function generateIdeationProposals(input: IdeationInput): IdeationResult {
  const friction = FRICTION_MOMENTS.find((m) => m.id === input.frictionMomentId);
  const inferredFromIdea = input.freeformIdea
    ? inferCapabilitiesFromText(input.freeformIdea)
    : [];

  // Resolve active capabilities: explicit picks first, then freeform inference, then friction spark, then bold varied defaults
  let activeCaps = input.capabilityIds.filter((id) => Boolean(CAPABILITY_BY_ID[id]));
  if (activeCaps.length === 0 && inferredFromIdea.length > 0) {
    activeCaps = inferredFromIdea.slice(0, 3);
  }
  if (activeCaps.length === 0 && friction) {
    activeCaps = [...friction.recommendedCapabilityIds];
  }
  if (activeCaps.length === 0) {
    activeCaps = ["nfc-tokens", "ambient-glow", "i2s-voice"];
  }

  const subject = extractSubjectPhrase(input.freeformIdea, friction?.title);
  const cleanSubjectTitle = subject
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  const momentText =
    input.freeformIdea?.trim() ||
    friction?.title ||
    "Replacing a distracting smartphone workflow with a calm, single-purpose physical object.";

  const preferredArchetype = FORM_ARCHETYPE_OPTIONS.find(
    (a) => a.id === input.formArchetype
  )?.id;

  // Pick 3 genuinely divergent physical forms — NEVER 3 copies of the same generic OLED rectangle!
  const hasPrinter = activeCaps.includes("thermal-printer");
  const hasLora = activeCaps.includes("lora-offgrid");
  const hasNfc = activeCaps.includes("nfc-tokens");
  const hasRadar = activeCaps.includes("mmwave-radar");
  const hasAudio = activeCaps.includes("i2s-voice");
  const hasEpaper = activeCaps.includes("epaper-ink");

  const archetype1: FormArchetypeId =
    preferredArchetype ??
    (hasNfc
      ? "rotary-dock"
      : hasRadar
      ? "screenless-totem"
      : "screenless-totem");

  const archetype2: FormArchetypeId =
    archetype1 === "paper-dispenser"
      ? hasAudio
        ? "exposed-pcb"
        : "rotary-dock"
      : hasPrinter
      ? "paper-dispenser"
      : hasAudio
      ? "exposed-pcb"
      : "paper-dispenser";

  const isKidsMoment = input.frictionMomentId === "kids-bedtime-magic";
  const archetype3: FormArchetypeId =
    isKidsMoment
      ? "screenless-totem"
      : archetype1 === "field-radio"
      ? hasEpaper
        ? "walnut-monolith"
        : "rotary-dock"
      : hasLora
      ? "field-radio"
      : hasEpaper
      ? "walnut-monolith"
      : hasRadar
      ? "walnut-monolith"
      : "walnut-monolith";

  const subjectWord = cleanSubjectTitle.split(" ")[0];

  // Proposal 1: Screenless Tactile Ritual (only rotary-dock carries nfc-tokens)
  const caps1 = Array.from(
    new Set([
      ...activeCaps.filter(
        (c) => c !== "epaper-ink" && (archetype1 === "rotary-dock" || c !== "nfc-tokens")
      ),
      archetype1 === "rotary-dock" && hasNfc ? "nfc-tokens" : "ambient-glow",
      activeCaps.includes("haptic-clicks") ? "haptic-clicks" : "rotary-ring",
    ])
  ).slice(0, 4);

  const title1 =
    archetype1 === "rotary-dock" && hasNfc
      ? `${subjectWord} Story Dock`
      : hasRadar
      ? `${subjectWord} Glow Stone`
      : `${subjectWord} Night Lamp`;

  const ritual1 =
    input.ritualChoice ||
    (archetype1 === "rotary-dock" && hasNfc
      ? `Set a wooden token onto the recessed brass pad to begin your ${subject} ritual — twist the weighted ring by feel with zero screen glare.`
      : `Walk up or palm the frosted stone — warm diffused light and a soft haptic heartbeat guide your ${subject} moment with zero text or notifications.`);

  const design1 = buildDesignFromCapabilities({
    title: title1,
    categoryLabel: archetype1 === "rotary-dock" && hasNfc ? "NFC TACTILE DOCK" : "SCREENLESS AMBIENT TOTEM",
    tagline: `Zero-screen ${archetype1 === "rotary-dock" ? "oiled-walnut token dock" : "frosted glow totem"} crafted for ${subject}.`,
    prompt: `${momentText} — built as a screenless tactile object (${title1}).`,
    moment: momentText,
    ritual: ritual1,
    archetypeId: archetype1,
    capabilityIds: caps1,
    antiFeatures: Array.from(new Set([...input.antiFeatures, "No screen — ambient only"])),
    budgetCeilingUsd: input.budgetCeilingUsd,
    drawerItems: input.drawerItems,
    headline: title1.toUpperCase(),
    subline: "SCREENLESS RITUAL",
    seedOffset: 1,
  });

  // Proposal 2: Physical Artifact / Expressive Output (never inherit floating NFC pad!)
  const wantsPrinterFor2 = archetype2 === "paper-dispenser";
  const caps2 = Array.from(
    new Set([
      ...activeCaps.filter((c) => c !== "nfc-tokens"),
      wantsPrinterFor2 ? "thermal-printer" : "i2s-voice",
    ])
  ).slice(0, 4);

  const title2 = wantsPrinterFor2
    ? `${subjectWord} Note Printer`
    : `${subjectWord} Sound Pad`;

  const ritual2 =
    input.ritualChoice ||
    (wantsPrinterFor2
      ? `Press ONE bold vermilion key and tear off a crisp 58mm paper note for ${subject} — no ink cartridges or phone app.`
      : `Flip the power switch for instant boot, tap four exposed mechanical keys, and play tactile chords or sounds for ${subject}.`);

  const design2 = buildDesignFromCapabilities({
    title: title2,
    categoryLabel: wantsPrinterFor2 ? "THERMAL TICKET PRINTER" : "EXPOSED-PCB INSTRUMENT",
    tagline: wantsPrinterFor2
      ? `Matte ceramic one-button desk printer for tangible paper notes (${subject}).`
      : `Frosted polycarbonate 4-key mechanical pad with built-in speaker for ${subject}.`,
    prompt: `${momentText} — built as a bold physical output object (${title2}).`,
    moment: momentText,
    ritual: ritual2,
    archetypeId: archetype2,
    capabilityIds: caps2,
    antiFeatures: input.antiFeatures,
    budgetCeilingUsd: input.budgetCeilingUsd,
    drawerItems: input.drawerItems,
    headline: wantsPrinterFor2 ? "PRINT NOTE" : title2.toUpperCase(),
    subline: wantsPrinterFor2 ? "58MM THERMAL ROLL" : "INSTANT TACTILE PLAY",
    seedOffset: 2,
  });

  // Proposal 3: Ambient / Connected Field or Monolith Object (never inherit floating NFC pad!)
  const isRadio3 = archetype3 === "field-radio";
  const isTotem3 = archetype3 === "screenless-totem";
  const caps3 = Array.from(
    new Set([
      ...activeCaps.filter((c) => c !== "nfc-tokens"),
      isRadio3
        ? hasLora
          ? "lora-offgrid"
          : "imu-compass"
        : isTotem3
        ? "ambient-glow"
        : "epaper-ink",
    ])
  ).slice(0, 4);

  const title3 = isRadio3
    ? `${subjectWord} Trail Pager`
    : isTotem3
    ? `${subjectWord} Night Glow`
    : `${subjectWord} E-Ink Desk`;

  const ritual3 =
    input.ritualChoice ||
    (isRadio3
      ? `Clip this anodized aluminum field unit to a pack and exchange off-grid pings or readings for ${subject} miles away from cell towers.`
      : isTotem3
      ? `Set this soft frosted glow block on a nightstand — gentle warm light shifts through bedtime and morning without waking anyone with a screen.`
      : `Rest this oiled-walnut e-paper dashboard on your desk or shelf — glances like printed paper for months per charge while keeping phones away.`);

  const design3 = buildDesignFromCapabilities({
    title: title3,
    categoryLabel: isRadio3 ? "OFF-GRID FIELD INSTRUMENT" : "WALNUT E-PAPER MONOLITH",
    tagline: isRadio3
      ? `Anodized pocket field radio & sensor instrument built for ${subject} far beyond Wi-Fi.`
      : `Oiled-walnut glare-free e-paper monolith that quietly anchors ${subject} for months per charge.`,
    prompt: `${momentText} — built as a ${isRadio3 ? "field radio" : "walnut e-paper monolith"} (${title3}).`,
    moment: momentText,
    ritual: ritual3,
    archetypeId: archetype3,
    capabilityIds: caps3,
    antiFeatures: input.antiFeatures,
    budgetCeilingUsd: input.budgetCeilingUsd,
    drawerItems: input.drawerItems,
    headline: isRadio3 ? "OFF-GRID READY" : title3.toUpperCase(),
    subline: isRadio3 ? "LORA · COMPASS" : "PRINTED INK · MONTHS",
    seedOffset: 3,
  });

  const capLabel = (id: string) => CAPABILITY_BY_ID[id]?.name ?? id;

  const proposals: IdeationProposal[] = [
    {
      id: `prop-${design1.id}`,
      angle: "Screenless Tactile Ritual",
      title: design1.name,
      pitch: design1.tagline,
      ritual: ritual1,
      whyHardwareWins:
        "Zero glowing feeds or menus — your hands and peripheral vision do the work while your phone stays in another room.",
      standoutCapability: capLabel(caps1[0] ?? "ambient-glow"),
      estCostUsd: estimateCostUsd(design1, caps1, input.drawerItems),
      design: design1,
    },
    {
      id: `prop-${design2.id}`,
      angle: wantsPrinterFor2 ? "Tangible Paper Artifact" : "Playful Exposed-PCB Instrument",
      title: design2.name,
      pitch: design2.tagline,
      ritual: ritual2,
      whyHardwareWins: wantsPrinterFor2
        ? "A physical thermal paper slip sitting on the counter beats a forgotten phone notification every single time."
        : "Instant 0.1-second physical keys and real acoustic speaker tone feel alive in a way glass touchscreens never match.",
      standoutCapability: capLabel(wantsPrinterFor2 ? "thermal-printer" : caps2[0] ?? "i2s-voice"),
      estCostUsd: estimateCostUsd(design2, caps2, input.drawerItems),
      design: design2,
    },
    {
      id: `prop-${design3.id}`,
      angle: isRadio3 ? "Off-Grid Field Companion" : "Heirloom E-Paper Monolith",
      title: design3.name,
      pitch: design3.tagline,
      ritual: ritual3,
      whyHardwareWins: isRadio3
        ? "Works in freezing cold, gloves, and zero cell coverage — built like a real field radio instead of a fragile glass slab."
        : "Holds crisp printed-paper typography for months on one charge without emitting light into a calm room.",
      standoutCapability: capLabel(isRadio3 ? (hasLora ? "lora-offgrid" : "imu-compass") : "epaper-ink"),
      estCostUsd: estimateCostUsd(design3, caps3, input.drawerItems),
      design: design3,
    },
  ];

  return {
    proposals,
    refinementQuestions: buildRefinementQuestions(input, activeCaps),
    capabilityInsight: buildCapabilityInsight(
      activeCaps,
      input.antiFeatures,
      input.budgetCeilingUsd
    ),
  };
}

export interface DesignRefinementPatch {
  ritual?: string;
  antiFeatureToggle?: string;
  formArchetype?: string;
  budgetCeilingUsd?: number;
  addCapabilityId?: string;
  removeCapabilityId?: string;
}

export function refineDesignWithChoice(
  design: DeviceDesign,
  patch: DesignRefinementPatch
): DeviceDesign {
  const existingBrief = ensureProductBrief(design);
  let next: DeviceDesign = {
    ...design,
    dimensions: { ...design.dimensions },
    display: { ...design.display },
    controls: { ...design.controls, keyLabels: [...design.controls.keyLabels] },
    modules: { ...design.modules, sensorIds: [...design.modules.sensorIds] },
    features: design.features ? { ...design.features } : {},
    honestLimits: [...design.honestLimits],
    productBrief: {
      ...existingBrief,
      antiFeatures: [...existingBrief.antiFeatures],
      capabilityIds: [...existingBrief.capabilityIds],
      howItWorks: [...existingBrief.howItWorks],
      shoppingSlots: existingBrief.shoppingSlots.map((s) => ({ ...s })),
    },
  };

  const brief = next.productBrief!;
  const caps = new Set(brief.capabilityIds);

  // 1. Ritual edit
  if (patch.ritual && patch.ritual.trim()) {
    brief.ritual = patch.ritual.trim();
  }

  // 2. Add / remove capability
  if (patch.addCapabilityId && CAPABILITY_BY_ID[patch.addCapabilityId]) {
    caps.add(patch.addCapabilityId);
  }
  if (patch.removeCapabilityId) {
    caps.delete(patch.removeCapabilityId);
  }

  // 3. Anti-feature toggle
  if (patch.antiFeatureToggle) {
    const label = patch.antiFeatureToggle;
    const idx = brief.antiFeatures.indexOf(label);
    const enabled = idx === -1;
    if (enabled) {
      brief.antiFeatures.push(label);
    } else {
      brief.antiFeatures.splice(idx, 1);
    }

    if (label === "No screen — ambient only") {
      if (enabled) {
        next.display.enabled = false;
        next.modules.displayId = null;
        next.features = {
          ...next.features,
          hasAmbientLightMatrix: true,
          ambientGlowHex: next.features?.ambientGlowHex ?? "#FA8231",
        };
        caps.add("ambient-glow");
        caps.delete("epaper-ink");
        if (!next.modules.sensorIds.includes("neopixel-jewel")) {
          next.modules.sensorIds.push("neopixel-jewel");
        }
      } else {
        next.display.enabled = true;
        next.display.tech = "eink";
        next.modules.displayId = next.form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
        caps.add("epaper-ink");
      }
    } else if (label === "Zero soldering (plug & play)") {
      if (enabled) {
        if (next.form === "dial") {
          next.modules.computeId = "m5stack-dial";
          next.modules.encoderId = null;
          next.modules.keysId = null;
          next.modules.displayId = null;
        } else {
          if (next.modules.encoderId === "bourns-pec11r") {
            next.modules.encoderId = "stemma-encoder";
          }
          next.modules.keysId = null;
        }
      }
    } else if (label === "Weeks of battery life") {
      if (enabled) {
        next.modules.batteryId = "lipo-2000";
        if (next.display.enabled) {
          next.display.tech = "eink";
          next.modules.displayId = next.form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
          caps.add("epaper-ink");
        }
      }
    } else if (label === "Kid-droppable (no loose magnets)") {
      next = applyKidSafeMode(next, enabled);
      next.productBrief = brief;
    } else if (label === "Under $65 total" && enabled) {
      caps.delete("thermal-ir");
      if (caps.has("thermal-printer")) {
        next.honestLimits = [
          "Budget guard (<$65): thermal printer module alone is ~$40 — pair with XIAO ESP32S3 and 1 switch to keep parts lean.",
          ...next.honestLimits.filter((l) => !l.startsWith("Budget guard")),
        ];
      }
    }
  }

  // 4. Form archetype transformation
  if (patch.formArchetype) {
    const match = FORM_ARCHETYPE_OPTIONS.find((a) => a.id === patch.formArchetype);
    if (match) {
      const bp = getArchetypeBlueprint(match.id);
      next.form = bp.form;
      next.finish = bp.finish;
      next.dimensions = { ...bp.dimensions };
      next.sparkVibe = bp.sparkVibe;
      next.display.theme = bp.theme;
      next.display.accentHex = bp.accentHex;
      next.display.enabled = brief.antiFeatures.includes("No screen — ambient only")
        ? false
        : bp.displayEnabled;
      next.display.tech = bp.displayTech;
      next.controls = {
        hasEncoder: bp.hasEncoder,
        encoderKnurled: bp.hasEncoder,
        keyCount: bp.keyCount,
        keyLabels: [...bp.keyLabels],
        accentKeyIndex: Math.max(0, bp.keyCount - 1),
      };
      next.features = {
        hasAntenna: Boolean(bp.features.hasAntenna || caps.has("lora-offgrid")),
        hasThermalPaperSlot: Boolean(
          bp.features.hasThermalPaperSlot || caps.has("thermal-printer")
        ),
        hasNfcLandingPad: Boolean(bp.features.hasNfcLandingPad || caps.has("nfc-tokens")),
        hasAmbientLightMatrix: Boolean(
          bp.features.hasAmbientLightMatrix || caps.has("ambient-glow") || !next.display.enabled
        ),
        ambientGlowHex: bp.features.ambientGlowHex ?? next.features?.ambientGlowHex ?? bp.accentHex,
      };
      if (bp.features.hasThermalPaperSlot) caps.add("thermal-printer");
      if (bp.features.hasAntenna) caps.add("lora-offgrid");
      if (bp.features.hasNfcLandingPad) caps.add("nfc-tokens");
      if (bp.features.hasAmbientLightMatrix) caps.add("ambient-glow");
      if (bp.displayEnabled && bp.displayTech === "eink") {
        caps.add("epaper-ink");
        next.modules.displayId = bp.form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
      } else if (!next.display.enabled) {
        next.modules.displayId = null;
      } else {
        next.modules.displayId = match.id === "exposed-pcb" ? "oled-091" : "oled-13";
      }
      next.modules.encoderId = bp.hasEncoder
        ? match.id === "exposed-pcb"
          ? "bourns-pec11r"
          : "stemma-encoder"
        : null;
      next.modules.keysId = bp.keyCount > 0 ? "kailh-choc-keys" : null;
    }
  }

  // 5. Budget ceiling constraint
  if (typeof patch.budgetCeilingUsd === "number" && patch.budgetCeilingUsd <= 65) {
    if (!brief.antiFeatures.includes("Under $65 total")) {
      brief.antiFeatures.push("Under $65 total");
    }
    caps.delete("thermal-ir");
    if (next.modules.computeId === "m5stack-dial") {
      next.modules.computeId = "feather-esp32s3";
    }
  }

  // 6. Synchronize modules & distinctive features with final capabilityIds
  const finalCaps = Array.from(caps);
  brief.capabilityIds = finalCaps;

  next.features = {
    ...next.features,
    hasThermalPaperSlot: finalCaps.includes("thermal-printer"),
    hasAntenna: finalCaps.includes("lora-offgrid"),
    hasNfcLandingPad: finalCaps.includes("nfc-tokens"),
    hasAmbientLightMatrix:
      finalCaps.includes("ambient-glow") || !next.display.enabled,
    ambientGlowHex: next.features?.ambientGlowHex ?? next.display.accentHex ?? "#F5A65B",
  };

  if (finalCaps.includes("thermal-printer")) {
    next.dimensions.width = Math.max(next.dimensions.width, 96);
    next.dimensions.depth = Math.max(next.dimensions.depth, 80);
    next.dimensions.height = Math.max(next.dimensions.height, 50);
    if (next.controls.keyCount === 0) {
      next.controls.keyCount = 1;
      next.controls.keyLabels = ["PRINT"];
      next.controls.accentKeyIndex = 0;
      next.modules.keysId = "kailh-choc-keys";
    }
  }

  if (finalCaps.includes("nfc-tokens") && !next.modules.sensorIds.includes("ntag215-pack")) {
    next.modules.sensorIds.push("ntag215-pack");
  }
  if (finalCaps.includes("air-atmosphere") && !next.modules.sensorIds.includes("bme680")) {
    next.modules.sensorIds.push("bme680");
  }
  if (finalCaps.includes("tof-laser") && !next.modules.sensorIds.includes("vl53l0x")) {
    next.modules.sensorIds.push("vl53l0x");
  }
  if (finalCaps.includes("imu-compass") && !next.modules.sensorIds.includes("lsm303agr")) {
    next.modules.sensorIds.push("lsm303agr");
    next.modules.useMagnets = false;
  }
  if (finalCaps.includes("ambient-glow") && !next.modules.sensorIds.includes("neopixel-jewel")) {
    next.modules.sensorIds.push("neopixel-jewel");
  }
  if (finalCaps.includes("i2s-voice")) {
    next.modules.audioId = "max98357a-speaker";
  } else if (finalCaps.includes("haptic-clicks") && !next.modules.audioId) {
    next.modules.audioId = "drv2605l-haptic";
  }
  if (finalCaps.includes("rotary-ring")) {
    next.controls.hasEncoder = true;
    next.controls.encoderKnurled = true;
    if (next.modules.computeId !== "m5stack-dial" && !next.modules.encoderId) {
      next.modules.encoderId = "stemma-encoder";
    }
  }
  if (finalCaps.includes("epaper-ink") && !brief.antiFeatures.includes("No screen — ambient only")) {
    next.display.enabled = true;
    next.display.tech = "eink";
    next.modules.displayId = next.form === "tile" ? "eink-42-waveshare" : "eink-29-wing";
  }

  // Remove orphaned sensors if capability was removed
  if (patch.removeCapabilityId === "nfc-tokens") {
    next.modules.sensorIds = next.modules.sensorIds.filter((s) => s !== "ntag215-pack");
  }
  if (patch.removeCapabilityId === "air-atmosphere") {
    next.modules.sensorIds = next.modules.sensorIds.filter((s) => s !== "bme680");
  }
  if (patch.removeCapabilityId === "tof-laser") {
    next.modules.sensorIds = next.modules.sensorIds.filter((s) => s !== "vl53l0x");
  }
  if (patch.removeCapabilityId === "imu-compass") {
    next.modules.sensorIds = next.modules.sensorIds.filter((s) => s !== "lsm303agr");
  }
  if (patch.removeCapabilityId === "ambient-glow" && next.display.enabled) {
    next.modules.sensorIds = next.modules.sensorIds.filter((s) => s !== "neopixel-jewel");
  }

  // Rebuild howItWorks and live shoppingSlots from updated capabilities
  brief.howItWorks = finalCaps
    .map((id) => CAPABILITY_BY_ID[id])
    .filter((b): b is NonNullable<typeof b> => Boolean(b))
    .map((b) => `${b.name.split("(")[0].trim()}: ${b.plainEnglish}`)
    .slice(0, 4);

  if (brief.howItWorks.length === 0) {
    brief.howItWorks = [
      "Runs self-contained on off-the-shelf breakouts with zero smartphone dependency.",
    ];
  }

  brief.shoppingSlots = buildShoppingSlotsForDesign(next, finalCaps);
  next.productBrief = brief;
  next.firmwareSnippet = generateFirmwareForDesign(next);

  return next;
}
