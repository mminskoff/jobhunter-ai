import { describe, expect, it } from "vitest";
import { classifyField, pickOption, usState, valueFor } from "@/lib/apps/fill-dom";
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
    // Workday My Information step (label | data-automation-id).
    ["Given Name(s)* | legalNameSection_firstName", "firstName"],
    ["Family Name* | legalNameSection_lastName", "lastName"],
    ["Address Line 1* | addressSection_addressLine1", "address"],
    ["City* | addressSection_city", "city"],
    ["Postal Code* | addressSection_postalCode", "postalCode"],
    ["Email Address* | email", "email"],
    ["Phone Number* | phone-number", "phone"],
    ["City, State", "location"],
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

describe("Workday helpers", () => {
  it("reads the state from your location", () => {
    expect(usState("Montclair, NJ")).toEqual({ abbr: "NJ", name: "New Jersey" });
    expect(usState("Brooklyn, New York")).toEqual({ abbr: "NY", name: "New York" });
    expect(usState("Remote")).toBeNull();
  });
  it("splits city from location", () => {
    const a = { firstName: "T", lastName: "P", email: "", phone: "", location: "Montclair, NJ" };
    expect(valueFor(a, "city")).toBe("Montclair");
    expect(valueFor(a, "state")).toBe("NJ");
  });
  it("prefers 'not a protected veteran' over 'not a veteran' when both are offered", () => {
    expect(pickOption("veteran", "not", ["I am not a veteran", "I am not a protected veteran"])).toBe(1);
    expect(pickOption("veteran", "not", ["I am not a protected veteran", "I don't wish to answer"])).toBe(0);
  });
  it("never treats an email address or second address line as your street address", () => {
    expect(classifyField({ descriptor: "email address", type: "text", tag: "input" })).toBe("email");
    expect(classifyField({ descriptor: "address line 2 | addresssection_addressline2", type: "text", tag: "input" })).toBeNull();
  });
});

describe("work history for Workday, straight from the resume", () => {
  it("lists every role newest first, names the team, strips bold markup, and carries no dates", async () => {
    const { workHistory } = await import("@/lib/apps/apply");
    const fact = (text: string) => ({ id: text.slice(0, 4), text, sourceRef: "test", status: "verified" as const });
    const profile = {
      employers: [{ id: "e", name: "Amazon", dates: "2017 – 2026", roles: [
        { id: "r1", unit: "Amazon Business", title: "Senior Product Designer", bullets: [fact("Led **8 behaviors** for agents."), fact("Built a system.")] },
        { id: "r2", unit: "Woot", title: "UX Designer", bullets: [fact("Lifted clicks 59%.")] },
      ] }],
      earlier: [{ id: "x", company: "Amplify", title: "UX Designer", dates: "2016", fact: fact("Owned a learning game.") }],
    } as unknown as Parameters<typeof workHistory>[0];
    expect(workHistory(profile)).toEqual([
      { title: "Senior Product Designer", company: "Amazon Business", description: "• Led 8 behaviors for agents.\n• Built a system." },
      { title: "UX Designer", company: "Amazon – Woot", description: "• Lifted clicks 59%." },
      { title: "UX Designer", company: "Amplify", description: "Owned a learning game." },
    ]);
  });
});
