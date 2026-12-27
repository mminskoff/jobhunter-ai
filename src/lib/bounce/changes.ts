/* Changes Bounce can suggest. The AI only ever makes a suggestion: saving happens here, from a separate request
   that the browser sends when the person presses the button. Nothing here sends an application or a message. */
import { z } from "zod";
import { ensureApplication, setStatus, updateApplication } from "../apps/tracker";
import { prisma } from "../db";
import { filtersToQuery } from "../jobs/filter";
import { getSettings, llmConfigured } from "../settings";
import { APPLICATION_STATUSES } from "../types";
import type { Change, Done, Suggestion, Undo } from "./types";

const JobId = z.string().min(1).max(60);
/** The stages someone sets by hand. "Resume Drafted" and "Ready to Apply" are set by tailoring a resume. */
export const SETTABLE = ["Interested", "Applied", "Recruiter Screen", "Interviewing", "Offer", "Rejected", "Withdrawn"] as const;

export const ChangeInput = z.discriminatedUnion("do", [
  z.object({ do: z.literal("stage"), jobId: JobId, stage: z.enum(SETTABLE) }),
  z.object({ do: z.literal("note"), jobId: JobId, text: z.string().trim().min(1).max(1000) }),
  z.object({ do: z.literal("prep"), jobId: JobId }),
  z.object({ do: z.literal("resume"), jobId: JobId }),
]);
export const UndoInput = z.discriminatedUnion("undo", [
  z.object({ undo: z.literal("stage"), jobId: JobId, historyId: JobId, appliedAt: z.iso.datetime().nullable() }),
  z.object({ undo: z.literal("note"), jobId: JobId, text: z.string().min(1).max(1000) }),
]);
export const FilterInput = z.object({
  q: z.string().max(100).optional().describe("Word to find in the title, company or posting"),
  remote: z.enum(["remote", "hybrid", "onsite"]).optional(),
  location: z.string().max(100).optional().describe("City or state"),
  minPay: z.number().min(0).optional().describe("Lowest yearly pay in dollars"),
  minScore: z.number().min(0).max(100).optional(),
  sort: z.enum(["score", "newest", "salary"]).optional(),
});

async function jobOf(jobId: string) {
  const job = await prisma.job.findUnique({ where: { id: jobId }, select: { title: true, companyName: true, description: true, application: { select: { id: true, status: true, appliedAt: true, notes: true } } } });
  if (!job) throw new Error("That job isn't saved here anymore.");
  return job;
}

