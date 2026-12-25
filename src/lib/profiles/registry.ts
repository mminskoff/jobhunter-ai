/* Profiles: each person who uses JobHunter on this Mac gets their own database, so jobs, resumes,
   applications and settings never mix. The first profile ("default") is the original database. */
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { SESSION_COOKIE, findSession, type AccountSession } from "../accounts/sessions";

export interface ProfileEntry {
  id: string;
  name: string;
  /** Short line under the name, e.g. "Automotive Technician". */
  headline?: string;
  createdAt: string;
  /** The login that owns this profile. Once set, only that login opens it. */
  userId?: string;
  /** Signed up, but hasn't confirmed the email yet. The browser that made the profile still opens it. */
  pendingUserId?: string;
}

interface RegistryFile {
  active: string;
  profiles: ProfileEntry[];
}

export const DEFAULT_PROFILE_ID = "default";

const STORAGE = path.join(process.cwd(), "storage");

/** One registry per base database, so the practice and test copies never share profiles with the real app. */
function baseDbName(): string {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  return path.basename(url.replace(/^file:/, "")).replace(/\.db$/, "") || "dev";
}

/** Shared limits for the hosted copy; one file per base database, like the registry. */
export const limitsFile = () => path.join(STORAGE, "profiles", `${baseDbName()}-limits.json`);

/** Who is logged in on the hosted copy. */
export const sessionsFile = () => path.join(STORAGE, "profiles", `${baseDbName()}-sessions.json`);

function registryPath(): string {
  return path.join(STORAGE, "profiles", `${baseDbName()}.json`);
}

/** Folder holding a non-default profile's database and files. */
export function profileDir(id: string): string {
  return path.join(STORAGE, "profiles", baseDbName(), id);
}

export function profileDbFile(id: string): string {
  return path.join(profileDir(id), "app.db");
}

/** Tests always use the base database. */
const disabled = () => Boolean(process.env.VITEST) || process.env.NODE_ENV === "test";

const g = globalThis as unknown as { __jobhunterRegistry?: RegistryFile };

function read(): RegistryFile {
  if (g.__jobhunterRegistry) return g.__jobhunterRegistry;
  let reg: RegistryFile = { active: DEFAULT_PROFILE_ID, profiles: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(registryPath(), "utf8")) as RegistryFile;
    if (parsed && Array.isArray(parsed.profiles)) reg = { active: parsed.active || DEFAULT_PROFILE_ID, profiles: parsed.profiles };
  } catch {
    /* no registry yet: only the default profile exists */
  }
  // A profile whose database was removed can't be active.
  if (reg.active !== DEFAULT_PROFILE_ID && !fs.existsSync(profileDbFile(reg.active))) reg.active = DEFAULT_PROFILE_ID;
  g.__jobhunterRegistry = reg;
  return reg;
}

function write(reg: RegistryFile) {
  fs.mkdirSync(path.dirname(registryPath()), { recursive: true });
  fs.writeFileSync(registryPath(), JSON.stringify(reg, null, 2));
  g.__jobhunterRegistry = reg;
}

/** Hosted for testers: each browser has its own profile (a cookie), and nobody can switch to anyone else's. */
export const hostedMode = () => process.env.JOBHUNTER_HOSTED === "1";
export const PROFILE_COOKIE = "jh_profile";

/** Pins a profile for work that runs outside a request (background refreshes, the daily timer). */
export const profileContext = new AsyncLocalStorage<string>();

/** Which profile a browser may open: the login's own one, or the one this browser made without a login. */
export function pickProfile(profiles: ProfileEntry[], session: Pick<AccountSession, "userId"> | null, guestId: string | undefined | null): string | null {
  if (session) return profiles.find((p) => p.userId === session.userId)?.id ?? null;
  return profiles.find((p) => p.id === guestId && !p.userId)?.id ?? null;
}

export function profileForCookies(get: (name: string) => string | undefined): string | null {
  return pickProfile(read().profiles, findSession(sessionsFile(), get(SESSION_COOKIE)), get(PROFILE_COOKIE));
}

/** What a login opens: its own profile, else the one waiting for its email, else the one this browser made
    (`guestId`), as long as nobody owns that one and it isn't waiting for someone else's email. */
export function profileForLogin(profiles: ProfileEntry[], userId: string, guestId?: string): ProfileEntry | undefined {
  return profiles.find((p) => p.userId === userId)
    ?? profiles.find((p) => p.pendingUserId === userId && !p.userId)
    ?? profiles.find((p) => p.id === guestId && !p.userId && !p.pendingUserId);
}

