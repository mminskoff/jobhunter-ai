import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import { CompanyAvatar, PageHeader, fmtDate } from "@/components/common";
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
      <PageHeader
        title="Resume Studio"
        description={<>Your master profile is the factual source for every tailored resume. {meta && <>Imported from <b className="font-medium text-foreground">{meta.sourceFile}</b> on {fmtDate(meta.importedAt)}. The original file is never modified.</>}</>}
        actions={<ResumeImport hasProfile={Boolean(profile)} />}
      />
      <section className="rounded-2xl border bg-card text-card-foreground shadow-card">
        <div className="px-5 py-3 border-b"><h2>Tailored versions</h2></div>
        {versions.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No tailored versions yet. Open a job and click “Tailor resume”.</p> : (
          <Table className="w-full"><TableBody>
            {versions.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="align-top whitespace-normal"><div className="flex items-center gap-2.5"><CompanyAvatar name={v.job.companyName} /><div><Link className="font-medium hover:text-primary" href={`/studio/${v.id}`}>{v.job.title}</Link><div className="text-xs text-muted-foreground">{v.job.companyName}</div></div></div></TableCell>
                <TableCell className="align-top whitespace-normal text-xs">{v.status === "approved" ? <Badge variant="outline" className="border-transparent bg-success-soft text-success">approved</Badge> : <Badge variant="outline" className="border-transparent bg-warning-soft text-warning">draft</Badge>}</TableCell>
                <TableCell className="hidden align-top whitespace-normal text-xs sm:table-cell">{v.method}</TableCell>
                <TableCell className="hidden align-top whitespace-normal text-xs sm:table-cell">{v.exports.length ? `${v.exports.length} files` : "—"}</TableCell>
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
