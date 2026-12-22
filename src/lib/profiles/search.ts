/* What someone is looking for: checking what a form sends, saving it later on, and describing it in one line. */
import type { AppSettings, TrackPrefs } from "../settings";
import { industryById, maxRoles, roleFamiliesFor } from "./industries";
import { settingsFromOnboarding, type OnboardingInput } from "./create";
import { LEVEL_LABELS, PICKABLE_LEVELS } from "../roles";
import { isLimit } from "./limits";
import { payProblem, payText } from "./pay";
import { cleanRoles } from "./roles";

export type SearchInput = Omit<OnboardingInput, "token" | "name" | "email" | "phone"> & { industries: string[]; levels: string[]; years: number; limits: string[] };

const WORK = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" } as const;
const SCHEDULE = { full_time: "Full-time", part_time: "Part-time", contract: "Contract" } as const;

export function cleanSearch(b: Partial<SearchInput>): SearchInput {
  const clean = (xs: unknown) => (Array.isArray(xs) ? [...new Set(xs.map((x) => String(x).trim().slice(0, 80)).filter(Boolean))].slice(0, 30) : []);
  return {
    near: String(b.near ?? "").trim().slice(0, 80),
    industry: String(b.industry ?? "other"),
    industries: clean(b.industries).slice(0, 5),
    roles: clean(b.roles).slice(0, 8),
    levels: PICKABLE_LEVELS.filter((l) => clean(b.levels).includes(l)),
    specifics: clean(b.specifics),
    avoid: clean(b.avoid),
    workTypes: clean(b.workTypes).filter((x): x is TrackPrefs["workTypes"][number] => x in WORK),
    schedule: clean(b.schedule).filter((x): x is TrackPrefs["schedule"][number] => x in SCHEDULE),
    radiusMiles: Math.min(100, Math.max(5, Number(b.radiusMiles) || 25)),
    years: Math.min(60, Math.max(0, Math.round(Number(b.years)) || 0)),
    limits: clean(b.limits).filter(isLimit),
    pay: { min: Math.max(0, Number(b.pay?.min) || 0), max: Math.max(0, Number(b.pay?.max) || 0), period: b.pay?.period === "hour" ? "hour" : "year" },
  };
}

/** The first thing that still needs an answer, or undefined. */
export function searchProblem(i: SearchInput): string | undefined {
  if (!i.industries.length) return "Pick at least one field.";
  if (!i.roles.length) return "Pick at least one role.";
  if (i.roles.length > maxRoles(i.industries.length)) return `Pick up to ${maxRoles(i.industries.length)} roles.`;
  if (!i.near) return "Enter a city and state, or a ZIP code.";
  if (!i.workTypes.length) return "Pick at least one work type.";
  if (!i.schedule.length) return "Pick at least one schedule.";
  return payProblem(i.pay);
}

/** New choices on top of the saved settings. Anything fine-tuned in Settings stays, unless its answer changed here. */
export function applySearch(s: AppSettings, i: SearchInput): AppSettings {
  const fresh = settingsFromOnboarding({ ...i, name: "", email: "", phone: "" });
  const families = roleFamiliesFor(i.industries, cleanRoles(i.roles)).map((f) => {
    const old = s.roles.families.find((x) => x.label === f.label);
    return old && old.terms.length > 1 ? { ...old, id: f.id } : f;
  });
  const samePay = s.track.pay.min === i.pay.min && (s.track.pay.max ?? 0) === (i.pay.max ?? 0) && s.track.pay.period === i.pay.period;
  return {
    ...s,
    roles: { ...fresh.roles, families },
    compensation: samePay ? s.compensation : fresh.compensation,
    location: { ...(s.track.near === i.near ? s.location : fresh.location), acceptUsRemote: i.workTypes.includes("remote") },
    track: fresh.track,
  };
}

const list = (xs: string[], max = 3) => (xs.length > max ? `${xs.slice(0, max).join(", ")} and ${xs.length - max} more` : xs.join(", "));

/** One line for the home page. */
export function searchSummary(s: AppSettings): { roles: string; details: string } {
  if (s.track.kind !== "general") {
    const places = [s.location.acceptUsRemote ? "US remote" : "", ...s.location.preferredPlaces].filter(Boolean);
    return { roles: list(s.roles.families.map((f) => f.label)), details: list(places) };
  }
  const t = s.track;
  return {
    roles: list(t.roles),
    details: [
      PICKABLE_LEVELS.filter((l) => t.levels?.includes(l)).map((l) => LEVEL_LABELS[l]).join(", "),
      t.near ? `Within ${t.radiusMiles} miles of ${t.near}` : "",
      t.workTypes.map((w) => WORK[w]).join(", "),
      t.schedule.map((x) => SCHEDULE[x]).join(", "),
      payText(t.pay),
    ].filter(Boolean).join(" · "),
  };
}

export const industriesOf = (t: TrackPrefs) => (t.industries?.length ? t.industries : [t.industry]).map((id) => industryById(id).id);
