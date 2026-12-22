/* Every profile searches every company job board. New boards you add to the original profile reach the
   others at their next refresh. */
import fs from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { clientFor } from "../db";
import { parseCompanyCsv } from "../companies/csv";
import { getSettings, saveSettings } from "../settings";
import { DEFAULT_PROFILE_ID, currentProfileId, otherProfiles, updateProfileEntry } from "./registry";
import { roleFamiliesFor } from "./industries";
import { cleanRoles } from "./roles";

export const FEED_PROVIDERS = ["greenhouse", "lever", "ashby", "workday", "eightfold", "apple"];
const KEY = "boardsAdded";

interface Board {
  name: string;
  website?: string | null;
  careersUrl?: string | null;
  tier: number;
  atsProvider: string;
  atsBoardId?: string | null;
}

/** The original profile's boards, or the built-in list when it has none (the tester copy). */
async function allBoards(): Promise<Board[]> {
  const mine = await clientFor(DEFAULT_PROFILE_ID).company.findMany({
    where: { atsProvider: { in: FEED_PROVIDERS }, atsBoardId: { not: null } },
    select: { name: true, website: true, careersUrl: true, tier: true, atsProvider: true, atsBoardId: true },
  });
  if (mine.length) return mine;
  const csv = fs.readFileSync(path.join(process.cwd(), "data", "companies.csv"), "utf8");
  return parseCompanyCsv(csv)
    .rows.flatMap((r) => (r.ok && r.data ? [r.data] : []))
    .filter((c) => FEED_PROVIDERS.includes(c.atsProvider) && c.atsBoardId)
    .map(({ name, website, careersUrl, tier, atsProvider, atsBoardId }) => ({ name, website, careersUrl, tier, atsProvider, atsBoardId }));
}

/** Adds boards this profile hasn't been given yet (so a company someone removed stays removed). */
export async function addBoards(db: PrismaClient): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: KEY } });
  const given = new Set<string>(row ? (JSON.parse(row.value) as string[]) : []);
  const fresh = (await allBoards()).filter((b) => !given.has(b.name));
  if (!fresh.length) return 0;
  for (const b of fresh) {
    const saved = await db.company.findUnique({ where: { name: b.name } });
    if (!saved) await db.company.create({ data: { ...b, verificationStatus: "unverified" } });
    else if (!saved.atsBoardId) await db.company.update({ where: { id: saved.id }, data: { atsProvider: b.atsProvider, atsBoardId: b.atsBoardId } });
    given.add(b.name);
  }
  const value = JSON.stringify([...given]);
  await db.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  return fresh.length;
}

/** Before a refresh: gives the profile every board, and fixes misspelled roles saved by older versions. */
export async function prepareSearch(): Promise<void> {
  const id = await currentProfileId();
  if (id === DEFAULT_PROFILE_ID) return;
  await addBoards(clientFor(id));
  const s = await getSettings();
  if (s.track.kind !== "general") return;
  const roles = cleanRoles(s.track.roles);
  // Role names someone typed used to match only that exact wording; matching edited in Settings is kept.
  const wanted = roleFamiliesFor(s.track.industries?.length ? s.track.industries : s.track.industry, roles);
  const literal = s.roles.families.some((f) => f.terms.length === 1 && f.terms[0] === f.label.toLowerCase() && (wanted.find((w) => w.id === f.id)?.terms.length ?? 1) > 1);
  if (roles.join("|") === s.track.roles.join("|") && !literal) return;
  const byOldLabel = new Map(s.roles.families.map((f) => [f.label, f]));
  const families = wanted.map((w) => {
    const old = byOldLabel.get(w.label);
    return old && old.terms.length > 1 ? { ...old, id: w.id } : w;
  });
  const oldHeadline = s.track.roles.slice(0, 2).join(" · ");
  await saveSettings({ ...s, roles: { ...s.roles, families }, track: { ...s.track, roles } });
  if (otherProfiles().find((p) => p.id === id)?.headline === oldHeadline) updateProfileEntry(id, { headline: roles.slice(0, 2).join(" · ") });
}
