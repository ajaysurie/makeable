import type {
  DeviceDesign,
  DeviceSimulationState,
  DisplayTech,
} from "@/types/hardware";

interface Palette {
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  dim: string;
  accent: string;
  accentSoft: string;
  secondary: string;
  isLight: boolean;
}

function getPalette(tech: DisplayTech, accentOverride?: string): Palette {
  if (tech === "eink") {
    return {
      bg: "#D8DCD0",
      surface: "#CDD2C4",
      fg: "#232924",
      muted: "#575F58",
      dim: "#959C90",
      accent: "#232924",
      accentSoft: "rgba(35, 41, 36, 0.14)",
      secondary: "#4A524B",
      isLight: true,
    };
  }
  if (tech === "oled") {
    return {
      bg: "#0D120F",
      surface: "#151D18",
      fg: "#D9F2DC",
      muted: "#7CA083",
      dim: "#35493A",
      accent: accentOverride ?? "#FA511B",
      accentSoft: "rgba(250, 81, 27, 0.22)",
      secondary: "#F5B841",
      isLight: false,
    };
  }
  return {
    bg: "#111418",
    surface: "#1A1F26",
    fg: "#F3F2EC",
    muted: "#8C959E",
    dim: "#38414C",
    accent: accentOverride ?? "#FA511B",
    accentSoft: "rgba(250, 81, 27, 0.22)",
    secondary: "#52C78E",
    isLight: false,
  };
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function drawPaperOrPixelOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tech: DisplayTech,
): void {
  if (tech === "eink") {
    // Subtle deterministic paper grain dots
    ctx.fillStyle = "rgba(35, 41, 36, 0.035)";
    for (let y = 4; y < h; y += 7) {
      for (let x = (y * 13) % 11; x < w; x += 13) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
    // Fine inner recessed bezel shadow
    ctx.strokeStyle = "rgba(35, 41, 36, 0.16)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  } else if (tech === "oled") {
    // Subtle OLED sub-pixel scanlines
    ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
  } else {
    // Crisp IPS subtle glass sheen
    const grad = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.6);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.045)");
    grad.addColorStop(0.5, "rgba(255, 255, 255, 0.0)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0.08)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawSidequest(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.06);

  // Header
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.065)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("SIDE QUEST", pad, pad);

  // Running live pulse dot + status
  const blink = sim.isRunning ? 0.55 + 0.45 * Math.sin(timeSec * 5.2) : 0.4;
  ctx.fillStyle = sim.isRunning ? p.accent : p.dim;
  ctx.globalAlpha = blink;
  ctx.beginPath();
  ctx.arc(w - pad - 6, pad + h * 0.032, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Quest badge dots
  const totalQuests = 4;
  const completed = sim.completedCount % (totalQuests + 1);
  for (let i = 0; i < totalQuests; i++) {
    const cx = w - pad - 34 - (totalQuests - 1 - i) * 18;
    const cy = pad + h * 0.032;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    if (i < completed) {
      ctx.fillStyle = p.fg;
      ctx.fill();
    } else {
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // Hero countdown numerals
  const baseSec = Math.max(60, sim.timerMinutes * 60);
  const elapsed = sim.isRunning ? Math.floor(timeSec) % baseSec : 0;
  const remaining = Math.max(0, baseSec - elapsed);
  const timeText = formatClock(remaining);

  ctx.save();
  if (!p.isLight) {
    ctx.shadowColor = "rgba(217, 242, 220, 0.52)";
    ctx.shadowBlur = 5.5;
  }
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.28)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(timeText, w * 0.5, h * 0.36);
  ctx.restore();

  // Pixel-art mountain trail silhouette across lower half
  const groundY = Math.round(h * 0.77);
  const px = Math.max(4, Math.round(w / 72));
  const peaks = [
    { x: 0.14, h: 0.15 },
    { x: 0.36, h: 0.22 },
    { x: 0.62, h: 0.18 },
    { x: 0.84, h: 0.24 },
  ];

  // Pixelated mountain ridge
  ctx.fillStyle = p.surface;
  for (let gx = 0; gx < w; gx += px) {
    const nx = gx / w;
    let elev = 0.03;
    for (const pk of peaks) {
      const dist = Math.abs(nx - pk.x);
      const slope = Math.max(0, pk.h - dist * 0.95);
      if (slope > elev) elev = slope;
    }
    const colH = Math.round((elev * h) / px) * px;
    ctx.fillRect(gx, groundY - colH, px, colH);
  }

  // Pixel dashed trail & summit flags planted as quests complete
  ctx.fillStyle = p.muted;
  for (let gx = pad; gx < w - pad; gx += px * 3) {
    ctx.fillRect(gx, groundY - px, px * 1.5, px * 0.7);
  }

  peaks.forEach((pk, idx) => {
    const fx = Math.round(pk.x * w);
    const fy = Math.round(groundY - pk.h * h);
    const isPlanted = idx < completed || (idx === completed && sim.isRunning);
    if (isPlanted) {
      // Flag pole
      ctx.fillStyle = p.fg;
      ctx.fillRect(fx, fy - 24, 3, 24);
      // Fluttering pixel pennant
      const flutter = Math.round(Math.sin(timeSec * 6 + idx) * 2);
      ctx.fillStyle = idx < completed ? p.accent : p.fg;
      ctx.fillRect(fx + 3, fy - 24, 10, 5);
      ctx.fillRect(fx + 11, fy - 22 + flutter, 7, 4);
    }
  });

  // Bottom softkey bar
  const barY = Math.round(h * 0.83);
  ctx.strokeStyle = p.dim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, barY - 6);
  ctx.lineTo(w - pad, barY - 6);
  ctx.stroke();

  const keys = ["START", "SKIP", "DONE"];
  const colW = (w - pad * 2) / 3;
  ctx.font = `600 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  keys.forEach((label, idx) => {
    const kx = pad + colW * idx + colW * 0.5;
    const isHot = sim.activeKeyIndex === idx || (idx === 0 && sim.isRunning);
    if (isHot) {
      ctx.fillStyle = p.accentSoft;
      ctx.beginPath();
      ctx.roundRect(pad + colW * idx + 4, barY, colW - 8, h - barY - 8, 6);
      ctx.fill();
    }
    ctx.fillStyle = isHot ? p.accent : p.muted;
    ctx.textAlign = "center";
    ctx.fillText(label, kx, barY + (h - barY - 8) * 0.5);
  });
  ctx.textAlign = "left";
}

function drawLodestone(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const cx = w * 0.5;
  const cy = h * 0.48;
  const radius = Math.min(w, h) * 0.36;
  const brass = p.isLight ? "#5B4A2A" : "#DFB664";
  const brassDim = p.isLight ? "rgba(91,74,42,0.28)" : "rgba(223,182,100,0.26)";

  // Heading driven by encoder steps + organic magnetic wander
  const headingDeg =
    (((sim.encoderSteps * 15 + 310 + Math.sin(timeSec * 0.9) * 2.5) % 360) + 360) % 360;
  const headingRad = ((headingDeg - 90) * Math.PI) / 180;
  const cardinals = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const cardinal = cardinals[Math.round(headingDeg / 45) % 8];

  // Outer engraved compass rings
  ctx.strokeStyle = brassDim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  // 36 fine degree ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const isMajor = i % 9 === 0;
    const r0 = radius * (isMajor ? 0.84 : 0.91);
    const r1 = radius * 0.99;
    ctx.strokeStyle = isMajor ? brass : brassDim;
    ctx.lineWidth = isMajor ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // 8 waypoint rune dots around the ring
  const waypointIndex = ((sim.completedCount + Math.abs(sim.encoderSteps)) % 8) + 1;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rx = cx + Math.cos(a) * (radius * 1.12);
    const ry = cy + Math.sin(a) * (radius * 1.12);
    ctx.beginPath();
    ctx.arc(rx, ry, i < waypointIndex ? 5 : 3.5, 0, Math.PI * 2);
    if (i < waypointIndex) {
      ctx.fillStyle = i === waypointIndex - 1 ? p.accent : brass;
      ctx.fill();
    } else {
      ctx.strokeStyle = brassDim;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Rotating brass & vermilion compass needle
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(headingRad);

  // North tip (vermilion / accent)
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.moveTo(radius * 0.72, 0);
  ctx.lineTo(0, -10);
  ctx.lineTo(0, 10);
  ctx.closePath();
  ctx.fill();

  // South counterweight (brass)
  ctx.fillStyle = brass;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.56, 0);
  ctx.lineTo(0, -8);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();

  // Center pivot jewel
  ctx.fillStyle = p.bg;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = brass;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Center & bottom telemetry readouts
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.082)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(
    `${waypointIndex} / 8 · ${Math.round(headingDeg)}° ${cardinal}`,
    cx,
    h * 0.055,
  );

  const paces = Math.max(5, 40 + sim.encoderSteps * 5);
  ctx.fillStyle = brass;
  ctx.font = `600 ${Math.round(h * 0.068)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(`${paces} PACES`, cx, h * 0.87);
  ctx.textAlign = "left";
}

function drawPlinth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.075);

  // Quiet header strip
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText(sim.isRunning ? "FOCUS · ACTIVE" : "FOCUS · STANDBY", pad, pad);
  ctx.textAlign = "right";
  ctx.fillText("E-INK 4-GRAY", w - pad, pad);
  ctx.textAlign = "left";

  // Hairline rule
  ctx.strokeStyle = p.dim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, pad + h * 0.095);
  ctx.lineTo(w - pad, pad + h * 0.095);
  ctx.stroke();

  // Giant ultra-calm tabular numerals
  const totalSec = Math.max(60, sim.timerMinutes * 60);
  const elapsed = sim.isRunning ? Math.floor(timeSec) % totalSec : 0;
  const rem = Math.max(0, totalSec - elapsed);

  ctx.fillStyle = p.fg;
  ctx.font = `600 ${Math.round(h * 0.34)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(formatClock(rem), pad - 2, h * 0.48);

  // Hairline progress bar
  const barY = Math.round(h * 0.72);
  const barW = w - pad * 2;
  const progress = sim.isRunning
    ? 1 - rem / totalSec
    : Math.min(1, Math.max(0.08, (sim.timerMinutes % 60) / 60));

  ctx.fillStyle = p.dim;
  ctx.fillRect(pad, barY, barW, 3);
  ctx.fillStyle = p.fg;
  ctx.fillRect(pad, barY - 1, Math.round(barW * progress), 5);

  // Next calendar line
  ctx.fillStyle = p.secondary;
  ctx.font = `600 ${Math.round(h * 0.064)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText("NEXT · DESIGN REVIEW 2:00 PM", pad, h - pad);
}

