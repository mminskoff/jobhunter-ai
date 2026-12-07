import { describe, expect, it } from "vitest";
import { appleHydration, normalizeAppleJob, normalizeEightfoldJob, normalizeWorkdayJob, parseWorkdayBoard } from "@/lib/scout/careers";
import { keepKnownLinks } from "@/lib/prep/interview";

describe("career-site connectors", () => {
  it("parses Workday board IDs and rejects malformed ones", () => {
    expect(parseWorkdayBoard("salesforce/wd12/External_Career_Site")).toMatchObject({ api: "https://salesforce.wd12.myworkdayjobs.com/wday/cxs/salesforce/External_Career_Site" });
    expect(parseWorkdayBoard("salesforce")).toBeNull();
    expect(parseWorkdayBoard("salesforce/x12/site")).toBeNull();
  });

  it("normalizes a Workday posting", () => {
    const j = normalizeWorkdayJob({
      title: "Senior Product Designer", jobReqId: "JR1", location: "New York", additionalLocations: ["Remote - USA"],
      externalUrl: "https://acme.wd1.myworkdayjobs.com/x/job/NY/Senior_JR1",
      jobDescription: "<p>Design systems work. The base pay range is $150,000 - $200,000 per year.</p>",
    }, "Acme", "acme/wd1/x");
    expect(j).toMatchObject({ atsProvider: "workday", providerJobId: "acme:JR1", location: "New York; Remote - USA", salaryMin: 150000, salaryMax: 200000 });
    expect(j.applyUrl).toContain("myworkdayjobs.com");
  });

  it("normalizes an Eightfold (Netflix) position", () => {
    const j = normalizeEightfoldJob({ id: 7, name: "Senior Product Designer", locations: ["Remote, United States"], work_location_option: "remote_local", job_description: "<p>Hi</p>", canonicalPositionUrl: "https://explore.jobs.netflix.net/careers/job/7" }, "Netflix", "explore.jobs.netflix.net");
    expect(j).toMatchObject({ atsProvider: "eightfold", providerJobId: "explore.jobs.netflix.net:7", remoteType: "remote", applyUrl: "https://explore.jobs.netflix.net/careers/job/7" });
  });

  it("reads Apple's embedded page data and builds the job", () => {
    const data = { loaderData: { search: { searchResults: [{ id: "1" }], totalRecords: 1 } } };
    const html = `<script>window.__staticRouterHydrationData = JSON.parse(${JSON.stringify(JSON.stringify(data))});</script>`;
    expect(appleHydration(html)).toEqual(data);
    const j = normalizeAppleJob({ postingTitle: "Product Designer", positionId: "200", reqId: "200-1", transformedPostingTitle: "product-designer", jobSummary: "Design Apple Ads.", minimumQualifications: "5+ years", locations: [{ name: "Cupertino", countryName: "United States of America" }] });
    expect(j).toMatchObject({ atsProvider: "apple", providerJobId: "200", location: "Cupertino, United States of America", applyUrl: "https://jobs.apple.com/en-us/details/200-1/product-designer" });
    expect(j.description).toMatch(/Minimum Qualifications\n5\+ years/);
  });
});

describe("interview prep links", () => {
  it("keeps only URLs the web search actually returned", () => {
    const sources = [{ title: "Glassdoor", url: "https://glassdoor.com/a" }, { title: "Blog", url: "https://blog.example.com/b" }];
    expect(keepKnownLinks(["https://glassdoor.com/a", "https://made-up.example.com/x", "https://glassdoor.com/a"], sources)).toEqual([sources[0]]);
  });
});
