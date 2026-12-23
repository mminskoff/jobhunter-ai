import { describe, expect, it } from "vitest";
import { classifyRole, detectSeniority } from "@/lib/roles";
import { scoreJob } from "@/lib/match/score";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { resumeProfile } from "../helpers";

describe("role search terms (semantic title matching)", () => {
  const yes: [string, string][] = [
    ["Sr. UX Designer", "ux-design"], ["Senior Product Designer", "product-design"], ["Staff Product Designer, Platform", "product-design"],
    ["Principal UX Architect", "ux-design"], ["Lead UX Designer", "ux-design"], ["Senior Interaction Designer", "ux-design"],
    ["Senior Experience Designer", "ux-design"], ["Staff Design Systems Designer", "design-systems"], ["Design Systems Lead", "design-systems"],
    ["AI Product Designer", "ai-product-design"], ["Senior AI UX Designer", "ai-product-design"], ["Agentic Experience Designer", "ai-product-design"],
    ["Conversational AI Designer", "ai-product-design"], ["Human-AI Interaction Designer", "ai-product-design"],
    ["Senior Design Technologist", "design-engineering"], ["UX Engineer", "design-engineering"], ["Product Design Engineer", "design-engineering"],
    ["Senior Design Systems Engineer", "design-systems"], ["Designer, Product (Senior)", "product-design"], ["Senior User Experience Designer", "ux-design"],
  ];
  it.each(yes)("%s → %s", (title, fam) => expect(classifyRole(title)).toBe(fam));
  it.each(["Graphic Designer", "Senior Software Engineer", "Manager, Software Engineering - AI Design Systems", "Learning Experience Designer", "Physical Design Engineer", "Brand Designer"])(
    "excludes %s",
    (t) => expect(classifyRole(t)).toBeNull(),
  );
  it("detects seniority", () => {
    expect(detectSeniority("Sr. Product Designer")).toBe("senior");
    expect(detectSeniority("Staff UX Designer")).toBe("staff");
    expect(detectSeniority("Design Manager")).toBe("manager");
    expect(detectSeniority("Product Designer II")).toBe("mid");
    expect(detectSeniority("Principal Product Designer")).toBe("principal");
  });
  it.each([
    ["Senior Program Manager", "senior"], ["Principal Product Manager", "principal"], ["Project Manager", "unknown"], ["Director, Program Management", "director"], ["Manager, Product Design", "manager"],
    ["Store Manager", "manager"], ["Staff Nurse", "unknown"], ["Senior Staff Accountant", "senior"], ["Staff Software Engineer", "staff"], ["Sales Associate", "unknown"], ["Associate Product Designer", "junior"],
    ["Product Design Intern (2027)", "intern"], ["VP, Experience Design", "vp"], ["Chief Design Officer", "executive"], ["Chief of Staff", "unknown"], ["Head of Design", "director"], ["Senior Director, Design", "director"],
    ["Warehouse Supervisor", "lead"], ["Construction Foreman", "lead"], ["Product Designer, New Grad", "junior"], ["Apprentice Electrician", "junior"],
  ])("doesn't mistake the job's name for its level: %s is %s", (title, level) => expect(detectSeniority(title)).toBe(level));
});

