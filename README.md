# Makeable

**Imagine real hardware. Build it this weekend.**

Makeable is a visual studio for dreaming up and building real physical objects — reading lamps, rain-warning needle dials, color-stealing musical wands, thermal coffee coasters, mini receipt printers, NFC story players, and pocket synths. Browse 10 physical forms, remix any of them with one click, test the minimal plug-in electronics bare on your desk first (**Stage 1 Desk Proof**), then export verified 2-manifold `.3MF` / `.STL` / `.SCAD` shells for your 3D printer (**Stage 2**) or consolidate onto a custom PCB (**Stage 3**).

## Highlights

- **Explore Objects Visual Gallery** — Opens on 10 physical objects across 6 worlds (*Light & Atmosphere*, *Kinetic & Mechanical*, *Smart Surfaces*, *Paper & Ink*, *Pocket & Field*, *Sound & Play*) with offscreen-rendered studio portraits and plain-English descriptions.
- **One-Click "Twist This" Live 3D Remixes** — Expand any card inline to make it kinetic, make it screenless/quieter, adapt it for a 6-year-old, wall-mount it, or crossbreed two objects together before opening in 3D Studio.
- **Stage 1 Desk Proof → Stage 2 Printed Shell → Stage 3 Custom PCB** — Test any idea bare over USB-C for ~$20–$45 before printing a single gram, with live 4-vendor in-stock cart filtering (`Adafruit`, `M5Stack`, `Pimoroni`, `LilyGO`), starter CircuitPython code, and an interactive "Worth printing?" checklist.
- **Interactive 3D Studio & Verified Fabrication** — 8 procedural physical silhouettes (`lantern`, `gauge`, `wand`, `tray`, `field`, `desk`, `dial`, `tile`), direct on-canvas interactions, exploded assemblies, a 10-check FDM physics linter with real welded-edge 2-manifold checks, Bambu multi-body `.3MF` export, and an 8-minute fit-test coupon `.STL`.

## Run locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Optional AI synthesis & concept art

Makeable works out of the box with its built-in hardware synthesis and parametric CAD engine. To connect a live LLM for freeform custom hardware generation, set an API key in `.env.local`:

```bash
OPENAI_API_KEY=...
# or ANTHROPIC_API_KEY=...
# or GEMINI_API_KEY=...
```

or enter a key directly in the **Studio** tab inside the app (kept locally in your browser).
