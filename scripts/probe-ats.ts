/**
 * One-time helper used to build data/companies.csv.
 * Probes public Greenhouse / Ashby / Lever job-board endpoints for slug hints.
 * A board ID is written to the CSV ONLY if the endpoint actually returned data.
 * Companies are still seeded as "unverified" — the app re-verifies on refresh.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const lines = fs.readFileSync(path.join(root, "data/company-candidates.txt"), "utf8")
  .split("\n").filter((l) => l.trim() && !l.startsWith("#"));

type Hit = { provider: string; slug: string; count: number; boardName?: string; url: string };

async function get(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "JobHunterAI-local/0.1" }, signal: AbortSignal.timeout(15000) });
  return r;
}

async function probe(slug: string): Promise<Hit | null> {
  try {
    const r = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}`);
    if (r.ok) {
      const b = await r.json();
      const j = await (await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)).json();
      return { provider: "greenhouse", slug, count: j.jobs?.length ?? 0, boardName: b.name, url: `https://job-boards.greenhouse.io/${slug}` };
    }
  } catch {}
  try {
    const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`);
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.jobs)) return { provider: "ashby", slug, count: j.jobs.length, url: `https://jobs.ashbyhq.com/${slug}` };
    }
  } catch {}
  try {
    const r = await get(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j)) return { provider: "lever", slug, count: j.length, url: `https://jobs.lever.co/${slug}` };
    }
  } catch {}
  return null;
}

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

async function main() {
  const out: string[] = [
    "name,website,careersUrl,tier,atsProvider,atsBoardId,verificationStatus,lastAttemptedRefresh,lastSuccessfulRefresh,errorDetails,notes",
  ];
  const today = new Date().toISOString().slice(0, 10);
  const rows: string[][] = [];
  let i = 0;
  async function worker() {
    while (i < lines.length) {
      const idx = i++;
      const [name, website, tier, hints, careers] = lines[idx].split("|");
      let hit: Hit | null = null;
      for (const s of (hints || "").split(",").map((x) => x.trim()).filter(Boolean)) {
        hit = await probe(s);
        if (hit) break;
      }
      const note = hit
        ? `Build-time probe ${today}: public ${hit.provider} board responded with ${hit.count} postings${hit.boardName ? ` (board name: ${hit.boardName})` : ""}. Re-verified on refresh.`
        : hints
          ? `Build-time probe ${today}: no public Greenhouse/Ashby/Lever board found for hint(s) ${hints}. Likely custom or other ATS.`
          : "Custom or unsupported ATS (not Greenhouse/Lever/Ashby). Check careers page manually.";
      rows[idx] = [
        name, `https://${website}`, hit ? hit.url : careers || `https://${website}/careers`, tier,
        hit ? hit.provider : hints ? "unknown" : "unsupported", hit ? hit.slug : "", "unverified", "", "", "", note,
      ];
      process.stdout.write(hit ? `+ ${name} ${hit.provider}/${hit.slug} (${hit.count})\n` : `- ${name}\n`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  for (const r of rows) out.push(r.map(esc).join(","));
  fs.writeFileSync(path.join(root, "data/companies.csv"), out.join("\n") + "\n");
}
main();
