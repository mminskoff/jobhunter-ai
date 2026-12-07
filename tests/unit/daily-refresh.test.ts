import { describe, expect, it } from "vitest";
import { dailyRefreshDue, type BulkState } from "@/lib/scout/bulk";

const H = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 20, 12);
const st = (o: Partial<BulkState>): BulkState => ({ running: false, startedAt: now - 30 * H, total: 10, done: 10, current: "", errors: 0, newJobs: 0, ...o });

describe("daily feed refresh", () => {
  it("runs when nothing has ever run", () => expect(dailyRefreshDue(null, now)).toBe(true));
  it("runs when the last finished refresh is a day old", () => expect(dailyRefreshDue(st({ finishedAt: now - 24 * H }), now)).toBe(true));
  it("waits when one finished a few hours ago (a manual refresh counts)", () => expect(dailyRefreshDue(st({ finishedAt: now - 5 * H, trigger: "manual" }), now)).toBe(false));
  it("never starts a second run while one is going", () => expect(dailyRefreshDue(st({ running: true, startedAt: now - 10 * 60 * 1000 }), now)).toBe(false));
  it("treats a run stuck for over 45 minutes as finished", () => expect(dailyRefreshDue(st({ running: true, startedAt: now - 30 * H }), now)).toBe(true));
});
