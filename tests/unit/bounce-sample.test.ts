import { describe, expect, it } from "vitest";
import { ASK, SAMPLE_JOBS, STARTERS, canvasTitle, sampleReply } from "@/lib/bounce/sample";

describe("Bounce sample chat", () => {
  it("answers every question it offers, and only offers ones it can answer", () => {
    for (const q of Object.values(ASK)) {
      expect(sampleReply(q).text).not.toMatch(/only a sample/);
      for (const n of sampleReply(q).next) expect(sampleReply(n).text).not.toMatch(/only a sample/);
    }
  });
  it("matches typed questions loosely, and is honest about the rest", () => {
    expect(sampleReply(" what should i do today ").canvas).toEqual({ kind: "today" });
    const other = sampleReply("Will I get the job?");
    expect(other.text).toMatch(/only a sample/);
    expect(other.canvas).toBeUndefined();
    expect(other.next).toEqual(STARTERS);
  });
  it("opens a job that exists, and marks its companies as made up", () => {
    const c = sampleReply(ASK.why).canvas!;
    expect(canvasTitle(c)).toBe(SAMPLE_JOBS[0].title);
    expect(SAMPLE_JOBS.every((j) => j.company.includes("(made up)"))).toBe(true);
  });
});
