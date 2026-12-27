import { describe, expect, it } from "vitest";
import { groupRepeats, hideRepeats, repeatNote } from "@/lib/jobs/repeats";
import { activeFilters, jobsHref, type SearchParams } from "@/lib/jobs/active-filters";
import { parseFilters } from "@/lib/jobs/filter";

const post = (id: string, o: { title?: string; companyName?: string; location?: string; application?: { status: string; appliedAt?: Date | null; flagged?: boolean; notes?: string } | null } = {}) =>
  ({ id, title: "Senior Product Designer", companyName: "Clover", location: "Austin, TX", application: null, ...o });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("the same job shows once", () => {
  it("keeps the first post in the order given, and says how many hide behind it", () => {
    const g = groupRepeats([post("a"), post("x", { title: "UX Designer" }), post("b", { location: "Chicago, IL" }), post("c", { title: " senior  product DESIGNER " })]);
    expect(ids(g.map((x) => x.job))).toEqual(["a", "x"]);
    expect(ids(g[0].repeats)).toEqual(["b", "c"]);
    expect(g[1].repeats).toEqual([]);
  });
  it("doesn't mix up companies or titles", () => {
    expect(hideRepeats([post("a"), post("b", { companyName: "Other" }), post("c", { title: "Staff Product Designer" })])).toHaveLength(3);
  });
  it("never hides a post with an application, and shows it instead of an untracked one", () => {
    expect(ids(hideRepeats([post("a"), post("b", { application: { status: "Applied" } }), post("c")]))).toEqual(["b"]);
    expect(ids(hideRepeats([post("a", { application: { status: "Applied" } }), post("b"), post("c", { application: { status: "Rejected" } })]))).toEqual(["a", "c"]);
  });
  it("treats a bare Discovered record as untracked, but not one with a note, flag or date", () => {
    const d = (o = {}) => ({ status: "Discovered", appliedAt: null, flagged: false, notes: "", ...o });
    expect(ids(hideRepeats([post("a", { application: d() }), post("b", { application: d() })]))).toEqual(["a"]);
    for (const o of [{ notes: "Ask Sam" }, { flagged: true }, { appliedAt: new Date() }])
      expect(ids(hideRepeats([post("a"), post("b", { application: d(o) })]))).toEqual(["b"]);
  });
  it("names the other places", () => {
    const at = (location: string | null) => ({ location });
    expect(repeatNote(at("Austin, TX"), [])).toBeNull();
    expect(repeatNote(at("Austin, TX"), [at("Chicago, IL"), at("Chicago, IL")])).toBe("Also in Chicago, IL");
    expect(repeatNote(at("Austin, TX"), [at("Chicago, IL"), at("Boston, MA")])).toBe("Also in 2 more places");
    expect(repeatNote(at("Austin, TX"), [at("Austin, TX"), at(null)])).toBe("Posted 3 times");
  });
});

describe("filters that are on", () => {
  const on = (sp: SearchParams, myLevels: string[] = []) => activeFilters(sp, parseFilters(sp), { myLevels, roleName: (id) => `Role ${id}` });
  it("shows nothing when nothing is on, whatever the sort and page", () => {
    expect(on({ sort: "newest", dir: "asc", page: "2", q: "" })).toEqual([]);
  });
  it("each one clears only itself, keeps the sort, and goes back to page 1", () => {
    const a = on({ minScore: "75", remote: "remote", sort: "newest", page: "3" });
    expect(a).toEqual([
      { label: "Remote", href: "/jobs?minScore=75&sort=newest" },
      { label: "Strong matches", href: "/jobs?remote=remote&sort=newest" },
    ]);
  });
  it("has a chip for every filter the address can hold", () => {
    const sp = { q: "a", company: "b", family: "c", seniority: "senior", location: "d", remote: "hybrid", minSalary: "100000", hideUnknownSalary: "1", minScore: "60", since: "2026-12-01", status: "Applied", ats: "lever", includeClosed: "1", targetOnly: "0", anyLocation: "1", funding: "recent", known: "1", repeats: "1" };
    const a = on(sp);
    expect(a).toHaveLength(Object.keys(sp).length);
    expect(a.map((x) => x.label)).toContain("Found since Dec 1, 2026");
  });
  it("levels come off one at a time", () => {
    expect(on({ seniority: "senior,staff" }).map((x) => x.href)).toEqual(["/jobs?seniority=staff", "/jobs?seniority=senior"]);
    expect(on({ seniority: "senior" })[0].href).toBe("/jobs");
  });
  it("shows the levels from their profile, and lets them look at every level", () => {
    expect(on({}, ["senior", "principal"])).toEqual([{ label: "Your levels: Senior, Principal", href: "/jobs?seniority=any" }]);
    expect(on({ seniority: "any" }, ["senior"])).toEqual([{ label: "Any level", href: "/jobs" }]);
    expect(on({ seniority: "staff" }, ["senior"])[0].href).toBe("/jobs?seniority=any");
    expect(on({ seniority: "any" })).toEqual([]);
  });
  it("builds links from lists and drops empty values", () => {
    expect(jobsHref({ seniority: ["senior", "staff"], q: "", page: "4" }, { page: "2" })).toBe("/jobs?seniority=senior%2Cstaff&page=2");
  });
});
