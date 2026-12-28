import Link from "next/link";
import { Inbox } from "lucide-react";
import { Empty, PageHeader } from "@/components/common";
import { CheckEmailButton } from "@/components/mail";
import { buttonVariants } from "@/components/ui/button";
import { followUpFlagMap } from "@/lib/apps/flags";
import { CLOSED_STATUSES, OPEN_STATUSES, groupApplications, stageLabel } from "@/lib/apps/groups";
import { prisma } from "@/lib/db";
import { lastScanAt, mailConfigured } from "@/lib/mail/scan";
import { localDate } from "@/lib/text";
import { cn } from "@/lib/utils";
import { APPLICATION_STATUSES, APPLIED_STATUSES } from "@/lib/types";
import { ApplicationList, type AppItem } from "./list";
import { StagePicker } from "./stage-picker";

export const dynamic = "force-dynamic";

const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });

export default async function Applications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = APPLICATION_STATUSES.find((s) => s === sp.status);
  const view = sp.flag === "1" ? "followup" : status ? "stage" : sp.applied === "all" ? "applied" : sp.closed === "1" ? "closed" : "open";
  const flags = await followUpFlagMap();
  const where = {
    followup: { jobId: { in: [...flags.keys()] } },
    stage: { status },
    applied: { status: { in: APPLIED_STATUSES } },
    closed: { status: { in: CLOSED_STATUSES } },
    open: { status: { in: OPEN_STATUSES } },
  }[view];
  const [found, counts, lastScan] = await Promise.all([
    prisma.application.findMany({ where, orderBy: { updatedAt: "desc" }, include: { job: true } }),
    prisma.application.groupBy({ by: ["status"], _count: true }),
    mailConfigured() ? lastScanAt() : null,
  ]);
  const countOf = (...stages: string[]) => counts.filter((c) => stages.includes(c.status)).reduce((n, c) => n + c._count, 0);

  const items: AppItem[] = found.map((a) => ({
    jobId: a.jobId, title: a.job.title, company: a.job.companyName, score: a.job.matchScore, status: a.status, notes: a.notes,
    appliedAt: a.appliedAt ? localDate(a.appliedAt) : "",
    when: a.appliedAt ? `Applied ${day(a.appliedAt)}` : `Updated ${day(a.updatedAt)}`,
    flag: flags.get(a.jobId) ?? null,
  }));
  const tabs = [
    { label: "Open", href: "/applications", n: countOf(...OPEN_STATUSES), on: view === "open" },
    { label: "Follow up", href: "/applications?flag=1", n: flags.size, on: view === "followup" },
    { label: "Closed", href: "/applications?closed=1", n: countOf(...CLOSED_STATUSES), on: view === "closed" },
  ];
  const stageHref = (s: string) => `/applications?status=${encodeURIComponent(s)}`;
  const stages = [
    { value: "", label: "Any" },
    { value: "/applications?applied=all", label: `All applied (${countOf(...APPLIED_STATUSES)})` },
    // Stages with nothing in them only show when a link asked for one.
    ...APPLICATION_STATUSES.filter((s) => countOf(s) > 0 || s === status).map((s) => ({ value: stageHref(s), label: `${stageLabel(s)} (${countOf(s)})` })),
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Applications"
        description="Where each job stands. Every change is saved in its history."
        actions={mailConfigured() ? <CheckEmailButton lastScan={lastScan?.toISOString() ?? null} /> : <Link href="/settings#job-email" className={buttonVariants({ variant: "tertiary", size: "sm" })}>Connect email</Link>}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav aria-label="Which applications" className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <Link key={t.label} href={t.href} aria-current={t.on ? "page" : undefined} className={cn(buttonVariants({ variant: t.on ? "secondary" : "ghost" }), "h-11 gap-1.5 px-3 md:h-9")}>
              {t.label} <span className="font-normal text-muted-foreground tabular-nums">{t.n}</span>
            </Link>
          ))}
        </nav>
        <StagePicker value={view === "applied" ? "/applications?applied=all" : status && view === "stage" ? stageHref(status) : ""} options={stages} />
      </div>
      <div className="mt-8">
        {items.length === 0
          ? <Empty icon={<Inbox className="size-5" />}>{EMPTY[view]} {view === "open" && <>Mark a <Link href="/jobs" className="underline">job</Link> as Interested, or tailor a resume, to start tracking it.</>}</Empty>
          : <ApplicationList groups={groupApplications(items)} />}
      </div>
    </div>
  );
}

const EMPTY = {
  open: "No open applications yet.",
  followup: "Nobody to follow up with right now.",
  closed: "Nothing is closed.",
  applied: "Nothing sent yet.",
  stage: "No applications at this stage.",
};
