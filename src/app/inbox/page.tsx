import Link from "next/link";
import { Mail } from "lucide-react";
import { prisma } from "@/lib/db";
import { AppStatusBadge, CompanyAvatar, Empty, PageHeader } from "@/components/common";
import { EMAIL_KINDS, EmailItem } from "@/components/email-thread";
import { CheckEmailButton } from "@/components/mail";
import { lastScanAt, mailConfigured } from "@/lib/mail/scan";

export const dynamic = "force-dynamic";

/** Every job email, grouped into one thread per job, newest activity first. */
export default async function Inbox({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = sp.q?.trim() || "";
  const kind = sp.kind && EMAIL_KINDS[sp.kind] ? sp.kind : "";
  const emails = await prisma.jobEmail.findMany({
    where: {
      ...(kind ? { kind } : {}),
      ...(q ? { OR: [{ subject: { contains: q } }, { fromName: { contains: q } }, { fromAddress: { contains: q } }, { body: { contains: q } }, { job: { companyName: { contains: q } } }] } : {}),
    },
    orderBy: { sentAt: "desc" },
    include: { job: { select: { id: true, title: true, companyName: true, application: { select: { status: true } } } } },
  });
  const counts = await prisma.jobEmail.groupBy({ by: ["kind"], _count: true });
  const total = counts.reduce((n, c) => n + c._count, 0);
  const threads = new Map<string, typeof emails>();
  for (const e of emails) {
    const key = e.jobId ?? "none";
    threads.set(key, [...(threads.get(key) ?? []), e]);
  }
  const lastScan = mailConfigured() ? await lastScanAt() : null;
  const chip = (href: string, label: string, n: number, on: boolean) => (
    <Link key={label} href={href} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${on ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent"}`}>
      {label}<span className={on ? "opacity-80" : "text-muted-foreground"}>{n}</span>
    </Link>
  );
  const qs = (k: string) => `/inbox?${new URLSearchParams({ ...(q ? { q } : {}), ...(k ? { kind: k } : {}) })}`;
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader
        title="Inbox"
        description="Job email only, grouped by job. Found by the read-only scan; nothing else from your inbox is shown or stored."
        actions={mailConfigured() ? <CheckEmailButton lastScan={lastScan?.toISOString() ?? null} /> : <Link href="/settings#job-email" className="text-xs text-muted-foreground hover:text-foreground">Connect email →</Link>}
      />
      <form action="/inbox" className="flex gap-2">
        {kind && <input type="hidden" name="kind" value={kind} />}
        <input name="q" defaultValue={q} type="search" placeholder="Search emails by company, sender, or words…" aria-label="Search emails" className="h-10 flex-1 rounded-xl border bg-card px-4 text-sm shadow-card outline-none focus:border-primary/40 focus:ring-[3px] focus:ring-ring/30" />
      </form>
      <div className="flex flex-wrap gap-1.5">
        {chip(qs(""), "All", total, !kind)}
        {Object.entries(EMAIL_KINDS).map(([k, [label]]) => chip(qs(k), label, counts.find((c) => c.kind === k)?._count ?? 0, kind === k))}
      </div>
      {threads.size === 0 ? (
        <Empty icon={<Mail className="size-5" />}>{total ? "No emails match." : "No job email yet. Click Check email to scan your inbox."}</Empty>
      ) : (
        <div className="space-y-3">
          {[...threads.entries()].map(([key, list]) => {
            const job = list[0].job;
            return (
              <section key={key} className="rounded-2xl border bg-card p-4 text-sm shadow-card" data-testid="inbox-thread">
                <div className="mb-3 flex items-center gap-3">
                  <CompanyAvatar name={job?.companyName ?? "?"} />
                  <div className="min-w-0 flex-1">
                    {job ? <Link href={`/jobs/${job.id}#emails`} className="block truncate font-medium hover:text-primary">{job.title}</Link> : <span className="font-medium">Not matched to a job</span>}
                    <div className="text-xs text-muted-foreground">{job?.companyName} · {list.length} email{list.length === 1 ? "" : "s"}</div>
                  </div>
                  {job?.application && <AppStatusBadge status={job.application.status} />}
                </div>
                <ol className="space-y-2">{list.map((e) => <EmailItem key={e.id} e={e} />)}</ol>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
