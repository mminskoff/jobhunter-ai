"use client";

import { BrandMark } from "@/components/brand-mark";
import { PlaceInput } from "@/components/place-input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Briefcase, Calculator, Check, Code, Cog, Compass, Database, Factory, FileUp, GraduationCap, Hammer, HandHeart, Handshake,
  HardHat, HeartPulse, Loader2, Lock, Megaphone, Monitor, Palette, Pencil, Scale, Scissors, Search, ShoppingBag, Sparkles, SprayCan, Truck, Users,
  UtensilsCrossed, Wrench,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEVEL_LABELS, PICKABLE_LEVELS } from "@/lib/roles";
import { LevelQuestion, LimitsQuestion, PayQuestion, YearsQuestion } from "@/components/search-questions";
import { LIMITS } from "@/lib/profiles/limits";
import { payProblem, payText, type Pay } from "@/lib/profiles/pay";
import { AddTag, Chip, Segmented, toggle } from "@/components/pickers";
import { FieldError, FieldGroup, FormField, RequiredTag } from "@/components/form-field";
import { emailProblem, focusFirstProblem, needed, phoneProblem } from "@/lib/forms";
import { groupFields, maxRoles, type IndustryPreset } from "@/lib/profiles/industries";
import { cleanRole } from "@/lib/profiles/roles";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Wrench, HardHat, Code, Palette, HeartPulse, UtensilsCrossed, Truck, ShoppingBag, Briefcase, GraduationCap, Sparkles,
  Compass, Database, Monitor, Megaphone, Handshake, Calculator, Users, Scale, HandHeart, Hammer, Factory, Cog, Scissors, SprayCan,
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
  /** The field we picked for them from their resume. They can change it. */
  guessed: string | null;
  /** Roles that match their resume. The ones in a field they pick start picked. */
  suggested: string[];
  roles: string[];
  /** Levels they want. None means any. */
  levels: string[];
  specifics: string[];
  avoid: string[];
  workTypes: WorkType[];
  schedule: Schedule[];
  radiusMiles: number;
  pay: Pay;
  years: number;
  /** The years came from their resume. */
  yearsGuessed: boolean;
  limits: string[];
}

const EMPTY: Draft = {
  step: 0, resume: null, name: "", email: "", phone: "", near: "", industries: [], guessed: null, suggested: [], roles: [], levels: [], specifics: [], avoid: [],
  workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 0, period: "hour" }, years: 0, yearsGuessed: false, limits: [],
};

/** Says an answer was filled in from the resume, so nobody wonders why it's already picked. */
function FromResume({ testId, className, children }: { testId: string; className?: string; children: React.ReactNode }) {
  return <p className={cn("flex items-start gap-2 rounded-xl bg-primary/10 px-3 py-2 text-[14px]", className)} data-testid={testId}><Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><span>{children}</span></p>;
}

/* ---------------- The wizard ---------------- */

