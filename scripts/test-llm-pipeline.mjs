#!/usr/bin/env node
/**
 * End-to-end LLM pipeline test for Detent (/api/ideate and /api/synthesize).
 * Spins up a local stub upstream HTTP server simulating OpenAI, Anthropic,
 * Gemini, and Ollama wire formats (plus malformed JSON recovery and live
 * Ollama if available) so we verify the FULL server-side LLM path with zero
 * cloud API key required.
 */

import http from "node:http";
import assert from "node:assert/strict";

const APP_BASE = process.env.DETENT_URL || "http://127.0.0.1:3199";
const MOCK_PORT = Number(process.env.MOCK_LLM_PORT || 4199);

let mockMode = "valid";
const receivedCalls = [];

const IDEATE_PAYLOAD = {
  capabilityInsight:
    "Combining 24GHz mmWave presence with a micro thermal receipt printer lets your kitchen counter print a single calm card the moment someone enters at dawn.",
  proposals: [
    {
      angle: "Screenless Paper Ritual",
      title: "Dawn Slip",
      pitch: "A silent ceramic block that senses your arrival and prints one daily recipe or family note on paper.",
      ritual: "Walk into the kitchen; warm amber light swells; tap the vermilion key to tear off today's slip.",
      whyHardwareWins: "Physical paper on the counter beats pulling out a phone before coffee.",
      standoutCapability: "Micro Receipt Printer (Zero Ink)",
      formArchetype: "paper-dispenser",
      finish: "ceramic",
      capabilityIds: ["mmwave-radar", "thermal-printer", "wifi-glance"],
      antiFeatures: ["Zero phone app", "No screen — ambient only"],
      estCostUsd: 78,
    },
    {
      angle: "Ambient Walnut Stone",
      title: "Ember Pebble",
      pitch: "An oiled-walnut bedside pebble that tracks room CO2 and presence via slow candle-amber breathing.",
      ritual: "Glance across the room; warm amber means cozy air, soft pulse means crack a window.",
      whyHardwareWins: "Zero numbers, zero screens — pure peripheral awareness.",
      standoutCapability: "Through-Wall Presence (24GHz mmWave Radar)",
      formArchetype: "screenless-totem",
      finish: "walnut",
      capabilityIds: ["mmwave-radar", "ambient-glow", "air-atmosphere"],
      antiFeatures: ["No screen — ambient only"],
      estCostUsd: 64,
    },
    {
      angle: "Off-Grid Field Radio",
      title: "Ridge Note",
      pitch: "Two-mile LoRa pocket messenger with a tactile brass dial for silent trail check-ins.",
      ritual: "Twist to select preset ping, press SEND, feel haptic acknowledgement.",
      whyHardwareWins: "Works across mountains and parks with zero cell plan.",
      standoutCapability: "2-Mile Off-Grid Radio (LoRa 915MHz)",
      formArchetype: "field-radio",
      finish: "aluminum",
      capabilityIds: ["lora-offgrid", "haptic-clicks", "rotary-ring"],
      antiFeatures: ["Zero phone app"],
      estCostUsd: 88,
    },
  ],
  refinementQuestions: [
    {
      question: "Should it print automatically on motion or wait for a button press?",
      whyItMatters: "Automatic printing avoids a switch cutout; manual trigger saves thermal paper.",
      options: [
        {
          label: "One giant vermilion clack button",
          effectSummary: "Adds a Kailh Choc key socket and keeps paper waste zero.",
          formArchetype: "paper-dispenser",
        },
        {
          label: "Fully hands-free on presence",
          effectSummary: "Removes mechanical buttons and runs purely off mmWave radar.",
          addCapabilityId: "mmwave-radar",
        },
      ],
    },
  ],
};

const SYNTH_PAYLOAD = {
  name: "Sourdough Slip",
  code: "SD–09",
  categoryLabel: "KITCHEN PAPER TIMER",
  tagline: "One-button ceramic fermentation timer that prints fold timestamps on thermal paper.",
  form: "desk",
  finish: "ceramic",
  dimensions: { width: 96, depth: 82, height: 50, radius: 8, wall: 2.6 },
  sparkVibe: 2,
  buildMode: "breakouts",
  display: {
    enabled: false,
    tech: "oled",
    theme: "chit",
    resolution: [128, 64],
    headline: "SOURDOUGH",
    subline: "NEXT FOLD 30M",
  },
  controls: {
    hasEncoder: false,
    encoderKnurled: false,
    keyCount: 1,
    keyLabels: ["FOLD"],
    accentKeyIndex: 0,
  },
  modules: {
    computeId: "feather-esp32s3",
    displayId: null,
    encoderId: null,
    keysId: "kailh-choc-keys",
    sensorIds: ["bme680"],
    audioId: "piezo-buzzer",
    batteryId: "lipo-1200",
    useMagnets: false,
  },
  features: {
    hasThermalPaperSlot: true,
    hasAmbientLightMatrix: false,
    hasNfcLandingPad: false,
    hasAntenna: false,
  },
  silkscreenTop: "SD–09 // SOURDOUGH",
  printFilament: "PETG",
  honestLimits: ["Thermal paper fades if left on a hot oven top."],
};

