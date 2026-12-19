/* Match Analyst — explainable, deterministic 0–100 scoring. Scores are prioritization aids, not predictions. */
import type { Job } from "@prisma/client";
import type { AppSettings } from "../settings";
import { DEFAULT_SETTINGS } from "../settings";
import { classifyRole, detectSeniority, familyLabel, isDesignRelated } from "../roles";
import type { MasterProfile, MatchComponent, MatchResult } from "../types";
import { allFacts } from "../profile/parse";
import { conceptHits, conceptLabel, DOMAINS, PROFILE_DOMAIN_EVIDENCE, SKILL_CONCEPTS } from "./taxonomy";
import { scoreGeneral } from "./general";

/** Themes where the resume is unusually strong — postings that emphasize them rank higher. */
export const SIGNATURE_THEMES = ["design-systems", "agentic", "ai", "accessibility", "enterprise", "workflows", "ai-prototyping", "ai-eval", "design-ops", "ecommerce"];

/** Your two core strengths; postings that dwell on them score highest. */
const CORE_THEMES = ["design-systems", "agentic", "ai"];
/** A title that itself names your focus. */
const TITLE_FOCUS = /design system|\bAI\b|agent|\bML\b|machine learning|platform|component|developer (tools|experience)/i;

export interface ScoreInput {
  title: string;
  description: string;
  requirements?: string[];
  preferred?: string[];
  location?: string | null;
  remoteType?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  payPeriod?: string | null;
  /** Where the job came from (e.g. "adzuna"), for sources whose results are already filtered by distance. */
  source?: string | null;
}

/** Which skill concepts are evidenced by verified/user-confirmed facts. */
export function profileEvidence(profile: MasterProfile | null): { skills: Map<string, string[]>; domains: Set<string> } {
  const skills = new Map<string, string[]>();
  const domains = new Set<string>();
  if (!profile) return { skills, domains };
  const facts = allFacts(profile).filter((f) => f.status === "verified" || f.status === "user_confirmed");
  for (const f of facts) {
    for (const [id] of conceptHits(f.text, SKILL_CONCEPTS)) skills.set(id, [...(skills.get(id) ?? []), f.id]);
    for (const [d, re] of Object.entries(PROFILE_DOMAIN_EVIDENCE)) if (re.test(f.text)) domains.add(d);
  }
  return { skills, domains };
}

const US_STATES =
  /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/gi;

function locationComponent(j: ScoreInput, s: AppSettings): { score: number | null; detail: string; unknown?: string } {
  const loc = (j.location ?? "").trim();
  const text = `${loc}\n${j.description}`;
  const prefs = s.location;
  const inPreferred = prefs.preferredPlaces.some((p) => new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(loc));
  // "Hybrid", "Multiple Locations", "BLANK" name no place at all: unknown, never counted against the job.
  const named = loc.replace(/\b(blank|hybrid|remote|on-?site|in[- ]office|multiple locations?|various locations?|flexible|tbd)\b/gi, "").replace(/[\s,;:()\-–|/•]+/g, "");
  if (loc && !named && j.remoteType !== "remote" && !/remote/i.test(loc)) return { score: null, detail: `Location not specific ("${loc}") (unknown).`, unknown: "Location" };
  // Any listed office in your area counts, even when other listed offices are elsewhere or remote.
  if (inPreferred) return { score: 100, detail: `Includes a preferred location (${loc}).` };
  if (j.remoteType === "remote" || /remote/i.test(loc)) {
    if (!prefs.acceptUsRemote) return { score: inPreferred ? 100 : 30, detail: "Remote role (US-remote not enabled in settings)." };
    if (/\b(uk|united kingdom|london|europe|emea|germany|berlin|canada|toronto|india|apac|australia|latam|brazil|mexico|ireland|spain|france|netherlands|poland|singapore|japan)\b/i.test(loc) && !/\b(us|usa|united states|north america|americas)\b/i.test(loc))
      return { score: 10, detail: `Remote, but located outside the US (${loc}).` };
    // State-restricted remote: check whether NJ is listed.
    // Collect US states named in eligibility-style sentences anywhere in the posting.
    // A location line that already says US-wide remote lists offices, not eligibility limits.
    const usWide = /\b(united states|usa|u\.s\.|us)\b[^;]*remote|remote[^;]*\b(united states|usa|u\.s\.|us)\b/i.test(loc);
    const eligibility = (usWide ? j.description : text)
      .split(/\n|(?<=[.!?])\s+/)
      .filter((s) => /(remote|eligib|residents?|located in|hire in|reside|following states)/i.test(s))
      .join(" ");
    const states = [...new Set((eligibility.match(US_STATES) ?? []).map((x) => x.toLowerCase()))];
    const home = prefs.homeState.toLowerCase() === "nj" ? "new jersey" : prefs.homeState.toLowerCase();
    if (states.length >= 2 && !states.includes(home)) return { score: 15, detail: `Remote limited to listed states that don't include ${prefs.homeState}.` };
    if (states.includes(home)) return { score: 100, detail: `Remote, ${prefs.homeState} explicitly eligible.` };
    if (/\b(us|usa|u\.s\.|united states|north america|anywhere in the (us|united states))\b/i.test(text))
      return { score: 85, detail: `US remote — ${prefs.homeState} eligibility not explicitly stated (unverified).`, unknown: `${prefs.homeState} remote eligibility` };
    return { score: 60, detail: `Remote, but country/state eligibility isn't stated (unverified).`, unknown: "Remote eligibility" };
  }
  if (!loc) return { score: null, detail: "Location not listed (unknown).", unknown: "Location" };
  if (j.remoteType === "unknown" && /\b(us|united states)\b/i.test(loc)) return { score: 50, detail: `Location "${loc}" — work arrangement unknown.` };
  return { score: 15, detail: `${j.remoteType === "hybrid" ? "Hybrid" : j.remoteType === "onsite" ? "On-site" : "Location"} outside preferred areas (${loc}).` };
}

