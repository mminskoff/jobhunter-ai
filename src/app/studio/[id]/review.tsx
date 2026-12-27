"use client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { diffWords } from "diff";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { Rich } from "@/components/common";
import { PdfPages } from "@/components/pdf-pages";
import { applyChanges, effectiveText } from "@/lib/tailor/apply";
import { TRUST_ORDER, activeReview, trustLevel, type TrustLevel } from "@/lib/tailor/trust";
import { docText, screeningCoverage, type CoverageRow } from "@/lib/tailor/screening";
import type { JobAnalysis } from "@/lib/types";
import type { Fact, ResumeChange, ResumeDoc } from "@/lib/types";

export type ScreeningInput = {
  postingText: string;
  requirementsText: string;
  keywords: JobAnalysis["keywords"];
  parsed: { text: string; at: string } | null;
  judgeOn: boolean;
};

type ExportRow = { id: string; format: string; filename: string; pageCount: number | null; validation: { ok: boolean; missing: string[]; warnings: string[] }; createdAt: string };

function Diff({ a, b }: { a: string; b: string }) {
  const parts = diffWords(a.replace(/\*\*/g, ""), b.replace(/\*\*/g, ""));
  return (
    <span>
      {parts.map((p, i) =>
        p.added ? <ins key={i} className="bg-success-soft text-success no-underline">{p.value}</ins>
        : p.removed ? <del key={i} className="bg-danger-soft text-danger">{p.value}</del>
        : <span key={i}>{p.value}</span>,
      )}
    </span>
  );
}

const blocking = (c: ResumeChange) => c.issues.some((i) => i.severity === "block");

const TRUST_BADGE: Record<TrustLevel, { text: string; cls: string }> = {
  blocked: { text: "⛔ Judge found a problem", cls: "bg-danger-soft text-danger" },
  read: { text: "Read this one", cls: "bg-warning-soft text-warning" },
  edited: { text: "Your wording: not judged", cls: "bg-warning-soft text-warning" },
  skim: { text: "✓ Judge: safe to skim", cls: "bg-success-soft text-success" },
  order: { text: "Order only", cls: "bg-muted text-muted-foreground" },
};

function JudgeChecks({ c }: { c: ResumeChange }) {
  const active = activeReview(c);
  const r = active ?? c.review;
  if (!r) return null;
  const stale = !active;
  return (
    <div className={`text-xs space-y-0.5 ${stale ? "opacity-60" : ""}`} data-testid="judge-checks">
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {r.checks.map((ch) => (
          <span key={ch.key} className={ch.ok ? "text-success" : "text-danger font-medium"}>{ch.ok ? "✓" : "✗"} {ch.label}</span>
        ))}
        <span className="text-muted-foreground">Job fit {r.jobFit}/5</span>
      </div>
      {r.checks.filter((ch) => ch.ok && ch.note).map((ch) => <div key={ch.key} className="text-muted-foreground">{ch.label}: {ch.note}</div>)}
      {stale && <div className="text-muted-foreground">These checks were for the AI&apos;s wording, before your edit.</div>}
      {!stale && c.editedText !== undefined && <div className="text-muted-foreground">Checked against your edited wording.</div>}
    </div>
  );
}

