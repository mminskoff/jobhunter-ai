import { prisma } from "@/lib/db";
import { handle, ok } from "@/lib/api";
import { addConnection, importConnections, importedOnly } from "@/lib/companies/connections";

/** GET → how many connections came from your LinkedIn file. */
export const GET = handle(async () => {
  const [count, last] = await Promise.all([prisma.connection.count({ where: importedOnly }), prisma.connection.findFirst({ where: importedOnly, orderBy: { importedAt: "desc" }, select: { importedAt: true } })]);
  return ok({ count, importedAt: last?.importedAt ?? null });
});

/** POST { csv } → replace saved connections with LinkedIn's Connections.csv. */
export const POST = handle(async (req: Request) => {
  const { csv } = (await req.json()) as { csv?: string };
  if (!csv?.trim()) throw new Error("The file is empty.");
  return ok(await importConnections(csv));
});

/** PUT { name, url?, position?, company } → add one person you know. */
export const PUT = handle(async (req: Request) => {
  const c = await addConnection((await req.json()) as { name?: string; url?: string; position?: string; company?: string });
  return ok({ id: c.id }, 201);
});

/** DELETE → remove the connections from your LinkedIn file. People you added stay. */
export const DELETE = handle(async () => {
  const r = await prisma.connection.deleteMany({ where: importedOnly });
  return ok({ removed: r.count });
});
