/* Resume Validator — checks every generated claim against the verified facts it cites. */
import type { ClaimIssue, Fact } from "../types";
import { normalizeForCompare } from "../text";

/** Metric-like tokens: numbers with %, K, M, +, $, ranges, decimals. */
export function extractMetrics(text: string): string[] {
  const t = text.replace(/\*\*/g, "");
  const re = /~?\$?\d[\d,]*(?:\.\d+)?(?:\s?[–-]\s?\$?\d[\d,]*(?:\.\d+)?)?\s?(?:%|K|M|B|\+)?\+?/g;
  return [...new Set((t.match(re) ?? []).map((m) => m.trim()).filter((m) => /\d/.test(m)))];
}

const normMetric = (m: string) =>
  m
    .replace(/[~\s,]/g, "")
    .replace(/[–—]/g, "-")
    .toLowerCase();

/** Skill/technology vocabulary that must never appear unless the resume contains it. */
const TECH_TERMS = [
  "react", "vue", "angular", "svelte", "typescript", "javascript", "python", "swift", "swiftui", "kotlin", "java", "sql", "graphql", "node",
  "kubernetes", "docker", "aws", "gcp", "azure", "tailwind", "next.js", "sketch", "adobe xd", "invision", "principle", "protopie", "after effects",
  "unity", "unreal", "tableau", "looker", "amplitude", "mixpanel", "jira", "confluence", "webflow", "html", "css", "sass", "rust", "go",
  "flutter", "react native", "three.js", "d3", "salesforce", "zendesk", "hubspot", "chatgpt", "openai", "gemini", "copilot", "midjourney",
  "phd", "mba", "master's", "masters", "certified", "certification",
];

const IMPLEMENTATION_VERBS = ["implemented", "engineered", "coded", "programmed", "deployed", "developed the code", "wrote the code", "shipped code", "architected the backend", "built the backend", "built the frontend"];
const OWNERSHIP_VERBS = ["led", "owned", "founded", "invented", "pioneered", "spearheaded", "headed", "directed", "drove", "created", "established", "launched", "built", "managed", "designed", "established"];
const MANAGEMENT = [/managed (a )?team/i, /direct reports?/i, /\bhired\b/i, /people manager/i, /managed \d+ (designers|people|reports)/i];

const COMMON_CAPS = new Set([
  "I", "A", "An", "The", "And", "For", "With", "From", "To", "In", "On", "By", "As", "At", "Of", "Or", "Now", "It", "They", "This", "That",
  "Designer", "Senior", "Staff", "Principal", "Lead", "Product", "UX", "UI", "AI", "Design", "Systems", "Agentic",
]);

export interface ClaimCheckInput {
  text: string;
  sourceFactIds: string[];
  facts: Map<string, Fact>;
  profileText: string; // all verified text in the profile, for vocabulary checks
}

export function checkClaim({ text, sourceFactIds, facts, profileText }: ClaimCheckInput): ClaimIssue[] {
  const issues: ClaimIssue[] = [];
  const clean = text.replace(/\*\*/g, "");
  if (!clean.trim()) return [{ severity: "block", message: "Empty text." }];
  if (!sourceFactIds.length) return [{ severity: "block", message: "No source fact IDs cited — claim cannot be traced to the resume." }];

  const sources: Fact[] = [];
  for (const id of sourceFactIds) {
    const f = facts.get(id);
    if (!f) issues.push({ severity: "block", message: `Cites unknown fact ID "${id}".` });
    else {
      if (f.status === "ai_suggestion" || f.status === "unverified")
        issues.push({ severity: "block", message: `Cites ${id}, which is ${f.status.replace("_", " ")} — confirm it in the Master Profile first.` });
      sources.push(f);
    }
  }
  const srcText = normalizeForCompare(sources.map((s) => s.text).join(" \n "));
  const srcMetrics = new Set(extractMetrics(sources.map((s) => s.text).join(" ")).map(normMetric));
  const srcDigits = srcText.replace(/[\s,~]/g, "");

  // 1. Metrics must come from the cited sources.
  for (const m of extractMetrics(clean)) {
    const n = normMetric(m);
    if (!srcMetrics.has(n) && !srcDigits.includes(n.replace(/[$+%km]/g, ""))) issues.push({ severity: "block", message: `Metric "${m}" does not appear in the cited source facts.` });
  }

  // 2. Technology / credential vocabulary must exist in the resume.
  const lowerClean = ` ${normalizeForCompare(clean)} `;
  const lowerProfile = ` ${normalizeForCompare(profileText)} `;
  for (const term of TECH_TERMS) {
    const re = new RegExp(`[^a-z]${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z]`);
    if (re.test(lowerClean) && !re.test(lowerProfile)) issues.push({ severity: "block", message: `Mentions "${term}", which is not in your verified resume.` });
  }

  // 3. Proper nouns not present in sources.
  const words = clean.split(/\s+/).map((w) => w.replace(/^[("“‘]+|[)"”’.,;:!?]+$/g, ""));
  for (let k = 1; k < words.length; k++) {
    const w = words[k];
    if (!/^[A-Z][a-zA-Z0-9&+.-]{1,}$/.test(w) || COMMON_CAPS.has(w)) continue;
    if (/[.!?]$/.test(words[k - 1] ?? "")) continue; // sentence start
    const lw = w.toLowerCase();
    if (srcText.includes(lw)) continue;
    if (lowerProfile.includes(lw)) issues.push({ severity: "warn", message: `"${w}" appears in your resume but not in the cited sources — check the citation.` });
    else issues.push({ severity: "block", message: `"${w}" does not appear anywhere in your verified resume.` });
  }

  // 4. Implementation / ownership escalation.
  for (const v of IMPLEMENTATION_VERBS)
    if (lowerClean.includes(` ${v}`) && !srcText.includes(v)) issues.push({ severity: "block", message: `"${v}" implies engineering implementation not stated in the sources.` });
  for (const v of OWNERSHIP_VERBS) {
    const re = new RegExp(`\\b${v}\\b`, "i");
    if (re.test(clean) && !re.test(srcText)) issues.push({ severity: "warn", message: `"${v}" may overstate your role — the sources don't use it. Confirm it's accurate.` });
  }
  for (const re of MANAGEMENT) if (re.test(clean) && !re.test(srcText)) issues.push({ severity: "block", message: `Claims people management ("${clean.match(re)?.[0]}") not supported by the sources.` });

  // 5. Years of experience.
  for (const m of clean.matchAll(/(\d+)\+?\s*years/gi)) if (!srcText.includes(m[0].toLowerCase()) && !srcText.includes(`${m[1]}+ years`)) issues.push({ severity: "block", message: `"${m[0]}" is not stated in the sources.` });

  // De-duplicate.
  const seen = new Set<string>();
  return issues.filter((i) => (seen.has(i.message) ? false : (seen.add(i.message), true)));
}

export const hasBlocking = (issues: ClaimIssue[]) => issues.some((i) => i.severity === "block");
