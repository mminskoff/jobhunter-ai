import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureApplication, setStatus } from "@/lib/apps/tracker";
import { FOLLOWED_UP_NOTE } from "@/lib/apps/followups";
import { prisma } from "@/lib/db";
import { upsertJob } from "@/lib/jobs/store";
import { weekLine, weekReview } from "@/lib/review/week";
import type { ApplicationStatus } from "@/lib/types";

const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
/** A job that reached each stage the given number of days ago. */
async function make(name: string, steps: [ApplicationStatus, number][]) {
  const { id } = await upsertJob({ companyName: `Week ${name}`, title: "Senior Product Designer", description: "Design systems and Figma for enterprise SaaS. ".repeat(6), responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US", atsProvider: "greenhouse", providerJobId: `week-${name}`, sourceUrl: `https://boards.greenhouse.io/week/jobs/${name}` });
  await ensureApplication(id);
  for (const [status, days] of steps) {
    const app = await setStatus(id, status);
    const row = await prisma.statusHistory.findFirstOrThrow({ where: { applicationId: app.id, toStatus: status }, orderBy: { at: "desc" } });
    await prisma.statusHistory.update({ where: { id: row.id }, data: { at: ago(days) } });
    if (status === "Applied") await prisma.application.update({ where: { id: app.id }, data: { appliedAt: ago(days) } });
  }
  await prisma.statusHistory.updateMany({ where: { application: { jobId: id }, toStatus: "Discovered" }, data: { at: ago(90) } });
  return id;
}
const ids: Record<string, string> = {};
const names = (xs: { company: string }[]) => xs.map((x) => x.company).filter((c) => c.startsWith("Week "));

beforeAll(async () => {
  ids.sent = await make("Sent", [["Applied", 2]]);
  ids.older = await make("Older", [["Applied", 9]]);
  ids.screen = await make("Screen", [["Applied", 12], ["Recruiter Screen", 3]]);
  ids.oldNo = await make("OldNo", [["Applied", 40], ["Rejected", 20]]);
  ids.oops = await make("Oops", [["Applied", 12], ["Offer", 3], ["Applied", 2]]);
  await prisma.application.update({ where: { jobId: ids.oops }, data: { appliedAt: ago(12) } });
  ids.silent = await make("Silent", [["Applied", 35]]);
  ids.almost = await make("Almost", [["Applied", 29]]);
  ids.flagged = await make("Flagged", [["Applied", 50]]);
  await prisma.application.update({ where: { jobId: ids.flagged }, data: { flagged: true } });
  ids.mailed = await make("Mailed", [["Applied", 45]]);
  await prisma.jobEmail.create({ data: { messageId: "week-1", jobId: ids.mailed, fromAddress: "a@example.com", subject: "Update", sentAt: ago(1), kind: "rejection" } });
});
afterAll(async () => {
  await prisma.jobEmail.deleteMany({ where: { messageId: "week-1" } });
  await prisma.job.deleteMany({ where: { companyName: { startsWith: "Week " } } });
});

describe("Friday review", () => {
  it("counts only what was sent in the last 7 days", async () => {
    expect(names((await weekReview()).sent)).toEqual(["Week Sent"]);
  });
  it("counts answers from stages and email, but not old ones or a stage changed back", async () => {
    const heard = (await weekReview()).heard.filter((h) => h.company.startsWith("Week "));
    expect(heard.map((h) => [h.company, h.answer])).toEqual([["Week Screen", "Recruiter Screen"], ["Week Mailed", "Rejected"]]);
  });
  it("suggests letting go after a silent month, unless it's flagged or they wrote back", async () => {
    const r = await weekReview();
    expect(names(r.letGo)).toEqual(["Week Silent"]);
    expect(r.letGo.find((a) => a.jobId === ids.silent)?.quietDays).toBe(35);
    expect(r.next.length).toBeLessThanOrEqual(3);
    expect(r.next.some((t) => t.jobId === ids.silent)).toBe(false); // not also "follow up"
  });
  it("counts follow-ups", async () => {
    const before = (await weekReview()).followedUp;
    await setStatus(ids.older, "Applied", FOLLOWED_UP_NOTE);
    expect((await weekReview()).followedUp).toBe(before + 1);
  });
  it("says one kind, true thing", () => {
    const job = { jobId: "1", title: "T", company: "C" };
    const line = (sent: number, answers: string[], followedUp = 0) => weekLine({ sent: Array(sent).fill(job), heard: answers.map((answer) => ({ ...job, answer })), followedUp });
    expect(line(0, [])).toMatch(/quiet week is okay/);
    expect(line(1, [])).toBe("You put yourself out there. That takes effort.");
    expect(line(4, [])).toMatch(/4 times/);
    expect(line(4, ["Rejected"])).toMatch(/not a verdict/);
    expect(line(0, ["Rejected", "Interviewing"])).toMatch(/wants to talk/);
    expect(line(0, ["Rejected", "Offer"])).toMatch(/offer/);
    expect(line(0, [], 1)).toMatch(/kept in touch/);
  });
});
