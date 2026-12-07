import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCompanyCsv } from "@/lib/companies/csv";

const H = "name,website,careersUrl,tier,atsProvider,atsBoardId,notes";

describe("company CSV import", () => {
  it("validates rows and flags problems", () => {
    const p = parseCompanyCsv([H, "Good,https://good.com,,1,greenhouse,good,", "NoBoard,https://x.com,,2,lever,,", "BadUrl,notaurl,,1,unknown,,", ",https://y.com,,1,unknown,,"].join("\n"));
    expect(p.counts.create).toBe(1);
    expect(p.counts.invalid).toBe(3);
    expect(p.rows.find((r) => r.data?.name === "NoBoard")?.errors[0]).toMatch(/atsBoardId is required/);
  });
  it("dedupes within the file and against existing companies", () => {
    const p = parseCompanyCsv([H, "Figma,https://figma.com,,1,greenhouse,figma,", "figma,https://figma.com,,1,greenhouse,figma,", "New,https://new.com,,3,unsupported,,"].join("\n"), ["Figma"]);
    expect(p.rows.map((r) => r.action)).toEqual(["update", "duplicate-in-file", "create"]);
  });
  it("reports missing required columns", () => {
    expect(parseCompanyCsv("company,website\nA,https://a.com").missingColumns).toEqual(["name"]);
  });
  it("rejects unknown ATS providers and bad board IDs", () => {
    const p = parseCompanyCsv([H, "A,https://a.com,,1,workday,,", "B,https://b.com,,1,greenhouse,bad id!,"].join("\n"));
    expect(p.counts.invalid).toBe(2);
  });
  it("the shipped seed has 150+ valid companies and never marks feeds verified", () => {
    const text = fs.readFileSync("data/companies.csv", "utf8");
    const p = parseCompanyCsv(text);
    expect(p.counts.invalid).toBe(0);
    expect(p.counts.create).toBeGreaterThanOrEqual(150);
    expect(text).not.toMatch(/,verified,/);
  });
});
