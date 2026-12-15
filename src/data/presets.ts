import type { DeviceDesign } from "@/types/hardware";

export const STARTER_PRESETS: DeviceDesign[] = [
  // ── 01 · PLANT WATCHER (WAND — CERAMIC SOIL STAKE) ─────────────────────────
  {
    id: "plant-watcher",
    code: "PW–01",
    name: "Plant Watcher",
    literalTitle: "Soil Moisture & Watering Stake",
    categoryLabel: "SOIL MOISTURE & WATERING STAKE",
    tagline:
      "Stays completely dark while your plant is healthy, then lights a warm amber bar the day the soil actually dries out — optional AI alert when you're traveling.",
    prompt:
      "A matte-ceramic tapered planter stake with a corrosion-proof capacitive STEMMA soil moisture probe, XIAO ESP32S3 deep-sleep controller, 8-LED warm status bar, and single check button that stays silent until the soil dries out.",
    form: "wand",
    finish: "ceramic",
    dimensions: { width: 148, depth: 36, height: 28, radius: 14, wall: 2.0 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "wand",
      resolution: [128, 64],
      headline: "PLANT WATCHER",
      subline: "SOIL MOISTURE · OK",
      accentHex: "#D97706",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["CHECK"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["stemma-soil", "neopixel-stick-8"],
      audioId: null,
      batteryId: "lipo-500",
      useMagnets: false,
    },
    features: {
      hasOpticalHead: true,
      headAngleDeg: 11,
      ambientGlowHex: "#D97706",
    },
    world: "surface",
    galleryHook:
      "Stays dark while soil is happy; glows warm amber when your plant actually needs water",
    physicalTag: "SOIL PROBE · LED BAR",
    backdropHex: "#DCE4DC",
    productBrief: {
      moment:
        "Stopping guesswork on expensive houseplants — especially deep pots where the top inch feels dry while the roots are still soaked.",
      ritual:
        "Push the capacitive probe into the pot near the roots. While moisture is healthy, Plant Watcher stays dark so it blends into your room. The day soil drops past your plant's dry threshold, the LED spine glows warm amber (and optionally pings your AI agent). Water the pot and the light clears itself automatically.",
      antiFeatures: [
        "No screen — silent until dry",
        "Corrosion-proof capacitive probe",
        "Auto-clears once watered",
      ],
      capabilityIds: ["ambient-glow", "wifi-glance", "offline-hermit"],
      howItWorks: [
        "Adafruit's capacitive STEMMA Soil Sensor measures dielectric moisture without exposed copper forks that rust away after two weeks.",
        "Seeed XIAO ESP32S3 wakes from deep sleep every 4 hours, samples soil moisture + ambient temperature over I2C, and goes back to sleep.",
        "An 8-LED RGBW NeoPixel stick stays completely off when moist and illuminates a warm amber reminder only when dry.",
        "Optional Wi-Fi webhook tells your AI agent or phone which plant dried out and how many days since the last watering.",
      ],
      shoppingSlots: [
        {
          slotId: "pw-mcu",
          role: "Deep-Sleep Wi-Fi Brain",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Thumb-sized ESP32-S3 with built-in USB-C LiPo charging fits cleanly inside the upper grip.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "pw-soil",
          role: "Capacitive Soil Moisture Probe",
          query: "Adafruit STEMMA Soil Sensor",
          preferredVendor: "adafruit",
          why: "Sealed capacitive PCB never corrodes in damp potting mix and reports both moisture and soil temp over I2C.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "pw-led",
          role: "Warm Dry-Alert Light Bar",
          query: "NeoPixel Stick 8 RGBW",
          preferredVendor: "adafruit",
          why: "Stays dark while happy; casts a soft amber bar visible from across the room when soil crosses your dry threshold.",
          quantity: 1,
          meshPartId: "light-ring",
        },
        {
          slotId: "pw-battery",
          role: "500mAh Deep-Sleep LiPo",
          query: "Lithium Ion Polymer Battery 500mAh JST",
          preferredVendor: "adafruit",
          why: "Checking once every 4 hours gives 6–10 weeks between USB-C charges (or run corded if near an outlet).",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "PW–01 // PLANT WATCHER",
    firmwareStack: "Arduino ESP32 / CircuitPython (seesaw soil + neopixel + deep sleep)",
    firmwareSnippet: `import board, time, neopixel
from adafruit_seesaw.seesaw import Seesaw

i2c = board.I2C()
soil = Seesaw(i2c, addr=0x36)
bar = neopixel.NeoPixel(board.D11, 8, bpp=4, brightness=0.35)

DRY_THRESHOLD = 460  # Calibrate once in your own potting mix

while True:
    moisture = soil.moisture_read()  # ~300 dry air -> ~1000 wet soil
    if moisture < DRY_THRESHOLD:
        bar.fill((235, 115, 18, 40))  # Warm amber: water me
    else:
        bar.fill((0, 0, 0, 0))        # Silent when healthy
    time.sleep(60)`,
    printFilament: "PETG",
    printHoursEst: 2.9,
    printGramsEst: 64,
    honestLimits: [
      "Calibrate once per potting mix: read the raw value right after watering and again when the plant actually needs water, then set your threshold halfway between.",
      "Conformal-coat or heat-shrink the top JST connector on the STEMMA Soil Sensor so accidental watering splashes don't reach the plug.",
      "NeoPixels draw ~1mA each even when dark — use a small MOSFET or power-gate pin if running on battery so idle LEDs don't flatten the cell in a week.",
    ],
    stage1Tests: [
      "Plug XIAO ESP32S3 + STEMMA Soil Sensor into laptop USB-C and stick the probe in a real houseplant pot to log wet vs. dry readings over 3 days.",
      "Confirm the NeoPixel strip stays completely dark when moist and clearly catches your eye from across the room when dry.",
      "Test watering the pot once and verify the amber light clears automatically within one check cycle before printing the stake.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 02 · WET LAUNDRY NAG (TILE — MAGNETIC WASHER LIGHT) ────────────────────
  {
    id: "laundry-nag",
    code: "WL–02",
    name: "Wet Laundry Nag",
    literalTitle: "Washer-Done Door Reminder",
    categoryLabel: "WASHER-DONE DOOR REMINDER",
    tagline:
      "Sticks magnetically to your washer, notices when the spin cycle ends, and keeps pulsing until someone actually opens the washer door.",
    prompt:
      "A frosted polycarbonate magnetic wall tile stuck beside a washing machine with an LSM6DS3 vibration accelerometer, wired magnetic door reed switch, warm RGBW status halo, and USB-C wall power — stops nagging only when the door opens.",
    form: "tile",
    finish: "polycarbonate",
    dimensions: { width: 98, depth: 98, height: 22, radius: 14, wall: 2.4 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "hearth",
      resolution: [128, 64],
      headline: "LAUNDRY NAG",
      subline: "DOOR CLOSED · MOVE LOAD",
      accentHex: "#FA511B",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["mpu6050-imu", "reed-switch", "neopixel-jewel"],
      audioId: null,
      batteryId: null,
      useMagnets: true,
    },
    features: {
      hasAmbientLightMatrix: true,
      ambientGlowHex: "#FA511B",
      wallMounted: true,
    },
    world: "light",
    galleryHook:
      "Pulses on the wall when the wash finishes and only clears when the washer door opens",
    physicalTag: "VIBRATION · DOOR SWITCH",
    backdropHex: "#D9E0E6",
    productBrief: {
      moment:
        "Ending the re-wash cycle — when nobody hears the quiet washer chime and damp clothes sit closed in the drum until they smell sour.",
      ritual:
        "Start laundry normally with zero extra steps. The vibration sensor detects the machine running, then waits 3 quiet minutes after spinning stops before pulsing warm orange through the frosted shell (and optionally pinging your household chat). It shuts off the instant the magnetic reed switch sees the washer door actually open.",
      antiFeatures: [
        "Wall powered (never charge it)",
        "Zero buttons to press",
        "Auto-clears only when door opens",
      ],
      capabilityIds: ["imu-compass", "ambient-glow", "wifi-glance"],
      howItWorks: [
        "An LSM6DS3TR-C accelerometer stuck to the washer side detects continuous wash/spin vibration and ignores brief bumps.",
        "A 3-minute quiet-window filter prevents false alarms during rinse pauses between cycles.",
        "A $4 wired magnetic reed switch taped along the washer door rim detects the exact second someone opens the drum to move clothes.",
        "Seven RGBW NeoPixels behind frosted polycarbonate glow calmly during the cycle and pulse bright vermilion once wet clothes are waiting.",
      ],
      shoppingSlots: [
        {
          slotId: "wl-mcu",
          role: "USB-C Wall-Powered Controller",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Runs 24/7 off any old 5V USB-C phone charger and optionally fires a Wi-Fi notification after 20 minutes.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "wl-imu",
          role: "Washer Vibration Sensor",
          query: "LSM6DS3TR-C IMU STEMMA QT",
          preferredVendor: "adafruit",
          why: "Measures washer drum vibration cleanly over I2C with zero soldering — works on any dumb 20-year-old washer.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "wl-reed",
          role: "Washer Door Open Switch",
          query: "magnetic contact switch door sensor",
          preferredVendor: "adafruit",
          why: "Physical door contact guarantees the reminder clears ONLY when someone actually opens the washer.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "wl-glow",
          role: "Hallway-Visible Status Halo",
          query: "NeoPixel Jewel RGBW",
          preferredVendor: "adafruit",
          why: "Diffuses through the frosted shell so anyone walking past the laundry door sees wet clothes waiting.",
          quantity: 1,
          meshPartId: "light-ring",
        },
      ],
    },
    silkscreenTop: "WL–02 // WET LAUNDRY NAG",
    firmwareStack: "Arduino ESP32 / ESPHome (LSM6DS3 vibration RMS + door reed switch)",
    firmwareSnippet: `import board, time, digitalio, neopixel
from adafruit_lsm6ds.lsm6ds3trc import LSM6DS3TRC

i2c = board.I2C()
imu = LSM6DS3TRC(i2c)
door = digitalio.DigitalInOut(board.D4)
door.pull = digitalio.Pull.UP  # LOW = door closed, HIGH = door opened
halo = neopixel.NeoPixel(board.D11, 7, bpp=4, brightness=0.45)

state = "IDLE"
quiet_since = 0.0

while True:
    ax, ay, az = imu.acceleration
    vibe = abs((ax * ax + ay * ay + az * az) ** 0.5 - 9.81)
    door_open = door.value

    if door_open:
        state = "IDLE"
    elif vibe > 0.35:
        state = "RUNNING"
        quiet_since = time.monotonic()
    elif state == "RUNNING" and (time.monotonic() - quiet_since) > 180:
        state = "WET_WAITING"

    halo.fill((250, 65, 20, 0) if state == "WET_WAITING" else (0, 0, 0, 0))
    time.sleep(0.25)`,
    printFilament: "PETG",
    printHoursEst: 2.8,
    printGramsEst: 60,
    honestLimits: [
      "Every washer has different soak pauses — tune the quiet-timeout (usually 3–5 minutes) after logging one real normal + delicate wash cycle.",
      "Keep the main enclosure away from high-vibration spin corners or mount the IMU on a short flexible STEMMA cable taped to the washer side panel.",
      "Front-load doors with curved plastic bezels need a thin magnet shim so the reed switch closes within 12mm when shut.",
    ],
    stage1Tests: [
      "Tape the bare XIAO + LSM6DS3 IMU to the side of your washer with painter's tape over USB-C and log RMS vibration across one full wash cycle.",
      "Tape the reed switch to the washer door rim and verify opening the door instantly clears the pulsing orange LED.",
      "Run two real loads (including a rinse pause) to confirm zero false alarms before printing the magnetic housing.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 03 · DOG FED DIAL (GAUGE — ANALOG SERVO NEEDLE) ────────────────────────
  {
    id: "dog-fed",
    code: "DF–03",
    name: "Dog Fed Dial",
    literalTitle: "Auto-Reset Feeding Needle",
    categoryLabel: "AUTO-RESET FEEDING NEEDLE",
    tagline:
      "A kitchen dial whose brass needle automatically flips to FED when the dog-food bin lid opens, then resets to HUNGRY before the next meal.",
    prompt:
      "A screenless circular matte-ceramic kitchen dial with a physical SG90 vermilion pointer sweeping between HUNGRY, AM FED, and PM FED, wired to a magnetic reed switch on the kibble bin lid over USB-C wall power.",
    form: "gauge",
    finish: "ceramic",
    dimensions: { width: 118, depth: 36, height: 118, radius: 59, wall: 2.4 },
    sparkVibe: 1,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "gauge",
      resolution: [128, 64],
      headline: "DOG FED DIAL",
      subline: "HUNGRY · AM FED · PM FED",
      accentHex: "#D94B2B",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["micro-servo-sg90", "reed-switch"],
      audioId: null,
      batteryId: null,
      useMagnets: false,
    },
    features: {
      hasServoNeedle: true,
      standAngleDeg: 12,
      gaugeUnitLabel: "DOG FED",
      gaugeScaleMax: 2,
    },
    world: "kinetic",
    galleryHook:
      "Physical needle flips to FED when the kibble bin opens, then resets before the next meal",
    physicalTag: "BIN SWITCH · SERVO NEEDLE",
    backdropHex: "#E8E3D8",
    productBrief: {
      moment:
        "Ending double-feeding and daily 'did you feed the dog?' texts in a busy household — with one shared physical answer everyone sees across the kitchen.",
      ritual:
        "Open the dog-food bin lid as usual to scoop kibble. The magnetic reed switch notices the lid opening for >3 seconds and sweeps the vermilion pointer to AM FED (or PM FED after 3pm). At 6:30am and 4:30pm, the dial silently resets itself back to HUNGRY over Wi-Fi NTP time.",
      antiFeatures: [
        "No manual slider to forget",
        "No screen — readable across the kitchen",
        "Auto-resets before breakfast & dinner",
      ],
      capabilityIds: ["wifi-glance", "offline-hermit"],
      howItWorks: [
        "A $4 magnetic reed switch on the kibble bin lid closes when shut and opens when someone scoops food — zero extra habit required.",
        "A 3-second debounce ignores quick bumps while catching every real scoop.",
        "TowerPro SG90 micro servo swings the needle across 3 crisp 60° stations (HUNGRY · AM FED · PM FED) and immediately cuts PWM so it rests dead silent.",
        "Seeed XIAO ESP32S3 syncs clock time over Wi-Fi NTP so the needle resets automatically before each meal window.",
      ],
      shoppingSlots: [
        {
          slotId: "df-mcu",
          role: "NTP Clock & Servo Brain",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Pulls exact local time over Wi-Fi so the dial automatically resets to HUNGRY before morning and evening meals.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "df-servo",
          role: "Physical Pointer Actuator",
          query: "SG90 micro servo",
          preferredVendor: "adafruit",
          why: "Drives the balanced pointer cleanly across 3 bold stations (60° apart) — completely immune to SG90 gear slop.",
          quantity: 1,
          meshPartId: "servo",
        },
        {
          slotId: "df-reed",
          role: "Kibble Bin Lid Switch",
          query: "magnetic contact switch door sensor",
          preferredVendor: "adafruit",
          why: "Mounted right on the food container lid so feeding automatically updates the dial with zero manual sliding.",
          quantity: 1,
          meshPartId: "sensor",
        },
      ],
    },
    silkscreenTop: "DF–03 // DOG FED DIAL",
    firmwareStack: "Arduino ESP32 / CircuitPython (NTP clock + reed switch + SG90 PWM detach)",
    firmwareSnippet: `import board, time, pwmio, digitalio
from adafruit_motor import servo

# 3 bold stations 60° apart: HUNGRY · AM FED · PM FED
STATIONS = {"HUNGRY": 30, "AM_FED": 90, "PM_FED": 150}

lid = digitalio.DigitalInOut(board.D4)
lid.pull = digitalio.Pull.UP  # HIGH when kibble bin lid is open
pwm = pwmio.PWMOut(board.D9, duty_cycle=0, frequency=50)
needle = servo.Servo(pwm, min_pulse=500, max_pulse=2400)

def set_dial(state):
    needle.angle = STATIONS[state]
    time.sleep(0.55)
    pwm.duty_cycle = 0  # Cut power so the servo never buzzes

set_dial("HUNGRY")
open_start = None
while True:
    if lid.value:
        open_start = open_start or time.monotonic()
        if time.monotonic() - open_start > 3.0:
            set_dial("AM_FED" if time.localtime().tm_hour < 15 else "PM_FED")
            open_start = None
    else:
        open_start = None
    time.sleep(0.1)`,
    printFilament: "PLA Matte",
    printHoursEst: 3.4,
    printGramsEst: 92,
    honestLimits: [
      "Keep the food bin within ~1.5m of the dial for the thin 2-wire reed cable (or pair a second XIAO over Wi-Fi if the bin lives in a pantry).",
      "Add a 470µF capacitor across servo 5V/GND so the brief servo move never browns out the XIAO during Wi-Fi sync.",
      "If you scoop kibble into a travel bag mid-afternoon, just push the lid closed within 3 seconds so it doesn't count as dinner.",
    ],
    stage1Tests: [
      "Tape a cut-out paper arrow onto the $6 SG90 horn and tape the reed switch onto your dog-food bin over USB-C for two days.",
      "Confirm every real scoop triggers AM FED / PM FED after 3 seconds and ignores accidental bumps.",
      "Verify the dial resets to HUNGRY before breakfast and dinner automatically before printing the ceramic bezel.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 04 · MUM'S UP LIGHT (LANTERN — WALNUT & FROSTED GLASS) ─────────────────
  {
    id: "mums-up",
    code: "MU–04",
    name: "Mum's Up Light",
    literalTitle: "Camera-Free Morning Check-In Lamp",
    categoryLabel: "CAMERA-FREE MORNING CHECK-IN LAMP",
    tagline:
      "Sits on your credenza and glows warm once your aging parent's kitchen motion sensor sees them up for morning tea — zero cameras, zero awkward check-in calls.",
    prompt:
      "A warm oiled-walnut and fluted frosted-glass ambient hallway lantern paired with a second tiny ESP32-S3 + PIR motion sensor plugged into an aging parent's kitchen wall — glows soft amber when they're up for the morning and fades dark overnight.",
    form: "lantern",
    finish: "walnut",
    dimensions: { width: 78, depth: 78, height: 142, radius: 39, wall: 2.4 },
    sparkVibe: 1,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "lantern",
      resolution: [128, 64],
      headline: "MUM'S UP",
      subline: "MORNING TEA · 7:42 AM",
      accentHex: "#FF9E4F",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 0,
      keyLabels: [],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["xiao-remote-node", "pir-motion", "neopixel-stick-8"],
      audioId: null,
      batteryId: null,
      useMagnets: false,
    },
    features: {
      hasFlutedChimney: true,
      fluteCount: 32,
      ambientGlowHex: "#FF9E4F",
    },
    world: "light",
    galleryHook:
      "Glows warm on your shelf once your parent's kitchen sees morning motion — zero cameras",
    physicalTag: "2× ESP32 · MOTION LAMP",
    backdropHex: "#DDD4C5",
    productBrief: {
      moment:
        "Calming the quiet daily worry about an aging parent living alone — without putting invasive cameras in their house or making them feel monitored.",
      ritual:
        "Plug the tiny matchbox motion node into an outlet near their kettle or coffee maker, and place the walnut lantern on your desk or hallway shelf. The first time they walk into the kitchen after 5am, your lantern swells to a warm candlelit glow for the morning, then gently clears itself overnight ready for tomorrow.",
      antiFeatures: [
        "Zero cameras or microphones",
        "Nothing for your parent to press or wear",
        "Wall powered in both homes",
      ],
      capabilityIds: ["ambient-glow", "wifi-glance"],
      howItWorks: [
        "A tiny $5 passive infrared (PIR) motion sensor plugged into a second XIAO ESP32S3 in their kitchen detects morning movement near the kettle.",
        "When motion triggers during morning hours, the kitchen board sends a tiny encrypted HTTPS/MQTT ping over Wi-Fi (never audio or video).",
        "Your hallway lantern receives the ping and warms its 8-LED RGBW spine inside the 32-flute frosted chimney.",
        "If the remote node loses Wi-Fi or power for >12 hours, the bottom LED blinks cool blue so you know the sensor is offline — never a silent false negative.",
      ],
      shoppingSlots: [
        {
          slotId: "mu-lamp-mcu",
          role: "Home Lantern Wi-Fi Brain",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Subscribes to the quiet morning-motion heartbeat over Wi-Fi and drives the warm RGBW light column.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "mu-remote-mcu",
          role: "Parent's Kitchen Node (2nd Board)",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Plugs into a regular USB-C wall brick by their kettle and sends one tiny heartbeat packet on motion.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "mu-pir",
          role: "Camera-Free Motion Sensor",
          query: "Adafruit Mini PIR Motion Sensor",
          preferredVendor: "adafruit",
          why: "Senses warm movement in front of the counter with zero lens, zero camera discomfort, and zero drywall bleed-through.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "mu-light",
          role: "Warm RGBW Light Column",
          query: "NeoPixel Stick 8 RGBW warm white",
          preferredVendor: "adafruit",
          why: "Dedicated warm-white LED channel fills the fluted chimney with calm candlelit warmth instead of harsh gadget LEDs.",
          quantity: 1,
          meshPartId: "light-ring",
        },
      ],
    },
    silkscreenTop: "MU–04 // MUM'S UP LIGHT",
    firmwareStack: "Arduino ESP32 (MQTT / ntfy.sh private topic + PIR + RGBW heartbeat)",
    firmwareSnippet: `// Home Lantern receiver (polls private heartbeat topic)
import board, time, neopixel

column = neopixel.NeoPixel(board.D11, 8, bpp=4, brightness=0.38)

def show_state(state):
    if state == "MORNING_OK":
        column.fill((255, 130, 35, 140))  # Warm reassuring amber glow
    elif state == "OFFLINE":
        column.fill((0, 0, 0, 0))
        column[0] = (30, 90, 210, 0)      # Single blue dot: Wi-Fi/power offline
    else:
        column.fill((0, 0, 0, 0))         # Overnight / waiting for morning

show_state("MORNING_OK")`,
    printFilament: "PLA Matte",
    printHoursEst: 4.8,
    printGramsEst: 118,
    honestLimits: [
      "Not a medical alert device — if Wi-Fi drops at their house, show a distinct 'offline' indicator (bottom blue LED) instead of leaving the lamp ambiguous.",
      "Cats and sunny windows can trigger PIR sensors — aim the kitchen node across the kettle/counter at waist height, away from floor pets and direct sunlight.",
      "Print the fluted chimney in translucent opal PLA or frosted clear PETG (2 perimeters) so the 8 LEDs blend into one continuous soft glow.",
    ],
    stage1Tests: [
      "Plug both XIAO boards into two USB-C chargers at your own desk first — wave past the $5 PIR sensor and watch the LED stick warm up over Wi-Fi.",
      "Unplug the sensor board for 5 minutes and verify the receiver clearly switches to its 'offline' indicator instead of silently going dark.",
      "Stand the bare LED stick inside a frosted water glass for two mornings to tune comfortable brightness before printing the lantern.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 05 · WATER METER READER (FIELD — ANODIZED ALUMINUM CAMERA POD) ─────────
  {
    id: "water-meter",
    code: "WM–05",
    name: "Water Meter Reader",
    literalTitle: "AI Leak & Toilet-Run Watcher",
    categoryLabel: "AI LEAK & TOILET-RUN WATCHER",
    tagline:
      "Clips over your existing analog water meter dial, snaps an hourly photo for a vision model, and alerts you before a silent running toilet becomes a $400 bill.",
    prompt:
      "A rugged anodized-aluminum clip-on camera pod built around a Seeed XIAO ESP32S3 Sense OV2640 camera, warm-white fill LED ring, and 0.91-inch OLED status strip that photographs an old mechanical water meter and flags continuous overnight flow.",
    form: "field",
    finish: "aluminum",
    dimensions: { width: 110, depth: 64, height: 26, radius: 8, wall: 2.4 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "watermeter",
      resolution: [128, 32],
      headline: "WATER METER",
      subline: "048,219 GAL · NO LEAK",
      accentHex: "#38BDF8",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["SNAP"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3-sense",
      displayId: "oled-091",
      encoderId: null,
      keysId: null,
      sensorIds: ["neopixel-jewel"],
      audioId: null,
      batteryId: null,
      useMagnets: false,
    },
    features: {
      hasAmbientLightMatrix: false,
    },
    world: "field",
    galleryHook:
      "Clips over your existing water meter dial and alerts you before a running toilet costs $400",
    physicalTag: "ESP32 CAMERA · AI VISION",
    backdropHex: "#D6E1E4",
    productBrief: {
      moment:
        "Catching a silently running flapper valve or underground sprinkler leak the same morning — without paying $200 for a proprietary Flume monitor.",
      ritual:
        "Clip the printed hood over your basement or utility-closet water meter and plug in USB-C. Once an hour, the white fill LED flashes for 200ms, the OV2640 snaps the mechanical odometer dial, and a vision LLM parses the digits. If usage never hits zero between 2am and 5am, your phone or AI agent warns you immediately.",
      antiFeatures: [
        "No plumber or pipe cutting",
        "Fits your existing old meter",
        "Costs ~$34 vs. $200 Flume",
      ],
      capabilityIds: ["wifi-glance", "ambient-glow"],
      howItWorks: [
        "Seeed XIAO ESP32S3 Sense packs Wi-Fi + a plug-on OV2640 camera in a 21×17.5mm board.",
        "A NeoPixel Jewel flashes diffuse white light inside the printed glare hood so basement meter glass never reflects harsh hotspots.",
        "A lightweight HTTP post sends one compressed JPEG per hour to a vision model (or local AI-on-the-edge) to extract exact gallon digits and detect continuous overnight flow.",
        "The 0.91\" OLED strip displays the last parsed meter reading, daily gallon total, and Wi-Fi status right in the utility closet.",
      ],
      shoppingSlots: [
        {
          slotId: "wm-cam",
          role: "ESP32-S3 Camera Board",
          query: "XIAO ESP32S3 Sense camera",
          preferredVendor: "any",
          why: "Compact Wi-Fi microcontroller with plug-on OV2640 camera and microSD buffer — zero camera ribbon soldering.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "wm-led",
          role: "Anti-Glare Dial Fill Light",
          query: "NeoPixel Jewel RGBW",
          preferredVendor: "adafruit",
          why: "Gives repeatable white lighting inside dark crawlspaces or utility closets (angle off-axis to kill glass glare).",
          quantity: 1,
          meshPartId: "light-ring",
        },
        {
          slotId: "wm-oled",
          role: "Local Reading & IP Strip",
          query: "0.91 OLED STEMMA QT",
          preferredVendor: "adafruit",
          why: "Shows the last OCR gallon reading and Wi-Fi IP right on the pod so setup never needs a serial cable.",
          quantity: 1,
          meshPartId: "display",
        },
      ],
    },
    silkscreenTop: "WM–05 // WATER METER",
    firmwareStack: "Arduino ESP32-Camera (OV2640 hourly JPEG -> vision API / local webhook)",
    firmwareSnippet: `// Hourly meter snapshot -> send JPEG to vision model / AI agent
#include "esp_camera.h"
#include <HTTPClient.h>

void captureAndReadMeter() {
  digitalWrite(LED_FILL_PIN, HIGH);
  delay(180);
  camera_fb_t *fb = esp_camera_fb_get();
  digitalWrite(LED_FILL_PIN, LOW);
  if (!fb) return;

  HTTPClient http;
  http.begin(VISION_WEBHOOK_URL); // Parses odometer digits & checks 2am-5am flow
  http.addHeader("Content-Type", "image/jpeg");
  http.POST(fb->buf, fb->len);
  http.end();
  esp_camera_fb_return(fb);
}`,
    printFilament: "PETG",
    printHoursEst: 3.1,
    printGramsEst: 66,
    honestLimits: [
      "Needs a visible meter face and nearby power (great for indoor basement/garage meters; outdoor underground curb pits need a waterproof box and battery).",
      "Glass glare is the #1 OCR enemy — place the white fill LED off-axis behind parchment or translucent PETG diffuser rather than shining straight into the glass.",
      "OV2640 macro focus works best at ~75–110mm distance; focus the lens ring once before hot-gluing it in place.",
    ],
    stage1Tests: [
      "Tape the bare XIAO ESP32S3 Sense + fill LED onto a cardboard tube 90mm above your actual water meter over USB-C and snap 3 test photos.",
      "Drop one test photo into Claude/GPT vision and confirm it reads every digit accurately with zero glass glare.",
      "Let it log 24 hours of hourly readings (confirming overnight flow drops to 0.0) before printing the custom meter shroud.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 06 · 3D PRINT WATCHER (DESK — ANODIZED CAMERA MONITOR) ─────────────────
  {
    id: "print-watcher",
    code: "PW–06",
    name: "3D Print Watcher",
    literalTitle: "AI Spaghetti & Failure Guard",
    categoryLabel: "AI SPAGHETTI & FAILURE GUARD",
    tagline:
      "Watches your 3D printer bed with a cheap ESP32-S3 camera, asks a vision model if spaghetti has started, and cuts smart-plug power before you waste 9 hours of filament.",
    prompt:
      "An anodized-aluminum benchside 3D print monitor housing a Seeed XIAO ESP32S3 Sense OV2640 camera, 1.3-inch status OLED, bed fill LED, and one red physical emergency-stop key that calls a smart-plug webhook automatically on print failure.",
    form: "desk",
    finish: "aluminum",
    dimensions: { width: 118, depth: 62, height: 42, radius: 8, wall: 2.4 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "printwatcher",
      resolution: [128, 64],
      headline: "PRINT WATCH",
      subline: "LAYER 142 · CLEAN",
      accentHex: "#FA511B",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["STOP"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3-sense",
      displayId: "oled-13",
      encoderId: null,
      keysId: null,
      sensorIds: ["neopixel-jewel"],
      audioId: null,
      batteryId: null,
      useMagnets: false,
    },
    world: "field",
    galleryHook:
      "Watches your print bed with an AI vision model and cuts smart-plug power if spaghetti starts",
    physicalTag: "ESP32 CAMERA · AUTO STOP",
    backdropHex: "#DCE0DD",
    productBrief: {
      moment:
        "Coming home after an overnight print to a giant bird's nest of melted PLA — or babysitting a 7-hour print from your desk every 20 minutes.",
      ritual:
        "Mount 3D Print Watcher aimed at your nozzle & build plate and link its Wi-Fi webhook to any $10 Kasa/Shelly smart plug (or OctoPrint/Bambu pause API). Every 3 minutes it checks the bed; two consecutive failure reads trigger an alert and cut power automatically. Hit the red STOP key anytime to pause immediately.",
      antiFeatures: [
        "No monthly cloud subscription",
        "Works with any brand of 3D printer",
        "Two-strike filter prevents false stops",
      ],
      capabilityIds: ["wifi-glance", "ambient-glow"],
      howItWorks: [
        "XIAO ESP32S3 Sense captures a clean VGA frame of the build plate every 2–3 minutes over USB-C wall power.",
        "A NeoPixel Jewel casts consistent matte light on the build plate so night prints stay clearly visible to vision models.",
        "Your vision model (or local agent) classifies CLEAN vs. SPAGHETTI/DETACHED; two consecutive failure frames trigger your smart plug or pause webhook.",
        "A crisp 1.3\" OLED shows live check status, confidence, and armed smart-plug state right beside your printer.",
      ],
      shoppingSlots: [
        {
          slotId: "pw6-cam",
          role: "ESP32-S3 Bed Camera",
          query: "XIAO ESP32S3 Sense camera",
          preferredVendor: "any",
          why: "Captures clean build-plate frames over Wi-Fi for $14 — no Raspberry Pi required.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "pw6-oled",
          role: "Live Failure Guard OLED",
          query: "1.3 OLED STEMMA QT",
          preferredVendor: "adafruit",
          why: "Shows last AI inspection result, check timer, and whether smart-plug auto-cutoff is armed.",
          quantity: 1,
          meshPartId: "display",
        },
        {
          slotId: "pw6-led",
          role: "Night-Print Bed Light",
          query: "NeoPixel Jewel RGBW",
          preferredVendor: "adafruit",
          why: "Illuminates dark enclosures during overnight prints without blinding the OV2640 sensor.",
          quantity: 1,
          meshPartId: "light-ring",
        },
      ],
    },
    silkscreenTop: "PW–06 // 3D PRINT WATCHER",
    firmwareStack: "Arduino ESP32-Camera (periodic JPEG -> vision LLM + Shelly/OctoPrint webhook)",
    firmwareSnippet: `// Every 180s: snap bed -> vision check -> 2 consecutive fails = pause/cut plug
int consecutiveFails = 0;

void inspectPrintBed() {
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) return;
  bool looksFailed = postFrameToVisionAgent(fb->buf, fb->len);
  esp_camera_fb_return(fb);

  consecutiveFails = looksFailed ? (consecutiveFails + 1) : 0;
  if (consecutiveFails >= 2) {
    triggerPauseOrSmartPlugOff(); // Never kills on a single noisy frame
  }
}`,
    printFilament: "PETG",
    printHoursEst: 3.4,
    printGramsEst: 78,
    honestLimits: [
      "Prefer software Pause (OctoPrint / Moonraker / MQTT) over hard-cutting AC power when supported, since hard-cutting a hot nozzle stops the cooling fan.",
      "Always require at least 2 consecutive failure frames before triggering cutoff so a brief gantry shadow never ruins a good 6-hour print.",
      "Print the camera arm in PETG (not PLA) if mounted inside a heated chamber so it won't sag at 50°C.",
    ],
    stage1Tests: [
      "Clip the bare XIAO ESP32S3 Sense to a desk lamp aimed at your printer bed over USB-C and capture 5 frames across a real print.",
      "Feed one good frame and one staged spaghetti scrap into your vision prompt and verify 100% clean separation.",
      "Dry-run the webhook with alerts only (no power cut) across one full 2-hour print before printing the rigid frame mount.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 07 · DESK AIR MONITOR (DESK — CERAMIC TRUE CO2 MONITOR) ────────────────
  {
    id: "air-monitor",
    code: "AQ–07",
    name: "Desk Air Monitor",
    literalTitle: "True CO₂ Open-a-Window Cue",
    categoryLabel: "TRUE CO2 OPEN-A-WINDOW CUE",
    tagline:
      "Measures real photoacoustic CO₂ ppm in your office or bedroom and gives one unmistakable cue — open a window — before 1,200+ ppm brain fog hits.",
    prompt:
      "A matte-ceramic angled desk instrument with a real Sensirion SCD-40 photoacoustic CO2 sensor, crisp 1.3-inch OLED readout, subtle warm-to-amber status glow, and mute button over USB-C wall power.",
    form: "desk",
    finish: "ceramic",
    dimensions: { width: 112, depth: 64, height: 40, radius: 8, wall: 2.4 },
    sparkVibe: 1,
    buildMode: "breakouts",
    display: {
      enabled: true,
      tech: "oled",
      theme: "airmonitor",
      resolution: [128, 64],
      headline: "740 PPM",
      subline: "CO2 GOOD · 71°F · 46%",
      accentHex: "#2E8B57",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["MUTE"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: "oled-13",
      encoderId: null,
      keysId: null,
      sensorIds: ["scd40-co2", "neopixel-jewel"],
      audioId: null,
      batteryId: null,
      useMagnets: false,
    },
    world: "surface",
    galleryHook:
      "Measures true room CO₂ and flashes one clear cue — open a window — before brain fog hits",
    physicalTag: "TRUE SCD40 CO2 · OLED",
    backdropHex: "#DFECE5",
    productBrief: {
      moment:
        "Stopping afternoon sluggishness in a closed home office or bedroom — where CO₂ quietly climbs past 1,500 ppm in two hours with zero smell.",
      ritual:
        "Plug Desk Air Monitor into USB-C beside your monitor. Under 1,000 ppm it stays calm and dim. Cross 1,200 ppm and the screen flips boldly to OPEN WINDOW with a soft amber glow that clears automatically once fresh air drops CO₂ back under 900 ppm.",
      antiFeatures: [
        "Real SCD-40 CO2 (not a fake VOC guess)",
        "One actionable cue — no noisy charts",
        "Zero soldering with STEMMA QT",
      ],
      capabilityIds: ["air-atmosphere", "ambient-glow", "offline-hermit"],
      howItWorks: [
        "Sensirion SCD-40 uses photoacoustic NDIR sensing to measure true CO₂ concentration (400–2000+ ppm), temperature, and relative humidity.",
        "Unlike $10 VOC gas sensors that drift wildly whenever you peel an orange, SCD-40 responds specifically to exhaled CO₂.",
        "A high-contrast 1.3\" OLED displays big readable ppm numbers and flips to an unmistakable 'OPEN WINDOW' banner past 1,200 ppm.",
        "Side vents keep the sensor thermally isolated from the ESP32-S3 so case warmth never skews temperature.",
      ],
      shoppingSlots: [
        {
          slotId: "aq-mcu",
          role: "USB-C Desk Controller",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Compact USB-C board runs 24/7 off a monitor USB port and optionally publishes CO₂ to Home Assistant.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "aq-co2",
          role: "True Photoacoustic CO2 Sensor",
          query: "Adafruit SCD-40 CO2 STEMMA QT",
          preferredVendor: "adafruit",
          why: "Measures real CO₂ ppm accurately (this is why it costs ~$40 — cheap VOC chips cannot measure true CO₂).",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "aq-oled",
          role: "Glanceable CO2 Display",
          query: "1.3 OLED STEMMA QT",
          preferredVendor: "adafruit",
          why: "High-contrast white-on-black ppm readout readable across your desk with zero glare.",
          quantity: 1,
          meshPartId: "display",
        },
        {
          slotId: "aq-led",
          role: "Peripheral Amber Cue",
          query: "NeoPixel Jewel RGBW",
          preferredVendor: "adafruit",
          why: "Stays off when air is fresh; casts a soft amber glow onto your desk mat once CO₂ crosses 1,200 ppm.",
          quantity: 1,
          meshPartId: "light-ring",
        },
      ],
    },
    silkscreenTop: "AQ–07 // DESK AIR MONITOR",
    firmwareStack: "CircuitPython 9 / ESPHome (adafruit_scd4x + SSD1306 OLED)",
    firmwareSnippet: `import board, time, adafruit_scd4x, neopixel

i2c = board.I2C()
scd = adafruit_scd4x.SCD4X(i2c)
scd.start_periodic_measurement()
glow = neopixel.NeoPixel(board.D11, 7, bpp=4, brightness=0.25)

while True:
    if scd.data_ready:
        co2 = scd.CO2
        if co2 >= 1200:
            glow.fill((250, 85, 18, 0))  # Open a window!
        else:
            glow.fill((0, 0, 0, 0))      # Calm when fresh
    time.sleep(5)`,
    printFilament: "PLA Matte",
    printHoursEst: 3.1,
    printGramsEst: 72,
    honestLimits: [
      "Real CO₂ optics cost ~$40 (Sensirion SCD-40) — that's why Stage 1 is ~$75 instead of $30, and why it actually works unlike cheap eCO₂ estimators.",
      "Mount the SCD-40 right against the open bottom/side air slot away from the MCU so board heat doesn't add +2°C to temperature readings.",
      "Let it see fresh outdoor air (~420 ppm) once during its first week so Automatic Self-Calibration locks in baseline accuracy.",
    ],
    stage1Tests: [
      "Daisy-chain XIAO + SCD-40 + 1.3\" OLED over STEMMA QT on USB-C (zero soldering) and sit with your office door closed for 90 minutes.",
      "Watch CO₂ climb past 1,200 ppm, then crack a window for 5 minutes and verify it drops cleanly back toward 600 ppm.",
      "Confirm the ambient glow feels helpful without being distracting during video calls before printing the angled ceramic case.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 08 · STORY DOCK (DIAL — WALNUT NFC KIDS AUDIO PLAYER) ──────────────────
  {
    id: "touchstone",
    code: "SD–08",
    name: "Story Dock",
    literalTitle: "Screen-Free Kids Audio Player",
    categoryLabel: "SCREEN-FREE KIDS AUDIO PLAYER",
    tagline:
      "Drop a wooden token onto the brass ring to play your own recorded bedtime stories, audiobooks, or albums — zero screen, zero app, zero subscriptions.",
    prompt:
      "An oiled-walnut circular desktop audio player with a recessed brass NFC landing ring, PN532 reader, knurled rotary volume collar, MAX98357A 3W speaker, warm diffused LED halo, and wooden NTAG215 story tokens.",
    form: "dial",
    finish: "walnut",
    dimensions: { width: 98, depth: 98, height: 32, radius: 49, wall: 2.6 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "touchstone",
      resolution: [128, 64],
      headline: "STORY DOCK",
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
      sensorIds: ["pn532-nfc", "ntag215-pack", "neopixel-jewel"],
      audioId: "max98357a-speaker",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasNfcLandingPad: true,
      hasAmbientLightMatrix: true,
      ambientGlowHex: "#F5A65B",
    },
    world: "sound",
    galleryHook:
      "Drop a wooden token to play your own recorded bedtime stories — zero screen, zero app",
    physicalTag: "NFC TOKENS · SPEAKER",
    backdropHex: "#E0D5C4",
    productBrief: {
      moment:
        "Giving a toddler or young kid total ownership over bedtime stories and grandparents' voice recordings without handing them a glowing tablet.",
      ritual:
        "Pick a wooden token from the tray and set it inside the brass ring. The warm amber halo breathes awake and your recorded story plays immediately. Lift the token to pause; twist the knurled ring for volume.",
      antiFeatures: [
        "No screen or video rabbit holes",
        "Plays your own MP3/WAV recordings",
        "Kid-droppable (no loose magnets)",
      ],
      capabilityIds: ["nfc-tokens", "i2s-voice", "ambient-glow", "rotary-ring"],
      howItWorks: [
        "An Adafruit PN532 NFC reader sits 2mm under the wood/PLA top deck and reads each $0.30 NTAG215 sticker UID reliably.",
        "ESP32-S3 maps each token UID to an audio file stored locally and drives the MAX98357A 3W digital I2S amplifier + enclosed speaker.",
        "A diffused RGBW NeoPixel Jewel glows soft candlelight amber while playing and fades dark automatically when the chapter finishes.",
        "The STEMMA rotary dial adjusts volume with crisp detents and pushes down to skip to the next chapter.",
      ],
      shoppingSlots: [
        {
          slotId: "sd-mcu",
          role: "Audio & NFC Controller",
          query: "ESP32-S3 Feather",
          preferredVendor: "adafruit",
          why: "Drives I2S audio cleanly, reads PN532 over I2C, and includes built-in USB-C LiPo charging.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "sd-nfc",
          role: "13.56MHz NFC Reader",
          query: "Adafruit PN532 NFC RFID breakout",
          preferredVendor: "adafruit",
          why: "Reads wooden tokens carrying NTAG215 stickers cleanly through a 3mm enclosure lid.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "sd-tags",
          role: "25× NTAG215 Token Stickers",
          query: "NTAG215 NFC stickers 25mm",
          preferredVendor: "any",
          why: "Stick one under any wooden disc, toy figure, or coaster to bind a story or album.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "sd-audio",
          role: "I2S Speaker & Amp",
          query: "MAX98357A I2S speaker",
          preferredVendor: "adafruit",
          why: "Clear spoken voice and gentle bedtime chimes with zero analog buzz.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "sd-dial",
          role: "Volume Detent Ring",
          query: "STEMMA QT rotary encoder",
          preferredVendor: "adafruit",
          why: "Tactile 24-click volume feel and push-to-skip chapter control.",
          quantity: 1,
          meshPartId: "encoder",
        },
        {
          slotId: "sd-glow",
          role: "Warm Nightlight Halo",
          query: "NeoPixel Jewel RGBW",
          preferredVendor: "adafruit",
          why: "Soft amber glow confirms playback without lighting up the whole bedroom.",
          quantity: 1,
          meshPartId: "light-ring",
        },
        {
          slotId: "sd-battery",
          role: "1200mAh LiPo Cell",
          query: "Lithium Ion Polymer Battery 1200mAh JST",
          preferredVendor: "adafruit",
          why: "Full week of 20-minute bedtime stories per USB-C charge (or leave plugged in on the nightstand).",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "SD–08 // STORY DOCK",
    firmwareStack: "CircuitPython 9 (adafruit_pn532 + audiobusio I2S + seesaw)",
    firmwareSnippet: `import board, time, audiobusio, audiocore, neopixel
from adafruit_pn532.i2c import PN532_I2C

i2c = board.STEMMA_I2C()
nfc = PN532_I2C(i2c)
nfc.SAM_configuration()

audio = audiobusio.I2SOut(board.D10, board.D11, board.D12)
halo = neopixel.NeoPixel(board.D5, 7, brightness=0.35)

TOKENS = {
    b"\\x04\\xA1\\x22\\x9C": "/stories/grandpa_bear.wav",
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
        halo.fill((0, 0, 0))
    time.sleep(0.15)`,
    printFilament: "PETG + TPU Bumper",
    printHoursEst: 3.2,
    printGramsEst: 76,
    honestLimits: [
      "Keep the NFC landing zone wood or PLA (<=3mm thick) — never place metal plating directly over the 13.56MHz coil.",
      "Wire MAX98357A VIN directly to the LiPo BAT / 5V rail so loud voice peaks never brown out the 3.3V regulator.",
      "Bridge A0 on the STEMMA rotary encoder (0x36 -> 0x37) so it clears the Feather's onboard fuel gauge.",
    ],
    stage1Tests: [
      "Stick NTAG215 stickers under 3 coasters and confirm the PN532 reads them cleanly through 3mm of cardboard over USB-C.",
      "Play a real bedtime story recording through the MAX98357A speaker at bedside distance to confirm clear voice and comfortable max volume.",
      "Check that lifting a token pauses reliably and dropping another switches stories in under half a second before printing the walnut dock.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },
];

export const DEFAULT_DESIGN: DeviceDesign = STARTER_PRESETS[0];

const LEGACY_PRESET_ALIASES: Record<string, string> = {
  wane: "mums-up",
  omen: "dog-fed",
  magpie: "plant-watcher",
  sip: "laundry-nag",
  chit: "air-monitor",
  beacon: "water-meter",
  hearth: "laundry-nag",
  loom: "print-watcher",
  plinth: "air-monitor",
};

export function getPresetById(id: string): DeviceDesign | undefined {
  const direct = STARTER_PRESETS.find((preset) => preset.id === id);
  if (direct) return direct;
  const alias = LEGACY_PRESET_ALIASES[id];
  return alias ? STARTER_PRESETS.find((preset) => preset.id === alias) : undefined;
}
