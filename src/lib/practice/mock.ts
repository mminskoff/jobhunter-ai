/* The mock interview: what Bounce says and asks. Plain code, so it works with AI off. Safe for the browser. */
import { INTRO_QUESTION } from "./score";
import { quickCheck, type PracticeQuestion } from "./star";

export interface Turn { question: string; /** The skill the question checks for. */ shows?: string; answer: string; followUp?: string; followUpAnswer?: string; /** How long the answer took out loud. */ seconds?: number }
export interface MockStep { text: string; shows: string; /** What Bounce says, if it's not just the question. */ say?: string; /** Only story questions get a follow-up. */ story: boolean }

export const greeting = (title: string, company: string) => `Hi, I'm Bounce. I'll be your interviewer today, for the ${title} job at ${company}. Are you ready to start?`;
export const CLOSING_QUESTION = "Before we finish, what questions do you have for me?";
export const closing = (company: string) => `Those are good to ask. I'm only practice, so I can't answer for ${company}, but do ask them. Thanks for talking with me today.`;
export const closingNoQuestions = "That's okay. It helps to have one or two ready for the real thing. Thanks for talking with me today.";
const THANKS = ["Thank you.", "Okay, thanks.", "Got it, thank you."];
export const thanks = (n: number) => THANKS[n % THANKS.length];

/** A warm-up, three stories (the first close to this job), then one plain question. Different each time, leaving out what was asked lately while there are others. */
export function mockSteps(mix: PracticeQuestion[], { pool = [], direct = [], recent = [], random = Math.random }: { pool?: PracticeQuestion[]; direct?: PracticeQuestion[]; recent?: string[]; random?: () => number } = {}): MockStep[] {
  const used = new Set<string>();
  const take = (from: PracticeQuestion[]): PracticeQuestion[] => {
    const left = from.filter((x) => !used.has(x.text));
    const fresh = left.filter((x) => !recent.includes(x.text));
    const list = fresh.length ? fresh : left;
    if (!list.length) return [];
    const one = list[Math.floor(random() * list.length)];
    used.add(one.text);
    return [one];
  };
  const stories = [...mix, ...pool];
  const close = stories.filter((x) => ["research", "job", "role"].includes(x.from));
  const three = [...take(close.length ? close : stories), ...take(stories), ...take(stories)];
  return [{ text: INTRO_QUESTION, shows: "A quick, clear picture of who you are at work", say: "Great. First, tell me a little about yourself.", story: false }, ...three.map((q) => ({ text: q.text, shows: q.shows, story: true })), ...take(direct).map((q) => ({ text: q.text, shows: q.shows, story: false }))];
}

/** A follow-up without AI, from what seems to be missing. It can only count words, so the questions stay general. */
export function plainFollowUp(answer: string): string | null {
  const [length, mine] = quickCheck(answer);
  if (answer.trim().split(/\s+/).length < 40) return "Can you tell me more about what you did?";
  if (!mine.ok) return "What was your own part in that?";
  if (!/\b(result|in the end|ended|finally|turned out|because of (that|this)|led to|increased|decreased|saved|improved|learned|went from|dropped|grew|shipped|passed)\b/i.test(answer)) return "How did it turn out?";
  return length.ok ? "Looking back, what would you do differently?" : null;
}

/** Words that mean the interview should stop and be kind instead. */
export const needsCare = (text: string) => /\b(kill(ing)? myself|suicid(e|al)|end(ing)? my life|hurt(ing)? myself|don'?t want to (live|be alive)|no reason to live|better off (without me|dead)|(don'?t|do not) (really )?see the point (of|in) (living|going on|being here any ?more))\b/i.test(text);
