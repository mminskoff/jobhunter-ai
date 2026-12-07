import { describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { advanceTo, ensureApplication, setStatus, updateApplication } from "@/lib/apps/tracker";
import { upsertJob } from "@/lib/jobs/store";
import type { NormalizedJob } from "@/lib/types";

const j: NormalizedJob = {
  companyName: "TestCo", title: "Senior Product Designer", description: "Design systems and accessibility for enterprise SaaS. ".repeat(5),
  responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US",
  atsProvider: "greenhouse", providerJobId: "999", sourceUrl: "https://boards.greenhouse.io/testco/jobs/999",
};

describe("job upsert + application persistence (SQLite)", () => {
  it("upserts instead of duplicating", async () => {
    const a = await upsertJob(j);
    const b = await upsertJob({ ...j, title: "Senior Product Designer (updated)" });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.id).toBe(a.id);
    expect(await prisma.job.count({ where: { companyName: "TestCo" } })).toBe(1);
    const m = await upsertJob({ ...j, atsProvider: "manual", providerJobId: null, sourceUrl: "https://boards.greenhouse.io/testco/jobs/999?utm_source=x" });
    expect(m.id).toBe(a.id);
  });
  it("persists Applied status, date, notes and history across a new client (restart)", async () => {
    const job = await prisma.job.findFirstOrThrow({ where: { companyName: "TestCo" } });
    await ensureApplication(job.id);
    await advanceTo(job.id, "Resume Drafted");
    await setStatus(job.id, "Applied", "Submitted via Greenhouse");
    await updateApplication(job.id, { notes: "Referred by a friend", checklist: { resumeExported: true } });
    await advanceTo(job.id, "Ready to Apply"); // must not downgrade

    const fresh = new PrismaClient();
    const app = await fresh.application.findUniqueOrThrow({ where: { jobId: job.id }, include: { history: { orderBy: { at: "asc" } } } });
    expect(app.status).toBe("Applied");
    expect(app.appliedAt).toBeInstanceOf(Date);
    expect(app.notes).toBe("Referred by a friend");
    expect(JSON.parse(app.checklist).resumeExported).toBe(true);
    expect(app.history.map((h) => h.toStatus)).toEqual(["Discovered", "Resume Drafted", "Applied"]);
    await fresh.$disconnect();
  });
  it("clears the applied date when a job is moved back before Applied, keeps it for Rejected", async () => {
    const job = await prisma.job.findFirstOrThrow({ where: { companyName: "TestCo" } });
    await setStatus(job.id, "Applied");
    await setStatus(job.id, "Ready to Apply", "Marked applied by mistake");
    expect((await prisma.application.findUniqueOrThrow({ where: { jobId: job.id } })).appliedAt).toBeNull();
    await setStatus(job.id, "Applied");
    await setStatus(job.id, "Rejected");
    expect((await prisma.application.findUniqueOrThrow({ where: { jobId: job.id } })).appliedAt).toBeInstanceOf(Date);
  });
  it("rejects unknown statuses", async () => {
    const job = await prisma.job.findFirstOrThrow({ where: { companyName: "TestCo" } });
    // @ts-expect-error invalid on purpose
    await expect(setStatus(job.id, "Hired")).rejects.toThrow(/Unknown status/);
  });
});
