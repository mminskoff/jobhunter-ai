import { describe, expect, it } from "vitest";
import type { Job } from "@prisma/client";
import { checkLetter, deterministicLetter, letterText } from "@/lib/coverletter";
import { resumeProfile } from "../helpers";

const profile = resumeProfile();
const bullet = profile.employers[0].roles[0].bullets[0];
const job = {
  id: "j1", companyName: "Acme Health", title: "Senior Product Designer, Design Systems",
  description: "Acme Health builds tools for care teams. You will lead our design system, accessibility and complex workflows across products. ".repeat(3),
  requirements: "[]", preferred: "[]",
} as unknown as Job;

describe("cover letters stay truthful", () => {
  it("free template quotes real bullets and passes the claim check", () => {
    const paras = deterministicLetter(profile, job);
    expect(paras[0]).toMatchObject({ kind: "opening", sourceFactIds: ["JOB"] });
    expect(paras.filter((p) => p.kind === "evidence").length).toBeGreaterThan(0);
    const checked = checkLetter(paras, profile, job);
    expect(checked.flatMap((p) => p.issues.filter((i) => i.severity === "block"))).toEqual([]);
  });

  it("blocks an invented metric or employer", () => {
    const [p] = checkLetter([{ kind: "evidence", text: "At Google I grew revenue 300%.", sourceFactIds: [bullet.id] }], profile, job);
    const msgs = p.issues.map((i) => i.message).join(" | ");
    expect(msgs).toMatch(/300%/);
    expect(msgs).toMatch(/Google/);
  });

  it("an experience paragraph must cite the resume, not just the posting", () => {
    const [p] = checkLetter([{ kind: "evidence", text: "I led design systems work.", sourceFactIds: ["JOB"] }], profile, job);
    expect(p.issues.some((i) => /must cite at least one resume fact/.test(i.message))).toBe(true);
  });

  it("the opening may name the company and role from the posting", () => {
    const [p] = checkLetter([{ kind: "opening", text: "I'm applying for the Senior Product Designer role at Acme Health.", sourceFactIds: ["JOB"] }], profile, job);
    expect(p.issues.filter((i) => i.severity === "block")).toEqual([]);
  });

  it("formats a letter with greeting and sign-off", () => {
    expect(letterText([{ text: "Hello **there**." }], "Acme", "Test Person")).toBe("Dear Acme hiring team,\n\nHello there.\n\nBest regards,\nTest Person");
  });
});