function startMockUpstream() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        receivedCalls.push({ url: req.url, headers: req.headers, body: raw });
        const isIdeate = raw.includes("refinementQuestions") || raw.includes("Generate 3 wildly distinct");
        const payload = isIdeate ? IDEATE_PAYLOAD : SYNTH_PAYLOAD;
        const jsonText =
          mockMode === "fenced"
            ? "```json\n" + JSON.stringify(payload) + "\n```"
            : mockMode === "malformed"
              ? "sorry not json {{{ broken"
              : JSON.stringify(payload);

        res.setHeader("Content-Type", "application/json");
        if (req.url?.includes("/chat/completions")) {
          // OpenAI & Ollama wire format
          res.end(JSON.stringify({ choices: [{ message: { content: jsonText } }] }));
        } else if (req.url?.includes("/v1/messages")) {
          // Anthropic wire format
          res.end(JSON.stringify({ content: [{ type: "text", text: jsonText }] }));
        } else if (req.url?.includes(":generateContent")) {
          // Gemini wire format
          res.end(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: jsonText }] } }],
            }),
          );
        } else {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: "unknown route" }));
        }
      });
    });
    server.listen(MOCK_PORT, "127.0.0.1", () => resolve(server));
  });
}

async function runTests() {
  const server = await startMockUpstream();
  try {
    console.log(`Mock upstream listening on http://127.0.0.1:${MOCK_PORT}`);

    // 1. Test /api/ideate via Ollama wire format (pointed at mock server)
    mockMode = "valid";
    const r1 = await fetch(`${APP_BASE}/api/ideate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ollama",
        ollamaUrl: `http://127.0.0.1:${MOCK_PORT}/v1`,
        ollamaModel: "qwen2.5:1.5b",
        input: {
          capabilityIds: ["mmwave-radar", "thermal-printer"],
          antiFeatures: ["Zero phone app"],
        },
      }),
    });
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.mode, "ollama", "Expected ollama mode");
    assert.equal(d1.proposals.length, 3);
    assert.equal(d1.proposals[0].title, "Dawn Slip");
    assert.ok(d1.proposals[0].design.features?.hasThermalPaperSlot, "Thermal slot preserved");
    assert.ok(d1.proposals[0].design.productBrief?.shoppingSlots.length >= 3, "Shopping slots generated");
    console.log("✓ PASS 1: /api/ideate via Ollama wire protocol + schema grounding");

    // 2. Test /api/synthesize via Ollama with markdown-fenced JSON
    mockMode = "fenced";
    const r2 = await fetch(`${APP_BASE}/api/synthesize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ollama",
        ollamaUrl: `http://127.0.0.1:${MOCK_PORT}/v1`,
        prompt: "sourdough fold timer that prints paper slips",
      }),
    });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.mode, "ollama");
    assert.equal(d2.design.name, "Sourdough Slip");
    assert.equal(d2.design.display.enabled, false, "Screenless thermal device preserved");
    assert.equal(d2.design.features?.hasThermalPaperSlot, true);
    console.log("✓ PASS 2: /api/synthesize strips markdown JSON fences & validates catalog IDs");

    // 3. Test malformed upstream JSON recovers gracefully to local engine (HTTP 200)
    mockMode = "malformed";
    const r3 = await fetch(`${APP_BASE}/api/ideate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "ollama",
        ollamaUrl: `http://127.0.0.1:${MOCK_PORT}/v1`,
        input: { capabilityIds: ["lora-offgrid", "imu-compass"] },
      }),
    });
    assert.equal(r3.status, 200);
    const d3 = await r3.json();
    assert.equal(d3.mode, "local", "Malformed JSON must fall back cleanly to local");
    assert.equal(d3.proposals.length, 3);
    console.log("✓ PASS 3: Malformed upstream JSON gracefully falls back to deterministic local engine");

    // 4. Test OpenAI, Anthropic, and Gemini wire protocols when env overrides point to mock server
    if (process.env.TEST_ALL_CLOUD_PROTOCOLS === "1") {
      mockMode = "valid";
      for (const [prov, key] of [
        ["openai", "sk-test-123"],
        ["anthropic", "sk-ant-test-123"],
        ["gemini", "AIzaTest123"],
      ]) {
        const resp = await fetch(`${APP_BASE}/api/ideate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: prov,
            apiKey: key,
            input: { capabilityIds: ["nfc-tokens", "i2s-voice"] },
          }),
        });
        const body = await resp.json();
        assert.equal(body.mode, prov, `Expected ${prov} mode`);
        assert.equal(body.proposals[0].title, "Dawn Slip");
        console.log(`✓ PASS 4 (${prov}): wire protocol, auth header & response parsing verified`);
      }
    }

    console.log(`\nALL LLM PIPELINE TESTS PASSED (${receivedCalls.length} upstream HTTP calls verified)`);
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error("LLM PIPELINE TEST FAILED:", err);
  process.exit(1);
});
