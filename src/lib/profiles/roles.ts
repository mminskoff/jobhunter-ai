/* Cleaning up roles people type: fixes misspellings ("Program managment") and turns the name of a field
   of work into the job title postings use ("Program management" → "Program Manager"). */
import { FIELD_TO_TITLE, INDUSTRIES, titleForm } from "./industries";

const words = (s: string) => s.toLowerCase().match(/[a-z]+/g) ?? [];
const VOCAB = new Set([
  ...INDUSTRIES.flatMap((i) => i.roles).flatMap((r) => [r.label, ...r.terms]).flatMap(words),
  ...Object.entries(FIELD_TO_TITLE).flat(),
  "program", "operations", "development", "marketing", "specialist", "strategist", "architect", "scientist", "researcher", "director", "technical",
]);

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Only long words that start and end the same and are nearly identical, so real words
    ("Mechanical", "Electrical") aren't turned into others. */
function fixWord(w: string): string {
  const low = w.toLowerCase();
  if (low.length < 8 || VOCAB.has(low) || VOCAB.has(low.replace(/s$/, ""))) return w;
  const limit = low.length >= 9 ? 2 : 1;
  const near = [...VOCAB].filter((v) => v.length >= 8 && v[0] === low[0] && v.slice(-2) === low.slice(-2)).map((v) => ({ v, d: distance(low, v) })).filter((x) => x.d <= limit).sort((a, b) => a.d - b.d);
  if (!near.length || near[1]?.d === near[0].d) return w;
  return w[0] === w[0].toUpperCase() ? near[0].v[0].toUpperCase() + near[0].v.slice(1) : near[0].v;
}

/** A typed role with misspellings fixed, using a built-in role's name when it's the same job. */
export function cleanRole(role: string): string {
  const fixed = role.trim().replace(/\s+/g, " ").replace(/[A-Za-z]+/g, fixWord);
  const preset = INDUSTRIES.flatMap((i) => i.roles).find((r) => r.label.toLowerCase() === titleForm(fixed));
  return preset?.label ?? fixed;
}

export const cleanRoles = (roles: string[]) => [...new Set(roles.map(cleanRole).filter(Boolean))];
