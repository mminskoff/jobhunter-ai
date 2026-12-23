/* Limits shared by everyone on the hosted copy, so an open link can't run up the owner's bill.
   Kept in one small file next to the profiles (on the volume), so they survive restarts. Off for local use. */
import fs from "node:fs";
import path from "node:path";
import { hostedMode, limitsFile } from "./profiles/registry";

interface Ledger {
  month: string;
  usd: number;
  day: string;
  signups: number;
}

/** Most paid AI calls started in one minute, by everyone. Keeps a burst from slipping past the monthly total. */
const CALLS_PER_MINUTE = 20;
/** Most resume uploads in one hour, by everyone. */
const UPLOADS_PER_HOUR = 60;

const limit = (name: string, fallback: number) => {
  const raw = process.env[name];
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= 0 ? n : fallback;
};
export const totalCapUsd = () => limit("JOBHUNTER_TOTAL_CAP_USD", 20);
export const signupsPerDay = () => limit("JOBHUNTER_SIGNUPS_PER_DAY", 25);

function read(now: Date): Ledger {
  const month = now.toISOString().slice(0, 7);
  const day = now.toISOString().slice(0, 10);
  let saved: Partial<Ledger> = {};
  if (fs.existsSync(limitsFile())) saved = JSON.parse(fs.readFileSync(limitsFile(), "utf8")) as Partial<Ledger>;
  return {
    month,
    usd: saved.month === month ? saved.usd ?? 0 : 0,
    day,
    signups: saved.day === day ? saved.signups ?? 0 : 0,
  };
}

function write(l: Ledger) {
  fs.mkdirSync(path.dirname(limitsFile()), { recursive: true });
  const tmp = `${limitsFile()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(l));
  fs.renameSync(tmp, limitsFile());
}

const recent: Record<string, number[]> = {};
function underRate(key: string, max: number, windowMs: number, now: number): boolean {
  recent[key] = (recent[key] ?? []).filter((t) => now - t < windowMs);
  if (recent[key].length >= max) return false;
  recent[key].push(now);
  return true;
}

/** Slows down password guessing and email flooding. Counts per email address and for everyone together. */
export function claimLoginTry(action: string, email: string, now = Date.now()) {
  // Forget old addresses, so a flood of made-up ones can't fill the memory.
  for (const k of Object.keys(recent)) if (k.startsWith("login:") && !recent[k].some((t) => now - t < 900_000)) delete recent[k];
  if (!underRate(`login:${action}:${email}`, 8, 900_000, now) || !underRate(`login:${action}`, 200, 900_000, now)) throw new Error("Too many tries. Wait 15 minutes, then try again.");
}

/** Why a paid AI call can't start right now, or null when it can. */
export function totalAiBlock(now = new Date()): string | null {
  if (!hostedMode()) return null;
  if (read(now).usd >= totalCapUsd()) return "The AI features have reached this month's shared limit. Everything else still works.";
  if (!underRate("ai", CALLS_PER_MINUTE, 60_000, now.getTime())) return "The AI features are busy. Try again in a minute.";
  return null;
}

export function addTotalSpend(usd: number, now = new Date()) {
  if (!hostedMode()) return;
  const l = read(now);
  write({ ...l, usd: l.usd + usd });
}

/** Counts one new profile, or throws when today's limit is reached. */
export function claimSignup(now = new Date()) {
  if (!hostedMode()) return;
  const l = read(now);
  if (l.signups >= signupsPerDay()) throw new Error("Sprung Back has reached today's limit for new profiles. Please try again tomorrow.");
  write({ ...l, signups: l.signups + 1 });
}

export function claimUpload(now = new Date()) {
  if (hostedMode() && !underRate("upload", UPLOADS_PER_HOUR, 3600_000, now.getTime())) throw new Error("A lot of resumes are being uploaded right now. Please try again in an hour.");
}
