import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dir = vi.hoisted(() => ({ path: "", hosted: true }));
vi.mock("@/lib/profiles/registry", () => ({ hostedMode: () => dir.hosted, limitsFile: () => `${dir.path}/limits.json` }));
import { addTotalSpend, claimSignup, totalAiBlock } from "@/lib/hosted-limits";
import { isPublicIp, publicFetch } from "@/lib/public-fetch";

beforeEach(() => { dir.path = fs.mkdtempSync(path.join(os.tmpdir(), "limits-")); dir.hosted = true; });
afterEach(() => { fs.rmSync(dir.path, { recursive: true, force: true }); vi.unstubAllGlobals(); });

describe("shared limits on the hosted copy", () => {
  it("stops AI at the total for everyone and starts over next month", () => {
    const dec = new Date("2026-12-22T10:00:00Z");
    addTotalSpend(19.99, dec);
    expect(totalAiBlock(dec)).toBeNull();
    addTotalSpend(0.02, dec);
    expect(totalAiBlock(dec)).toMatch(/shared limit/);
    expect(totalAiBlock(new Date("2027-01-01T10:00:00Z"))).toBeNull();
  });
  it("stops a burst of AI calls", () => {
    const t = new Date("2027-02-23T10:00:00Z");
    for (let i = 0; i < 20; i++) expect(totalAiBlock(t)).toBeNull();
    expect(totalAiBlock(t)).toMatch(/busy/);
  });
  it("allows 25 new profiles a day", () => {
    const t = new Date("2026-12-22T10:00:00Z");
    for (let i = 0; i < 25; i++) claimSignup(t);
    expect(() => claimSignup(t)).toThrow(/tomorrow/);
    expect(() => claimSignup(new Date("2026-12-23T10:00:00Z"))).not.toThrow();
  });
  it("does nothing on your own Mac", () => {
    dir.hosted = false;
    addTotalSpend(999);
    expect(totalAiBlock()).toBeNull();
    expect(fs.readdirSync(dir.path)).toEqual([]);
  });
});

describe("publicFetch", () => {
  it("knows public from private addresses", () => {
    for (const ip of ["8.8.8.8", "2606:4700::1111"]) expect(isPublicIp(ip)).toBe(true);
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "100.100.1.1", "::1", "fd12::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::"]) expect(isPublicIp(ip)).toBe(false);
  });
  it("refuses private links and redirects to them", async () => {
    const f = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1:3000/" } }));
    vi.stubGlobal("fetch", f);
    await expect(publicFetch("http://localhost:3000/")).rejects.toThrow(/public website/);
    expect(f).not.toHaveBeenCalled();
    await expect(publicFetch("http://8.8.8.8/")).rejects.toThrow(/public website/);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
