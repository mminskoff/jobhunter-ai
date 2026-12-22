import { handle, ok } from "@/lib/api";
import { extractDocxText, extractPdfPages } from "@/lib/profile/store";
import { parseResumeText } from "@/lib/profile/parse";
import { readResumeWithClaude, toMasterProfile } from "@/lib/profile/read-llm";
import { savePending } from "@/lib/profiles/create";
import { llmConfigured } from "@/lib/settings";
import { describeLlmError } from "@/lib/tailor/llm";
import { claimUpload } from "@/lib/hosted-limits";
import { hostedMode } from "@/lib/profiles/registry";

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

/** POST multipart { file }: reads a resume for onboarding. Nothing is saved to a profile until the wizard finishes. */
export const POST = handle(async (req: Request) => {
  claimUpload();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("No file uploaded.");
  const ext = /\.docx$/i.test(file.name) ? "docx" : /\.pdf$/i.test(file.name) ? "pdf" : null;
  if (!ext) throw new Error("Upload a PDF or Word (.docx) resume.");
  if (file.size > MAX_BYTES) throw new Error("That file is over 8 MB. Try a smaller PDF.");
  const buf = Buffer.from(await file.arrayBuffer());
  let pages: string[];
  try {
    pages = ext === "docx" ? await extractDocxText(buf) : await extractPdfPages(new Uint8Array(buf));
  } catch {
    throw new Error("Couldn't open that file. Is it a real PDF or Word document?");
  }
  const text = pages.join("\n\n");
  if (text.replace(/\s/g, "").length < 80) throw new Error("This file has no readable text (it may be a scanned image). Try exporting your resume as a PDF from Word or Google Docs.");

  let note: string | null = null;
  let pending;
  if (llmConfigured() && (!hostedMode() || underLimit())) {
    try {
      const r = await readResumeWithClaude(text);
      pending = savePending({ file: file.name, ext, text, profile: toMasterProfile(r.read, text, file.name), usage: { model: r.model, usage: r.usage, costUsd: r.costUsd } }, buf);
    } catch (e) {
      note = `${describeLlmError(e)} Used the basic reader instead; check the details.`;
    }
  }
  if (!pending) pending = savePending({ file: file.name, ext, text, profile: parseResumeText(pages, file.name) }, buf);

  const p = pending.profile;
  return ok({
    token: pending.token,
    file: pending.file,
    costUsd: pending.usage?.costUsd ?? 0,
    note,
    contact: p.contact,
    location: (text.match(/\b([A-Z][a-zA-Z .'-]{1,30}),\s*([A-Z]{2})\b(?:\s+\d{5})?/) ?? [""])[0],
    jobs: p.employers.map((e) => ({ company: e.name, title: e.roles[0]?.title ?? "", dates: e.dates })),
    skills: p.skills.flatMap((g) => g.fact.text.split(/,\s*/)).filter(Boolean).slice(0, 24),
    unverified: p.extractionWarnings.length,
  });
});
