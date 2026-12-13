import { COMPONENT_BY_ID } from "@/data/components";
import type {
  BomAnalysis,
  BuildStageId,
  CatalogComponent,
  DeviceDesign,
} from "@/types/hardware";

export interface StageSummary {
  id: BuildStageId;
  stepNumber: 1 | 2 | 3;
  label: string;
  shortLabel: string;
  tagline: string;
  timeEstimate: string;
  partsUsd: number;
  partCount: number;
  needsPrinter: boolean;
  needsSoldering: boolean;
}

export interface PrototypePlan {
  stages: Record<BuildStageId, StageSummary>;
  stage1ComponentIds: string[];
  stage1SlotIds: string[];
  deferredItems: string[];
  worthPrintingChecks: string[];
  benchSteps: string[];
}

const DEFERRED_SLOT_PATTERN =
  /\b(battery|lipo|cell|magnets?|n52|inserts?|screws?|foot|feet|case|enclosure)\b/i;

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isStage1Component(comp: CatalogComponent): boolean {
  if (comp.id === "stemma-cables") return true;
  if (comp.category === "power" || comp.category === "mechanical") return false;
  if (
    comp.meshPartId === "battery" ||
    comp.meshPartId === "inserts" ||
    comp.meshPartId === "magnets" ||
    comp.meshPartId === "switch"
  ) {
    return false;
  }
  return true;
}

export function isStage1Slot(
  slot: { slotId: string; role: string; query: string; meshPartId?: string },
  _design: DeviceDesign,
): boolean {
  if (
    slot.meshPartId === "battery" ||
    slot.meshPartId === "inserts" ||
    slot.meshPartId === "magnets" ||
    slot.meshPartId === "switch"
  ) {
    return false;
  }
  if (DEFERRED_SLOT_PATTERN.test(`${slot.role} ${slot.query}`)) {
    return false;
  }
  return true;
}

function isAbsorbedByCustomPcb(comp: CatalogComponent, design: DeviceDesign): boolean {
  const mcuId = design.modules.computeId;
  if (comp.id === mcuId && mcuId !== "m5stack-dial") return true;
  if (comp.id === "stemma-encoder") return true;
  if (comp.id === "drv2605l-haptic") return true;
  if (comp.id === "slide-switch") return true;
  if (comp.id === "stemma-cables") return true;
  if (
    comp.category === "sensors" &&
    comp.id !== "ntag215-pack" &&
    comp.id !== "micro-servo-sg90" &&
    comp.id !== "thermal-printer-58mm"
  ) {
    return true;
  }
  return false;
}

