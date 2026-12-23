/**
 * Flexible role-family and seniority classification for design job titles.
 * All terms are editable in Settings → Search; these are the defaults.
 * Matching is synonym-normalized and order-insensitive (every token of a term must appear in the title).
 */

export interface RoleFamilyConfig {
  id: string;
  label: string;
  terms: string[]; // phrases, matched after synonym normalization
}

export const DEFAULT_ROLE_FAMILIES: RoleFamilyConfig[] = [
  {
    id: "ai-product-design",
    label: "AI / Agentic UX",
    terms: [
      "ai product designer", "ai ux designer", "ai designer", "agentic ux", "agentic experience designer", "agentic designer",
      "conversational ai designer", "conversational designer", "conversation designer", "human ai interaction designer",
      "ai interaction designer", "genai designer", "generative ai designer", "ml product designer", "agent designer", "ai experience designer",
    ],
  },
  {
    id: "design-systems",
    label: "Design Systems",
    terms: ["design systems designer", "design system designer", "design systems lead", "design systems", "design system"],
  },
  {
    id: "design-engineering",
    label: "Design Technologist / UX Engineer",
    terms: [
      "design technologist", "ux engineer", "design engineer", "product design engineer", "design systems engineer",
      "ui engineer design", "creative technologist", "prototyper", "ux developer",
    ],
  },
  {
    id: "product-design",
    label: "Product Designer",
    terms: ["product designer", "product design lead", "product design", "designer product"],
  },
  {
    id: "ux-design",
    label: "UX / Interaction / Experience Designer",
    terms: [
      "ux designer", "ux architect", "interaction designer", "experience designer", "ux lead", "ux ui designer",
      "user interface designer", "ux design", "ui designer", "service designer",
    ],
  },
  {
    id: "design-leadership",
    label: "Design Leadership",
    terms: ["design lead", "lead designer", "head of design", "design manager", "ux manager", "director of design", "design director", "director ux", "head of ux"],
  },
];

export const DEFAULT_EXCLUDE_TERMS = [
  "graphic designer", "interior", "fashion", "industrial design", "mechanical", "hardware design", "chip", "asic", "circuit",
  "pcb", "rtl", "physical design", "analog", "silicon", "instructional design", "learning experience designer", "landscape",
  "architectural designer", "game designer", "level designer", "sound designer", "motion designer", "brand designer",
  "marketing designer", "content designer", "copywriter", "recruiter", "sourcer", "coordinator", "intern", "packaging",
  "print designer", "textile", "jewelry", "lighting designer", "software engineering", "engineering manager",
  "manager software", "solutions engineer", "sales engineer", "visual designer", "product creative", "creative director",
  "backend", "data engineer", "machine learning engineer", "rf", "electrical", "industrial engineering", "manufacturing",
  "production system", "frontend", "front end", "applied ai engineer", "recruiting", "business partner", "account director", "ux research", "ux researcher", "researcher", "research manager", "ux writing", "writer", "brand design", "learning design", "games", "policy", "claims design", "benefit design", "data center", "battery", "harness", "interconnect", "emc", "optical", "materials", "simulation", "mdao", "air vehicle", "av engineer", "field engineer", "maritime", "missiles", "weapons", "space mission", "program manager", "program management", "technical program", "project manager", "product manager", "software engineer", "software developer", "fullstack", "full stack", "mobile engineer", "ios engineer", "android engineer", "embedded", "firmware", "avionics", "propulsion", "structural", "test engineer", "validation engineer", "configuration",
];

/** Synonym normalization applied to both titles and terms before matching. */
const SYNONYMS: [RegExp, string][] = [
  [/\bsr\.?(?=\s|$)/g, "senior"],
  [/\bjr\.?(?=\s|$)/g, "junior"],
  [/\bprin\.?(?=\s|$)/g, "principal"],
  [/\buser experience\b/g, "ux"],
  [/\bui\s*\/\s*ux\b|\bux\s*\/\s*ui\b/g, "ux ui"],
  [/\bhuman[- ]ai\b/g, "human ai"],
  [/\bhuman[- ]computer\b/g, "human computer"],
  [/\bartificial intelligence\b/g, "ai"],
  [/\bgen[- ]?ai\b/g, "genai"],
  [/\bdesign[- ]system\b/g, "design system"],
  [/\bdesigner,\s*/g, "designer "],
  [/[^a-z0-9 ]+/g, " "],
  [/\s+/g, " "],
];

export function normalizeTitle(s: string): string {
  let t = ` ${s.toLowerCase()} `;
  for (const [re, rep] of SYNONYMS) t = t.replace(re, rep);
  return t.trim();
}

function tokens(s: string): string[] {
  return normalizeTitle(s).split(" ").filter(Boolean);
}

