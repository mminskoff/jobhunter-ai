import { handle, ok } from "@/lib/api";
import { emailProblem, linkedInProfileUrl, needed, phoneProblem, websiteProblem } from "@/lib/forms";
import { ABOUT_LIMITS, getAbout, saveAbout, type AboutMe } from "@/lib/profile/about";
import { getProfile, saveProfile } from "@/lib/profile/store";
import { currentProfileId, DEFAULT_PROFILE_ID, updateProfileEntry } from "@/lib/profiles/registry";
import { getSettings, saveSettings } from "@/lib/settings";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const text = (v: unknown, max: number, what: string) => {
  const t = str(v);
  if (t.length > max) throw new Error(`${what} is too long. Keep it under ${max.toLocaleString("en-US")} characters.`);
  return t;
};

/** PUT { section: "details" | "about" | "letter" | "answers", ... }: saves one part of My profile. */
export const PUT = handle(async (req: Request) => {
  const b = (await req.json()) as Record<string, unknown>;
  if (b.section === "details") {
    const profile = await getProfile();
    if (!profile) throw new Error("Add your resume first, then your details.");
    const contact = { name: str(b.name), headline: str(b.headline), email: str(b.email), phone: str(b.phone), website: str(b.website) };
    const linkedin = str(b.linkedin);
    const problem = needed(contact.name, "Enter your name.") ?? needed(contact.email, "Enter your email.") ?? emailProblem(contact.email) ?? phoneProblem(contact.phone) ?? websiteProblem(contact.website) ?? websiteProblem(str(b.github))
      ?? (linkedin && !linkedInProfileUrl(linkedin) ? "That isn't a LinkedIn profile link." : undefined);
    if (problem) throw new Error(problem);
    await saveProfile({ ...profile, contact });
    const s = await getSettings();
    await saveSettings({ ...s, applicant: { ...s.applicant, linkedin: linkedin && linkedInProfileUrl(linkedin)!, github: str(b.github), location: str(b.location), currentCompany: str(b.currentCompany), address: str(b.address), postalCode: str(b.postalCode) } });
    const id = await currentProfileId();
    if (id !== DEFAULT_PROFILE_ID) updateProfileEntry(id, { name: contact.name, headline: contact.headline || undefined });
    return ok({ saved: true });
  }
  if (b.section === "about") await saveAbout({ bio: text(b.bio, ABOUT_LIMITS.bio, "Your bio"), lookingFor: text(b.lookingFor, ABOUT_LIMITS.lookingFor, "What you're looking for") });
  else if (b.section === "letter") {
    const letter = text(b.letter, ABOUT_LIMITS.letter, "Your letter");
    await saveAbout({ letter, letterFile: letter ? (await getAbout()).letterFile : "" });
  } else if (b.section === "answers") {
    const workAuth: AboutMe["answers"]["workAuth"] = b.workAuth === "yes" || b.workAuth === "sponsor" ? b.workAuth : "";
    await saveAbout({ answers: { workAuth, start: text(b.start, ABOUT_LIMITS.answer, "Your start date"), pay: text(b.pay, ABOUT_LIMITS.answer, "Your pay answer") } });
  } else throw new Error("Unknown section");
  return ok({ saved: true });
});
