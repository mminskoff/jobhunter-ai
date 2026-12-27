import Link from "next/link";
import { ChevronRight, MessagesSquare, BellRing, Send } from "lucide-react";
import { AppStatusBadge, CompanyAvatar, PageHeader, Stat } from "@/components/common";
import { Card } from "@/components/ui/card";
import { LET_GO_NOTE, weekLine, weekReview, type ReviewJob } from "@/lib/review/week";
import { LetGoRow } from "./let-go";

export const dynamic = "force-dynamic";

const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** The Friday review. Free: it only counts what's already in the app. */
export default async function Review() {
  const now = new Date();
  const r = await weekReview(now);
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title="Friday review" description={`${day(r.from)} to ${day(now)}. Open it any day to see your last 7 days.`} />
      <p className="text-lg font-medium" data-testid="week-line">{weekLine(r)}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Applications sent" value={r.sent.length} icon={<Send />} />
        <Stat label="Heard back" value={r.heard.length} icon={<MessagesSquare />} tone="good" />
        <Stat label="Follow-ups" value={r.followedUp} icon={<BellRing />} />
      </div>

      <Section title="Heard back" empty="No answers this week. It can take a while.">
        {r.heard.map((h) => <Row key={h.jobId} job={h}><AppStatusBadge status={h.answer} /></Row>)}
      </Section>
      <Section title="Sent" empty="No applications this week. When you send one, set the job to Applied and it shows up here.">
        {r.sent.map((s) => <Row key={s.jobId} job={s} />)}
      </Section>
      {r.letGo.length > 0 && (
        <Section title="Okay to let go" note="It's been a month or more with no word, so you can stop waiting if you'd like. This moves the job to Withdrawn in your list. Nothing is sent to the company.">
          {r.letGo.map((a) => <LetGoRow key={a.jobId} {...a} note={LET_GO_NOTE} />)}
        </Section>
      )}
      <Section title={r.next.length > 1 ? `Your top ${r.next.length} for next week` : "For next week"} empty="Nothing is waiting. Open Jobs when you'd like to look for new ones.">
        {r.next.map((t, i) => (
          <li key={`${t.kind}-${t.jobId}-${i}`}>
            <MaybeLink href={t.jobId ? `/jobs/${t.jobId}` : null}>
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{t.title}</span><span className="block text-[13px]/5 text-muted-foreground">{t.note}</span></span>
            </MaybeLink>
          </li>
        ))}
      </Section>
    </div>
  );
}

function Section({ title, note, empty, children }: { title: string; note?: string; empty?: string; children: React.ReactNode[] }) {
  return (
    <Card className="gap-0 overflow-hidden py-0" role="region" aria-label={title}>
      <div className="space-y-0.5 border-b px-5 py-3">
        <h2>{title}</h2>
        {note && <p className="text-[13px]/5 text-muted-foreground">{note}</p>}
      </div>
      {children.length ? <ul className="divide-y">{children}</ul> : <p className="px-5 py-4 text-sm text-muted-foreground">{empty}</p>}
    </Card>
  );
}

function MaybeLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  const look = "flex items-center gap-3 px-5 py-3";
  return href ? <Link href={href} className={`${look} group hover:bg-muted`}>{children}<ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" /></Link> : <div className={look}>{children}</div>;
}

function Row({ job, children }: { job: ReviewJob; children?: React.ReactNode }) {
  return (
    <li>
      <MaybeLink href={`/jobs/${job.jobId}`}>
        <CompanyAvatar name={job.company} />
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{job.company}</span><span className="block text-[13px]/5 text-muted-foreground">{job.title}</span></span>
        {children}
      </MaybeLink>
    </li>
  );
}
