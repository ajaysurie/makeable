import type {
  LiveVendorId,
  LiveVendorProduct,
  LiveVendorQueryStatus,
} from "@/types/sourcing";

export const ALL_LIVE_VENDORS: LiveVendorId[] = [
  "adafruit",
  "m5stack",
  "pimoroni",
  "lilygo",
];

export const IN_STOCK_SCORE_BONUS = 50;

export const LIVE_VENDOR_META: Record<
  LiveVendorId,
  {
    name: string;
    baseUrl: string;
    currency: "USD" | "GBP";
    isShopify: boolean;
  }
> = {
  adafruit: {
    name: "Adafruit",
    baseUrl: "https://www.adafruit.com",
    currency: "USD",
    isShopify: false,
  },
  m5stack: {
    name: "M5Stack",
    baseUrl: "https://shop.m5stack.com",
    currency: "USD",
    isShopify: true,
  },
  pimoroni: {
    name: "Pimoroni",
    baseUrl: "https://shop.pimoroni.com",
    currency: "GBP",
    isShopify: true,
  },
  lilygo: {
    name: "LilyGO",
    baseUrl: "https://lilygo.cc",
    currency: "USD",
    isShopify: true,
  },
};

const USER_AGENT = "Mozilla/5.0 MakeableHardwareStudio/1.0";
const FETCH_TIMEOUT_MS = 6_000;
const CACHE_TTL_MS = 15 * 60 * 1_000;
const GBP_TO_USD = 1.27;

// ── Raw upstream payload types ───────────────────────────────────────────────

interface RawAdafruitProduct {
  product_id?: string | number;
  product_name?: string;
  product_model?: string;
  product_mpn?: string;
  product_manufacturer?: string;
  product_price?: string | number;
  product_stock?: string | number;
  product_image?: string;
  product_image_alt?: string;
  product_url?: string;
  products_description?: string;
  discontinue_status?: string | boolean | null;
  products_coming_soon?: string | number;
  products_virtual?: string | number;
}

interface IndexedAdafruitProduct {
  productId: string;
  sku: string;
  title: string;
  priceUsd: number;
  inStock: boolean;
  stockCount?: number;
  stockLabel: string;
  url: string;
  imageUrl?: string;
  snippet?: string;
  titleLower: string;
  titleCompact: string;
  titleTokens: Set<string>;
  secondaryLower: string;
  secondaryCompact: string;
  skuLower: string;
}

interface RawShopifySuggestProduct {
  id?: number;
  handle?: string;
  title?: string;
  price?: string | number;
  available?: boolean;
  url?: string;
  image?: string | null;
  featured_image?: { url?: string | null } | null;
  body?: string;
  tags?: string[];
  type?: string;
  variants?: Array<{
    id?: number;
    available?: boolean;
    price?: string | number;
    sku?: string;
    title?: string;
  }>;
}

interface RawShopifySuggestResponse {
  resources?: {
    results?: {
      products?: RawShopifySuggestProduct[];
    };
  };
}

interface RawShopifyProductJs {
  id?: number;
  handle?: string;
  title?: string;
  url?: string;
  price?: number;
  available?: boolean;
  featured_image?: string | null;
  description?: string;
  tags?: string[];
  variants?: Array<{
    id: number;
    sku?: string | null;
    available?: boolean;
    price?: number;
    title?: string;
  }>;
}

// ── Module-level caches with 15-minute TTL + in-flight deduplication ─────────

let adafruitCatalogCache: {
  fetchedAt: number;
  items: IndexedAdafruitProduct[];
} | null = null;
let adafruitInFlight: Promise<IndexedAdafruitProduct[]> | null = null;

const shopifyProductCache = new Map<
  string,
  { fetchedAt: number; data: RawShopifyProductJs }
>();
const shopifyProductInFlight = new Map<
  string,
  Promise<RawShopifyProductJs | null>
>();

// ── Domain lexicon & normalization helpers ───────────────────────────────────

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "for",
  "with",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "by",
  "from",
  "w",
  "w/",
  "v",
  "x",
  "kit",
]);

const GENERIC_MODIFIER_TOKENS = new Set([
  "mini",
  "micro",
  "nano",
  "tiny",
  "small",
  "compact",
  "smart",
  "low",
  "high",
  "profile",
  "current",
  "power",
  "stemma",
  "qt",
  "qwiic",
  "grove",
  "i2c",
  "spi",
  "uart",
  "usb",
  "jst",
  "sensor",
  "module",
  "board",
  "breakout",
  "unit",
  "display",
  "screen",
  "controller",
  "driver",
  "wireless",
  "digital",
  "analog",
  "color",
  "mono",
  "monochrome",
  "core",
  "pro",
  "plus",
  "dev",
  "development",
  "generic",
  "standard",
  "compatible",
]);

