import type {
  CatalogComponent,
  DeviceDesign,
  FormFactorId,
  MaterialId,
  ProductBrief,
} from "@/types/hardware";

export type CapabilityCategory = "sense" | "express" | "connect" | "move";

export interface CapabilityBlock {
  id: string;
  category: CapabilityCategory;
  name: string;
  plainEnglish: string;
  hardwareExample: string;
  typicalPriceUsd: string;
  unlocks: string;
  tradeoff: string;
  liveSearchQuery: string;
  preferredVendor?: "adafruit" | "m5stack" | "pimoroni" | "lilygo" | "any";
  powerNote: string;
}

export interface FrictionMoment {
  id: string;
  title: string;
  subtitle: string;
  whyPhoneFails: string;
  recommendedCapabilityIds: string[];
  suggestedFormArchetype: FormArchetypeId;
  suggestedAntiFeatures: string[];
}

export type FormArchetypeId =
  | "screenless-totem"
  | "paper-dispenser"
  | "field-radio"
  | "walnut-monolith"
  | "rotary-dock"
  | "exposed-pcb";

export interface FormArchetypeOption {
  id: FormArchetypeId;
  name: string;
  tagline: string;
  form: FormFactorId;
  finish: MaterialId;
  vibeNote: string;
}

export const HARDWARE_CAPABILITIES: CapabilityBlock[] = [
  // ── SENSE (6) ──────────────────────────────────────────────────────────────
  {
    id: "mmwave-radar",
    category: "sense",
    name: "Through-Wall Presence (24GHz mmWave Radar)",
    plainEnglish:
      "Detects someone walking into a room, sitting completely still, or even breathing — with zero camera and total privacy.",
    hardwareExample: "Seeed MR24HPC1 / HLK-LD2410C 24GHz mmWave Radar",
    typicalPriceUsd: "$8–14",
    unlocks:
      "Lamps that wake before you reach for a switch, silent desk posture nudges, and sleep-breathing night totems that work through wood or plastic shells.",
    tradeoff:
      "Can sense motion through thin drywall or spinning ceiling fans — tune the distance gate in firmware so hallways don't false-trigger it.",
    liveSearchQuery: "mmwave radar sensor",
    preferredVendor: "any",
    powerNote: "Draws ~50–80mA continuously; happiest plugged into USB-C or paired with a daily top-up dock.",
  },
  {
    id: "nfc-tokens",
    category: "sense",
    name: "Tap-to-Trigger Objects (NFC / RFID)",
    plainEnglish:
      "Touch any wooden block, vintage postcard, or ceramic figurine with a $0.30 sticker to launch stories, playlists, or home rituals.",
    hardwareExample: "PN532 / RC522 NFC Reader + NTAG215 Stickers",
    typicalPriceUsd: "$8–16",
    unlocks:
      "Screen-free bedtime story docks for kids, physical vinyl-like album pucks, and tactile recipe/chore cards anyone can use without menus.",
    tradeoff:
      "Read range is deliberately intimate (1–3 cm) and metal housings block the 13.56MHz field — keep the landing pad wood, ceramic, or plastic.",
    liveSearchQuery: "RFID NFC reader",
    preferredVendor: "adafruit",
    powerNote: "Polling every 250ms sips ~15mA average; pair with a wake switch for multi-week battery standby.",
  },
  {
    id: "tof-laser",
    category: "sense",
    name: "Silent Laser Ruler (ToF Distance)",
    plainEnglish:
      "Measures exact millimeters up to 2–4 meters with an invisible, eye-safe infrared pulse — like a pocket tricorder or air theremin.",
    hardwareExample: "Adafruit VL53L0X / VL53L4CD Time-of-Flight Breakout",
    typicalPriceUsd: "$12–16",
    unlocks:
      "Wave-over-the-top gesture dimmers, pocket laser tape measures for kids, coffee-mug water level gauges, and hover-played air synths.",
    tradeoff:
      "Bright direct sunlight cuts reliable outdoor range in half; matte dark surfaces return slightly noisier readings beyond 1.2m.",
    liveSearchQuery: "VL53L0X time of flight",
    preferredVendor: "adafruit",
    powerNote: "Burst-measures at ~20–40mA only while ranging; sleeps under 5µA between gestures.",
  },
  {
    id: "thermal-ir",
    category: "sense",
    name: "Heat Vision Camera (IR Thermal Array)",
    plainEnglish:
      "Sees hot coffee mugs, warm hands, drafty windows, or sleeping pets in pitch darkness as a live 32×24 heat map.",
    hardwareExample: "Adafruit MLX90640 32×24 IR Thermal Camera",
    typicalPriceUsd: "$35–48",
    unlocks:
      "Perfect-sip tea & pour-over temperature sentinels, stove-left-on safety beacons, draft hunters, and sci-fi heat-vision pocket scopes.",
    tradeoff:
      "Priciest single sensor here (~$40+) and needs fast 400kHz–1MHz I2C; shiny bare metal reflects ambient heat like a mirror.",
    liveSearchQuery: "MLX90640 thermal camera",
    preferredVendor: "adafruit",
    powerNote: "Draws ~23mA during live capture; pair with a trigger key so it only scans when aimed.",
  },
  {
    id: "air-atmosphere",
    category: "sense",
    name: "Invisible Air & Storm Sense (CO2 / VOC / Barometer)",
    plainEnglish:
      "Senses stuffy rooms before headaches hit, measures elevation climb on hikes, and spots incoming storms from barometric pressure drops.",
    hardwareExample: "Adafruit BME680 / SCD41 STEMMA QT Sensor",
    typicalPriceUsd: "$18–26",
    unlocks:
      "Window-open ambient glow stones, offline storm-glass weather slates, sourdough fermentation monitors, and trail altimeters.",
    tradeoff:
      "Keep the sensor in a vented corner away from the battery charger so MCU heat doesn't skew room temperature by +2–3°C.",
    liveSearchQuery: "BME680 STEMMA",
    preferredVendor: "adafruit",
    powerNote: "Ultra-frugal when sampled every 60 seconds (<1mA average); easily runs for months on e-paper.",
  },
  {
    id: "imu-compass",
    category: "sense",
    name: "Tilt, Shake & True Heading (9-DoF IMU)",
    plainEnglish:
      "Knows which way is North, which face of an object is pointing up, and when you gently flip, tap, or shake it.",
    hardwareExample: "Adafruit LSM303AGR / BNO085 Compass + IMU",
    typicalPriceUsd: "$12–16",
    unlocks:
      "Flip-to-start focus cubes (each face = a different timer), shake-to-roll polyhedral oracles, and stargazing azimuth pointers.",
    tradeoff:
      "Never place N52 magnets or large speakers right next to a magnetometer — iron and magnets bend true magnetic North.",
    liveSearchQuery: "LSM303 magnetometer accelerometer",
    preferredVendor: "adafruit",
    powerNote: "Runs at ~2–10mA active and can wake an MCU from deep sleep on a single tap interrupt.",
  },

  // ── EXPRESS (6) ────────────────────────────────────────────────────────────
  {
    id: "thermal-printer",
    category: "express",
    name: "Micro Receipt Printer (Zero Ink)",
    plainEnglish:
      "Prints crisp physical paper tickets, daily micro-missions, kitchen checklists, or tiny pixel drawings on $1 thermal rolls — no ink ever.",
    hardwareExample: "Adafruit Mini Thermal Receipt Printer (58mm)",
    typicalPriceUsd: "$35–48",
    unlocks:
      "One-button daily intention printers, tear-off grocery & chore chits, kid doodle cameras, and surprise love-note dispensers on the counter.",
    tradeoff:
      "Thermal printheads spike to 1.5–2A while printing — run off USB-C 5V/2A power or a high-discharge battery pack, never a tiny 500mAh LiPo.",
    liveSearchQuery: "mini thermal receipt printer",
    preferredVendor: "adafruit",
    powerNote: "Idle draw is tiny (~30mA), but printing demands 1.5–2A bursts at 5V–9V.",
  },
  {
    id: "epaper-ink",
    category: "express",
    name: "Paper That Never Sleeps (E-Paper)",
    plainEnglish:
      "Reads like real printed ink in bright noon sunlight and holds its screen forever with zero electricity between updates.",
    hardwareExample: "Adafruit 2.9\" eInk FeatherWing / Waveshare 4.2\" e-Paper",
    typicalPriceUsd: "$22–38",
    unlocks:
      "Heirloom desk focus monoliths, fridge transit & tide almanacs, silent office door signs, and solar-powered trail maps.",
    tradeoff:
      "Refreshes take 1–2 seconds with a quick flicker — design for calm minute-by-minute glances, never 60fps animations.",
    liveSearchQuery: "eInk e-paper display",
    preferredVendor: "adafruit",
    powerNote: "0.0mA while holding an image; a single 2000mAh cell lasts 2–4 months.",
  },
  {
    id: "ambient-glow",
    category: "express",
    name: "Screenless Warm Glow (Diffused RGBW Matrix)",
    plainEnglish:
      "Communicates silently through soft breathing color, candle warmth, and subtle light rings — zero screens, zero text, zero notifications.",
    hardwareExample: "Adafruit NeoPixel RGBW Ring / 5×5 Diffused Matrix",
    typicalPriceUsd: "$6–14",
    unlocks:
      "Sunset wind-down totems, room air-quality stones that blush amber when stuffy, silent meeting-on-air lamps, and breathing meditation lanterns.",
    tradeoff:
      "Needs 2–4mm of frosted acrylic, polycarbonate, or thin white PLA spacing in front of the LEDs so light blends into silk instead of harsh dots.",
    liveSearchQuery: "NeoPixel matrix RGBW",
    preferredVendor: "adafruit",
    powerNote: "Cap software brightness at 30–45% to keep light cozy and cut draw from 300mA down to ~45mA.",
  },
  {
    id: "i2s-voice",
    category: "express",
    name: "Real Voice & Lo-Fi Audio (I2S Amp + Speaker)",
    plainEnglish:
      "Plays warm bedtime stories, spoken cooking cues, wooden marimba chimes, or lush multi-voice synth chords through a real miniature speaker.",
    hardwareExample: "Adafruit MAX98357A 3W I2S Amp + Enclosed Oval Speaker",
    typicalPriceUsd: "$8–12",
    unlocks:
      "Screenless NFC story players, talking herb/brew timers, pocket chord & drum machines, and soothing brown-noise sleep stones.",
    tradeoff:
      "Wire the amp's VIN straight to the battery/5V rail rather than 3.3V so loud chords never cause the microcontroller to reboot.",
    liveSearchQuery: "MAX98357A I2S speaker",
    preferredVendor: "adafruit",
    powerNote: "Sips <2mA when muted via SD pin, peaking around 250–350mA on full-volume audio.",
  },
  {
    id: "haptic-clicks",
    category: "express",
    name: "Synthetic Touch & Heartbeat (LRA Haptics)",
    plainEnglish:
      "Plays 123 finely tuned mechanical clicks, soft double-taps, and slow calming heartbeat pulses you feel in your palm without a sound.",
    hardwareExample: "Adafruit DRV2605L Haptic Driver + LRA / Coin Motor",
    typicalPriceUsd: "$10",
    unlocks:
      "Silent pocket breath-pacer pebbles, eyes-closed meditation timers, discreet turn-by-turn bike buzzers, and weighty virtual detents.",
    tradeoff:
      "Glue the haptic disc firmly to the rigid inner shell wall — loose wires absorb vibration and turn crisp clicks into mush.",
    liveSearchQuery: "DRV2605L haptic",
    preferredVendor: "adafruit",
    powerNote: "Pulses last 20–120ms (~100mA peak), so total battery impact is practically negligible.",
  },
  {
    id: "rotary-ring",
    category: "express",
    name: "Heavy Detent Dial / Round Touch",
    plainEnglish:
      "Gives your gadget a tactile 24-click physical rotation with a confident push-click — like a vintage stereo knob or camera aperture ring.",
    hardwareExample: "Adafruit STEMMA Rotary Encoder + Brass Knob / M5Stack Dial",
    typicalPriceUsd: "$7–35",
    unlocks:
      "One-handed focus timers, tactile story-chapter wheels, pour-over recipe selectors, and precision scrubbers you can operate without looking.",
    tradeoff:
      "Add grippy silicone feet or brass weight to desk dials so twisting the knob never spins the whole enclosure across the table.",
    liveSearchQuery: "rotary encoder",
    preferredVendor: "adafruit",
    powerNote: "Practically zero power (~2–15mA); wakes sleeping devices cleanly on turn or click.",
  },

  // ── CONNECT (4) ────────────────────────────────────────────────────────────
  {
    id: "lora-offgrid",
    category: "connect",
    name: "2-Mile Off-Grid Radio (LoRa 915MHz)",
    plainEnglish:
      "Lets two pocket gadgets exchange pings, check-ins, and compass bearings miles apart across parks, festivals, or ski slopes with zero cell plan.",
    hardwareExample: "LilyGO T-Deck / T3-S3 LoRa 915MHz ESP32-S3",
    typicalPriceUsd: "$18–35",
    unlocks:
      "Family ski-slope & festival pagers, backyard walkie-text beacons, trailhead check-in stones, and Meshtastic off-grid communicators.",
    tradeoff:
      "Needs a visible stubby antenna (never transmit without the antenna attached or you can cook the RF amp) and uses 915MHz in the US / 868MHz in EU.",
    liveSearchQuery: "LoRa ESP32 915",
    preferredVendor: "lilygo",
    powerNote: "Transmits in short 120mA bursts and listens at ~15mA; 1200mAh LiPo easily spans a full weekend.",
  },
  {
    id: "esp-now",
    category: "connect",
    name: "Direct Sibling Link (ESP-NOW)",
    plainEnglish:
      "Two or more gadgets talk directly room-to-room in 3 milliseconds with no Wi-Fi router, no cloud server, and no phone app to configure.",
    hardwareExample: "Pair of ESP32-S3 Feather / XIAO ESP32S3 Boards",
    typicalPriceUsd: "$8–18",
    unlocks:
      "Paired 'thinking of you' warm lamps across rooms, upstairs-to-downstairs dinner chimes, and two-player wireless tabletop game buzzers.",
    tradeoff:
      "Works reliably across a house or yard (~30–120m), but won't reach across town — step up to Wi-Fi or LoRa for cross-city links.",
    liveSearchQuery: "ESP32-S3 Feather",
    preferredVendor: "adafruit",
    powerNote: "Way leaner than full Wi-Fi: wakes, fires a 250-byte packet in <40ms, and drops back to deep sleep.",
  },
  {
    id: "wifi-glance",
    category: "connect",
    name: "Quiet Wi-Fi Fetcher (Deep-Sleep)",
    plainEnglish:
      "Wakes up for 3 seconds every 15–30 minutes to pull live weather, next trains, flight status, or a family note — then goes completely silent.",
    hardwareExample: "Adafruit ESP32-S3 Feather / Seeed XIAO ESP32S3",
    typicalPriceUsd: "$8–18",
    unlocks:
      "Morning transit & rain ticket printers, calm kitchen tide slates, grandparent photo/note printers, and live aurora or surf-swell glow stones.",
    tradeoff:
      "Requires storing your home Wi-Fi credentials once via USB or captive portal; avoid 1-minute polling if running on battery.",
    liveSearchQuery: "ESP32-S3",
    preferredVendor: "adafruit",
    powerNote: "240mA during the 3-second fetch, <50µA in deep sleep — weeks to months per charge.",
  },
  {
    id: "offline-hermit",
    category: "connect",
    name: "100% Offline Hermit",
    plainEnglish:
      "Zero Wi-Fi, zero Bluetooth, zero subscriptions, instant 0.1-second boot — a physical tool that will still work identically 10 years from now.",
    hardwareExample: "Adafruit Feather RP2040",
    typicalPriceUsd: "$12",
    unlocks:
      "Heirloom desk timers, kid-safe pocket chord instruments, distraction-free writing/focus relics, and offline bedside story docks.",
    tradeoff:
      "Content updates happen by plugging in USB-C (which mounts like a simple thumb drive in CircuitPython) instead of over the air.",
    liveSearchQuery: "Feather RP2040",
    preferredVendor: "adafruit",
    powerNote: "No radio overhead means whisper-clean audio and rock-steady 40–90mA active draw.",
  },
];

