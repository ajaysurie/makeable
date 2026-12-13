import type { DeviceDesign } from "@/types/hardware";

export const STARTER_PRESETS: DeviceDesign[] = [
  {
    id: "side-quest",
    code: "SQ–01",
    name: "Side Quest",
    categoryLabel: "POCKET COMPANION",
    tagline: "Offline trail & neighborhood adventure deck with a crisp click-wheel and mechanical confirm keys.",
    prompt:
      "A ceramic-white pocket field companion for family walks and weekend side quests: twist the knurled dial to pick a mission, tap DONE on a tactile Choc key to chime and stamp progress.",
    form: "field",
    finish: "ceramic",
    dimensions: { width: 118, depth: 76, height: 24, radius: 10, wall: 2.4 },
    sparkVibe: 3,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "sidequest",
      resolution: [128, 64],
      headline: "SIDE QUEST",
      subline: "MT. CEDAR TRAIL",
      accentHex: "#FF5A1F",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 3,
      keyLabels: ["START", "SKIP", "DONE"],
      accentKeyIndex: 2,
    },
    modules: {
      computeId: "feather-esp32s3",
      displayId: "oled-13",
      encoderId: "stemma-encoder",
      keysId: "kailh-choc-keys",
      sensorIds: [],
      audioId: "piezo-buzzer",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    silkscreenTop: "SQ–01 // SIDE QUEST",
    firmwareStack: "CircuitPython 9 (adafruit_displayio_sh1107 + seesaw)",
    firmwareSnippet: `import board, digitalio, pwmio, time
from adafruit_seesaw import seesaw, rotaryio

# Bridge A0 on STEMMA Encoder -> 0x37 (0x36 is Feather fuel gauge)
i2c = board.STEMMA_I2C()
enc_board = seesaw.Seesaw(i2c, addr=0x37)
encoder = rotaryio.IncrementalEncoder(enc_board)

QUESTS = [
    ("MT. CEDAR TRAIL", "Find 3 mossy stones"),
    ("FERN GULLY", "Spot a red-tailed hawk"),
    ("RIDGE BENCH", "Sketch the horizon"),
    ("CREEK BRIDGE", "Skip a flat stone x3"),
]

idx = 0
last_pos = encoder.position
while True:
    pos = encoder.position
    if pos != last_pos:
        idx = (idx + (pos - last_pos)) % len(QUESTS)
        last_pos = pos
        print("QUEST:", QUESTS[idx][0], "-", QUESTS[idx][1])
    time.sleep(0.02)`,
    printFilament: "PLA Matte",
    printHoursEst: 3.4,
    printGramsEst: 68,
    honestLimits: [
      "Bridge the A0 address jumper on the STEMMA QT encoder (0x36 → 0x37) so it does not collide with the Feather's fuel gauge.",
      "1.3\" OLED is crisp in shade and dusk, though direct noon sun requires cupping a hand over the bezel.",
      "Soldering 8 pins on the Choc switch sockets and 2 leads on the piezo takes ~15 minutes at the bench.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "lodestone",
    code: "LS–02",
    name: "Lodestone",
    categoryLabel: "WAYFINDER RELIC",
    tagline: "Zero-solder translucent compass puck that unlocks hidden trail bearings via NFC quest stickers.",
    prompt:
      "A frosted polycarbonate round compass relic built around M5Stack Dial — tap an NTAG215 sticker to load a waypoint bearing, twist the outer bezel ring to inspect distance and clues.",
    form: "dial",
    finish: "polycarbonate",
    dimensions: { width: 86, depth: 86, height: 34, radius: 43, wall: 2.6 },
    sparkVibe: 4,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "ips",
      theme: "lodestone",
      resolution: [240, 240],
      headline: "NORTH 014°",
      subline: "PINE RIDGE CACHE",
      accentHex: "#38BDF8",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "m5stack-dial",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["lsm303agr", "ntag215-pack"],
      audioId: null,
      batteryId: "lipo-500",
      useMagnets: false,
    },
    silkscreenTop: "LS–02 // LODESTONE",
    firmwareStack: "Arduino / PlatformIO (M5Dial + Adafruit_LSM303AGR)",
    firmwareSnippet: `#include <M5Dial.h>
#include <Adafruit_LSM303AGR_Mag.h>

Adafruit_LSM303AGR_Mag_Unified mag(12345);

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, true); // encoder + built-in RFID
  mag.begin();
}

void loop() {
  M5Dial.update();
  sensors_event_t ev;
  mag.getEvent(&ev);
  float heading = atan2(ev.magnetic.y, ev.magnetic.x) * 180.0f / PI;
  if (heading < 0) heading += 360.0f;
  M5Dial.Display.drawCenterString(String((int)heading) + " deg", 120, 108);
  delay(80);
}`,
    printFilament: "PETG + TPU Bumper",
    printHoursEst: 2.6,
    printGramsEst: 54,
    honestLimits: [
      "Keep magnetic mounts off this build — ferrous hardware near the LSM303AGR skews compass headings.",
      "M5Stack Dial integrates the 240×240 round screen, rotary ring, buzzer, and RFID reader, so zero soldering is required.",
      "500mAh LiPo delivers ~3.5 hours of continuous screen-on trail use; dim backlight to 45% to double runtime.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },
  {
    id: "plinth",
    code: "PL–03",
    name: "Plinth",
    categoryLabel: "DESK FOCUS MONOLITH",
    tagline: "Calm oiled-walnut e-paper focus timer that sits silently beneath your monitor for weeks per charge.",
    prompt:
      "A warm walnut desk wedge with a glare-free 2.9-inch grayscale e-ink screen and a single heavy brass knurled knob for setting deep-work blocks without notifications.",
    form: "desk",
    finish: "walnut",
    dimensions: { width: 128, depth: 62, height: 42, radius: 6, wall: 3.0 },
    sparkVibe: 1,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "eink",
      theme: "plinth",
      resolution: [296, 128],
      headline: "45:00 DEEP",
      subline: "NO DISTRACTIONS",
      accentHex: "#1F2937",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "feather-esp32s3",
      displayId: "eink-29-wing",
      encoderId: "stemma-encoder",
      keysId: null,
      sensorIds: [],
      audioId: "drv2605l-haptic",
      batteryId: "lipo-2000",
      useMagnets: false,
    },
    silkscreenTop: "PL–03 // PLINTH",
    firmwareStack: "CircuitPython 9 (adafruit_il0373 + seesaw + drv2605)",
    firmwareSnippet: `import board, time
from adafruit_seesaw import seesaw, rotaryio
import adafruit_drv2605

i2c = board.STEMMA_I2C()
enc = seesaw.Seesaw(i2c, addr=0x37)  # A0 bridged
knob = rotaryio.IncrementalEncoder(enc)
haptic = adafruit_drv2605.DRV2605(i2c)

minutes = 45
last = knob.position
while True:
    pos = knob.position
    if pos != last:
        minutes = max(5, min(90, minutes + (pos - last) * 5))
        last = pos
        haptic.sequence[0] = adafruit_drv2605.Effect(1)  # crisp click
        haptic.play()
    time.sleep(0.03)`,
    printFilament: "PLA Matte",
    printHoursEst: 4.1,
    printGramsEst: 92,
    honestLimits: [
      "E-ink refreshes take ~1.5 seconds; update once per minute rather than ticking every second.",
      "Bridge A0 on the STEMMA encoder (0x36 → 0x37) to clear the Feather's onboard fuel gauge.",
      "CNC-milled walnut shell is optional — wood-filled matte PLA prints the exact same wedge at home for $3.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "chordling",
    code: "CH–04",
    name: "Chordling",
    categoryLabel: "POCKET SYNTH TOY",
    tagline: "Anodized pocket chord strummer and lo-fi beat machine powered by RP2040 dual-core audio.",
    prompt:
      "A brushed aluminum field synth with 4 low-profile mechanical Choc chord keys, a Bourns detent BPM/scale encoder, a slim 0.91-inch strip OLED, and an I2S oval speaker.",
    form: "field",
    finish: "aluminum",
    dimensions: { width: 112, depth: 62, height: 24, radius: 7, wall: 2.2 },
    sparkVibe: 4,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "chordling",
      resolution: [128, 32],
      headline: "F MAJ7 · 96 BPM",
      subline: "LO-FI TAPE KIT",
      accentHex: "#F97316",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 4,
      keyLabels: ["I", "IV", "V", "vi"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "feather-rp2040",
      displayId: "oled-091",
      encoderId: "bourns-pec11r",
      keysId: "kailh-choc-keys",
      sensorIds: [],
      audioId: "max98357a-speaker",
      batteryId: "lipo-500",
      useMagnets: false,
    },
    silkscreenTop: "CH–04 // CHORDLING",
    firmwareStack: "CircuitPython 9 (synthio + audiobusio I2S)",
    firmwareSnippet: `import board, audiobusio, synthio, keypad

audio = audiobusio.I2SOut(board.D10, board.D11, board.D12)
synth = synthio.Synthesizer(sample_rate=22050)
audio.play(synth)

CHORDS = [
    [60, 64, 67, 71],  # Cmaj7
    [65, 69, 72, 76],  # Fmaj7
    [67, 71, 74, 77],  # G7
    [57, 60, 64, 67],  # Am7
]
keys = keypad.Keys((board.D5, board.D6, board.D9, board.D13), value_when_pressed=False)
while True:
    ev = keys.events.get()
    if ev and ev.pressed:
        synth.release_all()
        synth.press([synthio.Note(synthio.midi_to_hz(n)) for n in CHORDS[ev.key_number]])`,
    printFilament: "PETG",
    printHoursEst: 3.1,
    printGramsEst: 61,
    honestLimits: [
      "Power the MAX98357A VIN pin directly from the LiPo BAT rail so bass transients never brown out the 3.3V regulator.",
      "Zero Wi-Fi/BLE radio by design — RP2040 keeps synth latency rock-steady and avoids RF hum in the amp.",
      "Expect ~20 solder joints across the 4 Choc sockets, Bourns encoder, and I2S amp breakout.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "daybreak",
    code: "DB–05",
    name: "Daybreak",
    categoryLabel: "MAGNETIC WALL TILE",
    tagline: "Ultra-thin magnetic fridge weather & morning transit tile that sleeps 99.8% of the day.",
    prompt:
      "A crisp matte-white 112mm square magnetic e-paper tile for the refrigerator: wakes on Wi-Fi every 30 minutes to refresh rain forecast and next bus departure, then sleeps for months.",
    form: "tile",
    finish: "pla",
    dimensions: { width: 112, depth: 112, height: 17, radius: 12, wall: 2.2 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "eink",
      theme: "daybreak",
      resolution: [400, 300],
      headline: "62°F PARTLY CLEAR",
      subline: "BUS 44 IN 6 MIN",
      accentHex: "#0F172A",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["SYNC"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: "eink-42-waveshare",
      encoderId: null,
      keysId: null,
      sensorIds: [],
      audioId: null,
      batteryId: "lipo-2000",
      useMagnets: true,
    },
    silkscreenTop: "DB–05 // DAYBREAK",
    firmwareStack: "ESPHome / Arduino ESP32 Deep Sleep + GxEPD2",
    firmwareSnippet: `#include <WiFi.h>
#include <GxEPD2_BW.h>

constexpr uint64_t SLEEP_US = 30ULL * 60ULL * 1000000ULL; // 30 min

void setup() {
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  // Fetch Open-Meteo + GTFS transit JSON, paint 400x300 buffer, hibernate panel
  esp_sleep_enable_timer_wakeup(SLEEP_US);
  esp_deep_sleep_start();
}
void loop() {}`,
    printFilament: "PLA Matte",
    printHoursEst: 3.8,
    printGramsEst: 74,
    honestLimits: [
      "XIAO ESP32S3 has no mounting holes — print the snap-in cradle and add two 220kΩ resistors to A0 for battery voltage.",
      "4.2\" Waveshare SPI harness requires 8 tidy solder joints to XIAO pads.",
      "Real-world runtime hits 2–4 months on 2000mAh LiPo only if refresh interval stays at 30 minutes or longer.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },
  {
    id: "bloom",
    code: "BL–06",
    name: "Bloom",
    categoryLabel: "RITUAL BREW TIMER",
    tagline: "Weighted aluminum pour-over coffee & tea dial with tactile 5-second detents and gentle chime cues.",
    prompt:
      "A compact machined-look aluminum countertop dial for pour-over coffee: twist the Bourns encoder to pick V60, Kalita, or Oolong, press to start the 45-second bloom and pulse pours.",
    form: "dial",
    finish: "aluminum",
    dimensions: { width: 84, depth: 84, height: 36, radius: 42, wall: 2.6 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "bloom",
      resolution: [128, 64],
      headline: "00:45 BLOOM",
      subline: "POUR TO 60G · V60",
      accentHex: "#D97706",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: "oled-13",
      encoderId: "bourns-pec11r",
      keysId: null,
      sensorIds: [],
      audioId: "piezo-buzzer",
      batteryId: "lipo-500",
      useMagnets: false,
    },
    silkscreenTop: "BL–06 // BLOOM",
    firmwareStack: "Arduino ESP32 (U8g2 SH1107 + RotaryEncoder)",
    firmwareSnippet: `struct Stage { const char* label; int secs; int targetG; };
const Stage V60[] = {
  {"BLOOM", 45, 60},
  {"POUR 1", 45, 160},
  {"POUR 2", 45, 250},
  {"DRAWDOWN", 45, 250},
};
// Encoder twist picks recipe; encoder push starts stage countdown + 2.4kHz piezo pip.`,
    printFilament: "PETG",
    printHoursEst: 2.5,
    printGramsEst: 52,
    honestLimits: [
      "Keep splash gaskets or conformal coating on the encoder nut — kitchen steam and coffee drips love unsealed shafts.",
      "Silicone feet on the base are essential so twisting the Bourns detent knob never spins the puck on granite.",
      "XIAO ESP32S3 + Bourns PEC11R + piezo needs ~13 straightforward wire-to-pad solder joints.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "whyfinder",
    code: "WF–07",
    name: "Whyfinder",
    categoryLabel: "FIELD SCIENCE TRICORDER",
    tagline: "Kid-proof translucent nature tricorder that measures laser distance, barometric altitude, and VOC air.",
    prompt:
      "A frosted translucent handheld science scanner for curious kids: built-in color IPS screen on a Reverse TFT Feather, VL53L0X laser tape measure, BME680 weather sniffer, and a 7-LED specimen flashlight.",
    form: "field",
    finish: "polycarbonate",
    dimensions: { width: 122, depth: 54, height: 24, radius: 10, wall: 2.6 },
    sparkVibe: 5,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "ips",
      theme: "whyfinder",
      resolution: [240, 135],
      headline: "DIST 412 MM",
      subline: "21.4°C · AIR PURE",
      accentHex: "#10B981",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 3,
      keyLabels: ["LASER", "AIR", "LIGHT"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "feather-esp32s3-tft",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["bme680", "vl53l0x", "neopixel-jewel"],
      audioId: "piezo-buzzer",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    silkscreenTop: "WF–07 // WHYFINDER",
    firmwareStack: "CircuitPython 9 (adafruit_bme680 + vl53l0x + neopixel)",
    firmwareSnippet: `import board, time, neopixel
import adafruit_bme680, adafruit_vl53l0x

i2c = board.STEMMA_I2C()
bme = adafruit_bme680.Adafruit_BME680_I2C(i2c)
tof = adafruit_vl53l0x.VL53L0X(i2c)
lamp = neopixel.NeoPixel(board.D5, 7, brightness=0.35)

while True:
    print(f"DIST {tof.range} mm | {bme.temperature:.1f} C | {bme.relative_humidity:.0f}%")
    time.sleep(0.25)`,
    printFilament: "PETG + TPU Bumper",
    printHoursEst: 3.3,
    printGramsEst: 66,
    honestLimits: [
      "Place the BME680 in the vented front nose away from the Feather charger to prevent +2–4°C self-heating drift.",
      "Power the NeoPixel Jewel from the BAT rail and cap brightness at 50% so it never browns out the screen or dazzles eyes.",
      "Built-in Reverse TFT screen and 3 onboard buttons keep wiring down to 2 STEMMA cables plus 5 solder joints.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },
];

export const DEFAULT_DESIGN: DeviceDesign = STARTER_PRESETS[0];
