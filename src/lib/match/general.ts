/* Matching for any kind of job (non-design profiles). Same idea as the design matcher: explainable,
   deterministic, unknowns excluded rather than counted against the job. */
import { limitsHit } from "../profiles/limits";
import type { AppSettings } from "../settings";
import { classifyRole, detectSeniority, familyLabel, normalizeTitle } from "../roles";
import type { MasterProfile, MatchComponent, MatchResult } from "../types";
import type { ScoreInput } from "./score";
import { milesAway } from "../geo";

export const GENERAL_WEIGHTS = { role: 30, skills: 25, seniority: 10, domain: 10, compensation: 15, location: 10 };

const GENERIC_WORDS = new Set(["senior", "junior", "lead", "staff", "principal", "head", "chief", "assistant", "associate", "specialist", "i", "ii", "iii", "iv", "and", "of", "the", "a", "level", "entry"]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (text: string, term: string) => new RegExp(`(^|[^a-z0-9])${escape(term.toLowerCase())}([^a-z0-9]|$)`).test(text);

/** Skill and certification items from the resume's skill groups (split on commas and semicolons). */
export function resumeSkillTerms(profile: MasterProfile | null): string[] {
  if (!profile) return [];
  const items = profile.skills.flatMap((g) => g.fact.text.replace(/\*\*/g, "").split(/[,;·•|]/));
  return [...new Set(items.map((x) => x.replace(/\(.*?\)/g, "").trim()).filter((x) => x.length >= 2 && x.length <= 40))].slice(0, 60);
}

/** Rough years of experience: from the earliest year on the resume's jobs to now. */
export function resumeYears(profile: MasterProfile | null, now = new Date()): number | null {
  if (!profile) return null;
  const text = [...profile.employers.map((e) => `${e.dates} ${e.roles.map((r) => r.dates ?? "").join(" ")}`), ...profile.earlier.map((e) => e.dates)].join(" ");
  const years = [...text.matchAll(/\b(19[5-9]\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
  return years.length ? Math.max(0, now.getFullYear() - Math.min(...years)) : null;
}

function money(n: number, period: "hour" | "year") {
  return period === "hour" ? `$${n.toFixed(n % 1 ? 2 : 0)}/hr` : `$${Math.round(n / 1000)}K/yr`;
}

function payComponent(j: ScoreInput, s: AppSettings): { score: number | null; detail: string; unknown?: string } {
  if (!j.salaryMax && !j.salaryMin) return { score: null, detail: "Pay not listed (unknown) — not counted against the job.", unknown: "Pay" };
  const want = s.track.pay;
  const toYear = (n: number, p: string | null | undefined) => n * (p === "hour" ? 2080 : p === "month" ? 12 : 1);
  const max = toYear(j.salaryMax ?? j.salaryMin ?? 0, j.payPeriod);
  const min = toYear(j.salaryMin ?? j.salaryMax ?? 0, j.payPeriod);
  const shown = j.payPeriod === "hour" ? `${money(j.salaryMin ?? j.salaryMax ?? 0, "hour")}–${money(j.salaryMax ?? j.salaryMin ?? 0, "hour")}` : `${money(min, "year")}–${money(max, "year")}`;
  if (!want.min && !want.max) return { score: 75, detail: `Pays ${shown}. You haven't set a range.` };
  const floor = toYear(want.min, want.period);
  if (want.max) {
    const hope = toYear(want.max, want.period);
    if (max >= hope) return { score: 100, detail: `Pays ${shown}, reaching the ${money(want.max, want.period)} you're hoping for.` };
    if (max >= floor) return { score: Math.round(75 + (20 * (max - floor)) / Math.max(1, hope - floor)), detail: `Pays ${shown}, within your range but under the ${money(want.max, want.period)} you're hoping for.` };
  }
  if (max >= floor * 1.15) return { score: 100, detail: `Pays ${shown}, above your ${money(want.min, want.period)} minimum.` };
  if (max >= floor) return { score: 85, detail: `Pays ${shown}, meets your ${money(want.min, want.period)} minimum.` };
  return { score: Math.max(10, Math.round((70 * max) / floor) - 10), detail: `Pays ${shown}, below your ${money(want.min, want.period)} minimum.` };
}

function workTypeComponent(j: ScoreInput, s: AppSettings, text: string): { score: number | null; detail: string } {
  const notes: string[] = [];
  let score: number | null = null;
  const wanted = s.track.workTypes;
  if (wanted.length && j.remoteType && j.remoteType !== "unknown") {
    const ok = wanted.includes(j.remoteType as "onsite" | "hybrid" | "remote");
    score = ok ? 100 : 30;
    notes.push(ok ? `${j.remoteType} work, as you want` : `${j.remoteType} work (you picked ${wanted.join(" or ")})`);
  }
  const sched = /\bpart[- ]time\b/.test(text) ? "part_time" : /\bfull[- ]time\b/.test(text) ? "full_time" : /\b(contract|temporary|temp)\b/.test(text) ? "contract" : null;
  if (s.track.schedule.length && sched) {
    const ok = s.track.schedule.includes(sched);
    score = Math.min(score ?? 100, ok ? 100 : 35);
    notes.push(`${sched.replace("_", "-")}${ok ? "" : " (not what you picked)"}`);
  }
  return score === null ? { score: null, detail: "Work type and schedule not stated (unknown)." } : { score, detail: `${notes.join("; ")}.` };
}

function locationComponentGeneral(j: ScoreInput, s: AppSettings): { score: number | null; detail: string; unknown?: string } {
  const loc = (j.location ?? "").trim();
  // Search services return jobs within the radius you picked, so they're nearby by construction.
  if (j.source === "adzuna") return { score: 100, detail: `Within about ${s.track.radiusMiles} miles of ${s.track.near || "your area"}${loc ? ` (${loc})` : ""}.` };
  if (j.remoteType === "remote" || /remote/i.test(loc)) {
    return s.track.workTypes.includes("remote") || s.location.acceptUsRemote
      ? { score: 90, detail: `Remote${loc ? ` (${loc})` : ""}.` }
      : { score: 30, detail: "Remote, but you didn't pick remote work." };
  }
  if (!loc) return { score: null, detail: "Location not listed (unknown).", unknown: "Location" };
  const places = s.location.preferredPlaces.filter(Boolean);
  if (places.some((p) => new RegExp(`\\b${escape(p)}\\b`, "i").test(loc))) return { score: 100, detail: `In your area (${loc}).` };
  const miles = milesAway(s.track.near, loc);
  if (miles !== null && miles <= s.track.radiusMiles) return { score: 100, detail: `About ${miles} miles from ${s.track.near} (${loc}).` };
  return { score: 15, detail: miles === null ? `Outside your area (${loc}).` : `About ${miles} miles from ${s.track.near}, outside your ${s.track.radiusMiles}-mile range (${loc}).` };
}

export function scoreGeneral(j: ScoreInput, profile: MasterProfile | null, s: AppSettings): MatchResult {
  const w = GENERAL_WEIGHTS;
  const fam = classifyRole(j.title, s.roles);
  const text = `${j.title}\n${j.description}\n${[...(j.requirements ?? []), ...(j.preferred ?? [])].join("\n")}`.toLowerCase();
  const unknowns: string[] = [];
  const matching: string[] = [];
  const missing: string[] = [];

  // Role: the title names one of your roles, or shares its key word ("mechanic", "nurse").
  let roleScore = 10;
  let roleDetail = "Title isn't one of the roles you picked.";
  if (fam) {
    roleScore = 100;
    roleDetail = `Title matches a role you picked: ${familyLabel(fam, s.roles)}.`;
  } else {
    const title = ` ${normalizeTitle(j.title)} `;
    const keyWords = [...new Set(s.roles.families.flatMap((f) => f.terms).flatMap((t) => normalizeTitle(t).split(" ")).filter((x) => x.length > 2 && !GENERIC_WORDS.has(x)))];
    const shared = keyWords.find((k) => title.includes(` ${k} `) || title.includes(` ${k}s `));
    if (shared) {
      roleScore = 60;
      roleDetail = `Related title (mentions "${shared}").`;
    }
  }

  // Skills: certifications and specifics you asked for, plus skills from your resume.
  const specifics = s.track.specifics.filter(Boolean);
  const skills = resumeSkillTerms(profile).filter((x) => !specifics.some((y) => y.toLowerCase() === x.toLowerCase()));
  const specHits = specifics.filter((t) => mentions(text, t));
  const skillHits = skills.filter((t) => mentions(text, t));
  let skillsScore: number | null;
  let skillsDetail: string;
  if (!specifics.length && !skills.length) {
    skillsScore = null;
    skillsDetail = "No skills on file to compare (add them in your profile).";
    unknowns.push("Skills");
  } else if (j.description.length < 300 && !specHits.length && !skillHits.length) {
    skillsScore = null;
    skillsDetail = "Posting is too short to compare skills (open it for the full description).";
    unknowns.push("Skills");
  } else {
    skillsScore = Math.min(100, 50 + specHits.length * 15 + skillHits.length * 8);
    skillsDetail = specHits.length || skillHits.length ? `Mentions ${[...specHits, ...skillHits].slice(0, 6).join(", ")}.` : "Doesn't mention your listed skills.";
    if (specHits.length) matching.push(`What you asked for: ${specHits.join(", ")}`);
    if (skillHits.length) matching.push(...skillHits.slice(0, 8));
  }

  // Experience: years asked for vs. years on the resume.
  const asked = [...text.matchAll(/(\d{1,2})\+?\s*(?:or more\s*)?years/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 30);
  const need = asked.length ? Math.max(...asked) : null;
  const told = s.track.years || 0;
  const have = told || resumeYears(profile);
  const source = told ? "you have" : "your resume shows";
  const level = detectSeniority(j.title);
  let tooJunior = false;
  let expScore: number | null = null;
  let expDetail = "Experience asked for isn't stated (unknown).";
  if (need !== null && have !== null) {
    // Far fewer years than they have, in a title that isn't senior: likely a step down.
    tooJunior = ["unknown", "mid", "junior", "intern"].includes(level) && need * 2 <= have && have - need >= 5;
    expScore = tooJunior ? 40 : have >= need ? 100 : have + 2 >= need ? 70 : 35;
    expDetail = tooJunior ? `Asks for ${need}+ years; ${source} about ${have}, so this may be a step down.` : `Asks for ${need}+ years; ${source} about ${have}.`;
    if (have < need) missing.push(`${need}+ years asked (${source} about ${have})`);
  } else if (need !== null) expDetail = `Asks for ${need}+ years.`;
  if (expScore === null) unknowns.push("Experience");

  const work = workTypeComponent(j, s, text);
  const pay = payComponent(j, s);
  if (pay.unknown) unknowns.push(pay.unknown);
  const loc = locationComponentGeneral(j, s);
  if (loc.unknown) unknowns.push(loc.unknown);

  const components: MatchComponent[] = [
    { key: "role", label: "Role", score: roleScore, weight: w.role, detail: roleDetail },
    { key: "skills", label: "Skills & certifications", score: skillsScore, weight: w.skills, detail: skillsDetail },
    { key: "seniority", label: "Experience", score: expScore, weight: w.seniority, detail: expDetail },
    { key: "domain", label: "Work type & schedule", score: work.score, weight: w.domain, detail: work.detail },
    { key: "compensation", label: "Pay", score: pay.score, weight: w.compensation, detail: pay.detail },
    { key: "location", label: "Location", score: loc.score, weight: w.location, detail: loc.detail },
  ];
  const known = components.filter((c) => c.score !== null && c.weight > 0);
  const wsum = known.reduce((a, c) => a + c.weight, 0) || 1;
  const exact = known.reduce((a, c) => a + (c.score as number) * c.weight, 0) / wsum;
  let score = Math.round(exact);
  const caps: string[] = [];
  if (loc.score !== null && loc.score <= 15 && score > 50) {
    score = 50;
    caps.push("capped at 50: outside your area");
  }
  if (roleScore < 50 && score > 55) {
    score = 55;
    caps.push("capped at 55: not one of your roles");
  }
  if (tooJunior && score > 55) {
    score = 55;
    caps.push(`capped at 55: asks for ${need}+ years, well under yours`);
  }
  const hits = limitsHit(text, s.track.limits);
  if (hits.length && score > 45) {
    score = 45;
    caps.push(`capped at 45: ${hits.map((h) => h.says).join(", ")}`);
  }
  missing.push(...hits.map((h) => h.says.replace(/^./, (c) => c.toUpperCase())));
  const priority = score >= 75 ? "High" : score >= 60 ? "Medium" : "Low";
  const explanation =
    `${priority} priority (${score}/100). ${roleDetail} ${skillsDetail}` +
    (missing.length ? ` Gaps: ${missing.join(", ")}.` : "") +
    (unknowns.length ? ` Unknown: ${unknowns.join(", ")} (excluded from the score).` : "") +
    (caps.length ? ` Score ${caps.join("; ")}.` : "");
  const rank = Math.min(score + 0.49, Math.max(score - 0.5, exact));
  return { score, rank, priority, components, matching, missing, unknowns, explanation, roleFamily: fam, seniority: level, outsideLocations: loc.score !== null && loc.score <= 15 };
}