function drawChordling(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.06);
  const chords = ["Am7", "Cmaj9", "Fmaj7", "Dm9", "G13", "Em7", "Bbmaj7", "Asus2"];
  const chordIdx = ((sim.encoderSteps % chords.length) + chords.length) % chords.length;
  const chord = chords[chordIdx];
  const bpm = Math.max(72, Math.min(168, 118 + sim.timerMinutes - 24));

  // Top telemetry bar
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.06)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("CHORDLING · FM", pad, pad);

  ctx.textAlign = "right";
  ctx.fillStyle = p.accent;
  ctx.fillText(`${bpm} BPM`, w - pad, pad);
  ctx.textAlign = "left";

  // Hero chord symbol
  ctx.save();
  if (!p.isLight) {
    ctx.shadowColor = p.fg;
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.25)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(chord, pad, h * 0.34);
  ctx.restore();

  // Live animated synth waveform trace on right of chord
  const waveX = Math.round(w * 0.56);
  const waveW = w - pad - waveX;
  const waveMidY = h * 0.34;
  ctx.strokeStyle = p.fg;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const env = Math.sin(t * Math.PI);
    const freq = 3 + (chordIdx % 4);
    const speed = sim.isRunning ? timeSec * 8.5 : timeSec * 2.0;
    const amp =
      (Math.sin(t * Math.PI * 2 * freq + speed) * 0.65 +
        Math.sin(t * Math.PI * 4 * freq - speed * 1.4) * 0.35) *
      env *
      (h * 0.12);
    const x = waveX + t * waveW;
    const y = waveMidY + amp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 16-step drum / chord sequencer strip
  const seqY = Math.round(h * 0.62);
  const seqH = Math.round(h * 0.22);
  const gap = 4;
  const cellW = (w - pad * 2 - gap * 15) / 16;
  const activeStep = sim.isRunning
    ? Math.floor((timeSec * (bpm / 60) * 4) % 16)
    : ((sim.encoderSteps % 16) + 16) % 16;
  const pattern = [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0];

  for (let s = 0; s < 16; s++) {
    const sx = pad + s * (cellW + gap);
    const isPlayhead = s === activeStep;
    const isHit = pattern[(s + chordIdx) % 16] === 1;

    ctx.fillStyle = isPlayhead ? p.accent : isHit ? p.fg : p.surface;
    ctx.beginPath();
    ctx.roundRect(sx, seqY, cellW, seqH, 3);
    ctx.fill();

    // Beat divider tick every 4 steps
    if (s % 4 === 0) {
      ctx.fillStyle = p.muted;
      ctx.fillRect(sx, seqY - 8, 2, 5);
    }
  }

  ctx.fillStyle = p.muted;
  ctx.font = `500 ${Math.round(h * 0.055)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    sim.isRunning ? "PLAYING · 16-STEP ARP" : "TURN KNOB TO VOICING",
    pad,
    h - pad * 0.7,
  );
}

function drawDaybreak(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
): void {
  const pad = Math.round(w * 0.065);

  // Header + crisp battery glyph
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("DAYBREAK · SF", pad, pad);

  // Battery icon top-right
  const bx = w - pad - 34;
  const by = pad + 2;
  ctx.strokeStyle = p.fg;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, 28, 14);
  ctx.fillStyle = p.fg;
  ctx.fillRect(bx + 28, by + 4, 4, 6);
  ctx.fillRect(bx + 3, by + 3, 19, 8);

  // Giant temperature readout
  const temp = 54 + (sim.encoderSteps % 6);
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.28)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${temp}°`, pad, h * 0.33);

  // Hi / Lo & Jacket callout
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(`H:${temp + 5}°  L:${temp - 8}°`, w * 0.44, h * 0.27);
  ctx.fillStyle = p.fg;
  ctx.fillText("JACKET: YES · RAIN 3 PM", w * 0.44, h * 0.39);

  // 12-hour rain probability bar strip
  const chartY = Math.round(h * 0.54);
  const chartH = Math.round(h * 0.19);
  const rain = [0.08, 0.1, 0.12, 0.18, 0.35, 0.62, 0.88, 0.78, 0.5, 0.25, 0.14, 0.1];
  const barGap = 5;
  const barW = (w - pad * 2 - barGap * 11) / 12;

  rain.forEach((v, idx) => {
    const x = pad + idx * (barW + barGap);
    const bh = Math.max(4, Math.round(v * chartH));
    ctx.fillStyle = v > 0.55 ? p.fg : p.dim;
    ctx.fillRect(x, chartY + chartH - bh, barW, bh);
  });

  // Next 3 train departures
  ctx.strokeStyle = p.dim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, h * 0.79);
  ctx.lineTo(w - pad, h * 0.79);
  ctx.stroke();

  const shift = ((sim.activePage % 3) + 3) % 3;
  const trains = [
    ["08:14", "08:29", "08:44"],
    ["08:19", "08:34", "08:49"],
    ["08:22", "08:37", "08:52"],
  ][shift];

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText("N-JUDAH", pad, h - pad * 0.75);

  ctx.fillStyle = p.fg;
  ctx.textAlign = "right";
  ctx.fillText(trains.join("  "), w - pad, h - pad * 0.75);
  ctx.textAlign = "left";
}

