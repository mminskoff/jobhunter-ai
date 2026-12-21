import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGreenhouse } from "@/lib/scout/connectors";
import { workdayJobPath } from "@/lib/scout/careers";

const board = {
  jobs: [
    { id: 1, title: "Product Designer", absolute_url: "https://x/1", content: "&lt;p&gt;Design things.&lt;/p&gt;", location: { name: "Remote" } },
    { id: 2, title: "Senior Product Designer", absolute_url: "https://x/2", content: "&lt;p&gt;Design more.&lt;/p&gt;", location: { name: "Remote" } },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe("faster refresh", () => {
  it("skips the extra pay request for jobs already saved", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      urls.push(u);
      const body = u.includes("/jobs/") ? { pay_input_ranges: [] } : board;
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }));
    const out = await fetchGreenhouse("acme", "Acme", { known: new Map([["1", "1"]]) });
    expect(out.kind).toBe("ok");
    if (out.kind !== "ok") return;
    expect(out.jobs.map((j) => [j.providerJobId, Boolean(j.partial)])).toEqual([["1", true], ["2", false]]);
    // One list request plus one detail request (only for the new job).
    expect(urls.filter((u) => /\/jobs\/\d+/.test(u))).toHaveLength(1);
  });

  it("matches Workday jobs by their link path", () => {
    expect(workdayJobPath("https://capitalone.wd12.myworkdayjobs.com/Capital_One/job/McLean-VA/Manager_R1-1")).toBe("/job/McLean-VA/Manager_R1-1");
    expect(workdayJobPath("/job/McLean-VA/Manager_R1-1")).toBe("/job/McLean-VA/Manager_R1-1");
    expect(workdayJobPath("https://example.com/careers")).toBe("");
  });
});
