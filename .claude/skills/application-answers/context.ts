/* Prints what an application answer may draw on: the job, plus your verified resume facts.
   Usage: npx tsx .claude/skills/application-answers/context.ts "<job URL, or company and/or title words>"
   Read-only: it never changes the database. */
import { prisma } from "../../../src/lib/db";
import { matchJobForUrl } from "../../../src/lib/apps/apply";
import { getProfile } from "../../../src/lib/profile/store";
import { allFacts } from "../../../src/lib/profile/parse";

async function findJob(q: string) {
  if (/^https?:\/\//.test(q)) {
    const byUrl = await matchJobForUrl(q);
    if (byUrl) return { job: byUrl, others: [] };
  }
  const words = q.replace(/^https?:\/\/\S+/, "").split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return { job: null, others: [] };
  const hits = await prisma.job.findMany({
    where: { AND: words.map((w) => ({ OR: [{ companyName: { contains: w } }, { title: { contains: w } }] })) },
    orderBy: [{ listingStatus: "asc" }, { matchScore: { sort: "desc", nulls: "last" } }],
    take: 6,
  });
  return { job: hits[0] ?? null, others: hits.slice(1) };
}

async function main() {
  const q = process.argv.slice(2).join(" ").trim();
  const profile = await getProfile();
  if (!profile) throw new Error("No resume imported. Import it in Resume Studio first.");
  const { job, others } = q ? await findJob(q) : { job: null, others: [] };

  console.log("# JOB");
  if (!job) console.log(q ? `No saved job matches "${q}". Ask the user to paste the job description, or add the job in JobHunter first.` : "No job given.");
  else {
    console.log(`${job.title} at ${job.companyName} | ${job.location ?? "location unknown"} (${job.remoteType}) | match ${job.matchScore ?? "?"} | id ${job.id}`);
    console.log(`Posting: ${job.sourceUrl ?? job.applyUrl ?? "none"}`);
    if (others.length) console.log(`Other matches: ${others.map((o) => `${o.title} at ${o.companyName} (${o.id})`).join("; ")}`);
    console.log(`\n${job.description.slice(0, 7000)}${job.description.length > 7000 ? "\n[…truncated]" : ""}`);
  }

  console.log("\n# VERIFIED RESUME FACTS (the only claims an answer may make about work history)");
  for (const f of allFacts(profile).filter((x) => x.status === "verified" || x.status === "user_confirmed")) console.log(`- [${f.id}] ${f.text}`);
  console.log(`\n# CONTACT\n${profile.contact.name} | ${profile.contact.headline ?? ""}`);
  await prisma.$disconnect();
}

main().catch(async (e) => { console.error(String(e?.message ?? e)); await prisma.$disconnect(); process.exit(1); });