export const CAPABILITY_BY_ID: Record<string, CapabilityBlock> = Object.fromEntries(
  HARDWARE_CAPABILITIES.map((cap) => [cap.id, cap])
);

export const FRICTION_MOMENTS: FrictionMoment[] = [
  {
    id: "kids-bedtime-magic",
    title: "Screen-free bedtime & morning magic for kids",
    subtitle: "Wooden tokens, warm glow, and gentle voices — no tablets or glowing feeds.",
    whyPhoneFails:
      "Handing a kid a phone for a 10-minute story turns into a 40-minute battle over autoplay videos.",
    recommendedCapabilityIds: ["nfc-tokens", "i2s-voice", "ambient-glow"],
    suggestedFormArchetype: "rotary-dock",
    suggestedAntiFeatures: ["Zero phone app", "No screen — ambient only", "Kid-droppable (no loose magnets)"],
  },
  {
    id: "phone-out-of-room",
    title: "A physical ritual that keeps my phone out of the room",
    subtitle: "Heavy brass detents, paper-like ink, and silent haptic cues for deep work or sleep.",
    whyPhoneFails:
      "Using your phone as a timer or alarm drags notifications, email, and doomscrolling onto your desk or nightstand.",
    recommendedCapabilityIds: ["epaper-ink", "rotary-ring", "haptic-clicks"],
    suggestedFormArchetype: "walnut-monolith",
    suggestedAntiFeatures: ["Zero phone app", "Weeks of battery life"],
  },
  {
    id: "paper-tickets-counter",
    title: "Tangible paper tickets & micro-surprises on the kitchen counter",
    subtitle: "Press one satisfying key and tear off a real thermal-printed daily mission or note.",
    whyPhoneFails:
      "Digital to-do lists vanish the second you lock your screen — a paper stub in your pocket actually gets done.",
    recommendedCapabilityIds: ["thermal-printer", "wifi-glance", "haptic-clicks"],
    suggestedFormArchetype: "paper-dispenser",
    suggestedAntiFeatures: ["Zero phone app", "No screen — ambient only"],
  },
  {
    id: "offgrid-adventure",
    title: "Off-grid adventure & outdoor play with zero cell reception",
    subtitle: "2-mile LoRa pings, true compass bearings, and storm barometer for trails & ski slopes.",
    whyPhoneFails:
      "Phones lose signal at the trailhead, die in the cold, and turn outdoor time into staring at glass.",
    recommendedCapabilityIds: ["lora-offgrid", "imu-compass", "air-atmosphere"],
    suggestedFormArchetype: "field-radio",
    suggestedAntiFeatures: ["Zero phone app", "Weeks of battery life"],
  },
  {
    id: "ambient-home-sense",
    title: "Quiet ambient home awareness without another dashboard",
    subtitle: "mmWave radar + air quality expressed through warm breathing light instead of charts.",
    whyPhoneFails:
      "Nobody opens a smart-home app to check room CO2 or remember to pause — the room itself should gently signal you.",
    recommendedCapabilityIds: ["mmwave-radar", "ambient-glow", "air-atmosphere"],
    suggestedFormArchetype: "screenless-totem",
    suggestedAntiFeatures: ["No screen — ambient only", "Zero phone app"],
  },
  {
    id: "pocket-instrument",
    title: "Playful pocket instrument I can jam on in 30 seconds",
    subtitle: "Instant-boot mechanical chord keys, rotary tempo dial, and real I2S speaker.",
    whyPhoneFails:
      "Music apps bury joy under Bluetooth latency, touchscreen glass, and incoming text banners.",
    recommendedCapabilityIds: ["i2s-voice", "rotary-ring", "offline-hermit"],
    suggestedFormArchetype: "exposed-pcb",
    suggestedAntiFeatures: ["Zero phone app", "Under $65 total"],
  },
];

