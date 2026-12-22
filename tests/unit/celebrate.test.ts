import { describe, expect, it } from "vitest";
import { celebrationFor } from "@/lib/celebrate";

describe("celebrations", () => {
  it("plays when an application moves forward", () => {
    expect(celebrationFor("Discovered", "Applied")).toBe("applied");
    expect(celebrationFor("Applied", "Recruiter Screen")).toBe("screen");
    expect(celebrationFor("Interviewing", "Offer")).toBe("offer");
    expect(celebrationFor("Applied", "Rejected")).toBe("rejected");
  });
  it("stays quiet for corrections and small steps", () => {
    expect(celebrationFor("Offer", "Applied")).toBeNull();
    expect(celebrationFor("Applied", "Applied")).toBeNull();
    expect(celebrationFor("Discovered", "Interested")).toBeNull();
    expect(celebrationFor("Applied", "Withdrawn")).toBeNull();
  });
});
