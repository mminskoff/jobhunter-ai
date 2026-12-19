/**
 * First-run setup: imports data/companies.csv and the resume in the project root.
 * Safe to re-run: companies are de-duplicated by name; the master profile is only created if missing.
 *   npm run setup            (db push + this script)
 *   npm run setup -- --refresh-top   also refreshes tier-1 feeds
 */
import fs from "node:fs";
import path from "node:path";
import { importCompanyCsv } from "../src/lib/companies/csv";
import { findResumePdf, importResume } from "../src/lib/profile/store";
import { refreshMany } from "../src/lib/scout/refresh";
import { prisma } from "../src/lib/db";

async function main() {
  const csv = fs.readFileSync(path.join(process.cwd(), "data/companies.csv"), "utf8");
  const r = await importCompanyCsv(csv);
  console.log(`Companies: ${r.created} created, ${r.updated} updated, ${r.preview.counts.invalid} invalid rows.`);

  const resume = await findResumePdf();
  if (resume) {
    const before = fs.statSync(resume).mtimeMs;
    const { profile, replaced } = await importResume(resume);
    if (fs.statSync(resume).mtimeMs !== before) throw new Error("Original resume was modified — aborting.");
    const bullets = profile.employers.flatMap((e) => e.roles.flatMap((x) => x.bullets)).length;
    console.log(replaced ? "Master profile already existed — kept your edits." : `Imported resume ${path.basename(resume)}: ${bullets} experience bullets.`);
  } else console.log("No resume PDF/DOCX found in the project root — import one in Resume Studio.");

  if (process.argv.includes("--refresh-top")) {
    const res = await refreshMany({ tierMax: 1 });
    for (const x of res) console.log(`  ${x.company}: ${x.status} — ${x.message}`);
  }
  await prisma.$disconnect();
}
main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
