import { describe, expect, it } from "vitest";
import pages from "../fixtures/resume-pages.json";
import { parseResumeText } from "@/lib/profile/parse";
import { guessField } from "@/lib/profiles/guess-field";

const g = (...titles: string[]) => guessField({ titles });

describe("guessing a field from a resume", () => {
  it.each([
    ["automotive", "Lead Automotive Technician"], ["automotive", "Diesel Mechanic II"], ["trades", "HVAC Service Technician"], ["trades", "Journeyman Electrician"],
    ["tech", "Senior Software Engineer"], ["tech", "Front End Developer"], ["design", "Senior Product Designer"], ["design", "Design Systems Lead"], ["design", "Creative Director"],
    ["healthcare", "Registered Nurse, ICU"], ["healthcare", "Home Health Aide"], ["hospitality", "Sous Chef"], ["hospitality", "Barista"], ["logistics", "CDL Class A Driver"],
    ["logistics", "Warehouse Associate"], ["retail", "Assistant Store Manager"], ["office", "Staff Accountant"], ["office", "Office Manager"], ["education", "5th Grade Teacher"],
  ])("%s: %s", (field, title) => expect(g(title)).toBe(field));
  it("goes with the newest job when someone changed fields", () => {
    expect(g("Software Engineer", "Line Cook", "Server")).toBe("tech");
    expect(g("Registered Nurse", "Cashier", "Sales Associate")).toBe("healthcare");
  });
  it("guesses nothing when it isn't clear", () => {
    expect(g("Program Manager")).toBeNull(); // tech or office
    expect(g("Astronaut")).toBeNull();
    expect(guessField({ titles: [] })).toBeNull();
    expect(guessField({ titles: [], skills: ["Excel"] })).toBeNull();
  });
  it("lets skills settle a close call", () => expect(guessField({ titles: ["Program Manager"], skills: ["Agile", "SQL"] })).toBe("tech"));
  it("falls back to short lines of the resume, not sentences", () => {
    expect(guessField({ titles: [], text: "Sam Rivera\nAustin, TX\nMaster Technician, Hill Country Auto\nTrained the sales team on brake service and worked with every driver.\nTire Technician" })).toBe("automotive");
    expect(guessField({ titles: [""], text: "Sam Rivera\nI once helped a teacher." })).toBeNull();
  });
  it("reads a full resume the basic way", () => {
    const p = parseResumeText(pages, "resume.pdf");
    expect(guessField({ titles: p.employers.flatMap((e) => e.roles.map((r) => r.title)), text: pages.join("\n\n") })).toBe("design");
  });
});
