import { handle, ok } from "@/lib/api";
import { readResumeFile } from "@/lib/profile/upload";
import { guessField, guessRoles } from "@/lib/profiles/guess-field";
import { resumeYears } from "@/lib/match/general";
import { savePending } from "@/lib/profiles/create";

/** POST multipart { file }: reads a resume for onboarding. Nothing is saved to a profile until the wizard finishes. */
export const POST = handle(async (req: Request) => {
  const { buf, note, ...read } = await readResumeFile((await req.formData()).get("file"));
  const pending = savePending(read, buf);
  const { text } = read;

  const p = pending.profile;
  const skills = p.skills.flatMap((g) => g.fact.text.split(/,\s*/)).filter(Boolean);
  const titles = p.employers.flatMap((e) => e.roles.map((r) => r.title));
  return ok({
    token: pending.token,
    file: pending.file,
    costUsd: pending.usage?.costUsd ?? 0,
    note,
    contact: p.contact,
    location: (text.match(/\b([A-Z][a-zA-Z .'-]{1,30}),\s*([A-Z]{2})\b(?:\s+\d{5})?/) ?? [""])[0],
    jobs: p.employers.map((e) => ({ company: e.name, title: e.roles[0]?.title ?? "", dates: e.dates })),
    skills: skills.slice(0, 24),
    field: guessField({ titles, skills, text }),
    years: resumeYears(p),
    roles: guessRoles({ titles, text }),
    unverified: p.extractionWarnings.length,
  });
});
