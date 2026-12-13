import type { DeviceDesign } from "@/types/hardware";

export const STARTER_PRESETS: DeviceDesign[] = [
  {
    id: "touchstone",
    code: "TS–01",
    name: "Touchstone",
    categoryLabel: "NFC AUDIO & STORY DOCK",
    tagline:
      "Screen-free oiled-walnut story & music dock — drop a wooden token on the brass ring to play, twist the dial for volume.",
    prompt:
      "A screenless oiled-walnut bedside audio dock with a recessed concentric brass NFC landing pad, warm breathing amber light halo, knurled volume ring, and enclosed I2S speaker so kids or adults trigger stories and albums by setting down physical wooden tokens.",
    form: "dial",
    finish: "walnut",
    dimensions: { width: 94, depth: 94, height: 34, radius: 47, wall: 2.8 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "touchstone",
      resolution: [128, 64],
      headline: "TOUCHSTONE",
      subline: "DROP TOKEN TO PLAY",
      accentHex: "#F5A65B",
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
      displayId: null,
      encoderId: "stemma-encoder",
      keysId: null,
      sensorIds: ["ntag215-pack", "neopixel-jewel"],
      audioId: "max98357a-speaker",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasNfcLandingPad: true,
      hasAmbientLightMatrix: true,
      ambientGlowHex: "#F5A65B",
    },
    productBrief: {
      moment: "Screen-free bedtime stories, vinyl-like album rituals, and calm morning routines without unlocking a phone.",
      ritual:
        "Pick a carved wooden disc from the tray, set it onto the recessed brass ring, and watch the amber halo swell as audio begins. Lift the token to pause; twist the knurled bezel for volume.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app",
        "Kid-droppable (no loose magnets)",
      ],
      capabilityIds: ["nfc-tokens", "i2s-voice", "ambient-glow", "rotary-ring"],
      howItWorks: [
        "An RFID/NFC coil sits 2mm under the oiled-walnut landing pad and reads each token's unique NTAG215 UID.",
        "ESP32-S3 maps the UID to an MP3/WAV chapter or local stream and drives the MAX98357A 3W I2S amplifier + mini oval speaker.",
        "A diffused RGBW LED ring glows warm candlelight amber while playing and fades smoothly to sleep when the story ends.",
        "The STEMMA rotary dial adjusts volume with crisp detents and pushes down to skip chapters.",
      ],
      shoppingSlots: [
        {
          slotId: "ts-mcu",
          role: "Audio & NFC Brain",
          query: "ESP32-S3 Feather",
          preferredVendor: "adafruit",
          why: "Drives I2S audio, reads the NFC module over I2C, and charges the LiPo over USB-C.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "ts-nfc",
          role: "NFC Token Reader",
          query: "RFID NFC reader",
          preferredVendor: "adafruit",
          why: "Detects wooden tokens carrying $0.30 NTAG215 stickers right through the walnut top deck.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "ts-audio",
          role: "I2S Speaker & Amp",
          query: "MAX98357A I2S speaker",
          preferredVendor: "adafruit",
          why: "Warm, clear spoken voice and acoustic chimes with zero analog hum.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "ts-glow",
          role: "Warm Amber Halo",
          query: "NeoPixel matrix RGBW",
          preferredVendor: "adafruit",
          why: "True warm-white LED channel casts a soft breathing ring with zero harsh blue pixels.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "ts-dial",
          role: "Volume Detent Ring",
          query: "rotary encoder",
          preferredVendor: "adafruit",
          why: "24-click analog volume feel and push-to-skip chapter control.",
          quantity: 1,
          meshPartId: "encoder",
        },
        {
          slotId: "ts-battery",
          role: "1200mAh LiPo Cell",
          query: "Lithium Ion Polymer Battery 1200mAh JST",
          preferredVendor: "adafruit",
          why: "Full week of 20-minute bedtime stories per USB-C charge.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "TS–01 // TOUCHSTONE",
    firmwareStack: "CircuitPython 9 (adafruit_pn532 + audiobusio I2S + neopixel)",
    firmwareSnippet: `import board, time, audiobusio, audiocore, neopixel
from adafruit_pn532.i2c import PN532_I2C

i2c = board.STEMMA_I2C()
nfc = PN532_I2C(i2c)
nfc.SAM_configuration()

audio = audiobusio.I2SOut(board.D10, board.D11, board.D12)
halo = neopixel.NeoPixel(board.D5, 7, brightness=0.35)

TOKENS = {
    b"\\x04\\xA1\\x22\\x9C": "/stories/cedar_fox.wav",
    b"\\x04\\xB8\\x7F\\x11": "/stories/rain_train.wav",
}

while True:
    uid = nfc.read_passive_target(timeout=0.25)
    if uid and bytes(uid[:4]) in TOKENS:
        halo.fill((245, 140, 60))
        with open(TOKENS[bytes(uid[:4])], "rb") as f:
            audio.play(audiocore.WaveFile(f))
            while audio.playing:
                time.sleep(0.1)
    else:
        halo.fill((28, 12, 4))
    time.sleep(0.15)`,
    printFilament: "PETG + TPU Bumper",
    printHoursEst: 3.2,
    printGramsEst: 76,
    honestLimits: [
      "Keep the NFC landing zone wood, PLA, or ceramic (<=3mm thick) — never place metal plating directly over the 13.56MHz coil.",
      "Wire MAX98357A VIN directly to the LiPo BAT rail so loud voice peaks never brown out the 3.3V regulator.",
      "Bridge A0 on the STEMMA rotary encoder (0x36 → 0x37) so it clears the Feather's onboard fuel gauge.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },
  {
    id: "chit",
    code: "CH–02",
    name: "Chit",
    categoryLabel: "ONE-BUTTON PAPER PRINTER",
    tagline:
      "Matte ceramic kitchen wedge with ONE giant vermilion key — press to print a tear-off daily mission, grocery stub, or love note.",
    prompt:
      "A screenless matte ceramic countertop printer with a top thermal receipt slot and a single satisfying vermilion mechanical switch that prints crisp ink-free paper tickets on demand.",
    form: "desk",
    finish: "ceramic",
    dimensions: { width: 96, depth: 82, height: 52, radius: 8, wall: 2.8 },
    sparkVibe: 3,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "chit",
      resolution: [128, 64],
      headline: "PRINT CHIT",
      subline: "58MM THERMAL PAPER",
      accentHex: "#FF5A1F",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["PRINT"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "feather-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: "kailh-choc-keys",
      sensorIds: [],
      audioId: "piezo-buzzer",
      batteryId: "lipo-2000",
      useMagnets: false,
    },
    features: {
      hasThermalPaperSlot: true,
    },
    productBrief: {
      moment: "Kitchen-counter clarity: turning vague intentions, errands, or morning surprises into a physical paper slip you actually carry.",
      ritual:
        "Tap the single vermilion key once while coffee brews. Chit chirps softly, feeds 7cm of warm 58mm paper out the top tear-bar, and gives you one crisp task, weather brief, or family prompt.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app",
      ],
      capabilityIds: ["thermal-printer", "wifi-glance", "haptic-clicks"],
      howItWorks: [
        "ESP32-S3 wakes on key press, grabs the day's queued note/weather/prompt over Wi-Fi (or draws from an offline deck), and formats 32-column ESC/POS text.",
        "UART TX streams bitmap headers and text straight into a 58mm mini thermal receipt printer — zero ink cartridges ever.",
        "A piezo chirp confirms the tear-off is ready, then the MCU drops back to deep sleep.",
      ],
      shoppingSlots: [
        {
          slotId: "ch-mcu",
          role: "Wi-Fi Ticket Controller",
          query: "ESP32-S3 Feather",
          preferredVendor: "adafruit",
          why: "Fetches queued notes over Wi-Fi and drives the thermal printer over hardware UART.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "ch-printer",
          role: "58mm Thermal Printer",
          query: "mini thermal receipt printer",
          preferredVendor: "adafruit",
          why: "Zero-ink ESC/POS receipt engine that mounts flush under the angled tear-bar.",
          quantity: 1,
          meshPartId: "display",
        },
        {
          slotId: "ch-switch",
          role: "Single Action Switch",
          query: "Kailh Choc low profile switch",
          preferredVendor: "adafruit",
          why: "Confident tactile switch for the iconic solo vermilion PRINT key.",
          quantity: 1,
          meshPartId: "keys",
        },
        {
          slotId: "ch-piezo",
          role: "Confirmation Chirp",
          query: "piezo buzzer",
          preferredVendor: "adafruit",
          why: "Crisp Casio-style double pip when a ticket finishes feeding.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "ch-power",
          role: "High-Current 5V Supply",
          query: "5V 2A USB power supply",
          preferredVendor: "adafruit",
          why: "Thermal printheads pull 1.5–2A bursts while heating paper for dark, legible inkless print.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "CH–02 // CHIT",
    firmwareStack: "CircuitPython 9 (adafruit_thermal_printer + wifi)",
    firmwareSnippet: `import board, busio, digitalio, time
import adafruit_thermal_printer

uart = busio.UART(board.TX, board.RX, baudrate=19200)
ThermalPrinter = adafruit_thermal_printer.get_printer_class(2.69)
printer = ThermalPrinter(uart)

btn = digitalio.DigitalInOut(board.D5)
btn.switch_to_input(pull=digitalio.Pull.UP)

while True:
    if not btn.value:
        printer.bold = True
        printer.print("CHIT // TODAY'S ONE THING")
        printer.bold = False
        printer.print("Walk 15 min without your phone.\\n")
        printer.feed(3)
        time.sleep(1.5)
    time.sleep(0.05)`,
    printFilament: "PLA Matte",
    printHoursEst: 4.8,
    printGramsEst: 118,
    honestLimits: [
      "Thermal printheads spike to 1.5–2.0A while printing — power Chit from a 5V/2A USB-C wall adapter for crisp dark blacks (a small LiPo alone will print faint).",
      "Leave a hinged top hatch so dropping in a fresh $1 58mm×30mm receipt roll takes 5 seconds without tools.",
      "Thermal paper fades if left on a sunny car dashboard — perfect for daily chits, not 10-year archival records.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "beacon",
    code: "BC–03",
    name: "Beacon",
    categoryLabel: "OFF-GRID LORA PAGER",
    tagline:
      "Anodized 2-mile off-grid 915MHz LoRa pocket communicator with stubby antenna, compass bearing, and glove-friendly keys.",
    prompt:
      "A rugged anodized-aluminum field radio built around a 915MHz LoRa ESP32-S3 transceiver with external stubby SMA antenna, crisp OLED status readout, magnetic compass bearing to teammates, haptic confirmation, and three mechanical keys.",
    form: "field",
    finish: "aluminum",
    dimensions: { width: 114, depth: 66, height: 24, radius: 8, wall: 2.4 },
    sparkVibe: 3,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "beacon",
      resolution: [128, 64],
      headline: "LORA 915 MHZ",
      subline: "BASECAMP · 1.4 KM NE",
      accentHex: "#38BDF8",
    },
    controls: {
      hasEncoder: true,
      encoderKnurled: true,
      keyCount: 3,
      keyLabels: ["PING", "MSG", "SEND"],
      accentKeyIndex: 2,
    },
    modules: {
      computeId: "feather-esp32s3",
      displayId: "oled-13",
      encoderId: "stemma-encoder",
      keysId: "kailh-choc-keys",
      sensorIds: ["lsm303agr"],
      audioId: "drv2605l-haptic",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasAntenna: true,
    },
    productBrief: {
      moment: "Staying linked across ski slopes, national parks, and music festivals when cell towers disappear and batteries freeze.",
      ritual:
        "Twist the knurled dial to pick a preset check-in ('AT LIFT', 'MEET CAMP', 'ALL GOOD'), hit the vermilion SEND key, and feel a crisp double-thump when your sibling Beacon acknowledges 2 miles away.",
      antiFeatures: [
        "Zero phone app",
        "Weeks of battery life",
      ],
      capabilityIds: ["lora-offgrid", "imu-compass", "haptic-clicks", "rotary-ring"],
      howItWorks: [
        "A 915MHz SX1262 LoRa radio transmits low-bandwidth encrypted text and RSSI pings miles across open terrain without cell service.",
        "An LSM303AGR compass provides magnetic heading so you can orient toward camp or trail waypoints.",
        "DRV2605L haptics deliver silent pocket alerts when an incoming ping arrives even inside a ski jacket.",
      ],
      shoppingSlots: [
        {
          slotId: "bc-lora",
          role: "915MHz LoRa Radio Core",
          query: "LoRa ESP32 915",
          preferredVendor: "lilygo",
          why: "Integrated ESP32-S3 + SX1262 915MHz LoRa transceiver + SMA antenna mount.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "bc-oled",
          role: "Sunlight-Sharp OLED",
          query: "1.3 OLED STEMMA QT",
          preferredVendor: "adafruit",
          why: "High-contrast monochrome readout that stays legible in winter glare and dusk.",
          quantity: 1,
          meshPartId: "display",
        },
        {
          slotId: "bc-compass",
          role: "Magnetic Compass IMU",
          query: "LSM303 magnetometer accelerometer",
          preferredVendor: "adafruit",
          why: "Tilt-compensated magnetic North heading for field orientation.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "bc-keys",
          role: "Glove-Friendly Switches",
          query: "Kailh Choc low profile switch",
          preferredVendor: "adafruit",
          why: "Three crisp physical keys you can press with cold fingers or thin gloves.",
          quantity: 3,
          meshPartId: "keys",
        },
        {
          slotId: "bc-haptic",
          role: "Silent Pocket Alert",
          query: "DRV2605L haptic",
          preferredVendor: "adafruit",
          why: "Distinct tactile buzz patterns for incoming pings and delivery ACKs.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "bc-battery",
          role: "1200mAh Trail LiPo",
          query: "Lithium Ion Polymer Battery 1200mAh JST",
          preferredVendor: "adafruit",
          why: "Full weekend of off-grid standby and periodic LoRa check-ins.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "BC–03 // BEACON",
    firmwareStack: "Arduino / Meshtastic-compatible RadioLib SX1262",
    firmwareSnippet: `#include <RadioLib.h>

SX1262 radio = new Module(8, 14, 12, 13); // LilyGO T3-S3 LoRa pins

const char* PRESETS[] = {"AT TRAILHEAD", "MEET AT LIFT", "COFFEE BREAK", "ALL GOOD"};
int idx = 0;

void setup() {
  radio.begin(915.0, 125.0, 9, 7); // US 915MHz long-range LoRa
}

void sendPing() {
  radio.transmit(PRESETS[idx]); // Always keep SMA antenna attached!
}`,
    printFilament: "PETG",
    printHoursEst: 3.4,
    printGramsEst: 68,
    honestLimits: [
      "NEVER power up or transmit on LoRa without the 915MHz SMA antenna screwed on — un-terminated RF can damage the SX1262 amplifier.",
      "915MHz is license-free ISM band in North America; use an 868MHz module if operating in Europe.",
      "Keep rear magnets off Beacon so the LSM303AGR compass stays true.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "hearth",
    code: "HR–04",
    name: "Hearth",
    categoryLabel: "SCREENLESS RADAR TOTEM",
    tagline:
      "Frosted translucent light stone with 24GHz mmWave presence radar & air sensing — wakes as you enter and breathes warm light.",
    prompt:
      "A completely screenless frosted polycarbonate room totem powered by a 24GHz mmWave radar presence sensor, BME680 air-quality monitor, diffused RGBW warm-light matrix, and subtle haptic pulse — zero numbers, zero apps, pure calm light.",
    form: "tile",
    finish: "polycarbonate",
    dimensions: { width: 98, depth: 98, height: 22, radius: 14, wall: 2.4 },
    sparkVibe: 4,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "hearth",
      resolution: [128, 64],
      headline: "PRESENCE WARM",
      subline: "CO2 CLEAR · 6 BPM",
      accentHex: "#FA8231",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["PULSE"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["neopixel-jewel", "bme680"],
      audioId: "drv2605l-haptic",
      batteryId: "lipo-1200",
      useMagnets: true,
    },
    features: {
      hasAmbientLightMatrix: true,
      ambientGlowHex: "#FA8231",
    },
    productBrief: {
      moment: "Making a studio, bedroom, or entryway feel gently alive — signaling stuffy air or pacing evening breath without a single pixel of text.",
      ritual:
        "Walk into the room and Hearth's 24GHz radar senses you through the frosted shell, blooming a warm hearth ember. If indoor air goes stale, its halo shifts to soft terracotta until you crack a window. Tap once for a 3-minute 6-BPM breathing wave.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app",
      ],
      capabilityIds: ["mmwave-radar", "ambient-glow", "air-atmosphere", "haptic-clicks"],
      howItWorks: [
        "A 24GHz mmWave radar module detects stationary presence and subtle chest breathing through the polycarbonate front face — no camera required.",
        "BME680 samples indoor VOC air quality and barometric shifts every 60 seconds through a side vent.",
        "A diffused RGBW NeoPixel matrix behind 3mm frosted polycarbonate blends light into a smooth architectural wash.",
      ],
      shoppingSlots: [
        {
          slotId: "hr-mcu",
          role: "Compact ESP32-S3 Core",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Tiny USB-C controller leaving maximum room for the light diffuser cavity.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "hr-radar",
          role: "24GHz Presence Radar",
          query: "mmwave radar sensor",
          preferredVendor: "any",
          why: "Senses walking in, sitting still, or breathing through plastic with zero camera.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "hr-glow",
          role: "Diffused RGBW Matrix",
          query: "NeoPixel matrix RGBW",
          preferredVendor: "adafruit",
          why: "Dedicated warm-white emitter produces candle-like glow instead of cold RGB white.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "hr-air",
          role: "Indoor Air & VOC Sensor",
          query: "BME680 STEMMA",
          preferredVendor: "adafruit",
          why: "Quietly monitors room stuffiness and barometric weather shifts.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "hr-haptic",
          role: "Palm Breath Pulse",
          query: "DRV2605L haptic",
          preferredVendor: "adafruit",
          why: "Adds a gentle tactile heartbeat if you pick Hearth up for eyes-closed breathing.",
          quantity: 1,
          meshPartId: "audio",
        },
      ],
    },
    silkscreenTop: "HR–04 // HEARTH",
    firmwareStack: "ESPHome / Arduino ESP32 (LD2410 mmWave + FastLED RGBW + BME680)",
    firmwareSnippet: `#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel glow(7, D2, NEO_GRBW + NEO_KHZ800);
constexpr int RADAR_OUT_PIN = D3; // HLK-LD2410 presence output

void setup() {
  pinMode(RADAR_OUT_PIN, INPUT);
  glow.begin();
  glow.setBrightness(90);
}

void loop() {
  bool present = digitalRead(RADAR_OUT_PIN);
  float wave = 0.5f + 0.5f * sinf(millis() / 1600.0f); // 6 BPM calm breath
  uint8_t amber = present ? (uint8_t)(40 + wave * 180) : 6;
  glow.fill(glow.Color(amber, amber / 3, 4, amber / 2));
  glow.show();
  delay(25);
}`,
    printFilament: "PETG",
    printHoursEst: 2.9,
    printGramsEst: 62,
    honestLimits: [
      "24GHz mmWave radar draws ~60mA continuously — run Hearth off a sleek USB-C wall cable for 24/7 presence or expect ~14 hours unplugged.",
      "Mount the BME680 near a bottom vent slot away from the LED matrix so warm LEDs never skew air temperature readings.",
      "24GHz radar can see through thin drywall — set max range gate to 2.5m in firmware to ignore hallway footsteps.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
  {
    id: "plinth",
    code: "PL–05",
    name: "Plinth",
    categoryLabel: "WALNUT E-PAPER MONOLITH",
    tagline:
      "Calm oiled-walnut e-paper focus wedge with a heavy brass detent dial and silent haptic ticks — runs months per charge.",
    prompt:
      "A warm oiled-walnut desk wedge with a glare-free 2.9-inch grayscale e-ink screen, heavy brass knurled rotary knob, and DRV2605L silent haptic clicks for setting deep-work blocks with your phone in another room.",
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
    productBrief: {
      moment: "Leaving your phone in another room while keeping an heirloom, glare-free focus block right under your monitor.",
      ritual:
        "Twist the weighted brass dial in crisp 5-minute detents, push to commit, and feel one quiet haptic thump. E-paper shows remaining focus time like printed ink and gently double-taps your desk when the sprint completes.",
      antiFeatures: [
        "Zero phone app",
        "Weeks of battery life",
        "Zero soldering (plug & play)",
      ],
      capabilityIds: ["epaper-ink", "rotary-ring", "haptic-clicks", "offline-hermit"],
      howItWorks: [
        "2.9-inch grayscale e-Ink FeatherWing snaps directly onto the Feather with zero jumper wires and draws 0mA while holding the clock face.",
        "STEMMA QT rotary encoder and DRV2605L haptic driver daisy-chain on a single plug-and-play I2C cable.",
        "A 2000mAh LiPo tucked inside the walnut wedge powers months of daily deep-work blocks.",
      ],
      shoppingSlots: [
        {
          slotId: "pl-mcu",
          role: "Main Feather Controller",
          query: "ESP32-S3 Feather",
          preferredVendor: "adafruit",
          why: "Direct FeatherWing pin compatibility + ultra-low deep sleep + USB-C LiPo charging.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "pl-eink",
          role: "2.9\" E-Paper Wing",
          query: "eInk e-paper display",
          preferredVendor: "adafruit",
          why: "Glare-free printed-ink contrast readable in direct window light.",
          quantity: 1,
          meshPartId: "display",
        },
        {
          slotId: "pl-encoder",
          role: "STEMMA Rotary Encoder",
          query: "rotary encoder",
          preferredVendor: "adafruit",
          why: "Plug-and-play 24-detent twist and push-to-start focus control.",
          quantity: 1,
          meshPartId: "encoder",
        },
        {
          slotId: "pl-haptic",
          role: "Silent Desk Haptics",
          query: "DRV2605L haptic",
          preferredVendor: "adafruit",
          why: "Crisp tactile clicks and quiet sprint-complete pulse instead of jarring beeps.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "pl-battery",
          role: "2000mAh Long-Life LiPo",
          query: "Lithium Ion Polymer Battery 2000mAh JST",
          preferredVendor: "adafruit",
          why: "Delivers 2–4 months of daily focus sessions between top-ups.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "PL–05 // PLINTH",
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
    id: "loom",
    code: "LM–06",
    name: "Loom",
    categoryLabel: "EXPOSED-PCB SYNTH DECK",
    tagline:
      "Smoked polycarbonate pocket chord & drum machine with 4 Kailh Choc keys, RP2040 zero-latency audio, and exposed silkscreen.",
    prompt:
      "A playful smoked-polycarbonate exposed-PCB pocket instrument built on Feather RP2040 with 4 low-profile mechanical Choc chord keys, a Bourns detent BPM/voicing wheel, a slim 0.91-inch telemetry OLED, and an I2S oval speaker.",
    form: "field",
    finish: "polycarbonate",
    dimensions: { width: 112, depth: 62, height: 22, radius: 7, wall: 2.2 },
    sparkVibe: 5,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "loom",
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
    productBrief: {
      moment: "Jamming on rich lo-fi seventh chords on the couch or train in 3 seconds flat — zero DAW, zero Bluetooth lag, zero phone.",
      ritual:
        "Flip the physical power switch and Loom boots in 100ms. Tap the four hot-swap mechanical Choc keys to strum chord progressions while twisting the Bourns wheel to morph tape wobble, octave, and drum groove.",
      antiFeatures: [
        "Zero phone app",
        "Under $65 total",
      ],
      capabilityIds: ["i2s-voice", "rotary-ring", "offline-hermit"],
      howItWorks: [
        "Feather RP2040 runs CircuitPython synthio polyphonic synthesis with zero Wi-Fi RF interference.",
        "Four Kailh Choc V1 mechanical keys trigger instant low-latency chords and arpeggios.",
        "MAX98357A 3W digital I2S amplifier pushes surprisingly full acoustic tone through the enclosed oval driver.",
        "A razor-thin 0.91\" OLED ribbon flashes chord voicing and BPM without dominating the exposed PCB face.",
      ],
      shoppingSlots: [
        {
          slotId: "lm-mcu",
          role: "Zero-Latency Synth Core",
          query: "Feather RP2040",
          preferredVendor: "adafruit",
          why: "Dual-core RP2040 runs polyphonic synthio cleanly with instant boot and zero radio noise.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "lm-audio",
          role: "I2S Speaker & Amp",
          query: "MAX98357A I2S speaker",
          preferredVendor: "adafruit",
          why: "3W digital audio amplifier + mini enclosed speaker for punchy lo-fi chords.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "lm-keys",
          role: "4× Mechanical Chord Keys",
          query: "Kailh Choc low profile switch",
          preferredVendor: "adafruit",
          why: "Playable tactile switches with snappy return for rhythm strumming.",
          quantity: 4,
          meshPartId: "keys",
        },
        {
          slotId: "lm-encoder",
          role: "Tempo & Voicing Wheel",
          query: "rotary encoder",
          preferredVendor: "adafruit",
          why: "24-detent mechanical knob to sweep BPM, filter cutoff, and chord packs.",
          quantity: 1,
          meshPartId: "encoder",
        },
        {
          slotId: "lm-oled",
          role: "0.91\" Telemetry Strip",
          query: "0.91 OLED STEMMA QT",
          preferredVendor: "adafruit",
          why: "Ultra-slim synth strip readout showing active chord and BPM.",
          quantity: 1,
          meshPartId: "display",
        },
      ],
    },
    silkscreenTop: "LM–06 // LOOM",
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
    printHoursEst: 2.9,
    printGramsEst: 58,
    honestLimits: [
      "Power the MAX98357A VIN pin directly from the LiPo BAT rail so bass transients never brown out the 3.3V regulator.",
      "Zero Wi-Fi/BLE radio by design — RP2040 keeps synth latency rock-steady and avoids RF hum in the amp.",
      "Expect ~20 tidy solder joints across the 4 Choc sockets, Bourns encoder, and I2S amp breakout.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
];

export const DEFAULT_DESIGN: DeviceDesign = STARTER_PRESETS[0];
