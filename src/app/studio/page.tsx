import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import { fmtDate } from "@/components/common";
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
      <section className="rounded-xl border bg-card text-card-foreground shadow-sm">
        <div className="px-4 py-3 border-b border-zinc-200"><h2>Tailored versions</h2></div>
        {versions.length === 0 ? <p className="p-4 text-sm text-zinc-500">No tailored versions yet. Open a job and click “Tailor resume”.</p> : (
          <Table className="w-full"><TableBody>
            {versions.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="align-top whitespace-normal"><Link className="font-medium hover:underline" href={`/studio/${v.id}`}>{v.job.companyName} — {v.job.title}</Link></TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{v.status === "approved" ? <Badge variant="outline" className="border-transparent bg-emerald-100 text-emerald-800">approved</Badge> : <Badge variant="outline" className="border-transparent bg-amber-100 text-amber-800">draft</Badge>}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{v.method}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{v.exports.length ? `${v.exports.length} files` : "—"}</TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{fmtDate(v.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody></Table>
        )}
      </section>
      {profile ? <ProfileEditor profile={profile} /> : <Card className="block gap-0 py-0 p-6 text-sm">No profile yet. Import your resume above.</Card>}
    </div>
  );
}
