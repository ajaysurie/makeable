import { COMPONENT_BY_ID } from "@/data/components";
import type {
  BomAnalysis,
  BomLineItem,
  CatalogComponent,
  CompatibilityFinding,
  CustomPcbSummary,
  DeviceDesign,
  VendorGroup,
  VendorId,
  WiringConnection,
} from "@/types/hardware";

const VENDOR_NAMES: Record<VendorId, string> = {
  adafruit: "Adafruit",
  digikey: "DigiKey",
  seeed: "Seeed Studio",
  m5stack: "M5Stack",
  waveshare: "Waveshare",
  amazon: "Amazon",
};

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function addComponentLine(
  map: Map<string, { component: CatalogComponent; quantity: number; customPcbReplaced: boolean }>,
  componentId: string | null | undefined,
  quantity = 1,
  customPcbReplaced = false
): void {
  if (!componentId) return;
  const component = COMPONENT_BY_ID[componentId];
  if (!component) return;
  const existing = map.get(component.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    map.set(component.id, { component, quantity, customPcbReplaced });
  }
}

function buildVendorGroups(lines: BomLineItem[], consolidateToDigikey: boolean): VendorGroup[] {
  const buckets = new Map<VendorId, BomLineItem[]>();

  for (const line of lines) {
    if (line.owned) continue;
    const targetVendor: VendorId =
      consolidateToDigikey && line.component.digikeyPn ? "digikey" : line.component.vendor;
    const list = buckets.get(targetVendor) ?? [];
    list.push(line);
    buckets.set(targetVendor, list);
  }

  const vendorOrder: VendorId[] = [
    "digikey",
    "adafruit",
    "seeed",
    "m5stack",
    "waveshare",
    "amazon",
  ];

  const groups: VendorGroup[] = [];
  for (const vendor of vendorOrder) {
    const items = buckets.get(vendor);
    if (!items || items.length === 0) continue;

    const subtotalUsd = roundCurrency(items.reduce((sum, item) => sum + item.lineTotalUsd, 0));

    if (vendor === "digikey") {
      const pasteRows = items
        .map((item) => {
          const pn = item.component.digikeyPn ?? item.component.vendorSku;
          return `${item.quantity}, ${pn}`;
        })
        .join("\n");

      groups.push({
        vendor,
        vendorName: VENDOR_NAMES[vendor],
        items,
        subtotalUsd,
        actionType: "digikey-paste",
        actionLabel: "Copy DigiKey Fast-Add List",
        digikeyPasteText: pasteRows,
      });
    } else if (vendor === "amazon") {
      groups.push({
        vendor,
        vendorName: VENDOR_NAMES[vendor],
        items,
        subtotalUsd,
        actionType: "amazon-search",
        actionLabel: "Open Amazon Parts Links",
      });
    } else {
      groups.push({
        vendor,
        vendorName: VENDOR_NAMES[vendor],
        items,
        subtotalUsd,
        actionType: "open-tabs",
        actionLabel: `Open ${VENDOR_NAMES[vendor]} Cart Tabs`,
      });
    }
  }

  return groups;
}

