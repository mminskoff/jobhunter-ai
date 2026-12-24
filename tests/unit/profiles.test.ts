import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { activeProfileId, isDefaultProfile, otherProfiles } from "@/lib/profiles/registry";
import { schemaStatements, settingsFromOnboarding, splitPlace, type OnboardingInput } from "@/lib/profiles/create";
import { FIELD_GROUPS, INDUSTRIES, OTHER_INDUSTRY, groupFields, industryById, maxRoles, roleFamiliesFor } from "@/lib/profiles/industries";
import { classifyRole } from "@/lib/roles";
import { scoreJob } from "@/lib/match/score";
import { resumeSkillTerms, resumeYears } from "@/lib/match/general";
import { adzunaSearchUrl, normalizeAdzunaJob } from "@/lib/scout/adzuna";
import { foundInResume, toMasterProfile, type ResumeRead } from "@/lib/profile/read-llm";
import { feedOptions } from "@/lib/profiles/track";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const mechanic: OnboardingInput = {
  name: "Sam Ortiz", email: "", phone: "", near: "Austin, Texas", industry: "automotive",
  roles: ["Automotive Technician", "Diesel Mechanic"], specifics: ["ASE certified", "Own tools"], avoid: ["Night shift"],
  workTypes: ["onsite"], schedule: ["full_time"], radiusMiles: 25, pay: { min: 25, period: "hour" },
};

describe("profiles", () => {
  it("tests always use the base database", () => {
    expect(activeProfileId()).toBe("default");
    expect(isDefaultProfile()).toBe(true);
    expect(otherProfiles()).toEqual([]);
  });

  it("schema.sql matches prisma/schema.prisma (run npm run db:schema after schema changes)", () => {
    const fresh = execFileSync("npx", ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { encoding: "utf8" });
    expect(fs.readFileSync(path.join("prisma", "schema.sql"), "utf8").trim()).toBe(fresh.trim());
    const stmts = schemaStatements(fresh);
    expect(stmts.some((s) => s.startsWith('CREATE TABLE "Job"'))).toBe(true);
    expect(stmts.every((s) => !s.includes("--"))).toBe(true);
  }, 30000);

  it("reads a place into city and state", () => {
    expect(splitPlace("Austin, TX")).toEqual({ city: "Austin", state: "TX" });
    expect(splitPlace("Austin, Texas")).toEqual({ city: "Austin", state: "TX" });
    expect(splitPlace("Newark, NJ 07102")).toEqual({ city: "Newark", state: "NJ" });
    expect(splitPlace("78701")).toEqual({ city: "", state: "" });
  });

  it("turns onboarding answers into search settings", () => {
    const s = settingsFromOnboarding(mechanic);
    expect(s.track.kind).toBe("general");
    expect(s.location.preferredPlaces).toEqual(["Austin"]);
    expect(s.location.homeState).toBe("TX");
    expect(s.roles.excludeTerms).toEqual(["night shift"]);
    expect(s.compensation.floor).toBe(25 * 2080);
  });

  it("role presets catch other names for the same job", () => {
    const cfg = { families: roleFamiliesFor("automotive", ["Automotive Technician"]), excludeTerms: ["night shift"] };
    expect(classifyRole("Auto Mechanic - Ford Dealership", cfg)).toBe("role-1");
    expect(classifyRole("Lube Technician", cfg)).toBe("role-1");
    expect(classifyRole("Master Technician (Night Shift)", cfg)).toBeNull();
    expect(classifyRole("Product Designer", cfg)).toBeNull();
    const custom = roleFamiliesFor("other", ["Fleet Maintenance Manager"]);
    expect(custom[0].terms).toEqual(["fleet maintenance manager"]);
    expect(industryById("nope").id).toBe("other");
  });

  it("non-design profiles keep their own titles from feeds and search by role", () => {
    const s = settingsFromOnboarding({ ...mechanic, industry: "tech", roles: ["Software Engineer"] });
    const o = feedOptions(s);
    expect(o.keep?.("Senior Software Engineer, Payments")).toBe(true);
    expect(o.keep?.("Product Designer")).toBe(false);
    expect(o.searches).toEqual(["software engineer"]);
    expect(feedOptions(DEFAULT_SETTINGS)).toEqual({});
  });
});

