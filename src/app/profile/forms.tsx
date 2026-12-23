"use client";
/* The parts of My profile. Each saves on its own, checks on save, and moves to the first problem (see form-field.tsx). */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { FormField, type ControlProps } from "@/components/form-field";
import { PdfPages } from "@/components/pdf-pages";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { emailProblem, focusFirstProblem, linkedInProfileUrl, needed, phoneProblem, websiteProblem } from "@/lib/forms";
import type { AboutMe } from "@/lib/profile/about";

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6 space-y-5 rounded-2xl border bg-card p-5 text-card-foreground shadow-card md:p-6">
      <div><h2>{title}</h2><p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p></div>
      {children}
    </section>
  );
}

/** Values, problems and saving for one part. Warns before the tab closes with unsaved changes. */
function usePart<T extends Record<string, string>>(section: string, initial: T, check?: (v: T) => Partial<Record<keyof T, string | undefined>>) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [v, setV] = useState(initial);
  const [base, setBase] = useState(initial);
  const [problems, setProblems] = useState<Partial<Record<keyof T, string | undefined>>>({});
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(base);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const set = (k: keyof T) => (e: { target: { value: string } }) => {
    setV({ ...v, [k]: e.target.value });
    setProblems({ ...problems, [k]: undefined });
    setSaved(false);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setSaved(false);
    const found = check?.(v) ?? {};
    setProblems(found);
    if (Object.values(found).some(Boolean)) { requestAnimationFrame(() => focusFirstProblem(form.current ?? undefined)); return; }
    setBusy(true);
    try { await api("/api/profile/about", "PUT", { section, ...v }); setBase(v); setSaved(true); router.refresh(); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  const footer = (label: string) => (
    <>
      <ErrorNote text={err} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : label}</Button>
        <span role="status" className="text-[13px] text-emerald-700">{saved && !dirty ? "Saved" : ""}</span>
      </div>
    </>
  );
  /** Show values that were saved another way (an upload). */
  const load = (next: T) => { setV(next); setBase(next); setProblems({}); setSaved(false); };
  return { v, set, problems, submit, form, footer, load };
}

type Details = { name: string; headline: string; email: string; phone: string; website: string; location: string; linkedin: string; github: string; currentCompany: string; address: string; postalCode: string };

export function DetailsForm({ initial }: { initial: Details }) {
  const p = usePart("details", initial, (v) => ({
    name: needed(v.name, "Enter your name."),
    email: needed(v.email, "Enter your email.") ?? emailProblem(v.email),
    phone: phoneProblem(v.phone),
    website: websiteProblem(v.website),
    linkedin: !v.linkedin.trim() || linkedInProfileUrl(v.linkedin) ? undefined : "This isn't a LinkedIn profile link. Open your own profile and copy the address, like linkedin.com/in/your-name.",
    github: websiteProblem(v.github),
  }));
  const field = (k: keyof Details, label: string, hint?: string, props: React.ComponentProps<typeof Input> = {}, required = false) => (
    <FormField label={label} hint={hint} required={required} error={p.problems[k]}>{(c: ControlProps) => <Input {...c} {...props} value={p.v[k]} onChange={p.set(k)} />}</FormField>
  );
  return (
    <Section id="details" title="Your details" hint="Used at the top of your resume and to fill in applications.">
      <form ref={p.form} onSubmit={p.submit} noValidate className="space-y-5">
        <div className="max-w-md space-y-4">
          {field("name", "Full name", undefined, { autoComplete: "name" }, true)}
          {field("email", "Email", undefined, { type: "email", autoComplete: "email" }, true)}
          {field("headline", "Title", "What you do, as it appears under your name. For example, Senior Product Designer.")}
          {field("phone", "Phone", "Include the area code.", { type: "tel", autoComplete: "tel" })}
          {field("location", "Where you live", "City and state. For example, Austin, TX.")}
          {field("website", "Website or portfolio", "For example, yourname.com.", { inputMode: "url", autoComplete: "url" })}
          {field("linkedin", "LinkedIn link", "For example, linkedin.com/in/your-name.", { inputMode: "url" })}
        </div>
        <div className="max-w-md space-y-4 border-t pt-5">
          <div><h3 className="text-[14px] font-semibold">Only for application forms</h3><p className="text-[13px] text-muted-foreground">Some forms ask for these. Skip any you don&apos;t need.</p></div>
          {field("currentCompany", "Current or most recent company", undefined, { autoComplete: "organization" })}
          {field("address", "Street address", undefined, { autoComplete: "street-address" })}
          {field("postalCode", "ZIP code", undefined, { className: "max-w-32", autoComplete: "postal-code" })}
          {field("github", "GitHub link", "For example, github.com/your-name.", { inputMode: "url" })}
        </div>
        {p.footer("Save details")}
      </form>
    </Section>
  );
}

export function AboutForm({ initial }: { initial: { bio: string; lookingFor: string } }) {
  const p = usePart("about", initial);
  return (
    <Section id="about" title="About me" hint="Cover letters use this along with your resume, so only write what's true.">
      <form ref={p.form} onSubmit={p.submit} noValidate className="space-y-5">
        <FormField label="Bio" required={false} hint="Your story and your best work. Paste one you already have; “I” or your name both work.">
          {(c) => <Textarea {...c} className="min-h-64 leading-relaxed" value={p.v.bio} onChange={p.set("bio")} maxLength={6000} />}
        </FormField>
        <FormField label="What I'm looking for" required={false} hint="The roles and kinds of companies you want. Letters mention this only when it fits the job.">
          {(c) => <Textarea {...c} className="min-h-24 leading-relaxed" value={p.v.lookingFor} onChange={p.set("lookingFor")} maxLength={2000} />}
        </FormField>
        {p.footer("Save about me")}
      </form>
    </Section>
  );
}