describe("match scoring", () => {
  const profile = resumeProfile();
  const base = {
    title: "Senior Product Designer, Design Systems",
    description:
      "Remote in the United States. Lead our design system: components, tokens, documentation and adoption across enterprise SaaS. Partner cross-functionally with product and engineering. Accessibility (WCAG) expertise. Prototype in Figma and code. AI agents experience a plus.",
    requirements: ["8+ years of product design experience", "Design systems at scale", "Figma"],
    location: "Remote - US",
    remoteType: "remote",
    salaryMin: 200000,
    salaryMax: 260000,
    payPeriod: "year",
  };
  it("flags jobs outside your locations so the Jobs list can hide them", () => {
    const desc = "Product designer for our design system and AI features.";
    const at = (location: string, remoteType: string) => scoreJob({ ...base, description: desc, location, remoteType }, profile, DEFAULT_SETTINGS).outsideLocations;
    expect(at("Tel Aviv, Israel", "hybrid")).toBe(true);
    expect(at("London, UK", "onsite")).toBe(true);
    expect(at("New York, NY", "hybrid")).toBe(false);
    expect(at("San Francisco, CA • New York, NY • United States", "unknown")).toBe(false);
    expect(at("Remote - US", "remote")).toBe(false);
    // Real listings that were wrongly hidden:
    expect(at("Atlanta, GA - Hybrid; Denver, CO - Hybrid; New York, NY - Hybrid; San Francisco, CA - Hybrid; Toronto, Ontario - Remote", "hybrid")).toBe(false);
    expect(at("United States (Remote); Seattle, Washington; San Francisco, California", "remote")).toBe(false);
    expect(at("Hybrid", "hybrid")).toBe(false);
    expect(at("BLANK,BLANK,Multiple Locations", "unknown")).toBe(false);
    // Still hidden:
    expect(at("Remote - Canada", "remote")).toBe(true);
    expect(at("San Francisco", "hybrid")).toBe(true);
  });

  it("ranks higher pay above adequate pay instead of tying", () => {
    const high = scoreJob({ ...base, salaryMax: 240000 }, profile, DEFAULT_SETTINGS);
    const ok = scoreJob({ ...base, salaryMax: 190000 }, profile, DEFAULT_SETTINGS);
    const comp = (m: typeof high) => m.components.find((c) => c.key === "compensation")!.score!;
    expect(comp(high)).toBe(100);
    expect(comp(ok)).toBeGreaterThanOrEqual(85);
    expect(comp(ok)).toBeLessThan(90);
    expect(high.rank).toBeGreaterThan(ok.rank);
  });

  it("ranks a job centered on your focus above a generic one", () => {
    const generic = scoreJob({ ...base, title: "Senior Product Designer" }, profile, DEFAULT_SETTINGS);
    const focused = scoreJob({ ...base, title: "Senior Product Designer, Design Systems" }, profile, DEFAULT_SETTINGS);
    const role = (m: typeof generic) => m.components.find((c) => c.key === "role")!.score!;
    expect(role(focused)).toBe(100);
    expect(role(generic)).toBeLessThan(100);
    expect(focused.rank).toBeGreaterThan(generic.rank);
  });
  it("rank stays inside the displayed score's band", () => {
    const m = scoreJob(base, profile, DEFAULT_SETTINGS);
    expect(Math.abs(m.rank - m.score)).toBeLessThanOrEqual(0.5);
  });

  it("scores a strong match high and explains it", () => {
    const m = scoreJob(base, profile, DEFAULT_SETTINGS);
    expect(m.score).toBeGreaterThanOrEqual(80);
    expect(m.priority).toBe("High");
    expect(m.matching).toContain("Design systems");
    expect(m.components.map((c) => c.key)).toEqual(["role", "skills", "seniority", "domain", "compensation", "location"]);
  });
  it("treats unknown compensation and location as unknown, not negative", () => {
    const m = scoreJob({ ...base, salaryMin: null, salaryMax: null, location: null, remoteType: "unknown", description: base.description.replace("Remote in the United States. ", "") }, profile, DEFAULT_SETTINGS);
    expect(m.components.find((c) => c.key === "compensation")!.score).toBeNull();
    expect(m.components.find((c) => c.key === "location")!.score).toBeNull();
    expect(m.unknowns).toEqual(expect.arrayContaining(["Compensation", "Location"]));
    expect(m.score).toBeGreaterThanOrEqual(80);
  });
  it("never assumes an unspecified remote role accepts NJ", () => {
    const m = scoreJob({ ...base, location: "Remote", description: base.description.replace("Remote in the United States. ", "") }, profile, DEFAULT_SETTINGS);
    const loc = m.components.find((c) => c.key === "location")!;
    expect(loc.score).toBeLessThan(100);
    expect(loc.detail).toMatch(/not stated|unverified/i);
  });
  it("flags state-restricted remote roles that exclude NJ", () => {
    const m = scoreJob({ ...base, description: base.description + "\nThis role is remote and open to residents of the following states: California, Washington, Texas, Colorado." }, profile, DEFAULT_SETTINGS);
    expect(m.components.find((c) => c.key === "location")!.score).toBeLessThanOrEqual(15);
    expect(m.score).toBeLessThanOrEqual(50);
  });
  it("does not reject lower compensation, just scores it lower", () => {
    const m = scoreJob({ ...base, salaryMin: 130000, salaryMax: 150000 }, profile, DEFAULT_SETTINGS);
    const c = m.components.find((x) => x.key === "compensation")!;
    expect(c.score!).toBeGreaterThan(0);
    expect(c.score!).toBeLessThan(60);
    expect(m.score).toBeGreaterThan(60);
  });
  it("deprioritizes people-management roles and junior roles", () => {
    const mgr = scoreJob({ ...base, title: "Design Manager", description: base.description + " You will manage a team of 8 designers as direct reports." }, profile, DEFAULT_SETTINGS);
    expect(mgr.score).toBeLessThanOrEqual(68);
    const jr = scoreJob({ ...base, title: "Associate Product Designer" }, profile, DEFAULT_SETTINGS);
    expect(jr.score).toBeLessThanOrEqual(68);
  });
  it("does not exclude generalist roles that don't mention AI", () => {
    const m = scoreJob({ ...base, title: "Senior Product Designer", description: "Design end-to-end experiences for our e-commerce checkout. User research, prototyping, interaction and visual design, mobile. Partner cross-functionally." }, profile, DEFAULT_SETTINGS);
    expect(m.score).toBeGreaterThanOrEqual(75);
  });
  it("respects configurable weights", () => {
    const m = scoreJob(base, profile, { ...DEFAULT_SETTINGS, weights: { role: 0, skills: 0, seniority: 0, domain: 0, compensation: 0, location: 100 } });
    expect(m.score).toBe(m.components.find((c) => c.key === "location")!.score);
  });
});

