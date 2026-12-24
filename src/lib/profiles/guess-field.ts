/* The field and roles someone most likely wants, guessed from their resume, so the welcome steps can start with them picked.
   No AI: job titles are compared with the titles we already know. When it isn't clear, it guesses nothing. */
import { INDUSTRIES } from "./industries";

/** Common title words that point to one field but aren't one of its listed roles. */
const CLUES: Record<string, string[]> = {
  automotive: ["mechanic", "automotive", "auto body"],
  trades: ["hvac", "mason", "drywall", "journeyman", "handyman", "electrical apprentice"],
  construction: ["construction", "roofer", "concrete"],
  manufacturing: ["manufacturing", "assembly", "machinist", "cnc", "factory"],
  engineering: ["mechanical engineer", "civil engineer", "electrical engineer", "structural engineer", "chemical engineer", "aerospace engineer"],
  tech: ["software", "developer", "devops", "programmer", "web engineer", "cto"],
  product: ["technical product", "scrum"],
  data: ["data engineer", "analytics", "machine learning"],
  it: ["cybersecurity", "network engineer", "network administrator", "information technology", "help desk"],
  design: ["designer", "design", "ux", "ui", "art director", "creative director", "illustrator", "animator"],
  marketing: ["marketing", "copywriter", "journalist", "editor", "public relations", "seo"],
  sales: ["sales", "account manager", "realtor", "business development"],
  finance: ["accounting", "accountant", "bookkeeping", "payroll", "controller", "finance", "auditor", "banking"],
  hr: ["hr", "human resources", "talent acquisition", "recruiter", "recruiting"],
  legal: ["attorney", "lawyer", "paralegal", "legal", "compliance"],
  office: ["administrative", "receptionist", "secretary", "clerk"],
  healthcare: ["nurse", "nursing", "medical", "clinical", "caregiver", "home health aide", "therapist", "dental", "pharmacist", "physician", "paramedic", "emt", "lpn", "radiology"],
  social: ["social worker", "counselor", "case manager", "behavioral health"],
  education: ["teacher", "teaching", "professor", "instructor", "school", "educator", "principal", "daycare", "nanny"],
  hospitality: ["barista", "restaurant", "kitchen", "hotel", "catering", "dishwasher", "hostess", "banquet", "baker", "concierge"],
  logistics: ["warehouse", "driver", "logistics", "dispatch", "courier", "forklift", "supply chain", "shipping", "freight"],
  retail: ["retail", "store", "customer support", "call center"],
  beauty: ["salon", "stylist", "hairdresser", "barber", "esthetician", "massage", "spa", "personal trainer"],
  services: ["janitor", "janitorial", "custodian", "cleaner", "security guard", "landscaping", "landscaper"],
};

const tokens = (s: string) => s.toLowerCase().replace(/&/g, " and ").match(/[a-z]+/g) ?? [];
/** Quoted phrases need their words side by side, so "Product Design Manager" isn't a Product Manager. */
interface Phrase { words: string[]; together: boolean }
const phrase = (t: string): Phrase => ({ words: tokens(t), together: t.startsWith('"') });
const holds = (title: string[], p: Phrase) => (p.together ? ` ${title.join(" ")} `.includes(` ${p.words.join(" ")} `) : p.words.every((w) => title.includes(w)));
/** Words in the longest phrase the title holds, or 0. */
const longest = (title: string[], phrases: Phrase[]) => Math.max(0, ...phrases.filter((p) => holds(title, p)).map((p) => p.words.length));

const FIELDS = INDUSTRIES.map((i) => ({
  id: i.id,
  phrases: [...i.roles.flatMap((r) => r.terms), ...(CLUES[i.id] ?? [])].map(phrase),
  skills: i.specifics.map((s) => s.toLowerCase()),
}));

/** Fields a title fits, going by the longest phrase it holds: "HVAC Service Technician" is a trade, not auto service. */
function fieldsOf(title: string): string[] {
  const ws = tokens(title);
  let best = 0;
  let fields: string[] = [];
  for (const f of FIELDS) {
    const n = longest(ws, f.phrases);
    if (!n || n < best) continue;
    fields = n > best ? [f.id] : [...fields, f.id];
    best = n;
  }
  return fields;
}

/** Titles we recognize, newest first. Titles usually sit on short lines of their own, so when the job list
    doesn't help, those are used instead. Sentences would add noise. */
function knownTitles(titles: string[], text: string): string[] {
  const known = titles.filter((t) => fieldsOf(t).length);
  if (known.length) return known;
  return text.split("\n").filter((l) => { const n = tokens(l).length; return n > 0 && n <= 9 && !/[.;]\s*$/.test(l) && fieldsOf(l).length; }).slice(0, 6);
}

const ROLES = INDUSTRIES.flatMap((i) => i.roles).map((r) => ({ label: r.label, phrases: r.terms.map(phrase) }));

/** Up to three listed roles that match their latest titles, newest first. From any field: only the ones in a
    field they pick are used. */
export function guessRoles({ titles, text = "" }: { titles: string[]; text?: string }): string[] {
  const found = knownTitles(titles, text).flatMap((t) => {
    const ws = tokens(t);
    const fits = ROLES.map((r) => ({ label: r.label, n: longest(ws, r.phrases) })).filter((r) => r.n);
    const best = Math.max(0, ...fits.map((r) => r.n));
    return fits.filter((r) => r.n === best).map((r) => r.label);
  });
  return [...new Set(found)].slice(0, 3);
}

/** The likely field's id, or null. `titles` are newest first; `text` is only used when no title helps. */
export function guessField({ titles, skills = [], text = "" }: { titles: string[]; skills?: string[]; text?: string }): string | null {
  const from = knownTitles(titles, text).map(fieldsOf);
  const have = new Set(skills.map((s) => s.toLowerCase().trim()));
  const score = new Map<string, number>();
  const add = (id: string, n: number) => score.set(id, (score.get(id) ?? 0) + n);
  // The newest job counts most: people who changed fields usually want the new one.
  from.forEach((fields, i) => fields.forEach((id) => add(id, (i === 0 ? 4 : i === 1 ? 2 : 1) / fields.length)));
  // Skills settle a close call, or stand in when no title is known.
  for (const f of FIELDS) add(f.id, Math.min(4, f.skills.filter((s) => have.has(s)).length) * 0.5);
  const [first, second] = [...score].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 1 || first[1] - (second?.[1] ?? 0) < 0.5) return null;
  return first[0];
}
