import assert from "node:assert/strict";
import { STARTER_PRESETS } from "../src/data/presets";
import { analyzeBom } from "../src/lib/hardware/bomEngine";
import { buildPrototypePlan } from "../src/lib/hardware/prototypeStages";
import {
  applyTwistMutation,
  getSuggestedCrossbreedPartner,
  TWIST_MUTATIONS,
} from "../src/lib/hardware/twistEngine";
import { buildNonBoxAssembly, isNonBoxForm } from "../src/lib/cad/nonBoxGeometry";
import { runFdmPhysicsLint } from "../src/lib/cad/fdmLinter";
import { getModelChain } from "../src/lib/llm/frontierClient";
import {
  checkServerAiRateLimit,
  resetInMemoryRateLimitForTests,
} from "../src/lib/llm/rateLimit";

async function main() {
  // 1. All 8 real-world flagship presets: valid BOM, Stage 1 <= Stage 2, and enclosure fit
  assert.equal(STARTER_PRESETS.length, 8, "Expected 8 flagship starter presets");
  for (const preset of STARTER_PRESETS) {
    assert.ok(preset.literalTitle && preset.literalTitle.length > 3, `Missing literalTitle on ${preset.id}`);
    const analysis = analyzeBom(preset);
    assert.ok(analysis.totalPartsUsd > 0, `BOM total must be > 0 for ${preset.id}`);
    assert.ok(analysis.enclosureFitOk, `Enclosure fit failed for ${preset.id}: ${analysis.enclosureFitNote}`);

    const plan = buildPrototypePlan(preset, analysis);
    assert.ok(plan.stages["desk-proof"].partsUsd > 0, `Stage 1 total missing for ${preset.id}`);
    assert.ok(
      plan.stages["desk-proof"].partsUsd <= plan.stages["printed-shell"].partsUsd,
      `Stage 1 ($${plan.stages["desk-proof"].partsUsd}) should be <= Stage 2 ($${plan.stages["printed-shell"].partsUsd}) for ${preset.id}`
    );
    assert.ok(plan.worthPrintingChecks.length >= 3, `Expected >= 3 Stage 1 checks for ${preset.id}`);
  }

  // 2. All 4 non-box procedural CAD assemblies (lantern, gauge, wand + synthetic tray) pass watertight 2-manifold & FDM lint
  const syntheticTray = {
    ...STARTER_PRESETS[0],
    id: "synthetic-tray-check",
    form: "tray" as const,
    dimensions: { width: 108, depth: 108, height: 18, radius: 54, wall: 2.2 },
    features: { hasThermalRing: true, dishDepthMm: 4 },
  };
  const nonBoxChecks = [
    ...STARTER_PRESETS.filter((p) => isNonBoxForm(p.form)),
    syntheticTray,
  ];
  assert.equal(nonBoxChecks.length, 4, "Expected all 4 non-box CAD shells verified");
  for (const preset of nonBoxChecks) {
    const asm = buildNonBoxAssembly(preset);
    assert.ok(asm.bottom.getAttribute("position").count > 100, `Empty bottom mesh on ${preset.id}`);
    assert.ok(asm.top.getAttribute("position").count > 100, `Empty top mesh on ${preset.id}`);
    const lint = runFdmPhysicsLint(preset, "bambu-p2s");
    const watertight = lint.checks.find((c) => c.id === "mesh");
    assert.equal(watertight?.status, "pass", `Watertight check failed on ${preset.id}: ${watertight?.detail}`);
    const envelope = lint.checks.find((c) => c.id === "build_volume");
    assert.equal(envelope?.status, "pass", `Bed envelope failed on ${preset.id}: ${envelope?.detail}`);
    asm.bottom.dispose();
    asm.top.dispose();
  }

  // 3. All 40 (8 presets x 5 twists) produce immutable valid designs
  for (const preset of STARTER_PRESETS) {
    for (const mut of TWIST_MUTATIONS) {
      const partner =
        mut.id === "crossbreed"
          ? getSuggestedCrossbreedPartner(preset, STARTER_PRESETS, 0)
          : undefined;
      const res = applyTwistMutation(preset, mut.id, partner);
      assert.notEqual(res.design, preset, "Twist must never mutate source preset");
      assert.ok(res.summary.length > 5, `Empty summary for ${preset.id}/${mut.id}`);
    }
  }

  // 4. Frontier model chains & server rate limiter
  assert.deepEqual(getModelChain("gateway"), [
    "google/gemini-4-hydrogen",
    "google/gemini-3.8-flash",
    "openai/gpt-6.3-astra",
  ]);
  assert.deepEqual(getModelChain("openrouter"), [
    "google/gemini-3.8-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-5",
  ]);
  assert.deepEqual(getModelChain("openai"), ["gpt-6.3-astra", "gpt-6.2-sol"]);
  assert.deepEqual(getModelChain("anthropic"), ["claude-sonnet-5-5", "claude-opus-5-5"]);
  assert.deepEqual(getModelChain("gemini"), ["gemini-4-neon", "gemini-4-hydrogen", "gemini-3.8-flash"]);

  resetInMemoryRateLimitForTests();
  const req = new Request("https://makeable.ajaysurie.com/api/synthesize", {
    headers: { "x-forwarded-for": "198.51.100.7" },
  });
  for (let i = 0; i < 5; i++) {
    const r = await checkServerAiRateLimit(req, { isServerFunded: true, isLocalhost: false });
    assert.equal(r.allowed, true);
  }
  const blocked = await checkServerAiRateLimit(req, { isServerFunded: true, isLocalhost: false });
  assert.equal(blocked.allowed, false);
  const byok = await checkServerAiRateLimit(req, { isServerFunded: false, isLocalhost: false });
  assert.equal(byok.allowed, true);

  console.log("✓ Makeable core verification passed (8 flagship presets, 4 non-box 2-manifold CAD shells, 40 twists, frontier LLM & rate limits)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
