/* Interview practice with STAR: which questions to ask, and a free check of an answer. Plain code, no AI. */
import { BY_FIELD, COMMON, type BankQuestion } from "./questions";
import { DIRECT, OTHER, otherFor, roleFor } from "./role-questions";

export interface PracticeQuestion {
  text: string;
  /** What a good answer shows. */
  shows: string;
  /** Where the question comes from, so nothing looks more official than it is. */
  from: "research" | "job" | "role" | "field" | "common" | "direct" | "skill";
}

export const STAR = [
  { key: "situation", label: "Situation", hint: "Where were you, and what was going on?" },
  { key: "task", label: "Task", hint: "What did you need to get done?" },
  { key: "action", label: "Action", hint: "What did you do, step by step?" },
  { key: "result", label: "Result", hint: "What changed because of it?" },
] as const;

/** Asks for a real story, so STAR fits. */
const STORY = /\b(tell me about a time|describe a (time|situation|project)|give (me )?an example|walk (me|us) through a (time|project|decision)|a time (when|you))\b/i;

const label = (qs: BankQuestion[], from: PracticeQuestion["from"]): PracticeQuestion[] => qs.map(({ text, shows }) => ({ text, shows, from }));
export const commonQuestions = () => label(COMMON, "common");
export const directQuestions = () => label(DIRECT, "direct");
/** "How do you" and "what would you do": the ones for this kind of job first. */
export const otherQuestions = (title: string) => [...label(otherFor(title), "role"), ...label(OTHER, "common")];
export const roleQuestions = (title: string) => label(roleFor(title)?.questions ?? [], "role");
/** Every story question that suits this job, for a mock interview to choose from. */
export const questionPool = (title: string, fields: string[] = []) => [...roleQuestions(title), ...label(fields.flatMap((f) => BY_FIELD[f] ?? []), "field"), ...commonQuestions()];

/** Six for one job: from company research first, then this job, then its kind of job (or the person's field when we don't know it), then the common ones on topics not covered yet. */
export function buildQuestions({ likely = [], matching = [], fields = [], title = "" }: { likely?: string[]; matching?: string[]; fields?: string[]; title?: string }): PracticeQuestion[] {
  const researched = likely
    .filter((q) => STORY.test(q))
    .slice(0, 2)
    .map((q): PracticeQuestion => {
      const general = /^general:\s*/i.test(q);
      return { text: q.replace(/^general:\s*/i, ""), shows: "A real example from your work", from: general ? "common" : "research" };
    });
  const skill = matching.find((m) => !m.includes(": ") && m.length < 60);
  const job: PracticeQuestion[] = skill ? [{ text: `This job asks for "${skill}". Tell me about a time that mattered in your work.`, shows: `${skill}, which this job asks for`, from: "job" }] : [];
  const lists = fields.map((f) => BY_FIELD[f] ?? []);
  const seen = new Set<string>();
  // One from each field in turn, so someone with two fields hears both.
  const field = [0, 1, 2].flatMap((n) => lists.flatMap((l) => l[n] ?? [])).filter((b) => !seen.has(b.theme) && seen.add(b.theme)).slice(0, 2);
  const role = roleFor(title)?.questions.slice(0, 3);
  const covered = new Set((role ?? field).map((b) => b.theme));
  return [...researched, ...job, ...(role ? label(role, "role") : label(field, "field")), ...label(COMMON.filter((b) => !covered.has(b.theme)), "common")].slice(0, 6);
}

/** A company's own words about how to answer, only where we have the page to point to. */
export function methodNote(company: string): { text: string; source?: { label: string; url: string } } {
  if (/^(amazon|aws|amazon web services)\b/i.test(company.trim())) {
    return { text: "Amazon says STAR is its preferred way to answer questions like these.", source: { label: "Amazon's interview page", url: "https://advertising.amazon.com/careers/re-exploring-careers/amazon-interview-preparation" } };
  }
  return { text: `We don't know which method ${company} prefers. Tell your stories your own way. STAR can help if you get stuck: Situation, Task, Action, Result.` };
}

export interface Check { ok: boolean; text: string }
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Counts things in the answer. It can't tell a good story from a bad one, so it never says so. */
export function quickCheck(answer: string): Check[] {
  const n = words(answer);
  const me = (answer.match(/\bI(?:'(?:m|ve|d|ll))?\b/g) ?? []).length;
  const we = (answer.match(/\b(we|our|us)\b/gi) ?? []).length;
  return [
    n < 80 ? { ok: false, text: `${n} words. That's short, so there may be room for more about what you did.` }
      : n > 350 ? { ok: false, text: `${n} words. That's long for one answer. See what you can cut.` }
      : { ok: true, text: `${n} words. About ${n < 210 ? "1 to 2" : "2 to 3"} minutes out loud.` },
    me > we ? { ok: true, text: "You mostly say \"I\", so your part is clear." } : { ok: false, text: "You say \"we\" as much as \"I\". Say what you did yourself." },
    /\d|\b(percent|doubled?|tripled?|twice|(in|by) half|two|three|four|five|six|seven|eight|nine|ten|dozens?|hundreds?|thousands?|millions?)\b/i.test(answer) ? { ok: true, text: "You gave a number." } : { ok: false, text: "There's no number. Add one only if you have a real one." },
  ];
}
