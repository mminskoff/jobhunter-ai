import { describe, expect, it } from "vitest";
import type { Job } from "@prisma/client";
import { checkLetter } from "@/lib/coverletter";
import { websiteProblem } from "@/lib/forms";
import { EMPTY_ABOUT, aboutFacts, fillGeneralLetter } from "@/lib/profile/about";
import { keepMine } from "@/lib/profile/store";
import { resumeProfile } from "../helpers";

const profile = resumeProfile();
const job = { id: "j1", companyName: "Acme Health", title: "Product Designer", description: "Acme Health builds tools for care teams.", requirements: "[]", preferred: "[]" } as unknown as Job;
const about = { ...EMPTY_ABOUT, bio: "Pat mentors new designers at Riverside College.\n\nPat raised survey scores 41%.", lookingFor: "A growing health company." };
const blocks = (p: Parameters<typeof checkLetter>[0], a = about) => checkLetter(p, profile, job, a).flatMap((x) => x.issues.filter((i) => i.severity === "block").map((i) => i.message));

describe("bio in cover letters", () => {
  it("turns each paragraph into a fact, plus what you want", () => {
    expect(aboutFacts(about).map((f) => [f.id, f.status])).toEqual([["BIO-1", "user_confirmed"], ["BIO-2", "user_confirmed"], ["GOALS", "user_confirmed"]]);
    expect(aboutFacts(EMPTY_ABOUT)).toEqual([]);
  });

  it("accepts a claim from the bio, and blocks it without the bio", () => {
    const claim = [{ kind: "evidence" as const, text: "I raised survey scores 41%.", sourceFactIds: ["BIO-2"] }];
    expect(blocks(claim)).toEqual([]);
    expect(blocks(claim, EMPTY_ABOUT).length).toBeGreaterThan(0);
  });

  it("still blocks a number the bio doesn't have", () => {
    expect(blocks([{ kind: "evidence", text: "I raised survey scores 90%.", sourceFactIds: ["BIO-2"] }]).join()).toMatch(/90%/);
  });

  it("what you want isn't proof of experience", () => {
    expect(blocks([{ kind: "evidence", text: "I know health.", sourceFactIds: ["GOALS"] }]).join()).toMatch(/must cite at least one resume fact/);
  });
});

describe("general letter", () => {
  it("fills in the company and role and lists other blanks", () => {
    expect(fillGeneralLetter("Dear [Company Name], I want the {role} job at [company]. [Add a story]", job)).toEqual({
      text: "Dear Acme Health, I want the Product Designer job at Acme Health. [Add a story]", blanks: ["[Add a story]"],
    });
  });
  it("copes with $ in a company name", () => {
    expect(fillGeneralLetter("[Company]", { companyName: "Cash$& Co", title: "x" }).text).toBe("Cash$& Co");
  });
});

it("a new resume keeps contact details and facts you entered", () => {
  const mine = { ...profile, contact: { ...profile.contact, phone: "555-0100", website: "" }, additions: [{ id: "ADD-1", text: "Mine", sourceRef: "you", status: "user_confirmed" as const }] };
  const next = keepMine({ ...profile, contact: { ...profile.contact, phone: "", website: "new.com" }, additions: [] }, mine);
  expect(next.contact).toMatchObject({ phone: "555-0100", website: "new.com" });
  expect(next.additions).toHaveLength(1);
});

it("checks website addresses", () => {
  for (const good of ["", "me.com", "https://me.com/work", "github.com/me"]) expect(websiteProblem(good)).toBeUndefined();
  for (const bad of ["me", "me@site.com", "my site.com"]) expect(websiteProblem(bad)).toBeTruthy();
});