describe("non-UX engineering and hardware titles are excluded", () => {
  it.each([
    "Senior RF Design Engineer, EW",
    "Electrical Design Engineer, Expeditionary Systems",
    "Industrial Engineering Lead, Maritime Production System Design",
    "Staff Visual Designer, Product Creative",
    "Senior Backend Engineer, Design Systems Platform",
    // "Design" in the title, but the job is program / project / product management, not design.
    "Senior Program Manager, Design",
    "Lead Program Manager, Design",
    "Design Program Manager",
    "Technical Program Manager, Design Systems",
    "Project Manager, Design",
    "Senior Product Manager, Design Tools",
    // Engineering roles on a UX-named team are still engineering roles.
    "Senior Software Engineer, Fullstack (Repayments UX)",
    "Senior Software Engineer, Mobile (Repayment UX)",
    "Senior Frontend Engineer - Design Systems",
    "Senior Frontend Engineer, Discovery UX",
    "Applied AI Engineer, Beneficial Deployments, Life Sciences (Molecular Design)",
    // Other disciplines that share design words.
    "Sr. Manager, Technical Recruiting (Product & Design)",
    "Senior HR Business Partner - Engineering, Product, and Design",
    "UX Research Manager, Payments",
    "Lead UX Researcher, Growth",
    "Senior Manager, UX Writing",
    "Brand Design Manager, Growth",
    "Director of Learning Design, Language Learning",
    "Games Creative/Design Director",
    "Policy Design Manager, Conventional Weapons",
    "Manager, Insurance Product and Benefit Design",
    "Account Director, Design & Technology (I) - China",
    // Hardware "design engineers".
    "Battery Prototype Design Engineer, Missiles",
    "Data Center Design Engineer",
    "Harness / Interconnect Design Engineer (Flex)",
    "Senior EMC Design Engineer, Air Dominance and Strike",
    "Senior Optical Engineer, Design & Architecture",
    "Modeling and Simulation Engineer, Space Mission Design",
    "AV Engineer, Builds and Design",
  ])("%s → no family", (t) => expect(classifyRole(t)).toBeNull());

  it.each([
    ["Staff Design Engineer, Design Infrastructure", "design-engineering"],
    ["Principal UX Engineer, Ads", "design-engineering"],
    ["Senior Product Design Manager", "product-design"],
    ["Design Manager, Payments", "design-leadership"],
    ["Design Engineer, Design Platform", "design-engineering"],
    ["Sr. UX Engineer", "design-engineering"],
    ["Creative Technologist, Hinge Futures", "design-engineering"],
    ["Senior Design Manager - Design Systems", "design-systems"],
    ["Senior Product Design Manager, Enterprise", "product-design"],
    ["Director, Product Design - AI & Context", "ai-product-design"],
    ["Senior Group Manager, Experience Design", "ux-design"],
  ])("%s still matches", (t, fam) => expect(classifyRole(t)).toBe(fam));
});
