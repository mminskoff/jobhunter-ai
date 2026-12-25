import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bringInJobs, readJobsFile, tracked } from "@/lib/profiles/move-jobs";

const MARK = "Move Test Co";
const PDF = Buffer.from("%PDF-1.4 made up");
const wipe = async () => {
  const drafts = await prisma.resumeVersion.findMany({ where: { job: { companyName: MARK } }, select: { id: true } });
  for (const d of drafts) fs.rmSync(path.join(process.cwd(), "exports", d.id), { recursive: true, force: true });
  const jobs = await prisma.job.findMany({ where: { companyName: MARK }, select: { id: true } });
  await prisma.coverLetter.deleteMany({ where: { jobId: { in: jobs.map((j) => j.id) } } });
  await prisma.job.deleteMany({ where: { companyName: MARK } });
};
afterEach(wipe);

/** A tracked job with everything on it, as the Mac app would have. */
async function seed() {
  const job = await prisma.job.create({ data: { companyName: MARK, title: "Brake Technician", description: "Repair brakes.", sourceUrl: "https://example.com/jobs/1", canonicalUrl: "https://example.com/jobs/1", rawSource: "feed text", descriptionHtml: "<b>x</b>" } });
  const v = await prisma.resumeVersion.create({ data: { jobId: job.id, method: "deterministic", status: "approved", analysis: "{}", proposal: "{}", validation: "{}", finalDoc: "{}" } });
  const file = path.join(process.cwd(), "exports", v.id, "Elena.pdf");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PDF);
  await prisma.export.create({ data: { resumeVersionId: v.id, format: "pdf", filename: "Elena.pdf", path: file, validation: "{}" } });
  await prisma.application.create({ data: { jobId: job.id, status: "Interviewing", appliedAt: new Date("2026-12-01T12:00:00Z"), notes: "Ask about tools", interviewNotes: "Nice chat", resumeVersionId: v.id, history: { create: [{ toStatus: "Applied", at: new Date("2026-12-01T12:00:00Z") }, { fromStatus: "Applied", toStatus: "Interviewing", at: new Date("2026-12-08T12:00:00Z") }] } } });
  await prisma.coverLetter.create({ data: { jobId: job.id, text: "Hello there", validation: "{}", method: "deterministic" } });
  await prisma.jobEmail.create({ data: { messageId: `move-${job.id}`, jobId: job.id, fromAddress: "secret@example.com", subject: "Private", sentAt: new Date() } });
  return { job, v };
}
/** Only this test's jobs, as file text. */
const makeFile = async () => { const f = await tracked("default"); return JSON.stringify({ ...f, jobs: f.jobs.filter((j) => j.companyName === MARK) }); };
const load = () => prisma.job.findMany({ where: { companyName: MARK }, include: { application: { include: { history: { orderBy: { at: "asc" } } } }, resumes: { include: { exports: true } } } });

describe("copying jobs to the live site", () => {
  it("brings everything over, leaves emails behind, and can be repeated", async () => {
    const { job, v } = await seed();
    const file = await makeFile();
    for (const s of ["secret@example.com", "feed text", process.cwd()]) expect(file).not.toContain(s);
    await prisma.jobEmail.deleteMany({ where: { messageId: `move-${job.id}` } });
    await wipe();

    expect(await bringInJobs("default", file)).toEqual({ added: 1, updated: 0, kept: 0 });
    const [got] = await load();
    expect(got.application).toMatchObject({ status: "Interviewing", notes: "Ask about tools", interviewNotes: "Nice chat", appliedAt: new Date("2026-12-01T12:00:00Z") });
    expect(got.application!.history.map((h) => h.toStatus)).toEqual(["Applied", "Interviewing"]);
    expect(got.matchScore).not.toBeNull();
    expect((await prisma.coverLetter.findUnique({ where: { jobId: got.id } }))?.text).toBe("Hello there");
    // Resumes never keep the id or path from the file.
    expect(got.resumes[0].id).not.toBe(v.id);
    expect(got.application!.resumeVersionId).toBe(got.resumes[0].id);
    expect(fs.readFileSync(got.resumes[0].exports[0].path)).toEqual(PDF);

    expect(await bringInJobs("default", file)).toEqual({ added: 0, updated: 0, kept: 1 });
    const later = JSON.parse(file);
    later.jobs[0].application.status = "Rejected";
    later.jobs[0].application.updatedAt = new Date(Date.now() + 60_000).toISOString();
    expect(await bringInJobs("default", JSON.stringify(later))).toEqual({ added: 0, updated: 1, kept: 0 });
    const again = await load();
    expect(again).toHaveLength(1);
    expect(again[0].application!.status).toBe("Rejected");
    expect(again[0].application!.history).toHaveLength(2);
    expect(again[0].resumes).toHaveLength(1);
    expect(again[0].resumes[0].exports).toHaveLength(1);
  });

  it("refuses files that aren't ours, before saving anything", async () => {
    for (const t of ["", "nope", "[]", "{}", "null", JSON.stringify({ kind: "sprung-back-jobs", version: 1, jobs: [{ title: "x" }] }), JSON.stringify({ kind: "sprung-back-jobs", version: 1, jobs: "x" })]) await expect(bringInJobs("default", t)).rejects.toThrow(/isn't a jobs file/);
    expect(() => readJobsFile(JSON.stringify({ kind: "sprung-back-jobs", version: 2, jobs: [] }))).toThrow(/different version/);
  });

  it("cleans anything unsafe in a file", () => {
    const resume = { id: "x", analysis: "{}", proposal: "{}", validation: "{}", finalDoc: "not json", status: "approved", exports: [
      { format: "pdf", filename: "../../../etc/evil.pdf", path: "/etc/passwd", file: PDF.toString("base64") },
      { format: "pdf", filename: "page.pdf", file: Buffer.from("<script>").toString("base64") },
    ] };
    const [j] = readJobsFile(JSON.stringify({ kind: "sprung-back-jobs", version: 1, jobs: [{ companyName: MARK, title: "T", sourceUrl: "javascript:alert(1)", applyUrl: "javascript:alert(1)", requirements: "broken", application: { status: "Boss", checklist: "[]" }, resumes: [resume, { ...resume, proposal: "broken" }] }] }));
    expect(j.job).toMatchObject({ sourceUrl: null, applyUrl: null, requirements: "[]" });
    expect(j.application).toMatchObject({ status: "Discovered", checklist: "{}" });
    expect(j.resumes).toHaveLength(1);
    expect(j.resumes[0].row).toMatchObject({ finalDoc: null, status: "draft" });
    expect(j.resumes[0].files.map((f) => f.row.filename)).toEqual(["evil.pdf"]);
  });
});
