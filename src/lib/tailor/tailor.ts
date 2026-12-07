/* Resume Tailor — builds a reviewable proposal (never edits the original). */
import type { Job } from "@prisma/client";
import { allFacts } from "../profile/parse";
import { conceptHits, conceptLabel, DOMAINS, SKILL_CONCEPTS } from "../match/taxonomy";
import { profileEvidence } from "../match/score";
import { classifyRole, detectSeniority } from "../roles";
import type { Fact, JobAnalysis, MasterProfile, ResumeChange, ResumeDoc, TailorProposal } from "../types";
import { checkClaim, hasBlocking } from "./validate";
import { applyChanges, effectiveText } from "./apply";
export { applyChanges, effectiveText };
import { describeLlmError, llmJudgeChanges, llmTailor, LlmUnavailable, type JudgeItem } from "./llm";
import { applyReview, reapplyReview, toReview } from "./trust";

export function analyzeJob(job: Pick<Job, "title" | "description" | "requirements" | "preferred">, profile: MasterProfile): JobAnalysis {
  const text = `${job.title}\n${job.description}`;
  const reqs: string[] = [...safeArr(job.requirements), ...safeArr(job.preferred)];
  const hits = conceptHits(text, SKILL_CONCEPTS);
  const reqHits = conceptHits(reqs.join("\n"), SKILL_CONCEPTS);
  const ev = profileEvidence(profile);
  const keywords = [...hits]
    .map(([term, n]) => ({ term, weight: Math.min(3, n) + (reqHits.has(term) ? 2 : 0), inProfile: ev.skills.has(term) }))
    .sort((a, b) => b.weight - a.weight);
  return {
    keywords,
    domains: [...conceptHits(text, DOMAINS).keys()],
    topRequirements: (reqs.length ? reqs : safeArr(job.description.split("\n").filter((l) => l.startsWith("•")).map((l) => l.slice(2)))).slice(0, 8),
    seniority: detectSeniority(job.title),
    roleFamily: classifyRole(job.title),
  };
}