function buildWiring(design: DeviceDesign, components: CatalogComponent[]): WiringConnection[] {
  const mcu = COMPONENT_BY_ID[design.modules.computeId] ?? COMPONENT_BY_ID["feather-esp32s3"];
  const mcuLabel = mcu.shortName;
  const wires: WiringConnection[] = [];
  let wireIdx = 1;

  const pushWire = (
    from: string,
    to: string,
    signal: string,
    color: string,
    bus: WiringConnection["bus"]
  ) => {
    wires.push({
      id: `wire-${wireIdx++}`,
      from,
      to,
      signal,
      color,
      bus,
    });
  };

  if (design.modules.batteryId) {
    const bat = COMPONENT_BY_ID[design.modules.batteryId];
    if (bat) {
      pushWire(`${bat.shortName} (+/Red)`, `${mcuLabel} JST-PH (+)`, "VBAT 3.7V", "#EF4444", "PWR");
      pushWire(`${bat.shortName} (-/Blk)`, `${mcuLabel} JST-PH (-)`, "GND", "#1E293B", "GND");
    }
  }

  if (components.some((c) => c.id === "slide-switch")) {
    pushWire("SPDT Power Switch (COM)", `${mcuLabel} EN`, "EN Pull-Down", "#F97316", "GPIO");
    pushWire("SPDT Power Switch (OFF)", `${mcuLabel} GND`, "GND", "#1E293B", "GND");
  }

  // Daisy-chain STEMMA QT / I2C devices
  const i2cPeripherals = components.filter(
    (c) =>
      c.id !== mcu.id &&
      c.category !== "mechanical" &&
      (c.bus.includes("I2C") || c.bus.includes("STEMMA"))
  );
  let i2cPrev = `${mcuLabel} STEMMA/I2C`;
  for (const dev of i2cPeripherals) {
    const addrHint =
      dev.id === "stemma-encoder" && mcu.i2cAddresses?.includes("0x36")
        ? "I2C SDA/SCL (0x37 w/ A0)"
        : `I2C SDA/SCL (${dev.i2cAddresses?.join("/") ?? "I2C"})`;
    pushWire(i2cPrev, `${dev.shortName} QT`, addrHint, "#3B82F6", "I2C");
    i2cPrev = `${dev.shortName} QT OUT`;
  }

  // SPI Displays
  if (design.modules.displayId === "eink-29-wing") {
    pushWire(`${mcuLabel} Feather Header`, "2.9\" eInk Wing", "SPI SCK/MOSI/CS/DC/RST", "#8B5CF6", "SPI");
  } else if (design.modules.displayId === "eink-42-waveshare") {
    pushWire(`${mcuLabel} D10/D8/D3/D2/D1`, "4.2\" e-Paper", "SPI MOSI/SCK/CS/DC/BUSY", "#8B5CF6", "SPI");
    pushWire(`${mcuLabel} 3V3 + GND`, "4.2\" e-Paper VCC/GND", "3.3V Logic Power", "#EF4444", "PWR");
  } else if (design.modules.displayId === "ips-154-st7789") {
    pushWire(`${mcuLabel} SPI + D9/D10`, "1.54\" IPS TFT", "SPI + DC/CS/BL PWM", "#8B5CF6", "SPI");
  }

  // Raw GPIO Encoder
  if (design.modules.encoderId === "bourns-pec11r") {
    pushWire("Bourns PEC11R (A / B / SW)", `${mcuLabel} D5 / D6 / D9`, "Quadrature + Click", "#F97316", "GPIO");
    pushWire("Bourns PEC11R (C / SW-GND)", `${mcuLabel} GND`, "Common GND", "#1E293B", "GND");
  }

  // Mechanical keys
  if (design.modules.keysId === "kailh-choc-keys") {
    const keyPins =
      design.controls.keyCount >= 4 ? "D5, D6, D9, D13" : "D5, D6, D9";
    pushWire(
      `Kailh Choc Keys (${Math.max(1, design.controls.keyCount)}×)`,
      `${mcuLabel} ${keyPins}`,
      "Active-Low Pull-Up",
      "#F97316",
      "GPIO"
    );
  }

  // NeoPixel lighting modules
  if (components.some((c) => c.id === "neopixel-jewel")) {
    pushWire(`${mcuLabel} BAT Rail`, "NeoPixel Jewel PWR", "VBAT 3.7V Direct", "#EF4444", "PWR");
    pushWire(`${mcuLabel} D11`, "NeoPixel Jewel IN", "WS2812 Data (50% max)", "#EAB308", "GPIO");
  }
  if (components.some((c) => c.id === "neopixel-ring-24")) {
    pushWire(`${mcuLabel} D11`, "NeoPixel Ring 24 DIN", "NeoPixel Data (45% max)", "#EAB308", "GPIO");
    pushWire(`${mcuLabel} 5V / BAT Rail`, "NeoPixel Ring 24 5V", "5V LED Power", "#EF4444", "PWR");
    pushWire(`${mcuLabel} GND`, "NeoPixel Ring 24 GND", "Common GND", "#1E293B", "GND");
  }
  if (components.some((c) => c.id === "neopixel-stick-8")) {
    pushWire(`${mcuLabel} D11`, "NeoPixel Stick 8 DIN", "NeoPixel Data (50% max)", "#EAB308", "GPIO");
    pushWire(`${mcuLabel} 5V / BAT Rail`, "NeoPixel Stick 8 5V", "5V LED Power", "#EF4444", "PWR");
    pushWire(`${mcuLabel} GND`, "NeoPixel Stick 8 GND", "Common GND", "#1E293B", "GND");
  }

  // Micro Servo actuator
  if (components.some((c) => c.id === "micro-servo-sg90")) {
    pushWire(`${mcuLabel} D9 (PWM)`, "SG90 Micro Servo SIG", "50Hz Servo PWM", "#F97316", "GPIO");
    pushWire(`${mcuLabel} 5V / USB Rail`, "SG90 Micro Servo VCC", "5V Servo Power", "#EF4444", "PWR");
    pushWire(`${mcuLabel} GND`, "SG90 Micro Servo GND", "Common GND", "#1E293B", "GND");
  }

  // LoRa 915MHz SPI Radio
  if (components.some((c) => c.id === "lora-915-radio")) {
    pushWire(`${mcuLabel} SPI + D10/D9`, "RFM95W LoRa 915", "SPI SCK/MOSI/MISO/CS", "#8B5CF6", "SPI");
    pushWire(`${mcuLabel} 3V3 + GND`, "RFM95W LoRa 915 VIN", "3.3V RF Power", "#EF4444", "PWR");
  }

  // 24GHz mmWave Presence Radar (UART)
  if (components.some((c) => c.id === "mmwave-24ghz-radar")) {
    pushWire(`${mcuLabel} TX / RX`, "24GHz mmWave Radar", "UART TX/RX (115200)", "#10B981", "GPIO");
    pushWire(`${mcuLabel} 3V3 + GND`, "24GHz mmWave Radar VCC", "3.3V Radar Power", "#EF4444", "PWR");
  }

  // 58mm Thermal Receipt Printer (UART)
  if (components.some((c) => c.id === "thermal-printer-58mm")) {
    pushWire(`${mcuLabel} TX / RX`, "58mm Thermal Printer", "UART TX/RX (19200)", "#10B981", "GPIO");
    pushWire("5V / 2A USB-C Supply", "58mm Thermal Printer VH", "5V 2A Printhead Rail", "#EF4444", "PWR");
    pushWire(`${mcuLabel} GND`, "58mm Thermal Printer GND", "Common GND", "#1E293B", "GND");
  }

  // Magnetic Door / Lid Reed Switch (GPIO Active-Low)
  if (components.some((c) => c.id === "reed-switch")) {
    pushWire("Magnetic Reed Switch (Lead A)", `${mcuLabel} D4`, "INPUT_PULLUP Door State", "#F97316", "GPIO");
    pushWire("Magnetic Reed Switch (Lead B)", `${mcuLabel} GND`, "Common GND", "#1E293B", "GND");
  }

  // Mini PIR Motion Sensor (on local or remote XIAO node)
  if (components.some((c) => c.id === "pir-motion")) {
    const pirHost = components.some((c) => c.id === "xiao-remote-node")
      ? "2nd XIAO ESP32S3 Node"
      : mcuLabel;
    pushWire("Mini PIR Motion OUT", `${pirHost} D2`, "3.3V Motion Trigger", "#10B981", "GPIO");
    pushWire("Mini PIR Motion VCC/GND", `${pirHost} 3V3 / GND`, "3.3V Sensor Power", "#EF4444", "PWR");
  }

  // Remote Wi-Fi Peer Node (e.g. Mum's Up Light)
  if (components.some((c) => c.id === "xiao-remote-node")) {
    pushWire("2nd XIAO ESP32S3 Node", `${mcuLabel} (Home Lamp)`, "Wi-Fi HTTPS / MQTT Ping", "#3B82F6", "I2C");
  }

  // Audio
  if (design.modules.audioId === "max98357a-speaker") {
    pushWire(`${mcuLabel} BAT Rail`, "MAX98357A VIN", "VBAT 3.7V Direct", "#EF4444", "PWR");
    pushWire(`${mcuLabel} D10 / D11 / D12`, "MAX98357A BCLK/LRC/DIN", "I2S Digital Audio", "#10B981", "I2S");
  } else if (design.modules.audioId === "piezo-buzzer") {
    pushWire(`${mcuLabel} A2 (PWM)`, "Piezo Buzzer (+)", "2.4kHz Tone PWM", "#10B981", "GPIO");
  }

  return wires;
}

