import { handle, ok } from "@/lib/api";
import { updateChange, type ChangeAction } from "@/lib/orchestrator";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const action = (await req.json()) as ChangeAction;
  const r = await updateChange(id, action);
  return ok(r, r.error ? 409 : 200);
});