/** The profile this login owns. One that nobody owned yet becomes theirs now. */
export function claimProfile(userId: string, guestId?: string): string | null {
  const found = profileForLogin(read().profiles, userId, guestId);
  if (!found) return null;
  if (found.userId !== userId) updateProfileEntry(found.id, { userId, pendingUserId: undefined });
  return found.id;
}

/** The profile for code that can't wait (local app only; hosted code uses currentProfileId). */
export function activeProfileId(): string {
  if (disabled()) return DEFAULT_PROFILE_ID;
  return profileContext.getStore() ?? read().active;
}

/** The profile this request or task works on. Hosted: from the browser's cookie. */
export async function currentProfileId(): Promise<string> {
  if (disabled()) return DEFAULT_PROFILE_ID;
  const pinned = profileContext.getStore();
  if (pinned) return pinned;
  if (!hostedMode()) return read().active;
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    return profileForCookies((name) => jar.get(name)?.value) ?? DEFAULT_PROFILE_ID;
  } catch {
    return DEFAULT_PROFILE_ID;
  }
}

/** The login this browser is using, if any. */
export async function currentAccount(): Promise<AccountSession | null> {
  if (disabled() || !hostedMode()) return null;
  try {
    const { cookies } = await import("next/headers");
    return findSession(sessionsFile(), (await cookies()).get(SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

export function isDefaultProfile(): boolean {
  return activeProfileId() === DEFAULT_PROFILE_ID;
}

export async function isDefault(): Promise<boolean> {
  return (await currentProfileId()) === DEFAULT_PROFILE_ID;
}

/** Every profile id, original first. */
export function allProfileIds(): string[] {
  return disabled() ? [DEFAULT_PROFILE_ID] : [DEFAULT_PROFILE_ID, ...read().profiles.map((p) => p.id).filter((id) => id !== DEFAULT_PROFILE_ID)];
}

/** Profiles other than the default one (the default's name comes from its resume). */
export function otherProfiles(): ProfileEntry[] {
  return disabled() ? [] : read().profiles.filter((p) => p.id !== DEFAULT_PROFILE_ID);
}

export function defaultEntry(): ProfileEntry | undefined {
  return disabled() ? undefined : read().profiles.find((p) => p.id === DEFAULT_PROFILE_ID);
}

export function setActiveProfile(id: string) {
  const reg = read();
  if (id !== DEFAULT_PROFILE_ID && !reg.profiles.some((p) => p.id === id)) throw new Error("No such profile.");
  write({ ...reg, active: id });
}

export function addProfileEntry(entry: ProfileEntry) {
  const reg = read();
  write({ ...reg, profiles: [...reg.profiles.filter((p) => p.id !== entry.id), entry] });
}

export function updateProfileEntry(id: string, patch: Partial<Omit<ProfileEntry, "id">>) {
  const reg = read();
  const existing = reg.profiles.find((p) => p.id === id) ?? { id, name: "", createdAt: new Date().toISOString() };
  write({ ...reg, profiles: [...reg.profiles.filter((p) => p.id !== id), { ...existing, ...patch }] });
}

/** Remove a profile from the list; its folder is moved to storage/archive, never deleted. */
export function archiveProfile(id: string) {
  if (id === DEFAULT_PROFILE_ID) throw new Error("The original profile can't be removed.");
  const reg = read();
  const dir = profileDir(id);
  if (fs.existsSync(dir)) {
    const dest = path.join(STORAGE, "archive", "profiles", `${id}-${Date.now()}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(dir, dest);
  }
  write({ active: reg.active === id ? DEFAULT_PROFILE_ID : reg.active, profiles: reg.profiles.filter((p) => p.id !== id) });
}

/** Takes a profile off the list so nobody can open it. Its files are deleted by eraseProfile. */
export function forgetProfile(id: string) {
  if (id === DEFAULT_PROFILE_ID) throw new Error("The original profile can't be removed.");
  const reg = read();
  write({ active: reg.active === id ? DEFAULT_PROFILE_ID : reg.active, profiles: reg.profiles.filter((p) => p.id !== id) });
}

/** Hosted ids double as the browser's key to the profile, so they're long and random. */
export function newProfileId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "profile";
  const rand = hostedMode() ? crypto.randomBytes(12).toString("hex") : crypto.randomBytes(3).toString("hex");
  return `${slug}-${rand}`;
}