function buildCustomPcbSummary(
  design: DeviceDesign,
  lines: BomLineItem[]
): CustomPcbSummary {
  const minBoardAxis = design.form === "wand" ? 24 : 38;
  const innerW = Math.max(
    minBoardAxis,
    Math.round(design.dimensions.width - 2 * design.dimensions.wall - 4)
  );
  const innerD = Math.max(
    minBoardAxis,
    Math.round(design.dimensions.depth - 2 * design.dimensions.wall - 4)
  );
  const targetSlimHeight =
    design.form === "dial"
      ? 22
      : design.form === "tile" || design.form === "tray"
      ? 13
      : design.form === "wand"
      ? 22
      : design.form === "gauge"
      ? 32
      : design.form === "lantern"
      ? design.dimensions.height - 6
      : 15;
  const savings = Math.max(3, Math.min(12, Math.round(design.dimensions.height - targetSlimHeight)));

  const partCount = lines.filter((l) => l.component.category !== "mechanical").length;
  const estLow = Math.max(45, 36 + partCount * 5);
  const estHigh = Math.min(95, estLow + 28);

  const manualJoints =
    (design.modules.audioId === "max98357a-speaker" ? 2 : 0) +
    (design.modules.keysId ? 0 : 0) +
    (design.modules.displayId === "eink-42-waveshare" ? 0 : 0) +
    (design.modules.batteryId ? 0 : 0);

  return {
    boardWidthMm: innerW,
    boardDepthMm: innerD,
    layers: 2,
    enclosureHeightSavingsMm: savings,
    bareBoards5Usd: "$2–$5",
    assembled5Usd: `$${estLow}–$${estHigh}`,
    leadTimeDays: "7–10 days (JLCPCB PCBA)",
    manualJointsRemaining: manualJoints,
    handoffFiles: [
      `${design.id}-revA-gerbers.zip (2-Layer 1.6mm FR-4, ENIG)`,
      `${design.id}-revA-bom-jlc.csv (LCSC matched passives + MCU)`,
      `${design.id}-revA-cpl.csv (Pick-and-place centroids)`,
      `${design.id}-revA-board.step (1:1 mechanical CAD cutout check)`,
    ],
    bringUpChecklist: [
      "Continuity check 3V3-to-GND and VBAT-to-GND before applying USB-C power (>1kΩ expected).",
      "Plug USB-C with no battery attached; verify 3.30V ±0.05V rail and USB-CDC enumeration.",
      "Run I2C bus scanner sketch and confirm every expected sensor/display address ACKs.",
      "Attach LiPo battery, verify polarity and charge LED / fuel gauge voltage readout.",
      "Verify mechanical encoder detents, Choc key switches, and thermal rise over 15 minutes.",
    ],
  };
}

