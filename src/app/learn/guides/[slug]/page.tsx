import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { GUIDES_CHECKED, guideBySlug, readMinutes } from "@/lib/learn/guides";
import { previewOn } from "@/lib/preview";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  return { title: g ? `${g.title} · Sprung Back` : "Sprung Back" };
}

export default async function GuidePage({ params }: Props) {
  const g = guideBySlug((await params).slug);
  if (!previewOn() || !g) notFound();
  return (
    <article className="mx-auto max-w-2xl">
      <PageHeader back={{ href: "/learn", label: "Learn" }} title={g.title} description={`${g.topic} · ${readMinutes(g)} min read · Last checked ${GUIDES_CHECKED}`} />
      <div className="space-y-6 text-[15px]/6">
        <p>{g.intro}</p>
        {g.parts.map((p) => (
          <section key={p.heading} className="space-y-2">
            <h2>{p.heading}</h2>
            {p.text && <p>{p.text}</p>}
            {p.list && <ul className="list-disc space-y-1 pl-5">{p.list.map((x) => <li key={x}>{x}</li>)}</ul>}
          </section>
        ))}
        <section className="rounded-2xl border p-5 sm:p-6">
          <h2>Try it now</h2>
          <p className="mt-1 mb-4">{g.todo.text}</p>
          <Link href={g.todo.href} className={buttonVariants({ className: "h-11 md:h-9" })}>{g.todo.label}</Link>
        </section>
        <p className="text-sm text-muted-foreground">Written by Sprung Back, and checked against <a href={g.source.url} target="_blank" rel="noreferrer" className="text-primary underline">{g.source.title}<span className="sr-only"> (opens in a new tab)</span></a> from {g.source.by}.</p>
      </div>
    </article>
  );
}
