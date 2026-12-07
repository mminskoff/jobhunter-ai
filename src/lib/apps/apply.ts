/* Opens a job's application in a visible browser window and pre-fills it. Never submits. */
import fs from "node:fs";
import type { Browser } from "playwright-core";
import { prisma } from "../db";
import { getProfile } from "../profile/store";
import { getSettings } from "../settings";
import { prefillApplication, type Applicant, type FillReport } from "./autofill";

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
  };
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

// One visible browser for the app's lifetime (kept on globalThis so dev reloads don't orphan it).
const g = globalThis as unknown as { jhBrowser?: Browser };
async function visibleBrowser(): Promise<Browser> {
  if (g.jhBrowser?.isConnected()) return g.jhBrowser;
  const { chromium } = await import("playwright-core");
  try {
    g.jhBrowser = await chromium.launch({ headless: false });
  } catch (e) {
    throw new Error(`Couldn't open a browser window (${(e as Error).message.split("\n")[0]}). Run: npx playwright install chromium`);
  }
  return g.jhBrowser;
}

export async function openAndPrefill(jobId: string): Promise<FillReport & { resumeFile: string | null }> {
  const job = await prisma.job.findUnique({ where: { id: jobId }, include: { company: { select: { atsBoardId: true } } } });
  if (!job) throw new Error("Job not found");
  const url = applicationUrl(job);
  if (!url) throw new Error("This job has no application link. Add one on the job page (Edit) or apply from the company site.");
  const [applicant, pdf] = await Promise.all([applicantDetails(), approvedResumePdf(jobId)]);

  const browser = await visibleBrowser();
  const context = await browser.newContext({ viewport: null });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
  // Ashby and some Lever pages render the form client-side; wait for an email box (or give up quietly).
  await page.waitForSelector('input[type="email"], input[name*="email" i], input[id*="email" i]', { timeout: 15_000 }).catch(() => undefined);
  const report = await prefillApplication(page, applicant, pdf?.path ?? null);
  await page.bringToFront();
  // Log it in the history without changing status: submitting (and marking Applied) is the person's job.
  const app = await prisma.application.findUnique({ where: { jobId } });
  if (app) {
    await prisma.statusHistory.create({
      data: {
        applicationId: app.id, fromStatus: app.status, toStatus: app.status,
        note: `Form opened and pre-filled (${report.filled.length} fields${report.resumeAttached ? ", resume attached" : ""}). Not submitted.`,
      },
    });
  }
  return { ...report, resumeFile: pdf?.filename ?? null };
}
