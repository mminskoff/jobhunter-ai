import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/learn/route";
import { prisma } from "@/lib/db";
import { upsertJob } from "@/lib/jobs/store";
import { learnView, resumeText, sortSkills } from "@/lib/learn/find";
import { GUIDES, readMinutes } from "@/lib/learn/guides";
import { AI_CLASSES, FIGMA, UX_AND_AI } from "@/lib/learn/links";
import { LEARN_SKILLS, skillById, skillQuestions } from "@/lib/learn/skills";
import { getLearnState, setSkill } from "@/lib/learn/state";
import { practiceFeedback } from "@/lib/practice/feedback";
import { isStory } from "@/lib/practice/score";
import type { Fact, MasterProfile } from "@/lib/types";

const fact = (text: string, status: Fact["status"] = "verified"): Fact => ({ id: text, text, sourceRef: "resume.pdf · p1", status });
const resume = (extra: Partial<MasterProfile> = {}): MasterProfile => ({
  contact: { name: "Elena Marsh", headline: "Product Designer", website: "", email: "", phone: "" },
  summary: fact("Designs calm tools."), employers: [], earlierLabel: "", earlier: [], skills: [{ id: "s", label: "Tools", fact: fact("**Figma**, Sketch") }],
  recognition: [], education: [], additions: [], extractionWarnings: [], ...extra,
});
const asks = (id: string, text: string) => skillById(id)!.asks.test(text);
const post = (id: string, text: string) => ({ id, title: "Designer", company: `Co ${id}`, text });

describe("what a posting asks for", () => {
  it("doesn't mistake everyday words for skills", () => {
    expect(asks("excel", "You excel at teamwork. Excel in a fast-paced team.")).toBe(false);
    expect(asks("excel", "Strong Excel skills")).toBe(true);
    expect(asks("react", "React quickly to change")).toBe(false);
    expect(asks("react", "Built with React and Node")).toBe(true);
    expect(asks("accessibility", "Contact us for accessibility assistance with your application.")).toBe(false);
    expect(asks("accessibility", "Knowledge of accessibility and WCAG 2.2")).toBe(true);
    expect(asks("ai-design", "Our company is an AI-powered platform.")).toBe(false);
    expect(asks("ai-design", "Shape agentic workflows and AI experiences.")).toBe(true);
    expect(asks("sql", "NoSQL")).toBe(false);
  });
  it("counts each skill, most asked first, and leaves out what the resume mentions", () => {
    const { more } = sortSkills([post("1", "CSS and SQL, in Figma"), post("2", "CSS")], resumeText(resume()), {});
    expect(more.map((s) => [s.id, s.jobs.length])).toEqual([["css", 2], ["sql", 1]]);
  });
  it("reads the whole resume, but not AI suggestions nobody confirmed", () => {
    const text = resumeText(resume({ additions: [fact("Wrote SQL reports", "user_confirmed"), fact("Expert in CSS", "ai_suggestion")] }));
    expect(text).toContain("Figma, Sketch");
    expect(sortSkills([post("1", "CSS and SQL")], text, {}).more.map((s) => s.id)).toEqual(["css"]);
  });
  it("puts skills where they said, and drops one once the resume has it", () => {
    const state = { sql: { state: "learning" as const, at: 2 }, css: { state: "learning" as const, at: 1 }, html: { state: "known" as const, at: 3 } };
    const v = sortSkills([post("1", "CSS")], resumeText(resume()), state);
    expect([v.learning.map((s) => s.id), v.known.map((s) => s.id), v.more]).toEqual([["css", "sql"], ["html"], []]);
    expect(sortSkills([], resumeText(resume({ additions: [fact("Wrote HTML emails", "user_confirmed")] })), state).known).toEqual([]);
  });
});

