/* Creating a profile from onboarding: a fresh database, the person's resume, and their search settings. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { clientFor } from "../db";
import { DEFAULT_SETTINGS, type AppSettings, type TrackPrefs } from "../settings";
import type { MasterProfile } from "../types";
import type { UsageLike } from "../spend";
import { FEED_PROVIDERS } from "../scout/bulk";
import { DEFAULT_PROFILE_ID, addProfileEntry, hostedMode, newProfileId, profileDbFile, profileDir, setActiveProfile } from "./registry";
import { industryById, roleFamiliesFor } from "./industries";

const STORAGE = path.join(process.cwd(), "storage");
const PENDING = path.join(STORAGE, "onboarding");

/* ---------- Resume uploads waiting for the wizard to finish ---------- */

export interface PendingResume {
  token: string;
  file: string;
  ext: "pdf" | "docx";
  text: string;
  profile: MasterProfile;
  usage?: { model: string; usage: UsageLike; costUsd: number };
}

export function savePending(p: Omit<PendingResume, "token">, original: Buffer): PendingResume {
  const token = crypto.randomBytes(9).toString("hex");
  const dir = path.join(PENDING, token);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `original.${p.ext}`), original);
  const full = { ...p, token };
  fs.writeFileSync(path.join(dir, "pending.json"), JSON.stringify(full));
  return full;
}

export function loadPending(token: string): PendingResume | null {
  if (!/^[a-f0-9]{18}$/.test(token)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(PENDING, token, "pending.json"), "utf8")) as PendingResume;
  } catch {
    return null;
  }
}

/* ---------- Building the database ---------- */

/** Splits the generated schema SQL into single statements (Prisma runs one at a time). */
export function schemaStatements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function createDatabase(id: string) {
  fs.mkdirSync(profileDir(id), { recursive: true });
  if (fs.existsSync(profileDbFile(id))) throw new Error("That profile already has a database.");
  fs.writeFileSync(profileDbFile(id), "");
  const sql = fs.readFileSync(path.join(process.cwd(), "prisma", "schema.sql"), "utf8");
  const db = clientFor(id);
  for (const stmt of schemaStatements(sql)) await db.$executeRawUnsafe(stmt);
}

/* ---------- What the wizard sends ---------- */

export interface OnboardingInput {
  token?: string;
  name: string;
  email: string;
  phone: string;
  near: string;
  industry: string;
  /** Every field picked in the wizard (several allowed). Falls back to `industry`. */
  industries?: string[];
  roles: string[];
  specifics: string[];
  avoid: string[];
  workTypes: TrackPrefs["workTypes"];
  schedule: TrackPrefs["schedule"];
  radiusMiles: number;
  pay: TrackPrefs["pay"];
}

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

/** "Austin, TX" → { city: "Austin", state: "TX" }. A bare ZIP has no city name to match against. */
export function splitPlace(near: string): { city: string; state: string } {
  const parts = near.split(",").map((x) => x.trim()).filter(Boolean);
  const city = parts[0] && !/^\d{5}$/.test(parts[0]) ? parts[0] : "";
  const last = (parts[1] ?? "").replace(/\d{5}(-\d{4})?/, "").trim();
  const state = /^[A-Za-z]{2}$/.test(last) ? last.toUpperCase() : STATES[last.toLowerCase()] ?? "";
  return { city, state };
}

/** Monthly AI cap for new profiles (JOBHUNTER_PROFILE_CAP_USD; the hosted copy sets a small one). */
export function profileCapUsd(): number {
  const n = Number(process.env.JOBHUNTER_PROFILE_CAP_USD);
  return Number.isFinite(n) && n >= 0 && process.env.JOBHUNTER_PROFILE_CAP_USD ? n : 10;
}

