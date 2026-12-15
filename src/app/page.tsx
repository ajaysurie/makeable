import { MakeableWorkbench } from "@/components/workbench/MakeableWorkbench";
import { listCommunityObjects } from "@/lib/db/communityStore";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let initialCommunityRecords = [] as Awaited<ReturnType<typeof listCommunityObjects>>;
  try {
    initialCommunityRecords = await listCommunityObjects(60);
  } catch {
    // Gracefully degrade if database is unreachable during offline/local runs
    initialCommunityRecords = [];
  }

  return <MakeableWorkbench initialCommunityRecords={initialCommunityRecords} />;
}