export const ANTI_FEATURE_OPTIONS: string[] = [
  "Zero phone app",
  "No screen — ambient only",
  "Weeks of battery life",
  "Zero soldering (plug & play)",
  "Kid-droppable (no loose magnets)",
  "Under $65 total",
];

export const FORM_ARCHETYPE_OPTIONS: FormArchetypeOption[] = [
  {
    id: "screenless-totem",
    name: "Screenless Glow Totem",
    tagline: "Frosted translucent light stone that speaks only through warm color and touch.",
    form: "tile",
    finish: "polycarbonate",
    vibeNote: "Zero pixels, diffused RGBW halo, architectural calm",
  },
  {
    id: "paper-dispenser",
    name: "Paper Ticket Dispenser",
    tagline: "Ceramic countertop wedge with a top thermal tear-bar and one bold mechanical key.",
    form: "desk",
    finish: "ceramic",
    vibeNote: "Tangible 58mm paper output, iconic single-button ritual",
  },
  {
    id: "field-radio",
    name: "Off-Grid Field Radio",
    tagline: "Anodized aluminum pocket transceiver with a stubby SMA antenna and crisp tactile keys.",
    form: "field",
    finish: "aluminum",
    vibeNote: "Rugged trail hardware built for gloves, cold, and zero cell towers",
  },
  {
    id: "walnut-monolith",
    name: "Walnut Desk Monolith",
    tagline: "Warm oiled-walnut wedge with glare-free e-paper and a weighted brass detent dial.",
    form: "desk",
    finish: "walnut",
    vibeNote: "Heirloom Dieter-Braun restraint that belongs beside coffee & books",
  },
  {
    id: "rotary-dock",
    name: "Tactile Rotary Dock",
    tagline: "Circular walnut or ceramic puck with a concentric NFC landing pad and heavy turn ring.",
    form: "dial",
    finish: "walnut",
    vibeNote: "Drop-a-token physical ritual with 360° analog volume or mode control",
  },
  {
    id: "exposed-pcb",
    name: "Exposed-PCB Instrument",
    tagline: "Smoked polycarbonate pocket deck celebrating the silkscreen, Choc switches, and speaker.",
    form: "field",
    finish: "polycarbonate",
    vibeNote: "Playful Teenage-Engineering-meets-Game-Boy honest workshop craft",
  },
];

