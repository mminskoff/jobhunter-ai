/* What the JobHunter Fill extension needs: which saved job a page is, your details, and the approved PDF. Never submits. */
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../db";
import { currentResumeFile, getProfile, getProfileMeta } from "../profile/store";
import { getSettings } from "../settings";
import type { Applicant, FillData, FillReport, WorkEntry } from "./fill-dom";

type JobForApply = { atsProvider: string; providerJobId: string | null; applyUrl: string | null; sourceUrl: string | null; company: { atsBoardId: string | null } | null };

/** The page where the application form lives, preferring each ATS's hosted form. */
export function applicationUrl(j: JobForApply): string | null {
  if (j.atsProvider === "greenhouse" && j.providerJobId && j.company?.atsBoardId) {
    // Company career sites often embed the form in an iframe; the hosted board page has it directly.
    return `https://job-boards.greenhouse.io/${j.company.atsBoardId}/jobs/${j.providerJobId}`;
  }
  const u = j.applyUrl ?? j.sourceUrl;
  if (!u) return null;
  if (j.atsProvider === "lever" && !/\/apply\/?$/.test(u)) return `${u.replace(/\/$/, "")}/apply`;
  if (j.atsProvider === "ashby" && !/\/application\/?$/.test(u)) return `${u.replace(/\/$/, "")}/application`;
  return u;
}

export function splitName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/);
  return { firstName: parts.slice(0, -1).join(" ") || parts[0] || "", lastName: parts.length > 1 ? parts[parts.length - 1] : "" };
}

export async function applicantDetails(): Promise<Applicant> {
  const [profile, settings] = await Promise.all([getProfile(), getSettings()]);
  if (!profile) throw new Error("No master profile. Import your resume in Resume Studio first.");
  const c = profile.contact;
  const site = c.website && !/^https?:\/\//.test(c.website) ? `https://${c.website}` : c.website;
  return {
    ...splitName(c.name), email: c.email, phone: c.phone, website: site,
    linkedin: settings.applicant.linkedin, github: settings.applicant.github,
    location: settings.applicant.location, currentCompany: settings.applicant.currentCompany,
    address: settings.applicant.address, postalCode: settings.applicant.postalCode,
    experience: workHistory(profile),
    selfId: settings.applicant.selfId,
  };
}

/**
 * Your jobs as your resume lists them (newest first), for forms like Workday's "Work Experience". Titles,
 * companies and descriptions come straight from the master profile; dates are left for you to enter.
 */
export function workHistory(profile: NonNullable<Awaited<ReturnType<typeof getProfile>>>): WorkEntry[] {
  const plain = (t: string) => t.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  const out: WorkEntry[] = [];
  for (const e of profile.employers ?? []) {
    for (const r of e.roles) {
      const unit = r.unit?.trim();
      const company = !unit || unit === e.name ? e.name : unit.startsWith(e.name) ? unit : `${e.name} – ${unit}`;
      out.push({ title: r.title, company, description: r.bullets.map((b) => `• ${plain(b.text)}`).join("\n") });
    }
  }
  for (const r of profile.earlier ?? []) out.push({ title: r.title, company: r.company, description: plain(r.fact.text) });
  return out;
}

/** Latest validated PDF export of an approved resume for this job. */
export async function approvedResumePdf(jobId: string) {
  const ex = await prisma.export.findFirst({
    where: { format: "pdf", resumeVersion: { jobId, status: "approved" } },
    orderBy: { createdAt: "desc" },
  });
  if (!ex || !fs.existsSync(ex.path)) return null;
  return ex;
}

const norm = (u: string) => {
  try {
    const x = new URL(u);
    return `${x.hostname.replace(/^www\./, "").toLowerCase()}${x.pathname.replace(/\/(apply|application)\/?$/, "").replace(/\/$/, "")}`;
  } catch {
    return u;
  }
};

/**
 * The saved job an application page belongs to: by the ATS job id in the URL (Greenhouse gh_jid,
 * Lever/Ashby UUIDs, Greenhouse and Apple numeric ids), else by comparing the posting and form URLs.
 */
export async function matchJobForUrl(url: string) {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  // Path pieces, plus their dash-separated parts: Apple's form is /apply/200685976-2459 for job 200685976.
  const segs = u.pathname.split("/");
  const ids = new Set([...segs, ...segs.flatMap((t) => t.split("-")), u.searchParams.get("gh_jid") ?? "", u.searchParams.get("jobId") ?? ""].filter((t) => t.length >= 6));
  // Workday: .../job/Brooklyn-NY/Staff-Product-Designer_JR1234/apply → stored as "etsy:JR1234".
  const wd = u.hostname.match(/^([^.]+)\.wd\d+\.myworkdayjobs\.com$/i);
  if (wd) for (const t of segs) { const m = t.match(/_([A-Za-z0-9-]+)$/); if (m) ids.add(`${wd[1].toLowerCase()}:${m[1]}`); }
  const include = { company: { select: { atsBoardId: true } } } as const;
  if (ids.size) {
    const byId = await prisma.job.findMany({ where: { providerJobId: { in: [...ids] } }, include, orderBy: { discoveredAt: "desc" } });
    if (byId.length) return byId[0];
  }
  const target = norm(url);
  const all = await prisma.job.findMany({ where: { OR: [{ applyUrl: { not: null } }, { sourceUrl: { not: null } }] }, include });
  return all.find((j) => [j.applyUrl, j.sourceUrl, applicationUrl(j)].some((x) => x && norm(x) === target)) ?? null;
}

/** Everything the extension needs to fill one page. Contact details are always returned; the resume only for a matched job. */
export async function fillDataForUrl(url: string, appUrl: string): Promise<FillData> {
  const [applicant, job] = await Promise.all([applicantDetails(), matchJobForUrl(url)]);
  if (!job) return { applicant, job: null, resume: await masterResume(), appUrl };
  const [pdf, app] = await Promise.all([approvedResumePdf(job.id), prisma.application.findUnique({ where: { jobId: job.id } })]);
  return {
    applicant,
    job: { id: job.id, title: job.title, company: job.companyName, status: app?.status ?? "Discovered" },
    resume: pdf ? { filename: pdf.filename, base64: fs.readFileSync(pdf.path).toString("base64"), kind: "tailored" } : await masterResume(),
    appUrl,
  };
}

/** Your own resume file, unchanged, for jobs with no approved tailored version (or pages that aren't a saved job). */
async function masterResume(): Promise<FillData["resume"]> {
  const [p, meta] = await Promise.all([currentResumeFile(), getProfileMeta()]);
  if (!p || !/\.pdf$/i.test(p) || !fs.existsSync(p)) return null;
  return { filename: meta?.sourceFile || path.basename(p), base64: fs.readFileSync(p).toString("base64"), kind: "master" };
}

/** Logs a fill in the job's history without changing its status: submitting and marking Applied are yours. */
export async function logFill(jobId: string, report: Pick<FillReport, "filled" | "resumeAttached" | "needsYou">) {
  const app = await prisma.application.findUnique({ where: { jobId } });
  if (!app) return;
  await prisma.statusHistory.create({
    data: {
      applicationId: app.id, fromStatus: app.status, toStatus: app.status,
      note: `Form filled in your browser (${report.filled?.length ?? 0} fields${report.resumeAttached ? ", resume attached" : ""}${report.needsYou?.length ? `, ${report.needsYou.length} left for you` : ""}). Not submitted.`,
    },
  });
}
