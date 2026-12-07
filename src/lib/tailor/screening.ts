/* Screening check: how a keyword- or AI-based screener sees the tailored resume for one job.
   Pure functions (no server imports) so the review page can recompute as decisions change. */
import { SKILL_CONCEPTS, conceptLabel, type Concept } from "../match/taxonomy";
import type { JobAnalysis, ResumeDoc } from "../types";

export type CoverageStatus = "same" | "different" | "dropped" | "unproven";

export interface FactRef {
  id: string;
  where: string;
  text: string;
}

export interface CoverageRow {
  term: string;
  label: string;
  mustHave: boolean;
  weight: number;
  status: CoverageStatus;
  postingPhrase: string; // the posting's most frequent wording for this concept
  resumePhrase?: string; // the resume's wording, when it differs
  fact?: FactRef; // where the resume's wording sits ("different") or where the original said it ("dropped")
}

const isWordChar = (ch: string | undefined) => !!ch && /[A-Za-z0-9]/.test(ch);

const stem = (w: string) => w.replace(/(ibility|ability|ibly|ably|ible|able|ities|ity|ings|ing|ers|er|ed|es|s|al|ly)$/, "").replace(/e$/, "");

/** Lowercase, hyphens as spaces, collapsed whitespace, each word reduced to a rough stem ("accessible" = "accessibility"). */
export function normalizePhrase(s: string): string {
  return s.toLowerCase().replace(/[-‐–]/g, " ").split(/\s+/).filter(Boolean).map((w) => (w.length > 4 ? stem(w) : w)).join(" ");
}

/** Every wording of a concept found in the text, widened to whole words, most frequent first. */
export function phrasesIn(text: string, concept: Concept): string[] {
  const clean = text.replace(/\*\*/g, "");
  const counts = new Map<string, { n: number; first: number; shown: string }>();
  for (const p of concept.patterns) {
    const g = new RegExp(p.source, p.flags.includes("g") ? p.flags : `${p.flags}g`);
    for (const m of clean.matchAll(g)) {
      if (!m[0]) continue;
      let a = m.index ?? 0;
      let b = a + m[0].length;
      while (isWordChar(clean[a - 1])) a--;
      while (isWordChar(clean[b])) b++;
      const shown = clean.slice(a, b).trim().replace(/^(and|in|the|a|an|of|with|for)\s+/i, "");
      const key = normalizePhrase(shown);
      const prev = counts.get(key);
      counts.set(key, { n: (prev?.n ?? 0) + 1, first: prev?.first ?? a, shown: prev?.shown ?? shown });
    }
  }
  return [...counts.values()].sort((x, y) => y.n - x.n || x.first - y.first).map((v) => v.shown);
}

/** Facts in reading order, with a human label for where each sits. */
export function docFacts(doc: ResumeDoc): FactRef[] {
  const out: FactRef[] = [{ id: doc.summary.id, where: "Summary", text: doc.summary.text }];
  for (const e of doc.employers) for (const r of e.roles) for (const b of r.bullets) out.push({ id: b.id, where: `${r.unit} bullet`, text: b.text });
  for (const er of doc.earlier) out.push({ id: er.fact.id, where: `${er.company} (earlier experience)`, text: er.fact.text });
  for (const s of doc.skills) out.push({ id: s.fact.id, where: `Skills · ${s.label}`, text: s.fact.text });
  for (const f of [...doc.recognition, ...doc.education]) out.push({ id: f.id, where: "Recognition / education", text: f.text });
  return out;
}

/** Plain text of the resume in reading order, roughly what a parser extracts. */
export function docText(doc: ResumeDoc): string {
  const strip = (s: string) => s.replace(/\*\*/g, "");
  const lines = [doc.contact.name, doc.contact.headline, [doc.contact.email, doc.contact.phone, doc.contact.website].filter(Boolean).join(" · "), "", strip(doc.summary.text), "", "EXPERIENCE"];
  for (const e of doc.employers) {
    lines.push(`${e.name}${e.dates ? ` · ${e.dates}` : ""}`);
    for (const r of e.roles) {
      lines.push(`${r.unit} · ${r.title}`);
      for (const b of r.bullets) lines.push(`• ${strip(b.text)}`);
    }
  }
  lines.push("", doc.earlierLabel.toUpperCase(), ...doc.earlier.map((er) => `${er.company} · ${er.title}, ${er.dates} — ${strip(er.fact.text)}`));
  lines.push("", "SKILLS", ...doc.skills.map((s) => `${s.label}: ${strip(s.fact.text)}`));
  lines.push("", "RECOGNITION · EDUCATION", ...[...doc.recognition, ...doc.education].map((f) => strip(f.text)));
  return lines.join("\n");
}

function findFact(facts: FactRef[], concept: Concept, preferPhrase?: string): { fact: FactRef; phrase: string } | undefined {
  let fallback: { fact: FactRef; phrase: string } | undefined;
  for (const f of facts) {
    const ph = phrasesIn(f.text, concept);
    if (!ph.length) continue;
    if (preferPhrase && ph.some((p) => normalizePhrase(p) === normalizePhrase(preferPhrase))) return { fact: f, phrase: preferPhrase };
    fallback ??= { fact: f, phrase: ph[0] };
  }
  return fallback;
}

/**
 * Classify each concept the posting asks for against the tailored resume.
 *   same       the posting's own wording is in the resume
 *   different  the resume covers it in other words (posting says X, resume says Y)
 *   dropped    the original resume shows it, but this tailored version no longer does
 *   unproven   nothing in the resume shows it; never add it
 */
export function screeningCoverage(input: {
  doc: ResumeDoc; // tailored version as currently decided
  base: ResumeDoc; // original resume
  postingText: string; // title + description (+ requirements)
  requirementsText: string; // must-have requirements only
  keywords: JobAnalysis["keywords"];
}): CoverageRow[] {
  const facts = docFacts(input.doc);
  const baseFacts = docFacts(input.base);
  const resumeText = facts.map((f) => f.text).join("\n");
  const rows: CoverageRow[] = [];
  for (const k of input.keywords) {
    const concept = SKILL_CONCEPTS.find((c) => c.id === k.term);
    if (!concept) continue;
    const posting = phrasesIn(input.postingText, concept);
    if (!posting.length) continue;
    const mustHave = phrasesIn(input.requirementsText, concept).length > 0;
    const resume = new Set(phrasesIn(resumeText, concept).map(normalizePhrase));
    const shared = posting.find((p) => resume.has(normalizePhrase(p)));
    const row: CoverageRow = { term: k.term, label: conceptLabel(k.term), mustHave, weight: k.weight, status: "unproven", postingPhrase: shared ?? posting[0] };
    if (shared) row.status = "same";
    else if (resume.size) {
      const hit = findFact(facts, concept);
      row.status = "different";
      row.resumePhrase = hit?.phrase;
      row.fact = hit?.fact;
    } else {
      const orig = findFact(baseFacts, concept);
      if (orig) {
        row.status = "dropped";
        row.resumePhrase = orig.phrase;
        row.fact = orig.fact;
      }
    }
    rows.push(row);
  }
  const rank: Record<CoverageStatus, number> = { different: 0, dropped: 1, unproven: 2, same: 3 };
  return rows.sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || rank[a.status] - rank[b.status] || b.weight - a.weight);
}