export function ReviewClient({ versionId, status, base, initialChanges, problems: initialProblems, exports, screening }: {
  versionId: string; status: string; base: ResumeDoc; initialChanges: ResumeChange[]; problems: string[]; exports: ExportRow[]; screening?: ScreeningInput;
}) {
  const router = useRouter();
  const [changes, setChanges] = useState(initialChanges);
  const [err, setErr] = useState<string | null>(null);
  const [problems, setProblems] = useState(initialProblems);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const locked = status === "approved";
  const pendingCount = changes.filter((c) => c.decision === "pending").length;
  // Changes whenever the accepted text does, so the page view redraws.
  const docStamp = useMemo(() => {
    const key = changes.map((c) => `${c.id}:${c.decision}:${c.editedText ?? ""}`).join("|") + status + JSON.stringify(base);
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }, [changes, status, base]);

  // Right side previews every non-rejected change; pending ones are highlighted.
  const preview = useMemo(() => applyChanges(base, changes.map((c) => (c.decision === "rejected" ? c : { ...c, decision: "accepted" as const }))), [base, changes]);
  const byTarget = useMemo(() => new Map(changes.filter((c) => c.kind === "modified" || c.kind === "summary").map((c) => [c.targetId, c])), [changes]);
  const reorderBy = useMemo(() => new Map(changes.filter((c) => c.kind === "reordered" || c.kind === "skills").map((c) => [c.targetId, c])), [changes]);

  const act = async (body: object) => {
    setErr(null);
    try {
      const r = await api<{ proposal: { changes: ResumeChange[] }; error?: string }>(`/api/versions/${versionId}/change`, "POST", body);
      setChanges(r.proposal.changes);
    } catch (e) { setErr((e as Error).message); }
  };

  const Controls = ({ c }: { c: ResumeChange }) => (
    <div className="mt-1 space-y-1" data-testid={`change-${c.id}`}>
      {c.issues.length > 0 && (
        <ul className="text-xs space-y-0.5">
          {c.issues.map((i, k) => <li key={k} className={i.severity === "block" ? "text-danger" : "text-warning"}>{i.severity === "block" ? "⛔ Unsupported: " : "⚠ "}{i.message}</li>)}
        </ul>
      )}
      <div className="text-xs text-muted-foreground">Sources: {c.sourceFactIds.join(", ")}{c.rationale ? ` · ${c.rationale}` : ""}</div>
      {!locked && (
        <div className="flex flex-wrap gap-1.5 items-center text-xs">
          <Badge variant="outline" className={`border-transparent ${c.decision === "accepted" ? "bg-success-soft text-success" : c.decision === "rejected" ? "bg-secondary-hover text-muted-foreground" : "bg-warning-soft text-warning"}`}>{c.decision}</Badge>
          <Button variant="secondary" size="sm" disabled={blocking(c) && !c.userConfirmed} onClick={() => act({ type: "accept", changeId: c.id })}>Accept</Button>
          <Button variant="tertiary" size="sm" onClick={() => act({ type: "reject", changeId: c.id })}>Reject</Button>
          {(c.kind === "modified" || c.kind === "summary") && <Button variant="tertiary" size="sm" onClick={() => { setEditing(c.id); setDraft(effectiveText(c)); }}>Edit wording</Button>}
          {c.editedText !== undefined && <Button variant="tertiary" size="sm" onClick={() => act({ type: "restore", changeId: c.id })}>{c.userCreated ? "Restore original" : "Restore proposed"}</Button>}
          {blocking(c) && (
            <label className="inline-flex items-center gap-1 text-danger">
              <input type="checkbox" checked={Boolean(c.userConfirmed)} onChange={(e) => act({ type: "confirm", changeId: c.id, confirmed: e.target.checked })} />
              I confirm this is true
            </label>
          )}
        </div>
      )}
      {editing === c.id && (
        <div className="space-y-1">
          <Textarea aria-label="Edit wording" className="h-24 text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2"><Button size="sm" onClick={async () => { await act({ type: "edit", changeId: c.id, text: draft }); setEditing(null); }}>Save & re-check</Button><Button variant="tertiary" size="sm" onClick={() => setEditing(null)}>Cancel</Button></div>
        </div>
      )}
    </div>
  );

  const FactView = ({ f, side, prefix }: { f: Fact; side: "left" | "right"; prefix?: string }) => {
    const c = byTarget.get(f.id);
    const changed = c && c.decision !== "rejected";
    if (side === "left") return <span className={changed ? "bg-warning-soft" : ""}>{prefix}<Rich text={f.text} /></span>;
    return (
      <span>
        {prefix}
        {changed ? <Diff a={c.original} b={effectiveText(c)} /> : <Rich text={f.text} />}
        {c && Controls({ c })}
        {!c && !locked && editing !== `fact-${f.id}` && <button className="ml-1 inline-flex min-h-6 min-w-6 items-center justify-center rounded px-1.5 text-xs font-medium text-primary hover:bg-accent" onClick={() => { setEditing(`fact-${f.id}`); setDraft(f.text); }}>edit</button>}
        {editing === `fact-${f.id}` && (
          <span className="block space-y-1 mt-1">
            <Textarea aria-label={`Edit ${f.id}`} className="h-24 text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <span className="flex gap-2"><Button size="sm" onClick={async () => { await act({ type: "editFact", factId: f.id, text: draft }); setEditing(null); }}>Save as change</Button><Button variant="tertiary" size="sm" onClick={() => setEditing(null)}>Cancel</Button></span>
          </span>
        )}
      </span>
    );
  };

  const Doc = ({ doc, side }: { doc: ResumeDoc; side: "left" | "right" }) => (
    <div className="text-[13px]/5 leading-5 space-y-3">
      <div className="border-b-2 border-foreground pb-2">
        <div className="text-xl font-bold text-primary">{doc.contact.name}</div>
        <div className="text-muted-foreground">{doc.contact.headline}</div>
      </div>
      <p>{FactView({ f: doc.summary, side })}</p>
      <div className="text-xs font-bold tracking-widest text-primary">EXPERIENCE</div>
      {doc.employers.map((e) => (
        <div key={e.id} className="space-y-2">
          <div className="flex justify-between"><b className="text-base">{e.name}</b><span className="text-muted-foreground">{e.dates}</span></div>
          {e.roles.map((r) => {
            const rc = reorderBy.get(r.id);
            const origOrder = base.employers.flatMap((x) => x.roles).find((x) => x.id === r.id)?.bullets.map((b) => b.id) ?? [];
            return (
              <div key={r.id}>
                <div><b>{r.unit}</b> · {r.title}</div>
                {side === "right" && rc && <div className="text-xs bg-info-soft border border-info/20 rounded p-1.5 my-1">Reordered bullets: {rc.proposed}{Controls({ c: rc })}</div>}
                {side === "left" && rc && rc.decision !== "rejected" && <div className="text-xs text-info">order will change</div>}
                <ul className="list-disc pl-5 space-y-1">
                  {r.bullets.map((b, i) => {
                    const from = origOrder.indexOf(b.id);
                    return (
                      <li key={b.id}>
                        {side === "right" && from !== i && <Badge variant="outline" className="border-transparent bg-info-soft text-info mr-1">moved {from + 1}→{i + 1}</Badge>}
                        {FactView({ f: b, side })}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      ))}
      <div className="text-xs font-bold tracking-widest text-primary">{doc.earlierLabel.toUpperCase()}</div>
      <ul className="list-disc pl-5 space-y-1">{doc.earlier.map((er) => <li key={er.id}>{FactView({ f: er.fact, side, prefix: `${er.company} · ${er.title}, ${er.dates} — ` })}</li>)}</ul>
      <div className="text-xs font-bold tracking-widest text-primary">SKILLS</div>
      {side === "right" && reorderBy.get("skills") && <div className="text-xs bg-info-soft border border-info/20 rounded p-1.5">Reordered skill groups{Controls({ c: reorderBy.get("skills")! })}</div>}
      {doc.skills.map((s) => <div key={s.id} className="grid grid-cols-[110px_1fr] gap-2"><b>{s.label}</b>{FactView({ f: s.fact, side })}</div>)}
      <div className="text-xs font-bold tracking-widest text-primary">RECOGNITION · EDUCATION</div>
      <p className="text-foreground">{doc.recognition.map((f) => f.text).join(" · ")}</p>
      <p className="text-foreground">{doc.education.map((f) => f.text).join(" · ")}</p>
    </div>
  );

  // Where each fact lives, so a change can say "Amazon Business" instead of "AB-2".
  const where = useMemo(() => {
    const m = new Map<string, { label: string; text: string; group: string }>();
    m.set(base.summary.id, { label: "Summary", text: base.summary.text, group: "Summary" });
    for (const e of base.employers) for (const r of e.roles) {
      m.set(r.id, { label: `${r.unit} · ${r.title}`, text: "", group: r.id });
      for (const b of r.bullets) m.set(b.id, { label: `${r.unit} · ${r.title}`, text: b.text, group: r.id });
    }
    for (const er of base.earlier) m.set(er.fact.id, { label: `${er.company} (earlier experience)`, text: er.fact.text, group: er.id });
    for (const s of base.skills) {
      m.set(s.id, { label: `Skills · ${s.label}`, text: s.label, group: "skills" });
      m.set(s.fact.id, { label: `Skills · ${s.label}`, text: s.label, group: "skills" });
    }
    for (const f of [...base.recognition, ...base.education]) m.set(f.id, { label: "Recognition / education", text: f.text, group: "other" });
    return m;
  }, [base]);

  const short = (t: string, n = 90) => { const s = t.replace(/\*\*/g, ""); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

  const ChangeCard = ({ c }: { c: ResumeChange }) => {
    const isText = c.kind === "modified" || c.kind === "summary";
    const kindLabel = c.userCreated ? "Your edit" : isText ? "Reworded" : c.kind === "skills" ? "Skill order" : c.kind === "reordered" ? "Bullet order" : c.kind;
    const loc = where.get(c.targetId)?.label ?? c.location;
    // A claim built from several roles can attach one job's work to another; ask for a close look.
    const groups = new Set(c.sourceFactIds.filter((id) => id !== base.summary.id).map((id) => where.get(id)?.group).filter(Boolean));
    const mixed = isText && groups.size > 1;
    const t = trustLevel(c);
    return (
      <Card className={`block gap-0 py-0 p-3 space-y-2 ${t === "blocked" ? "border-danger/20" : ""}`} data-testid="change-card" data-trust={t}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className={`border-transparent ${isText ? "bg-accent text-accent-foreground" : "bg-info-soft text-info"}`}>{kindLabel}</Badge>
          <span className="font-medium text-foreground">{loc}</span>
          {isText && <Badge variant="outline" className={`border-transparent ${TRUST_BADGE[t].cls}`}>{TRUST_BADGE[t].text}</Badge>}
        </div>
        {isText && <p className="text-sm leading-6"><Diff a={c.original} b={effectiveText(c)} /></p>}
        {!isText && c.originalOrder && c.proposedOrder && (
          <ol className="text-sm space-y-0.5 list-decimal pl-5">
            {c.proposedOrder.map((id, i) => {
              const from = c.originalOrder!.indexOf(id);
              return (
                <li key={id} className={from !== i ? "" : "text-muted-foreground"}>
                  {from > i && <Badge variant="outline" className="border-transparent bg-success-soft text-success mr-1">↑ was {from + 1}</Badge>}
                  {from < i && from >= 0 && <Badge variant="outline" className="border-transparent bg-muted text-muted-foreground mr-1">↓ was {from + 1}</Badge>}
                  {short(where.get(id)?.text || id)}
                </li>
              );
            })}
          </ol>
        )}
        {!isText && !(c.originalOrder && c.proposedOrder) && <p className="text-sm text-foreground">{c.proposed}</p>}
        {mixed && <p className="text-xs text-warning">⚠ Combines facts from {groups.size} different roles. Check nothing is credited to the wrong job.</p>}
        {isText && <JudgeChecks c={c} />}
        {Controls({ c })}
      </Card>
    );
  };

  const [view, setView] = useState<"changes" | "full" | "pages" | "screening">("changes");
  const [pagesLayout, setPagesLayout] = useState<"both" | "tailored" | "original">("both");
  const [saving, setSaving] = useState(false);
  const coverage = useMemo(
    () => (screening ? screeningCoverage({ doc: preview, base, postingText: screening.postingText, requirementsText: screening.requirementsText, keywords: screening.keywords }) : []),
    [screening, preview, base],
  );

  const saveLine = async (factId: string, text: string) => {
    setSaving(true);
    const c = byTarget.get(factId);
    await act(c ? { type: "edit", changeId: c.id, text } : { type: "editFact", factId, text });
    setSaving(false);
    setEditing(null);
  };

  const STATUS: Record<CoverageRow["status"], { text: string; cls: string }> = {
    same: { text: "Their words", cls: "bg-success-soft text-success" },
    different: { text: "Related wording", cls: "bg-warning-soft text-warning" },
    dropped: { text: "Dropped in this version", cls: "bg-danger-soft text-danger" },
    unproven: { text: "Not on your resume", cls: "bg-muted text-muted-foreground" },
  };

  const CoverageLine = ({ r }: { r: CoverageRow }) => (
    <li className="py-2 space-y-1" data-testid="coverage-row" data-status={r.status}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline" className={`border-transparent ${STATUS[r.status].cls}`}>{STATUS[r.status].text}</Badge>
        <span className="font-medium">{r.label}</span>
        {r.mustHave && <Badge variant="outline" className="border-transparent bg-accent text-accent-foreground">must-have</Badge>}
      </div>
      <p className="text-xs text-muted-foreground">
        {r.status === "same" && <>Your resume uses the posting&apos;s wording: &ldquo;{r.postingPhrase}&rdquo;.</>}
        {r.status === "different" && <>The posting says &ldquo;{r.postingPhrase}&rdquo;; your resume says &ldquo;{r.resumePhrase}&rdquo;{r.fact ? ` (${r.fact.where})` : ""}. Use their words only if they describe what you did. Related terms can mean different things.</>}
        {r.status === "dropped" && <>Your original says &ldquo;{r.resumePhrase}&rdquo;{r.fact ? ` (${r.fact.where})` : ""}, but this version no longer does. Check whether a rewrite removed it.</>}
        {r.status === "unproven" && <>The posting asks for this (&ldquo;{r.postingPhrase}&rdquo;) and nothing on your resume shows it. Don&apos;t add it unless it&apos;s true; address it in a cover letter or interview instead.</>}
      </p>
      {r.status === "different" && r.fact && !locked && editing !== `scr-${r.fact.id}` && (
        <Button variant="tertiary" size="sm" onClick={() => { setEditing(`scr-${r.fact!.id}`); setDraft(r.fact!.text); }}>Edit this line</Button>
      )}
      {r.fact && editing === `scr-${r.fact.id}` && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Posting&apos;s wording: &ldquo;{r.postingPhrase}&rdquo;. {screening?.judgeOn ? "The judge re-checks your edit when you save (about $0.01)." : "No API key, so your edit won't be judged. Read it yourself."}</p>
          <Textarea aria-label="Edit line" className="h-24 text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" disabled={saving} onClick={() => saveLine(r.fact!.id, draft)}>{saving ? "Saving & checking…" : "Save as change"}</Button>
            <Button variant="tertiary" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      )}
    </li>
  );

  const ScreeningPanel = () => {
    if (!screening) return null;
    const must = coverage.filter((r) => r.mustHave);
    const count = (rows: CoverageRow[], st: CoverageRow["status"]) => rows.filter((r) => r.status === st).length;
    return (
      <div className="space-y-4" aria-label="Screening check">
        <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-2">
          <h2 className="text-sm font-semibold">How a screener sees this version</h2>
          <p className="text-xs text-muted-foreground">Applicant-tracking systems and AI screeners match your resume against the posting. Nobody outside knows their exact scoring, but matching the posting&apos;s own words, where true, helps both machines and recruiters. This never suggests adding anything you haven&apos;t done.</p>
          <p className="text-sm" data-testid="coverage-summary">
            <b>Must-haves:</b> {count(must, "same")} of {must.length} in their words · {count(must, "different")} related wording · {count(must, "dropped")} dropped · {count(must, "unproven")} not on your resume
          </p>
          <ul className="divide-y divide-border">{coverage.map((r) => <Fragment key={r.term}>{CoverageLine({ r })}</Fragment>)}</ul>
        </section>
        <details className="rounded-2xl border bg-card text-card-foreground shadow-card p-4" data-testid="parser-view">
          <summary className="text-sm font-semibold cursor-pointer">What a parser reads</summary>
          <p className="text-xs text-muted-foreground my-2">
            {screening.parsed
              ? `Text pulled from your exported PDF (${new Date(screening.parsed.at).toLocaleString()}). Export again after changing anything.`
              : "Preview of this version as plain text. After you approve and export, this shows the text pulled from the real PDF."}
          </p>
          <pre className="text-xs whitespace-pre-wrap bg-muted rounded p-3 max-h-[480px] overflow-auto">{screening.parsed?.text ?? docText(preview)}</pre>
        </details>
      </div>
    );
  };
  const textChanges = changes
    .filter((c) => c.kind === "modified" || c.kind === "summary")
    .sort((a, b) => TRUST_ORDER[trustLevel(a)] - TRUST_ORDER[trustLevel(b)]);
  const tally = textChanges.reduce((m, c) => { const t = trustLevel(c); m[t] = (m[t] ?? 0) + 1; return m; }, {} as Partial<Record<TrustLevel, number>>);
  const judged = textChanges.some((c) => c.review);
  const orderChanges = changes.filter((c) => !(c.kind === "modified" || c.kind === "summary"));

  const pending = changes.filter((c) => c.decision === "pending").length;
  const blocked = changes.filter((c) => blocking(c) && !c.userConfirmed && c.decision !== "rejected").length;
  const acceptedUnsupported = changes.filter((c) => c.decision === "accepted" && blocking(c) && !c.userConfirmed).length;
  const approveBlockers = [
    pending ? `${pending} ${pending === 1 ? "change is" : "changes are"} still pending: accept or reject each one${blocked ? "" : " (or use “Accept all changes with no issues”)"}.` : "",
    acceptedUnsupported ? `${acceptedUnsupported} accepted ${acceptedUnsupported === 1 ? "change has" : "changes have"} unsupported claims: edit or confirm ${acceptedUnsupported === 1 ? "it" : "them"}.` : "",
  ].filter(Boolean);
  const exported = exports.length > 0;
  const step = !locked ? (approveBlockers.length ? 1 : 2) : exported ? 4 : 3;
  const STEPS = ["Decide each change", "Approve", "Export", "Apply on the company site"];

  return (
    <div className="space-y-4">
      <Card className="block gap-0 py-0 p-3 flex flex-wrap items-center gap-3 sticky top-0 z-10">
        <span className="text-sm">{changes.length} changes · {pending} pending · <span className={blocked ? "text-danger" : ""}>{blocked} unsupported</span></span>
        {!locked && <Button variant="secondary" onClick={() => act({ type: "acceptAllSafe" })}>Accept all changes with no issues</Button>}
        {!locked && (
          <Button data-testid="approve" disabled={busy || approveBlockers.length > 0} title={approveBlockers.join(" ")} onClick={async () => {
 setBusy(true); setErr(null);
 try { await api(`/api/versions/${versionId}/approve`); setProblems([]); router.refresh(); }
 catch (e) { setErr((e as Error).message); setProblems((e as Error).message.split(/(?<=\.)\s/)); }
 finally { setBusy(false); }
 }}>{approveBlockers.length ? `Decide ${pending || acceptedUnsupported} ${(pending || acceptedUnsupported) === 1 ? "change" : "changes"} to approve` : "Approve final draft"}</Button>
        )}
        {locked && (
          <Button data-testid="export" disabled={busy} onClick={async () => {
 setBusy(true); setErr(null);
 try { await api(`/api/versions/${versionId}/export`); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
 }}>{busy ? "Exporting…" : "Export PDF + DOCX"}</Button>
        )}
        {locked && <Badge variant="outline" className="border-transparent bg-success-soft text-success">Approved — locked</Badge>}
        <ol className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-label="Steps" data-testid="steps">
          {STEPS.map((label, n) => (
            <li key={label} aria-current={step === n + 1 ? "step" : undefined} className={step === n + 1 ? "font-semibold text-primary" : step > n + 1 ? "text-success" : "text-muted-foreground"}>
              {step > n + 1 ? "✓" : `${n + 1}.`} {label}
            </li>
          ))}
        </ol>
        <p className="basis-full text-xs text-muted-foreground" data-testid="next-step">
          {step === 1 && approveBlockers.join(" ")}
          {step === 2 && "Ready. Approving locks this resume so nothing else can change it; then you export."}
          {step === 3 && "Approved and locked. Export makes the PDF and Word files and checks every fact in them."}
          {step === 4 && "Exported. Open the posting from the job page, use pre-fill, check everything, and submit it yourself."}
        </p>
      </Card>
      <ErrorNote text={err} />
      {/* "still pending" is shown live next to the Approve button, so only other saved problems appear here. */}
      {!err && <ErrorNote text={problems.filter((p) => !/still pending/.test(p)).join(" ") || null} />}
      {exports.length > 0 && (
        <Card className="block gap-0 py-0 p-3 text-sm space-y-1" data-testid="exports">
          <div className="font-medium">Exports</div>
          {exports.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a className="min-w-0 break-all py-1 text-primary underline" href={`/api/exports/${e.id}`}>{e.filename}</a>
              <Badge variant="outline" className={`border-transparent ${e.validation.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>{e.validation.ok ? "validated" : "validation failed"}</Badge>
              {e.pageCount != null && <span className="text-xs text-muted-foreground">{e.pageCount} pages</span>}
              {e.validation.missing.length > 0 && <span className="text-xs text-danger">missing: {e.validation.missing.join(", ")}</span>}
              {e.validation.warnings.map((w, i) => <span key={i} className="text-xs text-warning">{w}</span>)}
            </div>
          ))}
        </Card>
      )}
      <Tabs value={view} onValueChange={(v) => setView(v as typeof view)}>
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="changes">Changes only ({changes.length})</TabsTrigger>
          <TabsTrigger value="full">Full resume side by side</TabsTrigger>
          <TabsTrigger value="pages">Pages</TabsTrigger>
          {screening && <TabsTrigger value="screening">Screening check</TabsTrigger>}
        </TabsList>
      </Tabs>
      {view === "changes" && (
        <div className="space-y-4" aria-label="Changes only">
          {changes.length === 0 && <p className="text-sm text-muted-foreground">No changes proposed. The tailored resume is identical to the original.</p>}
          {textChanges.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Wording changes ({textChanges.length})</h2>
              <p className="text-sm" data-testid="trust-summary">
                {judged ? (
                  <>
                    <b>Read closely: {(tally.blocked ?? 0) + (tally.read ?? 0) + (tally.edited ?? 0)}</b>
                    {(tally.blocked ?? 0) > 0 && <span className="text-danger"> ({tally.blocked} with a problem)</span>}
                    {" · "}<span className="text-success">Safe to skim: {tally.skim ?? 0}</span>
                    <span className="text-xs text-muted-foreground"> · The judge checks each rewrite against your resume for support, the right job, exact numbers, inflation and meaning. Problems are listed first.</span>
                  </>
                ) : (
                  <span className="text-warning">No judge review on this draft. Read every wording change.</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground"><del className="bg-danger-soft text-danger">removed</del> · <ins className="bg-success-soft text-success no-underline">added</ins> · everything else is unchanged from your resume.</p>
              {textChanges.map((c) => <Fragment key={c.id}>{ChangeCard({ c })}</Fragment>)}
            </section>
          )}
          {orderChanges.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Order changes ({orderChanges.length}) — same text, new position</h2>
              {orderChanges.map((c) => <Fragment key={c.id}>{ChangeCard({ c })}</Fragment>)}
            </section>
          )}
        </div>
      )}
      {view === "screening" && ScreeningPanel()}
      {view === "pages" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground" data-testid="pages-note">
            {locked
              ? "The approved resume as it will export, next to your original."
              : `What approving now would produce: accepted changes only.${pendingCount ? ` ${pendingCount} pending ${pendingCount === 1 ? "change isn't" : "changes aren't"} included yet.` : ""} Updates as you accept, reject or edit.`}
          </p>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Page size">
            {([["both", "Side by side"], ["tailored", "New only, large"], ["original", "Original only, large"]] as const).map(([k, l]) => (
              <Button key={k} size="sm" variant={pagesLayout === k ? "default" : "secondary"} aria-pressed={pagesLayout === k} onClick={() => setPagesLayout(k)}>{l}</Button>
            ))}
            <a className="ml-auto text-sm text-primary underline" href={`/api/versions/${versionId}/preview?v=${docStamp}`} target="_blank" rel="noreferrer">Open new PDF ↗</a>
          </div>
          <div className={pagesLayout === "both" ? "grid gap-6 md:grid-cols-2" : "mx-auto max-w-4xl"}>
            {pagesLayout !== "tailored" && <section aria-label="Original resume pages"><h3 className="mb-2 text-xs font-medium text-muted-foreground">{pagesLayout === "both" ? "LEFT — " : ""}ORIGINAL (your resume, unchanged)</h3><PdfPages key={`o-${pagesLayout}`} src="/api/profile/original" label="Original resume" /></section>}
            {pagesLayout !== "original" && <section aria-label="Tailored resume pages"><h3 className="mb-2 text-xs font-medium text-muted-foreground">{pagesLayout === "both" ? "RIGHT — " : ""}NEW {locked ? "(approved)" : "(tailored draft)"}</h3><PdfPages key={`t-${pagesLayout}`} src={`/api/versions/${versionId}/preview?v=${docStamp}`} label="Tailored resume" /></section>}
          </div>
        </div>
      )}
      {view === "full" && (
        <div className="grid grid-cols-2 gap-4">
          <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4" aria-label="Original resume"><div className="text-xs font-medium text-muted-foreground mb-3">LEFT — ORIGINAL (unchanged)</div>{Doc({ doc: base, side: "left" })}</section>
          <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4" aria-label="Tailored resume"><div className="text-xs font-medium text-muted-foreground mb-3">RIGHT — PROPOSED (green = added, red = removed, blue = moved)</div>{Doc({ doc: preview, side: "right" })}</section>
        </div>
      )}
    </div>
  );
}
