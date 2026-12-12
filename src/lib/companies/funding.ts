/* Funding signals, read only from a company's own job postings. Nothing is inferred:
   every flag keeps the exact sentence it came from, and postings that say nothing get no flag. */
import type { CompanyFunding } from "@prisma/client";
import { prisma } from "../db";

export interface FundingSignal {
  status: "recent" | "backed";
  stage: string | null; // "Series D", "Seed"
  amount: string | null; // "$115M", as written
  year: number | null;
  quote: string;
}

const ROUND = /\b(pre-seed|seed(?:[- ]stage| round)|series [a-h])\b/i;
const RAISE = /\b(raised|raising|closed|secured|announced)\b[^.;]{0,60}\$\s?[\d.,]+\s?(?:m|b|million|billion)\b|\$\s?[\d.,]+\s?(?:m|b|million|billion)\+?\s+(?:in|of)\s+(?:total\s+)?(?:funding|venture|capital|financing)/i;
const INVESTORS = /(investors|ventures?|capital|partners|a16z|andreessen|sequoia|accel|benchmark|greylock|kleiner|lightspeed|y combinator|founders fund|thrive|general catalyst|insight|iconiq|coatue|tiger global|khosla|redpoint|bessemer|spark capital|index ventures|gv\b)/i;
// "Venture-backed" must describe the company itself, not the experience a candidate needs.
const BACKED = /\b(?:we(?:'|’)?re|we are|is) an? [^.;]{0,30}\b(?:venture|vc)[- ]backed\b|\b(?:our|its) investors (?:include|including|such as)\b/i;
// The company itself is public (not customers that are "Fortune 500").
const PUBLIC = /\b(?:is a |are a )?publicly[- ]traded\b|\((?:nyse|nasdaq):\s?[a-z.]+\)|\blisted on the (?:nyse|nasdaq)\b/i;
const AMOUNT = /\$\s?[\d.,]+\s?(?:m|b|million|billion)\b\+?/i;
const RECENTLY = /\b(recently|just) (raised|closed|announced|secured)\b/i;

function sentences(text: string): string[] {
  return text.split(/\n+|(?<=[.!?])\s+(?=[A-Z0-9“"])/).map((s) => s.trim()).filter((s) => s.length > 15);
}

function backedBy(s: string): boolean {
  const i = s.search(/\bbacked by\b/i);
  return i >= 0 && INVESTORS.test(s.slice(i, i + 140));
}

/** Best funding sentence in one posting, or null. `thisYear` is injectable for tests. */
export function detectFunding(text: string, thisYear = new Date().getFullYear()): FundingSignal | null {
  if (PUBLIC.test(text)) return null; // public companies aren't startups
  let best: (FundingSignal & { rank: number }) | null = null;
  for (const s of sentences(text)) {
    const round = s.match(ROUND);
    const raise = RAISE.test(s);
    // A round name alone ("Series D") only counts next to money or funding words.
    const roundHit = round && /\b(rais|fund|round|led by|invest|valuation|company)\w*/i.test(s);
    if (!roundHit && !raise && !backedBy(s) && !BACKED.test(s)) continue;
    const years = [...s.matchAll(/\b(20[12]\d)\b/g)].map((m) => Number(m[1])).filter((y) => y <= thisYear);
    // A year only counts when the sentence is about raising money ("Founded in 2020" is not a funding date).
    const year = years.length && (raise || roundHit) ? Math.max(...years) : null;
    const recent = (year !== null && year >= thisYear - 1 && (raise || Boolean(roundHit))) || RECENTLY.test(s);
    const rank = (recent ? 4 : 0) + (raise || roundHit ? 2 : 1) + (year ?? 0) / 10000;
    if (best && best.rank >= rank) continue;
    const stage = roundHit && round ? round[1].replace(/\b\w/g, (c) => c.toUpperCase()).replace(/-Seed/, "-seed").replace(/ (Stage|Round)$/i, "") : null;
    best = { status: recent ? "recent" : "backed", stage, amount: s.match(AMOUNT)?.[0].replace(/\s+/g, "") ?? null, year, quote: s.length > 320 ? `${s.slice(0, 317)}…` : s, rank };
  }
  if (!best) return null;
  const { rank, ...signal } = best;
  void rank;
  return signal;
}

/** Recompute one company's funding flag from its open postings. */
export async function updateCompanyFunding(companyName: string, thisYear?: number) {
  const jobs = await prisma.job.findMany({ where: { companyName, listingStatus: { not: "closed" } }, select: { id: true, description: true } });
  let pick: { sig: FundingSignal; jobId: string } | null = null;
  for (const j of jobs) {
    const sig = detectFunding(j.description, thisYear);
    if (!sig) continue;
    const better = !pick || (sig.status === "recent" && pick.sig.status !== "recent") || (sig.status === pick.sig.status && (sig.year ?? 0) > (pick.sig.year ?? 0)) || (sig.status === pick.sig.status && !pick.sig.stage && sig.stage);
    if (better) pick = { sig, jobId: j.id };
  }
  if (!pick) {
    await prisma.companyFunding.deleteMany({ where: { companyName } });
    return null;
  }
  const data = { ...pick.sig, jobId: pick.jobId };
  await prisma.companyFunding.upsert({ where: { companyName }, create: { companyName, ...data }, update: data });
  return pick.sig;
}

export async function updateAllFunding(thisYear?: number) {
  const names = await prisma.job.findMany({ distinct: ["companyName"], select: { companyName: true } });
  let flagged = 0;
  for (const { companyName } of names) if (await updateCompanyFunding(companyName, thisYear)) flagged++;
  return { companies: names.length, flagged };
}

export async function fundingByCompany(): Promise<Map<string, CompanyFunding>> {
  const rows = await prisma.companyFunding.findMany();
  return new Map(rows.map((r) => [r.companyName, r]));
}
