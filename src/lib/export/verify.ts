/* Export validation: reopen the generated files and confirm every claim and section made it in. */
import type { ResumeDoc } from "../types";
import { allFacts } from "../profile/parse";

export interface ExportCheck {
  ok: boolean;
  pageCount?: number;
  missing: string[];
  warnings: string[];
  textLength: number;
}

const squash = (s: string) =>
  s
    .replace(/\*\*/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—‐-]/g, "-")
    .replace(/[^A-Za-z0-9$%+~'"&.,;:()/-]/g, "")
    .toLowerCase();

function expectedSnippets(doc: ResumeDoc): { label: string; text: string }[] {
  const out = [
    { label: "name", text: doc.contact.name },
    { label: "email", text: doc.contact.email },
    ...doc.employers.flatMap((e) => [{ label: `employer ${e.name}`, text: e.name }, ...e.roles.map((r) => ({ label: `role ${r.unit}`, text: r.unit }))]),
    ...allFacts({ ...doc, additions: [] }).map((f) => ({ label: f.id, text: f.text })),
    ...["Experience", "Skills", "Education"].map((s) => ({ label: `section ${s}`, text: s })),
  ];
  return out.filter((x) => x.text);
}

function check(text: string, doc: ResumeDoc): { missing: string[]; textLength: number } {
  const hay = squash(text);
  const missing = expectedSnippets(doc)
    .filter((s) => {
      const needle = squash(s.text);
      // Long bullets: check head and tail to tolerate hyphenation differences mid-text.
      if (needle.length > 80) return !(hay.includes(needle.slice(0, 40)) && hay.includes(needle.slice(-40)));
      return !hay.includes(needle);
    })
    .map((s) => s.label);
  return { missing, textLength: text.length };
}

/** The plain text a parser gets from a PDF (what an applicant-tracking system reads). */
export async function extractPdfText(buf: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  return String(text);
}

export async function verifyPdf(buf: Buffer, doc: ResumeDoc): Promise<ExportCheck> {
  const warnings: string[] = [];
  try {
    if (buf.subarray(0, 5).toString() !== "%PDF-") return { ok: false, missing: ["PDF header"], warnings: ["Not a PDF file."], textLength: 0 };
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    const r = check(String(text), doc);
    if (totalPages > 2) warnings.push(`PDF is ${totalPages} pages (target: 2). Consider rejecting a reorder or shortening an edited bullet.`);
    if (r.textLength < 500) warnings.push("Very little selectable text was found.");
    return { ok: r.missing.length === 0 && r.textLength >= 500, pageCount: totalPages, missing: r.missing, warnings, textLength: r.textLength };
  } catch (e) {
    return { ok: false, missing: [], warnings: [`PDF could not be reopened: ${(e as Error).message}`], textLength: 0 };
  }
}

export async function verifyDocx(buf: Buffer, doc: ResumeDoc): Promise<ExportCheck> {
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("word/document.xml")?.async("string");
    if (!xml) return { ok: false, missing: ["word/document.xml"], warnings: ["DOCX is malformed."], textLength: 0 };
    const text = xml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
    const r = check(text, doc);
    return { ok: r.missing.length === 0, missing: r.missing, warnings: [], textLength: r.textLength };
  } catch (e) {
    return { ok: false, missing: [], warnings: [`DOCX could not be reopened: ${(e as Error).message}`], textLength: 0 };
  }
}
