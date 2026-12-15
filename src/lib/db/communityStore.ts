import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { COMPONENT_BY_ID } from "@/data/components";
import type {
  DeviceDesign,
  FormFactorId,
  MaterialId,
  ObjectWorld,
} from "@/types/hardware";

export interface CommunityObjectRecord {
  id: string;
  name: string;
  literalTitle: string | null;
  creatorName: string | null;
  world: ObjectWorld;
  form: FormFactorId;
  finish: MaterialId;
  hearts: number;
  createdAt: string;
  design: DeviceDesign;
}

const VALID_FORMS = new Set<FormFactorId>([
  "lantern",
  "gauge",
  "tray",
  "wand",
  "field",
  "desk",
  "dial",
  "tile",
]);

const VALID_FINISHES = new Set<MaterialId>([
  "ceramic",
  "aluminum",
  "pla",
  "polycarbonate",
  "walnut",
]);

const VALID_WORLDS = new Set<ObjectWorld>([
  "light",
  "kinetic",
  "surface",
  "paper",
  "field",
  "sound",
]);

const MAX_DESIGN_JSON_BYTES = 12_288;

let schemaReadyPromise: Promise<void> | null = null;

export function getDatabaseUrl(): string | null {
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    "";
  return url.length > 0 ? url : null;
}

export function isCommunityStorageConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

function getSql(): NeonQueryFunction<false, false> | null {
  const url = getDatabaseUrl();
  if (!url) return null;
  return neon(url);
}

