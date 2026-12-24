import { prisma } from "./db";
import { DEFAULT_ROLE_CONFIG, type RoleConfig } from "./roles";
import type { MatchWeights } from "./types";

export interface LocationPrefs {
  acceptUsRemote: boolean;
  homeState: string; // used to check remote eligibility statements
  preferredPlaces: string[]; // matched against job location text
}

/** Extra details used only to pre-fill application forms (name, email, phone, website come from the resume). */
export interface ApplicantPrefs {
  linkedin: string;
  github: string;
  location: string; // e.g. "Montclair, NJ"
  currentCompany: string;
  /** Street address and ZIP, for forms (like Workday) that require a mailing address. Optional. */
  address?: string;
  postalCode?: string;
  /** Voluntary self-identification answers (EEO). Blank = Fill leaves that question for you. */
  selfId: SelfIdAnswers;
}

export interface SelfIdAnswers {
  gender: "" | "male" | "female" | "nonbinary" | "decline";
  race: "" | "white" | "black" | "asian" | "hispanic" | "native" | "pacific" | "two" | "decline";
  hispanic: "" | "no" | "yes" | "decline";
  veteran: "" | "not" | "protected" | "decline";
  disability: "" | "no" | "yes" | "decline";
}

export interface CompensationPrefs {
  reference: number; // previous total comp — a reference point, never a hard filter
  floor: number; // below this the comp score is low (but the job is not rejected)
}

export interface AppSettings {
  weights: MatchWeights;
  roles: RoleConfig;
  /** 0–100 fit per seniority level. Senior/Staff/Principal/Lead IC are preferred; people-management is deprioritized. */
  seniorityFit: Record<string, number>;
  /** Domains to prioritize; matched against job text. */
  priorityDomains: string[];
  compensation: CompensationPrefs;
  location: LocationPrefs;
  /** Hide jobs whose title isn't in any role family (they're still stored). */
  targetRolesOnly: boolean;
  applicant: ApplicantPrefs;
  /** Paid API guardrails: a monthly cap (0 = no cap) and per-feature pause switches. */
  budget: BudgetPrefs;
  /** Refresh all company feeds about once a day while the app is running. */
  autoRefresh: boolean;
  /** Short animations and encouragement when an application moves forward. */
  celebrations: boolean;
  track: TrackPrefs;
}

/** What this profile is looking for. "design" is the original, tuned design-systems matcher; "general" works for any role. */
export interface TrackPrefs {
  kind: "design" | "general";
  /** The first field picked (kept for older code); `industries` has them all. */
  industry: string;
  industries: string[];
  /** Roles picked in onboarding (also stored as role families). */
  roles: string[];
  /** Levels they want (senior, principal…). Empty means any. */
  levels: string[];
  /** Certifications, tools or skills to look for in postings. */
  specifics: string[];
  /** City or ZIP to search near, and how far (for job-search services like Adzuna). */
  near: string;
  radiusMiles: number;
  workTypes: ("onsite" | "hybrid" | "remote")[];
  schedule: ("full_time" | "part_time" | "contract")[];
  /** Lowest they'd take, and what they're hoping for. */
  pay: { min: number; max?: number; period: "hour" | "year" };
  /** Years of experience they gave. 0 = go by the resume. */
  years: number;
  /** Requirements they can't or won't meet (ids from profiles/limits). */
  limits: string[];
}

export interface BudgetPrefs {
  monthlyCapUsd: number;
  paused: { tailor: boolean; judge: boolean; interviewPrep: boolean; coverLetter: boolean; emailTriage: boolean; casePicks: boolean; resumeRead: boolean; bounce: boolean; practice: boolean };
}

export const DEFAULT_SETTINGS: AppSettings = {
  weights: { role: 25, skills: 30, seniority: 15, domain: 15, compensation: 10, location: 5 },
  roles: DEFAULT_ROLE_CONFIG,
  seniorityFit: { senior: 100, staff: 100, principal: 95, lead: 95, unknown: 70, mid: 45, manager: 50, director: 35, vp: 35, executive: 35, junior: 10, intern: 10 },
  priorityDomains: ["enterprise", "saas", "ai agents", "design systems", "complex workflows", "developer tools", "e-commerce"],
  compensation: { reference: 250000, floor: 160000 },
  location: {
    acceptUsRemote: true,
    homeState: "NJ",
    preferredPlaces: ["New York", "NYC", "Brooklyn", "Manhattan", "New Jersey", "NJ", "Jersey City", "Hoboken", "Newark", "Princeton"],
  },
  targetRolesOnly: true,
  applicant: { linkedin: "", github: "", location: "", currentCompany: "", address: "", postalCode: "", selfId: { gender: "", race: "", hispanic: "", veteran: "", disability: "" } },
  autoRefresh: true,
  celebrations: true,
  track: { kind: "design", industry: "design", industries: [], roles: [], levels: [], specifics: [], near: "", radiusMiles: 25, workTypes: [], schedule: [], pay: { min: 0, period: "year" }, years: 0, limits: [] },
  budget: { monthlyCapUsd: 25, paused: { tailor: false, judge: false, interviewPrep: false, coverLetter: false, emailTriage: false, casePicks: false, resumeRead: false, bounce: false, practice: false } },
};

function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== "object" || Array.isArray(base)) return (over as T) ?? base;
  const out = { ...(base as object) } as Record<string, unknown>;
  for (const [k, v] of Object.entries(over as object)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) ? merge(b, v) : v;
  }
  return out as T;
}

/** Hosted testers can't raise their own AI cap above JOBHUNTER_PROFILE_CAP_USD, whatever is saved. */
function enforceHostedCap(s: AppSettings): AppSettings {
  if (process.env.JOBHUNTER_HOSTED !== "1") return s;
  const max = Number(process.env.JOBHUNTER_PROFILE_CAP_USD ?? 2);
  const cap = s.budget.monthlyCapUsd > 0 ? Math.min(s.budget.monthlyCapUsd, max) : max;
  return { ...s, budget: { ...s.budget, monthlyCapUsd: cap } };
}

export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "app" } });
  if (!row) return enforceHostedCap(DEFAULT_SETTINGS);
  try {
    return enforceHostedCap(merge(DEFAULT_SETTINGS, JSON.parse(row.value)));
  } catch {
    return enforceHostedCap(DEFAULT_SETTINGS);
  }
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await prisma.setting.upsert({ where: { key: "app" }, create: { key: "app", value: JSON.stringify(s) }, update: { value: JSON.stringify(s) } });
}

export function llmConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
}
