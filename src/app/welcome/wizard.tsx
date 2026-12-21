"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Briefcase, Check, Code, FileUp, GraduationCap, HardHat, HeartPulse, Loader2, Lock, MapPin, Palette, Pencil,
  Plus, Search, ShoppingBag, Sparkles, Truck, UtensilsCrossed, Wrench, X,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { maxRoles, type IndustryPreset } from "@/lib/profiles/industries";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Wrench, HardHat, Code, Palette, HeartPulse, UtensilsCrossed, Truck, ShoppingBag, Briefcase, GraduationCap, Sparkles,
};

const STEPS = ["Welcome", "Resume", "About you", "Industry", "Role", "Preferences", "Review"] as const;
const DRAFT_KEY = "jobhunter.onboarding.v1";

type WorkType = "onsite" | "hybrid" | "remote";
type Schedule = "full_time" | "part_time" | "contract";

interface ResumeSummary {
  token: string;
  file: string;
  costUsd: number;
  note: string | null;
  jobs: { company: string; title: string; dates: string }[];
  skills: string[];
  unverified: number;
}

interface Draft {
  step: number;
  resume: ResumeSummary | null;
  name: string;
  email: string;
  phone: string;
  near: string;
  /** Every field picked, in the order picked. */
  industries: string[];
  roles: string[];
  specifics: string[];
  avoid: string[];
  workTypes: WorkType[];
  schedule: Schedule[];
  radiusMiles: number;
  pay: { min: number; period: "hour" | "year" };
}

const EMPTY: Draft = {
  step: 0, resume: null, name: "", email: "", phone: "", near: "", industries: [], roles: [], specifics: [], avoid: [],
  workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 0, period: "hour" },
};

/* ---------------- Small building blocks ---------------- */

function Chip({ on, onClick, children, removable }: { on: boolean; onClick: () => void; children: React.ReactNode; removable?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all",
        on ? "border-primary bg-primary text-primary-foreground shadow-[0_1px_6px_-1px_rgb(107_78_255/0.45)]" : "border-stone-200 bg-white text-foreground hover:border-stone-300 hover:bg-stone-50",
      )}
    >
      {on && !removable && <Check className="size-3.5" />}
      {children}
      {removable && <X className="size-3.5 opacity-80" />}
    </button>
  );
}

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-stone-100 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all", value === o.value ? "bg-white text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AddTag({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  const add = () => {
    if (v.trim()) onAdd(v.trim());
    setV("");
  };
  return (
    <div className="flex max-w-sm items-center gap-2">
      <Input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); add(); } }} className="h-9 rounded-full bg-white" />
      <Button type="button" variant="outline" size="sm" onClick={add} disabled={!v.trim()}><Plus /> Add</Button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[13px] font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/* ---------------- The wizard ---------------- */

