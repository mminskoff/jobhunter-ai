"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/components/client";
import { CompanyAvatar } from "@/components/common";
import { Button } from "@/components/ui/button";

/** An application that never got an answer. Letting go only updates the person's own list, and can be undone here. */
export function LetGoRow({ jobId, title, company, quietDays, note }: { jobId: string; title: string; company: string; quietDays: number; note: string }) {
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function move(status: "Withdrawn" | "Applied") {
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/applications/${jobId}`, "POST", { status, note: status === "Withdrawn" ? note : "Keeping it open" });
      setGone(status === "Withdrawn");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3" data-testid="let-go">
      <CompanyAvatar name={company} />
      <div className="min-w-0 flex-1 basis-48">
        <Link href={`/jobs/${jobId}`} className="block text-sm font-medium hover:text-primary">{company}</Link>
        <p className="text-[13px]/5 text-muted-foreground" role="status">{gone ? "Let go. One less thing to carry." : `${title}. No word for ${quietDays} days`}</p>
        {err && <p role="alert" className="text-[13px]/5 text-danger">{err}</p>}
      </div>
      <Button size="sm" variant={gone ? "tertiary" : "secondary"} disabled={busy} onClick={() => void move(gone ? "Applied" : "Withdrawn")}>
        {busy ? "Saving…" : gone ? "Undo" : "Let it go"}<span className="sr-only"> {company}</span>
      </Button>
    </li>
  );
}
