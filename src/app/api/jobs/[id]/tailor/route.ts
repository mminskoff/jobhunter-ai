import { handle, ok } from "@/lib/api";
import { tailorForJob } from "@/lib/orchestrator";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const v = await tailorForJob(id);
  return ok({ versionId: v.id, method: v.method }, 201);
});
