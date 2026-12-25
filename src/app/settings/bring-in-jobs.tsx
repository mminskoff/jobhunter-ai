"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { ErrorNote } from "@/components/client";
import { Button } from "@/components/ui/button";
import { JOBS_FILE_MAX } from "@/lib/move-jobs-limit";

const jobs = (n: number) => `${n} job${n === 1 ? "" : "s"}`;

/** Hosted copy: add the jobs someone tracks in the Mac app. */
export function BringInJobs() {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const upload = async (f: File) => {
    setErr(null); setDone(null);
    if (f.size > JOBS_FILE_MAX) return setErr("That file is over 20 MB, which is more than we can bring in.");
    setBusy(true);
    try {
      const body = new FormData();
      body.set("file", f);
      const r = await fetch("/api/move-jobs", { method: "POST", body });
      const d = (await r.json().catch(() => ({}))) as { error?: string; added: number; updated: number; kept: number };
      if (!r.ok) throw new Error(d.error ?? "That didn't work. Try again.");
      const parts = [d.added && `Added ${jobs(d.added)}.`, d.updated && `Updated ${jobs(d.updated)}.`, d.kept && `Left ${jobs(d.kept)} as they were, because nothing newer was in the file.`].filter(Boolean);
      setDone(parts.join(" ") || "That file has no jobs in it.");
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  return (
    <div className="space-y-3 border-t pt-4" data-testid="bring-in-jobs">
      <h3 className="text-[14px] font-semibold">Bring in jobs from the Mac app</h3>
      <p className="text-muted-foreground">Use Sprung Back on a Mac too? There, open Settings and choose <b>Make a jobs file</b>. Then choose that file here. It only adds and updates jobs. Nothing is deleted.</p>
      <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Jobs file from the Mac app" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <Button variant="secondary" size="sm" disabled={busy} onClick={() => file.current?.click()}><Upload aria-hidden />{busy ? "Bringing in your jobs…" : "Choose the jobs file"}</Button>
      {done && <p role="status" className="text-success">{done} <Link href="/applications" className="font-medium underline underline-offset-4">See your applications</Link></p>}
      <ErrorNote text={err} />
    </div>
  );
}