function compComponent(j: ScoreInput, s: AppSettings): { score: number | null; detail: string; unknown?: string } {
  if (!j.salaryMax && !j.salaryMin) return { score: null, detail: "Compensation not disclosed (unknown) — not counted against the job.", unknown: "Compensation" };
  const mult = j.payPeriod === "hour" ? 2080 : j.payPeriod === "month" ? 12 : 1;
  const max = (j.salaryMax ?? j.salaryMin ?? 0) * mult;
  const min = (j.salaryMin ?? j.salaryMax ?? 0) * mult;
  const { reference, floor } = s.compensation;
  const cur = j.currency && j.currency !== "USD" ? ` (${j.currency}, not converted)` : "";
  const fmt = (n: number) => `$${Math.round(n / 1000)}K`;
  const range = `${fmt(min)}–${fmt(max)} base${cur}`;
  // Base salary is usually well below total comp, so a base max near ~75% of the TC reference is a strong signal.
  const target = reference * 0.75;
  let score: number;
  // 85 at ~75% of the TC reference (base), rising to 100 at ~90%, so higher-paying roles rank above merely adequate ones.
  const top = reference * 0.9;
  if (max >= top) score = 100;
  else if (max >= target) score = Math.round(85 + (15 * (max - target)) / Math.max(1, top - target));
  else if (max >= floor) score = Math.round(60 + (25 * (max - floor)) / Math.max(1, target - floor));
  else score = Math.max(15, Math.round((60 * max) / floor));
  const note = score >= 85 ? "in line with your ~$250K TC reference (base only; equity/bonus usually extra)" : score >= 60 ? "somewhat below your reference — still worth a look" : "well below your reference";
  return { score, detail: `${range}: ${note}.` };
}

