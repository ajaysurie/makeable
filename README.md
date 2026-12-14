# Makeable

**Imagine real hardware. Build it this weekend.**

[**Live Demo → makeable-two.vercel.app**](https://makeable-two.vercel.app)

Makeable is a visual studio for dreaming up and building self-contained physical objects — reading lamps, rain-warning needle dials, color-stealing musical wands, thermal coffee coasters, mini receipt printers, NFC story players, and pocket synths. Browse 10 physical forms, twist or crossbreed any of them in live 3D, test the minimal plug-in electronics bare on your desk first (**Stage 1 Desk Proof**), then export verified 2-manifold `.3MF` / `.STL` / `.SCAD` shells for your 3D printer (**Stage 2**) or consolidate onto a custom PCB (**Stage 3**).

![Makeable — Explore Objects Visual Gallery](docs/screenshots/gallery.png)

## What you can do

- **Explore 10 real physical builds** across 6 worlds (*Light & Atmosphere*, *Kinetic & Mechanical*, *Smart Surfaces*, *Paper & Ink*, *Pocket & Field*, *Sound & Play*) — each rendered with offscreen orthographic portraits and plain-English descriptions.
- **One-click "Twist This" live 3D remixes** — expand any card inline to make it kinetic, make it screenless/quieter, adapt it for a 6-year-old, wall-mount it, or crossbreed two objects together before opening in 3D Studio.
- **Stage 1 Desk Proof → Stage 2 Printed Shell → Stage 3 Custom PCB** — test any idea bare over USB-C for ~$20–$45 before printing a single gram, with live 4-vendor in-stock cart filtering (`Adafruit`, `M5Stack`, `Pimoroni`, `LilyGO`), starter CircuitPython code, and an interactive *"Worth printing?"* checklist.
- **Verified 3D-printable shells** — 8 procedural physical silhouettes (`lantern`, `gauge`, `wand`, `tray`, `field`, `desk`, `dial`, `tile`), direct on-canvas interactions, exploded assemblies, a 10-check FDM physics linter with real welded-edge 2-manifold verification, Bambu multi-body `.3MF` export, and an 8-minute stepped fit-test coupon `.STL`.

![Makeable — Inline Twist This Live 3D Crossbreed](docs/screenshots/twist-remix.png)

![Makeable — Stage 1 Desk Proof & Live 4-Vendor Shopping](docs/screenshots/stage1-studio.png)

## Run locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verify & test

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Optional frontier AI synthesis

Makeable works out of the box with its built-in hardware synthesis, 10 objects, Twist engine, live 4-vendor shopping, and parametric CAD pipeline. To enable live frontier LLM synthesis & ideation for arbitrary custom prompts, copy `.env.example` to `.env.local` and set any one key:

```bash
cp .env.example .env.local
```

Or paste an OpenAI, Gemini, or Anthropic key directly in **3D Studio → Studio** (kept only in your browser's `localStorage`).

## License

[MIT](LICENSE)
