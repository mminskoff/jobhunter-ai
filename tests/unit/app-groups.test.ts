import { describe, expect, it } from "vitest";
import { APP_GROUPS, CLOSED_STATUSES, OPEN_STATUSES, groupApplications } from "@/lib/apps/groups";
import { APPLICATION_STATUSES, APPLIED_STATUSES } from "@/lib/types";

describe("Applications groups", () => {
  it("puts every stage in exactly one group, so no application can go missing", () => {
    expect(APP_GROUPS.flatMap((g) => g.statuses).sort()).toEqual([...APPLICATION_STATUSES].sort());
    expect([...OPEN_STATUSES, ...CLOSED_STATUSES, "Discovered"].sort()).toEqual([...APPLICATION_STATUSES].sort());
    for (const s of APPLIED_STATUSES) expect(OPEN_STATUSES).toContain(s);
  });
  it("shows whoever is talking to you first, keeps the order inside a group, and leaves out empty groups", () => {
    const g = groupApplications([{ id: 1, status: "Applied" }, { id: 2, status: "Interviewing" }, { id: 3, status: "Applied" }, { id: 4, status: "Offer" }]);
    expect(g.map((x) => x.title)).toEqual(["Talking with you", "Waiting to hear back"]);
    expect(g.map((x) => x.apps.map((a) => a.id))).toEqual([[2, 4], [1, 3]]);
  });
});
