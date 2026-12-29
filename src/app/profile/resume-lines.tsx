"use client";
/* The lines read from their resume. Folded away inside My profile, because most people only open it to fix something. */
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { Rich } from "@/components/common";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { Fact, MasterProfile } from "@/lib/types";

const STATUS: Record<string, string> = { verified: "From your resume", user_confirmed: "Confirmed by you", unverified: "Not checked yet", ai_suggestion: "AI suggestion" };

function Line({ fact, label }: { fact: Fact; label?: string }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(fact.text);
  const [err, setErr] = useState<string | null>(null);
  const short = fact.text.replace(/\*\*/g, "").slice(0, 60);
  const patch = async (body: object) => {
    setErr(null);
    try { await api("/api/profile", "PATCH", { action: "updateFact", id: fact.id, ...body }); setEdit(false); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  // Only lines read from the file can be marked as coming from it.
  const choices = Object.entries(STATUS).filter(([k]) => k !== "verified" || fact.status === "verified" || /\.(pdf|docx) · p\d/.test(fact.sourceRef));
  return (
    <li className="space-y-2 py-3" data-testid="fact">
      {edit ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void patch({ text }); }}>
          <FormField label={label ? `Edit ${label.replace(/[:—\s]+$/, "")}` : "Edit this line"} hint="Put **two stars** around words to make them bold. Saving marks the line as confirmed by you.">
            {(c) => <Textarea {...c} autoFocus className="min-h-24" value={text} onChange={(e) => setText(e.target.value)} />}
          </FormField>
          <div className="flex gap-2"><Button type="submit">Save line</Button><Button type="button" variant="tertiary" onClick={() => { setEdit(false); setText(fact.text); setErr(null); }}>Cancel</Button></div>
        </form>
      ) : <p className="text-sm">{label && <span className="mr-1 font-medium">{label}</span>}<Rich text={fact.text} /></p>}
      {(fact.ambiguous || fact.reviewNote) && <p className="text-[13px]/5 text-warning">Check this one{fact.reviewNote ? `: ${fact.reviewNote}` : "."}</p>}
      <ErrorNote text={err} />
      {!edit && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="min-w-0 text-xs text-muted-foreground">{fact.sourceRef}</span>
          <span className="flex items-center gap-2">
            <span className="w-44"><NativeSelect size="sm" aria-label={`Status of: ${short}`} value={fact.status} onChange={(e) => patch({ status: e.target.value })}>{choices.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</NativeSelect></span>
            <Button type="button" variant="tertiary" size="sm" aria-label={`Edit: ${short}`} onClick={() => setEdit(true)}>Edit</Button>
          </span>
        </div>
      )}
    </li>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return <div><h3 className="text-sm font-semibold">{title}{note && <span className="font-normal text-muted-foreground"> · {note}</span>}</h3>{children}</div>;
}
const LIST = "divide-y";

export function ResumeLines({ profile }: { profile: MasterProfile }) {
  const router = useRouter();
  const box = useRef<HTMLDetailsElement>(null);
  // Learn links straight to "Add a line", which is folded away.
  useEffect(() => {
    if (window.location.hash !== "#add-line" || !box.current) return;
    box.current.open = true;
    box.current.querySelector<HTMLElement>("#add-line input")?.focus();
  }, []);
  const [add, setAdd] = useState("");
  const [addError, setAddError] = useState<string>();
  const [err, setErr] = useState<string | null>(null);
  const all = [profile.summary, ...profile.employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)), ...profile.earlier.map((e) => e.fact), ...profile.skills.map((s) => s.fact), ...profile.recognition, ...profile.education, ...profile.additions];
  const toCheck = all.filter((f) => f.ambiguous || f.status === "unverified" || f.status === "ai_suggestion").length;
  const addLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!add.trim()) { setAddError("Type the line first, then add it."); return; }
    setErr(null);
    try { await api("/api/profile", "PATCH", { action: "addFact", text: add, status: "user_confirmed" }); setAdd(""); router.refresh(); } catch (x) { setErr((x as Error).message); }
  };
  return (
    <details ref={box} className="group border-t pt-4" data-testid="resume-lines">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
        <span className="min-w-0"><span className="block text-[15px]/6 font-medium">Check or edit each line</span><span className="block text-[13px]/5 text-muted-foreground">{all.length} lines{toCheck > 0 && `, ${toCheck} to check`}</span></span>
      </summary>
      <div className="space-y-6 pt-4">
        <p className="text-[13px]/5 text-muted-foreground">Tailored resumes only use lines marked “From your resume” or “Confirmed by you”.</p>
        {profile.extractionWarnings.length > 0 && <p className="rounded-xl bg-warning-soft p-3 text-[13px]/5 text-warning">{profile.extractionWarnings.join(" ")}</p>}
        <Group title="Summary"><ul className={LIST}><Line fact={profile.summary} /></ul></Group>
        {profile.employers.map((e) => (
          <Group key={e.id} title={e.name} note={e.dates}>
            {e.roles.map((r) => <div key={r.id} className="mt-2"><p className="text-sm text-muted-foreground">{[r.unit, r.title].filter(Boolean).join(" · ")}</p><ul className={LIST}>{r.bullets.map((b) => <Line key={b.id} fact={b} />)}</ul></div>)}
          </Group>
        ))}
        {profile.earlier.length > 0 && <Group title={profile.earlierLabel || "Earlier jobs"}><ul className={LIST}>{profile.earlier.map((e) => <Line key={e.id} fact={e.fact} label={`${e.company} · ${e.title}, ${e.dates} —`} />)}</ul></Group>}
        {profile.skills.length > 0 && <Group title="Skills"><ul className={LIST}>{profile.skills.map((s) => <Line key={s.id} fact={s.fact} label={`${s.label}:`} />)}</ul></Group>}
        {profile.recognition.length > 0 && <Group title="Recognition"><ul className={LIST}>{profile.recognition.map((f) => <Line key={f.id} fact={f} />)}</ul></Group>}
        {profile.education.length > 0 && <Group title="Education"><ul className={LIST}>{profile.education.map((f) => <Line key={f.id} fact={f} />)}</ul></Group>}
        <Group title="Lines you added">
          {profile.additions.length > 0 && <ul className={LIST}>{profile.additions.map((f) => <Line key={f.id} fact={f} />)}</ul>}
          <form id="add-line" onSubmit={addLine} noValidate className="mt-2 space-y-3">
            <FormField label="Add a line" hint="Something true that isn't on your resume. For example, Designed onboarding flows for B2B admin tools." error={addError}>
              {(c) => <Input {...c} value={add} onChange={(e) => { setAdd(e.target.value); setAddError(undefined); }} />}
            </FormField>
            <ErrorNote text={err} />
            <Button type="submit" variant="secondary">Add line</Button>
          </form>
        </Group>
      </div>
    </details>
  );
}
