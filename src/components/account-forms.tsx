"use client";
/* Logging in, adding a login, and resetting a password. Same form rules as everywhere else (see form-field.tsx):
   the password rule is shown up front, the password can be shown while typing, and nothing has to be typed twice. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CircleCheck, Eye, EyeOff, MailCheck } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { api, ErrorNote } from "./client";
import { FormField, type ControlProps } from "./form-field";
import { Button, buttonVariants } from "./ui/button";
import { Input } from "./ui/input";
import { PASSWORD_MIN, emailProblem, focusFirstProblem, needed, passwordProblem } from "@/lib/forms";

const LINK = "font-medium text-primary underline underline-offset-4";

function Shell({ title, intro, step, children }: { title: string; intro?: string; /** Shown above the title. */ step?: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgb(107_78_255/0.10),transparent_60%),linear-gradient(to_bottom,#faf9f7,#f3f1ee)]">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center px-5 py-10">
        <Link href="/" className="mb-6 flex items-center gap-2.5 self-start"><BrandMark /><span className="text-[15px] font-semibold tracking-[-0.02em]">Sprung Back</span></Link>
        <div className="space-y-5 rounded-2xl border bg-card p-6 shadow-card">
          <div>{step && <p className="mb-1 text-[13px] font-medium text-primary">{step}</p>}<h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>{intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}</div>
          {children}
        </div>
      </div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p role="status" className="flex items-start gap-2 rounded-md border border-success/20 bg-success-soft px-3 py-2 text-sm text-success"><CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /><span>{children}</span></p>;
}

export function PasswordInput({ control, value, onChange, fresh }: { control: ControlProps; value: string; onChange: (v: string) => void; fresh?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...control} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={fresh ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} className="pr-20" />
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex items-center gap-1 px-3 text-xs font-medium text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}{show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

type Problems = { email?: string; password?: string };

/** Shared by all four forms: check, move to the first problem, send, and show what went wrong. */
function useAccountForm(check: () => Problems, send: () => Promise<void>) {
  const form = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const found = check();
    setProblems(found);
    if (found.email || found.password) { requestAnimationFrame(() => focusFirstProblem(form.current ?? undefined)); return; }
    setBusy(true);
    try { await send(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  const clear = (k: keyof Problems) => setProblems((p) => ({ ...p, [k]: undefined }));
  return { form, problems, err, busy, setBusy, submit, clear };
}

function EmailField({ value, onChange, error, hint }: { value: string; onChange: (v: string) => void; error?: string; hint?: string }) {
  return <FormField label="Email" required error={error} hint={hint}>{(c) => <Input {...c} type="email" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} />}</FormField>;
}

const checkEmail = (v: string) => needed(v, "Enter your email.") ?? emailProblem(v);
const open = (next: string) => window.location.assign(next);

/** Supabase puts what it needs after the # in its links. Read it once, then clear it from the address bar. */
function useLinkResult() {
  const [result, setResult] = useState<{ token: string; error: boolean } | null>(null);
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const q = new URLSearchParams(window.location.search);
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setResult((old) => old ?? { token: h.get("access_token") ?? "", error: h.has("error") || q.has("error") });
  }, []);
  return result;
}

function Resend({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setState("busy"); setErr(null);
    try { await api("/api/account/resend", "POST", { email }); setState("sent"); } catch (e) { setErr((e as Error).message); setState("idle"); }
  };
  return <div className="space-y-2">{state === "sent" ? <Note>Sent again. It can take a minute to arrive.</Note> : <Button type="button" variant="secondary" disabled={state === "busy"} onClick={send}>{state === "busy" ? "Sending…" : "Send the email again"}</Button>}<ErrorNote text={err} /></div>;
}