const CAPABILITY_MESH_PART: Record<string, CatalogComponent["meshPartId"]> = {
  "mmwave-radar": "sensor",
  "nfc-tokens": "sensor",
  "tof-laser": "sensor",
  "thermal-ir": "sensor",
  "air-atmosphere": "sensor",
  "imu-compass": "sensor",
  "thermal-printer": "display",
  "epaper-ink": "display",
  "ambient-glow": "sensor",
  "i2s-voice": "audio",
  "haptic-clicks": "audio",
  "rotary-ring": "encoder",
  "lora-offgrid": "mcu",
  "esp-now": "mcu",
  "wifi-glance": "mcu",
  "offline-hermit": "mcu",
};

/**
 * Derive live-vendor shopping slots from any DeviceDesign + capability list.
 * Guarantees the Live Shop Agent always has concrete, high-signal search queries.
 */
export function buildShoppingSlotsForDesign(
  design: Pick<DeviceDesign, "modules" | "display" | "controls" | "features">,
  capabilityIds: string[] = []
): ProductBrief["shoppingSlots"] {
  const slots: ProductBrief["shoppingSlots"] = [];
  const seenQueries = new Set<string>();

  const pushSlot = (slot: ProductBrief["shoppingSlots"][number]) => {
    const key = slot.query.toLowerCase();
    if (seenQueries.has(key)) return;
    seenQueries.add(key);
    slots.push(slot);
  };

  // 1. Compute / radio core slot
  if (capabilityIds.includes("lora-offgrid") || design.features?.hasAntenna) {
    pushSlot({
      slotId: "compute-lora",
      role: "LoRa Radio Brain",
      query: "LoRa ESP32 915",
      preferredVendor: "lilygo",
      why: "Off-grid 915MHz LoRa transceiver + ESP32-S3 compute in one pocketable module.",
      quantity: 1,
      meshPartId: "mcu",
    });
  } else if (design.modules.computeId === "m5stack-dial") {
    pushSlot({
      slotId: "compute-dial",
      role: "Smart Rotary Core",
      query: "M5Stack Dial ESP32-S3",
      preferredVendor: "m5stack",
      why: "Zero-solder round touch screen, rotary ring, RFID reader, and buzzer in one unit.",
      quantity: 1,
      meshPartId: "mcu",
    });
  } else if (
    capabilityIds.includes("offline-hermit") ||
    design.modules.computeId === "feather-rp2040"
  ) {
    pushSlot({
      slotId: "compute-rp2040",
      role: "Offline Compute Core",
      query: "Feather RP2040",
      preferredVendor: "adafruit",
      why: "Instant-boot dual-core microcontroller with zero radio noise and CircuitPython USB drive support.",
      quantity: 1,
      meshPartId: "mcu",
    });
  } else if (design.modules.computeId === "xiao-esp32s3") {
    pushSlot({
      slotId: "compute-xiao",
      role: "Compact ESP32-S3 Core",
      query: "XIAO ESP32S3",
      preferredVendor: "any",
      why: "Thumb-sized ESP32-S3 with built-in LiPo charger for slim tiles and screenless totems.",
      quantity: 1,
      meshPartId: "mcu",
    });
  } else {
    pushSlot({
      slotId: "compute-esp32",
      role: "Main Controller",
      query: "ESP32-S3 Feather",
      preferredVendor: "adafruit",
      why: "USB-C microcontroller with STEMMA QT plug, LiPo charger, and deep-sleep Wi-Fi/ESP-NOW.",
      quantity: 1,
      meshPartId: "mcu",
    });
  }

  // 2. Express / sense capability-specific slots (preserves exact superpower modules!)
  for (const capId of capabilityIds) {
    const cap = CAPABILITY_BY_ID[capId];
    if (!cap) continue;
    if (cap.category === "connect") continue;
    pushSlot({
      slotId: `cap-${cap.id}`,
      role: cap.name.split("(")[0].trim(),
      query: cap.liveSearchQuery,
      preferredVendor: cap.preferredVendor ?? "any",
      why: cap.plainEnglish,
      quantity: 1,
      meshPartId: CAPABILITY_MESH_PART[cap.id] ?? "sensor",
    });
  }

  // 3. Distinctive hardware feature fallbacks if not already covered by capabilityIds
  if (design.features?.hasThermalPaperSlot) {
    pushSlot({
      slotId: "feature-printer",
      role: "Thermal Receipt Printer",
      query: "mini thermal receipt printer",
      preferredVendor: "adafruit",
      why: "Ink-free 58mm thermal paper printer for physical tickets, lists, and micro-surprises.",
      quantity: 1,
      meshPartId: "display",
    });
  }
  if (design.features?.hasNfcLandingPad) {
    pushSlot({
      slotId: "feature-nfc",
      role: "NFC Token Reader",
      query: "RFID NFC reader",
      preferredVendor: "adafruit",
      why: "Reads passive NTAG215 wooden tokens and cards through the landing pad.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }
  if (design.features?.hasAmbientLightMatrix) {
    pushSlot({
      slotId: "feature-glow",
      role: "Diffused Glow Matrix",
      query: "NeoPixel matrix RGBW",
      preferredVendor: "adafruit",
      why: "Warm white + RGB LED array behind frosted diffuser for calm screenless feedback.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  // 4. Display slot when screen is enabled and not already added
  if (design.display.enabled && design.modules.displayId) {
    if (design.display.tech === "eink") {
      pushSlot({
        slotId: "display-eink",
        role: "E-Paper Display",
        query: "eInk e-paper display",
        preferredVendor: "adafruit",
        why: "Sunlight-readable paper display drawing zero power between updates.",
        quantity: 1,
        meshPartId: "display",
      });
    } else if (design.display.tech === "oled") {
      pushSlot({
        slotId: "display-oled",
        role: "High-Contrast OLED",
        query: "STEMMA QT OLED display",
        preferredVendor: "adafruit",
        why: "Crisp monochrome OLED over plug-and-play I2C.",
        quantity: 1,
        meshPartId: "display",
      });
    } else {
      pushSlot({
        slotId: "display-ips",
        role: "Color IPS Screen",
        query: "ST7789 IPS TFT display",
        preferredVendor: "adafruit",
        why: "Bright wide-angle color TFT for graphics, compasses, or telemetry.",
        quantity: 1,
        meshPartId: "display",
      });
    }
  }

  // 5. Tactile controls slots
  if (design.controls.hasEncoder && design.modules.computeId !== "m5stack-dial") {
    pushSlot({
      slotId: "control-encoder",
      role: "Detent Rotary Dial",
      query: "rotary encoder",
      preferredVendor: "adafruit",
      why: "24-detent physical turn wheel with push-click selection.",
      quantity: 1,
      meshPartId: "encoder",
    });
  }
  if (design.controls.keyCount > 0 && design.modules.keysId) {
    pushSlot({
      slotId: "control-keys",
      role: "Mechanical Action Keys",
      query: "Kailh Choc low profile switch",
      preferredVendor: "adafruit",
      why: "Crisp low-profile mechanical switches for confident thumb presses.",
      quantity: design.controls.keyCount,
      meshPartId: "keys",
    });
  }

  // 6. Audio / Haptic if present in modules and not yet listed
  if (design.modules.audioId === "max98357a-speaker") {
    pushSlot({
      slotId: "audio-i2s",
      role: "I2S Speaker & Amp",
      query: "MAX98357A I2S speaker",
      preferredVendor: "adafruit",
      why: "3W digital class-D amplifier + enclosed mini speaker for real voice & synth audio.",
      quantity: 1,
      meshPartId: "audio",
    });
  } else if (design.modules.audioId === "drv2605l-haptic") {
    pushSlot({
      slotId: "audio-haptic",
      role: "Haptic Feedback Engine",
      query: "DRV2605L haptic",
      preferredVendor: "adafruit",
      why: "Silent tactile clicks, thumps, and breathing pulses.",
      quantity: 1,
      meshPartId: "audio",
    });
  } else if (design.modules.audioId === "piezo-buzzer") {
    pushSlot({
      slotId: "audio-piezo",
      role: "Tactile Chime Buzzer",
      query: "piezo buzzer",
      preferredVendor: "adafruit",
      why: "Clean minimal confirmation pips with almost zero battery draw.",
      quantity: 1,
      meshPartId: "audio",
    });
  }

  // 7. Power cell
  if (design.modules.batteryId) {
    const mah =
      design.modules.batteryId === "lipo-2000"
        ? "2000mAh"
        : design.modules.batteryId === "lipo-500"
        ? "500mAh"
        : "1200mAh";
    pushSlot({
      slotId: "power-lipo",
      role: `${mah} Rechargeable LiPo`,
      query: `Lithium Ion Polymer Battery ${mah} JST`,
      preferredVendor: "adafruit",
      why: "Plug-in JST-PH 3.7V cell matching the enclosure cavity and runtime budget.",
      quantity: 1,
      meshPartId: "battery",
    });
  }

  return slots.slice(0, 7);
}