function drawBloom(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const stages = [
    { name: "BLOOM", target: "60g", secs: 45 },
    { name: "POUR", target: "180g", secs: 105 },
    { name: "DRAW", target: "250g", secs: 165 },
  ];
  const stageIdx =
    ((sim.activePage + Math.max(0, sim.encoderSteps)) % stages.length + stages.length) %
    stages.length;
  const stage = stages[stageIdx];

  const elapsed = sim.isRunning ? Math.floor(timeSec) % 180 : stage.secs;
  const mins = Math.floor(elapsed / 60);
  const secs = elapsed % 60;
  const timerStr = `${mins}:${String(secs).padStart(2, "0")}`;

  // Stage label & target weight
  ctx.fillStyle = p.accent;
  ctx.font = `700 ${Math.round(h * 0.075)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText(`${stage.name} · ${stage.target}`, pad, pad);

  // Subtle animated pour drop indicator
  const dropPhase = (timeSec * 1.8) % 1;
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(w - pad - 10, pad + 6 + dropPhase * 16, 4 * (1 - dropPhase * 0.35), 0, Math.PI * 2);
  ctx.fill();

  // Hero stage timer
  ctx.save();
  if (!p.isLight) {
    ctx.shadowColor = p.fg;
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.31)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(timerStr, pad, h * 0.44);
  ctx.restore();

  // 3-segment pour progress bar (BLOOM / POUR / DRAW)
  const segY = Math.round(h * 0.68);
  const segH = 12;
  const gap = 8;
  const segW = (w - pad * 2 - gap * 2) / 3;

  stages.forEach((st, idx) => {
    const sx = pad + idx * (segW + gap);
    ctx.fillStyle = p.surface;
    ctx.beginPath();
    ctx.roundRect(sx, segY, segW, segH, 4);
    ctx.fill();

    if (idx < stageIdx) {
      ctx.fillStyle = p.fg;
      ctx.beginPath();
      ctx.roundRect(sx, segY, segW, segH, 4);
      ctx.fill();
    } else if (idx === stageIdx) {
      const fillRatio = sim.isRunning ? 0.25 + 0.75 * ((timeSec % 12) / 12) : 0.68;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.roundRect(sx, segY, Math.round(segW * fillRatio), segH, 4);
      ctx.fill();
    }

    ctx.fillStyle = idx === stageIdx ? p.fg : p.muted;
    ctx.font = `600 ${Math.round(h * 0.05)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "top";
    ctx.fillText(st.name, sx, segY + segH + 6);
  });

  // Recipe footer
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText("V60 · 15g : 250g", pad, h - pad * 0.6);
}