/** A real file input under a button-styled label, so it works with the keyboard and screen readers. */
function UploadButton({ label, busy, onFile }: { label: string; busy: boolean; onFile: (f: File) => void }) {
  return (
    <label className={buttonVariants({ variant: "outline", className: "cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/50" })}>
      {busy ? "Reading your file…" : label}
      <input type="file" accept=".pdf,.docx" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
    </label>
  );
}

async function upload<T>(url: string, file: File, extra: Record<string, string> = {}): Promise<T> {
  const body = new FormData();
  body.append("file", file);
  for (const [k, v] of Object.entries(extra)) body.append(k, v);
  const r = await fetch(url, { method: "POST", body });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Upload failed (${r.status}). Try again.`);
  return d as T;
}

export function ResumeSection({ file, added, version }: { file: string | null; added: string | null; version: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const send = async (f: File) => {
    if (file && !window.confirm(`Replace ${file} with ${f.name}? Any edits you made to resume lines in Resume Studio will be replaced. Your details, bio and tailored resumes stay.`)) return;
    setBusy(true); setErr(null); setMsg("");
    try {
      const r = await upload<{ bullets: number; warnings: string[] }>("/api/profile/import", f, { overwrite: "true", keepMine: "true" });
      setMsg(`Added ${f.name}.${r.warnings.length ? " Some lines need a check in Resume Studio." : ""}`);
      router.refresh();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section id="resume" title="Resume" hint={file ? `${file}, added ${added}. Your file is never changed.` : "Your jobs, skills and dates come from here. Your file is never changed."}>
      <div className="flex flex-wrap items-center gap-3">
        <UploadButton label={file ? "Upload a new resume" : "Upload your resume"} busy={busy} onFile={send} />
        <Link href="/studio" className="text-[13px] text-primary hover:underline">Check or edit each line</Link>
        <span className="text-xs text-muted-foreground">PDF or Word, up to 8 MB</span>
      </div>
      <span role="status" className="block text-[13px] text-emerald-700">{msg}</span>
      <ErrorNote text={err} />
      {file && (
        <div className="space-y-2">
          <div tabIndex={0} role="region" aria-label="Your resume" className="max-h-[560px] overflow-y-auto rounded-xl border bg-muted/50 p-3 md:p-5"><PdfPages src={`/api/profile/original?v=${version}`} label="Your resume" /></div>
          <a href="/api/profile/original" target="_blank" rel="noreferrer" className="text-[13px] text-primary hover:underline">Open it in a new tab</a>
        </div>
      )}
    </Section>
  );
}

export function LetterForm({ initial, file }: { initial: string; file: string }) {
  const router = useRouter();
  const p = usePart("letter", { letter: initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async (f: File) => {
    if (p.v.letter.trim() && !window.confirm(`Replace the letter here with ${f.name}?`)) return;
    setBusy(true); setErr(null);
    try { p.load({ letter: (await upload<{ letter: string }>("/api/profile/letter", f)).letter }); router.refresh(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section id="cover-letter" title="General cover letter" hint="One letter you can start from for any job. The app also matches its tone when it drafts a letter for you.">
      <div className="flex flex-wrap items-center gap-3">
        <UploadButton label={initial ? "Upload a different letter" : "Upload a letter"} busy={busy} onFile={send} />
        <span className="text-xs text-muted-foreground">{file ? `From ${file}` : "PDF or Word, or type it below"}</span>
      </div>
      <ErrorNote text={err} />
      <form ref={p.form} onSubmit={p.submit} noValidate className="space-y-5">
        <FormField label="Your letter" required={false} hint="Write [Company] and [Role] where they belong. The app fills them in for each job.">
          {(c) => <Textarea {...c} className="min-h-64 leading-relaxed" value={p.v.letter} onChange={p.set("letter")} maxLength={12000} />}
        </FormField>
        {p.footer("Save letter")}
      </form>
    </Section>
  );
}

function CopyAnswer({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return <Button type="button" variant="outline" disabled={!text.trim()} onClick={async () => { await navigator.clipboard.writeText(text.trim()); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</Button>;
}

export function AnswersForm({ initial }: { initial: AboutMe["answers"] }) {
  const p = usePart("answers", { ...initial } as Record<"workAuth" | "start" | "pay", string>);
  return (
    <Section id="answers" title="Common answers" hint="Questions many applications ask. Keep your answers here to copy. The app never fills these in for you.">
      <form ref={p.form} onSubmit={p.submit} noValidate className="space-y-5">
        <div className="max-w-md space-y-4">
          <FormField label="Can you work in the US?" required={false}>
            {(c) => <NativeSelect {...c} value={p.v.workAuth} onChange={p.set("workAuth")}><option value="">Choose an answer</option><option value="yes">Yes, without sponsorship</option><option value="sponsor">I need, or will need, sponsorship</option></NativeSelect>}
          </FormField>
          <FormField label="When can you start?" required={false} hint="For example, two weeks after an offer.">
            {(c) => <div className="flex gap-2"><Input {...c} value={p.v.start} onChange={p.set("start")} maxLength={300} /><CopyAnswer text={p.v.start} /></div>}
          </FormField>
          <FormField label="What pay are you looking for?" required={false} hint="The way you'd say it to a recruiter.">
            {(c) => <div className="flex gap-2"><Input {...c} value={p.v.pay} onChange={p.set("pay")} maxLength={300} /><CopyAnswer text={p.v.pay} /></div>}
          </FormField>
        </div>
        {p.footer("Save answers")}
      </form>
    </Section>
  );
}
