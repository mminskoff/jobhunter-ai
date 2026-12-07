import { describe, expect, it } from "vitest";
import { dedupeBatch, dedupeKey } from "@/lib/jobs/store";
import { buildJobWhere, parseFilters } from "@/lib/jobs/filter";
import { canonicalizeUrl } from "@/lib/text";
import type { NormalizedJob } from "@/lib/types";

const job = (o: Partial<NormalizedJob>): NormalizedJob => ({
  companyName: "Co", title: "Senior Product Designer", description: "x", responsibilities: [], requirements: [], preferred: [],
  remoteType: "unknown", atsProvider: "greenhouse", providerJobId: "1", sourceUrl: "https://boards.greenhouse.io/co/jobs/1", ...o,
});

describe("job deduplication", () => {
  it("dedupes by provider + ID and keeps the latest data", () => {
    const out = dedupeBatch([job({ title: "Old" }), job({ title: "New" }), job({ providerJobId: "2", sourceUrl: "https://boards.greenhouse.io/co/jobs/2" })]);
    expect(out).toHaveLength(2);
    expect(out[0].title).toBe("New");
  });
  it("dedupes manual jobs by canonical URL (tracking params, www, trailing slash)", () => {
    const a = job({ atsProvider: "manual", providerJobId: null, sourceUrl: "https://www.example.com/jobs/9/?utm_source=x#top" });
    const b = job({ atsProvider: "manual", providerJobId: null, sourceUrl: "https://example.com/jobs/9" });
    expect(dedupeKey(a)).toBe(dedupeKey(b));
    expect(dedupeBatch([a, b])).toHaveLength(1);
    expect(canonicalizeUrl("https://WWW.Example.com/a/?gh_src=1&id=3")).toBe("https://example.com/a?id=3");
  });
});

describe("search / filter logic", () => {
  it("parses query params", () => {
    const f = parseFilters({ q: "design", seniority: "senior,staff", minSalary: "180000", minScore: "70", remote: "remote", targetOnly: "0" });
    expect(f.seniority).toEqual(["senior", "staff"]);
    expect(f.minSalary).toBe(180000);
    expect(f.targetOnly).toBe(false);
  });
  it("keeps unknown-salary jobs unless asked to hide them", () => {
    const keep = JSON.stringify(buildJobWhere(parseFilters({ minSalary: "200000" })));
    expect(keep).toContain('"salaryMax":null');
    const hide = JSON.stringify(buildJobWhere(parseFilters({ minSalary: "200000", hideUnknownSalary: "1" })));
    expect(hide).not.toContain('"salaryMax":null');
  });
  it("Discovered status includes untracked jobs; closed listings hidden by default", () => {
    const w = JSON.stringify(buildJobWhere(parseFilters({ status: "Discovered" })));
    expect(w).toContain('"application":null');
    expect(w).toContain('"closed"');
    expect(JSON.stringify(buildJobWhere(parseFilters({ includeClosed: "1", targetOnly: "0" })))).toBe("{}");
  });
  it("location accepts several comma-separated places", () => {
    const w = JSON.stringify(buildJobWhere(parseFilters({ location: "New York, NJ" })));
    expect(w).toContain("New York");
    expect(w).toContain("NJ");
  });
});
