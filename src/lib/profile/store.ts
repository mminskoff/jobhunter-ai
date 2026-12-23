/* Master career profile persistence and resume import (the original file is never modified). */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../db";
import type { MasterProfile, ResumeDoc } from "../types";
import { parseResumeText } from "./parse";
import { currentProfileId, DEFAULT_PROFILE_ID, hostedMode, profileDir } from "../profiles/registry";

export const PROJECT_ROOT = process.cwd();
export const STORAGE_DIR = path.join(PROJECT_ROOT, "storage");

export async function extractPdfPages(buf: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(buf);
  const { text } = await extractText(pdf, { mergePages: false });
  return text as string[];
}

export async function extractDocxText(buf: Buffer): Promise<string[]> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("Not a valid DOCX (word/document.xml missing).");
  const paras = xml.split(/<\/w:p>/).map((p) =>
    p
      .replace(/<w:tab\/>/g, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .trim(),
  );
  return [paras.filter(Boolean).join("\n")];
}

/** A newly read resume with what you entered yourself kept: your contact details and the facts you added. */
export function keepMine(fresh: MasterProfile, before: MasterProfile | null): MasterProfile {
  if (!before) return fresh;
  const mine = Object.fromEntries(Object.entries(before.contact).filter(([, v]) => v.trim()));
  return { ...fresh, contact: { ...fresh.contact, ...mine }, additions: before.additions };
}

/** Import a resume file into the master profile. Copies the original into storage/ read-only; never writes to the source. */
export async function importResume(filePath: string, opts: { overwrite?: boolean; keepMine?: boolean } = {}): Promise<{ profile: MasterProfile; replaced: boolean }> {
  const buf = fs.readFileSync(filePath);
  const hash = crypto.createHash("sha256").update(buf).digest("hex");
  const name = path.basename(filePath);
  let pages: string[];
  try {
    pages = /\.docx$/i.test(name) ? await extractDocxText(buf) : await extractPdfPages(new Uint8Array(buf));
  } catch (e) {
    throw new Error(`Resume extraction failed: ${(e as Error).message}`);
  }
  if (!pages.join("").trim()) throw new Error("Resume extraction failed: no text layer found in the file.");
  const read = parseResumeText(pages, name);

  fs.mkdirSync(path.join(STORAGE_DIR, "originals"), { recursive: true });
  const copy = path.join(STORAGE_DIR, "originals", `${hash.slice(0, 12)}-${name}`);
  if (!fs.existsSync(copy)) {
    fs.copyFileSync(filePath, copy);
    fs.chmodSync(copy, 0o444);
  }
  fs.writeFileSync(path.join(STORAGE_DIR, "originals", `${hash.slice(0, 12)}-extracted.txt`), pages.join("\n\n--- page break ---\n\n"));

  const existing = await prisma.profile.findUnique({ where: { id: "master" } });
  if (existing && !opts.overwrite) return { profile: JSON.parse(existing.data), replaced: false };
  const profile = opts.keepMine && existing ? keepMine(read, JSON.parse(existing.data) as MasterProfile) : read;
  await prisma.profile.upsert({
    where: { id: "master" },
    create: { id: "master", data: JSON.stringify(profile), sourceFile: name, sourceHash: hash },
    update: { data: JSON.stringify(profile), sourceFile: name, sourceHash: hash, importedAt: new Date() },
  });
  // The pristine extraction is kept separately as the "original resume" for review diffs.
  await prisma.setting.upsert({
    where: { key: "originalResume" },
    create: { key: "originalResume", value: JSON.stringify(profile) },
    update: { value: JSON.stringify(profile) },
  });
  return { profile, replaced: Boolean(existing) };
}

export async function getProfile(): Promise<MasterProfile | null> {
  const row = await prisma.profile.findUnique({ where: { id: "master" } });
  return row ? (JSON.parse(row.data) as MasterProfile) : null;
}

export async function getProfileMeta() {
  return prisma.profile.findUnique({ where: { id: "master" }, select: { sourceFile: true, sourceHash: true, importedAt: true, updatedAt: true } });
}

export async function saveProfile(p: MasterProfile) {
  await prisma.profile.update({ where: { id: "master" }, data: { data: JSON.stringify(p) } });
}

/** The resume as currently represented by the master profile (used as the "original" in reviews). */
export function profileToDoc(p: MasterProfile): ResumeDoc {
  const { additions: _a, extractionWarnings: _w, ...doc } = p;
  void _a;
  void _w;
  return structuredClone(doc);
}

export async function findResumePdf(): Promise<string | null> {
  // Other profiles keep their own resume file in their profile folder.
  const id = await currentProfileId();
  if (id !== DEFAULT_PROFILE_ID) {
    const dir = profileDir(id);
    const own = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => /^original\.(pdf|docx)$/i.test(f)) : undefined;
    return own ? path.join(dir, own) : null;
  }
  // The hosted copy never looks for a resume in the project folder.
  if (hostedMode()) return null;
  const files = fs.readdirSync(PROJECT_ROOT).filter((f) => /resume|minskoff/i.test(f) && /\.(pdf|docx)$/i.test(f));
  return files.length ? path.join(PROJECT_ROOT, files[0]) : null;
}

/** The file the current resume came from: the copy of the last one imported, else the one found above. */
export async function currentResumeFile(): Promise<string | null> {
  if ((await currentProfileId()) === DEFAULT_PROFILE_ID && !hostedMode()) {
    const meta = await getProfileMeta();
    const dir = path.join(STORAGE_DIR, "originals");
    const copy = meta?.sourceHash && meta.sourceFile ? path.join(dir, `${meta.sourceHash.slice(0, 12)}-${meta.sourceFile}`) : null;
    if (copy && fs.existsSync(copy)) return copy;
  }
  return findResumePdf();
}
