import { describe, expect, it } from "vitest";
import { classifyField } from "@/lib/apps/fill-dom";
import { applicationUrl, splitName } from "@/lib/apps/apply";

const f = (descriptor: string, type = "text", tag = "input") => classifyField({ descriptor: descriptor.toLowerCase(), type, tag });

describe("application pre-fill: which field gets which value", () => {
  it.each([
    ["First Name* | first_name", "firstName"],
    ["Last Name* | last_name", "lastName"],
    ["Full name✱ | name", "fullName"],
    ["Name* | _systemfield_name", "fullName"],
    ["Email* | email", "email"],
    ["Phone | phone", "phone"],
    ["LinkedIn Profile | question_1", "linkedin"],
    ["Please provide a link to your portfolio.", "website"],
    ["Portfolio URL | urls[Portfolio]", "website"],
    ["Current company | org", "currentCompany"],
    ["Location (City)*", "location"],
    // Seen on a live Ashby form (Harvey), Dec 2026.
    ["Legal First and Last Name | _systemfield_name", "fullName"],
    ["Current or most recent employer | 3f87d040", "currentCompany"],
  ])("%s → %s", (d, key) => expect(f(d)).toBe(key));

  it.each([
    ["Preferred First Name"],
    ["Preferred Name"],
    ["Company name"],
    ["Reference's first name"],
    ["Please provide a password for your portfolio, if applicable."],
    ["Why do you want to work here?"],
  ])("%s → not filled", (d) => expect(["firstName", "lastName", "fullName", "website", "email"]).not.toContain(f(d)));

  it.each([
    ["Are you legally authorized to work in the United States?"],
    ["Will you now or in the future require visa sponsorship?"],
    ["Desired salary"],
    ["Gender"],
    ["Veteran Status"],
    ["What is your current age?"],
    ["Referrer's email"],
  ])("%s → sensitive, left for you", (d) => expect(f(d)).toBe("sensitive"));

  it("confirmation email boxes are left alone", () => expect(f("Confirm email", "email")).toBeNull());
  it("resume vs cover letter uploads", () => {
    expect(f("Resume/CV* | resume", "file")).toBe("resume");
    expect(f("Cover Letter | cover_letter", "file")).toBe("coverLetter");
  });
  it("selects and radios are never filled", () => expect(f("Country", "select", "select")).toBeNull());
});

describe("application URL", () => {
  it("uses the hosted Greenhouse form, not the company's wrapper page", () =>
    expect(applicationUrl({ atsProvider: "greenhouse", providerJobId: "8380138", applyUrl: "https://oscarhealth.com/careers/jobs?gh_jid=8380138", sourceUrl: null, company: { atsBoardId: "oscar" } }))
      .toBe("https://job-boards.greenhouse.io/oscar/jobs/8380138"));
  it("goes straight to Lever's /apply and Ashby's /application", () => {
    expect(applicationUrl({ atsProvider: "lever", providerJobId: "x", applyUrl: "https://jobs.lever.co/acme/x", sourceUrl: null, company: null })).toBe("https://jobs.lever.co/acme/x/apply");
    expect(applicationUrl({ atsProvider: "ashby", providerJobId: "x", applyUrl: "https://jobs.ashbyhq.com/acme/x", sourceUrl: null, company: null })).toBe("https://jobs.ashbyhq.com/acme/x/application");
  });
  it("splits names", () => expect(splitName("Mary Jane Smith")).toEqual({ firstName: "Mary Jane", lastName: "Smith" }));
});