const HARDWARE_SYNONYMS: Record<string, string[]> = {
  eink: ["epaper", "e-ink", "e-paper", "inky", "epd"],
  epaper: ["eink", "e-ink", "e-paper", "inky", "epd"],
  inky: ["eink", "epaper", "e-ink", "e-paper"],
  mmwave: ["radar", "presence", "ld2410", "24ghz", "60ghz"],
  radar: ["mmwave", "presence", "ld2410", "24ghz", "doppler"],
  presence: ["mmwave", "radar", "ld2410"],
  esp32s3: ["esp32", "s3"],
  esp32c3: ["esp32", "c3"],
  esp32c6: ["esp32", "c6"],
  lipo: ["lithium", "battery", "polymer"],
  battery: ["lipo", "lithium", "polymer"],
  oled: ["ssd1306", "sh1107", "ssd1327", "amoled"],
  ips: ["tft", "lcd", "st7789"],
  tft: ["ips", "lcd", "st7789"],
  rotary: ["encoder", "dial"],
  encoder: ["rotary", "dial", "seesaw"],
  dial: ["rotary", "encoder"],
  nfc: ["rfid", "pn532", "st25r"],
  rfid: ["nfc", "pn532", "st25r"],
  lora: ["sx1262", "rfm95", "meshtastic", "915mhz", "868mhz"],
  haptic: ["drv2605", "drv2605l", "vibrating", "vibration"],
  receipt: ["thermal", "printer"],
  mlx90640: ["thermal", "infrared", "camera"],
  neopixel: ["ws2812", "rgbw"],
  tof: ["vl53l0x", "vl53l1x", "vl53l4cd", "lidar"],
  co2: ["scd40", "scd41", "scd30"],
  bme680: ["bme688"],
  bme688: ["bme680"],
  voc: ["bme680", "bme688", "sgp30", "sgp40", "ens160"],
  compass: ["magnetometer", "lsm303", "lsm303agr", "mmc5603"],
  magnetometer: ["compass", "lsm303", "lsm303agr", "mmc5603"],
  accelerometer: ["imu", "lsm303", "lsm6ds", "adxl345", "mpu6050"],
  speaker: ["max98357", "max98357a", "amplifier", "i2s"],
  buzzer: ["piezo", "beeper"],
  microphone: ["mic", "pdm", "mems"],
  gps: ["gnss", "pa1010d", "mtk3339"],
  switches: ["switch", "kailh", "choc", "keyswitch"],
  switch: ["switches", "kailh", "choc", "keyswitch"],
};

const HARDWARE_ECOSYSTEM_KEYWORDS = [
  "stemma",
  "qwiic",
  "grove",
  "feather",
  "featherwing",
  "esp32",
  "breakout",
  "sensor",
  "module",
  "unit",
  "rp2040",
  "m5stack",
  "lilygo",
  "pimoroni",
];

const ACCESSORY_QUERY_ALLOWLIST = new Set([
  "cable",
  "cables",
  "wire",
  "wires",
  "jumper",
  "case",
  "cases",
  "enclosure",
  "shell",
  "cover",
  "book",
  "books",
  "guide",
  "manual",
  "sticker",
  "stickers",
  "tag",
  "tags",
  "card",
  "cards",
  "header",
  "headers",
  "pin",
  "pins",
  "adapter",
  "stand",
  "mount",
  "bracket",
  "screw",
  "screws",
  "insert",
  "inserts",
  "standoff",
  "knob",
  "keycap",
  "keycaps",
  "cap",
  "caps",
  "paper",
  "roll",
  "rolls",
  "bag",
  "box",
  "battery",
  "batteries",
  "lipo",
  "cell",
  "charger",
  "antenna",
  "switch",
  "switches",
  "button",
  "buttons",
  "socket",
  "sockets",
  "magnet",
  "magnets",
  "feet",
  "bumper",
]);

