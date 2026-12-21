/* Persist normalized jobs with deduplication by (provider, providerJobId) and canonical URL. */
import { prisma } from "../db";
import { canonicalizeUrl } from "../text";
import { classifyRole, detectSeniority } from "../roles";
import { getSettings } from "../settings";
import { scoreJobRecord } from "../match/score";
import { getProfile } from "../profile/store";
import type { NormalizedJob } from "../types";

export interface UpsertResult {
  id: string;
  created: boolean;
  duplicateOf?: string;
}

export function dedupeKey(j: Pick<NormalizedJob, "atsProvider" | "providerJobId" | "sourceUrl">): string {
  if (j.providerJobId && j.atsProvider !== "manual") return `${j.atsProvider}:${j.providerJobId}`;
  return `url:${canonicalizeUrl(j.sourceUrl) ?? ""}`;
}

/** In-memory dedupe of a batch (used before writing and in tests). Later items update earlier ones. */
export function dedupeBatch(jobs: NormalizedJob[]): NormalizedJob[] {
  const map = new Map<string, NormalizedJob>();
  const urlMap = new Map<string, string>();
  for (const j of jobs) {
    const key = dedupeKey(j);
    const url = canonicalizeUrl(j.sourceUrl);
    const existingKey = map.has(key) ? key : url ? urlMap.get(url) : undefined;
    if (existingKey) map.set(existingKey, { ...map.get(existingKey)!, ...j });
    else {
      map.set(key, j);
      if (url) urlMap.set(url, key);
    }
  }
  return [...map.values()];
}

export async function upsertJob(j: NormalizedJob, companyId?: string | null, opts: { manual?: boolean } = {}): Promise<UpsertResult> {
  const settings = await getSettings();
  const canonicalUrl = canonicalizeUrl(j.sourceUrl);
  const now = new Date();
  const data = {
    companyId: companyId ?? null,
    companyName: j.companyName,
    title: j.title,
    roleFamily: classifyRole(j.title, settings.roles),
    seniority: detectSeniority(j.title),
    description: j.description,
    descriptionHtml: j.descriptionHtml ?? null,
    responsibilities: JSON.stringify(j.responsibilities ?? []),
    requirements: JSON.stringify(j.requirements ?? []),
    preferred: JSON.stringify(j.preferred ?? []),
    salaryMin: j.salaryMin ?? null,
    salaryMax: j.salaryMax ?? null,
    currency: j.currency ?? null,
    payPeriod: j.payPeriod ?? null,
    location: j.location ?? null,
    remoteType: j.remoteType,
    sourceUrl: j.sourceUrl ?? null,
    applyUrl: j.applyUrl ?? j.sourceUrl ?? null,
    atsProvider: j.atsProvider,
    providerJobId: j.providerJobId ?? null,
    lastVerifiedAt: j.atsProvider === "manual" ? null : now,
    listingStatus: "open",
    rawSource: j.rawSource ? JSON.stringify(j.rawSource) : null,
    isManual: Boolean(opts.manual),
  };

  let existing =
    j.providerJobId && j.atsProvider !== "manual"
      ? await prisma.job.findUnique({ where: { atsProvider_providerJobId: { atsProvider: j.atsProvider, providerJobId: j.providerJobId } } })
      : null;
  if (!existing && canonicalUrl) existing = await prisma.job.findUnique({ where: { canonicalUrl } });

  // Details weren't re-fetched: keep everything saved, just confirm it's still listed.
  if (j.partial) {
    if (existing) {
      await prisma.job.update({ where: { id: existing.id }, data: { lastVerifiedAt: now, listingStatus: "open" } });
      return { id: existing.id, created: false, duplicateOf: existing.id };
    }
    // Shouldn't happen (partial jobs come from saved ones), but never save a job without its details.
    return { id: "", created: false };
  }

  let id: string;
  let created = false;
  if (existing) {
    // Never let a feed refresh wipe a manual edit's description with an empty one.
    const update = { ...data, description: data.description || existing.description, isManual: existing.isManual || data.isManual };
    await prisma.job.update({ where: { id: existing.id }, data: { ...update, canonicalUrl: existing.canonicalUrl ?? canonicalUrl } });
    id = existing.id;
  } else {
    const row = await prisma.job.create({ data: { ...data, canonicalUrl } });
    id = row.id;
    created = true;
  }
  await rescoreJob(id);
  return { id, created, duplicateOf: existing ? existing.id : undefined };
}

export async function rescoreJob(id: string) {
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job) return;
  const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
  const m = scoreJobRecord(job, profile, settings);
  await prisma.job.update({ where: { id }, data: { matchScore: m.score, matchRank: m.rank, matchJson: JSON.stringify(m), roleFamily: m.roleFamily, seniority: m.seniority } });
}

export async function rescoreAll() {
  const ids = await prisma.job.findMany({ select: { id: true } });
  for (const { id } of ids) await rescoreJob(id);
  return ids.length;
}
