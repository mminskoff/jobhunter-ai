import Link from "next/link";
import { Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { AppStatusBadge, CompanyAvatar, Empty, PageHeader, ScoreBadge, money } from "@/components/common";
import { EmailItem } from "@/components/email-thread";
import { SearchBox } from "@/components/search-box";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = (await searchParams).q?.trim() || "";
  const [jobs, companies, emails] = q
    ? await Promise.all([
        prisma.job.findMany({
          where: { OR: [{ title: { contains: q } }, { companyName: { contains: q } }, { location: { contains: q } }] },
          orderBy: [{ matchScore: { sort: "desc", nulls: "last" } }],
          take: 25,
          include: { application: { select: { status: true } } },
        }),
        prisma.company.findMany({ where: { name: { contains: q } }, take: 10, select: { id: true, name: true, _count: { select: { jobs: true } } } }),
        prisma.jobEmail.findMany({
          where: { OR: [{ subject: { contains: q } }, { fromName: { contains: q } }, { body: { contains: q } }, { job: { companyName: { contains: q } } }] },
          orderBy: { sentAt: "desc" },
          take: 15,
          include: { job: { select: { id: true, title: true, companyName: true } } },
        }),
      ])
    : [[], [], []];
  const none = q && !jobs.length && !companies.length && !emails.length;
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title="Search" description="Jobs, companies, and job email in one place." />
      <SearchBox initial={q} size="lg" autoFocus={!q} />
      {!q && <p className="text-sm text-muted-foreground">Try a company (PayPal), a role (design systems), or a word from an email (interview).</p>}
      {none && <Empty icon={<Search className="size-5" />}>Nothing matches “{q}”.</Empty>}
      {jobs.length > 0 && (
        <section className="space-y-2" data-testid="search-jobs">
          <h2>Jobs <span className="text-xs font-normal text-muted-foreground">{jobs.length}{jobs.length === 25 ? "+" : ""}</span></h2>
          <ul className="divide-y rounded-2xl border bg-card shadow-card">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={`/jobs/${j.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                  <CompanyAvatar name={j.companyName} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{j.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{j.companyName}{j.location ? ` · ${j.location}` : ""}</span>
                  </span>
                  {j.application && j.application.status !== "Discovered" && <AppStatusBadge status={j.application.status} />}
                  <span className="hidden text-xs text-muted-foreground tabular-nums sm:block">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</span>
                  <ScoreBadge score={j.matchScore} />
                </Link>
              </li>
            ))}
          </ul>
          {jobs.length === 25 && <Link href={`/jobs?q=${encodeURIComponent(q)}`} className="text-sm text-primary hover:underline">See all matching jobs →</Link>}
        </section>
      )}
      {emails.length > 0 && (
        <section className="space-y-2 text-sm" data-testid="search-emails">
          <h2>Emails <span className="text-xs font-normal text-muted-foreground">{emails.length}</span></h2>
          <ol className="space-y-2">{emails.map((e) => <EmailItem key={e.id} e={e} job={e.job} />)}</ol>
        </section>
      )}
      {companies.length > 0 && (
        <section className="space-y-2" data-testid="search-companies">
          <h2>Companies</h2>
          <ul className="flex flex-wrap gap-2">
            {companies.map((c) => (
              <li key={c.id}>
                <Link href={`/jobs?q=${encodeURIComponent(c.name)}`} className="flex items-center gap-2 rounded-full border bg-card py-1 pr-3 pl-1 text-sm shadow-card hover:bg-accent">
                  <CompanyAvatar name={c.name} /> {c.name} <span className="text-xs text-muted-foreground">{c._count.jobs} jobs</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