describe("several fields", () => {
  it("combines roles, synonyms and sources from every field picked", () => {
    const s = settingsFromOnboarding({ ...mechanic, industries: ["automotive", "tech"], roles: ["Automotive Technician", "Software Engineer"] });
    expect(s.track.industries).toEqual(["automotive", "tech"]);
    expect(s.track.industry).toBe("automotive");
    expect(s.roles.families.find((f) => f.label === "Automotive Technician")?.terms).toContain("auto mechanic");
    expect(s.roles.families.find((f) => f.label === "Software Engineer")?.terms.length).toBeGreaterThan(1);
  });

  it("allows more roles across several fields", () => {
    expect(maxRoles(1)).toBe(5);
    expect(maxRoles(2)).toBe(8);
  });

  it("older single-field input still works", () => {
    const s = settingsFromOnboarding({ ...mechanic, industries: undefined });
    expect(s.track.industries).toEqual(["automotive"]);
  });
});

describe("the list of fields", () => {
  it("puts design beside software, under headings in order", () => {
    const groups = groupFields([...INDUSTRIES, OTHER_INDUSTRY]);
    expect(groups.map((g) => g.group)).toEqual([...FIELD_GROUPS, "Anything else"]);
    expect(groups[0].fields.map((f) => f.id)).toEqual(["design", "tech", "product", "data", "it"]);
    expect(groups.every((g) => g.fields.length <= 6)).toBe(true);
  });
  it("lists each field and each role once", () => {
    const roles = INDUSTRIES.flatMap((i) => i.roles.map((r) => r.label));
    expect(new Set(roles).size).toBe(roles.length);
    expect(new Set(INDUSTRIES.map((i) => i.id)).size).toBe(INDUSTRIES.length);
    for (const i of INDUSTRIES) { expect(i.roles.length, i.id).toBeGreaterThanOrEqual(5); expect(i.specifics.length, i.id).toBeGreaterThan(3); }
  });
  it("still knows every field and role people saved before the list was split up", () => {
    for (const id of ["automotive", "trades", "tech", "design", "healthcare", "hospitality", "logistics", "retail", "office", "education"]) expect(industryById(id).id).toBe(id);
    expect(roleFamiliesFor(["tech"], ["Product Manager"])[0].terms).toContain('"product management"');
    expect(roleFamiliesFor(["office"], ["Accountant"])[0].terms).toContain("bookkeeper");
    expect(roleFamiliesFor(["trades"], ["Construction Laborer"])[0].terms).toContain("general laborer");
  });
});

describe("general matcher", () => {
  const s = settingsFromOnboarding(mechanic);
  const base = { location: "Austin, TX", remoteType: "onsite" as const, salaryMin: null, salaryMax: null, payPeriod: null, currency: null };

  it("scores a matching mechanic job high and explains it", () => {
    const r = scoreJob({ ...base, title: "Automotive Technician", description: "Full-time. ASE certified preferred. Must have own tools. 3+ years experience.", salaryMin: 28, salaryMax: 40, payPeriod: "hour" }, null, s);
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.components.find((c) => c.key === "compensation")?.detail).toContain("$40/hr");
    expect(r.matching[0]).toContain("ASE certified");
  });

  it("a related title scores lower, an unrelated one is capped", () => {
    const related = scoreJob({ ...base, title: "Mechanic Helper", description: "Help our mechanics. Full-time." }, null, s);
    const other = scoreJob({ ...base, title: "Barista", description: "Make coffee. Full-time." }, null, s);
    expect(related.components[0].score).toBe(60);
    expect(other.score).toBeLessThanOrEqual(55);
  });

  it("pay below the minimum and far-away jobs rank lower", () => {
    const low = scoreJob({ ...base, title: "Automotive Technician", description: "x".repeat(400), salaryMin: 15, salaryMax: 17, payPeriod: "hour" }, null, s);
    expect(low.components.find((c) => c.key === "compensation")?.score).toBeLessThan(60);
    const far = scoreJob({ ...base, title: "Automotive Technician", description: "x".repeat(400), location: "Denver, CO" }, null, s);
    expect(far.score).toBeLessThanOrEqual(50);
    const adz = scoreJob({ ...base, title: "Automotive Technician", description: "x".repeat(400), location: "Round Rock, Williamson County", source: "adzuna" }, null, s);
    expect(adz.components.find((c) => c.key === "location")?.score).toBe(100);
  });

  it("the design profile still uses the design matcher", () => {
    const r = scoreJob({ ...base, title: "Automotive Technician", description: "Fix cars." }, null, DEFAULT_SETTINGS);
    expect(r.components[0].label).toBe("Role relevance");
    expect(r.score).toBeLessThanOrEqual(55);
  });
});