function drawWhyfinder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.06);
  const pages = ["AIR", "SKY", "FAR"] as const;
  const pageIdx =
    (((sim.activePage + Math.abs(sim.encoderSteps)) % 3) + 3) % 3;

  // Top mode pills
  const pillW = Math.round((w - pad * 2 - 16) / 3);
  const pillH = Math.round(h * 0.115);
  ctx.font = `700 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  pages.forEach((label, idx) => {
    const px = pad + idx * (pillW + 8);
    const active = idx === pageIdx;
    ctx.fillStyle = active ? p.accent : p.surface;
    ctx.beginPath();
    ctx.roundRect(px, pad, pillW, pillH, 6);
    ctx.fill();

    ctx.fillStyle = active ? "#FFFFFF" : p.muted;
    ctx.fillText(label, px + pillW * 0.5, pad + pillH * 0.5);
  });
  ctx.textAlign = "left";

  if (pageIdx === 0) {
    // AIR: BME680 temp / humidity / VOC
    const temp = (21.4 + Math.sin(timeSec * 0.6) * 0.1).toFixed(1);
    ctx.fillStyle = p.fg;
    ctx.font = `700 ${Math.round(h * 0.18)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillText(`${temp}°C`, pad, h * 0.42);

    ctx.fillStyle = p.secondary;
    ctx.font = `600 ${Math.round(h * 0.092)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText("48% RH · 86kΩ", pad, h * 0.58);
  } else if (pageIdx === 1) {
    // SKY: Pressure & altitude
    const hpa = 1009 + (sim.encoderSteps % 3);
    ctx.fillStyle = p.fg;
    ctx.font = `700 ${Math.round(h * 0.175)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillText(`${hpa} hPa`, pad, h * 0.42);

    ctx.fillStyle = p.secondary;
    ctx.font = `600 ${Math.round(h * 0.092)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText("312m · STEADY", pad, h * 0.58);
  } else {
    // FAR: Time-of-Flight laser ruler
    const distMm = Math.max(
      45,
      Math.min(1800, 742 + Math.round(Math.sin(timeSec * 1.9) * 14) + sim.encoderSteps * 10),
    );
    ctx.fillStyle = p.fg;
    ctx.font = `700 ${Math.round(h * 0.19)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillText(`${distMm} mm`, pad, h * 0.41);

    // Animated ToF ruler bar
    const barY = Math.round(h * 0.54);
    const barW = w - pad * 2;
    ctx.fillStyle = p.surface;
    ctx.beginPath();
    ctx.roundRect(pad, barY, barW, 14, 4);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.roundRect(pad, barY, Math.round(barW * Math.min(1, distMm / 1200)), 14, 4);
    ctx.fill();
  }

  // "WHY?" micro-card at bottom
  const cardY = Math.round(h * 0.71);
  const cardH = h - cardY - pad;
  ctx.fillStyle = p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, cardY, w - pad * 2, cardH, 8);
  ctx.fill();

  ctx.fillStyle = p.accent;
  ctx.font = `700 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText("WHY?", pad + 12, cardY + cardH * 0.5);

  const facts = [
    "WARM AIR HOLDS MORE WATER",
    "PRESSURE DROPS 1 hPa / 8.3m",
    "IR LIGHT BOUNCES IN 5 ns",
  ];
  ctx.fillStyle = p.fg;
  ctx.font = `500 ${Math.round(h * 0.054)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(facts[pageIdx], pad + 72, cardY + cardH * 0.5);
}

function drawBeacon(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.06);

  // Header: LoRa radio channel + live animated RSSI signal bars
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("BEACON · 915MHz", pad, pad);

  // RSSI 5-bar meter top-right
  const rssiBars = 5;
  const activeBars = 4 + (Math.sin(timeSec * 1.4) > 0.45 ? 1 : 0);
  const barW = 6;
  const barGap = 4;
  const meterRight = w - pad;
  const meterBaseY = pad + Math.round(h * 0.062);

  for (let i = 0; i < rssiBars; i++) {
    const bh = 6 + i * 4;
    const bx = meterRight - (rssiBars - i) * (barW + barGap);
    ctx.fillStyle = i < activeBars ? p.secondary : p.dim;
    ctx.fillRect(bx, meterBaseY - bh, barW, bh);
  }

  ctx.fillStyle = p.muted;
  ctx.textAlign = "right";
  ctx.font = `600 ${Math.round(h * 0.048)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText("-74 dBm", meterRight - rssiBars * (barW + barGap) - 8, pad + 2);
  ctx.textAlign = "left";

  // Distance & bearing telemetry banner
  const bearings = [
    { dist: "1.4 KM", dir: "NW" },
    { dist: "0.8 KM", dir: "NNW" },
    { dist: "2.1 KM", dir: "W" },
    { dist: "1.1 KM", dir: "N" },
  ];
  const bIdx = ((sim.encoderSteps % bearings.length) + bearings.length) % bearings.length;
  const nav = bearings[bIdx];

  const navY = Math.round(h * 0.16);
  const navH = Math.round(h * 0.16);
  ctx.fillStyle = p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, navY, w - pad * 2, navH, 8);
  ctx.fill();

  // Pulsing radio ping beacon dot
  const ping = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * (sim.isRunning ? 4.2 : 1.6)));
  ctx.fillStyle = p.accent;
  ctx.globalAlpha = ping;
  ctx.beginPath();
  ctx.arc(pad + 18, navY + navH * 0.5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.095)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${nav.dist} · ${nav.dir}`, pad + 34, navY + navH * 0.5);

  ctx.fillStyle = p.secondary;
  ctx.textAlign = "right";
  ctx.font = `600 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText("LINK OK", w - pad - 12, navY + navH * 0.5);
  ctx.textAlign = "left";

  // Live short LoRa message log
  const msgTop = Math.round(h * 0.38);
  const rowH = Math.round(h * 0.165);
  const msgGap = 10;

  const extraReplies = [
    "BASE: COPY · CAMPFIRE LIT",
    "YOU: WATER REFILLED",
    "BASE: TRAIL CLEAR AHEAD",
  ];
  const showThird = sim.completedCount > 0 || sim.activeKeyIndex !== null;

  const rows: Array<{ sender: "BASE" | "YOU"; text: string; highlight?: boolean }> = [
    { sender: "BASE", text: "BASE: MEET AT RIDGE" },
    { sender: "YOU", text: "YOU: 5 MIN OUT", highlight: true },
  ];
  if (showThird) {
    const pick = extraReplies[sim.completedCount % extraReplies.length];
    rows[0] = { sender: "BASE", text: "BASE: MEET AT RIDGE" };
    rows[1] = {
      sender: pick.startsWith("YOU") ? "YOU" : "BASE",
      text: pick,
      highlight: true,
    };
  }

  rows.forEach((row, idx) => {
    const ry = msgTop + idx * (rowH + msgGap);
    ctx.fillStyle = row.highlight ? p.accentSoft : p.surface;
    ctx.beginPath();
    ctx.roundRect(pad, ry, w - pad * 2, rowH, 7);
    ctx.fill();

    // Left accent bar for outgoing / fresh message
    ctx.fillStyle = row.sender === "YOU" ? p.accent : p.secondary;
    ctx.fillRect(pad, ry + 6, 4, rowH - 12);

    ctx.fillStyle = p.fg;
    ctx.font = `700 ${Math.round(h * 0.068)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillText(row.text, pad + 16, ry + rowH * 0.5);
  });

  // Bottom off-grid status footer
  ctx.strokeStyle = p.dim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, h * 0.81);
  ctx.lineTo(w - pad, h * 0.81);
  ctx.stroke();

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.055)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    sim.isRunning ? "TX PING · CH 04 · AES-256" : "OFF-GRID · 2.0 MI RANGE",
    pad,
    h - pad * 0.72,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = p.fg;
  ctx.fillText("94%", w - pad, h - pad * 0.72);
  ctx.textAlign = "left";
}