export function settingsFromOnboarding(i: OnboardingInput): AppSettings {
  const ids = [...new Set((i.industries?.length ? i.industries : [i.industry]).map((x) => industryById(x).id))];
  const presets = ids.map(industryById);
  const { city, state } = splitPlace(i.near);
  const yearly = i.pay.min * (i.pay.period === "hour" ? 2080 : 1);
  return {
    ...DEFAULT_SETTINGS,
    roles: { families: roleFamiliesFor(ids, i.roles), excludeTerms: i.avoid.map((x) => x.toLowerCase()) },
    seniorityFit: { senior: 90, staff: 90, principal: 90, lead: 90, unknown: 85, mid: 85, manager: 70, director: 60, junior: 75 },
    priorityDomains: [],
    compensation: { reference: yearly || 0, floor: yearly || 0 },
    location: { acceptUsRemote: i.workTypes.includes("remote"), homeState: state, preferredPlaces: [city].filter(Boolean) },
    applicant: { ...DEFAULT_SETTINGS.applicant, location: i.near },
    budget: { ...DEFAULT_SETTINGS.budget, monthlyCapUsd: profileCapUsd() },
    track: {
      kind: "general",
      industry: ids[0],
      industries: ids,
      roles: i.roles,
      specifics: i.specifics,
      near: i.near,
      radiusMiles: i.radiusMiles,
      workTypes: i.workTypes,
      schedule: i.schedule,
      pay: i.pay,
      companyBoards: presets.some((p) => p.companyBoards),
    },
  };
}

/** Minimal profile when someone skips the resume (they can import one later in Settings). */
function blankProfile(i: OnboardingInput): MasterProfile {
  const empty = { id: "summary", text: "", sourceRef: "onboarding", status: "user_confirmed" as const };
  return {
    contact: { name: i.name, headline: i.roles[0] ?? "", website: "", email: i.email, phone: i.phone },
    summary: empty,
    employers: [],
    earlierLabel: "Earlier Experience",
    earlier: [],
    skills: [],
    recognition: [],
    education: [],
    additions: [],
    extractionWarnings: [],
  };
}

export async function createProfile(i: OnboardingInput): Promise<{ id: string }> {
  const name = i.name.trim();
  if (!name) throw new Error("A name is required.");
  if (!i.roles.length) throw new Error("Pick at least one role.");
  const pending = i.token ? loadPending(i.token) : null;
  const id = newProfileId(name);
  await createDatabase(id);
  const db = clientFor(id);

  const profile = pending?.profile ?? blankProfile(i);
  // What they confirmed in the wizard wins over what was read from the file.
  profile.contact = { ...profile.contact, name, email: i.email.trim(), phone: i.phone.trim() };
  const settings = settingsFromOnboarding(i);

  await db.profile.create({ data: { id: "master", data: JSON.stringify(profile), sourceFile: pending?.file ?? null, sourceHash: null } });
  await db.setting.create({ data: { key: "originalResume", value: JSON.stringify(profile) } });
  await db.setting.create({ data: { key: "app", value: JSON.stringify(settings) } });
  if (pending?.usage) {
    const u = pending.usage;
    await db.apiUsage.create({
      data: { feature: "resumeRead", model: u.model, costUsd: u.costUsd, inputTokens: u.usage.input_tokens, outputTokens: u.usage.output_tokens, cacheReadTokens: u.usage.cache_read_input_tokens ?? 0, webSearches: 0 },
    });
  }
  if (pending) {
    const from = path.join(PENDING, pending.token);
    fs.copyFileSync(path.join(from, `original.${pending.ext}`), path.join(profileDir(id), `original.${pending.ext}`));
    fs.chmodSync(path.join(profileDir(id), `original.${pending.ext}`), 0o444);
    fs.rmSync(from, { recursive: true, force: true });
  }
  // Tech-leaning fields also search the company job boards your original profile already verified.
  // (The hosted copy's base database has none, so testers there rely on Adzuna and links.)
  if (settings.track.companyBoards) {
    const boards = await clientFor(DEFAULT_PROFILE_ID).company.findMany({
      where: { atsProvider: { in: FEED_PROVIDERS }, atsBoardId: { not: null } },
      select: { name: true, website: true, careersUrl: true, tier: true, atsProvider: true, atsBoardId: true },
    });
    for (const b of boards) await db.company.create({ data: { ...b, verificationStatus: "unverified" } });
  }

  addProfileEntry({ id, name, headline: i.roles.slice(0, 2).join(" · "), createdAt: new Date().toISOString() });
  // Hosted: the browser keeps the profile in a cookie instead; nobody else is switched.
  if (!hostedMode()) setActiveProfile(id);
  return { id };
}
