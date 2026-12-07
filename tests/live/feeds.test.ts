/** Live smoke tests against public ATS feeds (network required): npm run test:live */
import { describe, expect, it } from "vitest";
import { fetchAshby, fetchBoard, fetchGreenhouse, fetchLever } from "@/lib/scout/connectors";
import { extractFromUrl } from "@/lib/scout/manual";

describe("live public feeds", () => {
  it("Greenhouse (figma) returns real postings with full descriptions", async () => {
    const r = await fetchGreenhouse("figma", "Figma");
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.total).toBeGreaterThan(10);
    for (const j of r.jobs) expect(j.description.length).toBeGreaterThan(200);
  });
  it("Ashby (linear) returns postings", async () => {
    const r = await fetchAshby("linear", "Linear");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") expect(r.total).toBeGreaterThan(0);
  });
  it("Lever (spotify) returns postings with pagination", async () => {
    const r = await fetchLever("spotify", "Spotify");
    expect(r.kind).toBe("ok");
    if (r.kind === "ok") expect(r.total).toBeGreaterThan(0);
  });
  it("distinguishes an invalid board from a feed failure", async () => {
    const r = await fetchGreenhouse("this-board-does-not-exist-jh", "Nope");
    expect(r.kind).toBe("invalid_board");
    expect((await fetchBoard("workday", "x", "X")).kind).toBe("unsupported");
  });
  it("extracts a single job from a public Greenhouse URL", async () => {
    const list = await fetchGreenhouse("figma", "Figma", { designOnly: false });
    if (list.kind !== "ok") throw new Error(list.kind);
    const url = list.jobs[0].sourceUrl!;
    const r = await extractFromUrl(url, "Figma");
    expect(r.ok).toBe(true);
    expect(r.method).toBe("ats-api");
    expect(r.job?.description?.length).toBeGreaterThan(200);
  });
});
