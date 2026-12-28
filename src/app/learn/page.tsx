import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Empty, PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { learnView } from "@/lib/learn/find";
import { GUIDES, GUIDES_CHECKED, readMinutes } from "@/lib/learn/guides";
import { AI_CLASSES, FIGMA, UX_AND_AI, type OutsideLink } from "@/lib/learn/links";
import { previewOn } from "@/lib/preview";
import { getSettings } from "@/lib/settings";
import { LearnSkills } from "./learn-skills";
import { LIST, Section } from "./parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Learn · Sprung Back" };

const ROW = "flex items-center justify-between gap-4 rounded-lg py-4 text-foreground hover:text-primary";

export default async function LearnPage() {
  if (!previewOn()) notFound();
  const [view, { track }] = await Promise.all([learnView(), getSettings()]);
  const design = track.kind === "design" || track.industry === "design" || track.industries.includes("design");
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Learn" description="Skills your best matches ask for that your resume doesn’t mention." />
      <div className="space-y-10">
        {!view.hasResume ? (
          <Empty><p>Add your resume, and we’ll show which skills your matches ask for that it doesn’t mention.</p><Link href="/profile#resume" className={buttonVariants({ className: "mt-4 h-11 md:h-9" })}>Add resume</Link></Empty>
        ) : <LearnSkills {...view} />}
        {design ? (
          <>
            <Section title="Classes and articles on UX and AI" note="Picked for people looking for design jobs. They open in a new tab."><OutsideLinks links={UX_AND_AI} /></Section>
            <Section title="Getting more from Figma" note="How-to articles from Figma itself. They open in a new tab."><OutsideLinks links={FIGMA} /></Section>
          </>
        ) : <Section title="Classes on using AI" note="Useful in most jobs. They open in a new tab."><OutsideLinks links={AI_CLASSES} /></Section>}
        <Section title="Short guides" note={`Each one ends with something to do in the app. Last checked ${GUIDES_CHECKED}.`}>
          <ul className={LIST}>
            {GUIDES.map((g) => (
              <li key={g.slug}><Link href={`/learn/guides/${g.slug}`} className={ROW}>
                <span className="min-w-0"><span className="block text-[15px]/6 font-medium">{g.title}</span><span className="block text-sm text-muted-foreground">{g.topic} · {readMinutes(g)} min read</span></span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link></li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}

function OutsideLinks({ links }: { links: OutsideLink[] }) {
  return (
    <ul className={LIST}>
      {links.map((l) => (
        <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer" className={ROW}>
          <span className="min-w-0"><span className="block text-[15px]/6 font-medium">{l.title}</span><span className="block text-sm text-muted-foreground">{l.about}</span></span>
          <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">(opens in a new tab)</span>
        </a></li>
      ))}
    </ul>
  );
}
