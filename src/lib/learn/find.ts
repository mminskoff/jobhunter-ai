/* Which skills their best matches ask for that their resume doesn't mention. Plain word matching, no AI. */
import { prisma } from "../db";
import { buildJobWhere, parseFilters, withMyLevels } from "../jobs/filter";
import { listJobs } from "../jobs/list";
import { hideRepeats } from "../jobs/repeats";
import { allFacts } from "../profile/parse";
import { getProfile } from "../profile/store";
import { getSettings } from "../settings";
import type { MasterProfile } from "../types";
import { LEARN_SKILLS, type LearnSkill } from "./skills";
import { getLearnState, type LearnState } from "./state";

export interface AskingJob { id: string; title: string; company: string }
export interface SkillView { id: string; name: string; lesson: LearnSkill["lesson"]; jobs: AskingJob[] }
export interface LearnView {
  hasResume: boolean;
  /** Strong matches, or good ones when there are no strong ones yet. */
  matches: { count: number; kind: "strong" | "good"; href: string };
  /** The first one is the skill on the card. */
  learning: SkillView[];
  more: SkillView[];
  known: SkillView[];
}
const MORE = 6;

/** Everything on their resume, in one piece of text. AI suggestions they haven't confirmed don't count. */
export function resumeText(p: MasterProfile): string {
  const jobs = p.employers.flatMap((e) => e.roles.map((r) => r.title));
  const facts = allFacts(p).filter((f) => f.status !== "ai_suggestion").map((f) => f.text);
  return [p.contact.headline, ...jobs, ...p.earlier.map((e) => e.title), ...p.skills.map((s) => s.label), ...facts].join("\n").replace(/\*\*/g, "");
}

export function sortSkills(posts: (AskingJob & { text: string })[], resume: string, state: LearnState): Pick<LearnView, "learning" | "more" | "known"> {
  const all = LEARN_SKILLS.filter((s) => !s.resume.test(resume)).map((s): SkillView => ({
    id: s.id, name: s.name, lesson: s.lesson,
    jobs: posts.filter((p) => s.asks.test(p.text)).map(({ id, title, company }) => ({ id, title, company })),
  }));
  const said = (x: "learning" | "known") => all.filter((s) => state[s.id]?.state === x).sort((a, b) => state[a.id].at - state[b.id].at);
  return {
    learning: said("learning"),
    known: said("known"),
    more: all.filter((s) => !state[s.id] && s.jobs.length > 0).sort((a, b) => b.jobs.length - a.jobs.length).slice(0, MORE),
  };
}

export async function learnView(): Promise<LearnView> {
  const [settings, profile, state] = await Promise.all([getSettings(), getProfile(), getLearnState()]);
  // Same rules as Overview and Jobs, so "strong matches" is the same number everywhere.
  const posts = await listJobs(buildJobWhere(withMyLevels(parseFilters({}), settings.track.levels)));
  const atLeast = (n: number) => hideRepeats(posts.filter((j) => (j.matchScore ?? 0) >= n));
  const strong = atLeast(75);
  const best = strong.length ? strong : atLeast(60);
  const matches: LearnView["matches"] = { count: best.length, kind: strong.length ? "strong" : "good", href: `/jobs?minScore=${strong.length ? 75 : 60}` };
  if (!profile) return { hasResume: false, matches, learning: [], more: [], known: [] };
  const full = new Map((await prisma.job.findMany({ where: { id: { in: best.map((j) => j.id) } }, select: { id: true, description: true } })).map((j) => [j.id, j.description]));
  const asking = best.map((j) => ({ id: j.id, title: j.title, company: j.companyName, text: `${j.title}\n${full.get(j.id) ?? ""}` }));
  return { hasResume: true, matches, ...sortSkills(asking, resumeText(profile), state) };
}
