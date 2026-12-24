/* The score and delivery notes for a mock interview. The AI says which parts it heard; the adding up is plain code, so a score can always be explained. Safe for the browser. */
import type { Turn } from "./mock";

export type Heard = "clear" | "partly" | "missing";
export interface Part { part: string; heard: Heard }

export const INTRO_QUESTION = "Tell me a little about yourself.";
/** Interviews mix these, and each is judged its own way. Worked out from the words, so a question from anywhere gets the right one. */
export type Kind = "intro" | "leaving" | "if" | "how" | "direct" | "story";
export function kindOf(question: string): Kind {
  const t = question.trim();
  if (t === INTRO_QUESTION) return "intro";
  if (/^why did you leave\b/i.test(t)) return "leaving";
  if (/^(what would you|how would you|imagine|suppose)\b/i.test(t)) return "if";
  if (/^(how do you|how have you|walk me through how)\b/i.test(t)) return "how";
  if (/^(why|what)\b/i.test(t)) return "direct";
  return "story";
}
const PARTS: Record<Kind, string[]> = {
  intro: ["What you do", "A real example", "Why this job"],
  leaving: ["What happened", "No blame", "What's next"],
  if: ["What you'd do first", "Your reasons", "What happens next"],
  how: ["Your way of doing it", "A real example", "Why it works"],
  direct: ["A clear answer", "A real example", "A link to this job"],
  story: ["What was going on", "Your goal", "What you did", "How it ended"],
};
/** What a listener needs from an answer, in any order and by any method. An introduction isn't a story, so it has its own. */
export const partsFor = (question: string): string[] => PARTS[kindOf(question)];
export const isStory = (question: string) => kindOf(question) === "story";

/** How to fix each missing part, for the "What to work on" list. */
const HOW_TO: Record<string, string> = {
  "What was going on": "Start with one or two sentences: where you were, and what the problem was.",
  "Your goal": "Say what you had to get done, and by when.",
  "What you did": "Say \"I\" and give two or three steps you took yourself.",
  "How it ended": "Finish with what changed. A real number helps if you have one.",
  "The skill they want": "Before you answer, ask yourself what they're really checking for, then pick a story that shows it.",
};
export const SKILL = "The skill they want";
export interface WorkOn { part: string; got: number; of: number; tip: string }
/** Story parts across the whole interview, weakest first. Leaves out anything that was always clear. */
export function workOn(stories: Part[][]): WorkOn[] {
  const seen = new Map<string, WorkOn & { points: number }>();
  for (const p of stories.flat()) {
    if (!HOW_TO[p.part]) continue;
    const w = seen.get(p.part) ?? { part: p.part, got: 0, of: 0, points: 0, tip: HOW_TO[p.part] };
    seen.set(p.part, { ...w, of: w.of + 1, got: w.got + (p.heard === "clear" ? 1 : 0), points: w.points + POINTS[p.heard] });
  }
  return [...seen.values()].filter((w) => w.got < w.of).sort((a, b) => a.points / a.of - b.points / b.of).slice(0, 3).map(({ part, got, of, tip }) => ({ part, got, of, tip }));
}

export const PEOPLE = [
  { key: "ownership", label: "Owning your part" },
  { key: "others", label: "Understanding other people" },
  { key: "poise", label: "Staying steady and fair" },
] as const;

const POINTS: Record<Heard, number> = { clear: 2, partly: 1, missing: 0 };
/** Out of 10: a clear part counts fully, a partly clear one counts half. */
export const scoreOf = (parts: Part[]) => (parts.length ? Math.round((parts.reduce((n, p) => n + POINTS[p.heard], 0) / (parts.length * 2)) * 10) : 0);
export const averageScore = (scores: number[]) => (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0);

export interface Note { ok: boolean; text: string }
const FILLERS = /\b(um+|uh+|erm|you know|i mean|kind of|sort of|basically|literally)\b/gi;
const HEDGES = /\b(i guess|i think maybe|sort of|kind of|just a|probably|i don'?t know if)\b/gi;
const count = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** How it was said, from counting and timing only. Speed needs a spoken answer that's long enough to time fairly. */
export function delivery(turns: Turn[]): Note[] {
  const said = turns.map((t) => `${t.answer} ${t.followUpAnswer ?? ""}`).join(" ");
  const words = count(said);
  if (words < 30) return [];
  const notes: Note[] = [];
  const timed = turns.filter((t) => (t.seconds ?? 0) >= 10 && count(t.answer) >= 25);
  const seconds = timed.reduce((n, t) => n + t.seconds!, 0);
  if (seconds >= 20) {
    const pace = Math.round(timed.reduce((n, t) => n + count(t.answer), 0) / (seconds / 60) / 5) * 5;
    notes.push(pace > 180 ? { ok: false, text: `Speed: about ${pace} words a minute. That's quick. Try a breath between parts of the story.` }
      : pace < 100 ? { ok: false, text: `Speed: about ${pace} words a minute, counting pauses. Pausing to think is fine. Knowing your first line helps you start.` }
      : { ok: true, text: `Speed: about ${pace} words a minute, which is easy to follow.` });
  }
  const typical = Math.round(words / turns.length);
  notes.push(typical < 60 ? { ok: false, text: `Length: about ${typical} words an answer. There's room for more about what you did.` }
    : typical > 350 ? { ok: false, text: `Length: about ${typical} words an answer. See what you can cut.` }
    : { ok: true, text: `Length: about ${typical} words an answer, a good size.` });
  const often = (re: RegExp) => [...said.matchAll(re)].map((m) => m[0].toLowerCase());
  const hedges = often(HEDGES), fillers = often(FILLERS).filter((f) => !hedges.includes(f));
  const top = (list: string[]) => [...new Set(list)].slice(0, 3).map((w) => `"${w}"`).join(", ");
  notes.push(hedges.length >= 3 ? { ok: false, text: `Unsure words: ${hedges.length} times (${top(hedges)}). If you know it, say it plainly.` } : { ok: true, text: "You mostly said things plainly, without unsure words." });
  if (fillers.length >= 4) notes.push({ ok: false, text: `Filler words: at least ${fillers.length} (${top(fillers)}). A short, quiet pause works better.` });
  return notes;
}

/** Things only the person can judge, by watching themselves. We never score a face or a voice. */
export const WATCH_FOR = [
  "Do I look at the camera when I make my main point?",
  "Does my face match the story, like a smile when it went well?",
  "Does my voice go up and down, or stay flat?",
  "Can people see my face clearly, with light in front of me?",
];
