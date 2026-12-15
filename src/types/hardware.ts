export type FormFactorId =
  | "field"
  | "desk"
  | "dial"
  | "tile"
  | "lantern"
  | "gauge"
  | "tray"
  | "wand";

export type ObjectWorld =
  | "light"
  | "kinetic"
  | "surface"
  | "paper"
  | "field"
  | "sound";

export type TwistMutationId =
  | "kinetic"
  | "screenless"
  | "kid-friendly"
  | "wall-mount"
  | "crossbreed";

export type BuildStageId = "desk-proof" | "printed-shell" | "custom-pcb";

export type MaterialId =
  | "ceramic"
  | "aluminum"
  | "pla"
  | "polycarbonate"
  | "walnut";

export type DisplayTech = "oled" | "eink" | "ips";

export type CameraPresetId = "hero" | "isometric" | "pcb" | "assembly" | "scale";

export type StudioSheetTab = "parts" | "wiring" | "print" | "studio";

export type SparkVibeLevel = 1 | 2 | 3 | 4 | 5;

export type ComponentCategory =
  | "compute"
  | "display"
  | "controls"
  | "sensors"
  | "audio"
  | "power"
  | "mechanical";

export type VendorId =
  | "adafruit"
  | "digikey"
  | "seeed"
  | "m5stack"
  | "waveshare"
  | "amazon";

export type BuildDepth = "snap" | "tin" | "wire" | "board";
export type LivingPlace = "pocket" | "desk" | "wall" | "trail";
export type TactileFeel = "still" | "detent" | "clack" | "point";
export type RadioProfile = "hermit" | "glancer" | "companion" | "swarm";

export interface VibeDialState {
  place: LivingPlace;
  feel: TactileFeel;
  depth: BuildDepth;
  radio: RadioProfile;
  locks: {
    place?: boolean;
    feel?: boolean;
    depth?: boolean;
    radio?: boolean;
  };
  kidSafe: boolean;
}

export interface DimensionsMm {
  width: number;
  depth: number;
  height: number;
  radius: number;
  wall: number;
}

export interface CatalogComponent {
  id: string;
  name: string;
  shortName: string;
  category: ComponentCategory;
  priceUsd: number;
  priceNote?: "verified" | "estimated";
  vendor: VendorId;
  vendorSku: string;
  digikeyPn?: string;
  amazonAsin?: string;
  url: string;
  bus: string;
  i2cAddresses?: string[];
  voltageV: number;
  peakCurrentMa: number;
  solderJoints: number;
  dimensionsMm: { w: number; d: number; h: number };
  why: string;
  notes?: string;
  /** Used to link 3D scene meshes to this component */
  meshPartId:
    | "mcu"
    | "display"
    | "encoder"
    | "keys"
    | "sensor"
    | "audio"
    | "battery"
    | "inserts"
    | "magnets"
    | "switch"
    | "servo"
    | "optics"
    | "light-ring";
}

export interface DeviceDisplaySpec {
  enabled: boolean;
  tech: DisplayTech;
  theme:
    | "touchstone"
    | "hearth"
    | "chit"
    | "beacon"
    | "plinth"
    | "loom"
    | "lantern"
    | "gauge"
    | "tray"
    | "wand"
    | "sidequest"
    | "lodestone"
    | "chordling"
    | "daybreak"
    | "bloom"
    | "whyfinder"
    | "watermeter"
    | "printwatcher"
    | "airmonitor"
    | "custom";
  resolution: [number, number];
  headline: string;
  subline: string;
  accentHex?: string;
}

export interface ProductBrief {
  moment: string;
  ritual: string;
  antiFeatures: string[];
  capabilityIds: string[];
  howItWorks: string[];
  shoppingSlots: Array<{
    slotId: string;
    role: string;
    query: string;
    preferredVendor?: "adafruit" | "m5stack" | "pimoroni" | "lilygo" | "any";
    why: string;
    quantity?: number;
    meshPartId?: CatalogComponent["meshPartId"];
  }>;
}

export interface DistinctiveHardwareFeatures {
  hasAntenna?: boolean;
  hasThermalPaperSlot?: boolean;
  hasNfcLandingPad?: boolean;
  hasAmbientLightMatrix?: boolean;
  ambientGlowHex?: string;
  /** Wall-mounted bracket variant (removes desk feet / adds keyhole mount) */
  wallMounted?: boolean;
  /** Softened child-friendly bumper ring & oversized single control */
  hasKidBumper?: boolean;
  /** Physical analog servo needle indicator */
  hasServoNeedle?: boolean;
  /** Fluted translucent light chimney */
  hasFlutedChimney?: boolean;
  /** Oblique dual-lens optical head */
  hasOpticalHead?: boolean;
  /** Annular status diffuser ring */
  hasThermalRing?: boolean;
  /** Lantern longitudinal flute count (16–48) */
  fluteCount?: number;
  /** Gauge easel stand tilt angle in degrees (0–18) */
  standAngleDeg?: number;
  /** Tray center dish concavity depth in mm (2–6) */
  dishDepthMm?: number;
  /** Wand oblique optical head angle in degrees (0–18) */
  headAngleDeg?: number;
  /** Printed physical unit glyph below gauge needle shaft */
  gaugeUnitLabel?: string;
  /** Max label on analog gauge face */
  gaugeScaleMax?: number;
  /** Crossbreed partner object name for badge/display */
  crossbreedPartnerName?: string;
}

export interface DeviceControlsSpec {
  hasEncoder: boolean;
  encoderKnurled: boolean;
  keyCount: 0 | 1 | 3 | 4;
  keyLabels: string[];
  accentKeyIndex: number;
}