/** Works out what the card says. Changes nothing. */
export async function suggest(change: Change): Promise<Suggestion> {
  if (change.do === "filter") {
    const f = FilterInput.parse(change.filter);
    const words = [
      f.q && `“${f.q}”`, f.remote && { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" }[f.remote], f.location,
      f.minPay && `$${f.minPay.toLocaleString("en-US")} or more`, f.minScore && `Match score ${f.minScore} or higher`,
      f.sort && { score: "Best match first", newest: "Newest first", salary: "Highest pay first" }[f.sort],
    ].filter(Boolean);
    if (!words.length) throw new Error("Pick at least one filter.");
    const query = filtersToQuery({ q: f.q, remote: f.remote, location: f.location, minSalary: f.minPay, minScore: f.minScore, sort: f.sort });
    return { change, title: "Filter your job list", detail: words.join(" · "), yes: "Open the list", href: `/jobs?${query}` };
  }
  const job = await jobOf(change.jobId);
  const name = `${job.title} at ${job.companyName}`;
  if (change.do === "stage") {
    const now = job.application?.status ?? "Discovered";
    if (now === change.stage) throw new Error(`That job is already at ${change.stage}.`);
    if (change.stage === "Interested" && now === "Discovered") return { change, title: `Save ${job.companyName}`, detail: name, yes: "Yes, save it" };
    return {
      change, title: `Move ${job.companyName} to ${change.stage}`, yes: "Yes, move it",
      detail: `${name}. ${now === "Discovered" ? "Not tracked yet" : `Now at ${now}`}.${change.stage === "Applied" ? " This only updates your list. It doesn't send an application." : ""}`,
    };
  }
  if (change.do === "note") return { change, title: `Add a note to ${job.companyName}`, detail: name, quote: change.text, yes: "Yes, add it" };

  const { budget } = await getSettings();
  if (change.do === "prep") {
    if (!llmConfigured()) throw new Error("Interview research needs AI, and it's off in this copy.");
    if (budget.paused.interviewPrep) throw new Error("Interview research is paused in Settings.");
    const had = await prisma.companyPrep.findUnique({ where: { companyName: job.companyName }, select: { id: true } });
    return { change, title: `Research interviews at ${job.companyName}`, detail: `${had ? "You already have research for this company. This replaces it." : "Looks up how they interview and what they look for."} Takes about a minute.`, cost: "Uses AI, up to about $0.50", yes: "Yes, research it" };
  }
  if (!job.description.trim()) throw new Error("That job needs a full description before a resume can be tailored.");
  const ai = llmConfigured() && !budget.paused.tailor;
  return { change, title: `Tailor your resume for ${job.companyName}`, detail: `${name}. Makes a draft from your own resume for you to review. Nothing is sent.`, cost: ai ? "Uses AI, up to about $0.15" : "Free. Basic mode, without AI", yes: "Yes, make a draft" };
}

/** Saves a stage or a note, after the person pressed yes. */
export async function apply(change: Extract<z.infer<typeof ChangeInput>, { do: "stage" | "note" }>): Promise<Done> {
  const job = await jobOf(change.jobId);
  if (change.do === "note") {
    await updateApplication(change.jobId, { notes: [job.application?.notes.trimEnd(), change.text].filter(Boolean).join("\n\n") });
    return { text: `Added the note to ${job.companyName}.`, undo: { undo: "note", jobId: change.jobId, text: change.text } };
  }
  const from = job.application?.status ?? "Discovered";
  if (from === change.stage) return { text: `${job.companyName} is already at ${change.stage}.` };
  const app = await setStatus(change.jobId, change.stage);
  const entry = await prisma.statusHistory.findFirstOrThrow({ where: { applicationId: app.id, toStatus: change.stage }, orderBy: { at: "desc" } });
  return {
    text: change.stage === "Interested" && from === "Discovered" ? `Saved ${job.companyName}.` : `Moved ${job.companyName} to ${change.stage}.`,
    from, undo: { undo: "stage", jobId: change.jobId, historyId: entry.id, appliedAt: job.application?.appliedAt?.toISOString() ?? null },
  };
}

/** Puts one change back, unless something newer happened to the job. */
export async function undo(u: Undo): Promise<Done> {
  const moved = new Error("Something newer changed on this job, so I left it alone.");
  const job = await jobOf(u.jobId);
  const app = await ensureApplication(u.jobId);
  if (u.undo === "note") {
    if (!app.notes.endsWith(u.text)) throw moved;
    await updateApplication(u.jobId, { notes: app.notes.slice(0, -u.text.length).trimEnd() });
    return { text: `Took the note off ${job.companyName}.` };
  }
  const entry = await prisma.statusHistory.findFirst({ where: { id: u.historyId, applicationId: app.id } });
  const newer = entry && (await prisma.statusHistory.count({ where: { applicationId: app.id, at: { gt: entry.at } } }));
  if (!entry?.fromStatus || newer || app.status !== entry.toStatus || !APPLICATION_STATUSES.some((s) => s === entry.fromStatus)) throw moved;
  // One nested update, because $transaction([...]) doesn't work on the hosted copy (see db.ts).
  await prisma.application.update({ where: { id: app.id }, data: { status: entry.fromStatus, appliedAt: u.appliedAt ? new Date(u.appliedAt) : null, history: { delete: { id: entry.id } } } });
  return { text: entry.fromStatus === "Discovered" ? `${job.companyName} isn't saved anymore.` : `Put ${job.companyName} back to ${entry.fromStatus}.` };
}
