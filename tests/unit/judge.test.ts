import { describe, expect, it, vi } from "vitest";
import type { ResumeChange } from "@/lib/types";
import { resumeProfile } from "../helpers";

const judgeMock = vi.fn();
vi.mock("@/lib/tailor/llm", async (orig) => ({ ...(await orig<typeof import("@/lib/tailor/llm")>()), llmJudgeChanges: (...a: unknown[]) => judgeMock(...a) }));

const { judgeChanges, judgeItems, revalidateChange, canAccept } = await import("@/lib/tailor/tailor");
const { applyReview, toReview, trustLevel } = await import("@/lib/tailor/trust");

const profile = resumeProfile();
const ok = { ok: true, note: "" };
const verdict = (over: Record<string, unknown> = {}) => ({
  id: "summary", supported: ok, rightRole: ok, metricsExact: ok, noInflation: ok, meaningKept: ok, verdict: "safe", jobFit: 4, summary: "Adds Ink.", ...over,
});
const summaryChange = (): ResumeChange => ({
  id: "summary", kind: "summary", location: "Summary", targetId: profile.summary.id, original: profile.summary.text,
  proposed: "Led Ink, the Amazon Business design system, from components to adoption and accessibility.",
  sourceFactIds: [profile.summary.id, "AB-1", "PET-2"], rationale: "", issues: [], decision: "pending",
});


describe("judge input", () => {
  it("tells the judge which employer and role each source came from", () => {
    const [item] = judgeItems([summaryChange()], profile);
    expect(item.sources.map((s) => s.from)).toEqual([
      "Original summary",
      expect.stringContaining("Amazon / Amazon Business"),
      expect.stringContaining("Amazon / People Experience & Technology"),
    ]);
    expect(item.sources[2].text).toMatch(/accessibility bugs by 85%/);
  });

  it("skips reorder changes (text unchanged)", () => {
    const reorder: ResumeChange = { ...summaryChange(), id: "r", kind: "reordered" };
    expect(judgeItems([reorder], profile)).toEqual([]);
  });
});

describe("verdicts to trust levels", () => {
  it("safe with no other issues → skim, and accept-all-safe may take it", async () => {
    judgeMock.mockResolvedValue({ verdicts: new Map([["summary", verdict()]]), model: "m" });
    const { changes } = await judgeChanges([summaryChange()], profile, "Oscar — Designer");
    expect(trustLevel(changes[0])).toBe("skim");
    expect(changes[0].issues).toEqual([]);
    expect(changes[0].review?.jobFit).toBe(4);
  });

  it("a failed criterion blocks the change even if the judge said safe", async () => {
    const bad = verdict({ verdict: "safe", rightRole: { ok: false, note: "accessibility came from People Experience & Technology, not Ink" } });
    judgeMock.mockResolvedValue({ verdicts: new Map([["summary", bad]]), model: "m" });
    const { changes } = await judgeChanges([summaryChange()], profile, "x");
    expect(changes[0].review?.verdict).toBe("unsafe");
    expect(trustLevel(changes[0])).toBe("blocked");
    expect(canAccept(changes[0]).ok).toBe(false);
    expect(changes[0].issues[0].message).toMatch(/credited to the right job failed.*People Experience/);
  });

  it("unsure → read, with a warning", async () => {
    judgeMock.mockResolvedValue({ verdicts: new Map([["summary", verdict({ verdict: "check", noInflation: { ok: true, note: "'from components to adoption' may overstate" } })]]), model: "m" });
    const { changes } = await judgeChanges([summaryChange()], profile, "x");
    expect(trustLevel(changes[0])).toBe("read");
    expect(changes[0].issues).toEqual([{ severity: "warn", message: expect.stringMatching(/Judge unsure: .*overstate/) }]);
  });

  it("missing verdict → read", async () => {
    judgeMock.mockResolvedValue({ verdicts: new Map(), model: "m" });
    const { changes } = await judgeChanges([summaryChange()], profile, "x");
    expect(trustLevel(changes[0])).toBe("read");
  });

  it("judge failure never throws; everything becomes read", async () => {
    judgeMock.mockImplementation(async () => { throw new Error("network"); });
    const { changes, note } = await judgeChanges([summaryChange()], profile, "x");
    expect(trustLevel(changes[0])).toBe("read");
    expect(note).toMatch(/Trust judge unavailable/);
  });

  it("jobFit is clamped to 1–5", () => {
    expect(toReview(verdict({ jobFit: 9 }) as never, "m").jobFit).toBe(5);
    expect(toReview(verdict({ jobFit: 0 }) as never, "m").jobFit).toBe(1);
  });
});

describe("edits and restore", () => {
  const blocked = () => applyReview(summaryChange(), toReview(verdict({ supported: { ok: false, note: "adds 'adoption'" } }) as never, "m"));

  it("editing the wording marks it as not judged and drops the judge's block", () => {
    const edited = revalidateChange({ ...blocked(), editedText: profile.summary.text }, profile);
    expect(trustLevel(edited)).toBe("edited");
    expect(edited.issues.some((i) => i.message.startsWith("Judge"))).toBe(false);
  });

  it("restoring the AI's wording brings the judge's block back", () => {
    const edited = revalidateChange({ ...blocked(), editedText: profile.summary.text }, profile);
    const { editedText: _drop, ...restored } = edited;
    void _drop;
    const back = revalidateChange(restored, profile);
    expect(trustLevel(back)).toBe("blocked");
  });

  it("confirming a blocked change as true moves it to read, not skim", () => {
    expect(trustLevel({ ...blocked(), userConfirmed: true })).toBe("read");
  });
});

describe("judged edits", () => {
  const safe = () => toReview(verdict() as never, "m");
  const edited = (text: string): ResumeChange => ({ ...applyReview(summaryChange(), safe()), editedText: text, userCreated: true });

  it("an edit judged safe is skimmable; the review is pinned to that wording", () => {
    const c = applyReview(edited("Led Ink."), safe());
    expect(c.editReview?.forText).toBe("Led Ink.");
    expect(trustLevel(c)).toBe("skim");
  });

  it("editing again after the judge looked means not judged", () => {
    const c = { ...applyReview(edited("Led Ink."), safe()), editedText: "Led Ink and more." };
    expect(trustLevel(revalidateChange(c, profile))).toBe("edited");
  });

  it("an unsafe edit is blocked", () => {
    const bad = toReview(verdict({ supported: { ok: false, note: "adds interaction design" } }) as never, "m");
    expect(trustLevel(applyReview(edited("Lead visual and interaction designer"), bad))).toBe("blocked");
  });
});