async function ensureSchema(sql: NeonQueryFunction<false, false>): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS makeable_community_objects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          literal_title TEXT,
          creator_name TEXT,
          world TEXT NOT NULL DEFAULT 'field',
          form TEXT NOT NULL,
          finish TEXT NOT NULL,
          hearts INTEGER NOT NULL DEFAULT 1,
          design_json JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          hidden BOOLEAN NOT NULL DEFAULT FALSE
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_makeable_community_visible_created
        ON makeable_community_objects (hidden, created_at DESC)
      `;
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
}

function inferWorld(design: DeviceDesign): ObjectWorld {
  if (design.world && VALID_WORLDS.has(design.world)) return design.world;
  if (design.form === "lantern") return "light";
  if (design.form === "gauge") return "kinetic";
  if (design.form === "tray") return "surface";
  if (design.form === "wand") return "field";
  if (design.features?.hasThermalPaperSlot) return "paper";
  if (design.features?.hasAmbientLightMatrix) return "light";
  return "field";
}

function makeShortSlug(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 22) || "build";
  const suffix = crypto.randomBytes(3).toString("hex").slice(0, 5);
  return `${base}-${suffix}`;
}

export function validateAndNormalizeCommunityDesign(
  rawDesign: unknown,
  creatorNameRaw?: unknown
): {
  ok: true;
  design: DeviceDesign;
  creatorName: string | null;
  world: ObjectWorld;
} | {
  ok: false;
  error: string;
} {
  if (!rawDesign || typeof rawDesign !== "object" || Array.isArray(rawDesign)) {
    return { ok: false, error: "Invalid device design payload." };
  }

  const candidate = rawDesign as Partial<DeviceDesign>;
  const name =
    typeof candidate.name === "string" ? candidate.name.trim().slice(0, 44) : "";
  if (name.length < 2) {
    return { ok: false, error: "Object name must be at least 2 characters." };
  }

  if (!candidate.form || !VALID_FORMS.has(candidate.form)) {
    return { ok: false, error: "Unsupported hardware form factor." };
  }

  if (!candidate.finish || !VALID_FINISHES.has(candidate.finish)) {
    return { ok: false, error: "Unsupported enclosure finish." };
  }

  const computeId = candidate.modules?.computeId;
  if (!computeId || !COMPONENT_BY_ID[computeId]) {
    return { ok: false, error: "Compute module must come from Makeable's verified catalog." };
  }

  const dims = candidate.dimensions;
  if (
    !dims ||
    typeof dims.width !== "number" ||
    typeof dims.depth !== "number" ||
    typeof dims.height !== "number" ||
    typeof dims.wall !== "number" ||
    !Number.isFinite(dims.width) ||
    !Number.isFinite(dims.depth) ||
    !Number.isFinite(dims.height)
  ) {
    return { ok: false, error: "Invalid enclosure dimensions." };
  }

  const shortId = makeShortSlug(name);
  const literalTitle =
    typeof candidate.literalTitle === "string" && candidate.literalTitle.trim()
      ? candidate.literalTitle.trim().slice(0, 80)
      : undefined;
  const tagline =
    typeof candidate.tagline === "string" && candidate.tagline.trim()
      ? candidate.tagline.trim().slice(0, 200)
      : literalTitle ?? `${name} physical hardware build`;
  const world = inferWorld(candidate as DeviceDesign);

  const rawDisplay =
    candidate.display && typeof candidate.display === "object"
      ? candidate.display
      : undefined;
  const rawControls =
    candidate.controls && typeof candidate.controls === "object"
      ? candidate.controls
      : undefined;
  const rawModules =
    candidate.modules && typeof candidate.modules === "object"
      ? candidate.modules
      : undefined;

  const validComponentOrNull = (id: unknown): string | null =>
    typeof id === "string" && COMPONENT_BY_ID[id] ? id : null;

  const sensorIds = Array.isArray(rawModules?.sensorIds)
    ? Array.from(
        new Set(
          rawModules.sensorIds.filter(
            (id): id is string => typeof id === "string" && Boolean(COMPONENT_BY_ID[id])
          )
        )
      ).slice(0, 4)
    : [];

  const rawKeyCount = rawControls?.keyCount;
  const keyCount: 0 | 1 | 3 | 4 =
    rawKeyCount === 0 || rawKeyCount === 1 || rawKeyCount === 3 || rawKeyCount === 4
      ? rawKeyCount
      : 0;
  const keyLabels = Array.isArray(rawControls?.keyLabels)
    ? rawControls.keyLabels
        .filter((l): l is string => typeof l === "string" && l.trim().length > 0)
        .map((l) => l.trim().toUpperCase().slice(0, 8))
        .slice(0, keyCount)
    : [];

  const safeRadius =
    typeof dims.radius === "number" && Number.isFinite(dims.radius)
      ? Math.min(100, Math.max(0, Math.round(dims.radius)))
      : 8;

  const normalized: DeviceDesign = {
    id: shortId,
    code:
      typeof candidate.code === "string" && candidate.code.trim()
        ? candidate.code.trim().slice(0, 10)
        : "CM–01",
    name,
    categoryLabel:
      typeof candidate.categoryLabel === "string" && candidate.categoryLabel.trim()
        ? candidate.categoryLabel.trim().toUpperCase().slice(0, 32)
        : "COMMUNITY BUILD",
    literalTitle,
    tagline,
    galleryHook:
      typeof candidate.galleryHook === "string" && candidate.galleryHook.trim()
        ? candidate.galleryHook.trim().slice(0, 140)
        : tagline.slice(0, 140),
    physicalTag:
      typeof candidate.physicalTag === "string" && candidate.physicalTag.trim()
        ? candidate.physicalTag.trim().toUpperCase().slice(0, 36)
        : undefined,
    backdropHex:
      typeof candidate.backdropHex === "string" && /^#[0-9a-fA-F]{6}$/.test(candidate.backdropHex)
        ? candidate.backdropHex
        : undefined,
    prompt:
      typeof candidate.prompt === "string" && candidate.prompt.trim()
        ? candidate.prompt.trim().slice(0, 400)
        : tagline,
    form: candidate.form,
    finish: candidate.finish,
    world,
    dimensions: {
      width: Math.min(200, Math.max(40, Math.round(dims.width))),
      depth: Math.min(200, Math.max(24, Math.round(dims.depth))),
      height: Math.min(200, Math.max(12, Math.round(dims.height))),
      radius: safeRadius,
      wall: Math.min(5, Math.max(1.4, Math.round(dims.wall * 10) / 10)),
    },
    sparkVibe:
      candidate.sparkVibe === 1 ||
      candidate.sparkVibe === 2 ||
      candidate.sparkVibe === 3 ||
      candidate.sparkVibe === 4 ||
      candidate.sparkVibe === 5
        ? candidate.sparkVibe
        : 2,
    buildMode: candidate.buildMode === "custom-pcb" ? "custom-pcb" : "breakouts",
    display: {
      enabled: Boolean(rawDisplay?.enabled),
      tech:
        rawDisplay?.tech === "eink" || rawDisplay?.tech === "ips" || rawDisplay?.tech === "oled"
          ? rawDisplay.tech
          : "oled",
      theme: typeof rawDisplay?.theme === "string" ? rawDisplay.theme : "custom",
      resolution:
        Array.isArray(rawDisplay?.resolution) &&
        typeof rawDisplay.resolution[0] === "number" &&
        typeof rawDisplay.resolution[1] === "number"
          ? [
              Math.min(480, Math.max(64, Math.round(rawDisplay.resolution[0]))),
              Math.min(320, Math.max(32, Math.round(rawDisplay.resolution[1]))),
            ]
          : [128, 64],
      headline:
        typeof rawDisplay?.headline === "string" && rawDisplay.headline.trim()
          ? rawDisplay.headline.trim().slice(0, 24)
          : name.toUpperCase().slice(0, 24),
      subline:
        typeof rawDisplay?.subline === "string" && rawDisplay.subline.trim()
          ? rawDisplay.subline.trim().slice(0, 28)
          : "COMMUNITY BUILD",
      accentHex:
        typeof rawDisplay?.accentHex === "string" && /^#[0-9a-fA-F]{6}$/.test(rawDisplay.accentHex)
          ? rawDisplay.accentHex
          : "#FA511B",
    },
    controls: {
      hasEncoder: Boolean(rawControls?.hasEncoder),
      encoderKnurled: rawControls?.encoderKnurled !== false,
      keyCount,
      keyLabels,
      accentKeyIndex: Math.min(
        Math.max(0, keyCount - 1),
        Math.max(0, Math.round(Number(rawControls?.accentKeyIndex) || 0))
      ),
    },
    modules: {
      computeId,
      displayId: validComponentOrNull(rawModules?.displayId),
      encoderId: validComponentOrNull(rawModules?.encoderId),
      keysId: validComponentOrNull(rawModules?.keysId),
      sensorIds,
      audioId: validComponentOrNull(rawModules?.audioId),
      batteryId: validComponentOrNull(rawModules?.batteryId),
      useMagnets: Boolean(rawModules?.useMagnets),
    },
    features:
      candidate.features && typeof candidate.features === "object"
        ? candidate.features
        : undefined,
    productBrief:
      candidate.productBrief && typeof candidate.productBrief === "object"
        ? candidate.productBrief
        : undefined,
    silkscreenTop: `${typeof candidate.code === "string" ? candidate.code.slice(0, 10) : "CM–01"} // ${name.toUpperCase()}`,
    firmwareStack:
      typeof candidate.firmwareStack === "string" && candidate.firmwareStack.trim()
        ? candidate.firmwareStack.trim().slice(0, 80)
        : "CircuitPython 9",
    firmwareSnippet: "",
    printFilament:
      candidate.printFilament === "PETG" || candidate.printFilament === "PETG + TPU Bumper"
        ? candidate.printFilament
        : "PLA Matte",
    printHoursEst:
      typeof candidate.printHoursEst === "number" && Number.isFinite(candidate.printHoursEst)
        ? Math.min(16, Math.max(0.5, Math.round(candidate.printHoursEst * 10) / 10))
        : 3.0,
    printGramsEst:
      typeof candidate.printGramsEst === "number" && Number.isFinite(candidate.printGramsEst)
        ? Math.min(400, Math.max(15, Math.round(candidate.printGramsEst)))
        : 70,
    honestLimits: Array.isArray(candidate.honestLimits)
      ? candidate.honestLimits
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 200))
          .slice(0, 4)
      : [],
    stage1Tests: Array.isArray(candidate.stage1Tests)
      ? candidate.stage1Tests
          .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 200))
          .slice(0, 4)
      : undefined,
    kidSafe: Boolean(candidate.kidSafe),
    synthesizedBy: candidate.synthesizedBy ?? "local",
  };

  const byteSize = Buffer.byteLength(JSON.stringify(normalized), "utf8");
  if (byteSize > MAX_DESIGN_JSON_BYTES) {
    return { ok: false, error: "Object specification exceeds maximum allowed size." };
  }

  const creatorName =
    typeof creatorNameRaw === "string" && creatorNameRaw.trim().length > 0
      ? creatorNameRaw.trim().replace(/[<>]/g, "").slice(0, 32)
      : null;

  return { ok: true, design: normalized, creatorName, world };
}

