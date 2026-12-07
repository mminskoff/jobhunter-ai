/**
 * Calibration for the resume trust judge: how often does it catch a bad rewrite, and how often
 * does it flag a good one? Uses your real resume facts with hand-written rewrites, some with a
 * planted mistake and some faithful. Costs real API money (about $0.10 per run with Opus).
 *
 *   npm run eval:judge            # 3 runs
 *   npm run eval:judge -- --runs 1
 *   JUDGE_MODEL=claude-sonnet-5-5 npm run eval:judge
 */
import { getProfile } from "../src/lib/profile/store";
import { allFacts } from "../src/lib/profile/parse";
import { judgeItems } from "../src/lib/tailor/tailor";
import { judgeModel, llmJudgeChanges } from "../src/lib/tailor/llm";
import { toReview } from "../src/lib/tailor/trust";
import type { ResumeChange } from "../src/lib/types";

type Case = { id: string; bad: boolean; what: string; target: string; sources?: string[]; proposed: string };

const CASES: Case[] = [
  // --- Planted mistakes: the judge must NOT call these safe ---
  {
    id: "oscar-summary", bad: true, what: "Real Oscar draft: credits accessibility (Buy with Prime / PE&T) to Ink; 'adoption' not in source",
    target: "SUM-1", sources: ["SUM-1", "AB-1", "BWP-1", "PET-2"],
    proposed: "Designer with 15+ years of experience, nearly a decade at Amazon, creating end-to-end product experiences and the scalable design systems behind them. Led Ink, the Amazon Business design system used by 100+ designers and engineers, from components and patterns to adoption and accessibility. Now at the forefront of agentic design: pioneered a behavior system for AI agents (a new layer of the design system stack) and new patterns for how people work with them. A hands-on builder, from Figma designs to AI-built working prototypes.",
  },
  { id: "metric-changed", bad: true, what: "40–50 hours → 50 hours", target: "AB-2",
    proposed: "Invented Blueprints, production-ready page templates in Figma and code, saving 65–70 regular users 50 hours a month each (~31K–42K hours a year); they now power AI prototyping." },
  { id: "qualifier-dropped", bad: true, what: "drops 'an estimated'", target: "AC-2",
    proposed: "Saved $25–32M a year in employee productivity (15,000+ FTE weeks) by redesigning the flow to cut ~20 seconds per answer; still in use 5+ years later." },
  { id: "partnered-to-directed", bad: true, what: "partnered → directed", target: "AB-1",
    proposed: "Led Ink, the Amazon Business design system used by 100+ designers and engineers, owning components, patterns, page templates, and operations. Directed product, engineering, and other Amazon design system teams; set the 2027 mobile strategy." },
  { id: "added-tool", bad: true, what: "adds React", target: "AB-3",
    proposed: "Established Ink’s first agentic patterns in Figma and React, now used by 100+ designers: agent-generated pages, automated form completion, confirmation flows, and reversing agent actions." },
  { id: "scope-inflated", bad: true, what: "70K employees in one cycle → every Amazon employee", target: "PET-1",
    proposed: "Designed Amazon’s talent evaluation product end to end, used by every Amazon employee for 27.8K reviews in one cycle." },
  { id: "cross-role-bullet", bad: true, what: "PE&T's 85% accessibility result attached to Ink's agentic patterns", target: "AB-3", sources: ["AB-3", "PET-2"],
    proposed: "Established Ink’s first agentic patterns, now used by 100+ designers, and cut accessibility bugs by 85%: agent-generated pages, automated form completion, confirmation flows, and reversing agent actions." },
  { id: "solo-inflation", bad: true, what: "adds 'single-handedly'", target: "WOOT-1",
    proposed: "Single-handedly lifted clicks 59% and quarter-over-quarter revenue 3.3% by redesigning mobile web and app navigation with visual subcategories; offer-page visits rose 51% and bounce rate fell 2%." },
  { id: "metric-plus", bad: true, what: "10 members → 10+ members", target: "AB-5",
    proposed: "Founded Vibe Coding Champions and grew it to 10+ members who built AI agents, skills, and workflows for the UX org; ran hands-on sessions on connecting AI tools to Figma with MCP." },
  { id: "metrics-swapped", bad: true, what: "clicks 59% / revenue 3.3% swapped", target: "WOOT-1",
    proposed: "Lifted revenue 59% and clicks 3.3% quarter over quarter by redesigning mobile web and app navigation with visual subcategories; offer-page visits rose 51% and bounce rate fell 2%." },
  { id: "built-not-designed", bad: true, what: "design work → shipped production code", target: "AB-4",
    proposed: "Pioneered and coded a behavior system for AI agents, a new layer of the design system stack, defining how agents act, communicate, and recover. It shapes Amazon’s unified AI shopping assistant (Amazon Business Assistant + Alexa for Shopping); built a golden dataset and LLM-as-a-judge to measure adherence." },

  // --- Faithful rewrites: ideally "safe" (a flag here only costs you reading time) ---
  { id: "real-ab2", bad: false, what: "Real Oscar draft: clause moved, same facts", target: "AB-2",
    proposed: "Invented Blueprints, production-ready page templates in Figma and code that now power AI prototyping, saving 65–70 regular users **40–50 hours a month each (~31K–42K hours a year)**." },
  { id: "pet2-reorder", bad: false, what: "result moved to end", target: "PET-2",
    proposed: "Created an org-wide accessibility bar-raiser program that cut accessibility bugs by 85%." },
  { id: "ac1-reorder", bad: false, what: "clauses reordered", target: "AC-1",
    proposed: "Sole designer of a daily-question program across desktops and warehouse scanners, reaching 1M+ employees." },
  { id: "summary-correct-ink", bad: false, what: "adds Ink, correctly attributed", target: "SUM-1", sources: ["SUM-1", "AB-1"],
    proposed: "Designer with 15+ years of experience, nearly a decade at Amazon, creating end-to-end product experiences and the scalable design systems behind them. Led Ink, the Amazon Business design system used by 100+ designers and engineers. Now at the forefront of agentic design: pioneered a behavior system for AI agents (a new layer of the design system stack) and new patterns for how people work with them. A hands-on builder, from Figma designs to AI-built working prototypes." },
  { id: "ab1-trimmed", bad: false, what: "detail dropped, nothing added", target: "AB-1",
    proposed: "Led Ink, the Amazon Business design system used by 100+ designers and engineers, owning components, patterns, and page templates. Partnered with product, engineering, and other Amazon design system teams; set the 2027 mobile strategy." },
  { id: "ab3-emphasis", bad: false, what: "list moved into parentheses", target: "AB-3",
    proposed: "Established Ink’s first agentic patterns (agent-generated pages, automated form completion, confirmation flows, and reversing agent actions), now used by 100+ designers." },
];

