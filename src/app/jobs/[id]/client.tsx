"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { APPLICATION_STATUSES } from "@/lib/types";

/** Creates a tailored draft. `again` is the small header version shown once a draft already exists. */
export function TailorButton({ jobId, llm, disabled, again }: { jobId: string; llm: boolean; disabled: boolean; again?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button data-testid={again ? "tailor-again" : "tailor"} variant={again ? "ghost" : "default"} size={again ? "sm" : "default"} disabled={busy || disabled} title={disabled ? "Add a full description first" : ""} onClick={async () => {
 setBusy(true); setErr(null);
 try { const r = await api<{ versionId: string }>(`/api/jobs/${jobId}/tailor`); router.push(`/studio/${r.versionId}`); }
 catch (e) { setErr((e as Error).message); setBusy(false); }
 }}>{busy ? (llm ? "Tailoring with LLM…" : "Tailoring…") : again ? "Tailor again" : "Tailor resume"}</Button>
      {!again && <span className="text-[11px] text-muted-foreground">{llm ? "AI rewrite, then every claim is checked" : "Basic mode (no AI key set)"}</span>}
      {err && <span className="text-xs text-red-700 max-w-xs text-right" role="alert">{err}</span>}
    </div>
  );
}

export function DescriptionEditor({ jobId, initial }: { jobId: string; initial: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}>Edit description</Button>;
  return (
    <div className="fixed inset-0 bg-black/30 z-10 flex items-center justify-center p-8">
      <Card className="block gap-0 py-0 p-4 w-full max-w-3xl space-y-2">
        <h2>Edit description</h2>
        <Textarea aria-label="Description" className="h-96 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} />
        <ErrorNote text={err} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={async () => { try { await api(`/api/jobs/${jobId}`, "PATCH", { description: text }); setOpen(false); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Save & rescore</Button>
        </div>
      </Card>
    </div>
  );
}

/** Status, applied date, notes and history. The guided Apply flow above handles the steps. */
export function ApplicationPanel(props: {
  jobId: string; status: string; notes: string; appliedAt: string;
  history: { id: string; from: string | null; to: string; at: string; note: string | null }[];
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(props.notes);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const post = async (body: unknown) => {
    setErr(null); setSaved(false);
    try { await api(`/api/applications/${props.jobId}`, "POST", body); setSaved(true); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section className="rounded-xl border bg-card text-card-foreground shadow-card p-5 space-y-3" aria-label="Tracking">
      <h2>Tracking</h2>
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
        {saved && <span className="text-xs text-emerald-700">Saved</span>}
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
      <Button variant="outline" data-testid="mark-applied" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null);
        try { await api(`/api/applications/${jobId}`, "POST", { status: "Applied" }); router.refresh(); } catch (e) { setErr((e as Error).message); setBusy(false); }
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
