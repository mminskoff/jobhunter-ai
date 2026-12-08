import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { importConnections } from "@/lib/companies/connections";

/** GET → how many connections are saved. */
export const GET = handle(async () => {
  const [count, last] = await Promise.all([prisma.connection.count(), prisma.connection.findFirst({ orderBy: { importedAt: "desc" }, select: { importedAt: true } })]);
  return ok({ count, importedAt: last?.importedAt ?? null });
});

/** POST { csv } → replace saved connections with LinkedIn's Connections.csv. */
export const POST = handle(async (req: Request) => {
  const { csv } = (await req.json()) as { csv?: string };
  if (!csv?.trim()) throw new Error("The file is empty.");
  return ok(await importConnections(csv));
});

/** DELETE → remove all saved connections. */
export const DELETE = handle(async () => {
  const r = await prisma.connection.deleteMany({});
  return ok({ removed: r.count });
});
