# Detent

**Twist an idea until it clicks. Then build it.**

Detent is an industrial design studio for vibe hardware. Start from a fuzzy spark, twist tactile dials, or paste a messy brainstorm — then inspect a live interactive 3D physical prototype, pull apart its internals with an exploded assembly fader, verify real off-the-shelf component compatibility, export 3D-printable `.STL` and parametric OpenSCAD shells, and check out with a real bill of materials.

## What makes Detent different

- **Ceramic Workbench 3D Studio** — Warm architectural lighting, procedural PBR materials (ceramic, bead-blasted aluminum, 3D-printed matte PLA with layer lines, frosted translucent polycarbonate revealing the internal PCB, oiled walnut), live animated OLED / e-ink / IPS screen textures, and direct on-device interaction (turn the 3D encoder knob and press physical keys right on the canvas).
- **Spark & Remix Ideation** — Solves blank-canvas paralysis with four orthogonal Vibe Dials (*Where it lives*, *How it feels*, *Build depth*, *Brain & radios*), Lock & Roll, crossbreeding any two starter blueprints, Kid-Safe 6+ mode, a Brainstorm Note extractor, and optional frontier LLM synthesis (BYOK or `.env.local`).
- **Exploded Assembly & Bidirectional BOM** — Scrub from assembled (`0%`) to fully exploded (`100%`) to inspect every layer from keycaps and faceplate down to the matte-black FR4 PCB, foil LiPo pouch, and M2.5 brass heat-set inserts. Hovering or clicking any 3D part highlights its exact BOM row and supplier details.
- **Honest Streamlined Buying** — Real maker components (Adafruit, DigiKey, Seeed, M5Stack, Waveshare, Amazon), real hardware compatibility rules (I2C address clashes, battery rail power routing, magnet-vs-compass spacing, enclosure cavity fit), Fewest Boxes vs Lowest Price grouping, DigiKey bulk BOM paste lists, CSV export, and an Off-the-Shelf vs Custom AI Carrier PCB comparison.
- **Real 3D-Printable Exports** — Switch to Print Bed mode to lay both shell halves flat on a virtual PEI plate, then download real millimeter-scale binary `.STL` files (Top, Bottom, Combined) and parametric `.SCAD` OpenSCAD source.

## Run locally

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Optional AI synthesis & concept art

Detent works completely out of the box with its built-in hardware synthesis and parametric CAD engine. To connect a live LLM for freeform custom hardware generation, either set an API key in `.env.local`:

```bash
OPENAI_API_KEY=...
# or ANTHROPIC_API_KEY=...
# or GEMINI_API_KEY=...
```

or enter a key directly in the **Studio** tab inside the app (kept locally in your browser).