export function scoreJob(j: ScoreInput, profile: MasterProfile | null, settings: AppSettings = DEFAULT_SETTINGS): MatchResult {
  if (settings.track?.kind === "general") return scoreGeneral(j, profile, settings);
  const w = settings.weights;
  const fam = classifyRole(j.title, settings.roles);
  const seniority = detectSeniority(j.title);
  const fullText = `${j.title}\n${j.description}`;
  const reqText = [...(j.requirements ?? []), ...(j.preferred ?? [])].join("\n");
  const ev = profileEvidence(profile);
  const unknowns: string[] = [];

  // Role relevance
  let roleScore: number;
  let roleDetail: string;
  const engineeringHeavy = /\b(engineer|developer)\b/i.test(j.title) && !/\b(design|ux|product design) engineer\b|design technologist|ux developer/i.test(j.title);
  if (fam && engineeringHeavy) {
    roleScore = 45;
    roleDetail = `Engineering-heavy title (${familyLabel(fam, settings.roles)}) — likely needs production front-end engineering beyond your verified experience.`;
  } else if (fam) {
    // Full marks only when the title itself names your focus; a generic design title is a good fit, not a perfect one.
    const focusTitle = TITLE_FOCUS.test(j.title);
    roleScore = fam === "design-leadership" ? 75 : fam === "design-engineering" ? 80 : focusTitle ? 100 : 85;
    roleDetail = `Title matches target family: ${familyLabel(fam, settings.roles)}${focusTitle ? ", and names your focus (design systems / AI / platform)" : ""}.`;
  } else if (isDesignRelated(j.title)) {
    roleScore = 45;
    roleDetail = "Design-related title outside your target families.";
  } else {
    roleScore = 5;
    roleDetail = "Title isn't a design role.";
  }

  // Skills & experience
  const jdHits = conceptHits(fullText, SKILL_CONCEPTS);
  const reqHits = conceptHits(reqText, SKILL_CONCEPTS);
  let total = 0;
  let covered = 0;
  const matching: string[] = [];
  const missing: string[] = [];
  for (const [id, n] of jdHits) {
    const weight = Math.min(3, n) + (reqHits.has(id) ? 2 : 0);
    total += weight;
    if (ev.skills.has(id)) {
      covered += weight;
      matching.push(conceptLabel(id));
    } else missing.push(conceptLabel(id));
  }
  const yrs = [...fullText.matchAll(/(\d{1,2})\+?\s*(?:or more\s*)?years/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 30);
  const maxYrs = yrs.length ? Math.max(...yrs) : null;
  // Coverage alone saturates (most design JDs ask for things you have), so 40% rewards
  // postings that emphasize your signature strengths.
  const signature = SIGNATURE_THEMES.filter((t) => jdHits.has(t) && ev.skills.has(t));
  // Breadth: how many of your signature themes appear (full marks at 7).
  const breadth = Math.min(100, (100 * signature.length) / 7);
  // Emphasis: how much the posting dwells on your two core strengths, design systems and AI agents/AI.
  const coreMentions = CORE_THEMES.reduce((a, t) => a + (ev.skills.has(t) ? Math.min(5, jdHits.get(t) ?? 0) : 0), 0);
  const emphasis = Math.min(100, (100 * coreMentions) / 10);
  const sigScore = Math.round(0.5 * breadth + 0.5 * emphasis);
  const coverage = total >= 4 ? (100 * covered) / total : 60;
  let skillsScore = Math.round(0.4 * coverage + 0.6 * sigScore);
  if (signature.length) matching.unshift(`Signature strengths: ${signature.map(conceptLabel).join(", ")}`);
  if (maxYrs && maxYrs > 15) {
    skillsScore = Math.max(0, skillsScore - 10);
    missing.push(`${maxYrs}+ years required (resume states 15+)`);
  }
  const skillsDetail = total >= 4 ? `${matching.length - (signature.length ? 1 : 0)} of ${jdHits.size} skill themes in the posting are evidenced by verified resume facts.` : "Posting has few recognizable skill themes; neutral score.";

  // Seniority
  let senScore = settings.seniorityFit[seniority] ?? 60;
  let senDetail = `Level: ${seniority}.`;
  const heavyMgmt = /(manage (a|the) team of|direct reports|people manag|hire and (grow|develop)|managing (designers|a team))/i.test(j.description);
  if (heavyMgmt && (seniority === "manager" || seniority === "director")) {
    senScore = Math.min(senScore, 35);
    senDetail += " People-management role with direct reports — deprioritized (your resume shows IC/lead work, not formal management).";
  } else if (heavyMgmt) {
    senScore = Math.min(senScore, 70);
    senDetail += " Mentions managing direct reports.";
  } else if (["senior", "staff", "principal", "lead"].includes(seniority)) senDetail += " Senior IC level — preferred.";
  if (seniority === "unknown") unknowns.push("Seniority (not in title)");

  // Domain
  const jdDomains = [...conceptHits(fullText, DOMAINS).keys()];
  let domScore: number;
  let domDetail: string;
  if (!jdDomains.length) {
    domScore = 65;
    domDetail = "No specific domain detected — generalist role (not penalized).";
  } else {
    const have = jdDomains.filter((d) => ev.domains.has(d));
    const pri = settings.priorityDomains.map((p) => p.toLowerCase());
    const priHits = jdDomains.filter((d) => pri.some((p) => conceptLabel(d).toLowerCase().includes(p.split(" ")[0]) || p.includes(d)));
    // Having worked in the domain is a baseline; full marks need priority domains (enterprise, AI agents, design systems…).
    domScore = Math.min(100, Math.round(50 + (30 * have.length) / jdDomains.length + Math.min(2, priHits.length) * 10));
    domDetail = `Domains: ${jdDomains.map(conceptLabel).join(", ")}. Experience in: ${have.map(conceptLabel).join(", ") || "none of these"}.${priHits.length ? ` Priority domains: ${priHits.map(conceptLabel).join(", ")}.` : ""}`;
  }

  const comp = compComponent(j, settings);
  if (comp.unknown) unknowns.push(comp.unknown);
  const loc = locationComponent(j, settings);
  if (loc.unknown) unknowns.push(loc.unknown);

  const components: MatchComponent[] = [
    { key: "role", label: "Role relevance", score: roleScore, weight: w.role, detail: roleDetail },
    { key: "skills", label: "Skills & experience", score: skillsScore, weight: w.skills, detail: skillsDetail },
    { key: "seniority", label: "Seniority", score: senScore, weight: w.seniority, detail: senDetail },
    { key: "domain", label: "Domain", score: domScore, weight: w.domain, detail: domDetail },
    { key: "compensation", label: "Compensation", score: comp.score, weight: w.compensation, detail: comp.detail },
    { key: "location", label: "Location", score: loc.score, weight: w.location, detail: loc.detail },
  ];
  // Unknown components are excluded and the remaining weights re-normalized.
  const known = components.filter((c) => c.score !== null && c.weight > 0);
  const wsum = known.reduce((a, c) => a + c.weight, 0) || 1;
  const exact = known.reduce((a, c) => a + (c.score as number) * c.weight, 0) / wsum;
  let score = Math.round(exact);
  // Hard-fit caps: a great skills match can't hide a job you can't take or don't want to prioritize.
  const caps: string[] = [];
  if (loc.score !== null && loc.score <= 15 && score > 50) {
    score = 50;
    caps.push("capped at 50: outside your locations");
  }
  if (senScore < 50 && score > 68) {
    score = 68;
    caps.push("capped at 68: level is not a priority (people management, director or junior)");
  }
  if (roleScore < 50 && score > 55) {
    score = 55;
    caps.push("capped at 55: not a target role family");
  }
  const priority = score >= 75 ? "High" : score >= 60 ? "Medium" : "Low";
  const explanation =
    `${priority} priority (${score}/100). ${roleDetail} ${skillsDetail}` +
    (missing.length ? ` Gaps or unverified: ${missing.slice(0, 4).join(", ")}.` : "") +
    (unknowns.length ? ` Unknown: ${unknowns.join(", ")} (excluded from the score).` : "") +
    (caps.length ? ` Score ${caps.join("; ")}.` : "");
  // Rank = exact score within the displayed score's band, so caps still apply and ties break on real fit.
  const rank = Math.min(score + 0.49, Math.max(score - 0.5, exact));
  const outsideLocations = loc.score !== null && loc.score <= 15;
  return { score, rank, priority, components, matching, missing, unknowns, explanation, roleFamily: fam, seniority, outsideLocations };
}

export function scoreJobRecord(job: Job, profile: MasterProfile | null, settings: AppSettings): MatchResult {
  const parse = (s: string) => {
    try {
      return JSON.parse(s) as string[];
    } catch {
      return [];
    }
  };
  return scoreJob(
    {
      title: job.title,
      description: job.description,
      requirements: parse(job.requirements),
      preferred: parse(job.preferred),
      location: job.location,
      remoteType: job.remoteType,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      currency: job.currency,
      payPeriod: job.payPeriod,
      source: job.atsProvider,
    },
    profile,
    settings,
  );
}
