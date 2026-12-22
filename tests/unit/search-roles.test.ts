import { describe, expect, it } from "vitest";
import { cleanRole } from "@/lib/profiles/roles";
import { roleFamiliesFor, titleForm } from "@/lib/profiles/industries";
import { classifyRole } from "@/lib/roles";
import { milesAway } from "@/lib/geo";

describe("typed roles", () => {
  it("fixes misspellings and uses the built-in role", () => {
    expect(cleanRole("Program managment")).toBe("Program Manager");
    expect(cleanRole("program management")).toBe("Program Manager");
    expect(cleanRole("Electrican")).toBe("Electrician");
  });
  it("leaves roles it doesn't know alone", () => {
    for (const r of ["Fleet Maintenance Manager", "Dog Groomer", "Florist", "Professor", "Counselor", "Librarian", "Paralegal", "Trainer", "Baker", "Nursing", "Photographer", "Translator", "Veterinarian", "Dental Hygienist", "Esthetician", "Underwriter", "Contractor", "Conductor", "Controller", "Merchandiser", "Optometrist", "Marketing Manager", "Mechanical Drafter", "Electrical Inspector", "Technical Writer", "Accounts Manager", "Operational Lead", "Assistance Coordinator"]) expect(cleanRole(r)).toBe(r);
  });
  it("searches and matches by job title", () => {
    expect(titleForm("Nursing")).toBe("nurse");
    const cfg = { families: roleFamiliesFor("other", ["Program Manager"]), excludeTerms: [] };
    for (const t of ["Senior Technical Program Manager", "Director, Program Management", "Program Manager II"]) expect(classifyRole(t, cfg)).toBe("role-1");
    for (const t of ["Product Designer", "Engineering Manager, Access Programs", "Product Manager, Loyalty Program"]) expect(classifyRole(t, cfg)).toBeNull();
    expect(classifyRole("Program Managers, Trust & Safety", cfg)).toBe("role-1");
  });
});

describe("distance from a ZIP", () => {
  it("places cities in a posting", () => {
    expect(milesAway("07936", "Newark, NJ")).toBeLessThan(15);
    expect(milesAway("07936", "San Francisco, CA; New York, NY")).toBeLessThan(26);
    expect(milesAway("07936", "New York City")).toBeLessThan(26);
    expect(milesAway("07936", "Hybrid - San Francisco, NYC, Austin")).toBeLessThan(26);
    expect(milesAway("07936", "Auckland, New Zealand")).toBeNull();
    expect(milesAway("07936", "New York, New York, United States")).toBeLessThan(26);
    expect(milesAway("07936", "US, NJ, Newark")).toBeLessThan(15);
    expect(milesAway("07936", "San Francisco, CA")).toBeGreaterThan(2000);
    expect(milesAway("07936", "United States")).toBeNull();
    expect(milesAway("Austin, TX", "Round Rock, TX")).toBeLessThan(25);
  });
});
