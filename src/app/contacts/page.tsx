import Link from "next/link";
import { ArrowUpRight, Mail, Users } from "lucide-react";
import { prisma } from "@/lib/db";
import { AppStatusBadge, CompanyAvatar, Empty, PageHeader, fmtDate } from "@/components/common";
import { contactsByCompany, ROLE_GROUP_LABEL, type Contact } from "@/lib/companies/connections";

export const dynamic = "force-dynamic";

const CLOSED = ["Discovered", "Rejected", "Withdrawn"];
const NO_REPLY = /(^|[._-])(no-?reply|do-?not-?reply|notifications?|mailer|alerts?)([._-]|@)/i;
// Shared mailboxes, not people.
const SHARED = /^(careers?|jobs|recruiting|recruitment|talent|hr|hiring|apply|applications|team|hello|info)@/i;
const TONE: Record<string, string> = {
  hiring: "bg-violet-50 text-violet-700 ring-violet-600/20",
  design: "bg-sky-50 text-sky-700 ring-sky-600/20",
  recruiting: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  other: "bg-muted text-muted-foreground ring-transparent",
};

/** People connected to your search: LinkedIn connections at companies you're applying to, and people who emailed you about a job. */
export default async function Contacts() {
  const [apps, connCount, emails] = await Promise.all([
    prisma.application.findMany({ where: { status: { notIn: CLOSED } }, select: { jobId: true, status: true, job: { select: { title: true, companyName: true } } }, orderBy: { updatedAt: "desc" } }),
    prisma.connection.count(),
    prisma.jobEmail.findMany({ where: { jobId: { not: null } }, orderBy: { sentAt: "desc" }, select: { fromName: true, fromAddress: true, sentAt: true, job: { select: { id: true, title: true, companyName: true } } } }),
  ]);

  const byCompany = new Map<string, typeof apps>();
  for (const a of apps) byCompany.set(a.job.companyName, [...(byCompany.get(a.job.companyName) ?? []), a]);
  const contacts = await contactsByCompany([...byCompany.keys()]);
  const companies = [...byCompany.keys()].filter((c) => contacts.get(c)?.length);

  // One row per person who wrote about a tracked job (automated senders skipped), newest first.
  // The same person can write from two addresses (talent.paypal.com and paypal.com), so a real name is the key.
  const people = new Map<string, { name: string; addresses: Set<string>; last: Date; count: number; jobs: Map<string, { id: string; title: string; companyName: string }> }>();
  for (const e of emails) {
    const addr = e.fromAddress.toLowerCase();
    if (!e.job || NO_REPLY.test(addr) || SHARED.test(addr)) continue;
    const name = e.fromName.trim();
    const key = name.includes(" ") ? `${name.toLowerCase()}|${e.job.companyName}` : addr;
    const p = people.get(key) ?? { name: name || addr, addresses: new Set<string>(), last: e.sentAt, count: 0, jobs: new Map() };
    p.count++;
    p.addresses.add(addr);
    p.jobs.set(e.job.id, e.job);
    people.set(key, p);
  }

  return (
    <div className="max-w-5xl space-y-5">
      <PageHeader title="Contacts" description="People who can help with the jobs you're pursuing: your LinkedIn connections at those companies, and the people who've emailed you about them." />

      <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-card" aria-label="Connections at your companies">
        <div className="flex items-center gap-2"><Users className="size-4 text-primary" /><h2>Your connections at companies you&apos;re applying to</h2></div>
        {connCount === 0 ? (
          <p className="text-sm text-muted-foreground">No LinkedIn connections imported yet. <Link href="/settings#connections" className="text-primary hover:underline">Import them in Settings</Link> to see who you know at each company, sorted with design leaders first.</p>
        ) : companies.length === 0 ? (
          <p className="text-sm text-muted-foreground">None of your {connCount} connections work at a company you&apos;re actively applying to yet.</p>
        ) : (
          <div className="space-y-4">
            {companies.map((name) => (
              <div key={name} className="rounded-xl border">
                <div className="flex flex-wrap items-center gap-2.5 border-b bg-muted/40 px-4 py-2.5">
                  <CompanyAvatar name={name} />
                  <span className="font-medium">{name}</span>
                  {byCompany.get(name)!.map((a) => (
                    <Link key={a.jobId} href={`/jobs/${a.jobId}#referrals`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">{a.job.title} <AppStatusBadge status={a.status} /></Link>
                  ))}
                </div>
                <ul className="divide-y">
                  {contacts.get(name)!.map((c: Contact) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium">{c.firstName} {c.lastName}<span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset ${TONE[c.group]}`}>{ROLE_GROUP_LABEL[c.group]}</span></div>
                        <div className="text-xs text-muted-foreground">{c.position ?? "Position not listed"}{c.connectedOn && ` · connected ${c.connectedOn}`}</div>
                      </div>
                      {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline">Profile <ArrowUpRight className="size-3" /></a>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-card" aria-label="People who emailed you">
        <div className="flex items-center gap-2"><Mail className="size-4 text-primary" /><h2>Recruiters and hiring contacts who emailed you</h2></div>
        {people.size === 0 ? (
          <Empty icon={<Mail className="size-5" />}>No one yet. When you click Check email, people who write to you about a tracked job show up here.</Empty>
        ) : (
          <ul className="divide-y rounded-xl border">
            {[...people.values()].map((p) => (
              <li key={p.name + [...p.addresses][0]} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{[...p.addresses].join(" · ")}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {[...p.jobs.values()].map((j) => <Link key={j.id} href={`/jobs/${j.id}#emails`} className="text-primary hover:underline">{j.companyName}: {j.title}</Link>)}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-muted-foreground">{p.count} {p.count === 1 ? "email" : "emails"}<div>last {fmtDate(p.last)}</div></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
