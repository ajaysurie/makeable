import type { DeviceDesign } from "@/types/hardware";

export const STARTER_PRESETS: DeviceDesign[] = [
  // ── 01 · FLIP LAMP (LANTERN) ───────────────────────────────────────────────
  {
    id: "wane",
    code: "FL–01",
    name: "Flip Lamp",
    literalTitle: "20-Min Reading Hourglass",
    categoryLabel: "FLIP-OVER READING HOURGLASS",
    tagline:
      "Flip Lamp is a bedtime reading light that is its own hourglass — turn it upside down and twenty minutes of warm light drain down the fluted glass until the room is dark.",
    prompt:
      "A flip-over bedside reading lantern with a 32-flute frosted opal chimney, turned oiled-walnut pedestal, knurled brass warmth band, 6-DoF flip IMU, and 8-LED RGBW warm light column that drains like luminous sand over twenty minutes.",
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
      headline: "FLIP LAMP",
      subline: "20 MIN LIGHT SAND",
      accentHex: "#FF954B",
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
      displayId: null,
      encoderId: "stemma-encoder",
      keysId: null,
      sensorIds: ["neopixel-stick-8", "mpu6050-imu"],
      audioId: null,
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasFlutedChimney: true,
      fluteCount: 32,
      ambientGlowHex: "#FF954B",
    },
    world: "light",
    galleryHook: "Turn upside down to pour 20 minutes of warm page light",
    physicalTag: "FLUTED LAMP · FLIP SENSOR",
    backdropHex: "#DDD4C5",
    productBrief: {
      moment:
        "Bedtime reading, late-night wind-down, and quiet timers where warm page light drains away naturally instead of buzzing an alarm.",
      ritual:
        "Lift Flip Lamp by its walnut foot, turn it over, and set it down. The fluted column fills and starts sinking. Flip mid-run and time spent becomes time left, same as sand; twist the brass collar for warmth or lay it on its side to switch it off.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app",
        "Silent wind-down (no alarm chime)",
      ],
      capabilityIds: ["ambient-glow", "rotary-ring", "imu-compass", "offline-hermit"],
      howItWorks: [
        "An LSM6DS3TR-C 6-DoF accelerometer feels when you turn Flip Lamp upside down (reversing remaining time like real sand) or lay it sideways to sleep.",
        "Warm-white RGBW NeoPixels stand vertically inside the 32-flute opal chimney, turning remaining minutes into three candles of soft 2200–3000K reading glow.",
        "A STEMMA QT rotary encoder coupled to the knurled brass collar lets you trim color warmth without touching a menu.",
        "Seeed XIAO ESP32S3 and a 1200mAh LiPo pack sit inside the Ø78mm walnut pedestal with USB-C recharging and a power-cut sleep switch.",
      ],
      shoppingSlots: [
        {
          slotId: "wn-mcu",
          role: "Compact Pedestal Brain",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Thumb-sized controller with integrated USB-C LiPo charging fits cleanly inside the Ø78mm walnut base.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "wn-light",
          role: "Warm RGBW Light Column",
          query: "NeoPixel Stick 8 RGBW warm white",
          preferredVendor: "adafruit",
          why: "Dedicated warm-white LED channel gives a real 3000K page light and warm 1800K ember with zero harsh blue cast.",
          quantity: 1,
          meshPartId: "light-ring",
        },
        {
          slotId: "wn-encoder",
          role: "Brass Warmth Collar",
          query: "STEMMA QT rotary encoder",
          preferredVendor: "adafruit",
          why: "24-detent rotary collar tunes candlelight warmth or pauses with a soft push.",
          quantity: 1,
          meshPartId: "encoder",
        },
        {
          slotId: "wn-imu",
          role: "Hourglass Flip Sensor",
          query: "LSM6DS3TR-C IMU STEMMA QT",
          preferredVendor: "adafruit",
          why: "Senses 180° flip-to-pour reversals and lay-on-side power off over a single I2C cable.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "wn-battery",
          role: "1200mAh Pedestal LiPo",
          query: "Lithium Ion Polymer Battery 1200mAh JST",
          preferredVendor: "adafruit",
          why: "Delivers roughly two weeks of nightly 20-minute reading sessions per USB-C charge when LED power is switched off in sleep.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "FL–01 // FLIP LAMP",
    firmwareStack: "CircuitPython 9 (neopixel RGBW + adafruit_lsm6ds + seesaw)",
    firmwareSnippet: `import board, time, neopixel
from adafruit_seesaw import seesaw, rotaryio
from adafruit_lsm6ds.lsm6ds3trc import LSM6DS3TRC

i2c = board.I2C()
imu = LSM6DS3TRC(i2c)
enc = seesaw.Seesaw(i2c, addr=0x36)
knob = rotaryio.IncrementalEncoder(enc)
column = neopixel.NeoPixel(board.D11, 8, bpp=4, brightness=0.40)

DURATION_S = 20 * 60
remaining = DURATION_S
warmth = 0.40
last_pos = knob.position
last_sign = 1

while True:
    ax, ay, az = imu.acceleration
    if abs(az) < 3.0 and max(abs(ax), abs(ay)) > 7.5:
        column.fill((0, 0, 0, 0))  # Laid on its side -> sleep
        time.sleep(0.25)
        continue

    sign = 1 if az >= 0 else -1
    if abs(az) > 7.5 and sign != last_sign:
        last_sign = sign
        remaining = DURATION_S - remaining if remaining < DURATION_S else DURATION_S

    pos = knob.position
    if pos != last_pos:
        warmth = max(0.0, min(1.0, warmth + (pos - last_pos) * 0.05))
        last_pos = pos

    lit = int((remaining / DURATION_S) * 8)
    for i in range(8):
        if i < lit:
            column[i] = (255, int(95 + warmth * 75), int(12 + warmth * 28), int(60 + warmth * 140))
        else:
            column[i] = (0, 0, 0, 0)
    remaining = max(0.0, remaining - 0.1)
    time.sleep(0.1)`,
    printFilament: "PLA Matte",
    printHoursEst: 4.8,
    printGramsEst: 118,
    honestLimits: [
      "Idle drain: dark NeoPixels still draw ~1mA each. Add a MOSFET or power-switch pin to cut LED rail in sleep, or 8–32 idle LEDs flatten the LiPo in days.",
      "Brightness: Flip Lamp gives about three candles of light — enough for a book page at 30cm, not a room. The last five minutes are for finishing a sentence, not a chapter.",
      "Print the 32-flute chimney in clear PETG (vase mode / 2 perimeters) or translucent opal PLA so the inner light spine blurs into a continuous glow.",
    ],
    stage1Tests: [
      "Plug XIAO + IMU + NeoPixel stick into laptop USB-C and flip the board upside down — confirm the warm light bar fills and drains cleanly.",
      "Stand the lit LED strip inside a frosted water glass or rolled parchment paper at 30cm — check if 3 candles of light feels cozy enough to read a page.",
      "Test laying the board on its side to verify instant sleep before committing to printing the 32-flute chimney.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 02 · RAIN DIAL (GAUGE) ─────────────────────────────────────────────────
  {
    id: "omen",
    code: "RD–02",
    name: "Rain Dial",
    literalTitle: "Knock-to-Check Weather Needle",
    categoryLabel: "RAIN-WARNING BAROMETER NEEDLE",
    tagline:
      "Rain Dial sits by your door and sweeps a vermilion needle to show how many minutes you have before it rains — knock twice to ask.",
    prompt:
      "A screenless circular matte-ceramic and brass analog rain-warning gauge tilted 12 degrees on folded brass easel feet, with a physical SG90 needle sweeping a 7-station NOW to DRY rain scale, knock-to-wake IMU, and Wi-Fi Open-Meteo precipitation forecast.",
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
      headline: "RAIN DIAL",
      subline: "MINUTES UNTIL RAIN",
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
      sensorIds: ["micro-servo-sg90", "mpu6050-imu"],
      audioId: null,
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasServoNeedle: true,
      standAngleDeg: 12,
      gaugeUnitLabel: "RAIN MIN",
      gaugeScaleMax: 90,
    },
    world: "kinetic",
    galleryHook: "Tap the dial by your door; brass needle points to minutes until rain",
    physicalTag: "ANALOG NEEDLE · NO SCREEN",
    backdropHex: "#E8E5DA",
    productBrief: {
      moment:
        "Grabbing your keys by the front door and knowing in one physical glance whether you need a coat — zero phone unlock, zero glowing pixels.",
      ritual:
        "Knock twice on Rain Dial's bezel the way people tap an old brass barometer. The vermilion needle swings with a soft 0.3s whirr, checks live 15-minute precipitation from Open-Meteo, and settles on NOW · 15 · 30 · 45 · 60 · 90 · DRY while you put on your shoes.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app or API key",
        "Dead-silent between sweeps (PWM detach)",
      ],
      capabilityIds: ["wifi-glance", "imu-compass", "offline-hermit"],
      howItWorks: [
        "A TowerPro SG90 9g micro servo sits inside the concealed rear relief pocket and drives the balanced vermilion pointer across 7 crisp 25° stations (honest to an SG90's ~3° gear deadband).",
        "An LSM6DS3TR-C accelerometer detects a crisp double-knock on the case so there is no visible button to mar the bezel.",
        "XIAO ESP32S3 fetches free, keyless Open-Meteo minutely_15 precipitation over Wi-Fi, sweeps the pointer, and cuts PWM duty cycle so the servo never buzzes.",
        "Folded 4mm brass easel feet tilt the dial 12° upward on a console table (or disappear cleanly in Wall Mount mode).",
      ],
      shoppingSlots: [
        {
          slotId: "om-mcu",
          role: "Wi-Fi Barometer Brain",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Fetches Open-Meteo minutely_15 rain timing over Wi-Fi and drives hardware 50Hz servo PWM.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "om-servo",
          role: "Physical Needle Actuator",
          query: "SG90 micro servo",
          preferredVendor: "adafruit",
          why: "180° micro servo presses straight onto the pointer hub with no gears to print.",
          quantity: 1,
          meshPartId: "servo",
        },
        {
          slotId: "om-knock",
          role: "Double-Knock Wake Sensor",
          query: "LIS3DH accelerometer",
          preferredVendor: "adafruit",
          why: "Hardware tap detection lets you knock twice on the housing like a barometer with zero visible buttons.",
          quantity: 1,
          meshPartId: "sensor",
        },
        {
          slotId: "om-battery",
          role: "1200mAh Standby LiPo",
          query: "Lithium Ion Polymer Battery 1200mAh JST",
          preferredVendor: "adafruit",
          why: "With PWM detached between checks, lasts weeks on a shelf or runs corded over USB-C.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "RD–02 // RAIN DIAL",
    firmwareStack: "CircuitPython 9 (pwmio + adafruit_motor.servo + Open-Meteo minutely_15)",
    firmwareSnippet: `import board, time, pwmio
from adafruit_motor import servo
from adafruit_lsm6ds.lsm6ds3trc import LSM6DS3TRC

# 7 honest stations 25° apart: NOW · 15 · 30 · 45 · 60 · 90 · DRY
STATIONS_DEG = [15, 40, 65, 90, 115, 140, 165]

i2c = board.I2C()
imu = LSM6DS3TRC(i2c)
pwm = pwmio.PWMOut(board.D9, duty_cycle=0, frequency=50)
needle = servo.Servo(pwm, min_pulse=500, max_pulse=2400)

def point_rain_station(idx):
    needle.angle = STATIONS_DEG[max(0, min(6, idx))]
    time.sleep(0.55)
    pwm.duty_cycle = 0  # Cut servo loose so it rests completely silent

# Startup calibration sweep, then settle on "30 min"
point_rain_station(2)
while True:
    ax, ay, az = imu.acceleration
    if abs(az - 9.8) > 4.2:  # Knock detected on case
        point_rain_station(0)
        time.sleep(0.4)
        point_rain_station(2)
    time.sleep(0.05)`,
    printFilament: "PLA Matte",
    printHoursEst: 3.4,
    printGramsEst: 92,
    honestLimits: [
      "Precision & sound: an SG90 has ~3° of deadband/gear slop and emits a brief 0.3s whirr per move — designed for 7 crisp rain stations, never a 60-division hairline scale.",
      "Holding & power: wire a 4700µF reservoir capacitor across servo 5V/GND so startup current never browns out the MCU, and balance the needle (<2g) so it holds by gear friction once PWM cuts loose.",
      "Keep rear case depth ≥36mm so the 34×16×31mm SG90 pocket, mounting ears, and 3-wire harness stay completely enclosed.",
    ],
    stage1Tests: [
      "Tape a cut-out paper arrow onto the $6 SG90 servo horn and power over USB-C — confirm all 7 stations (NOW to DRY) read clearly from 6 feet away.",
      "Tap the desk twice next to the accelerometer and confirm it fetches Open-Meteo rain timing and detaches PWM so the servo rests dead silent.",
      "Check whether the brief 0.3s servo whirr feels charming by the front door before printing the circular bezel.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 03 · COLOR WAND (WAND) ─────────────────────────────────────────────────
  {
    id: "magpie",
    code: "CW–03",
    name: "Color Wand",
    literalTitle: "Color-Stealing Musical Stick",
    categoryLabel: "COLOR-STEALING MUSICAL WAND",
    tagline:
      "Color Wand steals the color of whatever you touch it to, glows that color along its spine, and sings it back as a musical note.",
    prompt:
      "An ergonomic matte-ceramic handheld optical wand with an 11-degree oblique twin-lens nose housing a TCS34725 RGB color sensor and VL53L0X ToF ranger, a single vermilion thumb trigger, an 8-LED RGBW memory spine, and an I2S speaker that sings each stolen color as a musical note.",
    form: "wand",
    finish: "ceramic",
    dimensions: { width: 148, depth: 36, height: 28, radius: 14, wall: 2.0 },
    sparkVibe: 3,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "wand",
      resolution: [128, 64],
      headline: "COLOR WAND",
      subline: "STEAL COLOR · SING NOTE",
      accentHex: "#F2572B",
    },
    controls: {
      hasEncoder: false,
      encoderKnurled: false,
      keyCount: 1,
      keyLabels: ["STEAL"],
      accentKeyIndex: 0,
    },
    modules: {
      computeId: "xiao-esp32s3",
      displayId: null,
      encoderId: null,
      keysId: null,
      sensorIds: ["tcs34725-color", "vl53l0x", "neopixel-stick-8"],
      audioId: "max98357a-speaker",
      batteryId: "lipo-500",
      useMagnets: false,
    },
    features: {
      hasOpticalHead: true,
      headAngleDeg: 11,
      ambientGlowHex: "#F2572B",
    },
    world: "field",
    galleryHook: "Touch a leaf, sock, or book to steal its color and play it as a note",
    physicalTag: "COLOR SENSOR · SPEAKER",
    backdropHex: "#DBE1DE",
    productBrief: {
      moment:
        "Backyard color scavenger hunts with kids, sampling real-world pigments on a walk, or turning a bookshelf, sweater, and houseplant into an 8-note melody.",
      ritual:
        "Press Color Wand's twin-lens nose against a leaf, a mug, or a rug and squeeze the vermilion thumb trigger. The nose flashes white, the next light along the shaft turns leaf-green, and the wand sings that green's note. Fill the spine, then squeeze in mid-air to play your stolen colors as a tune.",
      antiFeatures: [
        "No screen — ambient only",
        "Zero phone app",
        "Real speaker notes (never harsh piezo beeps)",
      ],
      capabilityIds: ["ambient-glow", "i2s-voice", "tof-laser", "offline-hermit"],
      howItWorks: [
        "TCS34725 carries its own white illumination LED and IR-blocking filter inside the oblique smoked nose shroud so it reads true surface pigment, not room light.",
        "VL53L0X time-of-flight ranging distinguishes contact thefts (<15mm) from a mid-air trigger squeeze that plays back your collected melody.",
        "An 8-LED NeoPixel Stick along the wand spine stores one glowing color slot per theft, visible from either side.",
        "MAX98357A I2S amp + mini oval speaker in the tail maps stolen hue smoothly to musical pitch (red lowest, violet highest).",
      ],
      shoppingSlots: [
        {
          slotId: "mg-mcu",
          role: "Wand Core Controller",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Narrow 17.5mm board slides longitudinally inside the ribbed 36mm grip with USB-C at the tail.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "mg-color",
          role: "Illuminated Color Eye",
          query: "TCS34725 RGB color sensor",
          preferredVendor: "adafruit",
          why: "Built-in white lamp + IR filter reads true surface color inside the 6mm optical shroud.",
          quantity: 1,
          meshPartId: "optics",
        },
        {
          slotId: "mg-tof",
          role: "Contact vs. Air Ranger",
          query: "VL53L0X time of flight",
          preferredVendor: "adafruit",
          why: "Detects pressing the nose to an object vs. squeezing in mid-air to sing the whole stolen tune.",
          quantity: 1,
          meshPartId: "optics",
        },
        {
          slotId: "mg-light",
          role: "8-Color Memory Spine",
          query: "NeoPixel Stick 8 RGBW",
          preferredVendor: "adafruit",
          why: "Eight glowing memory slots show every color you have stolen along the wand shaft.",
          quantity: 1,
          meshPartId: "light-ring",
        },
        {
          slotId: "mg-audio",
          role: "Musical Voice Speaker",
          query: "MAX98357A I2S speaker",
          preferredVendor: "adafruit",
          why: "Plays warm harmonic synth notes mapped from hue to pitch instead of tinny buzzer beeps.",
          quantity: 1,
          meshPartId: "audio",
        },
        {
          slotId: "mg-battery",
          role: "500mAh Handle LiPo",
          query: "Lithium Ion Polymer Battery 500mAh JST",
          preferredVendor: "adafruit",
          why: "Slim flat cell slides cleanly beneath the core inside the ergonomic grip.",
          quantity: 1,
          meshPartId: "battery",
        },
      ],
    },
    silkscreenTop: "CW–03 // COLOR WAND",
    firmwareStack: "CircuitPython 9 (adafruit_tcs34725 + adafruit_vl53l0x + audiobusio + neopixel)",
    firmwareSnippet: `import board, digitalio, time, colorsys, neopixel
import adafruit_tcs34725, adafruit_vl53l0x

# Shift VL53L0X from 0x29 -> 0x30 via XSHUT so TCS34725 keeps fixed 0x29
xshut = digitalio.DigitalInOut(board.D2)
xshut.switch_to_output(value=False)
time.sleep(0.05)
xshut.value = True
time.sleep(0.05)

i2c = board.I2C()
tof = adafruit_vl53l0x.VL53L0X(i2c)
tof.set_address(0x30)
eye = adafruit_tcs34725.TCS34725(i2c)
spine = neopixel.NeoPixel(board.D11, 8, bpp=4, brightness=0.4)
trigger = digitalio.DigitalInOut(board.D5)
trigger.switch_to_input(pull=digitalio.Pull.UP)

SCALE_HZ = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3]
palette = []

while True:
    if not trigger.value:
        if tof.range < 35:  # Pressed against an object -> steal its color!
            r, g, b = eye.color_rgb_bytes
            hue, sat, val = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            slot = len(palette) % 8
            spine[slot] = (r, g, b, 8)
            palette.append(SCALE_HZ[int(hue * (len(SCALE_HZ) - 1))])
        time.sleep(0.28)
    time.sleep(0.03)`,
    printFilament: "PETG",
    printHoursEst: 2.9,
    printGramsEst: 68,
    honestLimits: [
      "Contact only: the TCS34725 color eye works within ~6mm inside its dark shroud — it cannot steal the sky, a far wall, or a glowing phone screen.",
      "Missing colors: RGB LEDs cannot glow true brown, grey, or black — dark shades return warm amber or play a low percussion thunk without filling a slot.",
      "VL53L0X and TCS34725 both default to I2C 0x29: wire VL53L0X XSHUT to D2 to reassign 0x30 at boot. Both 148mm halves pack cleanly in parallel Z rows on a 256×256mm bed.",
    ],
    stage1Tests: [
      "Rubber-band the XIAO, TCS34725 color sensor, and NeoPixel stick to a wooden ruler over USB-C — press against 5 household items and verify accurate colors.",
      "Check if the mini speaker plays pleasant musical notes at arm's length and whether kids keep grabbing it after 10 minutes.",
      "Verify the black tape/cardboard shroud around the color sensor blocks room glare before printing the 148mm wand shell.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 04 · COFFEE COASTER (TRAY) ─────────────────────────────────────────────
  {
    id: "sip",
    code: "CC–04",
    name: "Coffee Coaster",
    literalTitle: "Mug-Temp Light Dish",
    categoryLabel: "THERMAL MUG LANDING DISH",
    tagline:
      "Coffee Coaster is a stoneware-inspired dish that glows amber while your drink is scalding, breathes warm white in your 130–145 °F sip window, and blinks at last call.",
    prompt:
      "An ultra-low 16mm concave matte-ceramic mug coaster and landing dish with a central open MLX90614 infrared underside eye, recessed 24-LED warm RGBW diffuser ring, quiet chime, and USB-C power with zero lithium battery under hot mugs.",
    form: "tray",
    finish: "ceramic",
    dimensions: { width: 116, depth: 116, height: 16, radius: 58, wall: 2.0 },
    sparkVibe: 2,
    buildMode: "breakouts",
    display: {
      enabled: false,
      tech: "oled",
      theme: "tray",
      resolution: [128, 64],
      headline: "COFFEE COASTER",
      subline: "130–145 °F WINDOW",
      accentHex: "#FFB03E",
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
      sensorIds: ["mlx90614-ir-temp", "neopixel-ring-24"],
      audioId: "piezo-buzzer",
      batteryId: null,
      useMagnets: false,
    },
    features: {
      hasThermalRing: true,
      dishDepthMm: 5.6,
      ambientGlowHex: "#FFB03E",
    },
    world: "surface",
    galleryHook: "Glows amber while scalding, warm white at 135 °F, blinks before cold",
    physicalTag: "IR TEMP EYE · USB-C DISH",
    backdropHex: "#E6DCD0",
    productBrief: {
      moment:
        "Pouring morning coffee or oolong tea, getting pulled into work, and never again taking a scalding first sip or discovering an hour later your mug went cold.",
      ritual:
        "Pour, set your mug into Coffee Coaster's shallow concave dish, and walk away. The recessed inner halo burns deep vermilion while too hot, breathes warm gold-white once when it enters your 130–145 °F window, and gives two soft blinks at last call. Lift the mug and it goes dark.",
      antiFeatures: [
        "No screen — ambient only",
        "No lithium battery under a 180 °F mug (USB-C powered)",
        "Contactless sensing (no wet probe to wipe)",
      ],
      capabilityIds: ["thermal-ir", "ambient-glow", "offline-hermit"],
      howItWorks: [
        "An MLX90614 contactless infrared eye looks upward through an open central chimney to measure both mug underside temperature and room temperature (detecting mug presence with no second sensor).",
        "A 24-LED warm-white RGBW NeoPixel Ring nests under the inner bevel diffuser so light washes the ceramic dish with zero exposed LED dots.",
        "USB-C power feeds the XIAO ESP32S3 and 24-LED ring cleanly with zero thermal risk to a lithium battery beneath hot ceramic.",
        "A quiet piezo pip optionally marks the exact moment your drink drops into its drinking window.",
      ],
      shoppingSlots: [
        {
          slotId: "sp-mcu",
          role: "Planar USB-C Controller",
          query: "XIAO ESP32S3",
          preferredVendor: "any",
          why: "Low-profile 4.5mm controller fits flat inside the shallow 16mm dish and powers directly from USB-C.",
          quantity: 1,
          meshPartId: "mcu",
        },
        {
          slotId: "sp-ir",
          role: "Contactless IR Eye",
          query: "MLX90614 IR temperature sensor",
          preferredVendor: "adafruit",
          why: "Reads mug underside heat and room ambient without touching liquid — knows when a mug lands with zero extra switch.",
          quantity: 1,
          meshPartId: "optics",
        },
        {
          slotId: "sp-ring",
          role: "24-LED Diffuser Halo",
          query: "NeoPixel Ring 24 RGBW warm white",
          preferredVendor: "adafruit",
          why: "Dedicated warm-white LED channel creates the calm 'drink now' breath while amber signals too-hot or last call.",
          quantity: 1,
          meshPartId: "light-ring",
        },
      ],
    },
    silkscreenTop: "CC–04 // COFFEE COASTER",
    firmwareStack: "CircuitPython 9 (adafruit_mlx90614 + neopixel RGBW + pwmio)",
    firmwareSnippet: `import board, time, pwmio, neopixel
import adafruit_mlx90614

i2c = board.I2C()
mlx = adafruit_mlx90614.MLX90614(i2c)
ring = neopixel.NeoPixel(board.D11, 24, bpp=4, brightness=0.35)
chime = pwmio.PWMOut(board.A2, frequency=2400, duty_cycle=0)
chimed = False

# Defaults calibrated for ceramic mug underside (~10-20°F cooler than liquid)
while True:
    obj_f = mlx.object_temperature * 9.0 / 5.0 + 32.0
    amb_f = mlx.ambient_temperature * 9.0 / 5.0 + 32.0
    if obj_f - amb_f < 6.0:
        ring.fill((0, 0, 0, 0))          # Empty dish
        chimed = False
    elif obj_f > 145.0:
        ring.fill((240, 62, 18, 0))      # Too hot — ember vermilion
        chimed = False
    elif obj_f >= 130.0:
        ring.fill((255, 176, 52, 110))   # 130-145°F drinking window — warm gold
        if not chimed:
            chime.duty_cycle = 16000
            time.sleep(0.08)
            chime.duty_cycle = 0
            chimed = True
    else:
        ring.fill((95, 195, 165, 20))    # Last call / cooling — soft sage
    time.sleep(0.8)`,
    printFilament: "PETG",
    printHoursEst: 2.4,
    printGramsEst: 64,
    honestLimits: [
      "What it measures: MLX90614 reads the mug's underside, which lags and runs 10–20 °F cooler than the drink. Vacuum-insulated steel and double-wall mugs read near room temperature and do not work.",
      "Open IR eye: standard glass and acrylic block far-infrared completely, so the center aperture stays open above a raised drip rim (survives rings of drips, not a tipped mug).",
      "USB-C only (no LiPo cell under a 180 °F mug) and print in PETG or mount under a drilled stoneware coaster with a cork thermal break.",
    ],
    stage1Tests: [
      "Set your favorite ceramic mug over the bare MLX90614 sensor on two pencils — log the exact underside reading when the coffee tastes ideal to you.",
      "Verify your daily mug isn't vacuum-insulated stainless steel (double-wall mugs hide heat from far-IR sensors).",
      "Check the 24-LED warm white glow under a sheet of parchment paper before printing the PETG dish.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 05 · CHIT PRINTER (DESK THERMAL PRINTER) ───────────────────────────────
  {
    id: "chit",
    code: "CP–05",
    name: "Chit Printer",
    literalTitle: "Mini Desk Receipt Printer",
    categoryLabel: "ONE-BUTTON PAPER PRINTER",
    tagline:
      "Chit Printer is a matte ceramic desk wedge with one giant vermilion key — press to print a tear-off daily mission, chore stub, or note on paper.",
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
      headline: "CHIT PRINTER",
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
      displayId: "thermal-printer-58mm",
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
    world: "paper",
    galleryHook: "Press one key to print chores, notes, or daily prompts on paper",
    physicalTag: "58MM THERMAL PAPER",
    backdropHex: "#E9DED3",
    productBrief: {
      moment:
        "Kitchen-counter clarity: turning vague intentions, errands, or morning surprises into a physical paper slip you actually carry.",
      ritual:
        "Tap the single vermilion key once while coffee brews. Chit Printer chirps softly, feeds 7cm of warm 58mm paper out the top tear-bar, and gives you one crisp task, weather brief, or family prompt.",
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
    silkscreenTop: "CP–05 // CHIT PRINTER",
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
      "Thermal printheads spike to 1.5–2.0A while printing — power Chit Printer from a 5V/2A USB-C wall adapter for crisp dark blacks (a small LiPo alone will print faint).",
      "Leave a hinged top hatch so dropping in a fresh $1 58mm×30mm receipt roll takes 5 seconds without tools.",
      "Thermal paper fades if left on a sunny car dashboard — perfect for daily chits, not 10-year archival records.",
    ],
    stage1Tests: [
      "Wire the 58mm thermal printer to 5V/2A + Feather TX and print 3 test slips bare on your desk to verify dark, crisp text.",
      "Put the printer on your kitchen counter for two days — see if ripping off a paper slip actually sticks better than phone reminders.",
      "Measure paper curl and tear bar angle before printing the angled desk enclosure.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 06 · STORY DOCK (DIAL NFC AUDIO DOCK) ──────────────────────────────────
  {
    id: "touchstone",
    code: "SD–06",
    name: "Story Dock",
    literalTitle: "Screen-Free NFC Audio Player",
    categoryLabel: "NFC AUDIO & STORY DOCK",
    tagline:
      "Story Dock is a screen-free oiled-walnut story & music player — drop a wooden token on the brass ring to play, twist the dial for volume.",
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
    world: "sound",
    galleryHook: "Drop a wooden token on the ring to play bedtime stories or albums",
    physicalTag: "NFC TOKENS · SPEAKER",
    backdropHex: "#E0D5C4",
    productBrief: {
      moment:
        "Screen-free bedtime stories, vinyl-like album rituals, and calm morning routines without unlocking a phone.",
      ritual:
        "Pick a carved wooden token from the tray, set it onto Story Dock's recessed brass ring, and watch the amber halo swell as audio begins. Lift the token to pause; twist the knurled bezel for volume.",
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
    silkscreenTop: "SD–06 // STORY DOCK",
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
    stage1Tests: [
      "Stick NTAG215 stickers under 3 coasters or wooden blocks and test reading UIDs through a 3mm piece of cardboard before printing or turning wood.",
      "Play a full bedtime story through the MAX98357A speaker at bedroom distance to verify zero hiss and comfortable volume range.",
      "Check that lifting a token pauses reliably and dropping another switches tracks in under half a second.",
    ],
    kidSafe: true,
    synthesizedBy: "preset",
  },

  // ── 07 · TRAIL PAGER (FIELD LORA PAGER) ────────────────────────────────────
  {
    id: "beacon",
    code: "TP–07",
    name: "Trail Pager",
    literalTitle: "2-Mile Off-Grid LoRa Radio",
    categoryLabel: "OFF-GRID LORA PAGER",
    tagline:
      "Trail Pager is an anodized 2-mile off-grid 915MHz LoRa pocket communicator with stubby antenna, compass bearing, and glove-friendly keys.",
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
      headline: "TRAIL PAGER",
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
      sensorIds: ["lsm303agr", "lora-915-radio"],
      audioId: "drv2605l-haptic",
      batteryId: "lipo-1200",
      useMagnets: false,
    },
    features: {
      hasAntenna: true,
    },
    world: "field",
    galleryHook: "Ping your group on ski slopes or trails with zero cell service",
    physicalTag: "LORA 915MHZ · OFF-GRID",
    backdropHex: "#D8DFDF",
    productBrief: {
      moment:
        "Staying linked across ski slopes, national parks, and music festivals when cell towers disappear and batteries freeze.",
      ritual:
        "Twist the knurled dial to pick a preset check-in ('AT LIFT', 'MEET CAMP', 'ALL GOOD'), hit the vermilion SEND key, and feel a crisp double-thump when a teammate's Trail Pager acknowledges 2 miles away.",
      antiFeatures: [
        "Zero phone app",
        "Weeks of battery life",
      ],
      capabilityIds: ["lora-offgrid", "imu-compass", "haptic-clicks", "rotary-ring"],
      howItWorks: [
        "A 915MHz LoRa packet radio transmits low-bandwidth encrypted text and RSSI pings miles across open terrain without cell service.",
        "An LSM303AGR compass provides magnetic heading so you can orient toward camp or trail waypoints.",
        "DRV2605L haptics deliver silent pocket alerts when an incoming ping arrives even inside a ski jacket.",
      ],
      shoppingSlots: [
        {
          slotId: "bc-lora",
          role: "915MHz LoRa Radio Core",
          query: "LoRa ESP32 915",
          preferredVendor: "lilygo",
          why: "Integrated ESP32-S3 + 915MHz LoRa transceiver + SMA antenna mount.",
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
    silkscreenTop: "TP–07 // TRAIL PAGER",
    firmwareStack: "Arduino / Meshtastic-compatible RadioLib SX1262",
    firmwareSnippet: `#include <RadioLib.h>

SX1262 radio = new Module(8, 14, 12, 13); // 915MHz LoRa SPI pins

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
      "NEVER power up or transmit on LoRa without the 915MHz SMA antenna screwed on — un-terminated RF can damage the transceiver amplifier.",
      "915MHz is license-free ISM band in North America; use an 868MHz module if operating in Europe.",
      "Keep rear magnets off Trail Pager so the LSM303AGR compass stays true.",
    ],
    stage1Tests: [
      "Snap two Feather + RFM95W boards together on USB battery packs and walk 4 blocks apart to confirm clean 915MHz packet pings.",
      "Verify you can read the OLED status line outdoors in bright sunlight and feel the haptic buzz through a jacket pocket.",
      "Check SMA/u.FL antenna cable strain relief before printing the ruggedized field shell.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 08 · PRESENCE LIGHT (TILE MMWAVE PRESENCE TOTEM) ───────────────────────
  {
    id: "hearth",
    code: "PL–08",
    name: "Presence Light",
    literalTitle: "Radar Ambient Wall Glow",
    categoryLabel: "RADAR AMBIENT WALL LIGHT",
    tagline:
      "Presence Light is a frosted translucent light stone with 24GHz mmWave radar and air sensing — warms gently as you enter and fades dark when the room empties.",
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
      headline: "PRESENCE LIGHT",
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
      sensorIds: ["mmwave-24ghz-radar", "neopixel-jewel", "bme680"],
      audioId: "drv2605l-haptic",
      batteryId: "lipo-1200",
      useMagnets: true,
    },
    features: {
      hasAmbientLightMatrix: true,
      ambientGlowHex: "#FA8231",
    },
    world: "light",
    galleryHook: "Warms gently when someone walks in; fades dark when the room empties",
    physicalTag: "MMWAVE RADAR · GLOW",
    backdropHex: "#D5D0C8",
    productBrief: {
      moment:
        "Making a studio, bedroom, or entryway feel gently alive — signaling stuffy air or pacing evening breath without a single pixel of text.",
      ritual:
        "Walk into the room and Presence Light's 24GHz radar senses you through the frosted shell, blooming a warm amber glow. If indoor air goes stale, its halo shifts to soft terracotta until you crack a window. Tap once for a 3-minute 6-BPM breathing wave.",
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
          why: "Adds a gentle tactile heartbeat if you pick Presence Light up for eyes-closed breathing.",
          quantity: 1,
          meshPartId: "audio",
        },
      ],
    },
    silkscreenTop: "PL–08 // PRESENCE LIGHT",
    firmwareStack: "ESPHome / Arduino ESP32 (24GHz mmWave + FastLED RGBW + BME680)",
    firmwareSnippet: `#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel glow(7, D2, NEO_GRBW + NEO_KHZ800);
constexpr int RADAR_OUT_PIN = D3; // 24GHz mmWave presence output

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
      "24GHz mmWave radar draws ~75mA continuously — run Presence Light off a sleek USB-C wall cable for 24/7 presence or expect ~14 hours unplugged.",
      "Mount the BME680 near a bottom vent slot away from the LED matrix so warm LEDs never skew air temperature readings.",
      "24GHz radar can see through thin drywall — set max range gate to 2.5m in firmware to ignore hallway footsteps.",
    ],
    stage1Tests: [
      "Mount the bare XIAO + 24GHz mmWave radar + NeoPixels on your wall with painter's tape for an evening to tune detection range without false pets/fan triggers.",
      "Confirm the radar still detects you sitting completely still reading after 10 minutes (where cheap PIR motion sensors fail).",
      "Hold frosted polycarbonate or parchment over the LEDs to pick the exact warm glow intensity before printing.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 09 · CHORD PAD (FIELD POCKET SYNTH) ────────────────────────────────────
  {
    id: "loom",
    code: "CH–09",
    name: "Chord Pad",
    literalTitle: "4-Key Pocket Chord Synth",
    categoryLabel: "4-KEY POCKET CHORD SYNTH",
    tagline:
      "Chord Pad is a smoked polycarbonate pocket chord & drum machine with 4 Kailh Choc keys, RP2040 zero-latency audio, and a brass voicing dial.",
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
      headline: "CHORD PAD",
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
    world: "sound",
    galleryHook: "Four mechanical keys and a brass dial for instant lo-fi chords",
    physicalTag: "4 CHOC KEYS · SYNTH",
    backdropHex: "#D4D6D0",
    productBrief: {
      moment:
        "Jamming on rich lo-fi seventh chords on the couch or train in 3 seconds flat — zero DAW, zero Bluetooth lag, zero phone.",
      ritual:
        "Flip the physical power switch and Chord Pad boots in 100ms. Tap the four hot-swap mechanical Choc keys to strum chord progressions while twisting the Bourns wheel to morph tape wobble, octave, and drum groove.",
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
    silkscreenTop: "CH–09 // CHORD PAD",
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
    stage1Tests: [
      "Plug the Feather RP2040 + I2S speaker + 4 switches on a breadboard over USB-C and play 4 chord progressions to verify zero-latency polyphony.",
      "Test chord-voicing detents on the rotary encoder and confirm the onboard speaker sounds warm without rattling.",
      "Check finger spacing across the 4 Kailh Choc switches before printing the slim pocket frame.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },

  // ── 10 · FOCUS WEDGE (DESK E-PAPER MONOLITH) ───────────────────────────────
  {
    id: "plinth",
    code: "FW–10",
    name: "Focus Wedge",
    literalTitle: "e-Ink Pomodoro Desk Timer",
    categoryLabel: "E-INK POMODORO DESK TIMER",
    tagline:
      "Focus Wedge is an oiled-walnut e-Ink Pomodoro desk timer with a heavy brass detent dial and silent haptic ticks — runs months per charge.",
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
      headline: "FOCUS WEDGE",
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
    world: "paper",
    galleryHook: "Twist the brass dial to lock a focus block on glare-free e-Ink",
    physicalTag: "2.9\" E-INK · BRASS DIAL",
    backdropHex: "#EAE5D9",
    productBrief: {
      moment:
        "Leaving your phone in another room while keeping an heirloom, glare-free focus block right under your monitor.",
      ritual:
        "Twist Focus Wedge's weighted brass dial in crisp 5-minute detents, push to commit, and feel one quiet haptic thump. Glare-free e-Ink shows remaining focus time like printed paper and gently double-taps your desk when the sprint completes.",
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
    silkscreenTop: "FW–10 // FOCUS WEDGE",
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
    stage1Tests: [
      "Snap the 2.9\" e-Ink FeatherWing straight onto the ESP32-S3 Feather + STEMMA encoder (zero soldering!) and run two real 25-minute work sessions.",
      "Check that partial e-Ink refreshes every minute stay crisp without distracting full-screen flashes.",
      "Prop the bare stack against a book at 14° to confirm desk glanceability before printing the walnut/ceramic wedge.",
    ],
    kidSafe: false,
    synthesizedBy: "preset",
  },
];

export const DEFAULT_DESIGN: DeviceDesign = STARTER_PRESETS[0];

export function getPresetById(id: string): DeviceDesign | undefined {
  return STARTER_PRESETS.find((preset) => preset.id === id);
}
