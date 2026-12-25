"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ActionButton, api, ErrorNote } from "@/components/client";

type Issue = { severity: "block" | "warn"; message: string };
type Letter = { text: string; paragraphs: { kind: string; text: string; issues: Issue[] }[]; method: string; model: string | null; note?: string; edited: boolean; updatedAt: string };

/** Cover letter draft: every claim checked against the resume; editable; copy to paste into the application. */
export function CoverLetterCard({ jobId, letter, llm, paused, hasGeneral }: { jobId: string; letter: Letter | null; llm: boolean; paused: boolean; hasGeneral: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(letter?.text ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const problems = letter ? letter.paragraphs.flatMap((p) => p.issues.filter((i) => i.severity === "block").map((i) => `${i.message} (“${p.text.slice(0, 60)}…”)`)) : [];
  const warns = letter ? letter.paragraphs.flatMap((p) => p.issues.filter((i) => i.severity === "warn").map((i) => i.message)) : [];
  const cost = llm && !paused ? " (about $0.05–0.10)" : " (free template)";
  return (
    <section id="cover-letter" className="scroll-mt-6 space-y-3 rounded-2xl border bg-card p-5" aria-label="Cover letter" data-testid="cover-letter">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground"><FileText className="size-4" /></span>
          <div>
            <h2>Cover letter</h2>
            <p className="text-xs text-muted-foreground">
              {letter ? <>{letter.method === "llm" ? "Drafted by AI from your resume and bio" : letter.method === "general" ? "Copied from your general letter" : "Free template quoting your resume"}{letter.edited ? " · edited by you" : ""} · {new Date(letter.updatedAt).toLocaleDateString()}</> : "Only for applications that ask for one. Built from your resume and your bio, then checked claim by claim."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {hasGeneral
          ? <ActionButton url={`/api/jobs/${jobId}/cover-letter`} body={{ from: "general" }} label="Use my general letter" busyLabel="Copying…" variant="tertiary" className="-ml-3" confirm={letter ? "This replaces the letter below. Continue?" : undefined} testId="use-general-letter" />
          : <Link href="/profile#cover-letter" className="text-[13px] text-primary hover:underline">Add a general letter</Link>}
        <ActionButton url={`/api/jobs/${jobId}/cover-letter`} label={letter ? "Redraft" : `Draft cover letter${cost}`} busyLabel="Drafting…" variant={letter ? "tertiary" : "secondary"} confirm={letter?.edited ? "Redrafting replaces your edits. Continue?" : undefined} testId="draft-cover-letter" />
        </div>
      </div>
      {letter?.note && <p className="rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">{letter.note}</p>}
      {letter && (
        <>
          {problems.length > 0 ? (
            <div className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger" role="alert" data-testid="letter-problems">
              <b>Fix before using:</b>
              <ul className="mt-1 list-disc pl-4">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </div>
          ) : letter.method === "general" ? (
            <p className="text-xs text-muted-foreground" data-testid="letter-general">This is your own letter, so its claims aren&apos;t checked. Read it once before you send it.</p>
          ) : !letter.edited ? (
            <p className="text-xs text-success" data-testid="letter-ok">✓ Every claim traces to your resume, your bio or the job posting.{warns.length ? ` ${warns.length} note${warns.length === 1 ? "" : "s"} to glance at.` : ""}</p>
          ) : (
            <p className="text-xs text-muted-foreground">Your edits aren&apos;t re-checked. Keep them to things your resume supports.</p>
          )}
          <Textarea value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} className="min-h-64 font-[inherit] text-sm leading-relaxed" aria-label="Cover letter text" />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy letter"}</Button>
            <Button size="sm" variant="secondary" disabled={text === letter.text} onClick={async () => {
              setErr(null);
              try { await api(`/api/jobs/${jobId}/cover-letter`, "PUT", { text }); setSaved(true); router.refresh(); } catch (e) { setErr((e as Error).message); }
            }}>Save edits</Button>
            {saved && <span className="text-xs text-success">Saved</span>}
          </div>
          <ErrorNote text={err} />
        </>
      )}
    </section>
  );
}