export function analyzeBom(
  design: DeviceDesign,
  ownedIds: string[] | Set<string> = []
): BomAnalysis {
  const ownedSet = ownedIds instanceof Set ? ownedIds : new Set(ownedIds);
  const componentMap = new Map<
    string,
    { component: CatalogComponent; quantity: number; customPcbReplaced: boolean }
  >();

  const isCustomPcb = design.buildMode === "custom-pcb";
  const mcuId = COMPONENT_BY_ID[design.modules.computeId]
    ? design.modules.computeId
    : "feather-esp32s3";

  addComponentLine(componentMap, mcuId, 1, isCustomPcb && mcuId !== "m5stack-dial");
  addComponentLine(componentMap, design.modules.displayId, 1, false);
  addComponentLine(
    componentMap,
    design.modules.encoderId,
    1,
    isCustomPcb && design.modules.encoderId === "stemma-encoder"
  );

  // Add machined knob when an external encoder is used and knurled knob is enabled
  if (
    design.controls.hasEncoder &&
    design.controls.encoderKnurled &&
    design.modules.encoderId &&
    design.modules.encoderId !== "micro-servo-sg90" &&
    mcuId !== "m5stack-dial"
  ) {
    addComponentLine(componentMap, "machined-knob", 1, false);
  }

  addComponentLine(componentMap, design.modules.keysId, 1, false);
  if (design.modules.keysId === "kailh-choc-keys" && design.controls.keyCount > 0) {
    addComponentLine(componentMap, "tactile-keycaps", 1, false);
  }

  for (const sensorId of design.modules.sensorIds) {
    addComponentLine(
      componentMap,
      sensorId,
      1,
      isCustomPcb &&
        sensorId !== "ntag215-pack" &&
        sensorId !== "micro-servo-sg90" &&
        sensorId !== "thermal-printer-58mm"
    );
  }

  // Guarantee defining non-box actuators, printers, and radios are represented in the BOM
  if (
    (design.form === "gauge" || design.features?.hasServoNeedle) &&
    !componentMap.has("micro-servo-sg90")
  ) {
    addComponentLine(componentMap, "micro-servo-sg90", 1, false);
  }
  if (design.features?.hasThermalPaperSlot && !componentMap.has("thermal-printer-58mm")) {
    addComponentLine(componentMap, "thermal-printer-58mm", 1, false);
  }
  if (design.features?.hasAntenna && !componentMap.has("lora-915-radio")) {
    addComponentLine(componentMap, "lora-915-radio", 1, false);
  }
  if (
    design.productBrief?.capabilityIds.includes("mmwave-radar") &&
    !componentMap.has("mmwave-24ghz-radar")
  ) {
    addComponentLine(componentMap, "mmwave-24ghz-radar", 1, false);
  }

  addComponentLine(
    componentMap,
    design.modules.audioId,
    1,
    isCustomPcb && design.modules.audioId === "drv2605l-haptic"
  );

  addComponentLine(componentMap, design.modules.batteryId, 1, false);

  // Add travel power slide switch for battery-powered handhelds (non-M5Dial)
  if (
    design.modules.batteryId &&
    mcuId !== "m5stack-dial" &&
    design.form === "field" &&
    design.modules.keysId !== null
  ) {
    addComponentLine(componentMap, "slide-switch", 1, isCustomPcb);
  }

  // Mechanical fasteners & mounting
  addComponentLine(componentMap, "m25-inserts", 1, false);

  if (design.modules.useMagnets) {
    addComponentLine(componentMap, "n52-magnets", 1, false);
  }

  if (
    design.form === "desk" ||
    design.form === "dial" ||
    design.form === "lantern" ||
    design.form === "tray" ||
    (design.form === "gauge" && !design.features?.wallMounted)
  ) {
    addComponentLine(componentMap, "rubber-feet", 1, false);
  }

  // Count STEMMA QT peripherals to include daisy-chain cables
  const activeComponentsSnapshot = Array.from(componentMap.values()).map((entry) => entry.component);
  const stemmaPeripherals = activeComponentsSnapshot.filter(
    (c) => c.id !== mcuId && c.bus.includes("STEMMA QT")
  );
  if (stemmaPeripherals.length > 0) {
    addComponentLine(
      componentMap,
      "stemma-cables",
      Math.max(1, Math.ceil(stemmaPeripherals.length / 2)),
      isCustomPcb
    );
  }

  const lines: BomLineItem[] = Array.from(componentMap.values()).map((entry) => ({
    component: entry.component,
    quantity: entry.quantity,
    lineTotalUsd: roundCurrency(entry.component.priceUsd * entry.quantity),
    customPcbReplaced: entry.customPcbReplaced,
    owned: ownedSet.has(entry.component.id),
  }));

  const totalPartsUsd = roundCurrency(lines.reduce((sum, l) => sum + l.lineTotalUsd, 0));
  const activeTotalUsd = roundCurrency(
    lines
      .filter((l) => !l.owned)
      .reduce((sum, l) => sum + l.lineTotalUsd, 0)
  );

  const customPcb = buildCustomPcbSummary(design, lines);

  const breakoutJoints = lines.reduce(
    (sum, line) => sum + line.component.solderJoints * line.quantity,
    0
  );
  const totalSolderJoints = isCustomPcb ? customPcb.manualJointsRemaining : breakoutJoints;

  let readinessTier: BomAnalysis["readinessTier"];
  let readinessLabel: string;
  let buildTimeHours: string;

  if (totalSolderJoints === 0) {
    readinessTier = "snap";
    readinessLabel = "Zero-Solder Snap";
    buildTimeHours = "0.5–1 hr";
  } else if (totalSolderJoints <= 20) {
    readinessTier = "light";
    readinessLabel = "Light Solder";
    buildTimeHours = "1.5–2.5 hrs";
  } else {
    readinessTier = "bench";
    readinessLabel = "Bench Build";
    buildTimeHours = "2.5–4 hrs";
  }

  // ── COMPATIBILITY & ENGINEERING CHECKS ────────────────────────────────────
  const findings: CompatibilityFinding[] = [];
  const activeComponents = lines.map((l) => l.component);

  // 1. I2C Address Clash Detection (including Feather 0x36 + STEMMA Encoder 0x36)
  const i2cOwners = new Map<string, CatalogComponent[]>();
  for (const comp of activeComponents) {
    if (!comp.i2cAddresses) continue;
    for (const addr of comp.i2cAddresses) {
      const normalized = addr.toUpperCase();
      const owners = i2cOwners.get(normalized) ?? [];
      owners.push(comp);
      i2cOwners.set(normalized, owners);
    }
  }

  let hasI2cCollision = false;
  for (const [addr, owners] of i2cOwners.entries()) {
    if (owners.length > 1) {
      hasI2cCollision = true;
      const hasEncoder = owners.some((o) => o.id === "stemma-encoder");
      const hasFeather = owners.some(
        (o) => o.id === "feather-esp32s3" || o.id === "feather-esp32s3-tft"
      );

      if (addr === "0X36" && hasEncoder && hasFeather) {
        findings.push({
          id: "i2c-0x36-clash",
          severity: "warn",
          title: "I2C 0x36 address clash — easy 1-pad fix",
          detail:
            "Feather ESP32-S3's onboard MAX17048 fuel gauge and the STEMMA QT encoder both default to 0x36. Bridge the A0 jumper on the back of the encoder breakout to move it to 0x37.",
          relatedComponentId: "stemma-encoder",
        });
      } else {
        findings.push({
          id: `i2c-clash-${addr}`,
          severity: "warn",
          title: `I2C ${addr.toLowerCase()} collision`,
          detail: `${owners.map((o) => o.shortName).join(" and ")} share ${addr.toLowerCase()}. Bridge an address jumper or add an I2C mux.`,
          relatedComponentId: owners[1]?.id,
        });
      }
    }
  }

  if (!hasI2cCollision && i2cOwners.size > 0) {
    const addrList = Array.from(i2cOwners.keys())
      .map((a) => a.toLowerCase())
      .join(", ");
    findings.push({
      id: "i2c-clean",
      severity: "ok",
      title: "I2C bus map clear",
      detail: `Zero address conflicts across active I2C devices (${addrList}).`,
    });
  }

  // 2. Magnet mount + LSM303AGR compass interference
  if (design.modules.useMagnets && design.modules.sensorIds.includes("lsm303agr")) {
    findings.push({
      id: "magnet-compass-clash",
      severity: "warn",
      title: "N52 magnets skew LSM303AGR compass",
      detail:
        "Keep N52 mounting magnets at least 30mm from the magnetometer or disable magnet mount — nearby neodymium saturates magnetic heading.",
      relatedComponentId: "lsm303agr",
    });
  }

  // 3. High-current peripherals (speaker amp, NeoPixels, micro servo, thermal printer)
  const hasSpeakerAmp = design.modules.audioId === "max98357a-speaker";
  const hasNeoPixelJewel = activeComponents.some((c) => c.id === "neopixel-jewel");
  const hasNeoPixelRing = activeComponents.some((c) => c.id === "neopixel-ring-24");
  const hasNeoPixelStick = activeComponents.some((c) => c.id === "neopixel-stick-8");
  const hasServo = activeComponents.some((c) => c.id === "micro-servo-sg90");
  const hasThermalPrinter = activeComponents.some((c) => c.id === "thermal-printer-58mm");
  const hasLoRa = activeComponents.some((c) => c.id === "lora-915-radio");

  if (hasSpeakerAmp || hasNeoPixelJewel || hasNeoPixelRing || hasNeoPixelStick || hasServo) {
    const partsList = [
      hasSpeakerAmp ? "MAX98357A speaker amp" : null,
      hasNeoPixelRing ? "NeoPixel Ring 24" : null,
      hasNeoPixelStick ? "NeoPixel Stick 8" : null,
      hasNeoPixelJewel ? "NeoPixel Jewel" : null,
      hasServo ? "SG90 servo" : null,
    ]
      .filter(Boolean)
      .join(" & ");
    findings.push({
      id: "high-current-rail",
      severity: "note",
      title: `Power ${partsList} from 5V / BAT rail`,
      detail:
        "Feed actuator, amp, and LED power directly from the 5V USB or LiPo BAT rail rather than the 3.3V regulator so current bursts never reset the MCU; cap NeoPixels at ≤50% brightness.",
      relatedComponentId: hasServo
        ? "micro-servo-sg90"
        : hasNeoPixelRing
        ? "neopixel-ring-24"
        : hasNeoPixelStick
        ? "neopixel-stick-8"
        : hasSpeakerAmp
        ? "max98357a-speaker"
        : "neopixel-jewel",
    });
  }

  if (hasThermalPrinter) {
    findings.push({
      id: "thermal-printer-power",
      severity: "note",
      title: "Thermal printhead requires 5V / 2A peak rail",
      detail:
        "The 58mm receipt head spikes to 1.5–2.0A while printing dark text — supply 5V/2A over USB-C rather than relying solely on a small LiPo cell.",
      relatedComponentId: "thermal-printer-58mm",
    });
  }

  if (hasLoRa) {
    findings.push({
      id: "lora-antenna-required",
      severity: "note",
      title: "Keep 915MHz antenna attached before transmitting",
      detail:
        "Never transmit on the RFM95W LoRa radio without its 915MHz SMA/u.FL antenna connected — an open RF output can damage the transceiver amplifier.",
      relatedComponentId: "lora-915-radio",
    });
  }

  // 4. BME680 thermal isolation
  if (design.modules.sensorIds.includes("bme680")) {
    findings.push({
      id: "bme680-thermal",
      severity: "note",
      title: "Isolate BME680 from MCU heat",
      detail:
        "Place the BME680 in a vented nose chamber away from the microcontroller and battery charger to prevent +2–4°C self-heating bias.",
      relatedComponentId: "bme680",
    });
  }

  // 5. Seeed XIAO cradle + battery divider
  if (mcuId === "xiao-esp32s3") {
    findings.push({
      id: "xiao-cradle-divider",
      severity: "note",
      title: "XIAO snap cradle & battery divider",
      detail:
        "XIAO ESP32S3 has no mounting holes; the enclosure adds a printed snap cradle and uses two 220kΩ resistors on A0 for safe LiPo voltage sensing.",
      relatedComponentId: "xiao-esp32s3",
    });
  }

  // 6. LiPo JST polarity reminder
  if (design.modules.batteryId) {
    findings.push({
      id: "lipo-polarity",
      severity: "note",
      title: "Check LiPo JST-PH polarity before first plug-in",
      detail:
        "Verify the red (+) wire aligns with the board's + mark before plugging in — generic LiPos occasionally ship with reversed JST-PH pins.",
      relatedComponentId: design.modules.batteryId,
    });
  }

  // 7. Physical enclosure fit check (form-aware for all 8 silhouettes)
  const innerW = roundCurrency(design.dimensions.width - 2 * design.dimensions.wall);
  const innerD = roundCurrency(design.dimensions.depth - 2 * design.dimensions.wall);
  const innerH = roundCurrency(design.dimensions.height - 2 * design.dimensions.wall);

  const mcu = COMPONENT_BY_ID[mcuId];
  const display = design.modules.displayId ? COMPONENT_BY_ID[design.modules.displayId] : null;
  const battery = design.modules.batteryId ? COMPONENT_BY_ID[design.modules.batteryId] : null;
  const keys = design.modules.keysId ? COMPONENT_BY_ID[design.modules.keysId] : null;
  const vl53 = activeComponents.find((c) => c.id === "vl53l0x") ?? null;

  const tightReasons: string[] = [];
  let enclosureFitOk = true;
  let enclosureFitNote = "";

  if (design.form === "lantern") {
    const pedestalDia = Math.min(design.dimensions.width, design.dimensions.depth);
    const innerDia = roundCurrency(pedestalDia - 2 * design.dimensions.wall);
    const pedestalParts = [mcu, battery].filter((c): c is CatalogComponent => Boolean(c));
    const reqDia = Math.max(
      46,
      ...pedestalParts.map((c) => Math.ceil(Math.hypot(c.dimensionsMm.w, c.dimensionsMm.d)))
    );
    const hasLightColumn = activeComponents.some((c) => c.id === "neopixel-stick-8");
    const reqHeight = hasLightColumn ? 104 : 96;

    if (design.dimensions.wall < 1.8) {
      tightReasons.push(
        `wall ${design.dimensions.wall.toFixed(1)}mm < 1.8mm min at chimney flute valleys & crown`
      );
    }
    if (innerDia < reqDia) {
      tightReasons.push(
        `pedestal inner Ø${innerDia.toFixed(1)}mm < Ø${reqDia}mm diagonal clearance for MCU/battery`
      );
    }
    if (design.dimensions.height < reqHeight) {
      tightReasons.push(
        `total height ${design.dimensions.height.toFixed(0)}mm < ${reqHeight}mm pedestal + chimney column`
      );
    }

    enclosureFitOk = tightReasons.length === 0;
    enclosureFitNote = enclosureFitOk
      ? `Cylindrical pedestal inner Ø${innerDia.toFixed(1)}mm × ${design.dimensions.height.toFixed(0)}mm fluted chimney clears Ø${reqDia}mm pedestal electronics with ${(innerDia - reqDia).toFixed(1)}mm radial margin.`
      : `Tight lantern fit: ${tightReasons.join("; ")}. Increase diameter/height or pick a smaller cell (500mAh LiPo).`;
  } else if (design.form === "gauge") {
    const dialDia = Math.min(design.dimensions.width, design.dimensions.height);
    const innerDia = roundCurrency(dialDia - 2 * design.dimensions.wall);
    const gaugeParts = [mcu, battery].filter((c): c is CatalogComponent => Boolean(c));
    const reqDia = Math.max(
      66,
      ...gaugeParts.map((c) => Math.ceil(Math.hypot(c.dimensionsMm.w, c.dimensionsMm.d)))
    );
    const minDepthForServo = hasServo ? 34 : 26;

    if (design.dimensions.wall < 1.8) {
      tightReasons.push(
        `wall ${design.dimensions.wall.toFixed(1)}mm < 1.8mm min for bezel & rear cradle`
      );
    }
    if (innerDia < reqDia) {
      tightReasons.push(
        `dial inner Ø${innerDia.toFixed(1)}mm < Ø${reqDia}mm board & battery clearance`
      );
    }
    if (design.dimensions.depth < minDepthForServo) {
      tightReasons.push(
        `case depth ${design.dimensions.depth.toFixed(0)}mm < ${minDepthForServo}mm min for SG90 rear motor relief & needle plane`
      );
    }

    enclosureFitOk = tightReasons.length === 0;
    enclosureFitNote = enclosureFitOk
      ? `Circular Ø${innerDia.toFixed(1)}mm inner housing with ${design.dimensions.depth.toFixed(0)}mm rear motor relief clears SG90 servo (29mm), faceplate, and needle travel (+${(design.dimensions.depth - minDepthForServo).toFixed(0)}mm Z margin).`
      : `Tight gauge fit: ${tightReasons.join("; ")}. Keep case depth ≥36mm so the SG90 cradle stays concealed behind the dial.`;
  } else if (design.form === "tray") {
    const dishDia = Math.min(design.dimensions.width, design.dimensions.depth);
    const innerDia = roundCurrency(dishDia - 2 * design.dimensions.wall);
    const hasRing24 = activeComponents.some((c) => c.id === "neopixel-ring-24");
    const sideBySideSpan =
      (mcu?.dimensionsMm.w ?? 21) + (battery ? battery.dimensionsMm.d : 0) + 8;
    const reqDia = Math.max(hasRing24 ? 72 : 60, Math.ceil(sideBySideSpan));

    if (design.dimensions.wall < 1.6) {
      tightReasons.push(`wall ${design.dimensions.wall.toFixed(1)}mm < 1.6mm min dish shell`);
    }
    if (innerDia < reqDia) {
      tightReasons.push(
        `dish inner Ø${innerDia.toFixed(1)}mm < Ø${reqDia}mm planar side-by-side electronics bay`
      );
    }
    if (mcuId === "m5stack-dial") {
      tightReasons.push("M5Stack Dial (32.3mm tall) exceeds shallow tray dish cavity");
    }
    if (design.dimensions.height < 14) {
      tightReasons.push(
        `tray height ${design.dimensions.height.toFixed(0)}mm < 14mm min for planar PCB & light ring`
      );
    }

    // Warn gently when a stacked tall battery is paired with a shallow dish
    if (battery && battery.dimensionsMm.h >= 7.0 && design.dimensions.height <= 20) {
      findings.push({
        id: "tray-shallow-battery",
        severity: "warn",
        title: "Shallow tray — avoid stacking tall battery under MCU",
        detail: `${battery.shortName} (${battery.dimensionsMm.h.toFixed(1)}mm thick) is tight inside a ${design.dimensions.height.toFixed(0)}mm concave dish. Lay the cell side-by-side beside the controller, swap to a 5.0mm LiPo (500mAh/1200mAh), or bump height to ≥22mm.`,
        relatedComponentId: battery.id,
      });
    } else if (battery && design.dimensions.height <= 18) {
      findings.push({
        id: "tray-planar-layout",
        severity: "note",
        title: "Planar side-by-side layout in shallow dish",
        detail: `Place ${battery.shortName} beside ${mcu?.shortName ?? "the MCU"} on a planar carrier rather than stacking underneath so the optical eye clears the 10.4mm landing deck.`,
        relatedComponentId: battery.id,
      });
    }

    enclosureFitOk = tightReasons.length === 0;
    enclosureFitNote = enclosureFitOk
      ? `Shallow Ø${innerDia.toFixed(1)}mm × ${design.dimensions.height.toFixed(0)}mm dish clears planar side-by-side layout (Ø${reqDia}mm needed) and central optical eye.`
      : `Tight tray fit: ${tightReasons.join("; ")}. Increase dish diameter/height or use XIAO ESP32S3 + 500mAh LiPo.`;
  } else if (design.form === "wand") {
    const innerLen = innerW;
    const innerGrip = innerD;
    const innerThickness = innerH;
    const opticalLen = vl53 || activeComponents.some((c) => c.meshPartId === "optics") ? 22 : 12;
    const reqLen = Math.ceil(
      (mcu?.dimensionsMm.w ?? 50.8) + (battery ? battery.dimensionsMm.w : 0) + opticalLen + 8
    );
    const partNarrowAxes = [mcu, battery]
      .filter((c): c is CatalogComponent => Boolean(c))
      .map((c) => Math.min(c.dimensionsMm.w, c.dimensionsMm.d));
    const reqGrip = Math.max(
      vl53 ? 26.5 : 22,
      ...partNarrowAxes
    );
    const reqThickness = vl53 ? 19.0 : 16.0;

    if (design.dimensions.wall < 1.6) {
      tightReasons.push(`wall ${design.dimensions.wall.toFixed(1)}mm < 1.6mm min wand shell`);
    }
    if (innerLen < reqLen) {
      tightReasons.push(
        `inner length ${innerLen.toFixed(1)}mm < ${reqLen}mm longitudinal MCU + battery + nose stack`
      );
    }
    if (innerGrip < reqGrip) {
      tightReasons.push(
        `inner grip width ${innerGrip.toFixed(1)}mm < ${reqGrip.toFixed(1)}mm (${vl53 ? "VL53L0X optical head & " : ""}internal bay clearance)`
      );
    }
    if (innerThickness < reqThickness) {
      tightReasons.push(
        `inner height ${innerThickness.toFixed(1)}mm < ${reqThickness.toFixed(1)}mm (${vl53 ? "VL53L0X nose aperture" : "board stack"})`
      );
    }

    enclosureFitOk = tightReasons.length === 0;
    enclosureFitNote = enclosureFitOk
      ? `Longitudinal ${innerLen.toFixed(1)} × ${innerGrip.toFixed(1)} × ${innerThickness.toFixed(1)}mm cavity clears end-to-end PCB/battery stack${vl53 ? " and VL53L0X 25.5×17.8mm optical head" : ""} (+${(innerLen - reqLen).toFixed(0)}mm length margin).`
      : `Tight wand fit: ${tightReasons.join("; ")}. Widen grip/length or switch to 500mAh LiPo (29mm wide).`;
  } else {
    const coreParts = [
      mcu,
      display && display.id !== "thermal-printer-58mm" ? display : null,
      battery,
      keys,
    ].filter((c): c is CatalogComponent => Boolean(c));

    const reqW = Math.max(
      40,
      ...coreParts.map((c) => c.dimensionsMm.w)
    );
    const reqD = Math.max(
      36,
      ...coreParts.map((c) => c.dimensionsMm.d)
    );

    let reqH: number;
    if (mcuId === "m5stack-dial") {
      // M5Stack Dial bezel mounts flush into top wall, internal body needs ~26mm cavity
      reqH = 26;
    } else {
      const pcbPlusDisplayH =
        (mcu?.dimensionsMm.h ?? 7) +
        (display && display.id !== "thermal-printer-58mm"
          ? Math.min(display.dimensionsMm.h, 6.5)
          : 0);
      const batH = battery ? battery.dimensionsMm.h : 0;
      const encoderBodyH = design.modules.encoderId ? 11.5 : 0;
      const wiringClearance = isCustomPcb ? 2.5 : 4.0;
      // In wide enclosures (tile), display sits flush in front bezel and LiPo sits beside the MCU
      const stackH =
        design.form === "tile" && innerW >= 95
          ? Math.max(pcbPlusDisplayH, batH + 2.5) + 1.5
          : Math.max(pcbPlusDisplayH, batH + (mcu?.dimensionsMm.h ?? 7), encoderBodyH) + wiringClearance;
      reqH = Math.round(stackH * 10) / 10;
    }

    if (design.dimensions.wall < 1.8) {
      tightReasons.push(`wall ${design.dimensions.wall.toFixed(1)}mm < 1.8mm min for M2.5 inserts`);
    }
    if (innerW < reqW) {
      tightReasons.push(`inner width ${innerW.toFixed(1)}mm < ${reqW.toFixed(1)}mm part footprint`);
    }
    if (innerD < reqD) {
      tightReasons.push(`inner depth ${innerD.toFixed(1)}mm < ${reqD.toFixed(1)}mm part footprint`);
    }
    if (innerH < reqH) {
      tightReasons.push(`inner height ${innerH.toFixed(1)}mm < ${reqH.toFixed(1)}mm component stack`);
    }

    enclosureFitOk = tightReasons.length === 0;
    enclosureFitNote = enclosureFitOk
      ? `Internal cavity ${innerW.toFixed(1)} × ${innerD.toFixed(1)} × ${innerH.toFixed(1)}mm clears the ${reqW.toFixed(0)} × ${reqD.toFixed(0)} × ${reqH.toFixed(1)}mm stack with ${(innerH - reqH).toFixed(1)}mm Z headroom.`
      : `Tight enclosure fit: ${tightReasons.join("; ")}. Bump shell dimensions or switch to Custom PCB mode.`;
  }

  findings.push({
    id: "enclosure-fit",
    severity: enclosureFitOk ? "ok" : "warn",
    title: enclosureFitOk ? "Enclosure cavity clears hardware stack" : "Enclosure stack clearance tight",
    detail: enclosureFitNote,
  });

  const vendorGroupsFewest = buildVendorGroups(lines, true);
  const vendorGroupsLowest = buildVendorGroups(lines, false);
  const wiring = buildWiring(design, activeComponents);

  return {
    lines,
    totalPartsUsd,
    activeTotalUsd,
    totalSolderJoints,
    readinessTier,
    readinessLabel,
    buildTimeHours,
    findings,
    enclosureFitOk,
    enclosureFitNote,
    vendorGroupsFewest,
    vendorGroupsLowest,
    wiring,
    customPcb,
  };
}

