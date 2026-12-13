export type FormFactorId = "field" | "desk" | "dial" | "tile";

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
    | "switch";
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
    | "sidequest"
    | "lodestone"
    | "chordling"
    | "daybreak"
    | "bloom"
    | "whyfinder"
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
    | "openai"
    | "anthropic"
    | "gemini"
    | "ollama"
    | "claude-cli"
    | "codex-cli";
  productBrief?: ProductBrief;
  features?: DistinctiveHardwareFeatures;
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
