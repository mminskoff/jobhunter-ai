"use client";
/* The Jobs page controls: search and one Filters button. The rest opens under it, and every filter that's on stays in
   view as a chip. All of it lives in the address, so links to a filtered list keep working. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { JobFilters } from "@/lib/jobs/filter";
import type { ActiveFilter } from "@/lib/jobs/active-filters";

type Option = { value: string; label: string };
const FIELDS = ["family", "remote", "minScore", "company", "location", "minSalary", "since", "status", "ats", "funding"];
const CHECKS = ["hideUnknownSalary", "known", "targetOnly", "anyLocation", "includeClosed", "repeats"];
// Easy to tap on a phone, compact on a computer.
const TAP = "h-11 md:h-9";
const FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function JobFilterBar({ query, filters: f, active, clearHref, roles, remotes, sources, statuses, levels, hasMyLevels }: {
  /** The address's current filters, without the page number. */
  query: string;
  filters: JobFilters;
  active: ActiveFilter[];
  /** Shown when there's more than one filter to clear. */
  clearHref: string | null;
  roles: Option[]; remotes: Option[]; sources: Option[]; statuses: Option[];
  levels: { value: string; label: string; count: number; on: boolean }[];
  /** They picked levels in "What you're looking for", so none checked has to be saved as "any". */
  hasMyLevels: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // Clearing the search chip has to empty the box too.
  useEffect(() => { if (search.current) search.current.value = f.q ?? ""; }, [f.q]);
  const close = () => { setOpen(false); toggle.current?.focus(); };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const p = new URLSearchParams(query);
    const put = (k: string, v: string) => { if (v) p.set(k, v); else p.delete(k); };
    put("q", String(data.get("q") ?? "").trim());
    if (open) {
      for (const k of [...FIELDS, ...CHECKS]) put(k, String(data.get(k) ?? "").trim());
      const picked = data.getAll("level").map(String);
      const same = picked.join() === levels.filter((l) => l.on).map((l) => l.value).join();
      if (!same) put("seniority", picked.length ? picked.join(",") : hasMyLevels ? "any" : "");
      close();
    }
    router.push(p.size ? `/jobs?${p}` : "/jobs", { scroll: false });
  };

  const select = (name: string, label: string, value: string | undefined, options: Option[], any: string) => (
    <FormField label={label}>
      {(c) => (
        <NativeSelect {...c} name={name} defaultValue={value ?? ""} className={TAP}>
          <option value="">{any}</option>
          {/* A link can ask for something that isn't in the list. */}
          {(!value || options.some((o) => o.value === value) ? options : [...options, { value, label: value }]).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      )}
    </FormField>
  );
  const check = (name: string, label: string, on: boolean | undefined, value = "1") => (
    <label className="flex min-h-11 items-center gap-3 text-sm md:min-h-8"><input type="checkbox" name={name} value={value} defaultChecked={on} className="size-4 shrink-0" /> {label}</label>
  );
  const score = f.minScore ? String(f.minScore) : undefined;

  return (
    <div className="space-y-3">
      <form onSubmit={submit} aria-label="Search and filter jobs" onKeyDown={(e) => { if (open && e.key === "Escape") close(); }}>
        <label htmlFor="q" className="block text-[13px]/5 font-medium">Search jobs</label>
        <p id="q-hint" className="mt-0.5 mb-1.5 text-xs text-muted-foreground">A job title, a company, or a word from the posting</p>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 basis-full sm:flex-1 sm:basis-0">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input ref={search} id="q" name="q" type="search" defaultValue={f.q} aria-describedby="q-hint" className={`${TAP} pl-9`} />
          </div>
          <Button type="submit" variant="secondary" className={TAP}>Search</Button>
          <Button ref={toggle} type="button" variant="secondary" className={TAP} aria-expanded={open} aria-controls="job-filters" onClick={() => setOpen(!open)} data-testid="filters-button">
            <SlidersHorizontal aria-hidden /> Filters
          </Button>
        </div>
        {open && (
          <div id="job-filters" key={query} data-testid="filter-panel" className="mt-4 space-y-6 rounded-2xl border p-5">
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              {select("minScore", "Match", score, [{ value: "60", label: "Good or strong (60 and up)" }, { value: "75", label: "Strong only (75 and up)" }, ...(score && !["60", "75"].includes(score) ? [{ value: score, label: `${score} and up` }] : [])], "Any match")}
              {select("remote", "Where you'd work", f.remote, remotes, "Anywhere")}
              {select("family", "Role", f.family === "any" ? undefined : f.family, roles, "All my roles")}
              {select("status", "Your progress", f.status, statuses, "Any stage")}
              <FormField label="City or state" hint="Use commas for more than one">{(c) => <Input {...c} name="location" defaultValue={f.location} className={TAP} />}</FormField>
              <FormField label="Lowest pay" hint="Dollars a year. Jobs that don't list pay still show">{(c) => <Input {...c} name="minSalary" type="number" inputMode="numeric" min={0} step="any" defaultValue={f.minSalary} className={TAP} />}</FormField>
            </div>
            {levels.length > 0 && (
              <fieldset data-testid="levels">
                <legend className="text-[13px]/5 font-medium">Level</legend>
                <p className="mt-0.5 text-xs text-muted-foreground">Pick any that fit. None picked means all levels</p>
                <div className="mt-1.5 grid gap-x-4 sm:grid-cols-2">
                  {levels.map((l) => (
                    <label key={l.value} className="flex min-h-11 items-center gap-3 text-sm md:min-h-8">
                      <input type="checkbox" name="level" value={l.value} defaultChecked={l.on} className="size-4 shrink-0" /> {l.label} <span className="text-muted-foreground tabular-nums">{l.count}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <FormField label="Company">{(c) => <Input {...c} name="company" defaultValue={f.company} className={TAP} />}</FormField>
              {select("funding", "Company funding", f.funding, [{ value: "recent", label: "Raised money recently" }, { value: "any", label: "Any funded startup" }], "Any company")}
              <FormField label="Found since">{(c) => <Input {...c} name="since" type="date" defaultValue={f.since?.slice(0, 10)} className={TAP} />}</FormField>
              {select("ats", "Where it was posted", f.ats, sources, "Anywhere")}
            </div>
            <fieldset>
              <legend className="mb-1.5 text-[13px]/5 font-medium">Show</legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {check("hideUnknownSalary", "Only jobs that list pay", f.hideUnknownSalary)}
                {check("known", "Only companies where I know someone", f.known)}
                {check("targetOnly", "Job titles outside my roles too", !f.targetOnly, "0")}
                {check("anyLocation", "Jobs outside my places too", f.anyLocation)}
                {check("includeClosed", "Closed jobs too", f.includeClosed)}
                {check("repeats", "Every post of the same job", f.repeats)}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className={TAP}>Show jobs</Button>
              <Button type="button" variant="tertiary" className={TAP} onClick={close}>Cancel</Button>
            </div>
          </div>
        )}
      </form>
      {active.length > 0 && (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Filters that are on" data-testid="active-filters">
          {active.map((a) => (
            <li key={a.label} className="min-w-0">
              <Link href={a.href} scroll={false} onClick={() => toggle.current?.focus()} className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-secondary px-4 py-1 text-[13px]/5 font-medium hover:bg-secondary-hover md:min-h-8 md:px-3 ${FOCUS}`}>
                <span className="sr-only">Remove filter: </span><span className="min-w-0 break-words">{a.label}</span><X aria-hidden className="size-3.5 shrink-0" />
              </Link>
            </li>
          ))}
          {clearHref && <li><Link href={clearHref} scroll={false} onClick={() => toggle.current?.focus()} className={buttonVariants({ variant: "tertiary", className: "h-11 px-3 md:h-8" })}>Clear all</Link></li>}
        </ul>
      )}
    </div>
  );
}

/** Changes the order right away. `value` can be a reversed order that came from a link. */
export function JobSort({ query, value, options }: { query: string; value: string; options: Option[] }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  const change = (v: string) => start(() => {
    setShown(v);
    const p = new URLSearchParams(query);
    p.delete("dir");
    p.set("sort", v);
    router.push(`/jobs?${p}`, { scroll: false });
  });
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="sort" className="shrink-0 text-sm text-muted-foreground">Sort by</label>
      <NativeSelect id="sort" value={shown} onChange={(e) => change(e.target.value)} className={TAP}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </NativeSelect>
    </div>
  );
}
