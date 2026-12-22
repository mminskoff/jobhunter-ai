import { prisma } from "@/lib/db";
import { companiesToCsv } from "@/lib/companies/csv";

export async function GET() {
  const rows = await prisma.company.findMany({ orderBy: [{ tier: "asc" }, { name: "asc" }] });
  return new Response(companiesToCsv(rows), { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="sprung-back-companies.csv"' } });
}
