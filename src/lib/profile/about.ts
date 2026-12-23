/* What you tell the app about yourself beyond your resume: a bio, what you want next, a general cover letter and
   answers you give often. One row in this profile's own database, so nobody else's profile can see it. */
import { prisma } from "../db";
import type { Fact } from "../types";

export interface AboutMe {
  bio: string;
  lookingFor: string;
  /** Your own general cover letter, as text you can edit. */
  letter: string;
  /** The file it came from, if you uploaded one. */
  letterFile: string;
  /** Answers applications ask for. Shown to copy, never filled in for you. */
  answers: { workAuth: "" | "yes" | "sponsor"; start: string; pay: string };
}

export const EMPTY_ABOUT: AboutMe = { bio: "", lookingFor: "", letter: "", letterFile: "", answers: { workAuth: "", start: "", pay: "" } };
export const ABOUT_LIMITS = { bio: 6000, lookingFor: 2000, letter: 12000, answer: 300 };
const KEY = "aboutMe";

export async function getAbout(): Promise<AboutMe> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } });
  if (!row) return EMPTY_ABOUT;
  const saved = JSON.parse(row.value) as Partial<AboutMe>;
  return { ...EMPTY_ABOUT, ...saved, answers: { ...EMPTY_ABOUT.answers, ...saved.answers } };
}

export async function saveAbout(patch: Partial<AboutMe>): Promise<AboutMe> {
  const next = { ...(await getAbout()), ...patch };
  const value = JSON.stringify(next);
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  return next;
}

/** Your bio as facts a letter can cite, one per paragraph, plus what you're looking for ("GOALS"). You wrote them, so they count as confirmed. */
export function aboutFacts(a: Pick<AboutMe, "bio" | "lookingFor">): Fact[] {
  const facts: Fact[] = a.bio
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `BIO-${i + 1}`, text, sourceRef: "Your bio", status: "user_confirmed" }));
  if (a.lookingFor.trim()) facts.push({ id: "GOALS", text: a.lookingFor.trim(), sourceRef: "What you're looking for", status: "user_confirmed" });
  return facts;
}

/** Puts this job's company and title into the blanks of a general letter, and lists any blanks left. */
export function fillGeneralLetter(letter: string, job: { companyName: string; title: string }): { text: string; blanks: string[] } {
  const text = letter
    .replace(/[[{](?:the )?(?:company|employer|organization)(?: name)?[\]}]/gi, () => job.companyName)
    .replace(/[[{](?:the )?(?:role|position|job|job title|title)(?: title| name)?[\]}]/gi, () => job.title);
  return { text, blanks: [...new Set(text.match(/\[[^\]\n]{1,40}\]/g) ?? [])] };
}
