"use client";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowUpRight, Copy, Check, UserPlus, Users, X } from "lucide-react";
import { api, ErrorNote } from "@/components/client";
import { FormField } from "@/components/form-field";
import { focusFirstProblem, linkedInUrlProblem, needed } from "@/lib/forms";
import { connectionsSearchUrl, mutualsSearchUrl } from "@/lib/companies/linkedin-search";

type Contact = { id: string; firstName: string; lastName: string; url: string | null; position: string | null; connectedOn: string | null; group?: string };
const GROUP: Record<string, { label: string; tone: string }> = {
  hiring: { label: "Design leadership", tone: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  design: { label: "Design team", tone: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  recruiting: { label: "Recruiting", tone: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
};

function Person({ c, draft }: { c: Contact; draft: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(draft);
  const [copied, setCopied] = useState(false);
  const copy = async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const remove = async () => {
    if (!confirm(`Remove ${c.firstName} from this app? Your LinkedIn account isn't affected.`)) return;
    setErr(null);
    try { await api(`/api/connections/${c.id}`, "DELETE"); router.refresh(); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <li className="border-t border-stone-100 pt-2.5 first:border-0 first:pt-0" data-testid="contact">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-medium">{c.firstName} {c.lastName}{c.group && GROUP[c.group] && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${GROUP[c.group].tone}`}>{GROUP[c.group].label}</span>}</div>
          <div className="text-xs text-muted-foreground">{c.position ?? "Position not listed"}{c.connectedOn && ` · connected ${c.connectedOn}`}</div>
        </div>
        <div className="flex shrink-0 gap-1">
          {c.url && <a href={c.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`${c.firstName}'s LinkedIn profile`}>Profile <ArrowUpRight /></a>}
          <Button size="sm" variant={open ? "secondary" : "outline"} onClick={() => setOpen(!open)}>Ask for referral</Button>
          {c.id.startsWith("added_") && <Button size="icon-sm" variant="ghost" onClick={remove} aria-label={`Remove ${c.firstName}`}><X /></Button>}
        </div>
      </div>
      <ErrorNote text={err} />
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

function AddPerson({ company, onClose }: { company: string; onClose: (added?: string) => void }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [v, setV] = useState({ name: "", url: "", position: "" });
  const [errors, setErrors] = useState<{ name?: string; url?: string }>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };
  // Checked on save, not on leaving a field: an error appearing then would move the Save button mid-click.
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = { name: needed(v.name, "Enter their name."), url: linkedInUrlProblem(v.url) };
    setErrors(found); setFailed(null);
    if (found.name || found.url) { setTimeout(() => focusFirstProblem(form.current ?? undefined)); return; }
    setBusy(true);
    try {
      await api("/api/connections", "PUT", { ...v, company });
      router.refresh();
      onClose(v.name.trim());
    } catch (x) { setFailed((x as Error).message); setBusy(false); }
  };
  return (
    <form ref={form} onSubmit={save} noValidate className="space-y-3 rounded-xl border bg-muted/30 p-4" aria-label={`Add someone at ${company}`}>
      <FormField label="Name" required error={errors.name}>
        {(c) => <Input {...c} autoFocus autoComplete="off" className="bg-white" value={v.name} onChange={set("name")} />}
      </FormField>
      <FormField label="LinkedIn profile link" required={false} hint="Open their profile and copy the address." error={errors.url}>
        {(c) => <Input {...c} type="url" inputMode="url" autoComplete="off" className="bg-white" value={v.url} onChange={set("url")} />}
      </FormField>
      <FormField label="Job title" required={false}>
        {(c) => <Input {...c} autoComplete="off" className="bg-white" value={v.position} onChange={set("position")} />}
      </FormField>
      <ErrorNote text={failed} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save person"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onClose()}>Cancel</Button>
      </div>
    </form>
  );
}

export function ReferralCard({ company, contacts, drafts }: { company: string; contacts: Contact[]; drafts: Record<string, string> }) {
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState("");
  return (
    <section id="referrals" className="scroll-mt-6 rounded-2xl border bg-card text-card-foreground shadow-card p-5 space-y-3 text-sm" aria-label="Who you know here">
      <h2 className="flex items-center gap-2"><Users className="size-4" /> Who you know here</h2>
      {contacts.length > 0 ? (
        <>
          <ul className="space-y-2.5">{contacts.map((c) => <Person key={c.id} c={c} draft={drafts[c.id]} />)}</ul>
          <p className="text-xs text-muted-foreground">Check they still work at {company} before reaching out.</p>
        </>
      ) : !adding && (
        <p className="text-muted-foreground">See which of your LinkedIn connections match {company}, then add anyone who could refer you.</p>
      )}
      <p aria-live="polite" className={saved ? "font-medium text-emerald-700" : "sr-only"}>{saved && `Saved ${saved}.`}</p>
      {adding ? (
        <AddPerson company={company} onClose={(name) => { setAdding(false); setSaved(name ?? ""); }} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <a href={connectionsSearchUrl(company)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: contacts.length ? "outline" : "default", size: "sm" })} data-testid="known-link">Find them on LinkedIn <ArrowUpRight /></a>
          <Button size="sm" variant="outline" onClick={() => { setSaved(""); setAdding(true); }}><UserPlus /> Add someone</Button>
        </div>
      )}
      <div className="space-y-2 border-t border-stone-100 pt-3">
        <p className="text-xs text-muted-foreground">Know someone who knows someone? LinkedIn shows people at {company} you share a connection with.</p>
        <a href={mutualsSearchUrl(company)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })} data-testid="mutuals-link">Find mutual connections <ArrowUpRight /></a>
      </div>
    </section>
  );
}
