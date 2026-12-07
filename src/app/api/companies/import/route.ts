import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { importCompanyCsv, parseCompanyCsv } from "@/lib/companies/csv";

/** POST { csv, commit?: boolean } → preview (default) or import. */
export const POST = handle(async (req: Request) => {
  const { csv, commit } = (await req.json()) as { csv: string; commit?: boolean };
  if (!csv?.trim()) throw new Error("CSV is empty.");
  if (!commit) {
    const existing = await prisma.company.findMany({ select: { name: true } });
    return ok(parseCompanyCsv(csv, existing.map((e) => e.name)));
  }
  const r = await importCompanyCsv(csv);
  return ok({ created: r.created, updated: r.updated, counts: r.preview.counts });
});
