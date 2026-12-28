"use client";
/* The Applications list: calm rows like the Jobs page. "Update" opens the form for one job at a time. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { AppStatusBadge, FollowUpChip, ScoreBadge } from "@/components/common";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { stageLabel } from "@/lib/apps/groups";
import { celebrate, celebrationFor } from "@/lib/celebrate";
import { APPLICATION_STATUSES } from "@/lib/types";

export interface AppItem {
  jobId: string; title: string; company: string; score: number | null; status: string;
  /** For the date field, "2026-12-07", or empty. */
  appliedAt: string;
  /** "Applied Dec 7", or "Updated Dec 23" when there's no applied date. */
  when: string;
  notes: string;
  flag: { kind: "due" | "manual"; quietDays: number | null } | null;
}

const TAP = "h-11 md:h-9";
const buttonId = (jobId: string) => `update-${jobId}`;

export function ApplicationList({ groups }: { groups: { title: string; apps: AppItem[] }[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const saved = useRef<string | null>(null);

  // Saving can move a row to another group, or out of this list. Keep the keyboard where the person was.
  useEffect(() => {
    if (!saved.current) return;
    (document.getElementById(buttonId(saved.current)) ?? list.current)?.focus({ preventScroll: true });
    saved.current = null;
  }, [groups]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(t);
  }, [message]);

  const close = (jobId: string) => { setEditing(null); requestAnimationFrame(() => document.getElementById(buttonId(jobId))?.focus()); };

  return (
    <div ref={list} tabIndex={-1} aria-label="Applications" role="group" className="space-y-10 outline-none">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title} data-testid="application-group">
          <h2 className="flex items-baseline gap-2 pb-3">{g.title} <span className="text-sm font-normal text-muted-foreground tabular-nums">{g.apps.length}</span></h2>
          <ul className="divide-y border-y">
            {g.apps.map((a) => (
              <li key={a.jobId} data-testid="application-row" data-status={a.status} className="py-4">
                <div className="group relative flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    {/* The link covers the row, except for the Update button. */}
                    <Link href={`/jobs/${a.jobId}`} className="text-[15px]/6 font-medium outline-none group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-primary">{a.title}</Link>
                    <p className="text-sm text-muted-foreground">{a.company} · {a.when}</p>
                    {a.notes.trim() && <p className="mt-0.5 line-clamp-1 text-sm break-words text-muted-foreground" data-testid="row-note"><span className="sr-only">Note: </span>{a.notes}</p>}
                    {/* "Applied Dec 7" already says Applied. */}
                    {(a.flag || !(a.status === "Applied" && a.appliedAt)) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {!(a.status === "Applied" && a.appliedAt) && <AppStatusBadge status={stageLabel(a.status)} />}
                        {a.flag && <FollowUpChip compact kind={a.flag.kind} quietDays={a.flag.quietDays} />}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
                    <ScoreBadge score={a.score} />
                    <Button id={buttonId(a.jobId)} variant="secondary" className={`relative ${TAP}`} aria-expanded={editing === a.jobId} aria-label={`Update ${a.title} at ${a.company}`} onClick={() => (editing === a.jobId ? close(a.jobId) : setEditing(a.jobId))}>Update</Button>
                  </div>
                </div>
                {editing === a.jobId && (
                  <UpdateForm app={a} onCancel={() => close(a.jobId)} onSaved={(text) => { saved.current = a.jobId; setEditing(null); setMessage(text); router.refresh(); }} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div role="status" className="pointer-events-none fixed inset-x-4 top-4 z-50 flex justify-center">
        {message && <p className="rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg" data-testid="saved">{message}</p>}
      </div>
    </div>
  );
}

function UpdateForm({ app, onCancel, onSaved }: { app: AppItem; onCancel: () => void; onSaved: (message: string) => void }) {
  const [status, setStatus] = useState(app.status);
  const [notes, setNotes] = useState(app.notes);
  // Bounce can add a note while this is open. Pick it up, so saving here doesn't erase it.
  const [savedNotes, setSavedNotes] = useState(app.notes);
  if (app.notes !== savedNotes) { setSavedNotes(app.notes); if (notes === savedNotes) setNotes(app.notes); }
  const [appliedAt, setAppliedAt] = useState(app.appliedAt);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // Only what changed, so an untouched date stays up to the app (it fills in today when you pick Applied).
    const body: { status?: string; appliedAt?: string | null; notes?: string } = {};
    if (status !== app.status) body.status = status;
    if (appliedAt !== app.appliedAt) body.appliedAt = appliedAt || null;
    if (notes !== app.notes) body.notes = notes;
    if (!Object.keys(body).length) return onCancel();
    setBusy(true); setErr(null);
    try {
      await api(`/api/applications/${app.jobId}`, "POST", body);
      if (body.status) celebrate(celebrationFor(app.status, body.status));
      onSaved(body.status ? `Saved. ${app.company} is now ${stageLabel(status)}` : "Saved");
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  return (
    <form onSubmit={save} aria-label={`Update ${app.title} at ${app.company}`} data-testid="update-form" className="mt-4 space-y-5 rounded-2xl border p-5" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <FormField label="Stage">{(c) => (
          <NativeSelect {...c} autoFocus value={status} onChange={(e) => setStatus(e.target.value)} className={TAP}>
            {APPLICATION_STATUSES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}
          </NativeSelect>
        )}</FormField>
        <FormField label="Date applied" required={false}>{(c) => <Input {...c} type="date" value={appliedAt} onChange={(e) => setAppliedAt(e.target.value)} className={TAP} />}</FormField>
      </div>
      <FormField label="Notes" hint="Recruiter, referral, or what to do next" required={false}>{(c) => <Textarea {...c} value={notes} onChange={(e) => setNotes(e.target.value)} className="h-20" />}</FormField>
      <ErrorNote text={err} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className={TAP}>{busy ? "Saving…" : "Save"}</Button>
        <Button type="button" variant="tertiary" className={TAP} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
