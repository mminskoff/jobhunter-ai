/**
 * Reusable visual template derived from Michael_Minskoff_2026.pdf
 * (measured from a 4x render of the original: Letter, Inter, blue #1D4A91 headings).
 */
export const TEMPLATE = {
  page: { width: 612, height: 792 },
  margin: { left: 48, right: 48, top: 38, bottom: 40 },
  colors: { blue: "#1D4A91", text: "#1A1A1A", muted: "#5C5C5C", rule: "#111111", hairline: "#D9D9D9" },
  fonts: { regular: "Inter-Regular", medium: "Inter-Medium", semibold: "Inter-SemiBold", bold: "Inter-Bold" },
  size: { name: 24, headline: 12, contact: 9.5, body: 10.2, role: 10.8, employer: 15, section: 8.4, p2name: 17.5, p2meta: 9.5 },
  lineGap: { body: 3.1, summary: 4.2 },
  space: { afterRule: 16, sectionBefore: 14, sectionAfter: 9, bullet: 5.5, roleBefore: 9, roleAfter: 5 },
  bulletIndent: 11,
  skillLabelWidth: 108,
};

/** Auto-bold metric phrases when a bullet has no explicit **bold** markup (the original bolds key metrics). */
export function autoBold(text: string): string {
  if (text.includes("**")) return text;
  return text.replace(
    /(~?\$?\d[\d,.]*(?:[–-]\$?\d[\d,.]*)?(?:%|K|M|\+)(?:[^\s,;.)]*)(?:\s(?:employees|designers(?: and engineers)?|members|reviews by \d+K employees|a year|hours a month each))?)/g,
    "**$1**",
  );
}

export interface Seg {
  text: string;
  bold: boolean;
}

export function segments(text: string): Seg[] {
  const out: Seg[] = [];
  const parts = text.split("**");
  parts.forEach((p, i) => {
    if (p) out.push({ text: p, bold: i % 2 === 1 });
  });
  return out.length ? out : [{ text: "", bold: false }];
}
