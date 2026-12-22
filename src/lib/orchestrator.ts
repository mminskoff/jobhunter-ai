/**
 * JobHunter orchestrator — coordinates the six capabilities with plain function calls:
 * Job Scout (scout/*), Match Analyst (match/*), Resume Tailor (tailor/tailor), Resume Validator (tailor/validate, export/verify),
 * Application Assistant (apps/tracker checklist + apply URL), Application Tracker (apps/tracker).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "./db";
import { currentResumeFile, getProfile, getProfileMeta, profileToDoc } from "./profile/store";
import { applyChanges, buildProposal, canAccept, jobBrief, judgeChanges, revalidateChange, validateFinalDoc } from "./tailor/tailor";
import { llmConfigured } from "./settings";
import type { JobAnalysis } from "./types";
import type { MasterProfile, ResumeChange, ResumeDoc, TailorProposal } from "./types";
import { renderPdf } from "./export/pdf";
import { renderDocx } from "./export/docx";
import { verifyDocx, verifyPdf } from "./export/verify";
import { slugify } from "./text";
import { advanceTo, updateApplication } from "./apps/tracker";

export const EXPORT_DIR = path.join(process.cwd(), "exports");

/** The pristine resume as imported (left side of reviews). Falls back to the current profile. */
export async function getOriginalDoc(): Promise<ResumeDoc | null> {
  const row = await prisma.setting.findUnique({ where: { key: "originalResume" } });
  if (row) return profileToDoc(JSON.parse(row.value) as MasterProfile);
  const p = await getProfile();
  return p ? profileToDoc(p) : null;
}

export async function tailorForJob(jobId: string) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) throw new Error("Job not found");
  if (!job.description || job.description.length < 80) throw new Error("This job has no (or a very short) description. Add the full description before tailoring.");
  const profile = await getProfile();
  if (!profile) throw new Error("No master profile yet — import your resume in Resume Studio first.");
  const { analysis, proposal } = await buildProposal(job, profile);
  const version = await prisma.resumeVersion.create({
    data: {
      jobId,
      method: proposal.method,
      analysis: JSON.stringify(analysis),
      proposal: JSON.stringify(proposal),
      validation: JSON.stringify({ problems: [] }),
      // Base document is snapshotted so later profile edits don't silently change this version.
      notes: JSON.stringify({ base: profileToDoc(profile) }),
    },
  });
  await advanceTo(jobId, "Resume Drafted", `Draft ${version.id.slice(-6)} (${proposal.method})`);
  return version;
}

export function versionBase(v: { notes: string | null }): ResumeDoc {
  return JSON.parse(v.notes ?? "{}").base as ResumeDoc;
}

export type ChangeAction =
  | { type: "accept"; changeId: string }
  | { type: "reject"; changeId: string }
  | { type: "restore"; changeId: string }
  | { type: "edit"; changeId: string; text: string }
  | { type: "confirm"; changeId: string; confirmed: boolean }
  | { type: "editFact"; factId: string; text: string }
  | { type: "acceptAllSafe" };

export async function updateChange(versionId: string, action: ChangeAction) {
  const v = await prisma.resumeVersion.findUnique({ where: { id: versionId } });
  if (!v) throw new Error("Resume version not found");
  if (v.status === "approved") throw new Error("This version is approved. Create a new draft to make changes.");
  const profile = await getProfile();
  if (!profile) throw new Error("No master profile");
  const proposal = JSON.parse(v.proposal) as TailorProposal;
  const find = (id: string) => {
    const c = proposal.changes.find((x) => x.id === id);
    if (!c) throw new Error("Change not found");
    return c;
  };
  let error: string | undefined;
  let edited: ResumeChange | undefined;
  if (action.type === "accept") {
    const c = find(action.changeId);
    const ok = canAccept(c);
    if (ok.ok) c.decision = "accepted";
    else error = ok.reason;
  } else if (action.type === "reject") find(action.changeId).decision = "rejected";
  else if (action.type === "restore") {
    const c = find(action.changeId);
    // A user-created edit has no system proposal to go back to: drop it so the bullet reverts to the original.
    if (c.userCreated) proposal.changes = proposal.changes.filter((x) => x.id !== c.id);
    else Object.assign(c, revalidateChange({ ...c, editedText: undefined, userConfirmed: false, decision: "pending" }, profile));
  } else if (action.type === "edit") {
    const c = find(action.changeId);
    Object.assign(c, revalidateChange({ ...c, editedText: action.text, userConfirmed: false, decision: "pending" }, profile));
    edited = c;
  } else if (action.type === "confirm") {
    const c = find(action.changeId);
    c.userConfirmed = action.confirmed;
  } else if (action.type === "editFact") {
    // User edits wording of any bullet: becomes a new reviewable change citing that fact.
    const base = versionBase(v);
    const all = [base.summary, ...base.employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)), ...base.earlier.map((e) => e.fact), ...base.skills.map((s) => s.fact)];
    const f = all.find((x) => x.id === action.factId);
    if (!f) throw new Error("Fact not found");
    const id = `mod-${f.id}`;
    const existing = proposal.changes.find((c) => c.id === id);
    const loc = f.id === base.summary.id ? "Summary" : f.id;
    const change: ResumeChange = existing ?? {
      id, kind: f.id === base.summary.id ? "summary" : "modified", location: loc, targetId: f.id, original: f.text, proposed: action.text,
      sourceFactIds: [f.id], rationale: "Your edit.", issues: [], decision: "pending", userCreated: true,
    };
    Object.assign(change, revalidateChange({ ...change, editedText: action.text, userConfirmed: false, decision: "pending" }, profile));
    if (!existing) proposal.changes.unshift(change);
    edited = change;
  } else if (action.type === "acceptAllSafe") {
    for (const c of proposal.changes) if (c.decision === "pending" && canAccept(c).ok && !c.issues.length) c.decision = "accepted";
  }
  // Your own wording gets the same trust review as the AI's, when an API key is set (about $0.01 per edit).
  if (edited && llmConfigured() && edited.editedText !== edited.original) {
    const job = await prisma.job.findUnique({ where: { id: v.jobId } });
    if (job) {
      const { changes } = await judgeChanges([edited], profile, jobBrief(job, JSON.parse(v.analysis) as JobAnalysis));
      Object.assign(edited, changes[0]);
    }
  }
  await prisma.resumeVersion.update({ where: { id: versionId }, data: { proposal: JSON.stringify(proposal) } });
  return { proposal, error };
}

