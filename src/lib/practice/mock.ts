/* The mock interview: what Bounce says and asks. Plain code, so it works with AI off. Safe for the browser. */
import { INTRO_QUESTION, kindOf } from "./score";
import { quickCheck, type PracticeQuestion } from "./star";

export interface Turn { question: string; /** The skill the question checks for. */ shows?: string; answer: string; followUp?: string; followUpAnswer?: string; /** How long the answer took out loud. */ seconds?: number }
export interface MockStep { text: string; shows: string; /** What Bounce says, if it's not just the question. */ say?: string; /** Stories, "how do you" and "what would you do" get a follow-up. */ story: boolean }

export const greeting = (title: string, company: string) => `Hi, I'm Bounce. I'll be your interviewer today, for the ${title} job at ${company}. Are you ready to start?`;
export const CLOSING_QUESTION = "Before we finish, what questions do you have for me?";
export const closing = (company: string) => `Those are good to ask. I'm only practice, so I can't answer for ${company}, but do ask them. Thanks for talking with me today.`;
export const closingNoQuestions = "That's okay. It helps to have one or two ready for the real thing. Thanks for talking with me today.";
const THANKS = ["Thank you.", "Okay, thanks.", "Got it, thank you."];
export const thanks = (n: number) => THANKS[n % THANKS.length];

export interface Choices { pool?: PracticeQuestion[]; other?: PracticeQuestion[]; direct?: PracticeQuestion[]; recent?: string[]; random?: () => number }
const step = (q: { text: string; shows: string }): MockStep => ({ text: q.text, shows: q.shows, story: !["intro", "leaving", "direct"].includes(kindOf(q.text)) });

/** A warm-up, a story close to this job, a "how do you" or "what would you do", another story, then one plain question. Different each time, leaving out what was asked lately while there are others. */
export function mockSteps(mix: PracticeQuestion[], { pool = [], other = [], direct = [], recent = [], random = Math.random }: Choices = {}): MockStep[] {
  const used = new Set<string>();
  const take = (...lists: PracticeQuestion[][]): PracticeQuestion[] => {
    const left = lists.map((l) => l.filter((x) => !used.has(x.text)));
    const list = left.map((l) => l.filter((x) => !recent.includes(x.text))).find((l) => l.length) ?? left.find((l) => l.length);
    if (!list) return [];
    const one = list[Math.floor(random() * list.length)];
    used.add(one.text);
    return [one];
  };
  const stories = [...mix, ...pool];
  const close = stories.filter((x) => ["research", "job", "role"].includes(x.from));
  const picked = [...take(close, stories), ...take(other.filter((x) => x.from === "role"), other), ...take(stories), ...take(direct)];
  return [{ text: INTRO_QUESTION, shows: "A quick, clear picture of who you are at work", say: "Great. First, tell me a little about yourself.", story: false }, ...picked.map(step)];
}

/** Uses the questions Bounce wrote for this job, in the same order of kinds. Where one breaks the rules, ours stays. */
export function withWritten(steps: MockStep[], written: { text: string; shows: string }[]): MockStep[] {
  const left = written.filter((w) => fairQuestion(w.text));
  return steps.map((s, i) => {
    if (i === 0) return s;
    const other = (k: string) => (k === "how" || k === "if" ? "other" : k === "leaving" ? "direct" : k);
    const at = left.findIndex((w) => other(kindOf(w.text)) === other(kindOf(s.text)));
    return at < 0 ? s : step(left.splice(at, 1)[0]);
  });
}
/** Short enough to say out loud, one question, and nothing an interviewer shouldn't ask. */
export const fairQuestion = (text: string) => text.length >= 12 && text.length <= 220 && !/\b(your age|(how )?old are you|married|marital|your (husband|wife|spouse|partner|kids|children|family|religion|church|race|politics|disability|health)|(have|having|had|want) (kids|children|a family|a baby)|childcare plans|pregnan\w*|what church|nationality|a citizen|were you born|native language|medical condition|(been|were you) arrested|sexuality|(past|last|current|previous) (pay|salary)|salary history)\b/i.test(text);

/** A follow-up without AI, from what seems to be missing. It can only count words, so the questions stay general. */
export function plainFollowUp(answer: string, question = ""): string | null {
  const kind = kindOf(question || "Tell me");
  if (kind === "if") return "Has something like that ever happened to you?";
  if (kind === "how") return "Can you give me a real example of that?";
  const [length, mine] = quickCheck(answer);
  if (answer.trim().split(/\s+/).length < 40) return "Can you tell me more about what you did?";
  if (!mine.ok) return "What was your own part in that?";
  if (!/\b(result|in the end|ended|finally|turned out|because of (that|this)|led to|increased|decreased|saved|improved|learned|went from|dropped|grew|shipped|passed)\b/i.test(answer)) return "How did it turn out?";
  return length.ok ? "Looking back, what would you do differently?" : null;
}

/** Words that mean the interview should stop and be kind instead. */
export const needsCare = (text: string) => /\b(kill(ing)? myself|suicid(e|al)|end(ing)? my life|hurt(ing)? myself|don'?t want to (live|be alive)|no reason to live|better off (without me|dead)|(don'?t|do not) (really )?see the point (of|in) (living|going on|being here any ?more))\b/i.test(text);
