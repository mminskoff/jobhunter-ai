import { describe, expect, it } from "vitest";
import { profileToDoc } from "@/lib/profile/store";
import { docText, normalizePhrase, phrasesIn, screeningCoverage } from "@/lib/tailor/screening";
import { SKILL_CONCEPTS } from "@/lib/match/taxonomy";
import type { ResumeDoc } from "@/lib/types";
import { resumeProfile } from "../helpers";

const base = profileToDoc(resumeProfile());
const concept = (id: string) => SKILL_CONCEPTS.find((c) => c.id === id)!;
const kw = (term: string, inProfile = true, weight = 3) => ({ term, weight, inProfile });

describe("phrases", () => {
  it("treats word forms as the same wording", () => {
    expect(normalizePhrase("accessible")).toBe(normalizePhrase("Accessibility"));
    expect(normalizePhrase("Design Systems")).toBe(normalizePhrase("design-system"));
    expect(normalizePhrase("prototyping")).toBe(normalizePhrase("prototype"));
    expect(normalizePhrase("interaction design")).not.toBe(normalizePhrase("visual design"));
  });

  it("widens regex fragments to whole words and drops filler", () => {
    expect(phrasesIn("Build accessible patterns.", concept("accessibility"))).toEqual(["accessible"]);
    expect(phrasesIn("templates in Figma and code", concept("code"))).toEqual(["code"]);
  });

  it("orders phrases by frequency", () => {
    expect(phrasesIn("WCAG, WCAG, and accessibility", concept("accessibility"))[0]).toBe("WCAG");
  });
});

describe("coverage", () => {
  const posting = "Senior designer. Own the design system. Build accessible, interaction design patterns in React. Developer tools experience is a plus.";
  const requirements = "Accessible interaction design. React.";
  const keywords = [kw("design-systems"), kw("accessibility"), kw("interaction"), kw("code"), kw("devtools", false)];
  const rows = screeningCoverage({ doc: base, base, postingText: posting, requirementsText: requirements, keywords });
  const row = (t: string) => rows.find((r) => r.term === t)!;

  it("same wording when the posting's term is on the resume", () => {
    expect(row("design-systems").status).toBe("same");
    expect(row("accessibility").status).toBe("same"); // accessible ≈ accessibility
  });

  it("related wording shows both phrases and where the resume's sits", () => {
    const r = row("code");
    expect(r.status).toBe("different");
    expect(r.postingPhrase).toBe("React");
    expect(r.resumePhrase).toBe("code");
    expect(r.fact?.where).toMatch(/Amazon Business/);
  });

  it("never suggests something the resume doesn't show", () => {
    const r = row("devtools");
    expect(r.status).toBe("unproven");
    expect(r.fact).toBeUndefined();
  });

  it("flags a term the original had but this version dropped", () => {
    const strip = (t: string) => t.replace(/accessib\w*/gi, "inclusive").replace(/\bWCAG\b/gi, "");
    const doc: ResumeDoc = JSON.parse(JSON.stringify(base));
    const visit = (o: unknown): void => {
      if (Array.isArray(o)) o.forEach(visit);
      else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
        if (k === "text" && typeof v === "string") (o as Record<string, string>).text = strip(v);
        else visit(v);
      }
    };
    visit(doc);
    const r = screeningCoverage({ doc, base, postingText: posting, requirementsText: requirements, keywords }).find((x) => x.term === "accessibility")!;
    expect(r.status).toBe("dropped");
    expect(r.resumePhrase?.toLowerCase()).toMatch(/accessib/);
  });

  it("lists must-haves first, gaps before matches", () => {
    const firstOptional = rows.findIndex((r) => !r.mustHave);
    expect(rows.slice(0, firstOptional).every((r) => r.mustHave)).toBe(true);
    const must = rows.filter((r) => r.mustHave).map((r) => r.status);
    expect(must.indexOf("same")).toBeGreaterThan(must.indexOf("different"));
  });
});

describe("parser preview", () => {
  it("reads like a resume in order, without markup", () => {
    const t = docText(base);
    expect(t.indexOf("EXPERIENCE")).toBeLessThan(t.indexOf("SKILLS"));
    expect(t).toContain("Amazon Business");
    expect(t).not.toContain("**");
  });
});