describe("Adzuna", () => {
  it("builds a search near the person's area, in kilometers", () => {
    const u = new URL(adzunaSearchUrl("Diesel Mechanic", settingsFromOnboarding(mechanic), 2));
    expect(u.pathname).toBe("/v1/api/jobs/us/search/2");
    expect(u.searchParams.get("what")).toBe("Diesel Mechanic");
    expect(u.searchParams.get("where")).toBe("Austin, Texas");
    expect(u.searchParams.get("distance")).toBe("40");
    expect(u.searchParams.get("full_time")).toBe("1");
  });

  it("keeps listed pay but drops Adzuna's estimates", () => {
    const listed = normalizeAdzunaJob({ id: 42, title: "<strong>Diesel</strong> Mechanic", description: "Fix trucks &amp; more", company: { display_name: "Acme Fleet" }, location: { display_name: "Austin, Travis County" }, salary_min: 55000, salary_max: 70000, salary_is_predicted: "0", redirect_url: "https://www.adzuna.com/land/ad/42" });
    expect(listed).toMatchObject({ title: "Diesel Mechanic", description: "Fix trucks & more", companyName: "Acme Fleet", salaryMax: 70000, payPeriod: "year", atsProvider: "adzuna", providerJobId: "42" });
    const guessed = normalizeAdzunaJob({ id: 7, title: "Mechanic", salary_min: 50000, salary_max: 60000, salary_is_predicted: "1" });
    expect(guessed.salaryMax).toBeNull();
    expect(guessed.companyName).toBe("Unknown employer");
  });
});

describe("resume reader", () => {
  const text = `SAM ORTIZ\nAustin, TX · sam@example.com\nEXPERIENCE\nLead Technician — Acme Auto, 2016 – Present\n• Diagnosed and repaired 15+ vehicles a week.\nSKILLS\nDiagnostics, Brakes, Electrical\nASE Certified Master Technician`;
  const read: ResumeRead = {
    name: "Sam Ortiz", headline: "Lead Technician", email: "sam@example.com", phone: "", website: "", location: "Austin, TX", summary: "",
    jobs: [{ company: "Acme Auto", title: "Lead Technician", dates: "2016 – Present", bullets: ["Diagnosed and repaired 15+ vehicles a week.", "Managed a team of 12 technicians."] }],
    skills: [{ label: "", items: ["Diagnostics", "Brakes", "Electrical"] }],
    certifications: ["ASE Certified Master Technician"],
    education: [],
  };

  it("marks lines that aren't in the resume for checking", () => {
    const p = toMasterProfile(read, text, "sam.pdf");
    const bullets = p.employers[0].roles[0].bullets;
    expect(bullets[0].status).toBe("verified");
    expect(bullets[1].status).toBe("unverified");
    expect(p.extractionWarnings).toHaveLength(1);
    expect(p.skills.map((g) => g.label)).toEqual(["Skills", "Certifications"]);
    expect(p.skills.every((g) => g.fact.status === "verified")).toBe(true);
    expect(foundInResume("diagnosed  and repaired 15+ vehicles", text.toLowerCase())).toBe(true);
  });

  it("feeds resume skills and years into matching", () => {
    const p = toMasterProfile(read, text, "sam.pdf");
    expect(resumeSkillTerms(p)).toEqual(["Diagnostics", "Brakes", "Electrical", "ASE Certified Master Technician"]);
    expect(resumeYears(p, new Date("2026-12-19"))).toBe(10);
  });
});
