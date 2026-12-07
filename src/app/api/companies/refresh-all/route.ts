import { handle, ok } from "@/lib/api";
import { bulkState, startBulkRefresh } from "@/lib/scout/bulk";

/** Starts a polite sequential refresh in the background; poll with GET. */
export const POST = handle(async (req: Request) => {
  const { tierMax } = (await req.json().catch(() => ({}))) as { tierMax?: number };
  return ok(await startBulkRefresh({ tierMax, trigger: "manual" }), 202);
});

export const GET = handle(async () => ok((await bulkState()) ?? { running: false }));
