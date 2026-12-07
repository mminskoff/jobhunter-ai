import Link from "next/link";
import { prisma } from "@/lib/db";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import { fmtDate } from "@/components/ui";
import { ProfileEditor, ResumeImport } from "./client";

export const dynamic = "force-dynamic";

export default async function Studio() {
  const [profile, meta, versions] = await Promise.all([
    getProfile(),
    getProfileMeta(),
    prisma.resumeVersion.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { job: { select: { title: true, companyName: true } }, exports: { select: { id: true } } } }),
  ]);
  return (
    <div className="max-w-7xl space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1>Resume Studio</h1>
          <p className="text-sm text-zinc-500">
            Your master career profile is the factual source for every tailored resume. {meta && <>Imported from <b>{meta.sourceFile}</b> on {fmtDate(meta.importedAt)} — the original file is never modified.</>}
          </p>
        </div>
        <ResumeImport hasProfile={Boolean(profile)} />
      </div>
      <section className="card">
        <div className="px-4 py-3 border-b border-zinc-200"><h2>Tailored versions</h2></div>
        {versions.length === 0 ? <p className="p-4 text-sm text-zinc-500">No tailored versions yet. Open a job and click “Tailor resume”.</p> : (
          <table className="w-full"><tbody>
            {versions.map((v) => (
              <tr key={v.id}>
                <td className="td"><Link className="font-medium hover:underline" href={`/studio/${v.id}`}>{v.job.companyName} — {v.job.title}</Link></td>
                <td className="td text-xs">{v.status === "approved" ? <span className="pill bg-emerald-100 text-emerald-800">approved</span> : <span className="pill bg-amber-100 text-amber-800">draft</span>}</td>
                <td className="td text-xs">{v.method}</td>
                <td className="td text-xs">{v.exports.length ? `${v.exports.length} files` : "—"}</td>
                <td className="td text-xs">{fmtDate(v.createdAt)}</td>
              </tr>
            ))}
          </tbody></table>
        )}
      </section>
      {profile ? <ProfileEditor profile={profile} /> : <div className="card p-6 text-sm">No profile yet. Import your resume above.</div>}
    </div>
  );
}