function drawLoom(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.058);
  const chords = ["Cmaj9", "Fmaj7", "Dm9", "G13", "Am9", "Ebmaj7"];
  const chordIdx = ((sim.encoderSteps % chords.length) + chords.length) % chords.length;
  const chord = chords[chordIdx];
  const bpm = Math.max(76, Math.min(156, 112 + (sim.timerMinutes - 25) * 2));

  // Header
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("LOOM · POCKET GROOVE", pad, pad);

  ctx.textAlign = "right";
  ctx.fillStyle = p.accent;
  ctx.fillText(`${bpm} BPM`, w - pad, pad);
  ctx.textAlign = "left";

  // Active chord badge + tape level meters
  const heroY = Math.round(h * 0.16);
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.165)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText(chord, pad, heroY);

  // Dual mini VU level bars on top-right
  const vuX = Math.round(w * 0.58);
  const vuW = w - pad - vuX;
  for (let ch = 0; ch < 2; ch++) {
    const vy = heroY + 8 + ch * 18;
    ctx.fillStyle = p.surface;
    ctx.fillRect(vuX, vy, vuW, 10);
    const level = sim.isRunning
      ? 0.35 + 0.58 * Math.abs(Math.sin(timeSec * (7.5 + ch * 2.1) + chordIdx))
      : 0.22 + ch * 0.08;
    ctx.fillStyle = ch === 0 ? p.accent : p.secondary;
    ctx.fillRect(vuX, vy, Math.round(vuW * level), 10);
  }

  // 4-lane × 8-step drum & chord matrix
  const lanes = [
    { name: "CHD", pat: [1, 0, 0, 1, 0, 0, 1, 0] },
    { name: "HAT", pat: [1, 1, 1, 1, 1, 1, 1, 1] },
    { name: "SNR", pat: [0, 0, 1, 0, 0, 0, 1, 0] },
    { name: "KCK", pat: [1, 0, 0, 0, 1, 0, 1, 0] },
  ];
  const gridTop = Math.round(h * 0.41);
  const laneH = Math.round(h * 0.095);
  const laneGap = 7;
  const labelW = 54;
  const stepGap = 5;
  const stepW = (w - pad * 2 - labelW - stepGap * 7) / 8;
  const activeStep = sim.isRunning
    ? Math.floor((timeSec * (bpm / 60) * 2) % 8)
    : ((sim.encoderSteps % 8) + 8) % 8;

  lanes.forEach((lane, rowIdx) => {
    const ry = gridTop + rowIdx * (laneH + laneGap);
    ctx.fillStyle = p.muted;
    ctx.font = `600 ${Math.round(h * 0.05)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "middle";
    ctx.fillText(lane.name, pad, ry + laneH * 0.5);

    for (let s = 0; s < 8; s++) {
      const sx = pad + labelW + s * (stepW + stepGap);
      const isHit = lane.pat[(s + (rowIdx === 0 ? chordIdx : 0)) % 8] === 1;
      const isHead = s === activeStep;

      ctx.fillStyle = isHead
        ? isHit
          ? p.accent
          : p.secondary
        : isHit
          ? p.fg
          : p.surface;
      ctx.beginPath();
      ctx.roundRect(sx, ry, stepW, laneH, 4);
      ctx.fill();
    }
  });

  // Footer status
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${Math.round(h * 0.052)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    sim.isRunning ? "PLAYING · TAPE SAT 35%" : "PRESS KEY TO STRUM · TURN KNOB",
    pad,
    h - pad * 0.65,
  );
}

function drawTouchstone(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const tracks = [
    { title: "KIND OF BLUE", meta: "SIDE A · 04:12" },
    { title: "FOREST RAIN", meta: "FIELD TAPE · 18:00" },
    { title: "BEDTIME TALES", meta: "CHAPTER 03 · 11:40" },
    { title: "SUNDAY BACH", meta: "CELLO SUITE NO.1" },
  ];
  const idx = ((sim.encoderSteps + sim.completedCount) % tracks.length + tracks.length) % tracks.length;
  const track = tracks[idx];
  const brass = p.isLight ? "#5B4A2A" : "#D4A84E";

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("TOUCHSTONE · NFC DECK", pad, pad);

  // Concentric spinning token icon on left
  const cx = pad + Math.round(w * 0.16);
  const cy = Math.round(h * 0.52);
  const r = Math.round(Math.min(w, h) * 0.21);
  [1, 0.72, 0.44].forEach((scale, i) => {
    ctx.strokeStyle = i === 0 ? brass : p.dim;
    ctx.lineWidth = i === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  });

  const angle = sim.isRunning ? timeSec * 1.8 : sim.encoderSteps * 0.4;
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(angle) * r * 0.58, cy + Math.sin(angle) * r * 0.58, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Track details on right
  const tx = cx + r + 24;
  ctx.fillStyle = brass;
  ctx.font = `600 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText("WOOD TOKEN #0" + (idx + 1), tx, h * 0.37);

  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.095)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(track.title, tx, h * 0.52);

  ctx.fillStyle = p.muted;
  ctx.font = `500 ${Math.round(h * 0.06)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(track.meta, tx, h * 0.66);

  ctx.textBaseline = "bottom";
  ctx.fillText(sim.isRunning ? "PLAYING · NO SCREEN REQUIRED" : "PLACE WOODEN TOKEN TO PLAY", pad, h - pad * 0.7);
}

function drawHearth(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const kelvin = 1800 + ((((sim.encoderSteps % 8) + 8) % 8) * 150);
  const warmth = 0.45 + 0.35 * Math.sin(timeSec * 1.4);

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("HEARTH · AMBIENT LAMP", pad, pad);

  // 5×5 warm ember matrix preview on left
  const gridX = pad;
  const gridY = Math.round(h * 0.24);
  const cell = Math.round(Math.min(w * 0.36, h * 0.54) / 5);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const dist = Math.hypot(r - 2, c - 2);
      const glow = Math.max(0.18, 1 - dist * 0.26 + Math.sin(timeSec * 2 + r + c) * 0.08);
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = Math.min(1, glow * (0.65 + warmth * 0.35));
      ctx.beginPath();
      ctx.arc(gridX + c * cell + cell * 0.5, gridY + r * cell + cell * 0.5, cell * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Color temperature & calm readout on right
  const rx = gridX + cell * 5 + 24;
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.16)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${kelvin}K`, rx, h * 0.42);

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.064)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(kelvin < 2200 ? "CANDLE EMBER" : kelvin < 2600 ? "WARM HONEY" : "SOFT DAWN", rx, h * 0.6);

  ctx.textBaseline = "bottom";
  ctx.fillText("TURN KNOB TO SHIFT WARMTH", pad, h - pad * 0.7);
}

