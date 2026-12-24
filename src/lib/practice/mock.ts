/* The mock interview: what Bounce says and asks. Plain code, so it works with AI off. Safe for the browser. */
import { INTRO_QUESTION } from "./score";
import { quickCheck, type PracticeQuestion } from "./star";

export interface Turn { question: string; answer: string; followUp?: string; followUpAnswer?: string; /** How long the answer took out loud. */ seconds?: number }
export interface MockStep { text: string; /** What Bounce says, if it's not just the question. */ say?: string; /** Only story questions get a follow-up. */ story: boolean }

export const greeting = (title: string, company: string) => `Hi, I'm Bounce. I'll be your interviewer today, for the ${title} job at ${company}. Are you ready to start?`;
export const CLOSING_QUESTION = "Before we finish, what questions do you have for me?";
export const closing = (company: string) => `Those are good to ask. I'm only practice, so I can't answer for ${company}, but do ask them. Thanks for talking with me today.`;
export const closingNoQuestions = "That's okay. It helps to have one or two ready for the real thing. Thanks for talking with me today.";
const THANKS = ["Thank you.", "Okay, thanks.", "Got it, thank you."];
export const thanks = (n: number) => THANKS[n % THANKS.length];

/** A warm-up, then three story questions: the one closest to the job, and two others that change each time. */
export function mockSteps(mix: PracticeQuestion[], random: () => number = Math.random): MockStep[] {
  const rest = mix.slice(1);
  const two: PracticeQuestion[] = [];
  while (two.length < 2 && rest.length) two.push(...rest.splice(Math.floor(random() * rest.length), 1));
  return [{ text: INTRO_QUESTION, say: "Great. First, tell me a little about yourself.", story: false }, ...[...mix.slice(0, 1), ...two].map((q) => ({ text: q.text, story: true }))];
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
