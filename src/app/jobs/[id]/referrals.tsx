"use client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Copy, Check, Users } from "lucide-react";

type Contact = { id: string; firstName: string; lastName: string; url: string | null; position: string | null; connectedOn: string | null };

function Person({ c, draft }: { c: Contact; draft: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(draft);
  const [copied, setCopied] = useState(false);
  const copy = async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <li className="border-t border-stone-100 pt-2.5 first:border-0 first:pt-0" data-testid="contact">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium">{c.firstName} {c.lastName}</div>
          <div className="text-xs text-muted-foreground">{c.position ?? "Position not listed"}{c.connectedOn && ` · connected ${c.connectedOn}`}</div>
        </div>
        <div className="flex shrink-0 gap-1">
          {c.url && <a href={c.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`${c.firstName}'s LinkedIn profile`}>Profile <ArrowUpRight /></a>}
          <Button size="sm" variant={open ? "secondary" : "outline"} onClick={() => setOpen(!open)}>Ask for referral</Button>
        </div>
      </div>
      {open && (
        <div className="mt-2 space-y-2">
          <Textarea aria-label={`Referral message to ${c.firstName}`} className="h-44 text-[13px]" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={copy}>{copied ? <><Check /> Copied</> : <><Copy /> Copy message</>}</Button>
            <span className="text-xs text-muted-foreground">Paste it into a LinkedIn message. You send it; the app never does.</span>
          </div>
        </div>
      )}
    </li>
  );
}

export function ReferralCard({ company, contacts, drafts, imported }: { company: string; contacts: Contact[]; drafts: Record<string, string>; imported: boolean }) {
  return (
    <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-5 space-y-3 text-sm" aria-label="People you know">
      <h2 className="flex items-center gap-2"><Users className="size-4" /> People you know at {company}</h2>
      {!imported ? (
        <p className="text-muted-foreground">Import your LinkedIn connections to see who could refer you. <Link className="text-primary underline" href="/settings#connections">Set it up in Settings</Link>.</p>
      ) : contacts.length === 0 ? (
        <p className="text-muted-foreground">None of your LinkedIn connections list {company} as their company.</p>
      ) : (
        <>
          <ul className="space-y-2.5">{contacts.map((c) => <Person key={c.id} c={c} draft={drafts[c.id]} />)}</ul>
          <p className="text-xs text-muted-foreground">Based on their profiles when you exported. Check they still work there before reaching out.</p>
        </>
      )}
    </section>
  );
}