function rowToRecord(row: Record<string, unknown>): CommunityObjectRecord | null {
  const id = typeof row.id === "string" ? row.id : null;
  const rawDesign =
    typeof row.design_json === "string"
      ? (JSON.parse(row.design_json) as DeviceDesign)
      : (row.design_json as DeviceDesign | null);
  if (
    !id ||
    !rawDesign ||
    typeof rawDesign !== "object" ||
    !rawDesign.display ||
    !rawDesign.controls ||
    !rawDesign.modules ||
    !rawDesign.dimensions
  ) {
    return null;
  }

  const form = VALID_FORMS.has(row.form as FormFactorId)
    ? (row.form as FormFactorId)
    : rawDesign.form;
  const finish = VALID_FINISHES.has(row.finish as MaterialId)
    ? (row.finish as MaterialId)
    : rawDesign.finish;
  const world = VALID_WORLDS.has(row.world as ObjectWorld)
    ? (row.world as ObjectWorld)
    : inferWorld(rawDesign);

  return {
    id,
    name: typeof row.name === "string" ? row.name : rawDesign.name,
    literalTitle:
      typeof row.literal_title === "string"
        ? row.literal_title
        : rawDesign.literalTitle ?? null,
    creatorName: typeof row.creator_name === "string" ? row.creator_name : null,
    world,
    form,
    finish,
    hearts: typeof row.hearts === "number" ? row.hearts : Number(row.hearts) || 1,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : typeof row.created_at === "string"
        ? row.created_at
        : new Date().toISOString(),
    design: {
      ...rawDesign,
      id,
      world,
    },
  };
}

