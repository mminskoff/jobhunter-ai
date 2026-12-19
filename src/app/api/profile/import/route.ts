import fs from "node:fs";
import path from "node:path";
import { handle, ok } from "@/lib/api";
import { findResumePdf, importResume, STORAGE_DIR } from "@/lib/profile/store";
import { rescoreAll } from "@/lib/jobs/store";

/**
 * POST multipart { file, overwrite } — or JSON { useProjectResume: true, overwrite }.
 * The uploaded/original file is copied into storage/ and never modified.
 */
export const POST = handle(async (req: Request) => {
  let filePath: string | null = null;
  let overwrite = false;
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    overwrite = form.get("overwrite") === "true";
    if (!(file instanceof File)) throw new Error("No file uploaded.");
    if (!/\.(pdf|docx)$/i.test(file.name)) throw new Error("Upload a PDF or DOCX resume.");
    const dir = path.join(STORAGE_DIR, "uploads");
    fs.mkdirSync(dir, { recursive: true });
    filePath = path.join(dir, path.basename(file.name));
    fs.writeFileSync(filePath, Buffer.from(await file.arrayBuffer()));
  } else {
    const b = (await req.json().catch(() => ({}))) as { overwrite?: boolean };
    overwrite = Boolean(b.overwrite);
    filePath = await findResumePdf();
    if (!filePath) throw new Error("No resume PDF/DOCX found in the project folder.");
  }
  const { profile, replaced } = await importResume(filePath, { overwrite });
  await rescoreAll();
  return ok({
    replaced,
    bullets: profile.employers.flatMap((e) => e.roles.flatMap((r) => r.bullets)).length,
    warnings: profile.extractionWarnings,
  });
});
