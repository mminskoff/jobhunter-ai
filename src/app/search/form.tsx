"use client";
/* The same questions as the welcome steps, on one page. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ErrorNote } from "@/components/client";
import { FieldGroup, FormField } from "@/components/form-field";
import { AddTag, Chip, Segmented, toggle } from "@/components/pickers";
import { PlaceInput } from "@/components/place-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { focusFirstProblem, needed } from "@/lib/forms";
import { maxRoles, type IndustryPreset } from "@/lib/profiles/industries";
import { cleanRole } from "@/lib/profiles/roles";
import type { SearchInput } from "@/lib/profiles/search";

const DISTANCES = [10, 25, 50, 100];

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={title} className="space-y-6 rounded-2xl border bg-card p-5 shadow-card md:p-6"><h2>{title}</h2>{children}</section>;
}

/** Picked answers that aren't in the suggestions, each with an x to remove it. */
function Own({ items, remove }: { items: string[]; remove: (v: string) => void }) {
  return items.map((x) => <Chip key={x} on removable onClick={() => remove(x)}>{x}<span className="sr-only">, remove</span></Chip>);
}

export function SearchForm({ fields, initial }: { fields: IndustryPreset[]; initial: SearchInput }) {
  const [d, setD] = useState(initial);
  const [tried, setTried] = useState(false);
  const [roleNote, setRoleNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const saved = useRef(false);
  const set = (patch: Partial<SearchInput>) => setD((x) => ({ ...x, ...patch }));
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { if (!saved.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const picked = fields.filter((f) => d.industries.includes(f.id));
  const presetRoles = picked.flatMap((f) => f.roles.map((r) => r.label));
  const presetSkills = [...new Set(picked.flatMap((f) => f.specifics))];
  const limit = maxRoles(picked.length);
  const full = `You can pick up to ${limit}. Remove one to add another.`;
  const problems = {
    fields: d.industries.length ? undefined : "Pick at least one field.",
    roles: !d.roles.length ? "Pick at least one role, or type your own." : d.roles.length > limit ? `That's ${d.roles.length} roles. Remove ${d.roles.length - limit} to get to ${limit}.` : undefined,
    near: needed(d.near, "Enter a city and state, or a ZIP code."),
    work: d.workTypes.length ? undefined : "Pick at least one work type.",
    schedule: d.schedule.length ? undefined : "Pick at least one schedule.",
  };
  const show = (k: keyof typeof problems) => (tried ? problems[k] : undefined);
  const addRole = (role: string) => {
    if (d.roles.length >= limit) return full;
    set({ roles: [...d.roles, role] });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setTried(true);
    if (Object.values(problems).some(Boolean)) { requestAnimationFrame(() => focusFirstProblem(form.current ?? undefined)); return; }
    setBusy(true);
    try { await api("/api/profile/search", "PUT", { ...d, industry: d.industries[0] }); saved.current = true; window.location.assign("/?updated=1"); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      <Panel title="The job">
        <FieldGroup title="Field" hint="Pick one or more." required error={show("fields")}>
          <div className="flex flex-wrap gap-2">{fields.map((f) => <Chip key={f.id} on={d.industries.includes(f.id)} onClick={() => { setRoleNote(undefined); set({ industries: toggle(d.industries, f.id) }); }}>{f.label}</Chip>)}</div>
        </FieldGroup>
        <FieldGroup title="Roles" hint={`Up to ${limit}. We also catch other names for the same job.`} required error={show("roles") ?? roleNote}>
          <div className="flex flex-wrap gap-2">
            <Own items={d.roles.filter((r) => !presetRoles.includes(r))} remove={(r) => { setRoleNote(undefined); set({ roles: d.roles.filter((x) => x !== r) }); }} />
            {[...new Set(presetRoles)].map((r) => (
              <Chip key={r} on={d.roles.includes(r)} onClick={() => { if (d.roles.includes(r)) { setRoleNote(undefined); set({ roles: d.roles.filter((x) => x !== r) }); } else setRoleNote(addRole(r)); }}>{r}</Chip>
            ))}
          </div>
          <AddTag label="Not listed? Add your own" hint="One title at a time. For example, Fleet Maintenance Manager." onAdd={(v) => { const role = cleanRole(v); return d.roles.includes(role) ? `${role} is already on your list.` : addRole(role); }} />
        </FieldGroup>
      </Panel>

      <Panel title="Where and when">
        <FormField label="Where do you want to work?" required hint="Start typing a city or ZIP code, then pick from the list." error={show("near")}>
          {(c) => <PlaceInput control={c} value={d.near} onChange={(near) => set({ near })} className="max-w-xs" />}
        </FormField>
        <FieldGroup title="How far away?">
          <Segmented label="Distance" value={d.radiusMiles} onChange={(radiusMiles) => set({ radiusMiles })} options={[...new Set([...DISTANCES, initial.radiusMiles])].sort((a, b) => a - b).map((n) => ({ value: n, label: `${n} mi` }))} />
        </FieldGroup>
        <FieldGroup title="Work type" hint="Pick all that work for you." required error={show("work")}>
          <div className="flex flex-wrap gap-2">{([["onsite", "On-site"], ["hybrid", "Hybrid"], ["remote", "Remote"]] as const).map(([v, l]) => <Chip key={v} on={d.workTypes.includes(v)} onClick={() => set({ workTypes: toggle(d.workTypes, v) })}>{l}</Chip>)}</div>
        </FieldGroup>
        <FieldGroup title="Schedule" hint="Pick all that work for you." required error={show("schedule")}>
          <div className="flex flex-wrap gap-2">{([["full_time", "Full-time"], ["part_time", "Part-time"], ["contract", "Contract"]] as const).map(([v, l]) => <Chip key={v} on={d.schedule.includes(v)} onClick={() => set({ schedule: toggle(d.schedule, v) })}>{l}</Chip>)}</div>
        </FieldGroup>
      </Panel>

      <Panel title="What matters to you">
        <FieldGroup title="Lowest pay you'd take" required={false} hint={`Numbers only, before tax. For example, ${d.pay.period === "hour" ? "25" : "60000"}. Jobs that don't list pay aren't marked down.`}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-36">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground" aria-hidden>$</span>
              <Input type="number" min={0} inputMode="decimal" value={d.pay.min || ""} onChange={(e) => set({ pay: { ...d.pay, min: Number(e.target.value) || 0 } })} aria-label="Lowest pay in dollars" className="pl-6" />
            </div>
            <Segmented label="Pay period" value={d.pay.period} onChange={(period) => set({ pay: { ...d.pay, period } })} options={[{ value: "hour", label: "per hour" }, { value: "year", label: "per year" }]} />
          </div>
        </FieldGroup>
        <FieldGroup title="Skills and certifications" required={false} hint="Jobs that ask for these rank higher.">
          <div className="flex flex-wrap gap-2">
            <Own items={d.specifics.filter((x) => !presetSkills.includes(x))} remove={(v) => set({ specifics: d.specifics.filter((x) => x !== v) })} />
            {presetSkills.map((x) => <Chip key={x} on={d.specifics.includes(x)} onClick={() => set({ specifics: toggle(d.specifics, x) })}>{x}</Chip>)}
          </div>
          <AddTag label="Add your own" onAdd={(v) => { if (d.specifics.includes(v)) return `${v} is already on your list.`; set({ specifics: [...d.specifics, v] }); }} />
        </FieldGroup>
        <FieldGroup title="Deal-breakers" required={false} hint="Jobs with these words in the title are left out.">
          {d.avoid.length > 0 && <div className="flex flex-wrap gap-2"><Own items={d.avoid} remove={(v) => set({ avoid: d.avoid.filter((x) => x !== v) })} /></div>}
          <AddTag label="Add a word or phrase" hint="For example, Night shift." onAdd={(v) => { if (d.avoid.some((x) => x.toLowerCase() === v.toLowerCase())) return `${v} is already on your list.`; set({ avoid: [...d.avoid, v] }); }} />
        </FieldGroup>
      </Panel>

      <ErrorNote text={err} />
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t bg-background/95 py-4 backdrop-blur">
        <Button type="submit" disabled={busy || !dirty}>{busy ? "Saving…" : "Save and search again"}</Button>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>Cancel</Link>
        {!dirty && <span className="text-[13px] text-muted-foreground">Nothing changed yet.</span>}
      </div>
    </form>
  );
}
