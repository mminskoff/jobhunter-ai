import { CSV_COLUMNS } from "@/lib/companies/csv";

export function GET() {
  const rows = [
    CSV_COLUMNS.join(","),
    "Example Co,https://example.com,https://boards.greenhouse.io/exampleco,1,greenhouse,exampleco,unverified,,,,Board ID is the slug in the public board URL",
    "Another Co,https://another.co,https://jobs.lever.co/anotherco,2,lever,anotherco,unverified,,,,",
    "Third Co,https://third.ai,https://jobs.ashbyhq.com/third,2,ashby,third,unverified,,,,",
    "Custom ATS Co,https://custom.com,https://custom.com/careers,3,unsupported,,unsupported,,,,Workday or in-house — check manually",
  ].join("\n");
  return new Response(rows + "\n", { headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="sprung-back-companies-sample.csv"' } });
}
