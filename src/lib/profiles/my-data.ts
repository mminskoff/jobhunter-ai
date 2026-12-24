/* "Download my data" and "Delete everything" on the hosted copy. Each person's profile is its own folder and
   database, so both work on that one profile and can't touch anyone else's. */
import fs from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import JSZip from "jszip";
import Papa from "papaparse";
import { clientFor, forgetClient } from "../db";
import { stopSearch } from "../scout/bulk";
import { DEFAULT_PROFILE_ID, forgetProfile, profileDir } from "./registry";

/** Resumes made for a job live outside the profile folder, one folder per draft. */
const EXPORT_DIR = path.join(process.cwd(), "exports");

type Rows = Record<string, unknown>[];
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const own = (id: string) => { if (id === DEFAULT_PROFILE_ID) throw new Error("There's no profile here yet."); };

/** A cell that starts like a formula could run when the file is opened in Excel, so it's kept as text. */
const cell = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

export async function zipMyData(id: string, email: string | null): Promise<Buffer> {
  own(id);
  const db = clientFor(id);
  const tables: Record<string, Rows> = {};
  for (const m of Prisma.dmmf.datamodel.models) tables[m.name] = await (db as unknown as Record<string, { findMany(): Promise<Rows> }>)[lower(m.name)].findMany();

  const saved = { ...tables, Export: tables.Export.map((e) => ({ ...e, path: undefined })) };

  const zip = new JSZip();
  const jobs = new Map(tables.Job.map((j) => [j.id, j]));
  zip.file("applications.csv", Papa.unparse(tables.Application.map((a) => {
    const j = jobs.get(a.jobId) ?? {};
    return { Company: cell(j.companyName), Job: cell(j.title), Status: cell(a.status), Applied: cell(a.appliedAt), Location: cell(j.location), Link: cell(j.canonicalUrl ?? j.sourceUrl), Notes: cell(a.notes) };
  }), { columns: ["Company", "Job", "Status", "Applied", "Location", "Link", "Notes"] }));
  zip.file("everything.json", JSON.stringify({ login: email, ...saved }, null, 2));
  const dir = profileDir(id);
  for (const f of fs.readdirSync(dir).filter((x) => /\.(pdf|docx)$/i.test(x))) zip.file(`your resume/${f}`, fs.readFileSync(path.join(dir, f)));
  for (const e of tables.Export) {
    const file = String(e.path);
    if (fs.existsSync(file)) zip.file(`resumes for jobs/${e.resumeVersionId}/${e.filename}`, fs.readFileSync(file));
  }
  zip.file("READ ME.txt", [
    "This is everything Sprung Back has saved for you.", "",
    "applications.csv   Jobs you're tracking. Opens in Excel, Numbers or Google Sheets.",
    "your resume        The resume you uploaded, if you added one.",
    "resumes for jobs   Resumes you made for a job, if you made any.",
    "everything.json    All of it, in a format other software can read.", "",
  ].join("\r\n"));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Deletes the profile for good: access first, then its resumes, then its folder and database. */
export async function eraseProfile(id: string): Promise<void> {
  own(id);
  const drafts = await clientFor(id).resumeVersion.findMany({ select: { id: true } });
  stopSearch(id);
  forgetProfile(id);
  await forgetClient(id);
  for (const d of drafts) fs.rmSync(path.join(EXPORT_DIR, path.basename(d.id)), { recursive: true, force: true });
  fs.rmSync(profileDir(id), { recursive: true, force: true, maxRetries: 3 });
}
