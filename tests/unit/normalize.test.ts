import { describe, expect, it } from "vitest";
import { normalizeAshbyJob, normalizeGreenhouseJob, normalizeLeverJob } from "@/lib/scout/normalize";
import { fixture } from "../helpers";

describe("Greenhouse normalization", () => {
  const data = fixture("greenhouse-figma.json");
  const j = normalizeGreenhouseJob(data.jobs[0], "Figma", [{ min_cents: 12700000, max_cents: 26900000, currency_type: "USD" }]);
  it("maps identity and URLs", () => {
    expect(j.atsProvider).toBe("greenhouse");
    expect(j.providerJobId).toBe(String(data.jobs[0].id));
    expect(j.sourceUrl).toBe(data.jobs[0].absolute_url);
    expect(j.title).toBe(data.jobs[0].title);
  });
  it("decodes escaped HTML into a full plain-text description", () => {
    expect(j.description.length).toBeGreaterThan(500);
    expect(j.description).not.toMatch(/&lt;|<p>|<li>/);
  });
  it("uses pay transparency ranges", () => {
    expect(j.salaryMin).toBe(127000);
    expect(j.salaryMax).toBe(269000);
    expect(j.currency).toBe("USD");
    expect(j.payPeriod).toBe("year");
  });
  it("keeps the raw source", () => expect(j.rawSource).toBeTruthy());
});

describe("Lever normalization", () => {
  const data = fixture("lever-spotify.json");
  const j = normalizeLeverJob(data[0], "Spotify");
  it("maps fields", () => {
    expect(j.atsProvider).toBe("lever");
    expect(j.providerJobId).toBe(data[0].id);
    expect(j.title).toBe(data[0].text);
    expect(j.location).toBe(data[0].categories.location);
    expect(j.sourceUrl).toBe(data[0].hostedUrl);
    expect(j.remoteType).toBe("hybrid");
  });
  it("includes list sections in the description and extracts bullets", () => {
    expect(j.description).toContain(data[0].lists[0].text);
    expect(j.responsibilities.length + j.requirements.length).toBeGreaterThan(0);
  });
  it("reads salaryRange when present", () => {
    const k = normalizeLeverJob({ ...data[0], salaryRange: { min: 150000, max: 200000, currency: "USD", interval: "per-year-salary" } }, "Spotify");
    expect([k.salaryMin, k.salaryMax, k.payPeriod]).toEqual([150000, 200000, "year"]);
  });
});

describe("Ashby normalization", () => {
  const data = fixture("ashby-linear.json");
  const j = normalizeAshbyJob(data.jobs[0], "Linear");
  it("maps fields, compensation and remote", () => {
    expect(j.atsProvider).toBe("ashby");
    expect(j.title).toBe("Senior / Staff Product Designer");
    expect(j.salaryMin).toBe(220000);
    expect(j.salaryMax).toBe(268250);
    expect(j.remoteType).toBe("remote");
    expect(j.sourceUrl).toBe(data.jobs[0].jobUrl);
    expect(j.description.length).toBeGreaterThan(500);
  });
});

describe("local dates", () => {
  it("round-trips a date-input value without shifting a day", async () => {
    const { localDate, parseLocalDate } = await import("@/lib/text");
    for (const s of ["2026-12-06", "2026-01-01", "2026-03-08"]) expect(localDate(parseLocalDate(s))).toBe(s);
    const late = new Date(2026, 11, 6, 23, 30); // 11:30pm local is already Dec 7 in UTC for US zones
    expect(localDate(late)).toBe("2026-12-06");
  });
});
