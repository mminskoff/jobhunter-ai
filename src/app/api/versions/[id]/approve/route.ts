import { handle, ok } from "@/lib/api";
import { approveVersion } from "@/lib/orchestrator";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const r = await approveVersion(id);
  return ok(r, r.ok ? 200 : 409);
});
