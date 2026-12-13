"use client";

import React, { useId } from "react";
import type { DeviceDesign, MaterialId } from "@/types/hardware";

export interface ObjectSvgFallbackProps {
  design: DeviceDesign;
  className?: string;
}

interface FinishPalette {
  light: string;
  mid: string;
  dark: string;
  stroke: string;
  highlight: string;
  translucent?: boolean;
  woodGrain?: boolean;
}

const FINISH_PALETTES: Record<MaterialId, FinishPalette> = {
  ceramic: {
    light: "#F8F6F0",
    mid: "#ECE8DF",
    dark: "#D7D2C6",
    stroke: "#8B877D",
    highlight: "#FFFFFF",
  },
  aluminum: {
    light: "#E4E7E6",
    mid: "#C5C9C8",
    dark: "#9FA4A2",
    stroke: "#6B706E",
    highlight: "#F4F7F6",
  },
  pla: {
    light: "#E5E2D8",
    mid: "#D5D1C6",
    dark: "#BEB9AC",
    stroke: "#7C796F",
    highlight: "#F3F1EA",
  },
  polycarbonate: {
    light: "#E8EFEA",
    mid: "#D3DDD7",
    dark: "#B4C2BC",
    stroke: "#6E7B76",
    highlight: "#F7FBF9",
    translucent: true,
  },
  walnut: {
    light: "#86573A",
    mid: "#68412B",
    dark: "#472B1B",
    stroke: "#362014",
    highlight: "#A26E4D",
    woodGrain: true,
  },
};

function LanternIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const pedPalette =
    design.finish === "walnut" ? FINISH_PALETTES.walnut : palette;
  const hasNeedle = Boolean(design.features?.hasServoNeedle);

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.22" />
          <stop offset="58%" stopColor="#232421" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-ped`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={pedPalette.dark} />
          <stop offset="30%" stopColor={pedPalette.light} />
          <stop offset="68%" stopColor={pedPalette.mid} />
          <stop offset="100%" stopColor={pedPalette.dark} />
        </linearGradient>
        <linearGradient id={`${uid}-brass`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8E6B3A" />
          <stop offset="28%" stopColor="#DFBE84" />
          <stop offset="62%" stopColor="#BA9257" />
          <stop offset="100%" stopColor="#7C5C30" />
        </linearGradient>
        <linearGradient id={`${uid}-opal`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E6DCC6" />
          <stop offset="24%" stopColor="#FFF8E8" />
          <stop offset="60%" stopColor="#F5EBDA" />
          <stop offset="100%" stopColor="#DDD2BC" />
        </linearGradient>
        <linearGradient id={`${uid}-glow`} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#FF954B" stopOpacity="0.92" />
          <stop offset="48%" stopColor="#FFE09E" stopOpacity="0.82" />
          <stop offset="66%" stopColor="#FFF5DA" stopOpacity="0.58" />
          <stop offset="76%" stopColor="#CFC5AC" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#CFC5AC" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="62%" r="48%">
          <stop offset="0%" stopColor="#FFB85C" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#FFB85C" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFB85C" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${uid}-chimney-clip`}>
          <path d="M124 166 L124 72 C124 44 139 29 160 29 C181 29 196 44 196 72 L196 166 Z" />
        </clipPath>
      </defs>

      {/* Soft ambient warm glow halo */}
      <ellipse cx="160" cy="116" rx="76" ry="74" fill={`url(#${uid}-aura)`} />

      {/* Grounded contact shadow */}
      <ellipse cx="160" cy="212" rx="64" ry="11" fill={`url(#${uid}-shadow)`} />

      {/* Turned wooden / ceramic pedestal foot */}
      <path
        d="M123 171 L197 171 L202 182 L202 203 C202 208 196 212 186 212 L134 212 C124 212 118 208 118 203 L118 182 Z"
        fill={`url(#${uid}-ped)`}
        stroke={pedPalette.stroke}
        strokeWidth="1.15"
      />
      {/* Brass base weight hairline reveal */}
      <path
        d="M120 203.5 Q160 208.5 200 203.5"
        fill="none"
        stroke={`url(#${uid}-brass)`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Satin brass knurled dimmer collar */}
      <rect
        x="121.5"
        y="164"
        width="77"
        height="8.5"
        rx="2"
        fill={`url(#${uid}-brass)`}
        stroke="#785A30"
        strokeWidth="0.9"
      />
      {/* Subtle vertical knurling lines */}
      {Array.from({ length: 13 }).map((_, idx) => {
        const x = 127 + idx * 5.5;
        return (
          <line
            key={x}
            x1={x}
            y1="165.2"
            x2={x}
            y2="171.3"
            stroke="#6C4E26"
            strokeOpacity="0.4"
            strokeWidth="0.7"
          />
        );
      })}
      {/* Dark enamel index line */}
      <rect x="159.2" y="165" width="1.8" height="6.5" rx="0.6" fill="#1E1E1C" />

      {/* Fluted opal glass chimney */}
      <path
        d="M124 164 L124 72 C124 44 139 29 160 29 C181 29 196 44 196 72 L196 164 Z"
        fill={`url(#${uid}-opal)`}
        stroke="#B8AE9A"
        strokeWidth="1.15"
      />

      {/* Warm internal lower two-thirds light core */}
      <g clipPath={`url(#${uid}-chimney-clip)`}>
        <rect x="128" y="42" width="64" height="123" fill={`url(#${uid}-glow)`} />
        {/* Luminous inner core column */}
        <rect
          x="145"
          y="74"
          width="30"
          height="90"
          rx="12"
          fill="#FFE4A8"
          fillOpacity="0.45"
        />
        {/* Meniscus soft highlight band */}
        <ellipse
          cx="160"
          cy="86"
          rx="31"
          ry="4.5"
          fill="#FFF7E2"
          fillOpacity="0.72"
        />
        {/* 9 visible architectural flutes tapering near crown */}
        {[-29, -22, -15, -8, 0, 8, 15, 22, 29].map((dx) => {
          const edgeFactor = 1 - Math.abs(dx) / 36;
          return (
            <path
              key={dx}
              d={`M ${160 + dx} 162 L ${160 + dx * 0.96} ${58 - edgeFactor * 14}`}
              stroke={dx < 0 ? "#FFFFFF" : "#A69B85"}
              strokeOpacity={dx < 0 ? 0.52 : 0.28}
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          );
        })}
        {/* Soft specular rim on upper-left dome */}
        <path
          d="M133 65 C135 46 144 37 154 35"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.78"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>

      {/* Optional crossbreed brass/vermilion needle indicator */}
      {hasNeedle && (
        <g transform="translate(160 154)">
          <line
            x1="0"
            y1="2"
            x2="19"
            y2="-24"
            stroke="#D94B2B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="0" cy="2" r="4" fill="#BA9257" stroke="#6B502A" strokeWidth="0.8" />
        </g>
      )}
    </>
  );
}

function GaugeIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const wallMounted = Boolean(design.features?.wallMounted);
  const unitLabel = (design.features?.gaugeUnitLabel ?? "CM").toUpperCase();
  const useBrassBezel = design.finish !== "walnut" && design.finish !== "aluminum";
  const cx = 160;
  const cy = wallMounted ? 118 : 112;
  const outerR = 72;
  const dialR = 60.5;
  // 63% across -75°..+75° = +19.5° clockwise from vertical
  const needleAngleDeg = -75 + 150 * 0.63;

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.22" />
          <stop offset="65%" stopColor="#232421" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-bezel`} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor={useBrassBezel ? "#E1C28A" : palette.light} />
          <stop offset="48%" stopColor={useBrassBezel ? "#BA9257" : palette.mid} />
          <stop offset="100%" stopColor={useBrassBezel ? "#856436" : palette.dark} />
        </linearGradient>
        <radialGradient id={`${uid}-face`} cx="44%" cy="38%" r="64%">
          <stop offset="0%" stopColor="#F6F2E7" />
          <stop offset="76%" stopColor="#EEE9DB" />
          <stop offset="100%" stopColor="#DFD9C8" />
        </radialGradient>
      </defs>

      {/* Ground shadow */}
      <ellipse
        cx={cx}
        cy={wallMounted ? 204 : 201}
        rx={wallMounted ? 52 : 66}
        ry="10"
        fill={`url(#${uid}-shadow)`}
      />

      {/* Two folded brass easel feet (hidden when wall-mounted) */}
      {!wallMounted && (
        <g>
          <path
            d="M126 170 L118 197 L133 197"
            fill="none"
            stroke="#9C7843"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M194 170 L202 197 L187 197"
            fill="none"
            stroke="#9C7843"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse cx="120" cy="199" rx="6" ry="2.2" fill="#2A2B28" />
          <ellipse cx="200" cy="199" rx="6" ry="2.2" fill="#2A2B28" />
        </g>
      )}

      {/* Subtle rear housing depth shoulder */}
      <circle cx={cx + 3.5} cy={cy + 2} r={outerR} fill={palette.dark} opacity="0.6" />

      {/* Thin circular brass bezel */}
      <circle
        cx={cx}
        cy={cy}
        r={outerR}
        fill={`url(#${uid}-bezel)`}
        stroke={useBrassBezel ? "#7B5C31" : palette.stroke}
        strokeWidth="1.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={dialR + 2.5}
        fill="none"
        stroke="#272820"
        strokeOpacity="0.16"
        strokeWidth="1"
      />

      {/* Archival cream paper dial face */}
      <circle cx={cx} cy={cy} r={dialR} fill={`url(#${uid}-face)`} />

      {/* Printed tick scale from -75° to +75° */}
      {Array.from({ length: 25 }).map((_, i) => {
        const deg = -75 + (150 / 24) * i;
        const rad = (deg * Math.PI) / 180;
        const major = i % 4 === 0;
        const rOut = 51.5;
        const rIn = major ? 43.5 : 47.5;
        const x1 = cx + Math.sin(rad) * rIn;
        const y1 = cy - Math.cos(rad) * rIn;
        const x2 = cx + Math.sin(rad) * rOut;
        const y2 = cy - Math.cos(rad) * rOut;
        return (
          <line
            key={deg}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#272820"
            strokeWidth={major ? "1.45" : "0.75"}
            strokeOpacity={major ? "0.9" : "0.52"}
            strokeLinecap="round"
          />
        );
      })}

      {/* Restrained printed labels */}
      <text
        x={cx - 32}
        y={cy - 10}
        textAnchor="middle"
        fontSize="6.5"
        fontFamily="monospace"
        fill="#4E4E46"
      >
        0
      </text>
      <text
        x={cx}
        y={cy - 33}
        textAnchor="middle"
        fontSize="6.5"
        fontFamily="monospace"
        fill="#4E4E46"
      >
        50
      </text>
      <text
        x={cx + 31}
        y={cy - 10}
        textAnchor="middle"
        fontSize="6.5"
        fontFamily="monospace"
        fill="#4E4E46"
      >
        100
      </text>

      {/* Physical unit glyph below shaft */}
      <text
        x={cx}
        y={cy + 27}
        textAnchor="middle"
        fontSize="8"
        fontWeight="600"
        letterSpacing="1.6"
        fontFamily="monospace"
        fill="#57574E"
      >
        {unitLabel}
      </text>
      <line
        x1={cx - 10}
        y1={cy + 36}
        x2={cx + 10}
        y2={cy + 36}
        stroke="#272820"
        strokeOpacity="0.18"
        strokeWidth="0.9"
      />

      {/* Tapered vermilion needle poised at 63% */}
      <g transform={`translate(${cx} ${cy}) rotate(${needleAngleDeg})`}>
        {/* Soft needle drop shadow */}
        <polygon
          points="-1.6,12 1.6,12 0.6,-48 -0.6,-48"
          transform="translate(2 2.5)"
          fill="#232421"
          fillOpacity="0.12"
        />
        <polygon points="-1.9,13 1.9,13 0.7,-49 0,-51 -0.7,-49" fill="#D94B2B" />
      </g>

      {/* Satin brass center hub + dark machined screw slot */}
      <circle cx={cx} cy={cy} r="7.5" fill="#C7A062" stroke="#7E5F33" strokeWidth="0.9" />
      <circle cx={cx} cy={cy} r="3.8" fill="#232421" />
      <line
        x1={cx - 2.3}
        y1={cy - 1.1}
        x2={cx + 2.3}
        y2={cy + 1.1}
        stroke="#6A6B65"
        strokeWidth="0.7"
      />

      {/* Mineral glass highlight crescent */}
      <path
        d={`M ${cx - 46} ${cy - 28} A 54 54 0 0 1 ${cx + 28} ${cy - 45}`}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.52"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </>
  );
}

function WandIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const upperLight =
    design.finish === "pla" || design.finish === "ceramic" ? "#E8E8E0" : palette.light;
  const upperDark =
    design.finish === "pla" || design.finish === "ceramic" ? "#CFD0C6" : palette.mid;

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.2" />
          <stop offset="65%" stopColor="#232421" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-upper`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={upperLight} />
          <stop offset="100%" stopColor={upperDark} />
        </linearGradient>
        <linearGradient id={`${uid}-grip`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#3B3E3A" />
          <stop offset="100%" stopColor="#242623" />
        </linearGradient>
        <linearGradient id={`${uid}-champagne`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D7CCB6" />
          <stop offset="55%" stopColor="#B8AC94" />
          <stop offset="100%" stopColor="#8E836D" />
        </linearGradient>
      </defs>

      {/* Diagonal ground shadow */}
      <ellipse
        cx="162"
        cy="182"
        rx="88"
        ry="15"
        transform="rotate(-18 162 182)"
        fill={`url(#${uid}-shadow)`}
      />

      {/* Ergonomic diagonal baton pointing upper-right */}
      <g transform="translate(158 122) rotate(-24)">
        {/* Rear lanyard tail eye */}
        <circle
          cx="-96"
          cy="1"
          r="9"
          fill="#323531"
          stroke="#212320"
          strokeWidth="1.2"
        />
        <circle cx="-96" cy="1" r="4.2" fill="#DBE1DE" />

        {/* Lower charcoal ergonomic grip half */}
        <path
          d="M-92 1 C-72 0 -46 -1 -12 -1 L80 -2 L90 12 C86 21 70 25 46 25 L-62 21 C-80 20 -92 14 -92 1 Z"
          fill={`url(#${uid}-grip)`}
          stroke="#1D1F1D"
          strokeWidth="1.15"
        />

        {/* Curved grip ribs along handle */}
        {Array.from({ length: 12 }).map((_, i) => {
          const x = -72 + i * 6.2;
          return (
            <line
              key={x}
              x1={x}
              y1="4"
              x2={x - 1.5}
              y2="18"
              stroke="#535751"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          );
        })}

        {/* Upper light warm-gray shell half */}
        <path
          d="M-92 1 C-91 -11 -78 -17 -58 -18 L24 -21 C52 -22 76 -21 90 -13 L84 3 L-92 2 Z"
          fill={`url(#${uid}-upper)`}
          stroke="#7A7C75"
          strokeWidth="1.1"
        />
        {/* Crisp upper spine highlight */}
        <path
          d="M-76 -12 L74 -15"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Longitudinal parting seam line */}
        <line
          x1="-89"
          y1="1.5"
          x2="82"
          y2="1"
          stroke="#232421"
          strokeOpacity="0.45"
          strokeWidth="1.1"
        />

        {/* Vermilion ergonomic thumb trigger on upper spine */}
        <rect
          x="10"
          y="-22.5"
          width="28"
          height="9"
          rx="4.2"
          fill="#F2572B"
          stroke="#B53814"
          strokeWidth="0.9"
        />
        <line
          x1="15"
          y1="-20"
          x2="33"
          y2="-20"
          stroke="#FF9776"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* 5-segment side LED bar on viewer flank */}
        {[0, 1, 2, 3, 4].map((idx) => (
          <rect
            key={idx}
            x={20 + idx * 7.8}
            y="6"
            width="5.2"
            height="3.2"
            rx="1.2"
            fill={idx < 3 ? "#FA511B" : "#4A4E49"}
          />
        ))}

        {/* Oblique smoked graphite optical nose with champagne aluminum bezel */}
        <g transform="translate(86 -1) rotate(12)">
          <ellipse
            cx="2"
            cy="0"
            rx="11"
            ry="20"
            fill="#202A2C"
            stroke={`url(#${uid}-champagne)`}
            strokeWidth="3.2"
          />
          {/* Twin optical lenses */}
          <ellipse cx="2.5" cy="-7" rx="5.2" ry="6.2" fill="#0F171A" stroke="#5D6B70" strokeWidth="0.8" />
          <ellipse cx="2.5" cy="7" rx="5.2" ry="6.2" fill="#0F171A" stroke="#FFF4DF" strokeWidth="1.35" />
          {/* Specular optical glints */}
          <circle cx="0.8" cy="-9" r="1.4" fill="#9BD1DF" fillOpacity="0.7" />
          <circle cx="0.8" cy="5" r="1.4" fill="#FFF7E2" fillOpacity="0.85" />
        </g>

        {/* Subtle ToF ranging indicator whisper */}
        <path
          d="M101 -3 L130 -11 L130 9 L101 2 Z"
          fill="#FFF2D6"
          fillOpacity="0.22"
        />
      </g>
    </>
  );
}

function TrayIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const glowColor = design.features?.ambientGlowHex ?? "#FFB03E";

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#232421" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.highlight} />
          <stop offset="42%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.dark} />
        </linearGradient>
        <radialGradient id={`${uid}-dish`} cx="46%" cy="42%" r="58%">
          <stop offset="0%" stopColor={palette.dark} stopOpacity="0.65" />
          <stop offset="56%" stopColor={palette.mid} />
          <stop offset="88%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.highlight} />
        </radialGradient>
        <linearGradient id={`${uid}-side`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={palette.dark} />
          <stop offset="32%" stopColor={palette.light} />
          <stop offset="72%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </linearGradient>
      </defs>

      {/* Soft elliptical ground shadow */}
      <ellipse cx="160" cy="154" rx="112" ry="38" fill={`url(#${uid}-shadow)`} />

      {/* Low concave dish outer lower skirt */}
      <path
        d="M52 123 C52 146 100 165 160 165 C220 165 268 146 268 123 L268 113 C268 136 220 155 160 155 C100 155 52 136 52 113 Z"
        fill={`url(#${uid}-side)`}
        stroke={palette.stroke}
        strokeWidth="1.1"
      />
      {/* Parting seam shadow line */}
      <path
        d="M53 121 C53 144 101 162 160 162 C219 162 267 144 267 121"
        fill="none"
        stroke="#232421"
        strokeOpacity="0.22"
        strokeWidth="0.9"
      />

      {/* Top concave rim ellipse */}
      <ellipse
        cx="160"
        cy="114"
        rx="108"
        ry="44"
        fill={`url(#${uid}-rim)`}
        stroke={palette.stroke}
        strokeWidth="1.1"
      />

      {/* Inner concave landing basin */}
      <ellipse cx="160" cy="116" rx="95" ry="37" fill={`url(#${uid}-dish)`} />

      {/* Warm glowing amber annular light ring tucked beneath inner bevel */}
      <ellipse
        cx="160"
        cy="115.5"
        rx="87.5"
        ry="33.5"
        fill="none"
        stroke={glowColor}
        strokeWidth="4.6"
        strokeOpacity="0.26"
      />
      <ellipse
        cx="160"
        cy="115.5"
        rx="87.5"
        ry="33.5"
        fill="none"
        stroke={glowColor}
        strokeWidth="2.1"
      />

      {/* Flat center landing deck contour */}
      <ellipse
        cx="160"
        cy="117"
        rx="58"
        ry="21.5"
        fill="none"
        stroke="#232421"
        strokeOpacity="0.08"
        strokeWidth="0.9"
      />

      {/* Central dark smoked optical thermal eye */}
      <ellipse cx="160" cy="117" rx="13" ry="6.2" fill="#283034" />
      <ellipse cx="160" cy="117" rx="9.2" ry="4.4" fill="#131E23" />
      <ellipse cx="157" cy="115.5" rx="2.8" ry="1.1" fill="#7CA0AD" fillOpacity="0.6" />

      {/* Long soft left-rim highlight */}
      <path
        d="M66 100 C84 82 122 72 166 72"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  );
}

function DeskIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const isChit = Boolean(design.features?.hasThermalPaperSlot);
  const hasDisplay = design.display.enabled;
  const hasEncoder = design.controls.hasEncoder;
  const isWalnut = design.finish === "walnut";

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#232421" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.mid} />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </linearGradient>
        <linearGradient id={`${uid}-brass`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8E6C3B" />
          <stop offset="35%" stopColor="#E0C084" />
          <stop offset="70%" stopColor="#BA9257" />
          <stop offset="100%" stopColor="#7A5A2F" />
        </linearGradient>
      </defs>

      <ellipse cx="160" cy="188" rx="92" ry="18" fill={`url(#${uid}-shadow)`} />

      {/* Angled desk wedge front skirt */}
      <path
        d="M66 154 L224 186 C230 187 236 184 240 179 L258 148 L258 124 L66 128 Z"
        fill={`url(#${uid}-front)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Angled desk wedge top face */}
      <path
        d="M88 86 L248 110 C256 111 260 118 256 125 L234 162 C230 168 222 170 214 169 L68 142 C61 141 58 134 62 128 L78 93 C81 88 84 85 88 86 Z"
        fill={`url(#${uid}-top)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
      />

      {isChit ? (
        <>
          {/* Thermal receipt tear-bar */}
          <path
            d="M108 97 L218 113 L213 121 L103 105 Z"
            fill="#C7CBC9"
            stroke="#7A7F7D"
            strokeWidth="0.9"
          />
          <line x1="106" y1="104" x2="214" y2="120" stroke="#BA9257" strokeWidth="2.2" />

          {/* Curled cream thermal paper ticket emerging */}
          <path
            d="M118 103 C119 72 128 51 144 43 L222 55 C208 64 201 85 201 115 Z"
            fill="#F8F3E8"
            stroke="#C9C0AE"
            strokeWidth="1.1"
          />
          {/* Printed receipt hairline typography */}
          <line x1="142" y1="59" x2="196" y2="67" stroke="#232421" strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="136" y1="70" x2="188" y2="78" stroke="#62635D" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="131" y1="80" x2="174" y2="86" stroke="#62635D" strokeOpacity="0.4" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="128" y1="90" x2="184" y2="98" stroke="#FA511B" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />

          {/* Single oversized vermilion PRINT mechanical key */}
          <path
            d="M144 127 L186 134 L179 148 L137 141 Z"
            fill="#FA511B"
            stroke="#AA3108"
            strokeWidth="1"
          />
          <path
            d="M144 127 L186 134 L182 141 L140 134 Z"
            fill="#FF6F3D"
          />
        </>
      ) : (
        <>
          {/* Recessed e-ink / OLED screen on Plinth or desk wedge */}
          {hasDisplay && (
            <g>
              <path
                d="M92 98 L178 111 L162 145 L76 132 Z"
                fill="#1C1E1C"
                stroke="#141614"
                strokeWidth="1"
              />
              <path
                d="M95 101 L173 113 L159 141 L81 129 Z"
                fill={design.display.tech === "eink" ? "#E9E6DC" : "#151916"}
              />
              {/* Crisp minimal clock graphics */}
              <line
                x1="101"
                y1="115"
                x2="152"
                y2="123"
                stroke={design.display.tech === "eink" ? "#232421" : "#D9F2DC"}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <line
                x1="97"
                y1="124"
                x2="132"
                y2="129.5"
                stroke={design.display.tech === "eink" ? "#62635D" : "#89B390"}
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Weighted brass / aluminum detent dial */}
          {hasEncoder && (
            <g transform="translate(208 134)">
              <ellipse cx="0" cy="8" rx="22" ry="13" fill="#232421" fillOpacity="0.22" />
              <path
                d="M-20 -4 L-20 7 C-20 14 -11 19 0 19 C11 19 20 14 20 7 L20 -4 Z"
                fill={isWalnut ? `url(#${uid}-brass)` : "#AEB3B1"}
                stroke={isWalnut ? "#76572D" : "#686D6B"}
                strokeWidth="1"
              />
              <ellipse
                cx="0"
                cy="-4"
                rx="20"
                ry="11.5"
                fill={isWalnut ? "#CFA969" : "#CFD3D1"}
                stroke={isWalnut ? "#8A6838" : "#777C7A"}
                strokeWidth="0.9"
              />
              <line
                x1="3"
                y1="-5"
                x2="12"
                y2="-11"
                stroke="#FA511B"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          )}
        </>
      )}
    </>
  );
}

function DialIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const isTouchstone = Boolean(design.features?.hasNfcLandingPad);

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.25" />
          <stop offset="68%" stopColor="#232421" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-body`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={palette.dark} />
          <stop offset="28%" stopColor={palette.light} />
          <stop offset="66%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </linearGradient>
        <linearGradient id={`${uid}-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.mid} />
        </linearGradient>
      </defs>

      <ellipse cx="160" cy="183" rx="88" ry="24" fill={`url(#${uid}-shadow)`} />

      {/* Turned cylindrical dial base */}
      <path
        d="M78 134 L78 164 C78 182 115 196 160 196 C205 196 242 182 242 164 L242 134 Z"
        fill={`url(#${uid}-body)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
      />
      {/* Parting seam hairline */}
      <path
        d="M78 148 C78 166 115 180 160 180 C205 180 242 166 242 148"
        fill="none"
        stroke="#232421"
        strokeOpacity="0.32"
        strokeWidth="1"
      />
      {/* Top deck */}
      <ellipse
        cx="160"
        cy="134"
        rx="82"
        ry="31"
        fill={`url(#${uid}-top)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
      />

      {isTouchstone ? (
        <>
          {/* Warm amber NFC halo + concentric brass rings */}
          <ellipse
            cx="160"
            cy="132"
            rx="46"
            ry="17.5"
            fill="#28211C"
            stroke="#FA9732"
            strokeWidth="2"
          />
          <ellipse cx="160" cy="132" rx="35" ry="13" fill="none" stroke="#BA9257" strokeWidth="1.2" />
          <ellipse cx="160" cy="132" rx="22" ry="8" fill="none" stroke="#BA9257" strokeWidth="1.1" />

          {/* Soft floating shadow cast by suspended token */}
          <ellipse cx="160" cy="131" rx="24" ry="8.5" fill="#140F0B" fillOpacity="0.4" />

          {/* Suspended oiled-walnut wooden story token */}
          <g transform="translate(160 80) rotate(-6)">
            <path
              d="M-36 0 L-36 12 C-36 19 -20 25 0 25 C20 25 36 19 36 12 L36 0 Z"
              fill="#5A3621"
              stroke="#3B2315"
              strokeWidth="1.1"
            />
            <ellipse
              cx="0"
              cy="0"
              rx="36"
              ry="13.5"
              fill="#845538"
              stroke="#482B1A"
              strokeWidth="1.05"
            />
            <ellipse cx="0" cy="0" rx="15" ry="5.6" fill="none" stroke="#D5B272" strokeWidth="1.6" />
          </g>
        </>
      ) : (
        <ellipse
          cx="160"
          cy="134"
          rx="32"
          ry="12.5"
          fill="#232421"
          fillOpacity="0.2"
          stroke={palette.highlight}
          strokeWidth="1"
        />
      )}

      {/* Subtle brass volume detent knob at lower rim if enabled */}
      {design.controls.hasEncoder && (
        <g transform="translate(160 156)">
          <ellipse cx="0" cy="4" rx="14" ry="6.5" fill="#7D5D31" />
          <ellipse cx="0" cy="0" rx="13.5" ry="6" fill="#CFA969" stroke="#856436" strokeWidth="0.9" />
          <line x1="0" y1="0" x2="6" y2="-3.5" stroke="#FA511B" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
    </>
  );
}

function FieldIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const isBeacon = Boolean(design.features?.hasAntenna);
  const isLoom = design.controls.keyCount === 4;
  const isTranslucent = Boolean(palette.translucent);

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#232421" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.mid} />
        </linearGradient>
        <linearGradient id={`${uid}-edge`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={palette.dark} />
          <stop offset="50%" stopColor={palette.mid} />
          <stop offset="100%" stopColor={palette.dark} />
        </linearGradient>
      </defs>

      <ellipse cx="164" cy="186" rx="96" ry="20" fill={`url(#${uid}-shadow)`} />

      {/* Stubby 915MHz LoRa SMA antenna mast for Beacon */}
      {isBeacon && (
        <g transform="translate(108 106)">
          {/* Brass SMA collar */}
          <rect x="-6.5" y="-12" width="13" height="12" rx="1.5" fill="#C49C5E" stroke="#7A5D31" strokeWidth="0.9" />
          {/* Matte black tapered antenna mast */}
          <path d="M-5.5 -12 L-4 -72 C-4 -76 4 -76 4 -72 L5.5 -12 Z" fill="#272928" stroke="#181918" strokeWidth="1" />
          {/* Vermilion RF band */}
          <rect x="-4.4" y="-65" width="8.8" height="3.2" rx="0.8" fill="#FA511B" />
        </g>
      )}

      {/* Pocket slab lower thickness */}
      <path
        d="M60 144 L216 184 C224 186 232 183 237 177 L264 140 L264 125 L60 130 Z"
        fill={`url(#${uid}-edge)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Pocket slab top surface */}
      <path
        d="M96 90 L256 122 C264 124 267 130 262 136 L236 169 C231 174 223 176 215 174 L63 139 C56 137 54 131 59 125 L84 95 C88 91 92 89 96 90 Z"
        fill={`url(#${uid}-top)`}
        fillOpacity={isTranslucent ? 0.88 : 1}
        stroke={palette.stroke}
        strokeWidth="1.15"
      />

      {/* Subtle exposed dark PCB traces for translucent polycarbonate (Loom) */}
      {isTranslucent && (
        <g opacity="0.34">
          <path d="M96 101 L240 130 L220 158 L76 128 Z" fill="#1F2422" />
          <line x1="112" y1="114" x2="195" y2="132" stroke="#9DB5A8" strokeWidth="0.9" />
          <line x1="106" y1="122" x2="178" y2="137" stroke="#9DB5A8" strokeWidth="0.9" />
        </g>
      )}

      {/* OLED screen inset */}
      {design.display.enabled && (
        <g>
          <path
            d="M96 101 L168 116 L148 144 L76 128 Z"
            fill="#171B18"
            stroke="#232421"
            strokeWidth="0.9"
          />
          <line
            x1="103"
            y1="115"
            x2="147"
            y2="124"
            stroke={isBeacon ? "#7AD7FA" : "#F5B47A"}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <line
            x1="97"
            y1="124"
            x2="133"
            y2="131.5"
            stroke="#A5B8AC"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Rotary encoder wheel */}
      {design.controls.hasEncoder && (
        <g transform="translate(212 128)">
          <ellipse cx="0" cy="5" rx="14" ry="8" fill="#8C918F" />
          <ellipse cx="0" cy="0" rx="13.5" ry="7.6" fill="#D5D9D7" stroke="#757A78" strokeWidth="0.9" />
          <line x1="1" y1="0" x2="8" y2="-4" stroke="#FA511B" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {/* Mechanical keys: 4 keys (2x2) for Loom, 3 keys for Beacon */}
      {isLoom ? (
        <g>
          {[
            { x: 170, y: 132, accent: true },
            { x: 194, y: 137, accent: false },
            { x: 158, y: 147, accent: false },
            { x: 182, y: 152, accent: false },
          ].map((k, idx) => (
            <path
              key={idx}
              d={`M${k.x} ${k.y} L${k.x + 18} ${k.y + 4} L${k.x + 11} ${k.y + 13} L${k.x - 7} ${k.y + 9} Z`}
              fill={k.accent ? "#FA511B" : "#343734"}
              stroke={k.accent ? "#AA3108" : "#1F211F"}
              strokeWidth="0.9"
            />
          ))}
        </g>
      ) : design.controls.keyCount > 0 ? (
        <g>
          {[0, 1, 2].slice(0, design.controls.keyCount).map((i) => {
            const kx = 166 + i * 21;
            const ky = 143 + i * 4.5;
            const isAccent = i === design.controls.accentKeyIndex;
            return (
              <path
                key={i}
                d={`M${kx} ${ky} L${kx + 15} ${ky + 3.2} L${kx + 9} ${ky + 11} L${kx - 6} ${ky + 7.8} Z`}
                fill={isAccent ? "#FA511B" : "#353835"}
                stroke={isAccent ? "#AA3108" : "#1E201E"}
                strokeWidth="0.9"
              />
            );
          })}
        </g>
      ) : null}
    </>
  );
}

function TileIllustration({
  design,
  uid,
  palette,
}: {
  design: DeviceDesign;
  uid: string;
  palette: FinishPalette;
}) {
  const glowHex = design.features?.ambientGlowHex ?? "#FA8231";
  const hasMatrix = Boolean(design.features?.hasAmbientLightMatrix) || !design.display.enabled;

  return (
    <>
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#232421" stopOpacity="0.22" />
          <stop offset="68%" stopColor="#232421" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#232421" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-amber`} cx="50%" cy="50%" r="52%">
          <stop offset="0%" stopColor={glowHex} stopOpacity="0.46" />
          <stop offset="60%" stopColor={glowHex} stopOpacity="0.16" />
          <stop offset="100%" stopColor={glowHex} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-tile`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.light} />
          <stop offset="100%" stopColor={palette.mid} />
        </linearGradient>
      </defs>

      <ellipse cx="160" cy="186" rx="88" ry="22" fill={`url(#${uid}-shadow)`} />

      {/* Thin tile base bevel */}
      <path
        d="M72 130 L160 176 L248 130 L248 143 L160 189 L72 143 Z"
        fill={palette.dark}
        stroke={palette.stroke}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      {/* Frosted square top deck in 3/4 isometric perspective */}
      <path
        d="M153 79 C157 77 163 77 167 79 L246 120 C250 122 250 128 246 130 L167 171 C163 173 157 173 153 171 L74 130 C70 128 70 122 74 120 Z"
        fill={`url(#${uid}-tile)`}
        stroke={palette.stroke}
        strokeWidth="1.15"
      />

      {hasMatrix ? (
        <>
          {/* Warm diffused hearth ember wash */}
          <ellipse cx="160" cy="124" rx="54" ry="28" fill={`url(#${uid}-amber)`} />
          {/* 5×5 warm amber isometric dot matrix */}
          {[-2, -1, 0, 1, 2].map((r) =>
            [-2, -1, 0, 1, 2].map((c) => {
              const dist = Math.hypot(r, c);
              const px = 160 + (c - r) * 12.2;
              const py = 123 + (c + r) * 6.3;
              const op = Math.max(0.28, 1 - dist * 0.24);
              return (
                <ellipse
                  key={`${r}-${c}`}
                  cx={px}
                  cy={py}
                  rx="3.4"
                  ry="2.1"
                  fill={dist < 1.5 ? "#FFC06D" : glowHex}
                  fillOpacity={op}
                />
              );
            }),
          )}
        </>
      ) : (
        <path
          d="M160 95 L212 122 L160 149 L108 122 Z"
          fill="#171A18"
          stroke="#232421"
          strokeWidth="0.9"
        />
      )}

      {/* Subtle corner pulse tactile button */}
      {design.controls.keyCount > 0 && (
        <ellipse
          cx="160"
          cy="158"
          rx="8"
          ry="4"
          fill="#FA511B"
          stroke="#AA3108"
          strokeWidth="0.8"
        />
      )}
    </>
  );
}

/**
 * Bespoke architectural industrial-design SVG vector silhouettes (4:3, viewBox 0 0 320 240)
 * for all 8 Detent form factors & 10 curated archetypes. Renders crisply on frame 0 while
 * offscreen WebGL product portraits load and crossfade seamlessly over it.
 */
export function ObjectSvgFallback({
  design,
  className = "h-full w-full",
}: ObjectSvgFallbackProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const palette = FINISH_PALETTES[design.finish] ?? FINISH_PALETTES.ceramic;
  const hasKidBumper = Boolean(design.features?.hasKidBumper);

  return (
    <svg
      viewBox="0 0 320 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {design.form === "lantern" && (
        <LanternIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "gauge" && (
        <GaugeIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "wand" && (
        <WandIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "tray" && (
        <TrayIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "desk" && (
        <DeskIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "dial" && (
        <DialIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "field" && (
        <FieldIllustration design={design} uid={uid} palette={palette} />
      )}
      {design.form === "tile" && (
        <TileIllustration design={design} uid={uid} palette={palette} />
      )}

      {/* Subtle architectural kid-bumper contour indicator if twisted for a 6-year-old */}
      {hasKidBumper && (
        <rect
          x="52"
          y="34"
          width="216"
          height="172"
          rx="32"
          stroke="#363A38"
          strokeOpacity="0.16"
          strokeWidth="2.5"
          strokeDasharray="6 6"
        />
      )}
    </svg>
  );
}
