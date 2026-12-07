import fs from "node:fs";
import { prisma } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await prisma.export.findUnique({ where: { id } });
  if (!e || !fs.existsSync(e.path)) return new Response("Export not found", { status: 404 });
  const type = e.format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return new Response(new Uint8Array(fs.readFileSync(e.path)), { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${e.filename}"` } });
}