export async function listCommunityObjects(limit = 60): Promise<CommunityObjectRecord[]> {
  const sql = getSql();
  if (!sql) return [];
  await ensureSchema(sql);

  const safeLimit = Math.min(100, Math.max(1, Math.round(limit)));
  const rows = (await sql`
    SELECT id, name, literal_title, creator_name, world, form, finish, hearts, design_json, created_at
    FROM makeable_community_objects
    WHERE hidden = FALSE
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `) as Array<Record<string, unknown>>;

  return rows
    .map(rowToRecord)
    .filter((r): r is CommunityObjectRecord => Boolean(r));
}

export async function getCommunityObjectById(
  id: string
): Promise<CommunityObjectRecord | null> {
  const cleanId = id.trim();
  if (!cleanId || !/^[a-z0-9_-]{3,64}$/i.test(cleanId)) return null;

  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);

  const rows = (await sql`
    SELECT id, name, literal_title, creator_name, world, form, finish, hearts, design_json, created_at
    FROM makeable_community_objects
    WHERE id = ${cleanId} AND hidden = FALSE
    LIMIT 1
  `) as Array<Record<string, unknown>>;

  return rows[0] ? rowToRecord(rows[0]) : null;
}

export async function publishCommunityObject(
  design: DeviceDesign,
  creatorName: string | null,
  world: ObjectWorld
): Promise<CommunityObjectRecord> {
  const sql = getSql();
  if (!sql) {
    throw new Error("Community database is not configured.");
  }
  await ensureSchema(sql);

  const rows = (await sql`
    INSERT INTO makeable_community_objects (
      id, name, literal_title, creator_name, world, form, finish, hearts, design_json
    )
    VALUES (
      ${design.id},
      ${design.name},
      ${design.literalTitle ?? null},
      ${creatorName},
      ${world},
      ${design.form},
      ${design.finish},
      1,
      ${JSON.stringify(design)}::jsonb
    )
    RETURNING id, name, literal_title, creator_name, world, form, finish, hearts, design_json, created_at
  `) as Array<Record<string, unknown>>;

  const record = rows[0] ? rowToRecord(rows[0]) : null;
  if (!record) {
    throw new Error("Failed to store community object.");
  }
  return record;
}

export async function adjustCommunityObjectHearts(
  id: string,
  delta: 1 | -1
): Promise<{ id: string; hearts: number } | null> {
  const cleanId = id.trim();
  if (!cleanId || !/^[a-z0-9_-]{3,64}$/i.test(cleanId)) return null;

  const sql = getSql();
  if (!sql) return null;
  await ensureSchema(sql);

  const rows = (await sql`
    UPDATE makeable_community_objects
    SET hearts = GREATEST(0, hearts + ${delta})
    WHERE id = ${cleanId} AND hidden = FALSE
    RETURNING id, hearts
  `) as Array<{ id?: string; hearts?: number }>;

  if (!rows[0]?.id) return null;
  return {
    id: rows[0].id,
    hearts: Number(rows[0].hearts) || 0,
  };
}

export async function hideCommunityObject(id: string): Promise<boolean> {
  const cleanId = id.trim();
  if (!cleanId || !/^[a-z0-9_-]{3,64}$/i.test(cleanId)) return false;

  const sql = getSql();
  if (!sql) return false;
  await ensureSchema(sql);

  const rows = (await sql`
    UPDATE makeable_community_objects
    SET hidden = TRUE
    WHERE id = ${cleanId}
    RETURNING id
  `) as Array<{ id?: string }>;

  return Boolean(rows[0]?.id);
}
