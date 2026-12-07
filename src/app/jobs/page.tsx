import Link from "next/link";
import { prisma } from "@/lib/db";
import { buildJobOrder, buildJobWhere, parseFilters } from "@/lib/jobs/filter";
import { getSettings } from "@/lib/settings";
import { SENIORITY_LEVELS, familyLabel } from "@/lib/roles";
import { APPLICATION_STATUSES } from "@/lib/types";
import { Empty, ScoreBadge, fmtDate, money } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = parseFilters(sp);
  const settings = await getSettings();
  const [jobs, count] = await Promise.all([
    prisma.job.findMany({ where: buildJobWhere(f), orderBy: buildJobOrder(f), take: 300, include: { application: { select: { status: true } } } }),
    prisma.job.count({ where: buildJobWhere(f) }),
  ]);
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex items-end justify-between">
        <div>
          <h1>Jobs</h1>
          <p className="text-sm text-zinc-500">{count} matching. Scores are prioritization aids, not predictions. Unknown salary/location is never counted against a job.</p>
        </div>
        <Link href="/jobs/new" className="btn-primary">Add job by URL or paste</Link>
      </div>
      <form method="get" className="card p-3 grid grid-cols-2 md:grid-cols-6 gap-2 items-end" aria-label="Job filters">
        <div className="col-span-2"><label className="label" htmlFor="q">Keyword</label><input id="q" name="q" defaultValue={f.q} className="input" placeholder="title, company or description" /></div>
        <div><label className="label" htmlFor="company">Company</label><input id="company" name="company" defaultValue={f.company} className="input" /></div>
        <div>
          <label className="label" htmlFor="family">Role family</label>
          <select id="family" name="family" defaultValue={f.family ?? "any"} className="input">
            <option value="any">Any</option>
            {settings.roles.families.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="seniority">Seniority</label>
          <select id="seniority" name="seniority" defaultValue={f.seniority?.join(",") ?? ""} className="input">
            <option value="">Any</option>
            <option value="senior,staff,principal,lead">Senior IC+ (senior/staff/principal/lead)</option>
            {SENIORITY_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="location">Location contains</label><input id="location" name="location" defaultValue={f.location} className="input" placeholder="New York, NJ" /></div>
        <div>
          <label className="label" htmlFor="remote">Work arrangement</label>
          <select id="remote" name="remote" defaultValue={f.remote ?? ""} className="input"><option value="">Any</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option><option value="unknown">Unknown</option></select>
        </div>
        <div><label className="label" htmlFor="minSalary">Min salary (max of range)</label><input id="minSalary" name="minSalary" type="number" step="10000" defaultValue={f.minSalary} className="input" placeholder="e.g. 180000" /></div>
        <div><label className="label" htmlFor="minScore">Min match</label><input id="minScore" name="minScore" type="number" defaultValue={f.minScore} className="input" placeholder="0–100" /></div>
        <div><label className="label" htmlFor="since">Discovered since</label><input id="since" name="since" type="date" defaultValue={f.since} className="input" /></div>
        <div>
          <label className="label" htmlFor="status">Application status</label>
          <select id="status" name="status" defaultValue={f.status ?? ""} className="input"><option value="">Any</option>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <div>
          <label className="label" htmlFor="ats">Source</label>
          <select id="ats" name="ats" defaultValue={f.ats ?? ""} className="input"><option value="">Any</option><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option><option value="manual">Manual</option></select>
        </div>
        <div>
          <label className="label" htmlFor="sort">Sort</label>
          <select id="sort" name="sort" defaultValue={f.sort} className="input"><option value="score">Best match</option><option value="newest">Newest</option><option value="salary">Salary</option><option value="company">Company</option></select>
        </div>
        <div className="col-span-2 md:col-span-6 flex items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="hideUnknownSalary" value="1" defaultChecked={f.hideUnknownSalary} /> Hide unknown salary</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="targetOnly" value="0" defaultChecked={!f.targetOnly} /> Include non-target design titles</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" name="includeClosed" value="1" defaultChecked={f.includeClosed} /> Include closed listings</label>
          <span className="flex-1" />
          <Link href="/jobs" className="btn">Reset</Link>
          <button className="btn-primary">Apply filters</button>
        </div>
      </form>
      {jobs.length === 0 ? (
        <Empty>No jobs match. Try fewer filters, <Link className="underline" href="/companies">refresh feeds</Link>, or <Link className="underline" href="/jobs/new">add a job manually</Link>.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className="th">Match</th><th className="th">Role</th><th className="th">Family · level</th><th className="th">Location</th><th className="th">Salary</th><th className="th">Status</th><th className="th">Found</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} data-testid="job-row" className={j.listingStatus === "closed" ? "opacity-50" : ""}>
                  <td className="td"><ScoreBadge score={j.matchScore} /></td>
                  <td className="td"><Link href={`/jobs/${j.id}`} className="font-medium hover:underline">{j.title}</Link><div className="text-xs text-zinc-500">{j.companyName} · {j.atsProvider}{j.listingStatus === "closed" ? " · closed" : ""}</div></td>
                  <td className="td text-xs">{familyLabel(j.roleFamily, settings.roles)}<div className="text-zinc-500">{j.seniority}</div></td>
                  <td className="td text-xs max-w-56">{j.location ?? "Unknown"}<div className="text-zinc-500">{j.remoteType}</div></td>
                  <td className="td text-xs whitespace-nowrap">{money(j.salaryMin, j.salaryMax, j.payPeriod, j.currency)}</td>
                  <td className="td text-xs">{j.application?.status ?? "Discovered"}</td>
                  <td className="td text-xs whitespace-nowrap">{fmtDate(j.discoveredAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
