"use client";
import { celebrate, celebrationFor } from "@/lib/celebrate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "lucide-react";
import { api, ErrorNote } from "@/components/client";
import { APPLICATION_STATUSES } from "@/lib/types";
import { FOLLOWED_UP_NOTE } from "@/lib/apps/followups";

/** Creates a tailored draft. `again` is the small header version shown once a draft already exists. */
export function TailorButton({ jobId, llm, disabled, again }: { jobId: string; llm: boolean; disabled: boolean; again?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button data-testid={again ? "tailor-again" : "tailor"} variant={again ? "tertiary" : "default"} size={again ? "sm" : "default"} disabled={busy || disabled} title={disabled ? "Add a full description first" : ""} onClick={async () => {
 setBusy(true); setErr(null);
 try { const r = await api<{ versionId: string }>(`/api/jobs/${jobId}/tailor`); router.push(`/studio/${r.versionId}`); }
 catch (e) { setErr((e as Error).message); setBusy(false); }
 }}>{busy ? (llm ? "Tailoring with LLM…" : "Tailoring…") : again ? "Tailor again" : "Tailor resume"}</Button>
      {!again && <span className="text-xs text-muted-foreground">{llm ? "AI rewrite, then every claim is checked" : "Basic mode (no AI key set)"}</span>}
      {err && <span className="text-xs text-danger max-w-xs text-right" role="alert">{err}</span>}
    </div>
  );
}

