import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COACHES, chooseCoaches, filterCoaches, openDays } from "@/lib/coaches/examples";
import { prisma } from "@/lib/db";
import { upsertJob } from "@/lib/jobs/store";
import { practiceFeedback } from "@/lib/practice/feedback";
import { BY_FIELD, COMMON } from "@/lib/practice/questions";
import { buildQuestions, methodNote, quickCheck } from "@/lib/practice/star";
import { INDUSTRIES } from "@/lib/profiles/industries";
import { DEFAULT_SETTINGS, getSettings, saveSettings } from "@/lib/settings";

describe("practice questions", () => {
  it("puts researched story questions first and labels where each came from", () => {
    const qs = buildQuestions({ likely: ["What is your favorite tool?", "Tell me about a time you led a redesign.", "General: Tell me about a time you failed."], matching: ["Figma"] });
    expect(qs).toHaveLength(6);
    expect(qs[0]).toMatchObject({ text: "Tell me about a time you led a redesign.", from: "research" });
    expect(qs[1]).toMatchObject({ text: "Tell me about a time you failed.", from: "common" });
    expect(qs[2]).toMatchObject({ from: "job" });
    expect(qs.some((q) => q.text.includes("favorite tool"))).toBe(false);
  });
  it("still has six questions with nothing to go on", () => expect(buildQuestions({})).toHaveLength(6));
  it("adds two from the person's field, and doesn't repeat a topic", () => {
    const qs = buildQuestions({ fields: ["design"] });
    expect(qs.filter((x) => x.from === "field").map((x) => x.text)).toEqual(BY_FIELD.design.slice(0, 2).map((x) => x.text));
    expect(qs.some((x) => x.text === COMMON.find((c) => c.theme === "mistake")!.text)).toBe(false);
    expect(buildQuestions({ fields: ["trades", "retail"] }).filter((x) => x.from === "field").map((x) => x.text)).toEqual([BY_FIELD.trades[0].text, BY_FIELD.retail[0].text]);
    expect(buildQuestions({ fields: ["other"] })).toHaveLength(6);
  });
  it("has 15 common questions and three for every field the app knows", () => {
    expect(COMMON).toHaveLength(15);
    for (const i of INDUSTRIES) expect(BY_FIELD[i.id], i.id).toHaveLength(3);
    const all = [...COMMON, ...Object.values(BY_FIELD).flat()].map((x) => x.text);
    expect(new Set(all).size).toBe(all.length);
    expect(COMMON.at(-1)!.text).toContain("pushed back");
  });
  it("only names a company's method when there's a page to point to", () => {
    expect(methodNote("Amazon").source?.url).toContain("amazon.com");
    expect(methodNote("Amazonia Foods").source).toBeUndefined();
    expect(methodNote("Etsy").text).toContain("don't know");
  });
});

describe("quick check", () => {
  it("counts words, whose part it was, and numbers", () => {
    expect(quickCheck("We did our launch.").map((c) => c.ok)).toEqual([false, false, false]);
    expect(quickCheck("I led the work and I cut the steps from 9 to 4. ".repeat(9)).map((c) => c.ok)).toEqual([true, true, true]);
    expect(quickCheck("I'm sure I'd do it again").at(1)?.ok).toBe(true);
  });
});

describe("AI pointers", () => {
  let jobId = "";
  const part = { there: true, note: "You said where you were." };
  const good = { situation: part, task: part, action: part, result: { there: false, note: "What changed?" }, worked: "a", fix: "b", askYourself: "c" };
  const usage = { input_tokens: 1000, output_tokens: 100 } as Anthropic.Usage;
  beforeAll(async () => {
    jobId = (await upsertJob({ companyName: "Practice Test Co", title: "Senior Product Designer", description: "Design systems and Figma. ".repeat(10), responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US", atsProvider: "greenhouse", providerJobId: "practice-1", sourceUrl: "https://boards.greenhouse.io/practice/jobs/1" })).id;
  });
  afterAll(async () => {
    await prisma.job.deleteMany({ where: { companyName: "Practice Test Co" } });
    await prisma.apiUsage.deleteMany({ where: { feature: "practice" } });
    await saveSettings(DEFAULT_SETTINGS);
  });
  it("sends the words, returns pointers, and records the cost", async () => {
    let sent = "";
    const f = await practiceFeedback({ jobId, question: "Q?", answer: "My answer." }, async (p) => { sent = p.messages[0].content as string; return { parsed_output: good, stop_reason: "end_turn", usage }; });
    expect(f.result.there).toBe(false);
    expect(sent).toContain("<answer>My answer.</answer>");
    expect(await prisma.apiUsage.count({ where: { feature: "practice" } })).toBe(1);
  });
  it("says so kindly when the AI declines", async () => {
    await expect(practiceFeedback({ jobId, question: "Q?", answer: "A" }, async () => ({ parsed_output: null, stop_reason: "refusal", usage }))).rejects.toThrow(/still here/);
  });
  it("sends nothing when paused in Settings", async () => {
    const s = await getSettings();
    await saveSettings({ ...s, budget: { ...s.budget, paused: { ...s.budget.paused, practice: true } } });
    let calls = 0;
    await expect(practiceFeedback({ jobId, question: "Q?", answer: "A" }, async () => { calls++; return { parsed_output: good, stop_reason: "end_turn", usage }; })).rejects.toThrow();
    expect(calls).toBe(0);
  });
});

describe("example coaches", () => {
  it("are all named as examples and use fields the app knows", () => {
    const known = INDUSTRIES.map((i) => i.id);
    for (const c of COACHES) { expect(c.name).toMatch(/ Example$/); for (const f of c.fields) expect(known).toContain(f); }
  });
  it("filter by need, field, language and price together", () => {
    expect(filterCoaches({ language: "Spanish" }).map((c) => c.id)).toEqual(["luis"]);
    expect(filterCoaches({ field: "tech", help: "pay" }).map((c) => c.id)).toEqual(["priya"]);
    expect(filterCoaches({ field: "design" }).map((c) => c.id)).toContain("grace"); // works with every field
    expect(filterCoaches({ maxPrice: 80 }).every((c) => c.price <= 80)).toBe(true);
    expect(filterCoaches({ q: "zzz" })).toEqual([]);
  });
  it("matches always help with what was asked, and say why", () => {
    const m = chooseCoaches({ help: "interviews", style: "direct", fields: ["design"] });
    expect(m[0].coach.id).toBe("nora");
    expect(m[0].why).toEqual(["Helps with interviews", "Knows your field", "Direct and practical"]);
    expect(m.every((x) => x.coach.helps.includes("interviews"))).toBe(true);
    expect(chooseCoaches({ help: "nonsense", style: "", fields: [] })).toEqual([]);
  });
  it("opening days are in the future, across a month end", () => {
    const now = new Date(2026, 11, 31, 22);
    expect(openDays(COACHES[0], now)[0].getDate()).toBe(1);
  });
});
