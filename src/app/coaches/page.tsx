import Link from "next/link";
import { notFound } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "cn";
import { Empty, PageHeader } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { COACHES, HELPS, STYLES, chooseCoaches, filterCoaches, openDays, type Coach } from "@/lib/coaches/examples";
import { previewOn } from "@/lib/preview";
import { INDUSTRIES } from "@/lib/profiles/industries";
import { getSettings } from "@/lib/settings";
import { CoachPhoto, ExampleNote } from "./parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coaches · Sprung Back" };

const LANGUAGES = [...new Set(COACHES.flatMap((c) => c.languages))];
const FIELDS = INDUSTRIES.filter((i) => COACHES.some((c) => c.fields.includes(i.id)));

type Params = Record<string, string | undefined>;
/** The same page with some answers changed. An empty answer drops out. */
const withParams = (sp: Params, change: Params) => {
  const q = new URLSearchParams(Object.entries({ ...sp, ...change }).filter((e): e is [string, string] => Boolean(e[1])));
  return q.size ? `/coaches?${q}` : "/coaches";
};

export default async function Coaches({ searchParams }: { searchParams: Promise<Params> }) {
  if (!previewOn()) notFound();
  const sp = await searchParams;
  const { track } = await getSettings();
  const mine = track.industries.length ? track.industries : [track.industry];
  const f = { q: sp.q, help: sp.help, field: sp.field, language: sp.language, maxPrice: Number(sp.maxPrice) || undefined };
  // Best matches for the need first, then everyone else who fits the filters.
  const best = f.help ? chooseCoaches({ help: f.help, style: sp.style ?? "", fields: mine }) : [];
  const rank = (c: Coach) => { const i = best.findIndex((b) => b.coach.id === c.id); return i < 0 ? best.length : i; };
  const list = filterCoaches(f).filter((c) => !sp.style || c.style === sp.style).sort((a, b) => rank(a) - rank(b));
  const more = [f.q, f.field, f.language, f.maxPrice, sp.style].filter(Boolean).length;
  return (
    <div className="max-w-5xl">
      <PageHeader title="Find a coach" />
      <ExampleNote />

      <nav aria-labelledby="need" className="mb-6">
        <h2 id="need" className="mb-3">What do you need help with?</h2>
        <ul className="flex flex-wrap gap-2">
          {[{ id: "", label: "Anything" }, ...HELPS].map((h) => {
            const on = (f.help ?? "") === h.id;
            return <li key={h.id}><Link href={withParams(sp, { help: h.id })} scroll={false} aria-current={on ? "true" : undefined} className={cn("inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", on ? "bg-foreground text-background" : "bg-secondary hover:bg-secondary-hover")}>{h.label}</Link></li>;
          })}
        </ul>
      </nav>

      <details className="group mb-5" open={more > 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <span className="text-sm text-muted-foreground" role="status">{list.length} coach{list.length === 1 ? "" : "es"}</span>
          <span className={buttonVariants({ variant: "tertiary", size: "sm" })}><SlidersHorizontal aria-hidden /> Filters{more > 0 && ` (${more})`}</span>
        </summary>
        <form className="mt-3 grid items-end gap-4 rounded-2xl bg-muted p-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Filter coaches">
          {f.help && <input type="hidden" name="help" value={f.help} />}
          <div><Label htmlFor="q" className="mb-1.5">Search</Label><Input id="q" name="q" type="search" defaultValue={f.q} /></div>
          <div><Label htmlFor="style" className="mb-1.5">Coaching style</Label><NativeSelect id="style" name="style" defaultValue={sp.style ?? ""}><option value="">Any style</option>{STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</NativeSelect></div>
          <div><Label htmlFor="field" className="mb-1.5">Field</Label><NativeSelect id="field" name="field" defaultValue={f.field ?? ""}><option value="">Any field</option>{FIELDS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</NativeSelect></div>
          <div><Label htmlFor="language" className="mb-1.5">Language</Label><NativeSelect id="language" name="language" defaultValue={f.language ?? ""}><option value="">Any language</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</NativeSelect></div>
          <div><Label htmlFor="maxPrice" className="mb-1.5">Price</Label><NativeSelect id="maxPrice" name="maxPrice" defaultValue={f.maxPrice ? String(f.maxPrice) : ""}><option value="">Any price</option><option value="80">$80 or less</option><option value="100">$100 or less</option><option value="125">$125 or less</option></NativeSelect></div>
          <div className="flex gap-2"><Button type="submit">Show coaches</Button>{more > 0 && <Link href={withParams({}, { help: f.help })} className={buttonVariants({ variant: "tertiary" })}>Clear filters</Link>}</div>
        </form>
      </details>

      {list.length
        ? <ul className="grid gap-5 md:grid-cols-2">{list.map((c) => <li key={c.id}><CoachCard c={c} why={best.find((b) => b.coach.id === c.id)?.why} /></li>)}</ul>
        : <Empty>No coaches match all of that. <Link href="/coaches" className="text-primary underline">Clear the filters</Link> to see everyone.</Empty>}
    </div>
  );
}

/** The whole card opens the profile, so it needs no buttons. */
function CoachCard({ c, why }: { c: Coach; why?: string[] }) {
  return (
    <Card className="relative h-full flex-row items-center gap-5 p-6 transition-shadow hover:shadow-md has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50" data-testid="coach-card">
      <CoachPhoto size="profile" />
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="text-base font-semibold"><Link href={`/coaches/${c.id}`} className="outline-none after:absolute after:inset-0 after:rounded-[inherit]">{c.name}</Link></h3>
        <p className="text-[15px]">{c.headline}</p>
        <p className="text-sm text-muted-foreground">${c.price} for {c.minutes} minutes</p>
        <p className="text-sm text-muted-foreground">Next opening {openDays(c)[0].toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</p>
        {why && why.length > 1 && <p className="pt-1 text-sm font-medium text-success">{why.slice(1).join(" · ")}</p>}
      </div>
    </Card>
  );
}