const ACCESSORY_TITLE_PATTERNS = [
  /\bcable\b/,
  /\bjumper\s+wire/,
  /\bwire\s+pack\b/,
  /\bbook\b/,
  /\bhandbook\b/,
  /\bguide\s+to\b/,
  /\bmagazine\b/,
  /\bprotective\s+case\b/,
  /\bacrylic\s+case\b/,
  /\bsilicone\s+case\b/,
  /\bcase\s+for\b/,
  /\benclosure\s+for\b/,
  /\bstandoff/,
  /\bmounting\s+bracket\b/,
  /\bgift\s+certificate\b/,
  /\bt-?shirt\b/,
  /\bplush\b/,
  /\btattoo\b/,
  /\benamel\s+pin\b/,
  /\bpin\s+badge\b/,
  /\bpaper\s+roll\b/,
  /\bscreen\s+protector\b/,
  /\bcarrying\s+(?:case|bag)\b/,
  /\breplacement\s+(?:cap|knob|paper|cable|lens)\b/,
  /\bheader\s+(?:kit|pack|strip)\b/,
  /\bstacking\s+header/,
  /\bbreak-?away\s+(?:male|female)\s+header/,
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeImageUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return undefined;
}

function stripHtml(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return undefined;
  return cleaned.length > 180 ? `${cleaned.slice(0, 177).trimEnd()}...` : cleaned;
}

function compactNormalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function tokenize(text: string): string[] {
  const lower = text.toLowerCase();
  const rawTokens = lower
    .replace(/["""'']/g, " ")
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length > 0);

  const out: string[] = [];
  const seen = new Set<string>();
  const add = (tok: string) => {
    if (tok.length > 0 && !seen.has(tok)) {
      seen.add(tok);
      out.push(tok);
    }
  };

  for (const tok of rawTokens) {
    add(tok);
  }

  // Also collapse hyphenated hardware compounds like "e-ink" -> "eink", "esp32-s3" -> "esp32s3"
  const hyphenated = lower.match(/[a-z0-9]+(?:-[a-z0-9]+)+/g);
  if (hyphenated) {
    for (const compound of hyphenated) {
      add(compound.replace(/-/g, ""));
    }
  }

  return out;
}

interface ParsedQuery {
  rawLower: string;
  rawCompact: string;
  coreTokens: string[];
  highSignalTokens: string[];
  synonymTokens: Set<string>;
  asksForAccessory: boolean;
  asksForBattery: boolean;
  asksForCable: boolean;
  asksForReader: boolean;
  asksForPrinter: boolean;
}

function parseQuery(query: string): ParsedQuery {
  const rawLower = query.trim().toLowerCase();
  const rawCompact = compactNormalize(rawLower);
  const allTokens = tokenize(rawLower);
  const coreTokens = allTokens.filter(
    (t) => !STOP_WORDS.has(t) && (t.length >= 2 || /^\d+$/.test(t))
  );
  const effectiveCore = coreTokens.length > 0 ? coreTokens : allTokens;
  const highSignalTokens = effectiveCore.filter(
    (t) => !GENERIC_MODIFIER_TOKENS.has(t)
  );

  const synonymTokens = new Set<string>();
  const coreSet = new Set(effectiveCore);
  for (const tok of effectiveCore) {
    const syns = HARDWARE_SYNONYMS[tok];
    if (syns) {
      for (const s of syns) {
        if (!coreSet.has(s)) {
          synonymTokens.add(s);
          const compactSyn = compactNormalize(s);
          if (compactSyn && !coreSet.has(compactSyn)) {
            synonymTokens.add(compactSyn);
          }
        }
      }
    }
  }

  const asksForAccessory = effectiveCore.some((t) =>
    ACCESSORY_QUERY_ALLOWLIST.has(t)
  );
  const asksForBattery = effectiveCore.some((t) =>
    ["battery", "batteries", "lipo", "mah", "cell", "lithium"].includes(t)
  );
  const asksForCable = effectiveCore.some((t) =>
    ["cable", "cables", "wire", "wires", "jumper", "harness"].includes(t)
  );
  const asksForReader =
    effectiveCore.includes("reader") &&
    !effectiveCore.some((t) =>
      ["tag", "tags", "card", "cards", "sticker", "stickers", "button"].includes(t)
    );
  const asksForPrinter =
    effectiveCore.includes("printer") && !effectiveCore.includes("camera");

  return {
    rawLower,
    rawCompact,
    coreTokens: effectiveCore,
    highSignalTokens,
    synonymTokens,
    asksForAccessory,
    asksForBattery,
    asksForCable,
    asksForReader,
    asksForPrinter,
  };
}

function scoreCandidate(
  pq: ParsedQuery,
  input: {
    titleLower: string;
    titleCompact: string;
    titleTokens: Set<string>;
    secondaryLower: string;
    secondaryCompact: string;
    skuLower: string;
    inStock: boolean;
    priceUsd: number;
  }
): number {
  if (pq.coreTokens.length === 0) return 0;

  let rawScore = 0;
  let titleHits = 0;
  let secondaryHits = 0;
  let highSignalHits = 0;
  let titleSynonymHits = 0;

  // Exact full phrase match in title
  if (pq.rawLower.length >= 3 && input.titleLower.includes(pq.rawLower)) {
    rawScore += 70;
  } else if (
    pq.rawCompact.length >= 4 &&
    input.titleCompact.includes(pq.rawCompact)
  ) {
    rawScore += 55;
  }

  for (const tok of pq.coreTokens) {
    const compactTok = compactNormalize(tok);
    const isModifier = GENERIC_MODIFIER_TOKENS.has(tok);
    const isPartSpec = !isModifier && /\d/.test(tok) && tok.length >= 3;
    const titleExactWeight = isModifier ? 10 : isPartSpec ? 40 : 28;
    const titleSubWeight = isModifier ? 6 : isPartSpec ? 28 : 18;
    const secondaryWeight = isModifier ? 3 : isPartSpec ? 14 : 9;

    // Part-number / SKU match bonus (only for tokens containing digits, e.g. 5477, bme680, k130)
    if (
      isPartSpec &&
      input.skuLower.length >= 3 &&
      (input.skuLower === tok || input.skuLower.includes(tok))
    ) {
      rawScore += 65;
      highSignalHits += 1;
    }

    if (input.titleTokens.has(tok) || input.titleTokens.has(compactTok)) {
      titleHits += 1;
      if (!isModifier) highSignalHits += 1;
      rawScore += titleExactWeight;
    } else if (
      tok.length >= 3 &&
      (input.titleLower.includes(tok) ||
        (compactTok.length >= 3 && input.titleCompact.includes(compactTok)))
    ) {
      titleHits += 1;
      if (!isModifier) highSignalHits += 1;
      rawScore += titleSubWeight;
    } else if (
      input.secondaryLower.includes(tok) ||
      (compactTok.length >= 3 && input.secondaryCompact.includes(compactTok))
    ) {
      secondaryHits += 1;
      if (!isModifier) highSignalHits += 1;
      rawScore += secondaryWeight;
    }
  }

  for (const syn of pq.synonymTokens) {
    if (input.titleTokens.has(syn) || input.titleLower.includes(syn)) {
      titleSynonymHits += 1;
      rawScore += 16;
    } else if (input.secondaryLower.includes(syn)) {
      rawScore += 5;
    }
  }

  // Must match at least one high-signal query token or a title synonym when high-signal tokens exist
  if (pq.highSignalTokens.length > 0 && highSignalHits === 0 && titleSynonymHits === 0) {
    return 0;
  }
  if (titleHits === 0 && secondaryHits === 0 && titleSynonymHits === 0) {
    return 0;
  }

  // Bonus for covering all (or most) core query tokens in title
  const coverage = titleHits / pq.coreTokens.length;
  if (pq.coreTokens.length >= 2 && coverage >= 1) {
    rawScore += 32;
  } else if (pq.coreTokens.length >= 2 && coverage >= 0.65) {
    rawScore += 16;
  }

  // Boost relevant hardware ecosystem/breakout terms
  let ecoHits = 0;
  for (const kw of HARDWARE_ECOSYSTEM_KEYWORDS) {
    if (input.titleTokens.has(kw) || input.titleLower.includes(kw)) {
      ecoHits += 1;
    }
  }
  if (ecoHits > 0) {
    rawScore += Math.min(20, ecoHits * 7);
  }

  // Penalize accessories / books / cases / cables when user is searching for active electronics
  if (!pq.asksForAccessory) {
    for (const pat of ACCESSORY_TITLE_PATTERNS) {
      if (pat.test(input.titleLower)) {
        rawScore -= 55;
        break;
      }
    }
  }
  if (!pq.asksForCable && /\bcable\b|\bwire\b|\bjumper\b/.test(input.titleLower)) {
    rawScore -= 35;
  }
  if (
    pq.asksForBattery &&
    /\bcharger\b|\btester\b|\bholder\b/.test(input.titleLower) &&
    !/\bmah\b/.test(input.titleLower)
  ) {
    rawScore -= 35;
  }
  if (!pq.asksForBattery && /\blipo\s+charger\b|\bbattery\s+holder\b/.test(input.titleLower)) {
    rawScore -= 25;
  }
  if (
    pq.asksForReader &&
    /\b(?:tag|tags|card|cards|sticker|stickers|sewable\s+button|keychain|fob|ring|implant|wristband|bracelet|transponder)\b/.test(
      input.titleLower
    ) &&
    !/\breader\b|\bbreakout\b|\bshield\b|\bmodule\b|\bcontroller\b|\bunit\b/.test(
      input.titleLower
    )
  ) {
    rawScore -= 55;
  }
  if (pq.asksForPrinter && !/\bprinter\b/.test(input.titleLower)) {
    rawScore -= 60;
  }

  // Penalize non-positive or suspiciously tiny items when searching for active electronics
  if (input.priceUsd <= 0) {
    rawScore -= 50;
  }

  if (rawScore < 12) {
    return 0;
  }

  return Math.round(rawScore + (input.inStock ? IN_STOCK_SCORE_BONUS : 0));
}

// ── Resilient fetch helper ───────────────────────────────────────────────────

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

// ── Adafruit Live Catalog (6,000+ products, 15-min memory cache + dedup) ─────

function parseAdafruitStock(rawStock: string | number | undefined): {
  inStock: boolean;
  stockCount?: number;
  stockLabel: string;
} {
  if (typeof rawStock === "number") {
    if (Number.isFinite(rawStock) && rawStock > 0) {
      return {
        inStock: true,
        stockCount: rawStock,
        stockLabel: `In Stock (${rawStock})`,
      };
    }
    return { inStock: false, stockCount: 0, stockLabel: "Out of Stock" };
  }

  const trimmed = (rawStock ?? "").trim();
  if (!trimmed) {
    return { inStock: false, stockCount: 0, stockLabel: "Out of Stock" };
  }
  if (trimmed.toLowerCase() === "in stock") {
    return { inStock: true, stockLabel: "In Stock" };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return {
      inStock: true,
      stockCount: parsed,
      stockLabel: `In Stock (${parsed})`,
    };
  }
  return { inStock: false, stockCount: 0, stockLabel: "Out of Stock" };
}

function isAdafruitDiscontinued(
  status: string | boolean | null | undefined
): boolean {
  if (status === true) return true;
  if (typeof status !== "string") return false;
  const norm = status.trim().toLowerCase();
  if (!norm || norm === "none" || norm === "false" || norm === "0") {
    return false;
  }
  return norm.includes("discontinued");
}

function indexAdafruitCatalog(
  rawList: RawAdafruitProduct[]
): IndexedAdafruitProduct[] {
  const indexed: IndexedAdafruitProduct[] = [];

  for (const item of rawList) {
    if (isAdafruitDiscontinued(item.discontinue_status)) continue;
    if (String(item.products_virtual ?? "0") === "1") continue;
    if (String(item.products_coming_soon ?? "0") === "1") continue;

    const productId = String(item.product_id ?? "").trim();
    const title = (item.product_name ?? "").trim();
    if (!productId || !title) continue;

    const priceNum = Number.parseFloat(String(item.product_price ?? "0"));
    const priceUsd = Number.isFinite(priceNum) && priceNum > 0 ? round2(priceNum) : 0;
    if (priceUsd <= 0) continue;

    const stock = parseAdafruitStock(item.product_stock);
    const sku = (item.product_mpn ?? `ADA${productId}`).trim() || `ADA${productId}`;
    const url =
      (item.product_url ?? "").trim() ||
      `https://www.adafruit.com/product/${productId}`;
    const imageUrl = normalizeImageUrl(item.product_image);

    const modelText = (item.product_model ?? "").trim();
    const altText = (item.product_image_alt ?? "").trim();
    const descText = stripHtml(item.products_description);
    const snippetSource = descText || [modelText, altText].filter(Boolean).join(" — ");
    const snippet =
      snippetSource.length > 180
        ? `${snippetSource.slice(0, 177).trimEnd()}...`
        : snippetSource || undefined;

    const titleLower = title.toLowerCase();
    const titleCompact = compactNormalize(titleLower);
    const titleTokens = new Set(tokenize(titleLower));
    const secondaryCombined = [
      modelText,
      sku,
      item.product_manufacturer ?? "",
      descText ?? altText,
    ]
      .join(" ")
      .toLowerCase();

    indexed.push({
      productId,
      sku,
      title,
      priceUsd,
      inStock: stock.inStock,
      stockCount: stock.stockCount,
      stockLabel: stock.stockLabel,
      url,
      imageUrl,
      snippet,
      titleLower,
      titleCompact,
      titleTokens,
      secondaryLower: secondaryCombined,
      secondaryCompact: compactNormalize(secondaryCombined),
      skuLower: sku.toLowerCase(),
    });
  }

  return indexed;
}

async function getAdafruitCatalog(): Promise<IndexedAdafruitProduct[]> {
  const now = Date.now();
  if (
    adafruitCatalogCache &&
    now - adafruitCatalogCache.fetchedAt < CACHE_TTL_MS
  ) {
    return adafruitCatalogCache.items;
  }

  if (adafruitInFlight) {
    return adafruitInFlight;
  }

  adafruitInFlight = (async () => {
    try {
      const raw = await fetchJsonWithTimeout<RawAdafruitProduct[]>(
        "https://www.adafruit.com/api/products",
        FETCH_TIMEOUT_MS
      );
      if (!Array.isArray(raw)) {
        throw new Error("Adafruit API returned non-array payload");
      }
      const items = indexAdafruitCatalog(raw);
      adafruitCatalogCache = { fetchedAt: Date.now(), items };
      return items;
    } finally {
      adafruitInFlight = null;
    }
  })();

  return adafruitInFlight;
}

async function searchAdafruit(
  query: string,
  limit: number,
  inStockOnly: boolean
): Promise<{ products: LiveVendorProduct[]; status: LiveVendorQueryStatus }> {
  const started = Date.now();
  try {
    const catalog = await getAdafruitCatalog();
    const pq = parseQuery(query);
    const scored: LiveVendorProduct[] = [];

    for (const item of catalog) {
      if (inStockOnly && !item.inStock) continue;
      const score = scoreCandidate(pq, {
        titleLower: item.titleLower,
        titleCompact: item.titleCompact,
        titleTokens: item.titleTokens,
        secondaryLower: item.secondaryLower,
        secondaryCompact: item.secondaryCompact,
        skuLower: item.skuLower,
        inStock: item.inStock,
        priceUsd: item.priceUsd,
      });
      if (score <= 0) continue;

      scored.push({
        id: `adafruit:${item.productId}`,
        vendor: "adafruit",
        vendorName: LIVE_VENDOR_META.adafruit.name,
        sku: item.sku,
        title: item.title,
        priceUsd: item.priceUsd,
        currency: "USD",
        originalPriceText: `$${item.priceUsd.toFixed(2)}`,
        inStock: item.inStock,
        stockCount: item.stockCount,
        stockLabel: item.stockLabel,
        url: item.url,
        imageUrl: item.imageUrl,
        snippet: item.snippet,
        score,
      });
    }

    scored.sort((a, b) => b.score - a.score || a.priceUsd - b.priceUsd);
    const top = scored.slice(0, limit);

    return {
      products: top,
      status: {
        ok: true,
        latencyMs: Date.now() - started,
        count: top.length,
      },
    };
  } catch {
    return {
      products: [],
      status: {
        ok: false,
        latencyMs: Date.now() - started,
        count: 0,
      },
    };
  }
}

// ── Shopify Vendors (M5Stack, Pimoroni, LilyGO) ──────────────────────────────

async function fetchShopifyProductJs(
  vendor: LiveVendorId,
  handle: string
): Promise<RawShopifyProductJs | null> {
  const cacheKey = `${vendor}:${handle}`;
  const now = Date.now();
  const cached = shopifyProductCache.get(cacheKey);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const pending = shopifyProductInFlight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const baseUrl = LIVE_VENDOR_META[vendor].baseUrl;
  const req = (async () => {
    try {
      const data = await fetchJsonWithTimeout<RawShopifyProductJs>(
        `${baseUrl}/products/${encodeURIComponent(handle)}.js`,
        FETCH_TIMEOUT_MS
      );
      shopifyProductCache.set(cacheKey, { fetchedAt: Date.now(), data });
      return data;
    } catch {
      return null;
    } finally {
      shopifyProductInFlight.delete(cacheKey);
    }
  })();

  shopifyProductInFlight.set(cacheKey, req);
  return req;
}

function buildCondensedFallbackQuery(query: string): string | null {
  const genericTerms = new Set([
    "sensor",
    "module",
    "breakout",
    "board",
    "display",
    "screen",
    "controller",
    "driver",
    "unit",
    "mini",
    "micro",
    "small",
    "smart",
    "wireless",
    "digital",
    "stemma",
    "qt",
    "qwiic",
    "i2c",
    "spi",
    "usb",
    "3.3v",
    "5v",
  ]);
  const tokens = tokenize(query).filter((t) => !STOP_WORDS.has(t));
  if (tokens.length <= 2) return null;

  const specific = tokens.filter((t) => !genericTerms.has(t));
  const chosen = (specific.length >= 2 ? specific : tokens).slice(0, 2);
  const condensed = chosen.join(" ").trim();
  if (!condensed || condensed === query.trim().toLowerCase()) return null;
  return condensed;
}

function formatVendorPrice(
  vendor: LiveVendorId,
  nativePrice: number
): { priceUsd: number; currency: "USD" | "GBP"; originalPriceText: string } {
  const meta = LIVE_VENDOR_META[vendor];
  const safeNative = Number.isFinite(nativePrice) && nativePrice > 0 ? round2(nativePrice) : 0;
  if (meta.currency === "GBP") {
    const usd = round2(safeNative * GBP_TO_USD);
    return {
      priceUsd: usd,
      currency: "GBP",
      originalPriceText: `£${safeNative.toFixed(2)} (~$${usd.toFixed(2)})`,
    };
  }
  return {
    priceUsd: safeNative,
    currency: "USD",
    originalPriceText: `$${safeNative.toFixed(2)}`,
  };
}

function cleanShopifyUrl(
  baseUrl: string,
  handle: string | undefined,
  rawUrl: string | undefined
): string {
  if (handle) {
    return `${baseUrl}/products/${handle}`;
  }
  if (rawUrl) {
    const pathOnly = rawUrl.split("?")[0];
    if (pathOnly.startsWith("http://") || pathOnly.startsWith("https://")) {
      return pathOnly;
    }
    return `${baseUrl}${pathOnly.startsWith("/") ? "" : "/"}${pathOnly}`;
  }
  return baseUrl;
}

async function searchShopifyVendor(
  vendor: Exclude<LiveVendorId, "adafruit">,
  query: string,
  limit: number,
  inStockOnly: boolean
): Promise<{ products: LiveVendorProduct[]; status: LiveVendorQueryStatus }> {
  const started = Date.now();
  const meta = LIVE_VENDOR_META[vendor];

  try {
    const fetchSuggest = async (q: string): Promise<RawShopifySuggestProduct[]> => {
      const url = `${meta.baseUrl}/search/suggest.json?q=${encodeURIComponent(
        q
      )}&resources[type]=product&resources[limit]=6`;
      const data = await fetchJsonWithTimeout<RawShopifySuggestResponse>(
        url,
        FETCH_TIMEOUT_MS
      );
      return data.resources?.results?.products ?? [];
    };

    let rawProducts = await fetchSuggest(query);
    if (rawProducts.length === 0) {
      const fallbackQ = buildCondensedFallbackQuery(query);
      if (fallbackQ) {
        rawProducts = await fetchSuggest(fallbackQ);
      }
    }

    const pq = parseQuery(query);

    // Preliminary pass so we enrich the top 3 highest-potential candidates with /products/<handle>.js
    const prelim = rawProducts
      .filter((p) => Boolean(p.title && (p.handle || p.id)))
      .map((p) => {
        const title = (p.title ?? "").trim();
        const titleLower = title.toLowerCase();
        const snippet = stripHtml(p.body);
        const secondaryLower = [
          snippet ?? "",
          ...(p.tags ?? []),
          p.type ?? "",
          p.handle ?? "",
        ]
          .join(" ")
          .toLowerCase();
        const nativePrice = Number.parseFloat(String(p.price ?? "0"));
        const priced = formatVendorPrice(vendor, nativePrice);
        const inStock = Boolean(p.available);
        const suggestSku = (p.variants?.[0]?.sku ?? "").trim().toLowerCase();
        const prelimScore = scoreCandidate(pq, {
          titleLower,
          titleCompact: compactNormalize(titleLower),
          titleTokens: new Set(tokenize(titleLower)),
          secondaryLower,
          secondaryCompact: compactNormalize(secondaryLower),
          skuLower: suggestSku,
          inStock,
          priceUsd: priced.priceUsd,
        });

        return { raw: p, title, snippet, secondaryLower, prelimScore };
      })
      .sort((a, b) => b.prelimScore - a.prelimScore);

    const toEnrich = prelim.slice(0, Math.min(4, Math.max(3, limit)));
    const enrichedMap = new Map<string, RawShopifyProductJs>();

    await Promise.all(
      toEnrich.map(async (entry) => {
        const handle = entry.raw.handle;
        if (!handle) return;
        const js = await fetchShopifyProductJs(vendor, handle);
        if (js) {
          enrichedMap.set(handle, js);
        }
      })
    );

    const results: LiveVendorProduct[] = [];

    for (const entry of prelim) {
      const { raw, title, snippet, secondaryLower } = entry;
      const handle = raw.handle;
      const detail = handle ? enrichedMap.get(handle) : undefined;

      // Pick first in-stock variant when available, otherwise first variant
      const detailVariants = detail?.variants ?? [];
      const chosenDetailVariant =
        detailVariants.find((v) => v.available) ?? detailVariants[0];
      const suggestVariants = raw.variants ?? [];
      const chosenSuggestVariant =
        suggestVariants.find((v) => v.available) ?? suggestVariants[0];

      const shopifyVariantId =
        chosenDetailVariant?.id ?? chosenSuggestVariant?.id;

      const inStock =
        typeof chosenDetailVariant?.available === "boolean"
          ? chosenDetailVariant.available
          : typeof detail?.available === "boolean"
          ? detail.available
          : Boolean(raw.available);

      if (inStockOnly && !inStock) continue;

      const nativePrice =
        typeof chosenDetailVariant?.price === "number" &&
        chosenDetailVariant.price > 0
          ? chosenDetailVariant.price / 100
          : typeof detail?.price === "number" && detail.price > 0
          ? detail.price / 100
          : Number.parseFloat(String(raw.price ?? "0"));

      const priced = formatVendorPrice(vendor, nativePrice);
      if (priced.priceUsd <= 0) continue;

      const sku =
        (chosenDetailVariant?.sku ?? "").trim() ||
        (chosenSuggestVariant?.sku ?? "").trim() ||
        String(shopifyVariantId ?? detail?.id ?? raw.id ?? handle ?? "");

      const titleLower = title.toLowerCase();
      const score = scoreCandidate(pq, {
        titleLower,
        titleCompact: compactNormalize(titleLower),
        titleTokens: new Set(tokenize(titleLower)),
        secondaryLower,
        secondaryCompact: compactNormalize(secondaryLower),
        skuLower: sku.toLowerCase(),
        inStock,
        priceUsd: priced.priceUsd,
      });

      if (score <= 0) continue;

      const imageUrl =
        normalizeImageUrl(detail?.featured_image) ??
        normalizeImageUrl(raw.featured_image?.url) ??
        normalizeImageUrl(raw.image);

      const url = cleanShopifyUrl(meta.baseUrl, handle, detail?.url ?? raw.url);
      const stableId = shopifyVariantId ?? detail?.id ?? raw.id ?? handle ?? title;

      results.push({
        id: `${vendor}:${stableId}`,
        vendor,
        vendorName: meta.name,
        sku,
        title,
        priceUsd: priced.priceUsd,
        currency: priced.currency,
        originalPriceText: priced.originalPriceText,
        inStock,
        stockLabel: inStock ? "In Stock" : "Out of Stock",
        url,
        imageUrl,
        shopifyVariantId,
        snippet: snippet ?? stripHtml(detail?.description),
        score,
      });
    }

    results.sort((a, b) => b.score - a.score || a.priceUsd - b.priceUsd);
    const top = results.slice(0, limit);

    return {
      products: top,
      status: {
        ok: true,
        latencyMs: Date.now() - started,
        count: top.length,
      },
    };
  } catch {
    return {
      products: [],
      status: {
        ok: false,
        latencyMs: Date.now() - started,
        count: 0,
      },
    };
  }
}

// ── Public multi-vendor search entrypoint ────────────────────────────────────

export async function searchLiveVendors(
  query: string,
  options?: {
    vendors?: LiveVendorId[];
    limitPerVendor?: number;
    inStockOnly?: boolean;
  }
): Promise<{
  results: LiveVendorProduct[];
  vendorStatus: Record<LiveVendorId, LiveVendorQueryStatus>;
}> {
  const cleanQuery = query.trim();
  const vendors =
    options?.vendors && options.vendors.length > 0
      ? Array.from(new Set(options.vendors))
      : ALL_LIVE_VENDORS;
  const limitPerVendor = Math.max(1, Math.min(12, options?.limitPerVendor ?? 6));
  const inStockOnly = Boolean(options?.inStockOnly);

  const vendorStatus: Record<LiveVendorId, LiveVendorQueryStatus> = {
    adafruit: { ok: false, latencyMs: 0, count: 0 },
    m5stack: { ok: false, latencyMs: 0, count: 0 },
    pimoroni: { ok: false, latencyMs: 0, count: 0 },
    lilygo: { ok: false, latencyMs: 0, count: 0 },
  };

  if (!cleanQuery) {
    return { results: [], vendorStatus };
  }

  const tasks = vendors.map(async (vendor) => {
    const res =
      vendor === "adafruit"
        ? await searchAdafruit(cleanQuery, limitPerVendor, inStockOnly)
        : await searchShopifyVendor(vendor, cleanQuery, limitPerVendor, inStockOnly);
    vendorStatus[vendor] = res.status;
    return res.products;
  });

  const perVendorResults = await Promise.all(tasks);
  const combined = perVendorResults.flat();

  combined.sort((a, b) => b.score - a.score || a.priceUsd - b.priceUsd);

  return {
    results: combined,
    vendorStatus,
  };
}
