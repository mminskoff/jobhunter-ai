import type Anthropic from "@anthropic-ai/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureApplication, setStatus } from "@/lib/apps/tracker";
import { askBounce, runAction } from "@/lib/bounce/agent";
import { findJobs, getJob, myApplications, myProfile, todayPlan } from "@/lib/bounce/lookups";
import { describeCanvas } from "@/lib/bounce/types";
import { prisma } from "@/lib/db";
import { upsertJob } from "@/lib/jobs/store";
import { DEFAULT_SETTINGS, saveSettings } from "@/lib/settings";

const make = (companyName: string, n: number, title = "Senior Product Designer") =>
  upsertJob({ companyName, title, description: "Design systems, Figma and accessibility for enterprise SaaS. ".repeat(6), responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US", salaryMin: 180000, salaryMax: 220000, atsProvider: "greenhouse", providerJobId: `bounce-${n}`, sourceUrl: `https://boards.greenhouse.io/bounce/jobs/${n}` }).then((r) => r.id);
const ids: Record<string, string> = {};

beforeAll(async () => {
  ids.open = await make("Bounce Open", 1);
  ids.quiet = await make("Bounce Quiet", 2);
  ids.no = await make("Bounce No", 3);
  await ensureApplication(ids.quiet);
  await setStatus(ids.quiet, "Applied");
  const long = new Date(Date.now() - 12 * 86_400_000);
  await prisma.application.update({ where: { jobId: ids.quiet }, data: { appliedAt: long } });
  await prisma.statusHistory.updateMany({ where: { application: { jobId: ids.quiet } }, data: { at: long } });
  await ensureApplication(ids.no);
  await setStatus(ids.no, "Rejected");
});
afterAll(async () => {
  await prisma.job.deleteMany({ where: { companyName: { startsWith: "Bounce " } } });
  await prisma.apiUsage.deleteMany({ where: { feature: "bounce" } });
  await saveSettings(DEFAULT_SETTINGS);
});

const usage = { input_tokens: 1000, output_tokens: 100 };
const reply = (content: object[], stop_reason = "end_turn") => ({ content, stop_reason, usage }) as unknown as Anthropic.Message;
const use = (name: string, input: object, id = name) => ({ type: "tool_use", id, name, input });
/** Plays back answers and keeps what was sent. */
function script(...answers: Anthropic.Message[]) {
  const sent: Anthropic.MessageCreateParamsNonStreaming[] = [];
  return { sent, create: async (p: Anthropic.MessageCreateParamsNonStreaming) => { sent.push({ ...p, messages: [...p.messages] }); return answers[Math.min(sent.length, answers.length) - 1]; } };
}

describe("Bounce look-ups", () => {
  it("leaves out jobs already applied to or turned down", async () => {
    const found = (await findJobs({ q: "Bounce", limit: 10 })).map((j) => j.id);
    expect(found).toContain(ids.open);
    expect(found).not.toContain(ids.quiet);
    expect(found).not.toContain(ids.no);
  });
  it("shows stages and follow-ups that are due", async () => {
    const rows = (await myApplications()).flatMap((s) => s.items);
    expect(rows.find((r) => r.jobId === ids.quiet)).toMatchObject({ status: "Applied", due: true, note: "Quiet for 12 days, time to follow up" });
    expect(rows.find((r) => r.jobId === ids.no)?.due).toBe(false);
    expect((await todayPlan()).some((t) => t.kind === "followup" && t.jobId === ids.quiet && t.status === "Applied")).toBe(true);
  });
  it("puts a call this week first, once, even if two emails mention it", async () => {
    const at = new Date(Date.now() + 2 * 86_400_000);
    const mail = { jobId: ids.quiet, fromAddress: "a@example.com", subject: "Call", sentAt: new Date(), meetingStart: at, kind: "interview" };
    await prisma.jobEmail.createMany({ data: [{ ...mail, messageId: "bounce-1" }, { ...mail, messageId: "bounce-2" }] });
    const plan = await todayPlan();
    expect(plan[0]).toMatchObject({ kind: "call", title: "Get ready for your Bounce Quiet call" });
    expect(plan.filter((t) => t.kind === "call")).toHaveLength(1);
    await prisma.jobEmail.deleteMany({ where: { messageId: { startsWith: "bounce-" } } });
  });
  it("never hands over contact details", async () => {
    const text = JSON.stringify(await myProfile());
    expect(text).not.toMatch(/"(email|phone|address|selfId|website)"/);
  });
  it("buttons work without AI and log no spend", async () => {
    const before = await prisma.apiUsage.count();
    expect((await runAction("applications")).text).toMatch(/open application/);
    expect((await runAction("job", ids.open)).canvas).toMatchObject({ kind: "job", job: { id: ids.open } });
    await expect(runAction("job", "nope")).rejects.toThrow(/isn't saved/);
    expect(await prisma.apiUsage.count()).toBe(before);
  });
});

describe("Bounce answers", () => {
  it("looks something up, shows it, and logs each step", async () => {
    const before = await prisma.apiUsage.count({ where: { feature: "bounce" } });
    const s = script(reply([use("job_details", { id: ids.open })], "tool_use"), reply([{ type: "text", text: "It fits well." }]));
    const canvas = { kind: "job" as const, job: (await getJob(ids.open))! };
    const r = await askBounce({ question: "Is this a good fit?", history: [{ from: "bounce", text: "Hi" }, { from: "you", text: "Hello" }], showing: describeCanvas(canvas) }, s.create);
    expect(r).toMatchObject({ text: "It fits well.", canvas: { kind: "job", job: { id: ids.open } } });
    expect(s.sent[0].model).toBe("claude-sonnet-5-6");
    expect(s.sent[0].messages[0]).toEqual({ role: "user", content: "Hello" }); // never starts with an answer
    expect(JSON.stringify(s.sent[0].messages.at(-1))).toContain(ids.open);
    expect(JSON.stringify(s.sent[1].messages.at(-1))).toContain("Design systems, Figma");
    expect(await prisma.apiUsage.count({ where: { feature: "bounce" } })).toBe(before + 2);
  });
  it("turns two opened jobs into a list", async () => {
    const s = script(reply([use("job_details", { id: ids.open }, "a"), use("job_details", { id: ids.quiet }, "b")], "tool_use"), reply([{ type: "text", text: "Compared." }]));
    expect((await askBounce({ question: "Compare them", history: [] }, s.create)).canvas).toMatchObject({ kind: "matches", jobs: [{ id: ids.open }, { id: ids.quiet }] });
  });
  it("reports a bad look-up instead of failing, and always stops", async () => {
    const s = script(reply([use("job_details", { id: "nope" }), use("delete_job", {})], "tool_use"));
    await expect(askBounce({ question: "Loop", history: [] }, s.create)).rejects.toThrow(/didn't finish/);
    expect(s.sent).toHaveLength(5);
    expect(s.sent[4].tool_choice).toEqual({ type: "none" });
    expect(JSON.stringify(s.sent[1].messages.at(-1))).toMatch(/No job with that id.*no look-up with that name/);
  });
  it("has nothing that can change or send anything", async () => {
    const s = script(reply([{ type: "text", text: "Hi." }]));
    await askBounce({ question: "Hi", history: [] }, s.create);
    expect(s.sent[0].tools!.map((t) => (t as { name: string }).name)).toEqual(["find_jobs", "job_details", "my_applications", "today_plan", "my_profile"]);
  });
  it("stops when it's paused or the monthly limit is reached, before any AI is used", async () => {
    const s = script(reply([{ type: "text", text: "Hi." }]));
    await saveSettings({ ...DEFAULT_SETTINGS, budget: { ...DEFAULT_SETTINGS.budget, paused: { ...DEFAULT_SETTINGS.budget.paused, bounce: true } } });
    await expect(askBounce({ question: "Hi", history: [] }, s.create)).rejects.toThrow(/paused/);
    await saveSettings({ ...DEFAULT_SETTINGS, budget: { ...DEFAULT_SETTINGS.budget, monthlyCapUsd: 0.0001 } });
    await expect(askBounce({ question: "Hi", history: [] }, s.create)).rejects.toThrow(/cap/);
    expect(s.sent).toHaveLength(0);
    await saveSettings(DEFAULT_SETTINGS);
  });
});
