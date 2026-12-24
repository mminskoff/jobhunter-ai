/* Interview practice with STAR: which questions to ask, and a free check of an answer. Plain code, no AI. */

export interface PracticeQuestion {
  text: string;
  /** What a good answer shows. */
  shows: string;
  /** Where the question comes from, so nothing looks more official than it is. */
  from: "research" | "job" | "common";
}

export const STAR = [
  { key: "situation", label: "Situation", hint: "Where were you, and what was going on?" },
  { key: "task", label: "Task", hint: "What did you need to get done?" },
  { key: "action", label: "Action", hint: "What did you do, step by step?" },
  { key: "result", label: "Result", hint: "What changed because of it?" },
] as const;

const COMMON: PracticeQuestion[] = [
  { text: "Tell me about a piece of work you're proud of.", shows: "What good work looks like to you", from: "common" },
  { text: "Tell me about a time you disagreed with someone at work. What did you do?", shows: "How you handle disagreement", from: "common" },
  { text: "Tell me about a time something went wrong. What did you learn?", shows: "Owning a mistake and learning from it", from: "common" },
  { text: "Tell me about a time you had to get something done without having everything you needed.", shows: "Working through a hard spot", from: "common" },
  { text: "Tell me about a time you had too much to do. How did you decide what came first?", shows: "How you set priorities", from: "common" },
  { text: "Tell me about a time you helped someone else do better work.", shows: "Helping the people around you", from: "common" },
];
/** Asks for a real story, so STAR fits. */
const STORY = /\b(tell me about a time|describe a (time|situation|project)|give (me )?an example|walk (me|us) through a (time|project|decision)|a time (when|you))\b/i;

/** Six at most: ones found in company research first, then one about this job, then common ones. */
export function buildQuestions({ likely = [], matching = [] }: { likely?: string[]; matching?: string[] }): PracticeQuestion[] {
  const researched = likely
    .filter((q) => STORY.test(q))
    .slice(0, 3)
    .map((q): PracticeQuestion => {
      const general = /^general:\s*/i.test(q);
      return { text: q.replace(/^general:\s*/i, ""), shows: "A real example from your work", from: general ? "common" : "research" };
    });
  const skill = matching.find((m) => !m.includes(": ") && m.length < 60);
  const job: PracticeQuestion[] = skill ? [{ text: `Tell me about a time this mattered in your work: ${skill}.`, shows: `${skill}, which this job asks for`, from: "job" }] : [];
  return [...researched, ...job, ...COMMON].slice(0, 6);
}

/** A company's own words about how to answer, only where we have the page to point to. */
export function methodNote(company: string): { text: string; source?: { label: string; url: string } } {
  if (/^(amazon|aws|amazon web services)\b/i.test(company.trim())) {
    return { text: "Amazon says STAR is its preferred way to answer questions like these.", source: { label: "Amazon's interview page", url: "https://advertising.amazon.com/careers/re-exploring-careers/amazon-interview-preparation" } };
  }
  return { text: `We don't know which method ${company} prefers. STAR is a clear way to tell a work story anywhere.` };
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
    /\d|\b(half|double|doubled|twice|percent)\b/i.test(answer) ? { ok: true, text: "You gave a number." } : { ok: false, text: "There's no number. Add one only if you have a real one." },
  ];
}
