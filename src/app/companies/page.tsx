import Link from "next/link";
import { prisma } from "@/lib/db";
import { FeedStatus, fmtDate } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { CompanyImport, RefreshAll } from "./client";

export const dynamic = "force-dynamic";

export default async function Companies({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status;
  const where =
    status === "errors" ? { verificationStatus: { in: ["invalid_board", "feed_error", "rate_limited"] } }
    : status === "verified" ? { verificationStatus: { in: ["verified", "verified_no_matches"] } }
    : status ? { verificationStatus: status } : {};
  const q = sp.q?.trim();
  const companies = await prisma.company.findMany({
    where: { ...where, ...(q ? { name: { contains: q } } : {}), ...(sp.tier ? { tier: Number(sp.tier) } : {}) },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
    include: { _count: { select: { jobs: { where: { listingStatus: { not: "closed" }, roleFamily: { not: null } } } } } },
  });
  const total = await prisma.company.count();
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1>Companies</h1>
          <p className="text-sm text-zinc-500">{total} companies. A feed is only marked verified after a successful retrieval. Failures never mean “no jobs.”</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <RefreshAll />
          <a className="btn" href="/api/companies/export">Export CSV</a>
          <a className="btn" href="/api/companies/sample">Sample CSV</a>
        </div>
      </div>
      <CompanyImport />
      <form className="flex gap-2 items-end flex-wrap" method="get">
        <div><label className="label" htmlFor="cq">Search</label><input id="cq" name="q" defaultValue={q} className="input w-56" placeholder="Company name" /></div>
        <div>
          <label className="label" htmlFor="cs">Feed status</label>
          <select id="cs" name="status" defaultValue={status ?? ""} className="input w-52">
            <option value="">All</option><option value="verified">Verified</option><option value="unverified">Not checked yet</option>
            <option value="errors">Errors</option><option value="unsupported">Unsupported ATS</option><option value="invalid_board">Invalid board</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ct">Tier</label>
          <select id="ct" name="tier" defaultValue={sp.tier ?? ""} className="input w-24"><option value="">All</option><option>1</option><option>2</option><option>3</option></select>
        </div>
        <button className="btn">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className="th">Company</th><th className="th">Tier</th><th className="th">ATS</th><th className="th">Feed</th><th className="th">Design jobs</th><th className="th">Last success</th><th className="th">Details</th><th className="th"></th></tr></thead>
          <tbody>
            {companies.map((c) => (
              <tr key={c.id} data-testid="company-row">
                <td className="td"><div className="font-medium">{c.name}</div>{c.careersUrl && <a className="text-xs text-zinc-500 hover:underline" href={c.careersUrl} target="_blank" rel="noreferrer">careers ↗</a>}</td>
                <td className="td">{c.tier}</td>
                <td className="td text-xs">{c.atsProvider}{c.atsBoardId ? <span className="text-zinc-500"> / {c.atsBoardId}</span> : null}</td>
                <td className="td"><FeedStatus status={c.verificationStatus} /></td>
                <td className="td tabular-nums">{c._count.jobs ? <Link className="underline" href={`/jobs?company=${encodeURIComponent(c.name)}`}>{c._count.jobs}</Link> : c.lastSuccessAt ? 0 : "—"}{c.totalPostings != null && <span className="text-xs text-zinc-400"> / {c.totalPostings}</span>}</td>
                <td className="td text-xs whitespace-nowrap">{fmtDate(c.lastSuccessAt)}{c.lastAttemptedAt && <div className="text-zinc-400">tried {fmtDate(c.lastAttemptedAt)}</div>}</td>
                <td className="td text-xs text-zinc-600 max-w-sm">{c.errorDetails ?? c.notes}</td>
                <td className="td"><ActionButton url={`/api/companies/${c.id}/refresh`} label="Refresh" busyLabel="Refreshing…" testId={`refresh-${c.name}`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
