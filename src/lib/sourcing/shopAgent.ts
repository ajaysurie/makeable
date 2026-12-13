import { COMPONENT_BY_ID } from "@/data/components";
import {
  ALL_LIVE_VENDORS,
  IN_STOCK_SCORE_BONUS,
  LIVE_VENDOR_META,
  searchLiveVendors,
} from "@/lib/sourcing/liveVendorSearch";
import type { DeviceDesign, ProductBrief } from "@/types/hardware";
import type {
  LiveShopResponse,
  LiveVendorCartGroup,
  LiveVendorId,
  LiveVendorProduct,
  LiveVendorQueryStatus,
  ShoppedSlotResult,
} from "@/types/sourcing";

type ShoppingSlot = NonNullable<ProductBrief["shoppingSlots"]>[number];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const COMPUTE_SLOT_MAP: Record<
  string,
  { query: string; preferredVendor: ShoppingSlot["preferredVendor"]; why: string }
> = {
  "m5stack-dial": {
    query: "M5Stack Dial ESP32-S3",
    preferredVendor: "m5stack",
    why: "All-in-one ESP32-S3 smart rotary knob with round touch IPS, detent encoder, RFID, and buzzer.",
  },
  "feather-esp32s3-tft": {
    query: "ESP32-S3 Reverse TFT Feather",
    preferredVendor: "adafruit",
    why: "ESP32-S3 MCU with integrated 240x135 color IPS display, three buttons, LiPo charger, and STEMMA QT.",
  },
  "feather-esp32s3": {
    query: "ESP32-S3 Feather",
    preferredVendor: "adafruit",
    why: "Wi-Fi/BLE microcontroller with USB-C, JST-PH LiPo charging, and STEMMA QT plug.",
  },
  "feather-rp2040": {
    query: "Feather RP2040",
    preferredVendor: "adafruit",
    why: "Deterministic dual-core RP2040 controller with PIO state machines and STEMMA QT.",
  },
  "xiao-esp32s3": {
    query: "QT Py ESP32-S3",
    preferredVendor: "adafruit",
    why: "Ultra-compact thumb-sized ESP32-S3 Wi-Fi/BLE board for slim tiles and pocket builds.",
  },
};

const DISPLAY_SLOT_MAP: Record<
  string,
  { query: string; preferredVendor: ShoppingSlot["preferredVendor"]; why: string }
> = {
  "eink-29-wing": {
    query: "2.9 eInk FeatherWing",
    preferredVendor: "adafruit",
    why: "Paper-like 296x128 grayscale e-paper display that holds its image with zero standby power.",
  },
  "eink-42-waveshare": {
    query: "Inky e-ink ePaper display",
    preferredVendor: "pimoroni",
    why: "High-contrast matte e-paper canvas readable from across a desk or kitchen wall.",
  },
  "oled-13": {
    query: "1.3 OLED STEMMA QT",
    preferredVendor: "adafruit",
    why: "High-contrast 128x64 monochrome OLED on plug-and-play STEMMA QT I2C.",
  },
  "oled-091": {
    query: "0.91 OLED STEMMA QT",
    preferredVendor: "adafruit",
    why: "Slim 128x32 monochrome telemetry strip over I2C.",
  },
  "ips-154-st7789": {
    query: "1.54 IPS TFT ST7789",
    preferredVendor: "adafruit",
    why: "Bright 240x240 wide-viewing-angle color IPS TFT display.",
  },
};

const SENSOR_SLOT_MAP: Record<
  string,
  { role: string; query: string; preferredVendor: ShoppingSlot["preferredVendor"]; why: string }
