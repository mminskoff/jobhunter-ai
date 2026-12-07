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

type PrefillReport = { url: string; filled: { field: string; label: string }[]; resumeAttached: string | null; needsYou: string[]; skipped: string[]; warnings: string[] };

/** Opens the application form in a separate browser window and pre-fills contact details + resume. Never submits. */
export function PrefillButton({ jobId, resumeFile }: { jobId: string; resumeFile: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [r, setR] = useState<PrefillReport | null>(null);
  return (
    <div className="rounded border border-zinc-200 p-2 space-y-2 text-sm">
      <Button data-testid="prefill" className="w-full" disabled={busy} onClick={async () => {
 setBusy(true); setErr(null); setR(null);
 try { setR(await api<PrefillReport>(`/api/jobs/${jobId}/prefill`)); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
 }}>{busy ? "Opening application…" : "Open & pre-fill application"}</Button>
      <p className="text-[11px] text-zinc-500">
        Opens the form in a new browser window and fills your name, email, phone and links{resumeFile ? `, and attaches ${resumeFile}` : ""}. You answer the rest and click Submit yourself.
        {!resumeFile && <span className="text-amber-700"> No approved resume yet: approve and export one first so it can be attached.</span>}
      </p>
      <ErrorNote text={err} />
      {r && (
        <div className="space-y-1 text-xs" data-testid="prefill-report">
          <div className="text-emerald-800">Filled {r.filled.length}: {r.filled.map((f) => f.label || f.field).join(", ") || "nothing"}</div>
          <div className={r.resumeAttached ? "text-emerald-800" : "text-amber-700"}>{r.resumeAttached ? `Resume attached: ${r.resumeAttached}` : "Resume not attached"}</div>
          {r.needsYou.length > 0 && <div className="text-amber-800">Still required, for you: {r.needsYou.join(" · ")}</div>}
          {r.skipped.length > 0 && <div className="text-zinc-600">Left for you on purpose: {r.skipped.slice(0, 8).join(" · ")}{r.skipped.length > 8 ? ` +${r.skipped.length - 8} more` : ""}</div>}
          {r.warnings.map((w, i) => <div key={i} className="text-amber-700">{w}</div>)}
          <div className="text-zinc-600">After you submit on the company site, set Status to Applied.</div>
        </div>
      )}
    </div>
  );
}

export function TailorButton({ jobId, llm, disabled }: { jobId: string; llm: boolean; disabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button data-testid="tailor" disabled={busy || disabled} title={disabled ? "Add a full description first" : ""} onClick={async () => {
 setBusy(true); setErr(null);
 try { const r = await api<{ versionId: string }>(`/api/jobs/${jobId}/tailor`); router.push(`/studio/${r.versionId}`); }
 catch (e) { setErr((e as Error).message); setBusy(false); }
 }}>{busy ? (llm ? "Tailoring with LLM…" : "Tailoring…") : "Tailor resume"}</Button>
      <span className="text-[11px] text-zinc-500">{llm ? "LLM rewrite + fact checks" : "Deterministic mode (no LLM key)"}</span>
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

export function ApplicationPanel(props: {
  jobId: string; status: string; notes: string; appliedAt: string; applyUrl: string | null; resumeFile: string | null;
  checklist: Record<string, boolean>; labels: Record<string, string>;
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
  const ready = Object.entries(props.checklist).filter(([k]) => k !== "submittedOnCompanySite").every(([, v]) => v);
  return (
    <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 space-y-3" aria-label="Application">
      <h2>Application</h2>
      <div>
        <Label htmlFor="status" className="mb-1 text-xs text-muted-foreground">Status</Label>
        <NativeSelect id="status" data-testid="status-select" value={props.status} onChange={(e) => post({ status: e.target.value })}>
          {APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </NativeSelect>
      </div>
      <div>
        <Label htmlFor="appliedAt" className="mb-1 text-xs text-muted-foreground">Applied on</Label>
        <Input id="appliedAt" type="date" defaultValue={props.appliedAt} onBlur={(e) => post({ appliedAt: e.target.value || null })} />
      </div>
      {props.applyUrl && <PrefillButton jobId={props.jobId} resumeFile={props.resumeFile} />}
      {props.applyUrl && <a className="text-sm text-primary underline break-all" href={props.applyUrl} target="_blank" rel="noreferrer">Apply on company site ↗</a>}
      <div className="space-y-1">
        <div className="mb-1 text-xs font-medium text-muted-foreground">Checklist {ready && <span className="text-emerald-700">· ready to submit</span>}</div>
        {Object.entries(props.labels).map(([k, label]) => (
          <label key={k} className="flex gap-2 text-sm items-start">
            <input type="checkbox" className="mt-1" checked={Boolean(props.checklist[k])} onChange={(e) => post({ checklist: { [k]: e.target.checked } })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div>
        <Label htmlFor="notes" className="mb-1 text-xs text-muted-foreground">Notes</Label>
        <Textarea id="notes" className="h-24" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Button variant="outline" className="mt-1" onClick={() => post({ notes })}>Save notes</Button>
        {saved && <span className="text-xs text-emerald-700 ml-2">Saved</span>}
      </div>
      <ErrorNote text={err} />
      <p className="text-[11px] text-zinc-500">JobHunter prepares applications but never submits them. You submit on the company’s site.</p>
      {props.history.length > 0 && (
        <details className="text-xs text-zinc-600"><summary>Status history ({props.history.length})</summary>
          <ul className="mt-1 space-y-0.5">{props.history.map((h) => <li key={h.id}>{new Date(h.at).toLocaleString()}: {h.from === h.to ? h.note : <>{h.from ? `${h.from} → ` : ""}{h.to}{h.note ? ` — ${h.note}` : ""}</>}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
