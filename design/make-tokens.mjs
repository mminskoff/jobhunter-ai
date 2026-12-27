// The design system's colors (design/tokens.json, the same file as in Claude) become the app's CSS variables.
// Change a color in tokens.json, then run: npm run design:tokens
import { readFileSync, writeFileSync } from "node:fs";

/** The CSS for a tokens file. */
export function tokensCss(json) {
  const list = json.color.tokens.map((t) => {
    const v = typeof t.value === "string" ? t.value : t.value.light;
    return [t.name, v.replace(/^\{(.+)\}$/, "var(--$1)")];
  });
  const radius = json.radius.tokens.find((t) => t.name === "radius").value;
  return [
    "/* Made from design/tokens.json by `npm run design:tokens`. Don't edit by hand. */",
    ":root {",
    `  --radius: ${radius};`,
    ...list.map(([n, v]) => `  --${n}: ${v};`),
    "}",
    "",
    "@theme inline {",
    ...list.map(([n]) => `  --color-${n}: var(--${n});`),
    "}",
    "",
  ].join("\n");
}

if (process.argv[1]?.endsWith("make-tokens.mjs")) {
  const dir = new URL("..", import.meta.url);
  writeFileSync(new URL("src/app/tokens.css", dir), tokensCss(JSON.parse(readFileSync(new URL("design/tokens.json", dir), "utf8"))));
  console.log("Wrote src/app/tokens.css");
}
