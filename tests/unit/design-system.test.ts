import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tokensCss } from "../../design/make-tokens.mjs";

const tokens = JSON.parse(readFileSync("design/tokens.json", "utf8"));
const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => `src/${f}`);
const STOCK = /\b(?:bg|text|ring|border|from|to|via|fill|stroke|outline|decoration|divide)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+|\b(?:bg|text|ring|border)-(?:white|black)\b/g;
/** Drawings may use a few colors of their own. */
const DRAWINGS = ["celebrations.tsx", "brand-mark.tsx", "bounce/character.tsx"];

const hex = (name: string): string => {
  const v: string = tokens.color.tokens.find((t: { name: string }) => t.name === name).value.light;
  return v.startsWith("{") ? hex(v.slice(1, -1)) : v;
};
const light = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: string, b: string) => { const [x, y] = [light(hex(a)), light(hex(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

describe("one design system", () => {
  it("the app's colors and corners match design/tokens.json (if not, run npm run design:tokens)", () => {
    expect(readFileSync("src/app/tokens.css", "utf8")).toBe(tokensCss(tokens));
  });

  it("pages use the system's colors, not stock or typed-in ones", () => {
    const found = files.flatMap((f) => {
      const code = readFileSync(f, "utf8");
      const typed = DRAWINGS.some((d) => f.endsWith(d)) ? [] : (code.match(/#[0-9a-f]{6}\b/gi) ?? []);
      return [...(code.match(STOCK) ?? []), ...typed].map((c) => `${f}: ${c}`);
    });
    expect(found).toEqual([]);
  });

  it.each([
    ["foreground", "background"], ["muted-foreground", "muted"], ["muted-foreground", "sidebar"], ["primary", "background"], ["primary-foreground", "primary"], ["primary-strong", "primary-soft"],
    ["primary-foreground", "success"], ["success", "success-soft"], ["primary-foreground", "warning"], ["warning", "warning-soft"], ["danger", "danger-soft"], ["info", "info-soft"], ["primary-foreground", "destructive"], ["secondary-foreground", "secondary-hover"],
  ])("%s is easy to read on %s", (text, on) => expect(contrast(text, on)).toBeGreaterThanOrEqual(4.5));

  it("sizes are whole pixels", () => {
    const sizes = [...tokens.spacing.tokens, ...tokens.radius.tokens].map((x: { value: string }) => x.value)
      .concat(tokens.type.groups.flatMap((g: { styles: { fontSize: string; lineHeight: string }[] }) => g.styles.flatMap((x) => [x.fontSize, x.lineHeight])));
    expect(sizes.filter((x: string) => !/^\d+px$/.test(x))).toEqual([]);
    // These multiply the text size (13px x 1.5 is 19.5px), so pages set the line height: text-[13px]/5 is 20px.
    const loose = files.flatMap((f) => (readFileSync(f, "utf8").match(/leading-(?:tight|snug|normal|relaxed|loose)|text-\[1[0-9]px\](?!\/)/g) ?? []).map((c) => `${f}: ${c}`));
    expect(loose).toEqual([]);
  });

  it("gaps are on the 4px steps, with 2 and 6 for tight spots", () => {
    const off = files.flatMap((f) => (readFileSync(f, "utf8").match(/(?<![\w-])(?:p|m|gap|space|inset|top|right|bottom|left|start|end)[xytblrse]?(?:-[xy])?-(?:[2-9]\.5|\[\d+px\])/g) ?? []).map((c) => `${f}: ${c}`));
    expect(off).toEqual([]);
  });

  it("the Tab outline is easy to see", () => {
    for (const on of ["background", "muted", "sidebar"]) expect(contrast("ring", on)).toBeGreaterThanOrEqual(3);
  });
});