export function Wizard({ industries, ai, adzuna, hosted = false, hasProfile = false, canLogIn = false, loggedIn = false, deleted = false }: { industries: IndustryPreset[]; ai: boolean; adzuna: boolean; hosted?: boolean; hasProfile?: boolean; canLogIn?: boolean; loggedIn?: boolean; /** They just deleted everything. */ deleted?: boolean }) {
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

  // Keep progress if the page is reloaded. A shared demo link (/welcome?new=1) starts over instead; the "new"
  // is then dropped from the address so a reload keeps what was just typed.
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).has("new")) {
        localStorage.removeItem(DRAFT_KEY);
        window.history.replaceState(null, "", "/welcome");
      }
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
  const guess = d.resume ? picked.find((i) => i.id === d.guessed) : undefined;
  const guessedRoles = d.resume ? d.roles.filter((r) => d.suggested.includes(r)) : [];
  const presetRoles = picked.flatMap((i) => i.roles.map((r) => r.label));
  const presetSpecifics = [...new Set(picked.flatMap((i) => i.specifics))];
  const roleLimit = maxRoles(picked.length);
  const tooMany = `You can pick up to ${roleLimit}. Remove one to add another.`;
  const [roleNote, setRoleNote] = useState<string>();
  /** Pick or unpick a field. Unpicking drops that field's suggested roles and skills you'd chosen. */
  const toggleIndustry = (ind: IndustryPreset) => {
    if (!d.industries.includes(ind.id)) {
      const add = d.suggested.filter((r) => ind.roles.some((x) => x.label === r) && !d.roles.includes(r));
      return set({ industries: [...d.industries, ind.id], roles: [...d.roles, ...add].slice(0, Math.max(d.roles.length, maxRoles(d.industries.length + 1))) });
    }
    const rest = picked.filter((i) => i.id !== ind.id);
    const keepRole = (r: string) => !ind.roles.some((x) => x.label === r) || rest.some((i) => i.roles.some((x) => x.label === r));
    const keepSpec = (s: string) => !ind.specifics.includes(s) || rest.some((i) => i.specifics.includes(s));
    set({ industries: d.industries.filter((x) => x !== ind.id), roles: d.roles.filter(keepRole), specifics: d.specifics.filter(keepSpec) });
  };
  /** What still needs fixing on this step, by field. */
  const problems = useMemo((): Record<string, string | undefined> => {
    switch (d.step) {
      case 2:
        return {
          name: needed(d.name, "Enter your name."),
          near: needed(d.near, "Enter a city and state, or a ZIP code."),
          email: emailProblem(d.email),
          phone: phoneProblem(d.phone),
        };
      case 3:
        return { industries: d.industries.length ? undefined : "Pick at least one field to continue." };
      case 4:
        return { roles: d.roles.length ? undefined : "Pick at least one role, or type your own." };
      case 5:
        return { workTypes: d.workTypes.length ? undefined : "Pick at least one work type.", schedule: d.schedule.length ? undefined : "Pick at least one schedule.", pay: payProblem(d.pay) };
      default:
        return {};
    }
  }, [d]);
  const valid = !Object.values(problems).some(Boolean);
  /** Errors show once someone leaves a field or tries to continue, never while they're still typing. */
  const [touched, setTouched] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const problem = (k: string) => (tried || touched.includes(k) ? problems[k] : undefined);
  const leave = (k: string) => () => setTouched((t) => (t.includes(k) ? t : [...t, k]));

  const go = useCallback((step: number) => { setTried(false); setTouched([]); setD((x) => ({ ...x, step: Math.max(0, Math.min(STEPS.length - 1, step)) })); }, []);
  const next = useCallback(() => {
    if (uploading) return;
    if (valid) return go(d.step + 1);
    setTried(true);
    requestAnimationFrame(() => focusFirstProblem());
  }, [valid, uploading, go, d.step]);

  const rolesIn = (ids: string[], roles: string[]) => {
    const inFields = industries.filter((i) => ids.includes(i.id)).flatMap((i) => i.roles.map((r) => r.label));
    return roles.filter((r) => inFields.includes(r));
  };
  /** The field and roles a resume points to. Never replaces anything they picked themselves. */
  const fromResume = (x: Draft, field: string | null, suggested: string[]): Partial<Draft> => {
    const same = (a: string[], b: string[]) => a.join("|") === b.join("|");
    const untouched = x.guessed ? same(x.industries, [x.guessed]) && same(x.roles, rolesIn([x.guessed], x.suggested)) : !x.industries.length && !x.roles.length;
    if (untouched) return { industries: field ? [field] : [], guessed: field, suggested, roles: rolesIn(field ? [field] : [], suggested) };
    return { suggested, roles: x.roles.length ? x.roles : rolesIn(x.industries, suggested) };
  };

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
        ...(!x.years || x.yearsGuessed ? { years: data.years ?? 0, yearsGuessed: Boolean(data.years) } : {}),
        ...fromResume(x, data.field ?? null, data.roles ?? []),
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
      router.push(canLogIn ? "/signup?welcome=1" : "/?welcome=1");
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

  // The login comes after the profile is made, on its own page (/signup?welcome=1).
  const shown: string[] = canLogIn ? [...STEPS, "Login"] : [...STEPS];
  const pct = Math.round((d.step / (shown.length - 1)) * 100);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgb(107_78_255/0.10),transparent_60%),linear-gradient(to_bottom,#faf9f7,#f3f1ee)]">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col px-5 py-6 sm:py-10">
        {/* Header and progress */}
        <header className="mb-8">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark />
              <span className="text-[15px] font-semibold tracking-[-0.02em]">Sprung Back</span>
            </div>
            {(!hosted || hasProfile) && <Link href="/" className="text-[13px] text-muted-foreground hover:text-foreground" data-testid="wizard-exit">{hosted ? "Back to my profile" : "Exit setup"}</Link>}
            {canLogIn && !hasProfile && <Link href="/login" className="text-[13px] text-muted-foreground underline underline-offset-4 hover:text-foreground" data-testid="wizard-login">Already have a login? Log in</Link>}
          </div>
          {deleted && d.step === 0 && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">Your profile and everything in it are deleted. You&apos;re welcome back anytime.</p>}
          {d.step > 0 && (
            <div aria-label={`Step ${d.step + 1} of ${shown.length}: ${shown[d.step]}`}>
              <div className="mb-2 flex items-baseline justify-between text-[12px] sm:hidden">
                <span className="font-medium text-foreground">{STEPS[d.step]}</span>
                <span className="text-muted-foreground">Step {d.step + 1} of {shown.length}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-stone-200/80 sm:hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="bg-brand h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
              </div>
              <ol className="mt-4 hidden sm:flex">
                {shown.map((s, i) => (
                  <li key={s} className="relative flex-1">
                    {i > 0 && <span aria-hidden className={cn("absolute top-3.5 right-1/2 left-[-50%] h-0.5 transition-colors duration-500", i <= d.step ? "bg-primary" : "bg-stone-200")} />}
                    <button
                      type="button"
                      disabled={i > d.step}
                      aria-current={i === d.step ? "step" : undefined}
                      onClick={() => go(i)}
                      className={cn("group relative z-10 mx-auto flex flex-col items-center gap-1.5 text-[12px] transition-colors", i < d.step ? "text-foreground hover:text-primary" : i === d.step ? "font-semibold text-primary" : "text-stone-500")}
                    >
                      <span className={cn(
                        "grid size-7 place-items-center rounded-full text-[12px] font-semibold tabular-nums transition-all",
                        i < d.step ? "bg-primary text-white" : i === d.step ? "bg-brand text-white shadow-[0_2px_10px_-2px_rgb(107_78_255/0.6)] ring-4 ring-primary/15" : "border border-stone-300 bg-white text-stone-500",
                      )}>
                        {i < d.step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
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
              <BrandMark className="mx-auto mb-6 size-16 shadow-[0_8px_24px_-6px_rgb(107_78_255/0.6)]" />
              <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Welcome to Sprung Back</h1>
              <p className="mx-auto mt-3 max-w-md text-[15px] text-muted-foreground">Let&apos;s find your next job. Setup takes about two minutes, then Sprung Back does the looking for you every day. Have your resume handy if you can. Your answers save as you go.</p>
              <div className="mx-auto mt-12 grid max-w-2xl gap-x-4 gap-y-8 text-left sm:grid-cols-3">
                {[
                  { icon: FileUp, title: "Share your resume", body: "We read it so you don't have to type it all in." },
                  { icon: Search, title: "Job details", body: "Your field, roles, level, location and pay." },
                  { icon: Sparkles, title: "Get matched daily", body: "Jobs are found, scored, and explained for you." },
                ].map(({ icon: Icon, title, body }, i) => (
                  <div key={title} className="relative rounded-2xl border border-stone-200/80 bg-white p-5 pt-7 shadow-card">
                    <span className="bg-brand absolute -top-4 left-5 grid size-8 place-items-center rounded-full text-[14px] font-semibold text-white shadow-[0_4px_12px_-2px_rgb(107_78_255/0.55)] ring-4 ring-[#f8f6fb]">{i + 1}</span>
                    <Icon className="absolute top-5 right-5 size-5 text-primary/70" aria-hidden />
                    <div className="pr-7 text-[15px] font-semibold">{title}</div>
                    <p className="mt-1 text-[13px] text-muted-foreground">{body}</p>
                  </div>
                ))}
              </div>
              <p className="mt-8 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" /> {hosted ? loggedIn ? "Beta. Your profile is private: only your login can open it." : canLogIn ? "Beta. Your profile is private: only this browser can open it, until you add a login." : "Beta. Your profile is private: only this browser can open it." : "Your profile is private and stays on this Mac."}</p>
            </div>
          )}

          {d.step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">Start with your resume<RequiredTag required={false} /></h1>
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
            </div>
          )}

          {d.step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">A bit about you</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">{d.resume ? "We filled in what we found. Fix anything that's off." : "Used for your profile and to fill in applications."}</p>
              </div>
              <div className="space-y-5 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card sm:p-6">
                <FormField label="Full name" required error={problem("name")} className="max-w-md">
                  {(c) => <Input {...c} autoFocus autoComplete="name" value={d.name} onChange={(e) => set({ name: e.target.value })} onBlur={leave("name")} data-testid="wiz-name" />}
                </FormField>
                <FormField label="Where do you want to work?" required hint="Start typing a city or ZIP code, then pick from the list." error={problem("near")}>
                  {(c) => <PlaceInput control={c} value={d.near} onChange={(near) => set({ near })} onBlur={leave("near")} className="max-w-xs" data-testid="wiz-near" />}
                </FormField>
                <FormField label="Email" required={false} hint="Used to fill in applications." error={problem("email")} className="max-w-md">
                  {(c) => <Input {...c} type="email" autoComplete="email" value={d.email} onChange={(e) => set({ email: e.target.value })} onBlur={leave("email")} data-testid="wiz-email" />}
                </FormField>
                <FormField label="Phone" required={false} hint="Include the area code. Any format works." error={problem("phone")}>
                  {(c) => <Input {...c} type="tel" autoComplete="tel" value={d.phone} onChange={(e) => set({ phone: e.target.value })} onBlur={leave("phone")} className="max-w-[14rem]" data-testid="wiz-phone" />}
                </FormField>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" /> {hosted ? "Only you can see this. It\u2019s used to fill in your profile, never shared." : "Stays on this Mac. Never shared or sent anywhere without you."}</p>
            </div>
          )}

          {d.step === 3 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">What field are you in?<RequiredTag required /></h1>
                <p className="mt-1 text-[14px] text-muted-foreground">Pick one or more. This sets up the roles and skills we look for.</p>
                {guess && <FromResume testId="field-guess" className="mt-3">We picked <span className="font-medium">{guess.label}</span> from your resume. Not right? Tap it to remove it, then pick another.</FromResume>}
              </div>
              <FieldError text={problem("industries")} />
              <div className="space-y-6" role="group" aria-label="Industry" data-problem={problem("industries") ? "true" : undefined}>
                {groupFields(industries).map(({ group, fields }) => (
                  <section key={group} aria-label={group}>
                    <h2 className="mb-2.5 text-[14px] font-semibold text-foreground">{group}</h2>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {fields.map((ind) => {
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
                              "group relative flex items-start gap-3 rounded-2xl border bg-white p-3 pr-8 text-left shadow-card transition-all hover:-translate-y-0.5 sm:p-4 sm:pr-8 hover:shadow-md",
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
                  </section>
                ))}
              </div>
            </div>
          )}

          {d.step === 4 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">Which roles are you after?<RequiredTag required /></h1>
                <p className="mt-1 text-[14px] text-muted-foreground">Pick at least one, up to {roleLimit === 8 ? "eight" : "five"}. We also catch common other names for each (like &quot;auto mechanic&quot; for Automotive Technician).</p>
              </div>
              {guessedRoles.length > 0 && <FromResume testId="role-guess">We picked <span className="font-medium">{guessedRoles.join(", ")}</span> from your resume. Tap {guessedRoles.length > 1 ? "one" : "it"} to remove it, or add more.</FromResume>}
              <FieldError text={problem("roles") ?? roleNote} />
              <div role="group" aria-label="Roles" data-problem={problem("roles") ? "true" : undefined} className="space-y-4 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card">
                {picked.filter((i) => i.roles.length > 0).map((ind) => (
                  <div key={ind.id} data-testid={`role-chips-${ind.id}`}>
                    {picked.length > 1 && <div className="mb-2 text-[12px] font-medium tracking-wide text-muted-foreground uppercase">{ind.label}</div>}
                    <div className="flex flex-wrap gap-2" data-testid="role-chips">
                      {ind.roles.map((r) => (
                        <Chip key={r.label} on={d.roles.includes(r.label)} onClick={() => {
                          const full = !d.roles.includes(r.label) && d.roles.length >= roleLimit;
                          setRoleNote(full ? tooMany : undefined);
                          if (!full) set({ roles: toggle(d.roles, r.label) });
                        }}>{r.label}</Chip>
                      ))}
                    </div>
                  </div>
                ))}
                {d.roles.filter((r) => !presetRoles.includes(r)).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {d.roles.filter((r) => !presetRoles.includes(r)).map((r) => <Chip key={r} on removable onClick={() => { setRoleNote(undefined); set({ roles: d.roles.filter((x) => x !== r) }); }}>{r}</Chip>)}
                  </div>
                )}
                <div className={cn(presetRoles.length > 0 && "border-t pt-4")}>
                  <AddTag label={presetRoles.length > 0 ? "Not listed? Add your own" : "Type a job title you want"} hint="One title at a time. For example, Fleet Maintenance Manager." onAdd={(v) => {
                    const role = cleanRole(v); // fixes misspellings
                    if (d.roles.includes(role)) return `${role} is already on your list.`;
                    if (d.roles.length >= roleLimit) return tooMany;
                    set({ roles: [...d.roles, role] });
                  }} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{d.roles.length} of {roleLimit} picked</p>
              <div className="rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card" data-testid="wiz-levels">
                <LevelQuestion value={d.levels} onChange={(levels) => set({ levels })} />
                <div className="mt-6"><YearsQuestion value={d.years} fromResume={Boolean(d.resume) && d.yearsGuessed} onChange={(years) => set({ years, yearsGuessed: false })} /></div>
              </div>
            </div>
          )}

          {d.step === 5 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">What matters to you?</h1>
                <p className="mt-1 text-[14px] text-muted-foreground">We use these to rank jobs, not to hide them.</p>
              </div>
              <div className="space-y-6 rounded-3xl border border-stone-200/80 bg-white p-5 shadow-card">
                <FieldGroup title={`How far from ${d.near || "you"}?`}>
                  <Segmented label="Distance" value={d.radiusMiles} onChange={(v) => set({ radiusMiles: v })} options={[10, 25, 50, 100].map((n) => ({ value: n, label: `${n} mi` }))} />
                </FieldGroup>
                <div className="space-y-6">
                  <FieldGroup title="Work type" hint="Pick all that work for you." required error={problem("workTypes")}>
                    <div className="flex flex-wrap gap-2">
                      {([["onsite", "On-site"], ["hybrid", "Hybrid"], ["remote", "Remote"]] as const).map(([v, l]) => <Chip key={v} on={d.workTypes.includes(v)} onClick={() => set({ workTypes: toggle(d.workTypes, v) })}>{l}</Chip>)}
                    </div>
                  </FieldGroup>
                  <FieldGroup title="Schedule" hint="Pick all that work for you." required error={problem("schedule")}>
                    <div className="flex flex-wrap gap-2">
                      {([["full_time", "Full-time"], ["part_time", "Part-time"], ["contract", "Contract"]] as const).map(([v, l]) => <Chip key={v} on={d.schedule.includes(v)} onClick={() => set({ schedule: toggle(d.schedule, v) })}>{l}</Chip>)}
                    </div>
                  </FieldGroup>
                </div>
                <PayQuestion value={d.pay} onChange={(pay) => set({ pay })} error={problem("pay")} />
                <FieldGroup title="Anything specific?" required={false} hint="Certifications, tools or skills you have. Jobs that ask for them rank higher.">
                  <div className="flex flex-wrap gap-2">
                    {presetSpecifics.map((s) => <Chip key={s} on={d.specifics.includes(s)} onClick={() => set({ specifics: toggle(d.specifics, s) })}>{s}</Chip>)}
                    {d.specifics.filter((s) => !presetSpecifics.includes(s)).map((s) => <Chip key={s} on removable onClick={() => set({ specifics: d.specifics.filter((x) => x !== s) })}>{s}</Chip>)}
                  </div>
                  <AddTag label="Add your own" onAdd={(v) => { if (d.specifics.includes(v)) return `${v} is already on your list.`; set({ specifics: [...d.specifics, v] }); }} />
                </FieldGroup>
                <LimitsQuestion value={d.limits} onChange={(limits) => set({ limits })} />
                <FieldGroup title="Deal-breakers" required={false} hint="Words in a job title you never want to see.">
                  {d.avoid.length > 0 && <div className="flex flex-wrap gap-2">{d.avoid.map((s) => <Chip key={s} on removable onClick={() => set({ avoid: d.avoid.filter((x) => x !== s) })}>{s}</Chip>)}</div>}
                  <AddTag label="Add a word or phrase" hint="For example, Night shift." onAdd={(v) => { if (d.avoid.includes(v)) return `${v} is already on your list.`; set({ avoid: [...d.avoid, v] }); }} />
                </FieldGroup>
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
                  { step: 4, label: "Level", value: PICKABLE_LEVELS.filter((l) => d.levels.includes(l)).map((l) => LEVEL_LABELS[l]).join(", ") || "Any" },
                  { step: 4, label: "Experience", value: d.years ? `${d.years} ${d.years === 1 ? "year" : "years"}` : "" },
                  {
                    step: 5,
                    label: "Preferences",
                    value: [
                      `Within ${d.radiusMiles} mi`,
                      d.workTypes.map((w) => ({ onsite: "On-site", hybrid: "Hybrid", remote: "Remote" })[w]).join("/"),
                      d.schedule.map((s) => ({ full_time: "Full-time", part_time: "Part-time", contract: "Contract" })[s]).join("/"),
                      payText(d.pay) || null,
                      d.specifics.length ? `Has ${d.specifics.join(", ")}` : null,
                      d.limits.length ? `Can't do: ${LIMITS.filter((l) => d.limits.includes(l.id)).map((l) => l.label.toLowerCase()).join(", ")}` : null,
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
                  "company job boards (Greenhouse, Lever, Workday and more)",
                  adzuna ? `Adzuna's job search near ${d.near || "you"}` : null,
                ].filter(Boolean).join(" and ")}
                {!adzuna && !hosted ? ". Connect Adzuna in Settings for local jobs too" : ""}.
              </div>
              {createError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">{createError}</p>}
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="sticky bottom-0 mt-10 flex items-center justify-between gap-3 border-t border-stone-200/70 bg-[#f5f3f0]/90 py-4 backdrop-blur">
          {d.step > 0 ? <Button variant="ghost" onClick={() => go(d.step - 1)} disabled={creating}><ArrowLeft /> <span>Back<span className="hidden sm:inline"> to {STEPS[d.step - 1].toLowerCase()}</span></span></Button> : <span />}
          <div className="flex items-center gap-3">
            {d.step === 0 && <Button size="lg" onClick={() => go(1)} data-testid="wiz-start">Get started <ArrowRight /></Button>}
            {d.step > 0 && d.step < STEPS.length - 1 && (
              <Button size="lg" onClick={next} disabled={uploading} data-testid="wiz-next">
                {uploading ? "Reading your resume\u2026" : d.step === 1 && !d.resume ? "Skip the resume" : `Next: ${STEPS[d.step + 1].toLowerCase()}`} <ArrowRight />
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