describe("lessons, links and guides", () => {
  it("every link is secure, and every skill has three questions that fit a story", () => {
    const urls = [...LEARN_SKILLS.map((s) => s.lesson.url), ...[...UX_AND_AI, ...FIGMA, ...AI_CLASSES].map((l) => l.url), ...GUIDES.map((g) => g.source.url)];
    expect(urls.filter((u) => new URL(u).protocol !== "https:")).toEqual([]);
    for (const s of LEARN_SKILLS) {
      expect(skillQuestions(s)).toHaveLength(3);
      expect(skillQuestions(s).filter((q) => !isStory(q.text)).map((q) => q.text)).toEqual([]);
    }
  });
  it("guides are short and end with something to do in the app", () => {
    for (const g of GUIDES) { expect(readMinutes(g)).toBeLessThanOrEqual(3); expect(g.todo.href).toMatch(/^\//); }
  });
});

describe("saving, with a database", () => {
  let before: { data: string } | null;
  let job = "";
  beforeAll(async () => {
    process.env.JOBHUNTER_BOUNCE = "1";
    before = await prisma.profile.findUnique({ where: { id: "master" }, select: { data: true } });
    const data = JSON.stringify(resume());
    await prisma.profile.upsert({ where: { id: "master" }, create: { id: "master", data, sourceFile: "resume.pdf", sourceHash: "x" }, update: { data } });
    job = (await upsertJob({ companyName: "Learn Test Co", title: "Senior Product Designer", description: "CSS and A/B testing.", responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US", atsProvider: "greenhouse", providerJobId: "learn-1", sourceUrl: "https://example.com/learn-1" })).id;
    await prisma.job.update({ where: { id: job }, data: { matchScore: 99 } });
  });
  beforeEach(() => prisma.setting.deleteMany({ where: { key: "learn" } }));
  afterAll(async () => {
    delete process.env.JOBHUNTER_BOUNCE;
    await prisma.setting.deleteMany({ where: { key: "learn" } });
    await prisma.apiUsage.deleteMany({ where: { feature: "practice" } }); // the practice tests count these
    await prisma.job.delete({ where: { id: job } });
    if (before) await prisma.profile.update({ where: { id: "master" }, data: before });
    else await prisma.profile.delete({ where: { id: "master" } });
  });
  const send = (body: unknown) => POST(new Request("http://x/api/learn", { method: "POST", body: JSON.stringify(body) }));

  it("never changes the resume, whatever they say about a skill", async () => {
    const saved = async () => (await prisma.profile.findUniqueOrThrow({ where: { id: "master" } })).data;
    const was = await saved();
    for (const state of ["learning", "known", "new", "known"]) expect((await send({ skill: "css", state })).status).toBe(200);
    expect(await saved()).toBe(was);
    expect((await getLearnState()).css.state).toBe("known");
    expect((await learnView()).known.map((s) => s.id)).toEqual(["css"]);
  });
  it("shows the job that asks for it, and keeps the learning order", async () => {
    expect((await learnView()).more.find((s) => s.id === "ab-testing")?.jobs.map((j) => j.company)).toContain("Learn Test Co");
    await setSkill("css", "learning");
    await setSkill("sql", "learning");
    expect((await learnView()).learning.map((s) => s.id)[0]).toBe("css");
    await setSkill("sql", "learning", true);
    expect((await learnView()).learning.map((s) => s.id)).toEqual(["sql", "css"]);
  });
  it("turns away unknown skills, and is off where Learn is off", async () => {
    expect((await send({ skill: "juggling", state: "known" })).status).toBe(400);
    expect((await send({ skill: "css", state: "expert" })).status).toBe(400);
    process.env.JOBHUNTER_BOUNCE = "";
    expect((await send({ skill: "css", state: "known" })).status).toBe(404);
    process.env.JOBHUNTER_BOUNCE = "1";
  });
  it("gives pointers on a skill without a job", async () => {
    let sent = "";
    const part = { there: false, note: "n" };
    const good = { situation: part, task: part, action: part, result: part, worked: "w", fix: "f", askYourself: "a" };
    const usage = { input_tokens: 1, output_tokens: 1 } as never;
    await practiceFeedback({ skill: "css", question: "Q?", answer: "I'm new to it." }, async (p) => { sent = p.messages[0].content as string; return { parsed_output: good, stop_reason: "end_turn", usage }; });
    expect(sent).toContain("<skill>CSS</skill>");
    expect(sent).not.toContain("<job>");
  });
});