function safeArr(v: unknown): string[] {
  if (Array.isArray(v)) return v as string[];
  try {
    const p = JSON.parse(String(v));
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

export function relevance(text: string, analysis: JobAnalysis): number {
  const w = new Map(analysis.keywords.map((k) => [k.term, k.weight]));
  let s = 0;
  for (const [id, n] of conceptHits(text, SKILL_CONCEPTS)) s += (w.get(id) ?? 0) * Math.min(2, n);
  return s;
}

function factIndex(p: MasterProfile): Map<string, Fact> {
  return new Map(allFacts(p).map((f) => [f.id, f]));
}

export function verifiedProfileText(p: MasterProfile): string {
  return allFacts(p)
    .filter((f) => f.status === "verified" || f.status === "user_confirmed")
    .map((f) => f.text)
    .concat([p.contact.headline, ...p.employers.flatMap((e) => [e.name, ...e.roles.flatMap((r) => [r.unit, r.title])]), ...p.earlier.flatMap((e) => [e.company, e.title]), ...p.skills.map((s) => s.label)])
    .join("\n");
}

/** Deterministic reorders: bullets within each role and skill groups, by relevance. */
function reorderChanges(p: MasterProfile, analysis: JobAnalysis, llmOrder?: { roles: Map<string, string[]>; skills?: string[] }): ResumeChange[] {
  const changes: ResumeChange[] = [];
  for (const e of p.employers)
    for (const r of e.roles) {
      if (r.bullets.length < 2) continue;
      const orig = r.bullets.map((b) => b.id);
      let proposed = llmOrder?.roles.get(r.id)?.filter((id) => orig.includes(id));
      if (!proposed || proposed.length !== orig.length)
        proposed = [...r.bullets].map((b, i) => ({ id: b.id, s: relevance(b.text, analysis), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.id);
      if (proposed.join() !== orig.join())
        changes.push({
          id: `reorder-${r.id}`,
          kind: "reordered",
          location: `${r.unit} · bullet order`,
          targetId: r.id,
          original: orig.join(" → "),
          proposed: proposed.join(" → "),
          originalOrder: orig,
          proposedOrder: proposed,
          sourceFactIds: orig,
          rationale: "Moves the bullets most relevant to this job to the top of the role. Wording unchanged.",
          issues: [],
          decision: "pending",
        });
    }
  const sOrig = p.skills.map((s) => s.id);
  let sProp = llmOrder?.skills?.filter((id) => sOrig.includes(id));
  if (!sProp || sProp.length !== sOrig.length)
    sProp = p.skills.map((s, i) => ({ id: s.id, s: relevance(`${s.label} ${s.fact.text}`, analysis), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.id);
  if (sProp.join() !== sOrig.join())
    changes.push({
      id: "reorder-skills",
      kind: "skills",
      location: "Skills · group order",
      targetId: "skills",
      original: sOrig.join(" → "),
      proposed: sProp.join(" → "),
      originalOrder: sOrig,
      proposedOrder: sProp,
      sourceFactIds: sOrig,
      rationale: "Puts the skill groups this job emphasizes first. Wording unchanged.",
      issues: [],
      decision: "pending",
    });
  return changes;
}

function factLocation(p: MasterProfile, id: string): string {
  if (id === p.summary.id) return "Summary";
  for (const e of p.employers) for (const r of e.roles) if (r.bullets.some((b) => b.id === id)) return `${r.unit} · bullet`;
  const er = p.earlier.find((x) => x.fact.id === id);
  if (er) return `${er.company} · earlier experience`;
  const sk = p.skills.find((x) => x.fact.id === id);
  if (sk) return `Skills · ${sk.label}`;
  return id;
}

/** Employer and role a fact came from, so the judge can catch work credited to the wrong job. */
export function sourceLabel(p: MasterProfile, id: string): string {
  if (id === p.summary.id) return "Original summary";
  for (const e of p.employers) for (const r of e.roles) if (r.bullets.some((b) => b.id === id)) return `${e.name} / ${r.unit} — ${r.title}`;
  const er = p.earlier.find((x) => x.fact.id === id);
  if (er) return `${er.company} — ${er.title} (earlier experience)`;
  const sk = p.skills.find((x) => x.fact.id === id);
  if (sk) return `Skills · ${sk.label}`;
  return "Other";
}

/** Short description of the job for the judge's job-fit rating. */
export function jobBrief(job: { companyName: string; title: string }, analysis: JobAnalysis): string {
  const top = analysis.keywords.slice().sort((a, b) => b.weight - a.weight).slice(0, 8).map((k) => conceptLabel(k.term));
  return `${job.companyName} — ${job.title}. Main themes: ${top.join(", ")}.`;
}

export function judgeItems(changes: ResumeChange[], profile: MasterProfile): JudgeItem[] {
  const facts = factIndex(profile);
  return changes
    .filter((c) => c.kind === "modified" || c.kind === "summary")
    .map((c) => ({
      id: c.id,
      location: c.kind === "summary" ? "Summary" : sourceLabel(profile, c.targetId),
      original: c.original,
      proposed: c.editedText ?? c.proposed,
      sources: c.sourceFactIds.map((id) => ({ id, from: sourceLabel(profile, id), text: facts.get(id)?.text ?? "(missing fact)" })),
    }));
}

/** Runs the judge over text changes. Never throws: if the judge is unavailable, every change is flagged to read. */
export async function judgeChanges(changes: ResumeChange[], profile: MasterProfile, jobBrief: string): Promise<{ changes: ResumeChange[]; note?: string }> {
  const items = judgeItems(changes, profile);
  if (!items.length) return { changes };
  try {
    const { verdicts, model } = await llmJudgeChanges(items, jobBrief);
    return {
      changes: changes.map((c) => {
        if (c.kind !== "modified" && c.kind !== "summary") return c;
        const v = verdicts.get(c.id);
        return applyReview(c, v ? toReview(v, model) : undefined);
      }),
    };
  } catch (e) {
    return {
      changes: changes.map((c) => (c.kind === "modified" || c.kind === "summary" ? { ...c, issues: [...c.issues, { severity: "warn" as const, message: "Judge unavailable. Read this one yourself." }] } : c)),
      note: `Trust judge unavailable (${describeLlmError(e)}); deterministic checks still applied.`,
    };
  }
}

export async function buildProposal(job: Job, profile: MasterProfile): Promise<{ analysis: JobAnalysis; proposal: TailorProposal }> {
  const analysis = analyzeJob(job, profile);
  const facts = factIndex(profile);
  const profileText = verifiedProfileText(profile);
  const notes: string[] = [];

  const missing = analysis.keywords.filter((k) => !k.inProfile).map((k) => conceptLabel(k.term));
  if (missing.length) notes.push(`Not evidenced in your verified resume (not added): ${missing.join(", ")}.`);

  // Try the LLM path first; fall back to deterministic on any failure.
  try {
    const factLines = allFacts(profile)
      .filter((f) => f.status === "verified" || f.status === "user_confirmed")
      .map((f) => `${f.id} | ${factLocation(profile, f.id)} | ${f.text}`)
      .join("\n");
    const roles = profile.employers.flatMap((e) => e.roles.map((r) => `${r.id}: ${r.unit} — bullets ${r.bullets.map((b) => b.id).join(", ")}`)).join("\n");
    const { out, model } = await llmTailor({
      jobText: `${job.companyName} — ${job.title}\n\n${job.description}`.slice(0, 60000),
      analysis: `Keywords (weight, inProfile): ${analysis.keywords.map((k) => `${conceptLabel(k.term)} (${k.weight}, ${k.inProfile})`).join("; ")}\nDomains: ${analysis.domains.join(", ")}\nRoles:\n${roles}\nSkill groups: ${profile.skills.map((s) => `${s.id}=${s.label}`).join(", ")}`,
      facts: factLines,
      jobId: job.id,
    });
    const changes: ResumeChange[] = [];
    if (out.summary && out.summary.text.trim() && out.summary.text.trim() !== profile.summary.text.trim()) {
      changes.push({
        id: "summary",
        kind: "summary",
        location: "Summary",
        targetId: profile.summary.id,
        original: profile.summary.text,
        proposed: out.summary.text.trim(),
        sourceFactIds: out.summary.sourceFactIds,
        rationale: out.summary.rationale,
        issues: checkClaim({ text: out.summary.text, sourceFactIds: out.summary.sourceFactIds, facts, profileText }),
        decision: "pending",
      });
    }
    for (const r of out.bulletRewrites) {
      const f = facts.get(r.factId);
      if (!f || r.text.trim() === f.text.trim()) continue;
      const src = r.sourceFactIds.length ? r.sourceFactIds : [r.factId];
      changes.push({
        id: `mod-${r.factId}`,
        kind: "modified",
        location: factLocation(profile, r.factId),
        targetId: r.factId,
        original: f.text,
        proposed: r.text.trim(),
        sourceFactIds: src,
        rationale: r.rationale,
        issues: checkClaim({ text: r.text, sourceFactIds: src, facts, profileText }),
        decision: "pending",
      });
    }
    // LLM-as-judge: a cited ID alone does not prove support, so each rewrite is reviewed against its sources.
    const judged = await judgeChanges(changes, profile, jobBrief(job, analysis));
    changes.splice(0, changes.length, ...judged.changes);
    if (judged.note) notes.push(judged.note);
    const llmOrder = { roles: new Map(out.roleBulletOrder.map((r) => [r.roleId, r.factIds])), skills: out.skillGroupOrder };
    changes.push(...reorderChanges(profile, analysis, llmOrder));
    notes.push(...out.notes);
    const blocked = changes.filter((c) => hasBlocking(c.issues)).length;
    if (blocked) notes.push(`${blocked} proposed change(s) were flagged as unsupported and cannot be accepted unless edited or confirmed by you.`);
    return { analysis, proposal: { method: "llm", model, changes, notes } };
  } catch (e) {
    notes.unshift(
      e instanceof LlmUnavailable
        ? "Deterministic mode (no LLM key): verified bullets and skill groups reordered by relevance. Wording is unchanged — edit any bullet yourself in review."
        : `LLM tailoring failed (${describeLlmError(e)}). Fell back to deterministic reordering.`,
    );
    return { analysis, proposal: { method: "deterministic", changes: reorderChanges(profile, analysis), notes } };
  }
}

/* ---------- Applying decisions ---------- */

/** Re-run deterministic checks for an edited change. */
export function revalidateChange(c: ResumeChange, profile: MasterProfile): ResumeChange {
  if (c.kind === "reordered" || c.kind === "skills") return c;
  const issues = checkClaim({ text: effectiveText(c), sourceFactIds: c.sourceFactIds, facts: factIndex(profile), profileText: verifiedProfileText(profile) });
  // Judge findings apply only to the exact wording they reviewed (proposed text, or a judged edit).
  const legacy = c.editedText === undefined ? c.issues.filter((i) => i.message.startsWith("Semantic")) : [];
  return reapplyReview({ ...c, issues: [...issues, ...legacy] });
}

export function canAccept(c: ResumeChange): { ok: boolean; reason?: string } {
  if (hasBlocking(c.issues) && !c.userConfirmed)
    return { ok: false, reason: "This change has unsupported claims. Edit it until checks pass, or confirm it's true." };
  return { ok: true };
}

/** Final gate before approval/export: every displayed claim must be verified or user-confirmed. */
export function validateFinalDoc(doc: ResumeDoc, changes: ResumeChange[]): string[] {
  const problems: string[] = [];
  const pending = changes.filter((c) => c.decision === "pending");
  if (pending.length) problems.push(`${pending.length} change(s) still pending — accept or reject each before approving.`);
  for (const c of changes) if (c.decision === "accepted" && hasBlocking(c.issues) && !c.userConfirmed) problems.push(`Accepted change at ${c.location} has unresolved unsupported claims.`);
  const facts = allFacts({ ...doc, additions: [] });
  for (const f of facts) if (f.status === "ai_suggestion" || f.status === "unverified") problems.push(`${f.id} is ${f.status.replace("_", " ")} — verify it in the Master Profile or remove it.`);
  if (!doc.employers.length) problems.push("Resume has no experience section.");
  return problems;
}
