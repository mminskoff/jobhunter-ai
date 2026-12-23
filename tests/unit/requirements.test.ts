import { describe, expect, it } from "vitest";
import { scoreJob } from "@/lib/match/score";
import { settingsFromOnboarding } from "@/lib/profiles/create";
import { limitsHit } from "@/lib/profiles/limits";
import { payProblem, payText } from "@/lib/profiles/pay";
import { cleanSearch } from "@/lib/profiles/search";

const hit = (text: string, ...limits: string[]) => limitsHit(text, limits).map((l) => l.id);
const settings = (over = {}) => settingsFromOnboarding({ ...cleanSearch({
  near: "Austin, TX", industries: ["design"], roles: ["Product Designer"], workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 0, period: "year" }, ...over,
}), name: "Sam", email: "", phone: "" });
const job = (over = {}) => ({ title: "Product Designer", description: "Design our booking app in Austin with product and engineering. Run research with customers and build prototypes for new features every month. ".repeat(3), location: "Austin, TX", remoteType: "onsite", ...over });
const score = (j: object, s: object) => scoreJob(job(j) as never, null, settings(s));

describe("requirements that don't work for someone", () => {
  it.each([
    ["degree", "Bachelor's degree required."], ["degree", "BA/BS in Design"], ["clearance", "Active Secret clearance needed"], ["travel", "Requires up to 50% travel"], ["nights", "Must work nights and weekends"],
    ["nights", "This is a night shift role"], ["lifting", "Able to lift up to 50 lbs"], ["license", "Valid driver's license"], ["sponsorship", "We are unable to sponsor visas at this time."],
  ])("finds %s in: %s", (id, text) => expect(hit(text, id)).toEqual([id]));
  it.each([
    ["degree", "Bachelor's degree or equivalent experience"], ["degree", "Degree preferred"], ["travel", "Work on our travel app"], ["travel", "Less than 10% travel"], ["nights", "Enjoy your weekends"],
    ["lifting", "Lift the team up"], ["sponsorship", "We sponsor visas"], ["clearance", "Clearance sale planning"],
  ])("leaves %s alone in: %s", (id, text) => expect(hit(text, id)).toEqual([]));
  it("only counts the ones they picked", () => expect(hit("Bachelor's degree required.", "travel")).toEqual([]));
  it("ranks those jobs lower and says why", () => {
    const d = job().description + " Bachelor's degree required.";
    expect(score({ description: d }, {}).score).toBeGreaterThan(75);
    const r = score({ description: d }, { limits: ["degree"] });
    expect(r.score).toBe(45);
    expect(r.explanation).toContain("asks for a college degree");
  });
});

describe("years of experience", () => {
  const asks = (n: number) => ({ description: `${job().description} ${n}+ years of experience.` });
  it("ranks a likely step down lower, but not a senior title", () => {
    expect(score(asks(2), { years: 12 }).score).toBe(55);
    expect(score({ ...asks(5), title: "Senior Product Designer" }, { years: 12 }).score).toBeGreaterThan(75);
    expect(score(asks(8), { years: 12 }).score).toBeGreaterThan(75);
    expect(score(asks(2), { years: 3 }).score).toBeGreaterThan(75);
  });
  it("ranks jobs asking for far more lower", () => expect(score(asks(15), { years: 3 }).score).toBeLessThan(score(asks(3), { years: 3 }).score));
});

describe("pay range", () => {
  const pays = (max: number) => ({ salaryMin: max - 10000, salaryMax: max, payPeriod: "year" });
  it("ranks pay nearer the top of the range higher", () => {
    const s = { pay: { min: 100000, max: 150000, period: "year" } };
    const at = (n: number) => score(pays(n), s).components.find((c) => c.key === "compensation")!.score!;
    expect(at(160000)).toBe(100);
    expect(at(140000)).toBeGreaterThan(at(110000));
    expect(at(110000)).toBeGreaterThan(at(80000));
  });
  it("reads well and catches a backwards range", () => {
    expect(payText({ min: 25, max: 35, period: "hour" })).toBe("$25–$35 an hour");
    expect(payText({ min: 60000, period: "year" })).toBe("$60,000 a year or more");
    expect(payProblem({ min: 90, max: 50, period: "hour" })).toBeTruthy();
    expect(payProblem({ min: 90, max: 0, period: "hour" })).toBeUndefined();
  });
});