> = {
  bme680: {
    role: "Environment & VOC Sensor",
    query: "BME680 temperature humidity gas sensor",
    preferredVendor: "adafruit",
    why: "Measures temperature, humidity, barometric pressure, and VOC air quality over I2C.",
  },
  vl53l0x: {
    role: "Time-of-Flight Laser",
    query: "VL53L0X Time of Flight distance sensor",
    preferredVendor: "adafruit",
    why: "Millimeter-accurate 940nm infrared laser ranger over I2C.",
  },
  lsm303agr: {
    role: "Compass + Accelerometer",
    query: "LSM303AGR compass accelerometer",
    preferredVendor: "adafruit",
    why: "Tilt-compensated 3-axis magnetic heading and motion sensing.",
  },
  "neopixel-jewel": {
    role: "Ambient RGBW Halo",
    query: "NeoPixel Jewel RGBW LED",
    preferredVendor: "adafruit",
    why: "Addressable 7-LED RGBW ring for warm illumination and status glows.",
  },
  "ntag215-pack": {
    role: "NFC Quest Tags",
    query: "NFC RFID NTAG sticker tag",
    preferredVendor: "adafruit",
    why: "Passive 13.56MHz NFC tags to trigger tap-to-start rituals and bearings.",
  },
};

const AUDIO_SLOT_MAP: Record<
  string,
  { role: string; query: string; preferredVendor: ShoppingSlot["preferredVendor"]; why: string }
> = {
  "max98357a-speaker": {
    role: "I2S Audio Amp",
    query: "MAX98357A I2S class-D amplifier",
    preferredVendor: "adafruit",
    why: "3W digital I2S class-D amplifier for crisp synth voices and spoken prompts.",
  },
  "piezo-buzzer": {
    role: "Chime Buzzer",
    query: "piezo buzzer",
    preferredVendor: "adafruit",
    why: "Low-power tactile ticks and completion chimes.",
  },
  "drv2605l-haptic": {
    role: "Haptic Driver",
    query: "DRV2605L haptic motor controller",
    preferredVendor: "adafruit",
    why: "123 built-in crisp click, thump, and pulse haptic waveforms over I2C.",
  },
};

const BATTERY_SLOT_MAP: Record<
  string,
  { query: string; why: string }
> = {
  "lipo-500": {
    query: "500mAh lithium ion polymer battery",
    why: "Compact 3.7V JST-PH LiPo pack for slim dials and pocket builds.",
  },
  "lipo-1200": {
    query: "1200mAh lithium ion polymer battery",
    why: "Balanced 3.7V JST-PH LiPo cell for multi-day pocket operation.",
  },
  "lipo-2000": {
    query: "2000mAh lithium ion polymer battery",
    why: "High-capacity 3.7V JST-PH LiPo for long-running e-ink tiles and desk devices.",
  },
};

