import { handle, ok } from "@/lib/api";
import { openAndPrefill } from "@/lib/apps/apply";

// Opens the application form in a visible browser on this machine and pre-fills it. Never submits.
export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return ok(await openAndPrefill(id));
});
