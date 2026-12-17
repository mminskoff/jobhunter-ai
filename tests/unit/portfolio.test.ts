import { describe, expect, it } from "vitest";
import { findCaseLinks, htmlToText, parseCard, siteRoot } from "@/lib/portfolio/import";
import { rankCases, resultsAdjust, rubricTotal, type Rating } from "@/lib/portfolio/rubric";

describe("portfolio import parsing", () => {
  const home = `<nav><a href="./#work">Work</a></nav>
    <a class="c" data-framer-name="Project Card" href="./work/ink-design-system"><p>01</p><h3>Ink Design System</h3><p>DESIGN SYSTEM · LEADERSHIP</p><p>2024–2026</p></a>
    <a class="c" href="./work/amazon-connections"><p>03</p><h3>Amazon Connections</h3><p>ENTERPRISE · EMPLOYEE EXPERIENCE</p><p>2018</p></a>
    <a href="./work/ink-design-system">duplicate</a>`;

  it("finds each case-study link once, with its card text", () => {
    const links = findCaseLinks(home);
    expect(links.map((l) => l.slug)).toEqual(["ink-design-system", "amazon-connections"]);
    expect(links[0].path).toBe("/work/ink-design-system");
    expect(links[0].cardText).toContain("Ink Design System");
  });

  it("reads tags and years from the card", () => {
    expect(parseCard("01 Ink Design System DESIGN SYSTEM · LEADERSHIP 2024–2026", "Ink Design System")).toEqual({ tags: "Design System · Leadership", years: "2024–2026" });
    expect(parseCard("04 Ink Behavior Guidelines DESIGN SYSTEM · AGENTIC AI 2025–2026", "Ink Behavior Guidelines").tags).toBe("Design System · Agentic AI");
    expect(parseCard("03 Amazon Connections ENTERPRISE · EMPLOYEE EXPERIENCE 2018", "Amazon Connections").years).toBe("2018");
  });

  it("strips scripts, styles and markup", () => {
    const t = htmlToText(`<head><title>x</title></head><body><script>var a=1</script><style>.a{}</style><h1>Agentic&nbsp;Patterns</h1><p>9 patterns &amp; 4 months</p></body>`);
    expect(t).toBe("Agentic Patterns 9 patterns & 4 months");
  });

  it("normalizes the site address", () => {
    expect(siteRoot("mikeyminskoff.com")).toBe("https://mikeyminskoff.com");
    expect(siteRoot("https://example.com/about")).toBe("https://example.com");
  });
});

describe("case-study rubric", () => {
  const cases = [
    { slug: "a", title: "A", url: "u/a", tags: "" },
    { slug: "b", title: "B", url: "u/b", tags: "" },
    { slug: "c", title: "C", url: "u/c", tags: "" },
  ];
  const r = (slug: string, n: number, why = "fits"): Rating => ({ slug, problem: n, mustHaves: n, level: n, industry: n, recentImpact: n, why });

  it("weights the five questions 30/25/20/15/10", () => {
    expect(rubricTotal({ problem: 10, mustHaves: 10, level: 10, industry: 10, recentImpact: 10 })).toBe(100);
    expect(rubricTotal({ problem: 10, mustHaves: 0, level: 0, industry: 0, recentImpact: 0 })).toBe(30);
    expect(rubricTotal({ problem: 0, mustHaves: 0, level: 0, industry: 0, recentImpact: 10 })).toBe(10);
  });

  it("ranks in code, picks the top 2, and ignores slugs that aren't real case studies", () => {
    const res = rankCases(cases, [r("a", 4), r("b", 9), r("c", 7), r("made-up", 10)], " none ");
    expect(res.picks.map((p) => p.slug)).toEqual(["b", "c"]);
    expect(res.others.map((p) => p.slug)).toEqual(["a"]);
    expect(res.gap).toBe("none");
    expect([...res.picks, ...res.others].some((p) => p.slug === "made-up")).toBe(false);
  });

  it("scores a case study the model skipped as 0", () => {
    const res = rankCases(cases, [r("a", 5), r("b", 5)], "");
    expect(res.others[0]).toMatchObject({ slug: "c", total: 0, why: "Not rated." });
  });

  it("lets your results move a score only after 5 sends, by at most 10 points", () => {
    expect(resultsAdjust({ slug: "a", sent: 4, positive: 4 }, 0.2)).toBe(0);
    expect(resultsAdjust({ slug: "a", sent: 5, positive: 3 }, 0.2)).toBe(8);
    expect(resultsAdjust({ slug: "a", sent: 10, positive: 10 }, 0)).toBe(10);
    expect(resultsAdjust({ slug: "a", sent: 10, positive: 0 }, 0.5)).toBe(-10);
    const res = rankCases(cases, [r("a", 6), r("b", 6), r("c", 6)], "", { bySlug: new Map([["c", { slug: "c", sent: 6, positive: 6 }]]), overallRate: 0.5 });
    expect(res.picks[0]).toMatchObject({ slug: "c", rubricTotal: 60, resultsAdjust: 10, total: 70 });
  });
});
