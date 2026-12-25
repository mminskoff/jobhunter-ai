"use client";
import { useRef, useState } from "react";
import { Download } from "lucide-react";
import { PasswordInput } from "@/components/account-forms";
import { api, ErrorNote } from "@/components/client";
import { FormField } from "@/components/form-field";
import { Button, buttonVariants } from "@/components/ui/button";
import { focusFirstProblem } from "@/lib/forms";
import { BringInJobs } from "./bring-in-jobs";

/** Hosted copy: take a copy of everything, or delete it for good. `email` is set when they use a login. */
export function MyData({ email }: { email: string | null }) {
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string>();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const erase = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (email && !password) {
      setProblem("Enter your password.");
      requestAnimationFrame(() => focusFirstProblem(form.current ?? undefined));
      return;
    }
    setBusy(true);
    try {
      await api("/api/my-data", "DELETE", { confirm: true, password });
      window.location.assign("/welcome?deleted=1");
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  const cancel = () => { setAsking(false); setPassword(""); setProblem(undefined); setErr(null); };

  return (
    <section id="your-data" data-testid="your-data" className="space-y-4 rounded-2xl border bg-card p-4 text-sm text-card-foreground shadow-card" aria-label="Your data">
      <div className="space-y-2">
        <h2>Your data</h2>
        <p className="text-muted-foreground">Get a copy of your resume, applications, notes and settings in one zip file.</p>
        <a href="/api/my-data" download className={buttonVariants({ variant: "secondary", size: "sm" })}><Download aria-hidden />Download my data</a>
      </div>
      <BringInJobs />
      <div className="space-y-3 border-t pt-4">
        <h3 className="text-[14px] font-semibold">Delete everything</h3>
        <p className="text-muted-foreground">Deletes your {email ? "login, " : ""}profile, resumes, applications and notes. This can&apos;t be undone. If they&apos;re in one of our backups, that copy is gone within 30 days.</p>
        {asking ? (
          <form ref={form} onSubmit={erase} noValidate className="max-w-sm space-y-3">
            <p className="font-medium">Delete everything for good? You may want to download your data first.</p>
            {email && <FormField label="Your password" required error={problem} hint={<>For <span className="break-all">{email}</span>, so we know it&apos;s you.</>}>{(c) => <PasswordInput control={c} value={password} onChange={(v) => { setPassword(v); setProblem(undefined); }} />}</FormField>}
            <ErrorNote text={err} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" disabled={busy}>{busy ? "Deleting…" : "Yes, delete everything"}</Button>
              <Button type="button" variant="tertiary" onClick={cancel} disabled={busy}>Keep my profile</Button>
            </div>
          </form>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>Delete everything…</Button>
        )}
      </div>
    </section>
  );
}