export async function approveVersion(versionId: string) {
  const v = await prisma.resumeVersion.findUnique({ where: { id: versionId } });
  if (!v) throw new Error("Resume version not found");
  const proposal = JSON.parse(v.proposal) as TailorProposal;
  const finalDoc = applyChanges(versionBase(v), proposal.changes);
  const problems = validateFinalDoc(finalDoc, proposal.changes);
  await prisma.resumeVersion.update({ where: { id: versionId }, data: { validation: JSON.stringify({ problems, checkedAt: new Date() }) } });
  if (problems.length) return { ok: false as const, problems };
  await prisma.resumeVersion.update({ where: { id: versionId }, data: { status: "approved", approvedAt: new Date(), finalDoc: JSON.stringify(finalDoc) } });
  await updateApplication(v.jobId, { resumeVersionId: versionId, checklist: { resumeApproved: true } });
  return { ok: true as const, problems: [] };
}

/**
 * Page preview of a draft: renders what approving right now would produce (accepted changes only),
 * or the locked final document once approved. Nothing is written to disk.
 */
export async function previewVersionPdf(versionId: string): Promise<Buffer> {
  const v = await prisma.resumeVersion.findUnique({ where: { id: versionId } });
  if (!v) throw new Error("Resume version not found");
  const doc: ResumeDoc = v.finalDoc ? JSON.parse(v.finalDoc) : applyChanges(versionBase(v), (JSON.parse(v.proposal) as TailorProposal).changes);
  return renderPdf(doc);
}

/** The original resume as a PDF, read-only: the file itself when it's a PDF, otherwise rendered from the imported profile. */
export async function originalResumePdf(): Promise<Buffer | null> {
  const file = await currentResumeFile();
  if (file && /\.pdf$/i.test(file)) return fs.readFileSync(file);
  const doc = await getOriginalDoc();
  return doc ? renderPdf(doc) : null;
}

/** Plain `First_Last_Resume.pdf`: employers see this name, so no version, company or role in it. */
export function exportFilename(doc: ResumeDoc, ext: "pdf" | "docx") {
  return `${slugify(doc.contact.name)}_Resume.${ext}`;
}

/** The imported resume file, when it is a PDF, still matches what was imported, and `doc` is exactly that resume. */
async function unchangedOriginalPdf(doc: ResumeDoc): Promise<Buffer | null> {
  const file = await currentResumeFile();
  if (!file || !/\.pdf$/i.test(file)) return null;
  const [profile, meta] = await Promise.all([getProfile(), getProfileMeta()]);
  if (!profile || !meta) return null;
  const buf = fs.readFileSync(file);
  if (crypto.createHash("sha256").update(buf).digest("hex") !== meta.sourceHash) return null;
  return JSON.stringify(profileToDoc(profile)) === JSON.stringify(doc) ? buf : null;
}

export async function exportVersion(versionId: string) {
  const v = await prisma.resumeVersion.findUnique({ where: { id: versionId }, include: { job: true } });
  if (!v) throw new Error("Resume version not found");
  if (v.status !== "approved" || !v.finalDoc) throw new Error("Approve the draft before exporting — unreviewed claims are never exported.");
  const doc = JSON.parse(v.finalDoc) as ResumeDoc;
  const dir = path.join(EXPORT_DIR, v.id);
  fs.mkdirSync(dir, { recursive: true });
  // Nothing changed from the resume as imported: export your own PDF byte for byte instead of re-drawing it.
  const unchangedPdf = await unchangedOriginalPdf(doc);
  const results = [];
  for (const format of ["pdf", "docx"] as const) {
    let buf: Buffer;
    try {
      buf = format === "pdf" ? (unchangedPdf ?? (await renderPdf(doc))) : await renderDocx(doc);
    } catch (e) {
      throw new Error(`${format.toUpperCase()} export failed: ${(e as Error).message}`);
    }
    const check = format === "pdf" ? await verifyPdf(buf, doc) : await verifyDocx(buf, doc);
    const filename = exportFilename(doc, format);
    const file = path.join(dir, filename);
    fs.writeFileSync(file, buf);
    const row = await prisma.export.create({
      data: { resumeVersionId: v.id, format, filename, path: file, pageCount: check.pageCount ?? null, validation: JSON.stringify(check) },
    });
    results.push({ ...row, check });
  }
  if (results.every((r) => r.check.ok)) {
    await updateApplication(v.jobId, { checklist: { resumeExported: true } });
    await advanceTo(v.jobId, "Ready to Apply", "Resume exported and validated");
  }
  return results;
}
