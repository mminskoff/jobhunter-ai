import { describe, expect, it } from "vitest";
import { emailProblem, linkProblem, needed, payRangeProblem, phoneProblem } from "@/lib/forms";

describe("form checks", () => {
  it("asks for a value only when it's missing", () => {
    expect(needed("  ", "Enter your name.")).toBe("Enter your name.");
    expect(needed("Jo", "Enter your name.")).toBeUndefined();
  });
  it("accepts real emails and blanks, and explains bad ones", () => {
    for (const ok of ["", "a@b.co", "first.last+jobs@mail.example.org"]) expect(emailProblem(ok)).toBeUndefined();
    expect(emailProblem("jordan")).toMatch(/Add the @/);
    expect(emailProblem("jordan@mail")).toMatch(/after the @/);
  });
  it("takes phone numbers in any style", () => {
    for (const ok of ["", "(555) 123-4567", "555.123.4567", "+44 20 7946 0958"]) expect(phoneProblem(ok)).toBeUndefined();
    expect(phoneProblem("12345")).toMatch(/area code/);
  });
  it("wants a full link", () => {
    expect(linkProblem("")).toBeUndefined();
    expect(linkProblem("https://example.com/job/1")).toBeUndefined();
    expect(linkProblem("example.com/job")).toMatch(/https/);
    expect(linkProblem("javascript:alert(1)")).toMatch(/https/);
  });
  it("catches a pay range that's backwards", () => {
    expect(payRangeProblem("50000", "")).toBeUndefined();
    expect(payRangeProblem("50000", "70000")).toBeUndefined();
    expect(payRangeProblem("70000", "50000")).toMatch(/lower than/);
  });
});
