/* Copying tracked jobs from the Mac app to the hosted copy. The Mac app makes one file; the person uploads it to their own
   live profile. It holds jobs being tracked, with their status, notes, history, resumes and cover letters.
   Job emails, contacts, settings and keys never go in it.
   Uploads can't be trusted: every field is checked, and resumes get new ids, because their files share one folder
   across profiles and an id from the file could point at someone else's. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { clientFor } from "../db";
import { rescoreJob } from "../jobs/store";
import { canonicalizeUrl } from "../text";
import { APPLICATION_STATUSES } from "../types";
import { DEFAULT_PROFILE_ID, profileContext } from "./registry";

const EXPORT_DIR = path.join(process.cwd(), "exports");
const KIND = "sprung-back-jobs";
const MAX_JOBS = 3000;

const bad = () => new Error("That isn't a jobs file from the Mac app. Make a new one there, then choose it here.");

export async function tracked(id: string) {
  const db = clientFor(id);
  const jobs = await db.job.findMany({
    where: { application: { isNot: null } },
    omit: { rawSource: true, descriptionHtml: true, matchJson: true, matchRank: true, matchScore: true, companyId: true },
    include: { application: { include: { history: { orderBy: { at: "asc" } } } }, resumes: { include: { exports: true } } },
  });
  const letters = new Map((await db.coverLetter.findMany()).map((l) => [l.jobId, l]));
  return {
    kind: KIND, version: 1,
    jobs: jobs.map((j) => ({
      ...j,
      coverLetter: letters.get(j.id) ?? null,
      resumes: j.resumes.map((r) => ({
        ...r,
        exports: r.exports.filter((e) => fs.existsSync(e.path)).map((e) => ({ ...e, path: undefined, file: fs.readFileSync(e.path).toString("base64") })),
      })),
    })),
  };
}

/* ---------- Checking the file ---------- */

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => { if (!v || typeof v !== "object" || Array.isArray(v)) throw bad(); return v as Raw; };
const list = (v: unknown): Raw[] => { if (v == null) return []; if (!Array.isArray(v)) throw bad(); return v.map(obj); };
const text = (v: unknown, max = 200_000) => (typeof v === "string" ? v.slice(0, max) : "");
const maybe = (v: unknown, max = 2000) => text(v, max) || null;
const whole = (v: unknown) => (Number.isSafeInteger(v) && Math.abs(v as number) < 2 ** 31 ? (v as number) : null);
const when = (v: unknown) => { const d = typeof v === "string" ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const oneOf = <T extends string>(v: unknown, all: readonly T[], other: T): T => (all.includes(v as T) ? (v as T) : other);
const web = (v: unknown) => { const s = text(v, 4000); return /^https?:\/\//i.test(s) ? s : null; };
/** Saved as JSON text. Something that doesn't read as the right kind of JSON would break the page showing it. */
const json = (v: unknown, kind: "list" | "object") => {
  const s = text(v, 1_000_000);
  try { const p: unknown = JSON.parse(s); if (kind === "list" ? Array.isArray(p) : p !== null && typeof p === "object" && !Array.isArray(p)) return s; } catch { /* not JSON */ }
  return null;
};

function readFile(e: Raw) {
  const format = oneOf(e.format, ["pdf", "docx"] as const, "pdf");
  const bytes = Buffer.from(text(e.file, 20_000_000), "base64");
  const start = bytes.subarray(0, 4).toString("latin1");
  if (start !== (format === "pdf" ? "%PDF" : "PK\u0003\u0004")) return null;
  const name = path.basename(text(e.filename, 200)).replace(/[^\w .()-]/g, "").replace(/^\.+/, "").replace(/\.(pdf|docx)$/i, "") || "resume";
  return { bytes, row: { format, filename: `${name}.${format}`, pageCount: whole(e.pageCount), validation: json(e.validation, "object") ?? "{}", createdAt: when(e.createdAt) ?? new Date() } };
}

function readResume(r: Raw) {
  const analysis = json(r.analysis, "object"), proposal = json(r.proposal, "object"), validation = json(r.validation, "object");
  if (!analysis || !proposal || !validation) return null;
  const finalDoc = json(r.finalDoc, "object");
  return {
    oldId: text(r.id, 100),
    row: {
      method: oneOf(r.method, ["llm", "deterministic"] as const, "deterministic"), status: finalDoc ? oneOf(r.status, ["draft", "approved"] as const, "draft") : "draft",
      analysis, proposal, validation, finalDoc, notes: json(r.notes, "object"), createdAt: when(r.createdAt) ?? new Date(), approvedAt: when(r.approvedAt),
    },
    files: list(r.exports).map(readFile).filter((f) => f !== null),
  };
}

function readJob(j: Raw) {
  const companyName = text(j.companyName, 300).trim(), title = text(j.title, 300).trim();
  if (!companyName || !title) throw bad();
  const a = obj(j.application);
  const sourceUrl = web(j.sourceUrl);
  const provider = text(j.atsProvider, 40) || "manual";
  const letter = j.coverLetter ? obj(j.coverLetter) : null;
  return {
    job: {
      companyName, title, description: text(j.description), responsibilities: json(j.responsibilities, "list") ?? "[]", requirements: json(j.requirements, "list") ?? "[]", preferred: json(j.preferred, "list") ?? "[]",
      salaryMin: whole(j.salaryMin), salaryMax: whole(j.salaryMax), currency: maybe(j.currency, 10), payPeriod: maybe(j.payPeriod, 10), location: maybe(j.location, 500),
      remoteType: oneOf(j.remoteType, ["remote", "hybrid", "onsite", "unknown"] as const, "unknown"),
      sourceUrl, canonicalUrl: canonicalizeUrl(web(j.canonicalUrl) ?? sourceUrl), applyUrl: web(j.applyUrl) ?? sourceUrl,
      atsProvider: provider, providerJobId: provider === "manual" ? null : maybe(j.providerJobId, 300),
      discoveredAt: when(j.discoveredAt) ?? new Date(), lastVerifiedAt: when(j.lastVerifiedAt), listingStatus: oneOf(j.listingStatus, ["open", "closed", "unknown"] as const, "unknown"), isManual: j.isManual === true,
    },
    changedAt: when(a.updatedAt) ?? new Date(0),
    application: {
      status: oneOf(a.status, APPLICATION_STATUSES, "Discovered"), appliedAt: when(a.appliedAt), notes: text(a.notes), interviewQuestions: text(a.interviewQuestions), interviewNotes: text(a.interviewNotes),
      checklist: json(a.checklist, "object") ?? "{}", flagged: a.flagged === true, caseStudiesSent: json(a.caseStudiesSent, "list") ?? "[]",
    },
    resumeVersionId: text(a.resumeVersionId, 100),
    history: list(a.history).slice(0, 500).map((h) => ({ fromStatus: maybe(h.fromStatus, 40), toStatus: oneOf(h.toStatus, APPLICATION_STATUSES, "Discovered"), note: maybe(h.note), at: when(h.at) ?? new Date() })),
    resumes: list(j.resumes).map(readResume).filter((r) => r !== null),
    letter: letter && text(letter.text) ? { text: text(letter.text), validation: json(letter.validation, "object") ?? '{"problems":[]}', method: oneOf(letter.method, ["llm", "deterministic"] as const, "deterministic"), model: maybe(letter.model, 100) } : null,
  };
}

/** Reads and checks the whole file before anything is saved. */
export function readJobsFile(raw: string) {
  let data: Raw;
  try { data = obj(JSON.parse(raw)); } catch { throw bad(); }
  if (data.kind !== KIND) throw bad();
  if (data.version !== 1) throw new Error("That file is from a different version of the Mac app. Update both, then make a new one.");
  const jobs = list(data.jobs);
  if (jobs.length > MAX_JOBS) throw new Error(`That file has more than ${MAX_JOBS.toLocaleString("en-US")} jobs, which is more than we can bring in.`);
  return jobs.map(readJob);
}

/* ---------- Saving it ---------- */

export interface BroughtIn { added: number; updated: number; kept: number }

/** Adds the jobs to a profile. Nothing is ever deleted, and a job changed here after it was changed there is left alone. */
export async function bringInJobs(id: string, raw: string): Promise<BroughtIn> {
  if (id === DEFAULT_PROFILE_ID && !process.env.VITEST) throw new Error("Set up your profile first.");
  const items = readJobsFile(raw);
  const db = clientFor(id);
  const done: BroughtIn = { added: 0, updated: 0, kept: 0 };
  for (const it of items) {
    const { job } = it;
    const same: Prisma.JobWhereInput[] = [];
    if (job.providerJobId) same.push({ atsProvider: job.atsProvider, providerJobId: job.providerJobId });
    if (job.canonicalUrl) same.push({ canonicalUrl: job.canonicalUrl });
    if (!same.length) same.push({ companyName: job.companyName, title: job.title, canonicalUrl: null });
    const written: string[] = [];
    try {
      const jobId = await db.$transaction(async (tx) => {
        const found = await tx.job.findFirst({ where: { OR: same }, include: { application: true } });
        const old = found?.application;
        // "Discovered" with nothing else done is only the app noticing the job, not something they did.
        if (old && old.updatedAt >= it.changedAt && !(old.status === "Discovered" && !old.notes && !old.interviewNotes)) { done.kept++; return null; }
        const company = await tx.company.findUnique({ where: { name: job.companyName }, select: { id: true } });
        const saved = found ?? await tx.job.create({ data: { ...job, companyId: company?.id ?? null } });

        const newIds = new Map<string, string>();
        for (const r of it.resumes) {
          const before = await tx.resumeVersion.findFirst({ where: { jobId: saved.id, createdAt: r.row.createdAt }, include: { exports: true } });
          const v = before ? await tx.resumeVersion.update({ where: { id: before.id }, data: r.row }) : await tx.resumeVersion.create({ data: { ...r.row, jobId: saved.id } });
          newIds.set(r.oldId, v.id);
          for (const f of r.files) {
            if (before?.exports.some((e) => e.createdAt.getTime() === f.row.createdAt.getTime() && e.format === f.row.format)) continue;
            const file = path.join(EXPORT_DIR, v.id, crypto.randomUUID(), f.row.filename);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, f.bytes);
            written.push(file);
            await tx.export.create({ data: { ...f.row, path: file, resumeVersionId: v.id } });
          }
        }
        const app = { ...it.application, resumeVersionId: newIds.get(it.resumeVersionId) ?? old?.resumeVersionId ?? null };
        if (old) {
          await tx.statusHistory.deleteMany({ where: { applicationId: old.id } });
          await tx.application.update({ where: { id: old.id }, data: { ...app, history: { create: it.history } } });
        } else await tx.application.create({ data: { ...app, jobId: saved.id, history: { create: it.history } } });
        if (it.letter) await tx.coverLetter.upsert({ where: { jobId: saved.id }, create: { ...it.letter, jobId: saved.id }, update: it.letter });
        if (old) done.updated++; else done.added++;
        return saved.id;
      }, { timeout: 20_000, maxWait: 10_000 });
      // Their score depends on what this profile is looking for.
      if (jobId) await profileContext.run(id, () => rescoreJob(jobId));
    } catch (e) {
      for (const f of written) fs.rmSync(f, { force: true });
      throw e;
    }
  }
  return done;
}
