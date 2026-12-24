/* The made-up chat behind the Bounce preview: no AI, no real jobs or people. Shown only when JOBHUNTER_BOUNCE=1. */

export type CanvasView = { kind: "today" } | { kind: "matches" } | { kind: "applications" } | { kind: "job"; id: string };

export interface SampleJob {
  id: string;
  title: string;
  company: string;
  place: string;
  pay: string;
  score: number;
  why: string;
  have: string[];
  check: string[];
}

export const SAMPLE_JOBS: SampleJob[] = [
  {
    id: "maple", title: "Senior Program Manager", company: "Maple Street Health (made up)", place: "Remote", pay: "$135K–$160K", score: 92,
    why: "You've led projects across several teams, and it's fully remote.",
    have: ["Led projects across several teams", "Worked in health care before", "Remote, like you asked"],
    check: ["They want someone who has managed a budget. Your resume doesn't mention one."],
  },
  {
    id: "lantern", title: "Program Manager, Operations", company: "Lantern Goods (made up)", place: "Brooklyn, hybrid", pay: "$120K–$145K", score: 86,
    why: "The daily work is close to your last job.",
    have: ["Ran weekly planning for a large team", "Set up new ways of working from scratch"],
    check: ["Three days a week in the office"],
  },
  {
    id: "pine", title: "Senior Project Manager", company: "Pine & Harbor (made up)", place: "Remote", pay: "$118K–$138K", score: 81,
    why: "A strong match on skills, with pay near the low end of your range.",
    have: ["Kept launches on time", "Worked closely with designers and engineers"],
    check: ["The top of the pay range is close to your minimum"],
  },
];

export const SAMPLE_TODAY = [
  { title: "Follow up with Lantern Goods", note: "It's been 9 days since you applied.", minutes: 5 },
  { title: "Look at Maple Street Health", note: "Your best new match. It was posted yesterday.", minutes: 10 },
  { title: "Get ready for Thursday's call", note: "Pick two stories you want to tell.", minutes: 20 },
];

export const SAMPLE_APPLICATIONS = [
  { stage: "Interviewing", items: [{ company: "Fern & Field", title: "Program Manager", note: "Call on Thursday" }] },
  { stage: "Applied", items: [{ company: "Lantern Goods", title: "Program Manager, Operations", note: "9 days, time to follow up" }, { company: "Bluebird Transit", title: "Senior Project Manager", note: "2 days" }] },
  { stage: "Not this time", items: [{ company: "Oak & Co", title: "Program Lead", note: "Heard back last week" }] },
];

export interface Reply { text: string; canvas?: CanvasView; next: string[] }

export const ASK = {
  today: "What should I do today?",
  matches: "Show my best matches",
  applications: "Where do my applications stand?",
  why: "Why is the first one a good fit?",
  rejected: "I got rejected today",
} as const;

export const STARTERS: string[] = [ASK.today, ASK.matches, ASK.applications];

const REPLIES: Record<string, Reply> = {
  [ASK.today]: { text: "Three things, about 35 minutes in all. Start with the follow-up. It's quick, and it's due.", canvas: { kind: "today" }, next: [ASK.matches, ASK.applications] },
  [ASK.matches]: { text: "I found three good ones. The first fits you best: it's remote, and it's close to work you've already done.", canvas: { kind: "matches" }, next: [ASK.why, ASK.today] },
  [ASK.applications]: { text: "You have three open. One is moving, and one is ready for a follow-up.", canvas: { kind: "applications" }, next: [ASK.today, ASK.rejected] },
  [ASK.why]: { text: "You have most of what they ask for. There's one thing to check before you apply: they mention managing a budget, and your resume doesn't.", canvas: { kind: "job", id: "maple" }, next: [ASK.matches, ASK.today] },
  [ASK.rejected]: { text: "I'm sorry. That one stings, and it doesn't undo the work you put in.\n\nNothing has to happen right now. When you're ready, one small step: look at one new match.", next: [ASK.matches] },
};

/** The sample only knows its own questions, and says so for anything else. */
export function sampleReply(question: string): Reply {
  const q = question.trim().toLowerCase().replace(/[?.!]+$/, "");
  const known = Object.keys(REPLIES).find((k) => k.toLowerCase().replace(/[?.!]+$/, "") === q);
  return known ? REPLIES[known] : { text: "This is only a sample, so I can't answer that yet. Try one of these to see how I'll work.", next: STARTERS };
}

export function canvasTitle(v: CanvasView): string {
  if (v.kind === "today") return "Your plan for today";
  if (v.kind === "matches") return "Best matches";
  if (v.kind === "applications") return "Your applications";
  return SAMPLE_JOBS.find((j) => j.id === v.id)?.title ?? "Job";
}
export function canvasNote(v: CanvasView): string {
  if (v.kind === "today") return `${SAMPLE_TODAY.length} things to do`;
  if (v.kind === "matches") return `${SAMPLE_JOBS.length} jobs`;
  if (v.kind === "applications") return `${SAMPLE_APPLICATIONS.reduce((n, s) => n + s.items.length, 0)} applications`;
  return "Why it fits you";
}