function escapeCsvField(value: string): string {
  if (value.includes(",") || value.includes("\"") || value.includes("\n")) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }
  return value;
}

export function generateBomCsv(analysis: BomAnalysis, design: DeviceDesign): string {
  const header = [
    "Design",
    "Category",
    "Part Name",
    "Qty",
    "Unit USD",
    "Line USD",
    "Vendor",
    "Vendor SKU",
    "DigiKey PN",
    "Bus",
    "Solder Joints",
    "Owned",
    "URL",
  ].join(",");

  const rows = analysis.lines.map((line) => {
    const c = line.component;
    return [
      `${design.code} ${design.name}`,
      c.category,
      c.name,
      String(line.quantity),
      c.priceUsd.toFixed(2),
      line.lineTotalUsd.toFixed(2),
      VENDOR_NAMES[c.vendor],
      c.vendorSku,
      c.digikeyPn ?? "",
      c.bus,
      String(c.solderJoints * line.quantity),
      line.owned ? "YES" : "NO",
      c.url,
    ]
      .map(escapeCsvField)
      .join(",");
  });

  return [header, ...rows].join("\n");
}

export function generateFirmwareForDesign(design: DeviceDesign): string {
  const mcu = COMPONENT_BY_ID[design.modules.computeId];
  const isM5Dial = design.modules.computeId === "m5stack-dial";
  const isXiao = design.modules.computeId === "xiao-esp32s3";
  const hasFeatherFuelGauge =
    design.modules.computeId === "feather-esp32s3" ||
    design.modules.computeId === "feather-esp32s3-tft";
  const hasStemmaEncoder = design.modules.encoderId === "stemma-encoder";
  const encoderAddr = hasFeatherFuelGauge ? "0x37" : "0x36";

  if (isM5Dial) {
    const hasCompass = design.modules.sensorIds.includes("lsm303agr");
    return `#include <M5Dial.h>
${hasCompass ? "#include <Adafruit_LSM303AGR_Mag.h>\nAdafruit_LSM303AGR_Mag_Unified mag(12345);\n" : ""}
// ${design.code} ${design.name} — M5Stack Dial Firmware
long lastEnc = 0;

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, true);
  ${hasCompass ? "mag.begin();" : ""}
  M5Dial.Display.setTextDatum(middle_center);
  M5Dial.Display.drawString("${design.display.headline}", 120, 108);
}

void loop() {
  M5Dial.update();
  long pos = M5Dial.Encoder.read();
  if (pos != lastEnc) {
    lastEnc = pos;
    M5Dial.Speaker.tone(2400, 18);
    M5Dial.Display.fillScreen(BLACK);
    M5Dial.Display.drawString("${design.display.headline}", 120, 96);
    M5Dial.Display.drawString("STEP " + String(pos), 120, 132);
  }
  delay(20);
}`;
  }

  if (isXiao && design.display.tech === "eink") {
    return `#include <WiFi.h>
#include <GxEPD2_BW.h>

// ${design.code} ${design.name} — XIAO ESP32S3 Deep-Sleep e-Paper
constexpr uint64_t REFRESH_US = 30ULL * 60ULL * 1000000ULL;

float readBatteryVolts() {
  // 2x 220kOhm voltage divider into A0
  return (analogReadMilliVolts(A0) * 2.0f) / 1000.0f;
}

void setup() {
  Serial.begin(115200);
  // Render "${design.display.headline}" / "${design.display.subline}" to panel
  float vbat = readBatteryVolts();
  Serial.printf("${design.code} sync ok | VBAT=%.2fV\\n", vbat);
  esp_sleep_enable_timer_wakeup(REFRESH_US);
  esp_deep_sleep_start();
}

void loop() {}`;
  }

  const imports = ["import board", "import time"];
  const initLines: string[] = [];
  const loopLines: string[] = [];

  const needsI2c =
    hasStemmaEncoder ||
    design.modules.displayId === "oled-13" ||
    design.modules.displayId === "oled-091" ||
    design.modules.audioId === "drv2605l-haptic" ||
    design.modules.sensorIds.some((id) =>
      [
        "bme680",
        "vl53l0x",
        "lsm303agr",
        "mlx90614-ir-temp",
        "tcs34725-color",
        "mpu6050-imu",
      ].includes(id)
    );

  if (needsI2c) {
    initLines.push("i2c = board.STEMMA_I2C() if hasattr(board, 'STEMMA_I2C') else board.I2C()");
  }

  if (hasStemmaEncoder) {
    imports.push("from adafruit_seesaw import seesaw, rotaryio");
    initLines.push(
      `enc_ss = seesaw.Seesaw(i2c, addr=${encoderAddr})${
        hasFeatherFuelGauge ? "  # Bridge A0 jumper -> 0x37" : ""
      }`
    );
    initLines.push("encoder = rotaryio.IncrementalEncoder(enc_ss)");
    initLines.push("last_step = encoder.position");
    loopLines.push("    step = encoder.position");
    loopLines.push("    if step != last_step:");
    loopLines.push("        last_step = step");
    loopLines.push(`        print("${design.code} detent ->", step)`);
  } else if (design.modules.encoderId === "bourns-pec11r") {
    imports.push("import rotaryio");
    initLines.push("encoder = rotaryio.IncrementalEncoder(board.D5, board.D6)");
    initLines.push("last_step = encoder.position");
    loopLines.push("    if encoder.position != last_step:");
    loopLines.push("        last_step = encoder.position");
    loopLines.push(`        print("${design.code} detent ->", last_step)`);
  }

  if (design.modules.keysId === "kailh-choc-keys" && design.controls.keyCount > 0) {
    imports.push("import keypad");
    const pins =
      design.controls.keyCount >= 4
        ? "(board.D5, board.D6, board.D9, board.D13)"
        : "(board.D5, board.D6, board.D9)";
    initLines.push(`keys = keypad.Keys(${pins}, value_when_pressed=False)`);
    initLines.push(`LABELS = ${JSON.stringify(design.controls.keyLabels)}`);
    loopLines.push("    ev = keys.events.get()");
    loopLines.push("    if ev and ev.pressed:");
    loopLines.push('        print("KEY:", LABELS[ev.key_number % len(LABELS)])');
  }

  if (design.modules.sensorIds.includes("bme680")) {
    imports.push("import adafruit_bme680");
    initLines.push("bme = adafruit_bme680.Adafruit_BME680_I2C(i2c)");
    loopLines.push('    # print(f"TEMP {bme.temperature:.1f}C | RH {bme.relative_humidity:.0f}%")');
  }

  if (design.modules.sensorIds.includes("vl53l0x")) {
    imports.push("import adafruit_vl53l0x");
    initLines.push("tof = adafruit_vl53l0x.VL53L0X(i2c)");
    loopLines.push('    # print(f"LASER {tof.range} mm")');
  }

  if (design.modules.sensorIds.includes("mlx90614-ir-temp")) {
    imports.push("import adafruit_mlx90614");
    initLines.push("ir_temp = adafruit_mlx90614.MLX90614(i2c)");
    loopLines.push('    # print(f"OBJECT {ir_temp.object_temperature:.1f}C")');
  }

  if (design.modules.sensorIds.includes("tcs34725-color")) {
    imports.push("import adafruit_tcs34725");
    initLines.push("color = adafruit_tcs34725.TCS34725(i2c)");
    loopLines.push('    # print("RGB:", color.color_rgb_bytes)');
  }

  if (design.modules.sensorIds.includes("mpu6050-imu")) {
    imports.push("from adafruit_lsm6ds.lsm6ds3trc import LSM6DS3TRC");
    initLines.push("imu = LSM6DS3TRC(i2c)");
    loopLines.push('    # print("ACCEL:", imu.acceleration)');
  }

  if (design.modules.audioId === "drv2605l-haptic") {
    imports.push("import adafruit_drv2605");
    initLines.push("haptic = adafruit_drv2605.DRV2605(i2c)");
  }

  if (design.form === "gauge" || design.features?.hasServoNeedle || design.modules.sensorIds.includes("micro-servo-sg90")) {
    imports.push("import pwmio");
    imports.push("from adafruit_motor import servo");
    initLines.push("pwm = pwmio.PWMOut(board.D9, duty_cycle=2**15, frequency=50)");
    initLines.push("needle = servo.Servo(pwm, min_pulse=500, max_pulse=2400)");
    loopLines.push("    # needle.angle = 90  # Calibrated center position");
  }

  if (design.modules.sensorIds.includes("neopixel-ring-24")) {
    imports.push("import neopixel");
    initLines.push("ring = neopixel.NeoPixel(board.D11, 24, bpp=4, brightness=0.35)  # RGBW <= 45%");
  } else if (design.modules.sensorIds.includes("neopixel-stick-8")) {
    imports.push("import neopixel");
    initLines.push("column = neopixel.NeoPixel(board.D11, 8, bpp=4, brightness=0.4)  # RGBW <= 50%");
  } else if (design.modules.sensorIds.includes("neopixel-jewel")) {
    imports.push("import neopixel");
    initLines.push("jewel = neopixel.NeoPixel(board.D11, 7, brightness=0.4)  # Cap <= 50%");
  }

  if (loopLines.length === 0) {
    loopLines.push(`    # Active display: ${design.display.headline} (${design.display.subline})`);
  }

  return `# ${design.code} ${design.name} — ${mcu?.shortName ?? "ESP32-S3"} (CircuitPython 9)
${imports.join("\n")}

${initLines.join("\n")}

while True:
${loopLines.join("\n")}
    time.sleep(0.03)`;
}
