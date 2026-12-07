/* Pure functions shared by server and the review UI (no LLM imports). */
import type { ResumeChange, ResumeDoc } from "../types";

export function effectiveText(c: ResumeChange): string {
  return (c.editedText ?? c.proposed).trim();
}

export function applyChanges(original: ResumeDoc, changes: ResumeChange[]): ResumeDoc {
  const doc = structuredClone(original);
  for (const c of changes) {
    if (c.decision !== "accepted") continue;
    if (c.kind === "summary") {
      doc.summary = { ...doc.summary, text: effectiveText(c), status: c.userConfirmed ? "user_confirmed" : doc.summary.status };
    } else if (c.kind === "modified") {
      for (const e of doc.employers)
        for (const r of e.roles)
          r.bullets = r.bullets.map((b) => (b.id === c.targetId ? { ...b, text: effectiveText(c), status: c.userConfirmed ? "user_confirmed" : b.status } : b));
      doc.earlier = doc.earlier.map((er) => (er.fact.id === c.targetId ? { ...er, fact: { ...er.fact, text: effectiveText(c) } } : er));
      doc.skills = doc.skills.map((s) => (s.fact.id === c.targetId ? { ...s, fact: { ...s.fact, text: effectiveText(c) } } : s));
    } else if (c.kind === "reordered" && c.proposedOrder) {
      for (const e of doc.employers)
        for (const r of e.roles)
          if (r.id === c.targetId) {
            const byId = new Map(r.bullets.map((b) => [b.id, b]));
            r.bullets = c.proposedOrder.map((id) => byId.get(id)!).filter(Boolean);
          }
    } else if (c.kind === "skills" && c.proposedOrder) {
      const byId = new Map(doc.skills.map((s) => [s.id, s]));
      doc.skills = c.proposedOrder.map((id) => byId.get(id)!).filter(Boolean);
    } else if (c.kind === "removed") {
      for (const e of doc.employers) for (const r of e.roles) r.bullets = r.bullets.filter((b) => b.id !== c.targetId);
    }
  }
  return doc;
}

