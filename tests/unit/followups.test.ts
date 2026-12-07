import { describe, expect, it } from "vitest";
import { dueFollowUps, lastTouch } from "@/lib/apps/followups";

const now = new Date("2026-12-20T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("follow-up reminders", () => {
  it("nudges after 7 quiet days once applied", () => {
    const r = dueFollowUps([{ jobId: "a", status: "Applied", appliedAt: daysAgo(8), history: [{ at: daysAgo(8) }] }], now);
    expect(r).toEqual([{ jobId: "a", status: "Applied", quietDays: 8, dueAfter: 7 }]);
  });

  it("not yet due before 7 days", () => {
    expect(dueFollowUps([{ jobId: "a", status: "Applied", appliedAt: daysAgo(3), history: [] }], now)).toEqual([]);
  });

  it("a logged follow-up resets the clock", () => {
    const a = { jobId: "a", status: "Applied", appliedAt: daysAgo(12), history: [{ at: daysAgo(12) }, { at: daysAgo(2) }] };
    expect(lastTouch(a)?.getTime()).toBe(daysAgo(2).getTime());
    expect(dueFollowUps([a], now)).toEqual([]);
  });

  it("interview stages nudge sooner; drafts, offers and rejections never", () => {
    const apps = [
      { jobId: "i", status: "Interviewing", appliedAt: daysAgo(30), history: [{ at: daysAgo(6) }] },
      { jobId: "d", status: "Resume Drafted", appliedAt: null, history: [{ at: daysAgo(40) }] },
      { jobId: "o", status: "Offer", appliedAt: daysAgo(40), history: [{ at: daysAgo(20) }] },
      { jobId: "r", status: "Rejected", appliedAt: daysAgo(40), history: [{ at: daysAgo(20) }] },
    ];
    expect(dueFollowUps(apps, now).map((x) => x.jobId)).toEqual(["i"]);
  });

  it("longest-quiet first", () => {
    const r = dueFollowUps([
      { jobId: "a", status: "Applied", appliedAt: daysAgo(9), history: [] },
      { jobId: "b", status: "Applied", appliedAt: daysAgo(20), history: [] },
    ], now);
    expect(r.map((x) => x.jobId)).toEqual(["b", "a"]);
  });
});
