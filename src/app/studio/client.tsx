"use client";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/form-field";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { FactBadge, Rich } from "@/components/common";
import type { Fact, MasterProfile } from "@/lib/types";

export function ResumeImport({ hasProfile }: { hasProfile: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<{ replaced: boolean; bullets: number; warnings: string[] }>) => {
    setErr(null); setMsg(null);
    try { const r = await fn(); setMsg(`${r.replaced ? "Re-imported" : "Imported"}: ${r.bullets} experience bullets.${r.warnings.length ? ` Warnings: ${r.warnings.join(" ")}` : ""}`); router.refresh(); }
    catch (e) { setErr((e as Error).message); }
  };
  const overwrite = () => !hasProfile || window.confirm("Re-importing replaces your master profile (including your edits and confirmations). Tailored versions already created keep their own snapshot. Continue?");
  return (
    <div className="flex flex-col gap-2 md:items-end">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => overwrite() && run(() => api("/api/profile/import", "POST", { overwrite: true }))}>{hasProfile ? "Re-import project resume" : "Import project resume"}</Button>
        <label className={buttonVariants({ variant: "secondary", className: "cursor-pointer" })}>Upload PDF/DOCX…
          <input type="file" accept=".pdf,.docx" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f || !overwrite()) return;
            const fd = new FormData(); fd.append("file", f); fd.append("overwrite", "true");
            await run(async () => { const r = await fetch("/api/profile/import", { method: "POST", body: fd }); const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; });
          }} />
        </label>
      </div>
      {msg && <span className="text-xs text-success">{msg}</span>}
      <ErrorNote text={err} />
    </div>
  );
}

function FactRow({ fact, label }: { fact: Fact; label?: string }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(fact.text);
  const [err, setErr] = useState<string | null>(null);
  const patch = async (body: object) => {
    setErr(null);
    try { await api("/api/profile", "PATCH", { action: "updateFact", id: fact.id, ...body }); setEdit(false); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className={`py-2 border-t border-border ${fact.ambiguous ? "bg-warning-soft" : ""}`} data-testid="fact">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <code className="text-xs text-muted-foreground w-20 shrink-0 pt-0.5">{fact.id}</code>
        <div className="flex-1 text-sm">
          {label && <span className="font-semibold mr-1">{label}</span>}
          {edit ? (
            <div className="space-y-1">
              <Textarea aria-label={`Edit ${fact.id}`} className="h-24" value={text} onChange={(e) => setText(e.target.value)} />
              <p className="text-xs text-muted-foreground">Editing a resume fact changes its status to “confirmed by you”. Use **double asterisks** for bold.</p>
              <div className="flex gap-2"><Button onClick={() => patch({ text })}>Save</Button><Button variant="tertiary" onClick={() => { setEdit(false); setText(fact.text); }}>Cancel</Button></div>
            </div>
          ) : <Rich text={fact.text} />}
          <div className="text-xs text-muted-foreground mt-0.5">{fact.sourceRef}{fact.reviewNote ? ` · ⚠ ${fact.reviewNote}` : ""}</div>
          <ErrorNote text={err} />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1">
          <FactBadge status={fact.status} />
          <select aria-label={`Status of ${fact.id}`} className="text-xs border rounded px-1 py-0.5" value={fact.status} onChange={(e) => patch({ status: e.target.value })}>
            <option value="verified">verified (resume)</option><option value="user_confirmed">confirmed by you</option><option value="unverified">unverified</option><option value="ai_suggestion">AI suggestion</option>
          </select>
          {!edit && <button className="-mr-2 inline-flex min-h-8 items-center rounded px-2 text-xs font-medium text-primary hover:bg-accent" onClick={() => setEdit(true)}>Edit</button>}
        </div>
      </div>
    </div>
  );
}

export function ProfileEditor({ profile }: { profile: MasterProfile }) {
  const router = useRouter();
  const [add, setAdd] = useState("");
  const [addError, setAddError] = useState<string>();
  const [err, setErr] = useState<string | null>(null);
  const counts = { verified: 0, user_confirmed: 0, unverified: 0, ai_suggestion: 0 } as Record<string, number>;
  const all = [profile.summary, ...profile.employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)), ...profile.earlier.map((e) => e.fact), ...profile.skills.map((s) => s.fact), ...profile.recognition, ...profile.education, ...profile.additions];
  all.forEach((f) => counts[f.status]++);
  return (
    <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 space-y-4" aria-label="Master profile">
      <div className="flex justify-between items-start">
        <div>
          <h2>Master career profile</h2>
          <p className="text-xs text-muted-foreground mt-1">{counts.verified} verified · {counts.user_confirmed} confirmed by you · {counts.unverified} unverified · {counts.ai_suggestion} AI suggestions. Only verified and confirmed facts can be used in tailored resumes.</p>
        </div>
        <div className="text-right text-sm">
          <div className="font-semibold">{profile.contact.name}</div>
          <div className="text-muted-foreground">{profile.contact.headline}</div>
          <div className="text-xs text-muted-foreground">{profile.contact.website} · {profile.contact.email} · {profile.contact.phone}</div>
        </div>
      </div>
      {profile.extractionWarnings.length > 0 && <div className="rounded border border-warning/20 bg-warning-soft p-2 text-xs text-warning">Extraction notes: {profile.extractionWarnings.join(" ")}</div>}
      <div><h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Summary</h3><FactRow fact={profile.summary} /></div>
      {profile.employers.map((e) => (
        <div key={e.id}>
          <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">{e.name} <span className="text-muted-foreground normal-case font-normal">{e.dates}</span></h3>
          {e.roles.map((r) => (
            <div key={r.id} className="mt-2">
              <div className="text-sm"><b>{r.unit}</b> · {r.title}</div>
              {r.bullets.map((b) => <FactRow key={b.id} fact={b} />)}
            </div>
          ))}
        </div>
      ))}
      <div><h3 className="text-sm font-semibold text-primary uppercase tracking-wider">{profile.earlierLabel}</h3>{profile.earlier.map((e) => <FactRow key={e.id} fact={e.fact} label={`${e.company} · ${e.title}, ${e.dates} —`} />)}</div>
      <div><h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Skills</h3>{profile.skills.map((s) => <FactRow key={s.id} fact={s.fact} label={`${s.label}:`} />)}</div>
      <div><h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Recognition</h3>{profile.recognition.map((f) => <FactRow key={f.id} fact={f} />)}</div>
      <div><h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Education</h3>{profile.education.map((f) => <FactRow key={f.id} fact={f} />)}</div>
      <div>
        <h3 className="text-sm font-semibold text-primary uppercase tracking-wider">Your additions</h3>
        <p className="text-xs text-muted-foreground">Facts not on the resume (e.g. a tool you use). Mark them “confirmed by you” only if true; they’re then usable as evidence for matching.</p>
        {profile.additions.map((f) => <FactRow key={f.id} fact={f} />)}
        <FormField label="Add a fact" hint="For example, Designed onboarding flows for B2B admin tools." error={addError} className="mt-3">{(c) => <div className="flex gap-2">
          <Input {...c} value={add} onChange={(e) => { setAdd(e.target.value); setAddError(undefined); }} />
          <Button variant="secondary" onClick={async () => { if (!add.trim()) { setAddError("Type the fact first, then add it."); return; } setErr(null); try { await api("/api/profile", "PATCH", { action: "addFact", text: add, status: "user_confirmed" }); setAdd(""); router.refresh(); } catch (e) { setErr((e as Error).message); } }}>Add as confirmed</Button>
        </div>}</FormField>
        <ErrorNote text={err} />
      </div>
    </section>
  );
}
