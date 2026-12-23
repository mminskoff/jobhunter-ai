/* Reading an uploaded resume, for onboarding and for replacing one later. */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { prisma } from "../db";
import { claimUpload } from "../hosted-limits";
import { hostedMode, profileDir } from "../profiles/registry";
import { llmConfigured } from "../settings";
import { describeLlmError } from "../tailor/llm";
import type { UsageLike } from "../spend";
import type { MasterProfile } from "../types";
import { parseResumeText } from "./parse";
import { readResumeWithClaude, toMasterProfile } from "./read-llm";
import { extractDocxText, extractPdfPages, getProfile, keepMine } from "./store";

const MAX_BYTES = 8 * 1024 * 1024;

/* Hosted: resume reads are paid calls on the owner's key, so cap them across all visitors. */
const HOURLY_LIMIT = 30;
const g = globalThis as unknown as { __resumeReads?: number[] };
function underLimit(): boolean {
  const now = Date.now();
  g.__resumeReads = (g.__resumeReads ?? []).filter((t) => now - t < 3600_000);
  if (g.__resumeReads.length >= HOURLY_LIMIT) return false;
  g.__resumeReads.push(now);
  return true;
}

/** The text of an uploaded PDF or Word file, with a clear message when it can't be read. */
export async function readFileText(file: unknown, what: string): Promise<{ ext: "pdf" | "docx"; buf: Buffer; pages: string[]; text: string }> {
  if (!(file instanceof File)) throw new Error("No file uploaded.");
  const ext = /\.docx$/i.test(file.name) ? "docx" : /\.pdf$/i.test(file.name) ? "pdf" : null;
  if (!ext) throw new Error(`Upload your ${what} as a PDF or Word (.docx) file.`);
  if (file.size > MAX_BYTES) throw new Error("That file is over 8 MB. Try a smaller PDF.");
  const buf = Buffer.from(await file.arrayBuffer());
  let pages: string[];
  try {
    pages = ext === "docx" ? await extractDocxText(buf) : await extractPdfPages(new Uint8Array(buf));
  } catch {
    throw new Error("Couldn't open that file. Is it a real PDF or Word document?");
  }
  const text = pages.join("\n\n");
  if (text.replace(/\s/g, "").length < 80) throw new Error(`This file has no readable text (it may be a scanned image). Try exporting your ${what} as a PDF from Word or Google Docs.`);
  return { ext, buf, pages, text };
}

export interface ReadResume {
  file: string;
  ext: "pdf" | "docx";
  buf: Buffer;
  text: string;
  profile: MasterProfile;
  usage?: { model: string; usage: UsageLike; costUsd: number };
  note: string | null;
}

/** Reads a resume with Claude when it can, otherwise with the basic reader. Saves nothing. */
export async function readResumeFile(file: unknown): Promise<ReadResume> {
  claimUpload();
  const { ext, buf, pages, text } = await readFileText(file, "resume");
  const name = path.basename((file as File).name);
  let note: string | null = null;
  if (llmConfigured() && (!hostedMode() || underLimit())) {
    try {
      const r = await readResumeWithClaude(text);
      return { file: name, ext, buf, text, note, profile: toMasterProfile(r.read, text, name), usage: { model: r.model, usage: r.usage, costUsd: r.costUsd } };
    } catch (e) {
      note = `${describeLlmError(e)} Used the basic reader instead; check the details.`;
    }
  }
  return { file: name, ext, buf, text, note, profile: parseResumeText(pages, name) };
}

/** Replaces the resume of a profile made in onboarding. The old file is renamed and kept in the same folder. */
export async function replaceResume(profileId: string, r: ReadResume): Promise<MasterProfile> {
  const profile = keepMine(r.profile, await getProfile());
  const dir = profileDir(profileId);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir).filter((x) => /^original\.(pdf|docx)$/i.test(x))) fs.renameSync(path.join(dir, f), path.join(dir, `previous-${Date.now()}${path.extname(f)}`));
  fs.writeFileSync(path.join(dir, `original.${r.ext}`), r.buf, { mode: 0o444 });
  const row = { data: JSON.stringify(profile), sourceFile: r.file, sourceHash: crypto.createHash("sha256").update(r.buf).digest("hex"), importedAt: new Date() };
  await prisma.profile.upsert({ where: { id: "master" }, create: { id: "master", ...row }, update: row });
  const value = JSON.stringify(profile);
  await prisma.setting.upsert({ where: { key: "originalResume" }, create: { key: "originalResume", value }, update: { value } });
  if (r.usage) {
    const u = r.usage;
    // The shared monthly total already counted this when Claude read the file.
    await prisma.apiUsage.create({ data: { feature: "resumeRead", model: u.model, costUsd: u.costUsd, inputTokens: u.usage.input_tokens, outputTokens: u.usage.output_tokens, cacheReadTokens: u.usage.cache_read_input_tokens ?? 0, webSearches: 0 } });
  }
  return profile;
}