function drawChit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
): void {
  const pad = Math.round(w * 0.065);
  const chitNum = String(42 + sim.completedCount).padStart(3, "0");

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("CHIT · 58MM THERMAL", pad, pad);

  ctx.textAlign = "right";
  ctx.fillStyle = p.accent;
  ctx.fillText(`#${chitNum}`, w - pad, pad);
  ctx.textAlign = "left";

  // Ticket preview box
  const boxY = Math.round(h * 0.2);
  const boxH = Math.round(h * 0.58);
  ctx.fillStyle = p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, boxY, w - pad * 2, boxH, 8);
  ctx.fill();

  const lines = [
    "TODAY'S MISSION",
    "· BREW POUR-OVER",
    "· NO PHONE TIL 9AM",
    "· 25 MIN DEEP BLOCK",
  ];
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx === 0 ? p.accent : p.fg;
    ctx.font = `${idx === 0 ? 700 : 600} ${Math.round(h * 0.068)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = "top";
    ctx.fillText(line, pad + 16, boxY + 16 + idx * Math.round(h * 0.115));
  });

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.054)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText("PRESS KEY TO PRINT TICKET", pad, h - pad * 0.65);
  ctx.textAlign = "right";
  ctx.fillText("84% ROLL", w - pad, h - pad * 0.65);
  ctx.textAlign = "left";
}

function drawWaterMeter(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const gallons = 48219 + Math.max(0, sim.completedCount * 3);
  const leakSim = sim.completedCount % 3 === 2;

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("WATER METER · AI CAM", pad, pad);

  const pulse = 0.55 + 0.45 * Math.sin(timeSec * 3.5);
  ctx.fillStyle = leakSim ? "#FA511B" : "#38BDF8";
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.arc(w - pad - 6, pad + h * 0.032, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.168)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${gallons.toLocaleString("en-US")} GAL`, pad, h * 0.46);

  ctx.fillStyle = leakSim ? "#FA511B" : "#52C78E";
  ctx.font = `700 ${Math.round(h * 0.072)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    leakSim ? "3AM FLOW ALERT · CHECK TOILET" : "0.0 GPM OVERNIGHT · NO LEAK",
    pad,
    h - pad * 0.75,
  );
}

function drawPrintWatcher(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const alertMode = !sim.isRunning || sim.completedCount % 3 === 2;

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("3D PRINT WATCHER", pad, pad);

  ctx.textAlign = "right";
  ctx.fillStyle = alertMode ? "#FA511B" : "#52C78E";
  ctx.fillText(alertMode ? "STOP SENT" : "PLUG ARMED", w - pad, pad);
  ctx.textAlign = "left";

  ctx.fillStyle = alertMode ? "#FA511B" : p.fg;
  ctx.font = `700 ${Math.round(h * 0.165)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(alertMode ? "SPAGHETTI!" : "LAYER 142 · OK", pad, h * 0.42);

  // Confidence bar
  const barY = Math.round(h * 0.6);
  const barW = w - pad * 2;
  ctx.fillStyle = p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, barY, barW, 14, 4);
  ctx.fill();
  ctx.fillStyle = alertMode ? "#FA511B" : "#52C78E";
  ctx.beginPath();
  ctx.roundRect(pad, barY, Math.round(barW * (alertMode ? 0.94 : 0.98)), 14, 4);
  ctx.fill();

  const nextCheck = 180 - (Math.floor(timeSec) % 180);
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.058)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText(
    alertMode ? "SMART PLUG CUT · CHECK BED" : `AI CHECK 98% · NEXT IN ${nextCheck}S`,
    pad,
    h - pad * 0.7,
  );
}