export function deriveShoppingSlotsFromDesign(
  design: DeviceDesign
): ShoppingSlot[] {
  if (design.productBrief?.shoppingSlots?.length) {
    return design.productBrief.shoppingSlots;
  }

  const slots: ShoppingSlot[] = [];
  const promptLower = `${design.prompt ?? ""} ${design.name ?? ""} ${design.tagline ?? ""}`.toLowerCase();
  const seenQueries = new Set<string>();

  const pushSlot = (slot: ShoppingSlot) => {
    const key = slot.query.toLowerCase();
    if (seenQueries.has(key)) return;
    seenQueries.add(key);
    slots.push(slot);
  };

  // 1. Compute / Main Board
  const computeId = design.modules?.computeId ?? "feather-esp32s3";
  const wantsLora = /\blora\b|\bmeshtastic\b|\bmesh\s+radio\b|\b915\s?mhz\b|\b868\s?mhz\b/.test(
    promptLower
  );

  if (wantsLora && computeId !== "m5stack-dial") {
    pushSlot({
      slotId: "slot-compute",
      role: "LoRa ESP32 Compute",
      query: "T-Beam LoRa ESP32",
      preferredVendor: "lilygo",
      why: "Integrated ESP32 + LoRa sub-GHz transceiver for off-grid peer messaging.",
      quantity: 1,
      meshPartId: "mcu",
    });
  } else {
    const mapped = COMPUTE_SLOT_MAP[computeId];
    const catalogComp = COMPONENT_BY_ID[computeId];
    pushSlot({
      slotId: "slot-compute",
      role: "Main Controller",
      query: mapped?.query ?? catalogComp?.shortName ?? "ESP32-S3 Feather",
      preferredVendor: mapped?.preferredVendor ?? "any",
      why: mapped?.why ?? catalogComp?.why ?? "Core microcontroller for wireless logic and peripherals.",
      quantity: 1,
      meshPartId: "mcu",
    });
  }

  // 2. Display (skip if compute already integrates display and displayId is null)
  const displayId = design.modules?.displayId ?? null;
  const integratedDisplay =
    computeId === "m5stack-dial" || computeId === "feather-esp32s3-tft";

  if (displayId) {
    const mapped = DISPLAY_SLOT_MAP[displayId];
    const catalogComp = COMPONENT_BY_ID[displayId];
    pushSlot({
      slotId: "slot-display",
      role: "Display Module",
      query: mapped?.query ?? catalogComp?.shortName ?? "OLED STEMMA QT display",
      preferredVendor: mapped?.preferredVendor ?? "any",
      why: mapped?.why ?? catalogComp?.why ?? "Primary readout display for the device.",
      quantity: 1,
      meshPartId: "display",
    });
  } else if (design.display?.enabled && !integratedDisplay) {
    const tech = design.display.tech;
    const fallbackDisplay =
      tech === "eink"
        ? {
            query: "e-ink ePaper display",
            preferredVendor: "pimoroni" as const,
            why: "Low-power e-paper screen for glanceable ambient telemetry.",
          }
        : tech === "ips"
        ? {
            query: "1.54 IPS TFT ST7789",
            preferredVendor: "adafruit" as const,
            why: "Crisp color IPS screen for rich icons and status views.",
          }
        : {
            query: "1.3 OLED STEMMA QT",
            preferredVendor: "adafruit" as const,
            why: "Sharp monochrome OLED for instant UI feedback.",
          };

    pushSlot({
      slotId: "slot-display",
      role: "Display Module",
      query: fallbackDisplay.query,
      preferredVendor: fallbackDisplay.preferredVendor,
      why: fallbackDisplay.why,
      quantity: 1,
      meshPartId: "display",
    });
  }

  // 3. Rotary Encoder
  const encoderId = design.modules?.encoderId ?? null;
  if (encoderId) {
    pushSlot({
      slotId: "slot-encoder",
      role: "Rotary Detent Encoder",
      query:
        encoderId === "bourns-pec11r"
          ? "rotary encoder switch"
          : "STEMMA QT Rotary Encoder",
      preferredVendor: "adafruit",
      why: "Tactile 24-detent rotary encoder with push click for eyes-free navigation.",
      quantity: 1,
      meshPartId: "encoder",
    });
  }

  // 4. Mechanical Keys
  if (design.modules?.keysId) {
    pushSlot({
      slotId: "slot-keys",
      role: "Tactile Key Switches",
      query: "Kailh mechanical key switches",
      preferredVendor: "adafruit",
      why: "Crisp low-profile mechanical switches for deliberate physical actions.",
      quantity: 1,
      meshPartId: "keys",
    });
  }

  // 5. Sensors from modules.sensorIds
  const sensorIds = design.modules?.sensorIds ?? [];
  for (const sensorId of sensorIds) {
    const mapped = SENSOR_SLOT_MAP[sensorId];
    const catalogComp = COMPONENT_BY_ID[sensorId];
    pushSlot({
      slotId: `slot-sensor-${sensorId}`,
      role: mapped?.role ?? catalogComp?.shortName ?? "Sensor Module",
      query: mapped?.query ?? catalogComp?.name ?? sensorId,
      preferredVendor: mapped?.preferredVendor ?? "any",
      why: mapped?.why ?? catalogComp?.why ?? "Sensing module for environmental or physical input.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  // 6. Distinctive Hardware Features
  if (design.features?.hasThermalPaperSlot) {
    pushSlot({
      slotId: "slot-thermal-printer",
      role: "Thermal Receipt Printer",
      query: "mini thermal receipt printer",
      preferredVendor: "adafruit",
      why: "Prints physical paper tickets, notes, or daily chits directly from the enclosure slot.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  if (
    design.features?.hasNfcLandingPad &&
    !sensorIds.includes("ntag215-pack") &&
    computeId !== "m5stack-dial"
  ) {
    pushSlot({
      slotId: "slot-nfc-reader",
      role: "NFC Reader Pad",
      query: "PN532 NFC RFID breakout",
      preferredVendor: "adafruit",
      why: "Reads physical NFC tokens placed on the landing pad.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  if (design.features?.hasAntenna && !wantsLora) {
    pushSlot({
      slotId: "slot-radio",
      role: "LoRa / Sub-GHz Radio",
      query: "LoRa transceiver radio",
      preferredVendor: "lilygo",
      why: "Long-range low-power radio transceiver for off-grid beacons.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  if (
    design.features?.hasAmbientLightMatrix &&
    !sensorIds.includes("neopixel-jewel")
  ) {
    pushSlot({
      slotId: "slot-led-matrix",
      role: "Ambient LED Matrix",
      query: "NeoPixel LED matrix",
      preferredVendor: "adafruit",
      why: "Diffused RGB light grid for glanceable ambient glow cues.",
      quantity: 1,
      meshPartId: "sensor",
    });
  }

  // 7. Prompt-driven specialist sensors not already covered
  const promptSpecialists: Array<{
    test: RegExp;
    slotId: string;
    role: string;
    query: string;
    preferredVendor: ShoppingSlot["preferredVendor"];
    why: string;
  }> = [
    {
      test: /\bmmwave\b|\bradar\b|\bpresence\s+sensor\b|\bbreathing\b|\boccupancy\b/,
      slotId: "slot-mmwave",
      role: "mmWave Presence Radar",
      query: "mmwave radar presence sensor",
      preferredVendor: "any",
      why: "24GHz millimeter-wave radar detects stationary human presence without cameras.",
    },
    {
      test: /\bco2\b|\bcarbon\s+dioxide\b|\bair\s+quality\b/,
      slotId: "slot-co2",
      role: "True CO2 Sensor",
      query: "SCD40 CO2 sensor",
      preferredVendor: "adafruit",
      why: "Photoacoustic NDIR sensor reports true room CO2 concentration in ppm.",
    },
    {
      test: /\bthermal\s+camera\b|\binfrared\s+camera\b|\bmlx90640\b|\bheat\s+map\b/,
      slotId: "slot-thermal-cam",
      role: "Thermal IR Camera",
      query: "MLX90640 thermal camera",
      preferredVendor: "adafruit",
      why: "32x24 far-infrared array visualizes surface heat signatures over I2C.",
    },
    {
      test: /\bgps\b|\bgnss\b|\bsatellite\s+fix\b/,
      slotId: "slot-gps",
      role: "GPS / GNSS Module",
      query: "GPS breakout STEMMA QT",
      preferredVendor: "adafruit",
      why: "Satellite position and time fix for outdoor field instruments.",
    },
    {
      test: /\bmicrophone\b|\bvoice\b|\bwhisper\b|\bdecibel\b|\bsound\s+level\b/,
      slotId: "slot-mic",
      role: "MEMS Microphone",
      query: "I2S MEMS microphone",
      preferredVendor: "adafruit",
      why: "Digital MEMS microphone for acoustic level metering or voice capture.",
    },
    {
      test: /\bsoil\b|\bplant\s+moisture\b/,
      slotId: "slot-soil",
      role: "Soil Moisture Sensor",
      query: "STEMMA soil sensor",
      preferredVendor: "adafruit",
      why: "Capacitive corrosion-free soil moisture and temperature probe.",
    },
    {
      test: /\bheart\s+rate\b|\bpulse\s+oximeter\b|\bspo2\b/,
      slotId: "slot-pulse",
      role: "Pulse / Heart Sensor",
      query: "heart rate pulse sensor",
      preferredVendor: "any",
      why: "Optical photoplethysmography sensor for pulse feedback.",
    },
  ];

  for (const spec of promptSpecialists) {
    if (spec.test.test(promptLower)) {
      if (spec.slotId === "slot-co2" && sensorIds.includes("bme680")) continue;
      pushSlot({
        slotId: spec.slotId,
        role: spec.role,
        query: spec.query,
        preferredVendor: spec.preferredVendor,
        why: spec.why,
        quantity: 1,
        meshPartId: "sensor",
      });
    }
  }

  // 8. Audio / Haptics
  const audioId = design.modules?.audioId ?? null;
  if (audioId) {
    const mapped = AUDIO_SLOT_MAP[audioId];
    const catalogComp = COMPONENT_BY_ID[audioId];
    pushSlot({
      slotId: "slot-audio",
      role: mapped?.role ?? catalogComp?.shortName ?? "Audio / Haptics",
      query: mapped?.query ?? catalogComp?.shortName ?? "piezo buzzer",
      preferredVendor: mapped?.preferredVendor ?? "adafruit",
      why: mapped?.why ?? catalogComp?.why ?? "Auditory or tactile feedback actuator.",
      quantity: 1,
      meshPartId: "audio",
    });
  }

  // 9. Battery / Power
  const batteryId = design.modules?.batteryId ?? null;
  if (batteryId) {
    const mapped = BATTERY_SLOT_MAP[batteryId];
    pushSlot({
      slotId: "slot-battery",
      role: "Rechargeable Battery",
      query: mapped?.query ?? "lithium ion polymer battery",
      preferredVendor: "adafruit",
      why: mapped?.why ?? "3.7V LiPo cell with JST-PH connector for untethered runtime.",
      quantity: 1,
      meshPartId: "battery",
    });
  }

  return slots;
}

function rawRelevanceScore(product: LiveVendorProduct): number {
  return product.score - (product.inStock ? IN_STOCK_SCORE_BONUS : 0);
}

function selectSlotProducts(
  candidates: LiveVendorProduct[],
  slotPreferredVendor: ShoppingSlot["preferredVendor"],
  globalPreferredVendors: Set<LiveVendorId>
): {
  selected: LiveVendorProduct | null;
  alternatives: LiveVendorProduct[];
  rescuedFromOutOfStock?: { originalTitle: string; vendor: LiveVendorId };
} {
  if (candidates.length === 0) {
    return { selected: null, alternatives: [] };
  }

  // Deduplicate by product ID keeping highest score
  const uniqueMap = new Map<string, LiveVendorProduct>();
  for (const item of candidates) {
    const prev = uniqueMap.get(item.id);
    if (!prev || item.score > prev.score) {
      uniqueMap.set(item.id, item);
    }
  }
  const unique = Array.from(uniqueMap.values());

  // Determine highest raw-relevance hit (ignoring stock status)
  const sortedByRaw = [...unique].sort(
    (a, b) => rawRelevanceScore(b) - rawRelevanceScore(a) || a.priceUsd - b.priceUsd
  );
  const topRawHit = sortedByRaw[0];

  const inStockCandidates = unique.filter((c) => c.inStock);

  const selectionScore = (c: LiveVendorProduct): number => {
    const raw = rawRelevanceScore(c);
    let total = c.score;
    // Apply preference bonuses only when the candidate has genuine query relevance
    if (raw >= 24) {
      if (
        slotPreferredVendor &&
        slotPreferredVendor !== "any" &&
        c.vendor === slotPreferredVendor
      ) {
        total += 22;
      }
      if (globalPreferredVendors.has(c.vendor)) {
        total += 18;
      }
    }
    return total;
  };

  let selected: LiveVendorProduct | null = null;
  if (inStockCandidates.length > 0) {
    inStockCandidates.sort(
      (a, b) => selectionScore(b) - selectionScore(a) || a.priceUsd - b.priceUsd
    );
    selected = inStockCandidates[0];
  } else {
    selected = topRawHit ?? null;
  }

  let rescuedFromOutOfStock:
    | { originalTitle: string; vendor: LiveVendorId }
    | undefined;
  if (
    selected &&
    selected.inStock &&
    topRawHit &&
    !topRawHit.inStock &&
    topRawHit.id !== selected.id
  ) {
    rescuedFromOutOfStock = {
      originalTitle: topRawHit.title,
      vendor: topRawHit.vendor,
    };
  }

  // Build up to 5 alternatives, prioritizing cross-vendor diversity + in-stock items
  const remaining = unique
    .filter((c) => c.id !== selected?.id)
    .sort((a, b) => b.score - a.score || a.priceUsd - b.priceUsd);

  const alternatives: LiveVendorProduct[] = [];
  const usedIds = new Set<string>();

  // Pass 1: take the best candidate from each distinct vendor other than selected's vendor
  const seenAltVendors = new Set<LiveVendorId>(
    selected ? [selected.vendor] : []
  );
  for (const cand of remaining) {
    if (alternatives.length >= 5) break;
    if (!seenAltVendors.has(cand.vendor)) {
      seenAltVendors.add(cand.vendor);
      usedIds.add(cand.id);
      alternatives.push(cand);
    }
  }

  // Pass 2: fill remaining slots up to 5 with next-best candidates overall
  for (const cand of remaining) {
    if (alternatives.length >= 5) break;
    if (!usedIds.has(cand.id)) {
      usedIds.add(cand.id);
      alternatives.push(cand);
    }
  }

  return { selected, alternatives, rescuedFromOutOfStock };
}

function isOwnedProduct(
  product: LiveVendorProduct,
  slotRole: string,
  ownedNormalized: string[]
): boolean {
  if (ownedNormalized.length === 0) return false;
  const titleLower = product.title.toLowerCase();
  const roleLower = slotRole.toLowerCase();
  const skuLower = product.sku.toLowerCase();
  return ownedNormalized.some(
    (owned) =>
      titleLower.includes(owned) ||
      owned.includes(titleLower) ||
      roleLower === owned ||
      (skuLower.length >= 3 && skuLower === owned)
  );
}

function buildCartGroups(
  slots: ShoppedSlotResult[],
  ownedNormalized: string[]
): LiveVendorCartGroup[] {
  const byVendor = new Map<
    LiveVendorId,
    Array<{
      slotId: string;
      role: string;
      quantity: number;
      product: LiveVendorProduct;
    }>
  >();

  for (const slot of slots) {
    if (!slot.selected) continue;
    if (!slot.selected.inStock) continue;
    if (isOwnedProduct(slot.selected, slot.role, ownedNormalized)) continue;

    const list = byVendor.get(slot.selected.vendor) ?? [];
    list.push({
      slotId: slot.slotId,
      role: slot.role,
      quantity: slot.quantity,
      product: slot.selected,
    });
    byVendor.set(slot.selected.vendor, list);
  }

  const carts: LiveVendorCartGroup[] = [];

  for (const vendor of ALL_LIVE_VENDORS) {
    const items = byVendor.get(vendor);
    if (!items || items.length === 0) continue;

    const meta = LIVE_VENDOR_META[vendor];
    const subtotalUsd = round2(
      items.reduce((sum, item) => sum + item.product.priceUsd * item.quantity, 0)
    );

    if (meta.isShopify) {
      // Aggregate quantities per shopifyVariantId so permalink never duplicates a variant
      const variantQuantities = new Map<number, number>();
      for (const item of items) {
        const vid = item.product.shopifyVariantId;
        if (typeof vid === "number" && Number.isFinite(vid) && vid > 0) {
          variantQuantities.set(
            vid,
            (variantQuantities.get(vid) ?? 0) + item.quantity
          );
        }
      }

      if (variantQuantities.size > 0) {
        const cartPairs = Array.from(variantQuantities.entries()).map(
          ([vid, qty]) => `${vid}:${qty}`
        );
        const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
        carts.push({
          vendor,
          vendorName: meta.name,
          items,
          subtotalUsd,
          checkoutType: "shopify-cart",
          checkoutUrl: `${meta.baseUrl}/cart/${cartPairs.join(",")}`,
          checkoutLabel: `1-Click Cart on ${meta.name} (${totalUnits} ${
            totalUnits === 1 ? "item" : "items"
          })`,
        });
        continue;
      }
    }

    const count = items.length;
    carts.push({
      vendor,
      vendorName: meta.name,
      items,
      subtotalUsd,
      checkoutType: "vendor-tabs",
      checkoutUrl: count === 1 ? items[0].product.url : undefined,
      checkoutLabel: `Open ${count} ${meta.name} ${
        count === 1 ? "Product" : "Products"
      }`,
    });
  }

  carts.sort((a, b) => b.subtotalUsd - a.subtotalUsd);
  return carts;
}

export async function runLiveShopAgent(
  design: DeviceDesign,
  options?: {
    preferredVendors?: LiveVendorId[];
    ownedTitles?: string[];
  }
): Promise<LiveShopResponse> {
  const shoppingSlots = deriveShoppingSlotsFromDesign(design);
  const preferredSet = new Set<LiveVendorId>(options?.preferredVendors ?? []);
  const ownedNormalized = (options?.ownedTitles ?? [])
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);

  const slotSearchResults = await Promise.all(
    shoppingSlots.map(async (slot) => {
      const search = await searchLiveVendors(slot.query, {
        vendors: ALL_LIVE_VENDORS,
        limitPerVendor: 5,
      });
      return { slot, search };
    })
  );

  // Aggregate vendor status across all parallel slot queries
  const vendorStatus: Record<LiveVendorId, LiveVendorQueryStatus> = {
    adafruit: { ok: false, latencyMs: 0, count: 0 },
    m5stack: { ok: false, latencyMs: 0, count: 0 },
    pimoroni: { ok: false, latencyMs: 0, count: 0 },
    lilygo: { ok: false, latencyMs: 0, count: 0 },
  };
  const seenIdsPerVendor: Record<LiveVendorId, Set<string>> = {
    adafruit: new Set(),
    m5stack: new Set(),
    pimoroni: new Set(),
    lilygo: new Set(),
  };

  for (const { search } of slotSearchResults) {
    for (const vendor of ALL_LIVE_VENDORS) {
      const st = search.vendorStatus[vendor];
      if (st.ok) vendorStatus[vendor].ok = true;
      if (st.latencyMs > vendorStatus[vendor].latencyMs) {
        vendorStatus[vendor].latencyMs = st.latencyMs;
      }
    }
    for (const prod of search.results) {
      seenIdsPerVendor[prod.vendor].add(prod.id);
    }
  }
  for (const vendor of ALL_LIVE_VENDORS) {
    vendorStatus[vendor].count = seenIdsPerVendor[vendor].size;
  }

  const shoppedSlots: ShoppedSlotResult[] = slotSearchResults.map(
    ({ slot, search }) => {
      const { selected, alternatives, rescuedFromOutOfStock } =
        selectSlotProducts(search.results, slot.preferredVendor, preferredSet);

      return {
        slotId: slot.slotId,
        role: slot.role,
        query: slot.query,
        why: slot.why,
        quantity: Math.max(1, Math.round(slot.quantity ?? 1)),
        meshPartId: slot.meshPartId,
        selected,
        alternatives,
        rescuedFromOutOfStock,
      };
    }
  );

  const carts = buildCartGroups(shoppedSlots, ownedNormalized);
  const totalUsd = round2(
    carts.reduce((sum, group) => sum + group.subtotalUsd, 0)
  );
  const inStockCount = shoppedSlots.filter((s) => s.selected?.inStock).length;

  return {
    fetchedAt: new Date().toISOString(),
    vendorsQueried: [...ALL_LIVE_VENDORS],
    vendorStatus,
    slots: shoppedSlots,
    carts,
    totalUsd,
    inStockCount,
    totalSlots: shoppedSlots.length,
  };
}
