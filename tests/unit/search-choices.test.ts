import { describe, expect, it } from "vitest";
import { buildJobWhere, parseFilters, withMyLevels } from "@/lib/jobs/filter";
import { settingsFromOnboarding } from "@/lib/profiles/create";
import { applySearch, cleanSearch, searchProblem, searchSummary } from "@/lib/profiles/search";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const choices = cleanSearch({
  near: "Austin, TX", industry: "automotive", industries: ["automotive"], roles: ["Automotive Technician", "Diesel Mechanic"], specifics: ["Own tools"], avoid: ["Night shift"],
  workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 25, period: "hour" },
});
const saved = settingsFromOnboarding({ ...choices, name: "Sam", email: "", phone: "" });

describe("changing what you're looking for", () => {
  it("saves the new answers", () => {
    const s = applySearch(saved, { ...choices, roles: ["Service Advisor"], near: "Denver, CO", workTypes: ["remote"], pay: { min: 60000, period: "year" }, avoid: [] });
    expect(s.track.roles).toEqual(["Service Advisor"]);
    expect(s.roles.families.map((f) => f.label)).toEqual(["Service Advisor"]);
    expect(s.location).toMatchObject({ homeState: "CO", preferredPlaces: ["Denver"], acceptUsRemote: true });
    expect(s.compensation.floor).toBe(60000);
    expect(s.roles.excludeTerms).toEqual([]);
  });
  it("keeps what was fine-tuned in Settings", () => {
    const tuned = structuredClone(saved);
    tuned.weights.skills = 50;
    tuned.roles.families[1].terms = ["diesel mechanic", "truck mechanic"];
    tuned.location.preferredPlaces = ["Austin", "Round Rock"];
    tuned.compensation.floor = 70000;
    tuned.applicant.location = "Round Rock, TX";
    const s = applySearch(tuned, { ...choices, roles: ["Diesel Mechanic"] });
    expect(s.weights.skills).toBe(50);
    expect(s.roles.families).toEqual([{ id: "role-1", label: "Diesel Mechanic", terms: ["diesel mechanic", "truck mechanic"] }]);
    expect(s.location.preferredPlaces).toEqual(["Austin", "Round Rock"]);
    expect(s.compensation.floor).toBe(70000);
    expect(s.applicant.location).toBe("Round Rock, TX");
  });
  it("says what's missing and ignores made-up answers", () => {
    expect(searchProblem(choices)).toBeUndefined();
    expect(searchProblem({ ...choices, roles: [] })).toMatch(/role/);
    expect(searchProblem({ ...choices, roles: ["a", "b", "c", "d", "e", "f"] })).toMatch(/up to 5/);
    expect(cleanSearch({ workTypes: ["moon" as never, "remote"], radiusMiles: 9999 })).toMatchObject({ workTypes: ["remote"], radiusMiles: 100 });
  });
  it("describes the search in one line", () => {
    expect(searchSummary(saved)).toEqual({ roles: "Automotive Technician, Diesel Mechanic", details: "Within 25 miles of Austin, TX · On-site · Full-time · $25 an hour or more" });
    expect(searchSummary(DEFAULT_SETTINGS).roles).toMatch(/and \d+ more|\w/);
  });
  it("saves levels, in order, and shows them", () => {
    const s = applySearch(saved, { ...choices, levels: cleanSearch({ levels: ["principal", "boss", "senior", "unknown"] }).levels });
    expect(s.track.levels).toEqual(["senior", "principal"]);
    expect(searchSummary(s).details).toMatch(/^Senior, Principal · Within/);
  });
});

describe("showing only the levels picked", () => {
  const where = (sp: Record<string, string>, levels?: string[]) => JSON.stringify(buildJobWhere(withMyLevels(parseFilters(sp), levels)));
  it("keeps titles that don't state a level", () => {
    expect(where({}, ["senior", "principal"])).toContain('{"OR":[{"seniority":{"in":["senior","principal","unknown"]}},{"seniority":null}]}');
  });
  it("gives way to a filter, to any level and to tracked jobs", () => {
    expect(where({ seniority: "staff" }, ["senior"])).toContain('{"seniority":{"in":["staff"]}}');
    expect(where({ seniority: "any" }, ["senior"])).not.toContain('"seniority"');
    expect(where({ status: "Applied" }, ["senior"])).not.toContain('"seniority"');
  });
  it("changes nothing when no level was picked", () => {
    expect(where({}, [])).toBe(where({}));
    expect(where({}, undefined)).not.toContain('"seniority"');
  });
});