function drawAirMonitor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);
  const stuffy = sim.completedCount % 2 === 1;
  const co2 = stuffy
    ? 1340 + Math.round(Math.sin(timeSec * 0.8) * 18)
    : 740 + Math.round(Math.sin(timeSec * 0.8) * 12);

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.062)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText("SCD-40 TRUE CO2", pad, pad);

  ctx.textAlign = "right";
  ctx.fillStyle = stuffy ? "#FA511B" : "#52C78E";
  ctx.fillText(stuffy ? "STUFFY" : "FRESH", w - pad, pad);
  ctx.textAlign = "left";

  ctx.fillStyle = stuffy ? "#FA511B" : p.fg;
  ctx.font = `700 ${Math.round(h * 0.21)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(`${co2} PPM`, pad, h * 0.42);

  // Actionable cue pill
  const pillY = Math.round(h * 0.6);
  ctx.fillStyle = stuffy ? "rgba(250, 81, 27, 0.24)" : p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, pillY, w - pad * 2, Math.round(h * 0.16), 6);
  ctx.fill();
  ctx.fillStyle = stuffy ? "#FA511B" : "#52C78E";
  ctx.font = `700 ${Math.round(h * 0.078)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(
    stuffy ? "→ OPEN A WINDOW" : "AIR CLEAR · GOOD FOCUS",
    pad + 12,
    pillY + Math.round(h * 0.08),
  );

  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  ctx.fillText("71°F · 46% RH · PRESS MUTE TO TEST", pad, h - pad * 0.65);
}

