import { handle, ok } from "@/lib/api";
import { refreshCompany } from "@/lib/scout/refresh";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return ok(await refreshCompany(id));
});
