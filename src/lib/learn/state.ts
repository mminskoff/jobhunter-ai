/* What they said about each skill: learning it, or know it. Kept in this profile's own settings table, so it's in their download
   and goes when they delete their data. It never touches the resume: only they can add a line there. */
import { prisma } from "../db";
import { skillById } from "./skills";

export type SkillState = "new" | "learning" | "known";
/** `at` orders the learning list. The lowest one is the skill on the card. */
export type LearnState = Record<string, { state: "learning" | "known"; at: number }>;
const KEY = "learn";

function read(value: string | undefined): LearnState {
  try {
    const all = Object.entries(JSON.parse(value ?? "{}") as LearnState);
    return Object.fromEntries(all.filter(([id, s]) => skillById(id) && (s?.state === "learning" || s?.state === "known") && Number.isFinite(s.at)));
  } catch {
    return {};
  }
}

export const getLearnState = async (): Promise<LearnState> => read((await prisma.setting.findUnique({ where: { key: KEY } }))?.value);

/** `first` puts it at the front of the learning list. */
export async function setSkill(id: string, state: SkillState, first = false): Promise<LearnState> {
  if (!skillById(id)) throw new Error("That skill isn't on the list anymore. Reload the page.");
  return prisma.$transaction(async (tx) => {
    const now = read((await tx.setting.findUnique({ where: { key: KEY } }))?.value);
    if (state === "new") delete now[id];
    else now[id] = { state, at: first ? Math.min(Date.now(), ...Object.values(now).map((s) => s.at)) - 1 : Date.now() };
    const value = JSON.stringify(now);
    await tx.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
    return now;
  });
}