function drawCustom(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Palette,
  design: DeviceDesign,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const pad = Math.round(w * 0.065);

  // Code header & live status dot
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${Math.round(h * 0.06)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText(design.code.toUpperCase(), pad, pad);

  const pulse = sim.isRunning ? 0.5 + 0.5 * Math.sin(timeSec * 4.5) : 1;
  ctx.fillStyle = sim.isRunning ? p.accent : p.secondary;
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.arc(w - pad - 6, pad + h * 0.03, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Custom headline
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.145)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "middle";
  const headline = (design.display.headline || design.name).slice(0, 14);
  ctx.fillText(headline, pad, h * 0.34);

  // Interactive gauge driven by encoderSteps & timerMinutes
  const level = (((sim.encoderSteps * 6 + sim.timerMinutes * 2) % 100) + 100) % 100;
  const barY = Math.round(h * 0.53);
  const barW = w - pad * 2;
  ctx.fillStyle = p.surface;
  ctx.beginPath();
  ctx.roundRect(pad, barY, barW, 18, 5);
  ctx.fill();

  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.roundRect(pad, barY, Math.max(12, Math.round((barW * level) / 100)), 18, 5);
  ctx.fill();

  // Numeric readout & subline
  ctx.fillStyle = p.fg;
  ctx.font = `700 ${Math.round(h * 0.09)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "top";
  ctx.fillText(`${String(level).padStart(2, "0")}% · ${formatClock(sim.timerMinutes * 60)}`, pad, barY + 28);

  ctx.fillStyle = p.muted;
  ctx.font = `500 ${Math.round(h * 0.056)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = "bottom";
  const sub = (design.display.subline || design.tagline).slice(0, 32);
  ctx.fillText(sub, pad, h - pad * 0.7);
}

/**
 * Renders the live interactive screen onto a 2D canvas used as a Three.js CanvasTexture.
 */
export function drawDeviceDisplay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  design: DeviceDesign,
  sim: DeviceSimulationState,
  timeSec: number,
): void {
  const palette = getPalette(design.display.tech, design.display.accentHex);

  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  switch (design.display.theme) {
    case "beacon":
      drawBeacon(ctx, width, height, palette, sim, timeSec);
      break;
    case "loom":
      drawLoom(ctx, width, height, palette, sim, timeSec);
      break;
    case "touchstone":
      drawTouchstone(ctx, width, height, palette, sim, timeSec);
      break;
    case "hearth":
      drawHearth(ctx, width, height, palette, sim, timeSec);
      break;
    case "chit":
      drawChit(ctx, width, height, palette, sim);
      break;
    case "sidequest":
      drawSidequest(ctx, width, height, palette, sim, timeSec);
      break;
    case "lodestone":
      drawLodestone(ctx, width, height, palette, sim, timeSec);
      break;
    case "plinth":
      drawPlinth(ctx, width, height, palette, sim, timeSec);
      break;
    case "chordling":
      drawChordling(ctx, width, height, palette, sim, timeSec);
      break;
    case "daybreak":
      drawDaybreak(ctx, width, height, palette, sim);
      break;
    case "bloom":
      drawBloom(ctx, width, height, palette, sim, timeSec);
      break;
    case "whyfinder":
      drawWhyfinder(ctx, width, height, palette, sim, timeSec);
      break;
    case "watermeter":
      drawWaterMeter(ctx, width, height, palette, sim, timeSec);
      break;
    case "printwatcher":
      drawPrintWatcher(ctx, width, height, palette, sim, timeSec);
      break;
    case "airmonitor":
      drawAirMonitor(ctx, width, height, palette, sim, timeSec);
      break;
    case "custom":
    default:
      drawCustom(ctx, width, height, palette, design, sim, timeSec);
      break;
  }

  drawPaperOrPixelOverlay(ctx, width, height, design.display.tech);
  ctx.restore();
}
