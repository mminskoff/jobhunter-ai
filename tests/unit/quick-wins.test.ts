import { describe, expect, it } from "vitest";
import { daysSince, followUpFlags, lastTouch } from "@/lib/apps/followups";
import { roleGroup } from "@/lib/companies/connections";
import { iconCandidates } from "@/lib/companies/logo";

const now = new Date("2026-12-16T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("follow-up flags", () => {
  const base = { history: [], flagged: false };
  it("flags quiet applications and hand-flagged ones, hand flags first", () => {
    const flags = followUpFlags([
      { ...base, jobId: "quiet", status: "Applied", appliedAt: daysAgo(9) },
      { ...base, jobId: "fresh", status: "Applied", appliedAt: daysAgo(2) },
      { ...base, jobId: "mine", status: "Interested", appliedAt: null, flagged: true },
    ], now);
    expect(flags.map((f) => [f.jobId, f.kind])).toEqual([["mine", "manual"], ["quiet", "due"]]);
    expect(flags[1].quietDays).toBe(9);
  });

  it("counts a recent job email as activity", () => {
    const app = { ...base, jobId: "a", status: "Applied", appliedAt: daysAgo(10), emails: [{ sentAt: daysAgo(1) }] };
    expect(lastTouch(app)?.getTime()).toBe(daysAgo(1).getTime());
    expect(followUpFlags([app], now)).toEqual([]);
  });
});

describe("contact role groups", () => {
  it("puts design leaders first, then designers, then recruiters", () => {
    expect(roleGroup("Director of Product Design")).toBe("hiring");
    expect(roleGroup("Design Manager, Payments")).toBe("hiring");
    expect(roleGroup("Senior UX Designer")).toBe("design");
    expect(roleGroup("Technical Recruiter")).toBe("recruiting");
    expect(roleGroup("Talent Partner, Design")).toBe("recruiting");
    expect(roleGroup("Software Engineering Manager")).toBe("other");
    expect(roleGroup(null)).toBe("other");
  });
});

describe("company logos", () => {
  it("prefers the touch icon, then the largest icon, and resolves relative links", () => {
    const html = `<link rel="icon" href="/favicon-16.png" sizes="16x16"><link rel="icon" sizes="192x192" href="/icon-192.png">
      <link rel="apple-touch-icon" href="/apple.png"><link rel="mask-icon" href="/mask.svg"><link rel="stylesheet" href="/a.css">`;
    expect(iconCandidates(html, "https://example.com/")).toEqual([
      "https://example.com/apple.png", "https://example.com/icon-192.png", "https://example.com/favicon-16.png",
    ]);
  });
});

describe("applied date", () => {
  it("shows days since applied", () => {
    expect(daysSince(daysAgo(14), now)).toBe(14);
    expect(daysSince(new Date(now.getTime() + 3600_000), now)).toBe(0);
  });
});

import { mutualsSearchUrl } from "@/lib/companies/linkedin-search";
describe("mutualsSearchUrl", () => {
  it("searches LinkedIn people at the company, 2nd degree only", () => {
    const u = new URL(mutualsSearchUrl(" Oscar Health "));
    expect(u.origin + u.pathname).toBe("https://www.linkedin.com/search/results/people/");
    expect(u.searchParams.get("keywords")).toBe("Oscar Health");
    expect(u.searchParams.get("network")).toBe('["S"]');
  });
});

describe("timeAgo", () => {
  it("words how long ago a search ran", async () => {
    const { timeAgo } = await import("@/lib/text");
    const now = Date.UTC(2026, 11, 21, 12);
    expect(timeAgo(now - 20_000, now)).toBe("just now");
    expect(timeAgo(now - 12 * 60_000, now)).toBe("12 min ago");
    expect(timeAgo(now - 3 * 3600_000, now)).toBe("3 hours ago");
    expect(timeAgo(now - 26 * 3600_000, now)).toBe("yesterday");
    expect(timeAgo(now - 4 * 86400_000, now)).toBe("4 days ago");
  });
});
