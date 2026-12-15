import { describe, expect, it } from "vitest";
import { allFacts } from "@/lib/profile/parse";
import { checkClaim, extractMetrics, hasBlocking } from "@/lib/tailor/validate";
import { verifiedProfileText } from "@/lib/tailor/tailor";
import { applyChanges } from "@/lib/tailor/apply";
import { profileToDoc } from "@/lib/profile/store";
import type { ResumeChange } from "@/lib/types";
import { resumeProfile } from "../helpers";

const profile = resumeProfile();
const facts = new Map(allFacts(profile).map((f) => [f.id, f]));
const profileText = verifiedProfileText(profile);
const check = (text: string, ids: string[]) => checkClaim({ text, sourceFactIds: ids, facts, profileText });

describe("resume extraction & fact references", () => {
  it("extracts contact, employers, roles and every bullet", () => {
    expect(profile.contact).toMatchObject({ name: "Michael Minskoff", website: "mikeyminskoff.com", email: "michael@example.com" });
    expect(profile.employers.map((e) => e.name)).toEqual(["Amazon"]);
    expect(profile.employers[0].roles.map((r) => r.unit)).toEqual(["Amazon Business", "Buy with Prime", "People Experience & Technology", "Amazon Connections", "Woot"]);
    expect(profile.employers[0].roles.flatMap((r) => r.bullets)).toHaveLength(11);
    expect(profile.earlier.map((e) => e.company)).toEqual(["Amplify", "Influenster", "Collective", "Medialets", "The Daily, News Corp"]);
    expect(profile.skills.map((s) => s.label)).toEqual(["Product Design", "Design Systems", "Agentic UX", "AI & Tools", "Leadership"]);
    expect(profile.education).toHaveLength(3);
    expect(profile.recognition).toHaveLength(2);
    expect(profile.extractionWarnings).toEqual([]);
  });
  it("gives every fact a unique ID, a source reference and verified status", () => {
    const all = allFacts(profile);
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
    for (const f of all) {
      expect(f.sourceRef).toMatch(/Michael_Minskoff_2026\.pdf · p[12] · /);
      expect(f.status).toBe("verified");
    }
  });
  it("preserves metrics verbatim", () => {
    const ab2 = facts.get("AB-2")!.text;
    expect(ab2).toContain("40–50 hours a month each (~31K–42K hours a year)");
    expect(extractMetrics(ab2)).toEqual(expect.arrayContaining(["65–70", "40–50"]));
  });
});

describe("unsupported claim detection", () => {
  it("accepts a faithful rewording", () => {
    const issues = check("Led Ink, the Amazon Business design system used by **100+ designers and engineers**, owning components, patterns, and page templates; partnered with product and engineering.", ["AB-1"]);
    expect(hasBlocking(issues)).toBe(false);
  });
  it("blocks invented metrics", () => {
    expect(check("Led Ink, used by 300+ designers and engineers.", ["AB-1"]).some((i) => /300\+/.test(i.message))).toBe(true);
  });
  it("blocks technologies not in the resume", () => {
    expect(hasBlocking(check("Built Blueprints page templates in React and TypeScript.", ["AB-2"]))).toBe(true);
  });
  it("blocks proper nouns that are nowhere in the resume", () => {
    expect(check("Shaped Amazon’s assistant together with Salesforce teams.", ["AB-4"]).some((i) => i.severity === "block" && /Salesforce/.test(i.message))).toBe(true);
  });
  it("blocks implied engineering implementation and people management", () => {
    expect(hasBlocking(check("Implemented the Blueprints templates in production code.", ["AB-2"]))).toBe(true);
    expect(hasBlocking(check("Managed a team of 10 members in Vibe Coding Champions.", ["AB-5"]))).toBe(true);
  });
  it("warns on ownership escalation", () => {
    const issues = check("Led the design system, design operations, and accessibility for Buy with Prime.", ["BWP-1"]);
    expect(issues.some((i) => i.severity === "warn" && /led/i.test(i.message))).toBe(true);
  });
  it("blocks missing or unknown fact IDs, and unverified sources", () => {
    expect(hasBlocking(check("Designed things.", []))).toBe(true);
    expect(hasBlocking(check("Designed things.", ["NOPE-1"]))).toBe(true);
    const f2 = new Map(facts);
    f2.set("ADD-1", { id: "ADD-1", text: "Designed things.", sourceRef: "x", status: "ai_suggestion" });
    expect(hasBlocking(checkClaim({ text: "Designed things.", sourceFactIds: ["ADD-1"], facts: f2, profileText }))).toBe(true);
  });
  it("only accepted changes reach the final document; original is untouched", () => {
    const doc = profileToDoc(profile);
    const before = JSON.stringify(doc);
    const changes: ResumeChange[] = [
      { id: "a", kind: "modified", location: "", targetId: "AB-1", original: "", proposed: "ACCEPTED TEXT", sourceFactIds: ["AB-1"], rationale: "", issues: [], decision: "accepted" },
      { id: "b", kind: "modified", location: "", targetId: "AB-2", original: "", proposed: "REJECTED TEXT", sourceFactIds: ["AB-2"], rationale: "", issues: [], decision: "rejected" },
      { id: "c", kind: "reordered", location: "", targetId: "ROLE-PET", original: "", proposed: "", sourceFactIds: [], rationale: "", issues: [], decision: "accepted", proposedOrder: ["PET-2", "PET-1"] },
    ];
    const out = applyChanges(doc, changes);
    const bullets = out.employers[0].roles.flatMap((r) => r.bullets);
    expect(bullets.find((b) => b.id === "AB-1")!.text).toBe("ACCEPTED TEXT");
    expect(bullets.find((b) => b.id === "AB-2")!.text).not.toBe("REJECTED TEXT");
    expect(out.employers[0].roles[2].bullets.map((b) => b.id)).toEqual(["PET-2", "PET-1"]);
    expect(JSON.stringify(doc)).toBe(before);
  });
});
