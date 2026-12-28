import { getSettings, llmConfigured } from "@/lib/settings";
import { llmModel } from "@/lib/tailor/llm";
import path from "node:path";
import { SettingsForm } from "./form";
import { CopyText } from "./copy";
import { PageHeader } from "@/components/common";
import { SpendPanel } from "./spend";
import { AutoRefreshToggle } from "./auto-refresh";
import { CelebrationsToggle } from "./celebrations";
import { bulkState } from "@/lib/scout/bulk";
import { spendSummary } from "@/lib/spend";
import { importedOnly } from "@/lib/companies/connections";
import { ConnectionsPanel } from "./connections";
import { prisma } from "@/lib/db";
import { mailConfigured } from "@/lib/mail/scan";
import { CalendarPicker } from "./calendar-picker";
import { PortfolioPanel } from "./portfolio";
import { caseResults, MIN_SENDS_FOR_RESULTS } from "@/lib/portfolio/picks";
import { portfolioWebsite } from "@/lib/portfolio/import";
import { JobSources } from "./job-sources";
import { currentAccount, currentProfileId, hostedMode, otherProfiles } from "@/lib/profiles/registry";
import { RemoveProfile } from "./remove-profile";
import { MyData } from "./my-data";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const profileId = await currentProfileId();
  const isOriginal = profileId === "default";
  const hosted = hostedMode();
  const [s, spend, bulk, connCount, lastConn] = await Promise.all([getSettings(), spendSummary(), bulkState(), prisma.connection.count({ where: importedOnly }), prisma.connection.findFirst({ where: importedOnly, orderBy: { importedAt: "desc" }, select: { importedAt: true } })]);
  const [cases, results, site] = await Promise.all([prisma.caseStudy.findMany({ where: { active: true }, orderBy: { slug: "asc" } }), caseResults(), portfolioWebsite()]);
  const trackedCount = hosted ? 0 : await prisma.application.count();
  const last = bulk ? (bulk.running ? `Refreshing now: ${bulk.done} of ${bulk.total} feeds.` : `Last refresh (${bulk.trigger ?? "manual"}) finished ${new Date(bulk.finishedAt ?? bulk.startedAt).toLocaleString()}: ${bulk.done} feeds, ${bulk.newJobs} new jobs, ${bulk.errors} errors.`) : null;
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Settings" description="How jobs are found and ranked, target roles and locations, and the Chrome Fill button." />
      <JobSources s={s} />
      {!hosted && <section id="fill-button" className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-3 scroll-mt-4" aria-label="Fill button setup">
        <h2>Fill button for Chrome (one-time setup)</h2>
        <p className="text-muted-foreground">
          Adds a <b>Sprung Back ✓</b> button to Chrome. On a job application page, click it to fill your contact details and attach the tailored resume
          for that job. It runs only when you click it, talks only to this app on your computer, and never submits.
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>In Chrome, open this address (paste it into the address bar): <CopyText text="chrome://extensions" /></li>
          <li>Turn on <b>Developer mode</b> (top right).</li>
          <li>Click <b>Load unpacked</b> and choose this folder: <CopyText text={path.join(process.cwd(), "extension")} /></li>
          <li>Click the puzzle-piece icon in Chrome&apos;s toolbar and pin <b>Sprung Back Fill</b> so the ✓ button stays visible.</li>
        </ol>
        <p className="text-xs text-muted-foreground">Keep this app running while you apply. If you update Sprung Back, click the reload icon on the extension&apos;s card in chrome://extensions.</p>
      </section>}
      {!hosted && <section id="job-email" className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-3 scroll-mt-4" aria-label="Job email">
        <h2>Job email (iCloud)</h2>
        <p>Status: {mailConfigured() ? <b className="text-success">Connected · use Check email on Applications</b> : <b>Not connected</b>}</p>
        {!isOriginal && <p className="rounded-xl bg-muted/60 px-3 py-2 text-[13px]/5">The email account in <code>.env</code> belongs to the original profile, so this profile never reads it. Email tracking for other profiles isn&apos;t available yet.</p>}
        <p className="text-muted-foreground">
          Finds recruiter emails about jobs you&apos;re tracking, marks interviews and rejections, adds scheduled interviews to your Mac&apos;s Calendar, and keeps each thread on the job page.
          It opens your inbox read-only and reads only the sender and subject of other mail. Messages that aren&apos;t about a tracked job are never downloaded, stored, or shown to the AI.
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Create an app-specific password at <CopyText text="https://account.apple.com" /> → Sign-In and Security → App-Specific Passwords. Name it Sprung Back.</li>
          <li>Open <code>.env</code> in the project folder and add two lines yourself: <code>ICLOUD_EMAIL=</code> your iCloud address and <code>ICLOUD_APP_PASSWORD=</code> the password Apple showed you.</li>
          <li>Restart the app, then click <b>Check email</b> on Applications. macOS asks once to let the app use Calendar.</li>
        </ol>
        <CalendarPicker />
        <p className="text-xs text-muted-foreground">With the AI on, each job email costs a fraction of a cent to sort (Haiku). Without it, simple rules sort them for free. You can revoke the password anytime at account.apple.com.</p>
      </section>}
      {!hosted && <section id="jobs-file" className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-3 scroll-mt-4" aria-label="Copy your jobs to the live site">
        <h2>Copy your jobs to the live site</h2>
        <p className="text-muted-foreground">Makes a file with the {trackedCount} job{trackedCount === 1 ? "" : "s"} you&apos;re tracking: status, dates, notes, resumes and cover letters. Your emails, contacts, settings and keys stay on this Mac.</p>
        <a href="/api/move-jobs" download className={buttonVariants({ variant: "secondary", size: "sm" })}>Make a jobs file</a>
        <p className="text-muted-foreground">Then open <b>app.sprungback.com</b>, go to Settings, and choose the file under <b>Bring in jobs from the Mac app</b>. It&apos;s a copy, so later changes don&apos;t carry over by themselves. Make a new file to bring them over.</p>
      </section>}
      <PortfolioPanel
        site={site}
        minSends={MIN_SENDS_FOR_RESULTS}
        cases={cases.map((c) => ({ slug: c.slug, title: c.title, url: c.url, tags: c.tags, years: c.years, fetchedAt: c.fetchedAt.toISOString(), sent: results.bySlug.get(c.slug)?.sent ?? 0, positive: results.bySlug.get(c.slug)?.positive ?? 0 }))}
      />
      <ConnectionsPanel count={connCount} importedAt={lastConn?.importedAt.toISOString() ?? null} />
      <SpendPanel initial={spend} llm={llmConfigured()} />
      <CelebrationsToggle initial={s.celebrations} />
      <AutoRefreshToggle initial={s.autoRefresh} last={last} />
      {!hosted && <section className="rounded-2xl border bg-card text-card-foreground shadow-card p-4 text-sm space-y-2">
        <h2>LLM (optional)</h2>
        <p>Status: {llmConfigured() ? <b className="text-success">ANTHROPIC_API_KEY found · model {llmModel()}</b> : <b>Not configured — deterministic mode</b>}</p>
        <p className="text-muted-foreground">To enable LLM rewriting and semantic claim checks, add <code>ANTHROPIC_API_KEY=…</code> to <code>.env</code> in the project folder and restart the app. Optional: <code>LLM_MODEL</code> (default <code>claude-opus-5-5</code>). Without a key the app still scores jobs and drafts resumes by selecting and reordering verified bullets.</p>
      </section>}
      <SettingsForm initial={s} />
      {hosted && !isOriginal && <MyData email={(await currentAccount())?.email ?? null} />}
      {!hosted && !isOriginal && <RemoveProfile id={profileId} name={otherProfiles().find((p) => p.id === profileId)?.name ?? "this profile"} />}
    </div>
  );
}