export interface DeviceModulesSpec {
  computeId: string;
  displayId: string | null;
  encoderId: string | null;
  keysId: string | null;
  sensorIds: string[];
  audioId: string | null;
  batteryId: string | null;
  useMagnets: boolean;
}

export interface DeviceDesign {
  id: string;
  code: string;
  name: string;
  categoryLabel: string;
  tagline: string;
  prompt: string;
  form: FormFactorId;
  finish: MaterialId;
  dimensions: DimensionsMm;
  sparkVibe: SparkVibeLevel;
  buildMode: "breakouts" | "custom-pcb";
  display: DeviceDisplaySpec;
  controls: DeviceControlsSpec;
  modules: DeviceModulesSpec;
  silkscreenTop: string;
  firmwareStack: string;
  firmwareSnippet: string;
  printFilament: "PLA Matte" | "PETG" | "PETG + TPU Bumper";
  printHoursEst: number;
  printGramsEst: number;
  honestLimits: string[];
  kidSafe?: boolean;
  synthesizedBy?:
    | "preset"
    | "local"
    | "gateway"
    | "openrouter"
    | "openai"
    | "anthropic"
    | "gemini"
    | "ollama"
    | "claude-cli"
    | "codex-cli";
  productBrief?: ProductBrief;
  features?: DistinctiveHardwareFeatures;
  /** Curated gallery world category for Explore Objects */
  world?: ObjectWorld;
  /** Plain-English literal description shown directly alongside the name (e.g. "20-Min Reading Hourglass") */
  literalTitle?: string;
  /** Plain-English one-line hook shown on gallery cards */
  galleryHook?: string;
  /** Short hardware capability label on gallery cards (e.g. "FLUTED LAMP · FLIP SENSOR") */
  physicalTag?: string;
  /** Soft studio backdrop tint hex for gallery portrait cards */
  backdropHex?: string;
  /** Applied Twist This mutations for visual badges */
  appliedTwists?: TwistMutationId[];
  /** 3 object-specific Stage 1 desk-test checks before 3D printing an enclosure */
  stage1Tests?: string[];
}

export interface DeviceSimulationState {
  /** Encoder detent position (integer steps) */
  encoderSteps: number;
  /** Live countdown or mode index */
  timerMinutes: number;
  isRunning: boolean;
  completedCount: number;
  activePage: number;
  activeKeyIndex: number | null;
  lastInteractionLabel: string | null;
  /** Lantern light fill level 0.25..1.0 */
  lanternLevel?: number;
  /** Lantern hourglass flip nonce/flag */
  lanternFlipped?: boolean;
  /** Lantern dimmer color temperature normalized 0 (1800K) to 1 (3000K) */
  lanternWarmth?: number;
  /** Gauge needle target normalized 0..1 across -75°..+75° */
  gaugeTarget?: number;
  /** Tray espresso mug placement state */
  trayMugPlaced?: boolean;
  /** Tray thermal light ring state */
  trayTempState?: "empty" | "hot" | "ready" | "cool";
  /** Wand optical trigger pulse counter */
  wandPulseNonce?: number;
  /** Wand simulated ToF distance reading in mm */
  wandDistanceMm?: number;
}

export interface CompatibilityFinding {
  id: string;
  severity: "ok" | "note" | "warn";
  title: string;
  detail: string;
  relatedComponentId?: string;
}

export interface BomLineItem {
  component: CatalogComponent;
  quantity: number;
  lineTotalUsd: number;
  customPcbReplaced?: boolean;
  owned?: boolean;
}

export interface VendorGroup {
  vendor: VendorId;
  vendorName: string;
  items: BomLineItem[];
  subtotalUsd: number;
  actionType: "digikey-paste" | "open-tabs" | "amazon-search";
  actionLabel: string;
  digikeyPasteText?: string;
}

export interface CustomPcbSummary {
  boardWidthMm: number;
  boardDepthMm: number;
  layers: number;
  enclosureHeightSavingsMm: number;
  bareBoards5Usd: string;
  assembled5Usd: string;
  leadTimeDays: string;
  manualJointsRemaining: number;
  handoffFiles: string[];
  bringUpChecklist: string[];
}

export interface WiringConnection {
  id: string;
  from: string;
  to: string;
  signal: string;
  color: string;
  bus: "I2C" | "SPI" | "I2S" | "GPIO" | "PWR" | "GND";
}

export interface BomAnalysis {
  lines: BomLineItem[];
  totalPartsUsd: number;
  activeTotalUsd: number;
  totalSolderJoints: number;
  readinessTier: "snap" | "light" | "bench";
  readinessLabel: string;
  buildTimeHours: string;
  findings: CompatibilityFinding[];
  enclosureFitOk: boolean;
  enclosureFitNote: string;
  vendorGroupsFewest: VendorGroup[];
  vendorGroupsLowest: VendorGroup[];
  wiring: WiringConnection[];
  customPcb: CustomPcbSummary;
}

export interface RenderStudioSettings {
  treatment: "catalog" | "desk" | "translucent" | "assembly";
  aspect: "1:1" | "4:5" | "16:9";
  includeSpecFrame: boolean;
}

export interface ByokSettings {
  provider:
    | "auto"
    | "gateway"
    | "openrouter"
    | "claude-cli"
    | "codex-cli"
    | "ollama"
    | "openai"
    | "anthropic"
    | "gemini";
  apiKey: string;
  ollamaUrl?: string;
  ollamaModel?: string;
}
