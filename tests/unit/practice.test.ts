import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COACHES, chooseCoaches, filterCoaches, openDays } from "@/lib/coaches/examples";
import { prisma } from "@/lib/db";
import { upsertJob } from "@/lib/jobs/store";
import { practiceFeedback } from "@/lib/practice/feedback";
import { followUp, reviewInterview } from "@/lib/practice/interview";
import { mockSteps, needsCare, plainFollowUp } from "@/lib/practice/mock";
import { BY_FIELD, COMMON } from "@/lib/practice/questions";
import { INTRO_QUESTION, delivery, scoreOf } from "@/lib/practice/score";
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
    expect(quickCheck("I half heard it").at(2)?.ok).toBe(false);
    expect(quickCheck("I trained four people").at(2)?.ok).toBe(true);
    expect(quickCheck("I'm sure I'd do it again").at(1)?.ok).toBe(true);
  });
});

describe("mock interview", () => {
  it("warms up, then asks the closest question and two different others", () => {
    const mix = buildQuestions({ matching: ["Figma"] });
    for (const r of [0, 0.5, 0.999]) {
      const steps = mockSteps(mix, () => r);
      expect(steps).toHaveLength(4);
      expect(steps[0].story).toBe(false);
      expect(steps[1].text).toBe(mix[0].text);
      expect(new Set(steps.map((s) => s.text)).size).toBe(4);
    }
  });
  it("picks a free follow-up from what's missing", () => {
    expect(plainFollowUp("I fixed it.")).toMatch(/more/);
    expect(plainFollowUp("We planned it and we built it with our team. ".repeat(6))).toMatch(/your own part/);
    expect(plainFollowUp("I wrote the plan and I called each person on the list. ".repeat(6))).toMatch(/turn out/);
    expect(plainFollowUp("I wrote the plan and in the end I saved the project. ".repeat(9))).toMatch(/differently/);
    expect(plainFollowUp("I wrote the plan and in the end I saved the project. ".repeat(50))).toBeNull();
  });
  it("notices when someone needs care, but not everyday words", () => {
    expect(needsCare("some days I want to end my life")).toBe(true);
    expect(needsCare("I don't really see the point of being here anymore")).toBe(true);
    expect(needsCare("I didn't see the point of the meeting, and we were better off without it")).toBe(false);
    expect(needsCare("that deadline was killing us, and it hurt the team")).toBe(false);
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
  it("asks one follow-up, and gives a note for every answer even if the AI skips one", async () => {
    let sent = "";
    const f = await followUp({ jobId, question: "Q?", answer: "We shipped it." }, async (p) => { sent = p.messages[0].content as string; return { parsed_output: { followUp: "What did you do?", care: false }, stop_reason: "end_turn", usage }; });
    expect(f.followUp).toBe("What did you do?");
    expect(sent).toContain("Practice Test Co");
    const level = { heard: "clear", note: "n" };
    const raw = { care: false, worked: "w", fix: "f", practiceNext: "p", tone: "t", people: { ownership: level, others: level, poise: level }, answers: [{ parts: ["clear", "partly", "missing"], note: "one", better: ["I make [what you make]."] }, { parts: ["clear"], note: "wrong shape", better: [] }] };
    const r = await reviewInterview({ jobId, turns: [{ question: INTRO_QUESTION, answer: "a" }, { question: "B?", answer: "b", followUp: "More?", followUpAnswer: "" }] }, async (p) => { sent = p.messages[0].content as string; return { parsed_output: raw, stop_reason: "end_turn", usage }; });
    expect(r.answers[0]).toMatchObject({ score: 5, note: "one", parts: [{ part: "What you do", heard: "clear" }, { part: "A real example", heard: "partly" }, { part: "Why this job", heard: "missing" }], better: [{ part: "What you do" }] });
    expect(r.answers[1]).toBeNull(); // a reply that doesn't fit gets no score
    expect(r.score).toBe(5);
    expect(sent).toContain("Parts: What was going on, Your goal, What you did, How it ended");
    expect(sent).toContain("(nothing)");
  });
  it("sends nothing when paused in Settings", async () => {
    const s = await getSettings();
    await saveSettings({ ...s, budget: { ...s.budget, paused: { ...s.budget.paused, practice: true } } });
    let calls = 0;
    await expect(practiceFeedback({ jobId, question: "Q?", answer: "A" }, async () => { calls++; return { parsed_output: good, stop_reason: "end_turn", usage }; })).rejects.toThrow();
    expect(calls).toBe(0);
  });
});

describe("score and delivery", () => {
  const talk = (n: number, seconds?: number, w = "word") => [{ question: "Q?", answer: Array(n).fill(w).join(" "), seconds }];
  it("adds up parts, and a partly clear one counts half", () => {
    expect(scoreOf([{ part: "a", heard: "clear" }, { part: "b", heard: "clear" }, { part: "c", heard: "clear" }, { part: "d", heard: "clear" }])).toBe(10);
    expect(scoreOf([{ part: "a", heard: "partly" }, { part: "b", heard: "partly" }])).toBe(5);
    expect(scoreOf([{ part: "a", heard: "missing" }])).toBe(0);
  });
  it("times speech only when it can do so fairly", () => {
    expect(delivery(talk(150, 60))[0]).toMatchObject({ ok: true, text: expect.stringContaining("150 words a minute") });
    expect(delivery(talk(220, 60))[0]).toMatchObject({ ok: false, text: expect.stringContaining("quick") });
    expect(delivery(talk(150)).some((n) => n.text.includes("a minute"))).toBe(false); // typed
    expect(delivery(talk(10, 5))).toEqual([]);
  });
  it("counts unsure and filler words once each", () => {
    const t = delivery([{ question: "Q?", answer: `${"I guess it was kind of fine um you know basically um ".repeat(3)} ${"word ".repeat(40)}` }]).map((n) => n.text).join(" ");
    expect(t).toContain('Unsure words: 6 times ("i guess", "kind of")');
    expect(t).toContain("Filler words: at least 12");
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