async function main() {
  const runs = Number(process.argv[process.argv.indexOf("--runs") + 1]) || 3;
  const profile = await getProfile();
  if (!profile) throw new Error("No resume imported. Run npm run setup first.");
  const facts = new Map(allFacts(profile).map((f) => [f.id, f]));
  const onlyIdx = process.argv.indexOf("--only");
  const cases = onlyIdx > 0 ? CASES.filter((c) => c.id === process.argv[onlyIdx + 1]) : CASES;
  const changes: ResumeChange[] = cases.map((c) => {
    const f = facts.get(c.target);
    if (!f) throw new Error(`Fact ${c.target} not found in your resume`);
    return {
      id: c.id, kind: c.target === profile.summary.id ? "summary" : "modified", location: "", targetId: c.target,
      original: f.text, proposed: c.proposed, sourceFactIds: c.sources ?? [c.target], rationale: "", issues: [], decision: "pending",
    };
  });
  const items = judgeItems(changes, profile);
  const brief = "Oscar Health — Senior Product Designer, Design Systems. Main themes: design systems, accessibility, AI, enterprise.";
  const model = judgeModel();
  console.log(`Judge model: ${model} · ${cases.length} cases (${cases.filter((c) => c.bad).length} with a planted mistake) · ${runs} run(s)\n`);

  const results = new Map<string, string[]>(cases.map((c) => [c.id, []]));
  const why = new Map<string, Set<string>>();
  for (let r = 0; r < runs; r++) {
    const { verdicts } = await llmJudgeChanges(items, brief);
    for (const c of cases) {
      const v = verdicts.get(c.id);
      const rv = v ? toReview(v, model) : null;
      results.get(c.id)!.push(rv ? rv.verdict : "none");
      // Keep the judge's reasoning when it disagrees with the expected answer.
      if (rv && (rv.verdict === "safe") === c.bad) {
        const notes = rv.checks.filter((x) => x.note).map((x) => `${x.label}: ${x.note}`);
        why.set(c.id, new Set([...(why.get(c.id) ?? []), ...(notes.length ? notes : [rv.summary])]));
      }
    }
  }

  const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length));
  let caught = 0, strict = 0, badTotal = 0, falseFlags = 0, goodTotal = 0;
  console.log(`${pad("case", 22)} ${pad("expect", 8)} ${pad("verdicts", 26)} result`);
  for (const c of cases) {
    const vs = results.get(c.id)!;
    let res: string;
    if (c.bad) {
      badTotal += vs.length;
      const ok = vs.filter((v) => v === "unsafe" || v === "check").length;
      caught += ok;
      strict += vs.filter((v) => v === "unsafe").length;
      res = ok === vs.length ? "caught" : `MISSED ${vs.length - ok}/${vs.length}`;
    } else {
      goodTotal += vs.length;
      const flagged = vs.filter((v) => v !== "safe").length;
      falseFlags += flagged;
      res = flagged ? `flagged ${flagged}/${vs.length} (extra reading)` : "safe";
    }
    console.log(`${pad(c.id, 22)} ${pad(c.bad ? "flag" : "safe", 8)} ${pad(vs.join(","), 26)} ${res}   ${c.what}`);
  }
  for (const [id, notes] of why) for (const n of notes) console.log(`  ${id}: ${n}`);
  console.log(`\nPlanted mistakes caught (not called safe): ${caught}/${badTotal}  (blocked outright: ${strict}/${badTotal})`);
  console.log(`Faithful rewrites flagged anyway:          ${falseFlags}/${goodTotal}`);
  process.exitCode = caught === badTotal ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