export function Wizard({ industries, ai, adzuna, hosted = false }: { industries: IndustryPreset[]; ai: boolean; adzuna: boolean; hosted?: boolean }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = useCallback((patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch })), []);

  // Keep progress if the page is reloaded.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const old = JSON.parse(saved) as Partial<Draft> & { industry?: string };
        const industries = old.industries ?? (old.industry ? [old.industry] : []);
        setD({ ...EMPTY, ...old, industries });
      }
    } catch {
      /* start fresh */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [d, loaded]);

  const picked = d.industries.map((id) => industries.find((i) => i.id === id)).filter((i): i is IndustryPreset => Boolean(i));
  const presetRoles = picked.flatMap((i) => i.roles.map((r) => r.label));
  const presetSpecifics = [...new Set(picked.flatMap((i) => i.specifics))];
  const roleLimit = maxRoles(picked.length);
  const anyBoards = picked.some((i) => i.companyBoards);
  /** Pick or unpick a field. Unpicking drops that field's suggested roles and skills you'd chosen. */
  const toggleIndustry = (ind: IndustryPreset) => {
    if (!d.industries.includes(ind.id)) return set({ industries: [...d.industries, ind.id] });
    const rest = picked.filter((i) => i.id !== ind.id);
    const keepRole = (r: string) => !ind.roles.some((x) => x.label === r) || rest.some((i) => i.roles.some((x) => x.label === r));
    const keepSpec = (s: string) => !ind.specifics.includes(s) || rest.some((i) => i.specifics.includes(s));
    set({ industries: d.industries.filter((x) => x !== ind.id), roles: d.roles.filter(keepRole), specifics: d.specifics.filter(keepSpec) });
  };
  const valid = useMemo(() => {
    switch (d.step) {
      case 2:
        return Boolean(d.name.trim()) && Boolean(d.near.trim());
      case 3:
        return d.industries.length > 0;
      case 4:
        return d.roles.length > 0;
      case 5:
        return d.workTypes.length > 0 && d.schedule.length > 0;
      default:
        return true;
    }
  }, [d]);
  const why = d.step === 2 ? "Add your name and where you want to work." : d.step === 3 ? "Pick at least one field." : d.step === 4 ? "Pick at least one role." : d.step === 5 ? "Pick a work type and schedule." : "";

  const go = useCallback((step: number) => setD((x) => ({ ...x, step: Math.max(0, Math.min(STEPS.length - 1, step)) })), []);
  const next = useCallback(() => valid && go(d.step + 1), [valid, go, d.step]);

  async function upload(file: File) {
    setUploading(true);
    setUploadError(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch("/api/onboarding/resume", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't read that file.");
      setD((x) => ({
        ...x,
        resume: { token: data.token, file: data.file, costUsd: data.costUsd, note: data.note, jobs: data.jobs, skills: data.skills, unverified: data.unverified },
        name: x.name || data.contact?.name || "",
        email: x.email || data.contact?.email || "",
        phone: x.phone || data.contact?.phone || "",
        near: x.near || data.location || "",
      }));
    } catch (e) {
      setUploadError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function create() {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, industry: d.industries[0] ?? "other", token: d.resume?.token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't create the profile.");
      localStorage.removeItem(DRAFT_KEY);
      router.push("/?welcome=1");
      router.refresh();
    } catch (e) {
      setCreateError((e as Error).message);
      setCreating(false);
    }
  }

  // Enter moves forward (except inside inputs that handle Enter themselves).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.defaultPrevented || e.shiftKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "BUTTON" || t.tagName === "TEXTAREA") return;
      if (d.step < STEPS.length - 1) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, d.step]);

  const pct = Math.round((d.step / (STEPS.length - 1)) * 100);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgb(107_78_255/0.10),transparent_60%),linear-gradient(to_bottom,#faf9f7,#f3f1ee)]">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col px-5 py-6 sm:py-10">
        {/* Header and progress */}
        <header className="mb-8">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="bg-brand grid size-8 place-items-center rounded-xl text-white shadow-[0_2px_8px_-2px_rgb(107_78_255/0.5)]"><Briefcase className="size-4" /></span>
              <span className="text-[15px] font-semibold tracking-[-0.02em]">JobHunter</span>
            </div>
            {!hosted && <Link href="/" className="text-[13px] text-muted-foreground hover:text-foreground" data-testid="wizard-exit">Exit setup</Link>}
          </div>
          {d.step > 0 && (
            <div aria-label={`Step ${d.step + 1} of ${STEPS.length}: ${STEPS[d.step]}`}>
              <div className="mb-2 flex items-baseline justify-between text-[12px]">
                <span className="font-medium text-foreground">{STEPS[d.step]}</span>
                <span className="text-muted-foreground">Step {d.step + 1} of {STEPS.length}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-200/80" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="bg-brand h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
              </div>
              <ol className="mt-3 hidden justify-between sm:flex">
                {STEPS.map((s, i) => (
                  <li key={s}>
                    <button
                      type="button"
                      disabled={i > d.step}
                      onClick={() => go(i)}
                      className={cn("flex items-center gap-1.5 text-[11px] transition-colors", i < d.step ? "text-foreground hover:text-primary" : i === d.step ? "font-semibold text-primary" : "text-muted-foreground/60")}
                    >
                      <span className={cn("grid size-4 place-items-center rounded-full text-[9px]", i < d.step ? "bg-primary text-white" : i === d.step ? "ring-2 ring-primary" : "ring-1 ring-stone-300")}>
                        {i < d.step ? <Check className="size-2.5" /> : null}
                      </span>
                      {s}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </header>

        {/* Step body */}
        <main key={d.step} className="flex-1 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {d.step === 0 && (
            <div className="py-6 text-center sm:py-12">
              <span className="bg-brand mx-auto mb-6 grid size-14 place-items-center rounded-2xl text-white shadow-[0_8px_24px_-6px_rgb(107_78_255/0.6)]"><Sparkles className="size-6" /></span>
              <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Let&apos;s find your next job</h1>
              <p className="mx-auto mt-3 max-w-md text-[15px] text-muted-foreground">Job searching is a lot. This takes about two minutes, then JobHunter does the looking for you every day.</p>
              <div className="mx-auto mt-10 grid max-w-2xl gap-3 text-left sm:grid-cols-3">
                {[
                  { icon: FileUp, title: "Share your resume", body: "We read it so you don't have to type it all in." },
                  { icon: Search, title: "Say what you want", body: "Your field, the roles, where, and your must-haves." },
                  { icon: Sparkles, title: "Get matched daily", body: "Jobs are found, scored, and explained for you." },
                ].map(({ icon: Icon, title, body }, i) => (
                  <div key={title} className="rounded-2xl border border-stone-200/80 bg-white/80 p-4 shadow-card">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-full bg-primary/10 text-primary"><Icon className="size-3.5" /></span>
                      <span className="text-[11px] font-medium text-muted-foreground">{i + 1}</span>
                    </div>
                    <div className="text-[14px] font-semibold">{title}</div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{body}</p>
                  </div>
                ))}
              </div>
              <p className="mt-8 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" /> {hosted ? "Test version. Your profile is private: only this browser can open it." : "Your profile is private and stays on this Mac."}</p>
            </div>
          )}

          {d.step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">Start with your resume</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">We&apos;ll pull out your name, experience and skills. Nothing is changed or made up; you&apos;ll review it.</p>
              </div>
              {!d.resume ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) upload(f); }}
                  className={cn(
                    "relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-white/70 px-6 py-14 text-center transition-all",
                    dragging ? "scale-[1.01] border-primary bg-primary/5" : "border-stone-300",
                  )}
                >
                  {uploading ? (
                    <>
                      <Loader2 className="mb-3 size-8 animate-spin text-primary" />
                      <div className="text-[15px] font-semibold">Reading your resume…</div>
                      <p className="mt-1 text-[13px] text-muted-foreground">{ai ? "Claude is copying out your details. This takes a few seconds." : "Pulling out your details."}</p>
                    </>
                  ) : (
                    <>
                      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><FileUp className="size-5" /></span>
                      <div className="text-[15px] font-semibold">Drop your resume here</div>
                      <p className="mt-1 text-[13px] text-muted-foreground">PDF or Word, up to 8 MB</p>
                      <Button className="mt-5" onClick={() => fileRef.current?.click()} data-testid="choose-resume">Choose a file</Button>
                      <input ref={fileRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
                    </>
                  )}
                </div>
              ) : (
                <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-card" data-testid="resume-summary">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="size-5" /></span>
                      <div>
                        <div className="text-[15px] font-semibold">Got it: {d.resume.file}</div>
                        <div className="text-[12px] text-muted-foreground">
                          {d.resume.jobs.length} {d.resume.jobs.length === 1 ? "job" : "jobs"} · {d.resume.skills.length} skills
                          {d.resume.costUsd > 0 && ` · read by Claude for about ${d.resume.costUsd < 0.01 ? "1¢" : `${Math.round(d.resume.costUsd * 100)}¢`}`}
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => set({ resume: null })}>Use a different file</Button>
                  </div>
                  {d.resume.note && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800">{d.resume.note}</p>}
                  {d.resume.jobs.length > 0 && (
                    <ul className="mt-4 space-y-1.5 border-t pt-4">
                      {d.resume.jobs.slice(0, 4).map((j, i) => (
                        <li key={i} className="flex justify-between gap-3 text-[13px]"><span><b className="font-medium">{j.title}</b>{j.company && <span className="text-muted-foreground"> · {j.company}</span>}</span><span className="shrink-0 text-muted-foreground">{j.dates}</span></li>
                      ))}
                    </ul>
                  )}
                  {d.resume.skills.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{d.resume.skills.slice(0, 12).map((s) => <span key={s} className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[12px]">{s}</span>)}</div>}
                  {d.resume.unverified > 0 && <p className="mt-3 text-[12px] text-muted-foreground">{d.resume.unverified} {d.resume.unverified === 1 ? "line wasn't" : "lines weren't"} worded exactly like your file, so they&apos;re marked for you to check later.</p>}
                </div>
              )}
              {uploadError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{uploadError}</p>}
              {!d.resume && !uploading && <button type="button" onClick={() => go(2)} className="text-[13px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">I don&apos;t have one ready. Skip for now</button>}
            </div>
          )}

          {d.step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">A bit about you</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">{d.resume ? "We filled in what we found. Fix anything that's off." : "Used for your profile and to fill in applications."}</p>
              </div>
              <div className="grid gap-4 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card sm:grid-cols-2">
                <Field label="Full name"><Input autoFocus value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="Jordan Rivera" data-testid="wiz-name" /></Field>
                <Field label="Where do you want to work?" hint="City and state, or a ZIP code"><div className="relative"><MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={d.near} onChange={(e) => set({ near: e.target.value })} placeholder="Austin, TX" className="pl-9" data-testid="wiz-near" /></div></Field>
                <Field label="Email" hint="Optional"><Input type="email" value={d.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@example.com" /></Field>
                <Field label="Phone" hint="Optional"><Input type="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="(555) 123-4567" /></Field>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" /> {hosted ? "Only you can see this. It\u2019s used to fill in your profile, never shared." : "Stays on this Mac. Never shared or sent anywhere without you."}</p>
            </div>
          )}

          {d.step === 3 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">What field are you in?</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">Pick one or more. This sets up the roles and skills we look for.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Industry">
                {industries.map((ind) => {
                  const Icon = ICONS[ind.icon] ?? Sparkles;
                  const on = d.industries.includes(ind.id);
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      aria-pressed={on}
                      data-testid={`industry-${ind.id}`}
                      onClick={() => toggleIndustry(ind)}
                      className={cn(
                        "group relative flex items-start gap-3 rounded-2xl border bg-white p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-md",
                        on ? "border-primary ring-2 ring-primary/25" : "border-stone-200/80",
                      )}
                    >
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl transition-colors", on ? "bg-primary text-white" : "bg-stone-100 text-stone-600 group-hover:bg-primary/10 group-hover:text-primary")}><Icon className="size-5" /></span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold leading-snug">{ind.label}</span>
                        <span className="block text-[12px] text-muted-foreground">{ind.blurb}</span>
                      </span>
                      {on && <Check className="absolute top-3 right-3 size-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {d.step === 4 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">Which roles are you after?</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">Pick up to {roleLimit === 8 ? "eight" : "five"}. We also catch common other names for each (like &quot;auto mechanic&quot; for Automotive Technician).</p>
              </div>
              <div className="space-y-4 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card">
                {picked.filter((i) => i.roles.length > 0).map((ind) => (
                  <div key={ind.id} data-testid={`role-chips-${ind.id}`}>
                    {picked.length > 1 && <div className="mb-2 text-[12px] font-medium tracking-wide text-muted-foreground uppercase">{ind.label}</div>}
                    <div className="flex flex-wrap gap-2" data-testid="role-chips">
                      {ind.roles.map((r) => (
                        <Chip key={r.label} on={d.roles.includes(r.label)} onClick={() => (d.roles.includes(r.label) || d.roles.length < roleLimit) && set({ roles: toggle(d.roles, r.label) })}>{r.label}</Chip>
                      ))}
                    </div>
                  </div>
                ))}
                {d.roles.filter((r) => !presetRoles.includes(r)).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {d.roles.filter((r) => !presetRoles.includes(r)).map((r) => <Chip key={r} on removable onClick={() => set({ roles: d.roles.filter((x) => x !== r) })}>{r}</Chip>)}
                  </div>
                )}
                <div className={cn(presetRoles.length > 0 && "border-t pt-4")}>
                  <div className="mb-2 text-[13px] font-medium">{presetRoles.length > 0 ? "Not listed? Add your own" : "Type the job titles you want"}</div>
                  <AddTag placeholder="e.g. Fleet Maintenance Manager" onAdd={(v) => d.roles.length < roleLimit && !d.roles.includes(v) && set({ roles: [...d.roles, v] })} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{d.roles.length}/{roleLimit} picked</p>
            </div>
          )}

          {d.step === 5 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">What matters to you?</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">We use these to rank jobs, not to hide them.</p>
              </div>
              <div className="space-y-6 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card">
                <Section title={`How far from ${d.near || "you"}?`}>
                  <Segmented label="Distance" value={d.radiusMiles} onChange={(v) => set({ radiusMiles: v })} options={[10, 25, 50, 100].map((n) => ({ value: n, label: `${n} mi` }))} />
                </Section>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Section title="Work type">
                    <div className="flex flex-wrap gap-2">
                      {([["onsite", "On-site"], ["hybrid", "Hybrid"], ["remote", "Remote"]] as const).map(([v, l]) => <Chip key={v} on={d.workTypes.includes(v)} onClick={() => set({ workTypes: toggle(d.workTypes, v) })}>{l}</Chip>)}
                    </div>
                  </Section>
                  <Section title="Schedule">
                    <div className="flex flex-wrap gap-2">
                      {([["full_time", "Full-time"], ["part_time", "Part-time"], ["contract", "Contract"]] as const).map(([v, l]) => <Chip key={v} on={d.schedule.includes(v)} onClick={() => set({ schedule: toggle(d.schedule, v) })}>{l}</Chip>)}
                    </div>
                  </Section>
                </div>
                <Section title="Lowest pay you'd take" hint="Optional. Jobs below this rank lower; jobs that don't list pay aren't penalized.">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative w-36">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                      <Input type="number" min={0} inputMode="decimal" value={d.pay.min || ""} onChange={(e) => set({ pay: { ...d.pay, min: Number(e.target.value) || 0 } })} placeholder={d.pay.period === "hour" ? "25" : "60000"} className="pl-6" data-testid="wiz-pay" />
                    </div>
                    <Segmented label="Pay period" value={d.pay.period} onChange={(v) => set({ pay: { ...d.pay, period: v } })} options={[{ value: "hour", label: "per hour" }, { value: "year", label: "per year" }]} />
                  </div>
                </Section>
                <Section title="Anything specific?" hint="Certifications, tools or skills you have. Jobs that ask for them rank higher.">
                  <div className="flex flex-wrap gap-2">
                    {presetSpecifics.map((s) => <Chip key={s} on={d.specifics.includes(s)} onClick={() => set({ specifics: toggle(d.specifics, s) })}>{s}</Chip>)}
                    {d.specifics.filter((s) => !presetSpecifics.includes(s)).map((s) => <Chip key={s} on removable onClick={() => set({ specifics: d.specifics.filter((x) => x !== s) })}>{s}</Chip>)}
                  </div>
                  <AddTag placeholder="Add your own" onAdd={(v) => !d.specifics.includes(v) && set({ specifics: [...d.specifics, v] })} />
                </Section>
                <Section title="Deal-breakers" hint="Words in a job title you never want to see (like Night shift or Sales).">
                  {d.avoid.length > 0 && <div className="flex flex-wrap gap-2">{d.avoid.map((s) => <Chip key={s} on removable onClick={() => set({ avoid: d.avoid.filter((x) => x !== s) })}>{s}</Chip>)}</div>}
                  <AddTag placeholder="e.g. Night shift" onAdd={(v) => !d.avoid.includes(v) && set({ avoid: [...d.avoid, v] })} />
                </Section>
              </div>
            </div>
          )}

          {d.step === 6 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">Looks good?</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">We&apos;ll create {d.name.split(" ")[0] || "your"}&apos;s profile and start the first search right away.</p>
              </div>
              <div className="divide-y rounded-3xl border border-stone-200/80 bg-white shadow-card" data-testid="review">
                {[
                  { step: 1, label: "Resume", value: d.resume ? d.resume.file : "Skipped (add one later in Resume Studio)" },
                  { step: 2, label: "You", value: [d.name, d.near, d.email, d.phone].filter(Boolean).join(" · ") },
                  { step: 3, label: picked.length > 1 ? "Fields" : "Field", value: picked.map((i) => i.label).join(", ") },
                  { step: 4, label: "Roles", value: d.roles.join(", ") },
                  {
                    step: 5,
                    label: "Preferences",
                    value: [
                      `Within ${d.radiusMiles} mi`,
                      d.workTypes.map((w) => ({ onsite: "On-site", hybrid: "Hybrid", remote: "Remote" })[w]).join("/"),
                      d.schedule.map((s) => ({ full_time: "Full-time", part_time: "Part-time", contract: "Contract" })[s]).join("/"),
                      d.pay.min ? `$${d.pay.min.toLocaleString()}${d.pay.period === "hour" ? "/hr" : "/yr"}+` : null,
                      d.specifics.length ? `Has ${d.specifics.join(", ")}` : null,
                      d.avoid.length ? `Skip ${d.avoid.join(", ")}` : null,
                    ].filter(Boolean).join(" · "),
                  },
                ].map((row) => (
                  <div key={row.label} className="flex items-start gap-4 px-5 py-3.5">
                    <div className="w-24 shrink-0 text-[13px] text-muted-foreground">{row.label}</div>
                    <div className="min-w-0 flex-1 text-[14px]">{row.value || <span className="text-muted-foreground">Not set</span>}</div>
                    <button type="button" onClick={() => go(row.step)} className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline"><Pencil className="size-3" /> Edit</button>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-white/70 px-4 py-3 text-[13px] text-muted-foreground ring-1 ring-stone-200/80">
                <b className="font-medium text-foreground">Where jobs come from: </b>
                {[
                  anyBoards ? "company job boards (Greenhouse, Lever, Workday and more)" : null,
                  adzuna ? `Adzuna's job search near ${d.near || "you"}` : null,
                ].filter(Boolean).join(" and ") || "Adzuna's job search, once it's connected in Settings → Job sources. Until then you can add jobs by link"}
                {anyBoards && !adzuna ? ". Connect Adzuna in Settings for local jobs too" : ""}.
              </div>
              {createError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{createError}</p>}
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="sticky bottom-0 mt-10 flex items-center justify-between gap-3 border-t border-stone-200/70 bg-[#f5f3f0]/90 py-4 backdrop-blur">
          {d.step > 0 ? <Button variant="ghost" onClick={() => go(d.step - 1)} disabled={creating}><ArrowLeft /> Back</Button> : <span />}
          <div className="flex items-center gap-3">
            {!valid && why && <span className="hidden text-[12px] text-muted-foreground sm:inline">{why}</span>}
            {d.step === 0 && <Button size="lg" onClick={() => go(1)} data-testid="wiz-start">Get started <ArrowRight /></Button>}
            {d.step > 0 && d.step < STEPS.length - 1 && (
              <Button size="lg" onClick={next} disabled={!valid || uploading} data-testid="wiz-next">
                {d.step === 1 && !d.resume ? "Continue without" : "Continue"} <ArrowRight />
              </Button>
            )}
            {d.step === STEPS.length - 1 && (
              <Button size="lg" onClick={create} disabled={creating} data-testid="wiz-create">
                {creating ? <><Loader2 className="animate-spin" /> Setting up…</> : <>Create profile &amp; find jobs <Sparkles /></>}
              </Button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
