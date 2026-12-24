import { notFound } from "next/navigation";
import { CompanyAvatar, PageHeader } from "@/components/common";
import { Card } from "@/components/ui/card";
import { coachById, helpLabel, openDays } from "@/lib/coaches/examples";
import { previewOn } from "@/lib/preview";
import { INDUSTRIES } from "@/lib/profiles/industries";
import { ExampleNote, ExampleTag, Tag } from "../parts";
import { PickTime } from "./pick-time";

export const dynamic = "force-dynamic";

export default async function CoachPage({ params }: { params: Promise<{ id: string }> }) {
  const c = coachById((await params).id);
  if (!previewOn() || !c) notFound();
  const fields = c.fields.length ? INDUSTRIES.filter((i) => c.fields.includes(i.id)).map((i) => i.label).join(", ") : "Every field";
  const days = openDays(c).map((d) => ({ short: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), long: d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) }));
  return (
    <div className="max-w-5xl">
      <PageHeader back={{ href: "/coaches", label: "Coaches" }} title={<span className="flex flex-wrap items-center gap-3"><CompanyAvatar name={c.name} size="lg" />{c.name}<ExampleTag /></span>} description={c.headline} />
      <ExampleNote />
      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="gap-6 p-6">
          <section><h2>About</h2><p className="mt-1.5 text-[15px] leading-relaxed">{c.about}</p></section>
          <section><h2>Your first session</h2><p className="mt-1.5 text-[15px] leading-relaxed">{c.first}</p></section>
          <section><h2>A good fit if</h2><ul className="mt-1.5 list-disc space-y-1 pl-5 text-[15px]">{c.goodFor.map((g) => <li key={g}>{g}</li>)}</ul></section>
          <section><h2>Helps with</h2><div className="mt-2 flex flex-wrap gap-1.5">{c.helps.map((h) => <Tag key={h}>{helpLabel(h)}</Tag>)}</div></section>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Fields</dt><dd>{fields}</dd></div>
            <div><dt className="text-muted-foreground">Languages</dt><dd>{c.languages.join(", ")}</dd></div>
          </dl>
        </Card>
        <PickTime name={c.name} price={c.price} minutes={c.minutes} days={days} times={c.times} />
      </div>
    </div>
  );
}
