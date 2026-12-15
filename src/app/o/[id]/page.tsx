import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { STARTER_PRESETS } from "@/data/presets";
import {
  getCommunityObjectById,
  listCommunityObjects,
} from "@/lib/db/communityStore";
import { MakeableWorkbench } from "@/components/workbench/MakeableWorkbench";

export const dynamic = "force-dynamic";

async function resolveSharedObject(id: string) {
  const starter = STARTER_PRESETS.find((p) => p.id === id);
  if (starter) {
    return { design: starter, creatorName: null };
  }
  try {
    const rec = await getCommunityObjectById(id);
    if (rec) {
      return { design: rec.design, creatorName: rec.creatorName };
    }
  } catch {
    // Ignore DB errors
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await resolveSharedObject(id);
  if (!resolved) {
    return { title: "Object Not Found · Makeable" };
  }
  const subtitle = resolved.design.literalTitle ?? resolved.design.categoryLabel;
  return {
    title: `${resolved.design.name} — ${subtitle} · Makeable`,
    description: resolved.design.galleryHook ?? resolved.design.tagline,
    openGraph: {
      title: `${resolved.design.name} — ${subtitle}`,
      description: resolved.design.galleryHook ?? resolved.design.tagline,
    },
  };
}

export default async function SharedObjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [resolved, communityRecords] = await Promise.all([
    resolveSharedObject(id),
    listCommunityObjects(60).catch(() => []),
  ]);

  if (!resolved) {
    notFound();
  }

  return (
    <MakeableWorkbench
      initialDesign={resolved.design}
      initialViewMode="studio"
      initialCommunityRecords={communityRecords}
    />
  );
}
