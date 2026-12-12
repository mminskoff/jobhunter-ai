import { describe, expect, it } from "vitest";
import { detectFunding } from "@/lib/companies/funding";
import { companyKey, parseConnectionsCsv, referralMessage } from "@/lib/companies/connections";
import { buildJobWhere, parseFilters } from "@/lib/jobs/filter";

const Y = 2026;

describe("funding from job postings", () => {
  it("flags a dated round as recent and keeps the sentence", () => {
    const f = detectFunding("About us\nIn October 2026 we raised a $750M Series D led by Accel at a $15.75B valuation. We build compute.", Y)!;
    expect(f).toMatchObject({ status: "recent", stage: "Series D", amount: "$750M", year: 2026 });
    expect(f.quote).toBe("In October 2026 we raised a $750M Series D led by Accel at a $15.75B valuation.");
  });
  it("treats undated or older funding as venture-backed", () => {
    expect(detectFunding("We're a Series D company with $325M+ in funding (a16z, Accel, Spark Capital, etc.), looking for people.", Y)).toMatchObject({ status: "backed", stage: "Series D", year: null });
    expect(detectFunding("In August 2023, we announced a $50M Series B funding round, led by Sequoia Capital.", Y)).toMatchObject({ status: "backed", year: 2023 });
    expect(detectFunding("We're proud to be backed by world-class investors, including a16z and Accel.", Y)).toMatchObject({ status: "backed", stage: null });
  });
  it("ignores a founding year", () => {
    expect(detectFunding("Founded in 2020, WRITER is backed by investors including Insight Partners and ICONIQ.", Y)).toMatchObject({ status: "backed", year: null });
  });
  it("doesn't flag look-alikes", () => {
    expect(detectFunding("• 6+ years of recruiting experience in high-growth or venture-backed tech companies.", Y)).toBeNull();
    expect(detectFunding("Build accessible components by default, backed by automated coverage.", Y)).toBeNull();
    expect(detectFunding("We're happy to walk you through different valuation scenarios at the offer stage.", Y)).toBeNull();
    expect(detectFunding("Our matching gift program and 401(k) funding.", Y)).toBeNull();
  });
  it("skips public companies but not ones with Fortune 500 customers", () => {
    expect(detectFunding("Acme (NASDAQ: ACME) recently raised $50M in financing.", Y)).toBeNull();
    expect(detectFunding("Trusted by Fortune 500 companies. We recently raised a $40M Series B.", Y)).toMatchObject({ status: "recent", stage: "Series B" });
  });
});

describe("LinkedIn connections", () => {
  const csv = [
    "Notes:",
    '"When exporting your connection data, you may notice that some of the email addresses are missing."',
    "",
    "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
    "Ada,Lovelace,https://www.linkedin.com/in/ada,,\"Stripe, Inc.\",Design Lead,07 Dec 2026",
    "Grace,Hopper,https://www.linkedin.com/in/grace,,,Retired,01 Jan 2020",
  ].join("\n");
  it("reads LinkedIn's export, skipping people with no company", () => {
    const r = parseConnectionsCsv(csv);
    expect(r.error).toBeUndefined();
    expect(r.rows).toEqual([{ firstName: "Ada", lastName: "Lovelace", url: "https://www.linkedin.com/in/ada", email: null, company: "Stripe, Inc.", position: "Design Lead", connectedOn: "07 Dec 2026" }]);
    expect(r.skipped).toBe(1);
  });
  it("rejects other files", () => {
    expect(parseConnectionsCsv("name,website\nAcme,acme.com").error).toMatch(/Connections\.csv/);
  });
  it("matches company names loosely but not different companies", () => {
    expect(companyKey("Stripe, Inc.")).toBe(companyKey("Stripe"));
    expect(companyKey("The New York Times Company")).toBe(companyKey("New York Times"));
    expect(companyKey("Scale AI")).toBe(companyKey("Scale AI, Inc."));
    expect(companyKey("Google DeepMind")).not.toBe(companyKey("Google"));
  });
  it("drafts a referral ask you send yourself", () => {
    const m = referralMessage({ firstName: "Ada" }, { title: "Staff Product Designer", companyName: "Stripe", url: "https://x.test/job" }, "It fits my work.");
    expect(m).toContain("Hi Ada");
    expect(m).toContain("Staff Product Designer role at Stripe (https://x.test/job). It fits my work.");
  });
});

describe("job filters", () => {
  it("filters by funding and by people you know", () => {
    const lists = { recentlyFunded: ["Modal"], funded: ["Modal", "Headway"], known: ["Stripe"] };
    expect(JSON.stringify(buildJobWhere(parseFilters({ funding: "recent" }), lists))).toContain('{"companyName":{"in":["Modal"]}}');
    expect(JSON.stringify(buildJobWhere(parseFilters({ funding: "any" }), lists))).toContain('["Modal","Headway"]');
    expect(JSON.stringify(buildJobWhere(parseFilters({ known: "1" }), lists))).toContain('["Stripe"]');
    expect(JSON.stringify(buildJobWhere(parseFilters({}), lists))).not.toContain("companyName");
  });
});