/** Every token of `term` appears in `title` (order-insensitive, stem-tolerant for design/designer & system/systems). */
export function termMatches(title: string, term: string): boolean {
  // A term in quotes needs its words together: "program manager" skips "Engineering Manager, Access Programs".
  if (/^".+"$/.test(term.trim())) return ` ${tokens(title).join(" ")} `.replace(/s(?= )/g, "").includes(` ${tokens(term).join(" ")} `.replace(/s(?= )/g, ""));
  const tt = new Set(tokens(title).flatMap((t) => [t, t.replace(/s$/, ""), t.replace(/er$/, "")]));
  return tokens(term).every((k) => tt.has(k) || tt.has(k.replace(/s$/, "")) || tt.has(k.replace(/er$/, "")));
}

export interface RoleConfig {
  families: RoleFamilyConfig[];
  excludeTerms: string[];
}

export const DEFAULT_ROLE_CONFIG: RoleConfig = { families: DEFAULT_ROLE_FAMILIES, excludeTerms: DEFAULT_EXCLUDE_TERMS };

export function isExcluded(title: string, cfg: RoleConfig = DEFAULT_ROLE_CONFIG): boolean {
  const n = ` ${normalizeTitle(title)} `;
  return cfg.excludeTerms.some((x) => n.includes(` ${normalizeTitle(x)} `));
}

/** Returns the best role-family id for a title, or null. Earlier families win (AI and Design Systems are most specific). */
export function classifyRole(title: string, cfg: RoleConfig = DEFAULT_ROLE_CONFIG): string | null {
  if (!title || isExcluded(title, cfg)) return null;
  for (const f of cfg.families) if (f.terms.some((t) => termMatches(title, t))) return f.id;
  return null;
}

/** Broad "is this design-related at all" check, used to decide which feed postings to store. */
export function isDesignRelated(title: string): boolean {
  const n = normalizeTitle(title);
  if (/\b(chip|asic|circuit|pcb|rtl|silicon|analog|verification|physical design)\b/.test(n)) return false;
  return /\b(design|designer|designers|ux|interaction|technologist|ux architect|prototyper)\b/.test(n);
}

export function familyLabel(id: string | null, cfg: RoleConfig = DEFAULT_ROLE_CONFIG): string {
  return cfg.families.find((f) => f.id === id)?.label ?? "Other design";
}

export const SENIORITY_LEVELS = ["intern", "junior", "mid", "senior", "lead", "staff", "principal", "manager", "director", "vp", "executive", "unknown"] as const;
export type Seniority = (typeof SENIORITY_LEVELS)[number];
/** Level names as people read them. */
export const LEVEL_LABELS: Record<Seniority, string> = { intern: "Internship", junior: "Entry level or junior", mid: "Mid-level", senior: "Senior", lead: "Lead or supervisor", staff: "Staff", principal: "Principal", manager: "Manager", director: "Director or head of", vp: "VP", executive: "Executive (CEO, COO…)", unknown: "Not in the title" };

/** Levels someone can ask for (every one a title can state). */
export const PICKABLE_LEVELS = SENIORITY_LEVELS.filter((l) => l !== "unknown");

/* Words that look like a level but are part of the job's name: a Program Manager runs programs, not people,
   a Staff Nurse isn't a Staff-level nurse, and a Sales Associate isn't a junior. */
const NOT_LEVELS = [
  /\b(product|program|programme|project|account) (manager|mgr)\b/g,
  /\bchief of staff\b/g,
  /\bstaff (nurse|rn|accountant|attorney|assistant|pharmacist|therapist|physician)\b/g,
  /\b(sales|retail|store|warehouse|service|fulfillment|floor|team) associate\b/g,
];

export function detectSeniority(title: string): Seniority {
  const t = NOT_LEVELS.reduce((x, re) => x.replace(re, " "), normalizeTitle(title));
  if (/\b(intern|interns|internship|co op)\b/.test(t)) return "intern";
  if (/\b(chief|ceo|cto|cfo|coo|cmo|cpo|cio)\b/.test(t)) return "executive";
  if (/\b(vp|svp|evp|vice president)\b/.test(t)) return "vp";
  if (/\b(head of|director)\b/.test(t)) return "director";
  if (/\b(manager|mgr)\b/.test(t)) return "manager";
  if (/\bprincipal\b/.test(t)) return "principal";
  if (/\bstaff\b/.test(t)) return "staff";
  if (/\b(lead|supervisor|foreman|superintendent)\b/.test(t)) return "lead";
  if (/\bsenior\b/.test(t)) return "senior";
  if (/\b(junior|associate|entry|new grad|apprentice)\b/.test(t)) return "junior";
  if (/\b(iii|iv|3|4)\b/.test(t)) return "senior";
  if (/\b(ii|2)\b/.test(t)) return "mid";
  return "unknown";
}
