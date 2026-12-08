import { describe, expect, it } from "vitest";
import { parseResumeText } from "../../src/lib/profile/parse";

const page = [
  "Jane Doe",
  "Senior Product Designer · Design Systems",
  "janedoe.com",
  "jane@example.com",
  "555-555-5555",
  "Designer with 10+ years of experience.",
  "EXPERIENCE",
  "Acme 2018 – 2026",
  "Acme Cloud · Senior Product Designer",
  "• Led the design system for 40 teams, owning components and",
  "patterns across the product.",
  "• Shipped a rebrand in one release",
  "• Cut accessibility bugs by 85%.",
].join("\n");

describe("parseResumeText bullet glyphs", () => {
  it("strips extracted bullet glyphs and starts a new bullet at each one", () => {
    const p = parseResumeText([page], "jane.pdf");
    const bullets = p.employers[0].roles[0].bullets.map((b) => b.text);
    expect(bullets).toEqual([
      "Led the design system for 40 teams, owning components and patterns across the product.",
      "Shipped a rebrand in one release",
      "Cut accessibility bugs by 85%.",
    ]);
  });
});
