import { describe, expect, it } from "vitest";
import { renderPdf } from "@/lib/export/pdf";
import { renderDocx } from "@/lib/export/docx";
import { verifyDocx, verifyPdf } from "@/lib/export/verify";
import { profileToDoc } from "@/lib/profile/store";
import { exportFilename } from "@/lib/orchestrator";
import { resumeProfile } from "../helpers";

const doc = profileToDoc(resumeProfile());

describe("export validation", () => {
  it("renders a 2-page PDF with selectable text containing every fact", async () => {
    const buf = await renderPdf(doc);
    const r = await verifyPdf(buf, doc);
    expect(r.missing).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.pageCount).toBe(2);
  });
  it("renders a DOCX containing every fact", async () => {
    const buf = await renderDocx(doc);
    expect(buf.subarray(0, 2).toString()).toBe("PK");
    const r = await verifyDocx(buf, doc);
    expect(r.missing).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("detects missing content and malformed files", async () => {
    const pdf = await renderPdf(doc);
    const altered = structuredClone(doc);
    altered.employers[0].roles[0].bullets[0].text = "A bullet that was never rendered into the file at all, which validation must catch.";
    expect((await verifyPdf(pdf, altered)).missing).toContain("AB-1");
    expect((await verifyPdf(Buffer.from("not a pdf"), doc)).ok).toBe(false);
    expect((await verifyDocx(Buffer.from("nope"), doc)).ok).toBe(false);
  });
  it("uses the required filename format", () => {
    expect(exportFilename(doc, "Figma", "Senior Product Designer, Design Systems", "pdf")).toBe("Michael_Minskoff_Figma_Senior_Product_Designer_Resume.pdf");
    expect(exportFilename(doc, "The New York Times", "Staff UX Designer (Remote)", "docx")).toBe("Michael_Minskoff_The_New_York_Times_Staff_UX_Designer_Resume.docx");
  });
});
