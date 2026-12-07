import { handle, ok } from "@/lib/api";
import { exportVersion } from "@/lib/orchestrator";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const rows = await exportVersion(id);
  return ok(rows.map((r) => ({ id: r.id, format: r.format, filename: r.filename, pageCount: r.pageCount, check: r.check })));
});
