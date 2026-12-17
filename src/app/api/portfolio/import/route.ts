import { handle, ok } from "@/lib/api";
import { importPortfolio } from "@/lib/portfolio/import";

/** Reads the case studies on the portfolio site from your resume (free: plain page fetches). */
export const POST = handle(async () => {
  const r = await importPortfolio();
  return ok({ ...r, message: `Imported ${r.imported} case studies from ${r.site.replace(/^https?:\/\//, "")}.` });
});