export function DescriptionEditor({ jobId, initial }: { jobId: string; initial: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button variant="tertiary" onClick={() => setOpen(true)}>Edit description</Button>;
  return (
    <div className="fixed inset-0 bg-foreground/30 z-10 flex items-center justify-center p-8">
      <Card className="block gap-0 py-0 p-4 w-full max-w-3xl space-y-2">
        <h2>Edit description</h2>
        <Textarea aria-label="Description" className="h-96 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
        <ErrorNote text={err} />
        <div className="flex justify-end gap-2">
          <Button variant="tertiary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={async () => { try { await api(`/api/jobs/${jobId}`, "PATCH", { description: text }); setOpen(false); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Save & rescore</Button>
        </div>
      </Card>
    </div>
  );
}

/** Status, applied date, notes and history. The guided Apply flow above handles the steps. */
export function ApplicationPanel(props: {
  jobId: string; status: string; notes: string; appliedAt: string; flagged: boolean; followUpDue: boolean;
  history: { id: string; from: string | null; to: string; at: string; note: string | null }[];
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(props.notes);
  // Bounce can add a note while this page is open. Pick it up, so the next edit here doesn't erase it.
  const [savedNotes, setSavedNotes] = useState(props.notes);
  if (props.notes !== savedNotes) { setSavedNotes(props.notes); if (notes === savedNotes) setNotes(props.notes); }
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const post = async (body: { status?: string; note?: string; notes?: string; flagged?: boolean; appliedAt?: string | null }) => {
    setErr(null); setSaved(false);
    try { await api(`/api/applications/${props.jobId}`, "POST", body); setSaved(true); celebrate(body.note === FOLLOWED_UP_NOTE ? "followup" : body.status ? celebrationFor(props.status, body.status) : null); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5 space-y-3" aria-label="Tracking">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Tracking</h2>
        <div className="flex items-center gap-1.5">
          {(props.flagged || props.followUpDue) && (
            <Button size="sm" variant="secondary" data-testid="followed-up" onClick={() => post({ status: props.status, note: FOLLOWED_UP_NOTE })}>I followed up</Button>
          )}
          <Button size="sm" variant={props.flagged ? "secondary" : "tertiary"} aria-pressed={props.flagged} data-testid="flag-toggle"
            className={props.flagged ? "bg-warning-soft text-warning hover:bg-warning-soft" : ""}
            onClick={() => post({ flagged: !props.flagged })}>
            <Flag className={`size-3.5 ${props.flagged ? "fill-current" : ""}`} />{props.flagged ? "Flagged" : "Flag"}
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <div>
          <Label htmlFor="status" className="mb-1 text-xs text-muted-foreground">Status</Label>
          <NativeSelect id="status" data-testid="status-select" value={props.status} onChange={(e) => post({ status: e.target.value })}>
            {APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </NativeSelect>
        </div>
        <div>
          <Label htmlFor="appliedAt" className="mb-1 text-xs text-muted-foreground">Applied on</Label>
          <Input id="appliedAt" type="date" key={props.appliedAt} defaultValue={props.appliedAt} onBlur={(e) => e.target.value !== props.appliedAt && post({ appliedAt: e.target.value || null })} />
        </div>
      </div>
      <div>
        <Label htmlFor="notes" className="mb-1 text-xs text-muted-foreground">Notes (recruiter, referral, follow-ups)</Label>
        <Textarea id="notes" className="h-20" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== props.notes && post({ notes })} />
        {saved && <span className="text-xs text-success">Saved</span>}
      </div>
      <ErrorNote text={err} />
      {props.history.length > 0 && (
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">History ({props.history.length})</summary>
          <ul className="mt-1 space-y-0.5">{props.history.map((h) => <li key={h.id}>{new Date(h.at).toLocaleString()}: {h.from === h.to ? h.note : <>{h.from ? `${h.from} → ` : ""}{h.to}{h.note ? ` (${h.note})` : ""}</>}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

/** Records that you submitted on the company's site. It only updates your tracker. */
export function MarkAppliedButton({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button variant="secondary" data-testid="mark-applied" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { await api(`/api/applications/${jobId}`, "POST", { status: "Applied" }); celebrate("applied"); router.refresh(); } catch (e) { setErr((e as Error).message); setBusy(false); }
      }}>{busy ? "Saving…" : "I submitted it: mark as Applied"}</Button>
      <ErrorNote text={err} />
    </span>
  );
}

/** A few things to have ready before pressing Submit. Saved with the application. */
export function ChecklistItems({ jobId, keys, checklist, labels }: { jobId: string; keys: string[]; checklist: Record<string, boolean>; labels: Record<string, string> }) {
  const router = useRouter();
  return (
    <div className="space-y-1 pt-1">
      {keys.map((k) => (
        <label key={k} className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" className="mt-0.5" checked={Boolean(checklist[k])} onChange={async (e) => { await api(`/api/applications/${jobId}`, "POST", { checklist: { [k]: e.target.checked } }).catch(() => undefined); router.refresh(); }} />
          <span>{labels[k]}</span>
        </label>
      ))}
    </div>
  );
}

/** Your own interview notes for this job: questions to ask and what you heard on each call. Saved when you click away. */
export function InterviewNotesCard(props: { jobId: string; questions: string; notes: string }) {
  const router = useRouter();
  const [questions, setQuestions] = useState(props.questions);
  const [notes, setNotes] = useState(props.notes);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const save = async (field: "interviewQuestions" | "interviewNotes", value: string, before: string) => {
    if (value === before) return;
    setErr(null); setSaved(null);
    try { await api(`/api/applications/${props.jobId}`, "POST", { [field]: value }); setSaved(field); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section id="interview-notes" className="scroll-mt-6 space-y-3 rounded-2xl border bg-card p-5 text-card-foreground shadow-card" aria-label="Interview notes" data-testid="interview-notes">
      <div>
        <h2>Interview notes</h2>
        <p className="text-xs text-muted-foreground">Yours only. Saved when you click away.</p>
      </div>
      <div>
        <Label htmlFor="interview-questions" className="mb-1 text-[13px]">Questions to ask, one per line</Label>
        <Textarea id="interview-questions" data-testid="interview-questions" className="min-h-28 text-sm leading-relaxed" value={questions} onChange={(e) => setQuestions(e.target.value)} onBlur={() => save("interviewQuestions", questions, props.questions)} />
        {saved === "interviewQuestions" && <span className="text-xs text-success">Saved</span>}
      </div>
      <div>
        <Label htmlFor="interview-call-notes" className="mb-1 text-[13px]">Call notes</Label><p className="mb-1.5 text-xs text-muted-foreground">Who you spoke with, what they said, next steps</p>
        <Textarea id="interview-call-notes" data-testid="interview-call-notes" className="min-h-40 text-sm leading-relaxed" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => save("interviewNotes", notes, props.notes)} />
        {saved === "interviewNotes" && <span className="text-xs text-success">Saved</span>}
      </div>
      <ErrorNote text={err} />
    </section>
  );
}
