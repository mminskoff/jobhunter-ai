import { describe, expect, it } from "vitest";
import pages from "../fixtures/resume-pages.json";
import { parseResumeText } from "@/lib/profile/parse";
import { guessField, guessRoles } from "@/lib/profiles/guess-field";

const g = (...titles: string[]) => guessField({ titles });

describe("guessing a field from a resume", () => {
  it.each([
    ["automotive", "Lead Automotive Technician"], ["automotive", "Diesel Mechanic II"], ["trades", "HVAC Service Technician"], ["trades", "Journeyman Electrician"],
    ["tech", "Senior Software Engineer"], ["tech", "Front End Developer"], ["design", "Senior Product Designer"], ["design", "Design Systems Lead"], ["design", "Creative Director"], ["design", "Product Design Manager"],
    ["healthcare", "Registered Nurse, ICU"], ["healthcare", "Home Health Aide"], ["hospitality", "Sous Chef"], ["hospitality", "Barista"], ["logistics", "CDL Class A Driver"],
    ["logistics", "Warehouse Associate"], ["retail", "Assistant Store Manager"], ["finance", "Staff Accountant"], ["office", "Office Manager"], ["education", "5th Grade Teacher"],
    ["product", "Program Manager"], ["product", "Senior Product Manager"], ["data", "Data Scientist"], ["it", "Help Desk Technician"], ["hr", "Technical Recruiter"], ["marketing", "Social Media Manager"],
    ["sales", "Account Executive"], ["legal", "Paralegal"], ["social", "Licensed Social Worker"], ["construction", "Site Superintendent"], ["manufacturing", "CNC Machinist"], ["engineering", "Mechanical Engineer"],
    ["beauty", "Hair Stylist"], ["services", "Security Guard"],
  ])("%s: %s", (field, title) => expect(g(title)).toBe(field));
  it("goes with the newest job when someone changed fields", () => {
    expect(g("Software Engineer", "Line Cook", "Server")).toBe("tech");
    expect(g("Registered Nurse", "Cashier", "Sales Associate")).toBe("healthcare");
  });
  it("guesses nothing when it isn't clear", () => {
    expect(g("Nurse Recruiter")).toBeNull(); // healthcare or HR
    expect(g("Astronaut")).toBeNull();
    expect(guessField({ titles: [] })).toBeNull();
    expect(guessField({ titles: [], skills: ["Excel"] })).toBeNull();
  });
  it("lets skills settle a close call", () => expect(guessField({ titles: ["Nurse Recruiter"], skills: ["BLS", "Epic"] })).toBe("healthcare"));
  it("falls back to short lines of the resume, not sentences", () => {
    expect(guessField({ titles: [], text: "Sam Rivera\nAustin, TX\nMaster Technician, Hill Country Auto\nTrained the sales team on brake service and worked with every driver.\nTire Technician" })).toBe("automotive");
    expect(guessField({ titles: [""], text: "Sam Rivera\nI once helped a teacher." })).toBeNull();
  });
  it("reads a full resume the basic way", () => {
    const p = parseResumeText(pages, "resume.pdf");
    expect(guessField({ titles: p.employers.flatMap((e) => e.roles.map((r) => r.title)), text: pages.join("\n\n") })).toBe("design");
  });
});

describe("guessing roles from a resume", () => {
  const r = (...titles: string[]) => guessRoles({ titles });
  it.each([
    ["Senior Product Designer", "Product Designer"], ["Design Systems Lead", "Design Systems Designer"], ["Lead UX/UI Designer", "UX Designer"], ["HVAC Service Technician", "HVAC Technician"],
    ["Sr. Program Manager", "Program Manager"], ["RN, Emergency", "Registered Nurse"], ["Product Design Manager", "Design Manager"], ["Bookkeeper", "Accountant"],
  ])("%s: %s", (title, role) => expect(r(title)).toEqual([role]));
  it("keeps the newest three, each once", () => {
    expect(r("Senior Product Designer", "Product Designer", "UX Designer", "Graphic Designer", "Brand Designer")).toEqual(["Product Designer", "UX Designer", "Graphic Designer"]);
  });
  it("makes nothing up", () => {
    expect(r("Creative Director")).toEqual([]);
    expect(r()).toEqual([]);
  });
});
