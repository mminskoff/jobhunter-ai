/* What Bounce sends to the browser: a short answer, and maybe something to show in the canvas. */
import type { ApplicationStatus, RemoteType } from "../types";

export interface JobCard {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remoteType: RemoteType;
  salaryMin: number | null;
  salaryMax: number | null;
  payPeriod: string | null;
  currency: string | null;
  score: number | null;
  /** Other posts of the same job, such as "Also in Chicago, IL". */
  also?: string;
  /** Things the posting asks for that their resume shows. */
  have: string[];
}
export interface JobFull extends JobCard {
  /** Asked for, but not found on their resume. */
  missing: string[];
  /** The posting doesn't say. */
  unknown: string[];
  status: string | null;
}
export interface TodayItem { kind: "call" | "followup" | "ready" | "match"; title: string; note: string; jobId: string | null; status?: string }
export interface AppRow { jobId: string; title: string; company: string; status: ApplicationStatus | string; note: string; due: boolean }

export type CanvasView =
  | { kind: "today"; items: TodayItem[] }
  | { kind: "matches"; title: string; jobs: JobCard[] }
  | { kind: "applications"; stages: { stage: string; items: AppRow[] }[] }
  | { kind: "job"; job: JobFull };

/** Free look-ups the buttons use. No AI. */
export type Action = "today" | "matches" | "applications" | "job";
/** Something Bounce can offer to do. It happens only after the person presses the button. */
export type Change =
  | { do: "stage"; jobId: string; stage: string }
  | { do: "note"; jobId: string; text: string }
  | { do: "prep"; jobId: string }
  | { do: "resume"; jobId: string }
  | { do: "filter"; filter: { q?: string; remote?: string; location?: string; minPay?: number; minScore?: number; sort?: string } };
export interface Suggestion { change: Change; title: string; detail: string; /** The exact note to be saved. */ quote?: string; cost?: string; yes: string; /** Just opens a page. */ href?: string }
export type Undo = { undo: "stage"; jobId: string; historyId: string; appliedAt: string | null } | { undo: "note"; jobId: string; text: string };
export interface Done { text: string; from?: string; undo?: Undo; link?: { href: string; label: string } }

export interface Reply { text: string; canvas?: CanvasView; next: Action[]; suggestions?: Suggestion[] }
export interface Turn { from: "you" | "bounce"; text: string }

export const ACTION_LABELS: Record<Exclude<Action, "job">, string> = {
  today: "What should I do today?",
  matches: "Show my best matches",
  applications: "Where do my applications stand?",
};
export const STARTERS: Exclude<Action, "job">[] = ["today", "matches", "applications"];

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export function canvasTitle(v: CanvasView): string {
  return { today: "Your plan for today", matches: v.kind === "matches" ? v.title : "", applications: "Your applications", job: v.kind === "job" ? v.job.title : "" }[v.kind];
}
export function canvasNote(v: CanvasView): string {
  if (v.kind === "today") return `${count(v.items.length, "thing")} to do`;
  if (v.kind === "matches") return count(v.jobs.length, "job");
  if (v.kind === "applications") return count(v.stages.reduce((n, s) => n + s.items.length, 0), "application");
  return v.job.company;
}

/** What's in the canvas, in words, so "the first one" makes sense to the AI. */
export function describeCanvas(v: CanvasView): string {
  const line = (x: { id: string | null; title: string; company?: string }, i: number) => `${i + 1}. ${x.title}${x.company ? ` at ${x.company}` : ""}${x.id ? ` (id ${x.id})` : ""}`;
  const items =
    v.kind === "matches" ? v.jobs.map(line)
    : v.kind === "job" ? [line(v.job, 0)]
    : v.kind === "today" ? v.items.map((t, i) => line({ id: t.jobId, title: `${t.title}. ${t.note}` }, i))
    : v.stages.flatMap((s) => s.items).slice(0, 25).map((a, i) => `${line({ id: a.jobId, title: a.title, company: a.company }, i)}, ${a.status}`);
  return [canvasTitle(v), ...items].join("\n").slice(0, 2900);
}