export function LoginForm({ confirmed }: { confirmed: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const link = useLinkResult();
  const f = useAccountForm(() => ({ email: checkEmail(email), password: needed(password, "Enter your password.") }), async () => open((await api<{ next: string }>("/api/account/login", "POST", { email, password })).next));
  return (
    <Shell title="Log in" intro="Open your profile on any device.">
      {link?.error ? <ErrorNote text="That link has expired or was already used. Try logging in. If your email isn't confirmed yet, we can send a new link." /> : confirmed && link && <Note>Your email is confirmed. Log in to finish.</Note>}
      <form ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <EmailField value={email} onChange={(v) => { setEmail(v); f.clear("email"); }} error={f.problems.email} />
        <FormField label="Password" required error={f.problems.password}>{(c) => <PasswordInput control={c} value={password} onChange={(v) => { setPassword(v); f.clear("password"); }} />}</FormField>
        <ErrorNote text={f.err} />
        {f.err?.startsWith("Confirm your email") && <Resend email={email} />}
        <Button type="submit" className="w-full" disabled={f.busy}>{f.busy ? "Logging in…" : "Log in"}</Button>
      </form>
      <div className="space-y-2 text-sm text-muted-foreground">
        <p><Link href="/forgot-password" className={LINK}>Forgot your password?</Link></p>
        <p>New here? <Link href="/welcome" className={LINK}>Set up your profile</Link></p>
      </div>
    </Shell>
  );
}

export function SignupForm({ initialEmail, welcome = false }: { initialEmail: string; /** The last step of the welcome setup. */ welcome?: boolean }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const home = welcome ? "/?welcome=1" : "/";
  const f = useAccountForm(() => ({ email: checkEmail(email), password: passwordProblem(password) }), async () => {
    const r = await api<{ next?: string }>("/api/account/signup", "POST", { email, password });
    if (r.next) return open(home);
    setSent(true); f.setBusy(false);
  });
  if (sent)
    return (
      <Shell title="Check your email">
        <p className="flex items-start gap-2 text-sm"><MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><span>We sent a link to <strong className="break-all">{email}</strong>. Open it, then log in. You can keep using your profile here in the meantime.</span></p>
        {welcome && <Link href={home} className={buttonVariants({ className: "w-full" })}>See my jobs</Link>}
        <p className="text-sm text-muted-foreground">Nothing after a few minutes? Check your spam folder. If you already have a login with this email, we won&apos;t send another link: <Link href="/login" className={LINK}>log in instead</Link>.</p>
        <Resend email={email} />
        <div className="flex flex-wrap gap-4 text-sm"><button type="button" className={LINK} onClick={() => setSent(false)}>Use a different email</button>{!welcome && <Link href="/" className={LINK}>Back to my profile</Link>}</div>
      </Shell>
    );
  return (
    <Shell step={welcome ? "Last step" : undefined} title={welcome ? "Save your profile with a login" : "Add a login"} intro={welcome ? "Your profile is ready, and your first search is running. Right now, only this browser can open it. With a login, you can open it anywhere." : "Right now, only this browser can open your profile. With a login, you can open it anywhere."}>
      <form ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <EmailField value={email} onChange={(v) => { setEmail(v); f.clear("email"); }} error={f.problems.email} hint="We'll send a link to confirm it's yours." />
        <FormField label="Password" required error={f.problems.password} hint={`At least ${PASSWORD_MIN} characters. A few random words work well.`}>{(c) => <PasswordInput fresh control={c} value={password} onChange={(v) => { setPassword(v); f.clear("password"); }} />}</FormField>
        <ErrorNote text={f.err} />
        <Button type="submit" className="w-full" disabled={f.busy}>{f.busy ? "Adding your login…" : "Add my login"}</Button>
      </form>
      {welcome ? (
        <div className="space-y-1 text-center"><Link href={home} className={buttonVariants({ variant: "tertiary", className: "w-full" })}>Skip for now</Link><p className="text-[13px] text-muted-foreground">You can add one later from the menu.</p></div>
      ) : (
        <div className="space-y-2 text-sm text-muted-foreground"><p>Already have one? <Link href="/login" className={LINK}>Log in</Link></p><p><Link href="/" className={LINK}>Not now</Link></p></div>
      )}
    </Shell>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const f = useAccountForm(() => ({ email: checkEmail(email) }), async () => { await api("/api/account/forgot", "POST", { email }); setSent(true); });
  return (
    <Shell title="Reset your password" intro={sent ? undefined : "Enter your email and we'll send you a link to choose a new one."}>
      {sent ? (
        <Note>If <strong className="break-all">{email}</strong> has a login, a link is on its way. Check your spam folder if it isn&apos;t there in a few minutes.</Note>
      ) : (
        <form ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
          <EmailField value={email} onChange={(v) => { setEmail(v); f.clear("email"); }} error={f.problems.email} />
          <ErrorNote text={f.err} />
          <Button type="submit" className="w-full" disabled={f.busy}>{f.busy ? "Sending…" : "Send the link"}</Button>
        </form>
      )}
      <p className="text-sm"><Link href="/login" className={LINK}>Back to log in</Link></p>
    </Shell>
  );
}

export function ResetForm() {
  const link = useLinkResult();
  const [password, setPassword] = useState("");
  const f = useAccountForm(() => ({ password: passwordProblem(password) }), async () => open((await api<{ next: string }>("/api/account/reset", "POST", { token: link?.token, password })).next));
  if (link && !link.token)
    return <Shell title="This link doesn't work"><p className="text-sm">It has expired or was already used. Links work once, for a short time.</p><p className="text-sm"><Link href="/forgot-password" className={LINK}>Send me a new link</Link></p></Shell>;
  return (
    <Shell title="Choose a new password" intro="You'll be logged out everywhere else.">
      <form ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <FormField label="New password" required error={f.problems.password} hint={`At least ${PASSWORD_MIN} characters. A few random words work well.`}>{(c) => <PasswordInput fresh control={c} value={password} onChange={(v) => { setPassword(v); f.clear("password"); }} />}</FormField>
        <ErrorNote text={f.err} />
        <Button type="submit" className="w-full" disabled={f.busy || !link}>{f.busy ? "Saving…" : "Save and log in"}</Button>
      </form>
    </Shell>
  );
}
