import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyAvatar, Empty, PageHeader } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { COACHES, HELPS, STYLES, chooseCoaches, filterCoaches, helpLabel, openDays, type Coach } from "@/lib/coaches/examples";
import { previewOn } from "@/lib/preview";
import { INDUSTRIES } from "@/lib/profiles/industries";
import { getSettings } from "@/lib/settings";
import { ExampleNote, ExampleTag, Tag } from "./parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coaches · Sprung Back" };

const LANGUAGES = [...new Set(COACHES.flatMap((c) => c.languages))];
const FIELDS = INDUSTRIES.filter((i) => COACHES.some((c) => c.fields.includes(i.id)));

export default async function Coaches({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!previewOn()) notFound();
  const sp = await searchParams;
  const { track } = await getSettings();
  const mine = track.industries.length ? track.industries : [track.industry];
  const helped = sp.choose === "1" && sp.need ? chooseCoaches({ help: sp.need, style: sp.style ?? "", fields: mine }) : null;
  const f = { q: sp.q, help: sp.help, field: sp.field, language: sp.language, maxPrice: Number(sp.maxPrice) || undefined };
  const list = filterCoaches(f);
  const filtered = Boolean(f.q || f.help || f.field || f.language || f.maxPrice);
  return (
    <div className="max-w-5xl">
      <PageHeader title="Find a coach" description="Pick what you need help with, see the price, and choose a time." />
      <ExampleNote />

      <Card className="mb-6 gap-4 p-5" role="region" aria-label="Help me choose">
        <div><h2>Help me choose</h2><p className="text-sm text-muted-foreground">Answer two questions. We already know your field.</p></div>
        <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="choose" value="1" />
          <div><Label htmlFor="need" className="mb-1.5">What do you need most?</Label><NativeSelect id="need" name="need" defaultValue={sp.need ?? "interviews"}>{HELPS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}</NativeSelect></div>
          <div><Label htmlFor="style" className="mb-1.5">What kind of coach suits you?</Label><NativeSelect id="style" name="style" defaultValue={sp.style ?? "gentle"}>{STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</NativeSelect></div>
          <Button type="submit">Show my matches</Button>
        </form>
        {helped && (
          <ul className="grid gap-4 lg:grid-cols-3" data-testid="coach-matches">
            {helped.map(({ coach, why }) => <li key={coach.id}><CoachCard c={coach} why={why} /></li>)}
          </ul>
        )}
      </Card>

      <h2 className="mb-3">All coaches</h2>
      <form className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr_auto]" aria-label="Filter coaches">
        <div><Label htmlFor="q" className="mb-1.5">Search</Label><Input id="q" name="q" type="search" defaultValue={f.q} placeholder="Interviews, offers…" /></div>
        <div><Label htmlFor="help" className="mb-1.5">Help with</Label><NativeSelect id="help" name="help" defaultValue={f.help ?? ""}><option value="">Anything</option>{HELPS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}</NativeSelect></div>
        <div><Label htmlFor="field" className="mb-1.5">Field</Label><NativeSelect id="field" name="field" defaultValue={f.field ?? ""}><option value="">Any field</option>{FIELDS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</NativeSelect></div>
        <div><Label htmlFor="language" className="mb-1.5">Language</Label><NativeSelect id="language" name="language" defaultValue={f.language ?? ""}><option value="">Any</option>{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</NativeSelect></div>
        <div><Label htmlFor="maxPrice" className="mb-1.5">Price</Label><NativeSelect id="maxPrice" name="maxPrice" defaultValue={f.maxPrice ? String(f.maxPrice) : ""}><option value="">Any price</option><option value="80">$80 or less</option><option value="100">$100 or less</option><option value="125">$125 or less</option></NativeSelect></div>
        <Button type="submit" variant="outline">Apply</Button>
      </form>
      <p className="mb-3 text-sm text-muted-foreground" role="status">{list.length} coach{list.length === 1 ? "" : "es"}{filtered && <> · <Link href="/coaches" className="text-primary underline">Clear filters</Link></>}</p>
      {list.length ? <ul className="grid gap-4 md:grid-cols-2">{list.map((c) => <li key={c.id}><CoachCard c={c} /></li>)}</ul> : <Empty>No coaches match all of that. <Link href="/coaches" className="text-primary underline">Clear the filters</Link> to see everyone.</Empty>}
    </div>
  );
}

function CoachCard({ c, why }: { c: Coach; why?: string[] }) {
  return (
    <Card className="h-full gap-3 p-5" data-testid="coach-card">
      <div className="flex items-start gap-3">
        <CompanyAvatar name={c.name} size="lg" />
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-[15px] font-semibold">{c.name}</h3><ExampleTag /></div><p className="text-sm text-muted-foreground">{c.headline}</p></div>
      </div>
      {why ? <p className="text-sm"><b>Why:</b> {why.join(". ")}.</p> : <div className="flex flex-wrap gap-1.5">{c.helps.map((h) => <Tag key={h}>{helpLabel(h)}</Tag>)}</div>}
      <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">${c.price}</span> for {c.minutes} minutes · Next opening {openDays(c)[0].toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Link href={`/coaches/${c.id}#times`} className={buttonVariants({ size: "sm" })}>Pick a time<span className="sr-only"> with {c.name}</span></Link>
        <Link href={`/coaches/${c.id}`} className={buttonVariants({ size: "sm", variant: "outline" })}>View profile<span className="sr-only"> of {c.name}</span></Link>
      </div>
    </Card>
  );
}