function parseLeadingUsd(rangeText: string, fallback: number): number {
  const match = rangeText.match(/\$(\d+(?:\.\d+)?)/);
  if (!match) return fallback;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatBreakoutTime(totalJoints: number): string {
  if (totalJoints === 0) return "0.5–1 hr";
  if (totalJoints <= 20) return "1.5–2.5 hrs";
  return "2.5–4 hrs";
}

function synthesizeWorthPrintingChecks(
  design: DeviceDesign,
  stage1Components: CatalogComponent[],
): string[] {
  const mcu =
    COMPONENT_BY_ID[design.modules.computeId]?.shortName ?? "controller";
  const hasServo =
    design.features?.hasServoNeedle ||
    stage1Components.some((c) => c.id === "micro-servo-sg90");
  const hasPrinter =
    design.features?.hasThermalPaperSlot ||
    stage1Components.some((c) => c.id === "thermal-printer-58mm");
  const hasRadar = stage1Components.some((c) => c.id === "mmwave-24ghz-radar");
  const hasLoRa =
    design.features?.hasAntenna ||
    stage1Components.some((c) => c.id === "lora-915-radio");
  const hasColor = stage1Components.some((c) => c.id === "tcs34725-color");
  const hasIrTemp = stage1Components.some((c) => c.id === "mlx90614-ir-temp");
  const hasNfc =
    design.features?.hasNfcLandingPad ||
    stage1Components.some((c) => c.id === "ntag215-pack");
  const hasSpeaker = design.modules.audioId === "max98357a-speaker";
  const hasLights = stage1Components.some((c) =>
    ["neopixel-ring-24", "neopixel-stick-8", "neopixel-jewel"].includes(c.id),
  );
  const printSpec = `${design.printGramsEst}g of ${design.printFilament} (~${design.printHoursEst.toFixed(1)}h)`;

  let check1: string;
  if (hasServo || design.form === "gauge") {
    check1 = `Tape a cut-out paper arrow onto the SG90 servo horn and power the ${mcu} over USB-C — verify every station reads cleanly from across the room and rests silent after detaching PWM.`;
  } else if (hasPrinter) {
    check1 = `Wire the 58mm thermal printer to 5V/2A + ${mcu} TX and print 3 bare test slips on your desk to verify crisp dark text and comfortable tear angle.`;
  } else if (hasIrTemp || design.form === "tray") {
    check1 = `Balance your daily mug over the bare IR temperature eye on two pencils over USB-C — log the exact underside reading when the drink tastes right to you.`;
  } else if (hasColor || design.form === "wand") {
    check1 = `Rubber-band the ${mcu} and nose sensor onto a wooden ruler over USB-C — test against 5 real surfaces and verify a paper/tape shroud blocks room glare.`;
  } else if (hasNfc) {
    check1 = `Stick NTAG215 tags under 3 coasters or cardboard squares and confirm reliable reads through 3mm of material over USB-C before printing the dock.`;
  } else if (hasRadar) {
    check1 = `Tape the bare ${mcu} and 24GHz mmWave radar to your wall with painter's tape for an evening to tune range gates without false triggers.`;
  } else if (hasLoRa) {
    check1 = `Attach the 915MHz antenna before powering on, then walk 3–4 blocks apart on USB battery packs to verify clean off-grid packet pings.`;
  } else if (design.form === "lantern") {
    check1 = `Stand the bare ${mcu} and warm LED strip inside a frosted water glass or rolled parchment paper over USB-C to verify the glow feels inviting in a dim room.`;
  } else if (design.display.enabled) {
    check1 = `Snap the ${mcu} and display together over USB-C and prop them on your desk at viewing angle to confirm text legibility and refresh speed.`;
  } else {
    check1 = `Plug the ${mcu} and core sensor/output together over laptop USB-C and trigger ${design.name}'s main interaction 10 times to confirm responsiveness.`;
  }

  let check2: string;
  if (hasSpeaker) {
    check2 = `Listen to the MAX98357A speaker at normal room distance to confirm pleasant volume, zero buzz, and responsive controls before enclosing it.`;
  } else if (hasLights) {
    check2 = `Hold parchment paper or frosted plastic over the NeoPixels at 35–45% brightness to pick a calm glow level without harsh LED hotspots.`;
  } else if (design.controls.hasEncoder || design.controls.keyCount > 0) {
    check2 = `Test the physical knob detents or switch spacing bare on the desk to make sure the one-handed feel is effortless without looking.`;
  } else if (design.display.enabled) {
    check2 = `Check screen readability in both bright window light and evening dimness before locking in the faceplate cutout.`;
  } else {
    check2 = `Confirm the idle power state and wake gesture feel completely natural when you reach for ${design.name} without thinking.`;
  }

  const check3 = `Live with the bare USB-C stack in its real spot (${design.form === "field" ? "a test walk" : "your desk, counter, or bedside"}) for a day — only print ${printSpec} once you actually miss it when unplugged.`;

  return [check1, check2, check3];
}

function buildBenchSteps(
  design: DeviceDesign,
  analysis: BomAnalysis,
  stage1Components: CatalogComponent[],
): string[] {
  const mcu =
    COMPONENT_BY_ID[design.modules.computeId] ??
    stage1Components.find((c) => c.category === "compute");
  const mcuName = mcu?.shortName ?? "microcontroller";

  const peripherals = stage1Components.filter(
    (c) =>
      c.category !== "compute" &&
      c.id !== "stemma-cables" &&
      c.id !== "machined-knob" &&
      c.id !== "tactile-keycaps",
  );
  const peripheralNames = peripherals.slice(0, 3).map((c) => c.shortName);
  const peripheralSummary =
    peripheralNames.length > 0
      ? peripheralNames.join(" + ")
      : "core sensor & output";

  const hasStemma = peripherals.some((c) => c.bus.includes("STEMMA QT"));
  const hasFeatherWing = stage1Components.some((c) =>
    c.bus.includes("FeatherWing"),
  );
  const hasPrinter = stage1Components.some(
    (c) => c.id === "thermal-printer-58mm",
  );
  const hasLoRa = stage1Components.some((c) => c.id === "lora-915-radio");
  const hasI2cClash = analysis.findings.some((f) => f.id === "i2c-0x36-clash");

  const connectPhrase = hasFeatherWing && hasStemma
    ? "stack the FeatherWing directly and daisy-chain the rest with a STEMMA QT cable"
    : hasStemma
    ? "snap them together with a STEMMA QT cable (plus 3 jumper wires for any non-I2C part)"
    : "link them with 3–4 jumper wires on your desk";

  const hasBattery = Boolean(design.modules.batteryId);
  const powerNote = hasPrinter
    ? "a 5V/2A USB-C adapter for the printhead + laptop USB-C for the board"
    : hasBattery
    ? "laptop USB-C (leave the battery in the drawer for Stage 2)"
    : "laptop USB-C";

  const step1 = `Plug ${mcuName} into ${powerNote} and connect ${peripheralSummary} — ${connectPhrase}.${hasLoRa ? " Screw on the 915MHz antenna before applying power." : ""}`;

  const stackLower = design.firmwareStack.toLowerCase();
  const runtimeLabel = stackLower.includes("circuitpython")
    ? "CircuitPython starter script"
    : stackLower.includes("esphome")
    ? "ESPHome / Arduino sketch"
    : stackLower.includes("arduino")
    ? "Arduino starter sketch"
    : "starter firmware";

  const clashNote = hasI2cClash
    ? " (bridge A0 on the STEMMA encoder so it shifts to 0x37)"
    : "";

  const step2 = `Flash the ${runtimeLabel} from the Wiring tab${clashNote} and watch the serial console to confirm every sensor and output responds cleanly.`;

  const stage2CommitLabel = hasBattery
    ? `${design.printHoursEst.toFixed(1)}h / ${design.printGramsEst}g ${design.printFilament} print + battery`
    : `${design.printHoursEst.toFixed(1)}h / ${design.printGramsEst}g ${design.printFilament} print`;

  const step3 = `Use ${design.name} bare on your desk for 15 minutes to prove the core ritual actually delights you — only commit to Stage 2 (${stage2CommitLabel}) once it passes.`;

  return [step1, step2, step3];
}

export function buildPrototypePlan(
  design: DeviceDesign,
  analysis: BomAnalysis,
): PrototypePlan {
  const stage1Lines = analysis.lines.filter((line) =>
    isStage1Component(line.component),
  );
  const stage2OnlyLines = analysis.lines.filter(
    (line) => !isStage1Component(line.component),
  );

  const stage1ComponentIds = stage1Lines.map((line) => line.component.id);
  const stage1Components = stage1Lines.map((line) => line.component);
  const stage1Usd = roundCurrency(
    stage1Lines.reduce((sum, line) => sum + line.lineTotalUsd, 0),
  );
  const stage1Joints = stage1Lines.reduce(
    (sum, line) => sum + line.component.solderJoints * line.quantity,
    0,
  );

  const stage2Joints = analysis.lines.reduce(
    (sum, line) => sum + line.component.solderJoints * line.quantity,
    0,
  );

  const stage3ExternalLines = analysis.lines.filter(
    (line) => !isAbsorbedByCustomPcb(line.component, design),
  );
  const stage3ExternalUsd = stage3ExternalLines.reduce(
    (sum, line) => sum + line.lineTotalUsd,
    0,
  );
  const pcbaRunUsd = parseLeadingUsd(analysis.customPcb.assembled5Usd, 55);
  const stage3Usd = roundCurrency(stage3ExternalUsd + pcbaRunUsd);
  const stage3PartCount = stage3ExternalLines.length + 1;

  const stage1SlotIds = (design.productBrief?.shoppingSlots ?? [])
    .filter((slot) => isStage1Slot(slot, design))
    .map((slot) => slot.slotId);

  const deferredItems: string[] = [
    ...stage2OnlyLines.map((line) =>
      line.quantity > 1
        ? `${line.quantity}× ${line.component.shortName}`
        : line.component.shortName,
    ),
    `3D-printed enclosure (${design.printGramsEst}g ${design.printFilament})`,
  ];

  const worthPrintingChecks =
    design.stage1Tests && design.stage1Tests.length > 0
      ? [...design.stage1Tests]
      : synthesizeWorthPrintingChecks(design, stage1Components);

  const benchSteps = buildBenchSteps(design, analysis, stage1Components);

  const stages: Record<BuildStageId, StageSummary> = {
    "desk-proof": {
      id: "desk-proof",
      stepNumber: 1,
      label: "Bare-Desk Proof",
      shortLabel: "Desk Proof",
      tagline:
        "Snap core commodity parts together over USB-C. Prove the ritual feels great before printing a single gram.",
      timeEstimate: "15–30 min · USB-C desk test",
      partsUsd: stage1Usd,
      partCount: stage1Lines.length,
      needsPrinter: false,
      needsSoldering: stage1Joints > 0,
    },
    "printed-shell": {
      id: "printed-shell",
      stepNumber: 2,
      label: "3D-Printed Shell",
      shortLabel: "Printed Shell",
      tagline:
        "100% of your Stage 1 parts drop straight into the 3D-printed shell with battery & brass inserts.",
      timeEstimate:
        design.buildMode === "breakouts"
          ? analysis.buildTimeHours
          : formatBreakoutTime(stage2Joints),
      partsUsd: analysis.totalPartsUsd,
      partCount: analysis.lines.length,
      needsPrinter: true,
      needsSoldering: stage2Joints > 0,
    },
    "custom-pcb": {
      id: "custom-pcb",
      stepNumber: 3,
      label: "Custom Thin PCB",
      shortLabel: "Custom PCB",
      tagline: `Merge breakouts onto one thin board (${analysis.customPcb.enclosureHeightSavingsMm}mm slimmer) once you love using it.`,
      timeEstimate: analysis.customPcb.leadTimeDays,
      partsUsd: stage3Usd,
      partCount: stage3PartCount,
      needsPrinter: true,
      needsSoldering: analysis.customPcb.manualJointsRemaining > 0,
    },
  };

  return {
    stages,
    stage1ComponentIds,
    stage1SlotIds,
    deferredItems,
    worthPrintingChecks,
    benchSteps,
  };
}
