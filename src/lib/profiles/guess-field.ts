/* The field someone most likely works in, guessed from their resume, so the welcome step can start with it picked.
   No AI: job titles are compared with the titles we already know. When it isn't clear, it guesses nothing. */
import { INDUSTRIES } from "./industries";

/** Common title words that point to one field but aren't one of its listed roles. */
const CLUES: Record<string, string[]> = {
  automotive: ["mechanic", "automotive", "auto body"],
  trades: ["construction", "hvac", "roofer", "mason", "drywall", "journeyman", "handyman", "electrical apprentice"],
  tech: ["software", "developer", "devops", "programmer", "data engineer", "cloud engineer", "web engineer", "security engineer", "site reliability", "network engineer", "network administrator", "technical product", "cto"],
  design: ["designer", "design", "ux", "ui", "art director", "creative director", "illustrator", "animator"],
  healthcare: ["nurse", "nursing", "medical", "clinical", "caregiver", "home health aide", "therapist", "dental", "pharmacist", "physician", "paramedic", "emt", "lpn", "radiology"],
  hospitality: ["barista", "restaurant", "kitchen", "hotel", "catering", "dishwasher", "hostess", "banquet", "baker", "concierge"],
  logistics: ["warehouse", "driver", "logistics", "dispatch", "courier", "forklift", "supply chain", "shipping", "freight"],
  retail: ["retail", "sales", "store", "merchandiser", "customer support", "call center", "account manager"],
  office: ["accounting", "accountant", "bookkeeping", "administrative", "receptionist", "payroll", "controller", "secretary", "finance", "auditor", "talent acquisition", "hr"],
  education: ["teacher", "teaching", "professor", "instructor", "school", "educator", "principal", "daycare", "nanny"],
};

const tokens = (s: string) => s.toLowerCase().replace(/&/g, " and ").match(/[a-z]+/g) ?? [];
const FIELDS = INDUSTRIES.map((i) => ({
  id: i.id,
  phrases: [...i.roles.flatMap((r) => r.terms), ...(CLUES[i.id] ?? [])].map(tokens),
  skills: i.specifics.map((s) => s.toLowerCase()),
}));

/** Fields a title fits, going by the longest phrase it holds: "HVAC Service Technician" is a trade, not auto service. */
function fieldsOf(title: string): string[] {
  const ws = tokens(title);
  const has = new Set(ws);
  let best = 0;
  let fields: string[] = [];
  for (const f of FIELDS) {
    const n = Math.max(0, ...f.phrases.filter((p) => p.every((w) => has.has(w))).map((p) => p.length));
    if (!n || n < best) continue;
    fields = n > best ? [f.id] : [...fields, f.id];
    best = n;
  }
  return fields;
}

/** The likely field's id, or null. `titles` are newest first; `text` is only used when no title helps. */
export function guessField({ titles, skills = [], text = "" }: { titles: string[]; skills?: string[]; text?: string }): string | null {
  const known = titles.map(fieldsOf).filter((f) => f.length);
  // Titles usually sit on short lines of their own. Sentences would add noise.
  const from = known.length ? known : text.split("\n").filter((l) => { const n = tokens(l).length; return n > 0 && n <= 9 && !/[.;]\s*$/.test(l); }).map(fieldsOf).filter((f) => f.length).slice(0, 6);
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
