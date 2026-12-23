import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { PageHeader, fmtDate } from "@/components/common";
import { getAbout } from "@/lib/profile/about";
import { getProfile, getProfileMeta } from "@/lib/profile/store";
import { getSettings } from "@/lib/settings";
import { AboutForm, AnswersForm, DetailsForm, LetterForm, ResumeSection } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile · Sprung Back" };

export default async function MyProfile() {
  const [profile, meta, about, settings] = await Promise.all([getProfile(), getProfileMeta(), getAbout(), getSettings()]);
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
            <Link href={`#${p.id}`} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-[13px] hover:bg-accent">
              {p.done ? <Check className="size-3.5 text-emerald-600" aria-hidden /> : <Circle className="size-3.5 text-muted-foreground" aria-hidden />}
              {p.label}<span className="sr-only">{p.done ? "(added)" : "(not added yet)"}</span>
            </Link>
          </li>
        ))}
      </ul>
      {c
        ? <DetailsForm key={meta?.importedAt.getTime()} initial={{ name: c.name, headline: c.headline, email: c.email, phone: c.phone, website: c.website, location: a.location, linkedin: a.linkedin, github: a.github, currentCompany: a.currentCompany, address: a.address ?? "", postalCode: a.postalCode ?? "" }} />
        : <p id="details" className="rounded-2xl border bg-card p-5 text-sm">Add your resume below first. Your name and contact details are read from it, and you can change them here.</p>}
      <AboutForm initial={{ bio: about.bio, lookingFor: about.lookingFor }} />
      <ResumeSection file={meta?.sourceFile ?? null} added={meta?.sourceFile ? fmtDate(meta.importedAt) : null} version={meta?.importedAt.getTime() ?? 0} />
      <LetterForm initial={about.letter} file={about.letterFile} />
      <AnswersForm initial={about.answers} />
      <p className="text-[13px] text-muted-foreground">Looking for job titles, places and pay? Those are in <Link href="/settings" className="text-primary hover:underline">Settings</Link>.</p>
    </div>
  );
}
