/* Who is logged in. The browser holds a random key; only its hash is saved here, next to the profiles,
   so a copy of this file can't be used to log in. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const SESSION_COOKIE = "jh_session";
export const SESSION_DAYS = 60;

export interface AccountSession { userId: string; email: string; expiresAt: number }
type Store = Record<string, AccountSession>;

const g = globalThis as unknown as { __accountSessions?: { file: string; data: Store } };
const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

function read(file: string): Store {
  if (g.__accountSessions?.file === file) return g.__accountSessions.data;
  let data: Store = {};
  try { data = JSON.parse(fs.readFileSync(file, "utf8")) as Store; } catch { /* nobody has logged in yet */ }
  g.__accountSessions = { file, data };
  return data;
}

function write(file: string, data: Store) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
  g.__accountSessions = { file, data };
}

export function startSession(file: string, user: { id: string; email: string }, now = Date.now()): string {
  const token = crypto.randomBytes(32).toString("base64url");
  const live = Object.fromEntries(Object.entries(read(file)).filter(([, s]) => s.expiresAt > now));
  write(file, { ...live, [hash(token)]: { userId: user.id, email: user.email, expiresAt: now + SESSION_DAYS * 86_400_000 } });
  return token;
}

export function findSession(file: string, token: string | undefined | null, now = Date.now()): AccountSession | null {
  if (!token) return null;
  const data = read(file);
  const k = hash(token);
  const s = Object.hasOwn(data, k) ? data[k] : null;
  return s && s.expiresAt > now ? s : null;
}

export function endSession(file: string, token: string | undefined | null) {
  if (!token) return;
  const { [hash(token)]: gone, ...rest } = read(file);
  if (gone) write(file, rest);
}

/** After a password change, every browser has to log in again. */
export function endAllSessions(file: string, userId: string) {
  write(file, Object.fromEntries(Object.entries(read(file)).filter(([, s]) => s.userId !== userId)));
}
