import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { PageHeader, fmtDate } from "@/components/common";
import { prisma } from "@/lib/db";
import { getAbout } from "@/lib/profile/about";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import { getSettings } from "@/lib/settings";
import { AboutForm, AnswersForm, DetailsForm, LetterForm, ResumeSection } from "./forms";
import { ResumeLines } from "./resume-lines";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile · Sprung Back" };

export default async function MyProfile() {
  const [profile, meta, about, settings, versions] = await Promise.all([
    getProfile(), getProfileMeta(), getAbout(), getSettings(),
    prisma.resumeVersion.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, status: true, createdAt: true, job: { select: { title: true, companyName: true } } } }),
  ]);
  const c = profile?.contact;
  const a = settings.applicant;
  const parts = [
    { id: "details", label: "Your details", done: Boolean(c?.name && c.email) },
    { id: "about", label: "Bio", done: Boolean(about.bio) },
    { id: "resume", label: "Resume", done: Boolean(meta?.sourceFile) },
    { id: "cover-letter", label: "General cover letter", done: Boolean(about.letter) },
    { id: "answers", label: "Common answers", done: Boolean(about.answers.workAuth || about.answers.start || about.answers.pay) },
  ];
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="My profile" description="Everything the app knows about you, in one place. It's private to you, and it's used to write your cover letters and fill in applications." />
      <ul className="flex flex-wrap gap-2" aria-label="Parts of your profile">
        {parts.map((p) => (
          <li key={p.id}>
            <Link href={`#${p.id}`} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-[13px]/5 hover:bg-accent">
              {p.done ? <Check className="size-3.5 text-success" aria-hidden /> : <Circle className="size-3.5 text-muted-foreground" aria-hidden />}
              {p.label}<span className="sr-only">{p.done ? "(added)" : "(not added yet)"}</span>
            </Link>
          </li>
        ))}
      </ul>
      {c
        ? <DetailsForm key={meta?.importedAt.getTime()} initial={{ name: c.name, headline: c.headline, email: c.email, phone: c.phone, website: c.website, location: a.location, linkedin: a.linkedin, github: a.github, currentCompany: a.currentCompany, address: a.address ?? "", postalCode: a.postalCode ?? "" }} />
        : <p id="details" className="rounded-2xl border bg-card p-5 text-sm">Add your resume below first. Your name and contact details are read from it, and you can change them here.</p>}
      <AboutForm initial={{ bio: about.bio, lookingFor: about.lookingFor }} />
      <ResumeSection file={meta?.sourceFile ?? null} added={meta?.sourceFile ? fmtDate(meta.importedAt) : null} version={meta?.importedAt.getTime() ?? 0}>
        {profile && <ResumeLines profile={profile} />}
        {(profile || versions.length > 0) && <Tailored versions={versions} />}
      </ResumeSection>
      <LetterForm initial={about.letter} file={about.letterFile} />
      <AnswersForm initial={about.answers} />
      <p className="text-[13px]/5 text-muted-foreground">Looking for job titles, places and pay? Those are in <Link href="/settings" className="text-primary hover:underline">Settings</Link>.</p>
    </div>
  );
}

type Version = { id: string; status: string; createdAt: Date; job: { title: string; companyName: string } };

/** The resumes made for one job each, newest first. Each opens its review page. */
function Tailored({ versions }: { versions: Version[] }) {
  const row = (v: Version) => (
    <li key={v.id}>
      <Link href={`/studio/${v.id}`} className="group flex items-center justify-between gap-4 py-3">
        <span className="min-w-0">
          <span className="block truncate text-[15px]/6 font-medium group-hover:underline group-hover:underline-offset-4">{v.job.title}</span>
          <span className="block truncate text-sm text-muted-foreground">{v.job.companyName} · {fmtDate(v.createdAt)}</span>
        </span>
        <span className="shrink-0 text-[13px]/5 text-muted-foreground">{v.status === "approved" ? "Approved" : "Draft"}</span>
      </Link>
    </li>
  );
  const rest = versions.slice(5);
  return (
    <div className="border-t pt-4" data-testid="tailored-resumes">
      <h3 className="text-[15px]/6 font-medium">Tailored resumes</h3>
      <p className="text-[13px]/5 text-muted-foreground">{versions.length ? "Copies made for one job each. Open one to review or download it." : "None yet. To make one, open a job and choose Tailor resume."}</p>
      {versions.length > 0 && <ul className="mt-2 divide-y">{versions.slice(0, 5).map(row)}</ul>}
      {rest.length > 0 && <details className="border-t"><summary className="cursor-pointer py-3 text-sm font-medium text-primary">Show {rest.length} more</summary><ul className="divide-y border-t">{rest.map(row)}</ul></details>}
    </div>
  );
}
