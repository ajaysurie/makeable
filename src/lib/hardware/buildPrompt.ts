import type { BomAnalysis, BuildStageId, DeviceDesign } from "@/types/hardware";
import { buildPrototypePlan } from "@/lib/hardware/prototypeStages";
import { COMPONENT_BY_ID } from "@/data/components";

/**
 * Generates a ready-to-paste Markdown Build Brief prompt for Claude Code, Codex,
 * Cursor, Antigravity, or ChatGPT. Instead of pretending to emit finished firmware,
 * Makeable hands the builder's coding agent the exact parts, wiring, ritual, and
 * Stage 1 bench tests so they can iterate live over USB-C once parts arrive.
 */
export function generateBuildBriefPrompt(
  design: DeviceDesign,
  analysis: BomAnalysis,
  stage: BuildStageId = "desk-proof",
): string {
  const plan = buildPrototypePlan(design, analysis);
  const stage1Set = new Set(plan.stage1ComponentIds);
  const activeLines =
    stage === "desk-proof"
      ? analysis.lines.filter((l) => stage1Set.has(l.component.id))
      : stage === "custom-pcb"
        ? analysis.lines.filter((l) => !l.customPcbReplaced)
        : analysis.lines;

  const mcu = COMPONENT_BY_ID[design.modules.computeId];
  const stageTitle =
    stage === "desk-proof"
      ? "Stage 1: Bare Desk Proof (USB-C only, zero 3D printing yet)"
      : stage === "custom-pcb"
        ? "Stage 3: Custom PCB Slim Build"
        : "Stage 2: Full Enclosed 3D-Printed Build";

  const partsBullets = activeLines
    .map((line) => {
      const c = line.component;
      const addr = c.i2cAddresses?.length ? ` · I2C ${c.i2cAddresses.join("/")}` : "";
      return `- ${line.quantity}× **${c.name}** (${c.bus}${addr}) — ~$${line.lineTotalUsd.toFixed(2)}`;
    })
    .join("\n");

  const wiringBullets = analysis.wiring
    .map((w) => `- ${w.from} → ${w.to} (${w.signal} · ${w.bus})`)
    .join("\n");

  const testBullets = plan.worthPrintingChecks
    .map((check, i) => `${i + 1}. ${check}`)
    .join("\n");

  const limitsBullets =
    design.honestLimits.length > 0
      ? design.honestLimits.map((l) => `- ${l}`).join("\n")
      : "- Verify power draw and sensor placement on the desk before printing the shell.";

  const ritual =
    design.productBrief?.ritual ?? design.galleryHook ?? design.tagline;

  return [
    `# Build Brief: ${design.name}${design.literalTitle ? ` — ${design.literalTitle}` : ""}`,
    ``,
    `I'm building **${design.name}** from Makeable (${stageTitle}).`,
    `Help me wire these exact parts on my desk over USB-C, write working firmware for the physical ritual below, and debug live with me over serial before I print the enclosure.`,
    ``,
    `## What it should do (the physical ritual)`,
    ritual,
    ``,
    `## Parts on my desk (${activeLines.length} items · ~$${Math.round(activeLines.reduce((s, l) => s + l.lineTotalUsd, 0))} est.)`,
    partsBullets,
    ``,
    `## Expected wiring & buses`,
    wiringBullets || `- Primary board: ${mcu?.name ?? design.modules.computeId}`,
    ``,
    `## Stage 1 desk checks (before 3D printing)`,
    testBullets,
    ``,
    `## Physical constraints & gotchas`,
    limitsBullets,
    ``,
    `## Target enclosure (Stage 2, after desk proof passes)`,
    `- Silhouette: ${design.form} (${design.dimensions.width} × ${design.dimensions.depth} × ${design.dimensions.height} mm, ${design.dimensions.wall}mm wall, ${design.printFilament})`,
    `- Suggested stack: ${design.firmwareStack}`,
    ``,
    `---`,
    `Start by confirming the exact pin connections for **${mcu?.shortName ?? "my microcontroller"}** and giving me a minimal step-1 test script to verify each sensor/output responds over USB serial, then build the full ritual loop.`,
  ].join("\n");
}
