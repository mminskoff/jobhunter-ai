import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_DAYS, endAllSessions, endSession, findSession, startSession } from "@/lib/accounts/sessions";
import { accountsOn } from "@/lib/accounts/supabase";
import { passwordProblem } from "@/lib/forms";
import { claimLoginTry } from "@/lib/hosted-limits";
import { pickProfile, profileForLogin, type ProfileEntry } from "@/lib/profiles/registry";

let dir = "", file = "";
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "sessions-")); file = path.join(dir, "s.json"); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); vi.unstubAllEnvs(); });
const elena = { id: "u1", email: "elena@example.com" };

describe("login sessions", () => {
  it("never saves the browser's key itself", () => {
    const t = startSession(file, elena);
    expect(findSession(file, t)?.userId).toBe("u1");
    expect(fs.readFileSync(file, "utf8")).not.toContain(t);
  });
  it("end on time, on log out, and everywhere after a password change", () => {
    const now = Date.now();
    const a = startSession(file, elena, now), b = startSession(file, elena, now), other = startSession(file, { id: "u2", email: "sam@example.com" }, now);
    expect(findSession(file, a, now + (SESSION_DAYS + 1) * 86_400_000)).toBeNull();
    endSession(file, a);
    expect(findSession(file, a)).toBeNull();
    expect(findSession(file, b)).not.toBeNull();
    endAllSessions(file, "u1");
    expect(findSession(file, b)).toBeNull();
    expect(findSession(file, other)).not.toBeNull();
  });
  it("made-up keys don't work", () => {
    for (const t of ["", "nope", "__proto__", undefined]) expect(findSession(file, t)).toBeNull();
  });
});

describe("which profile a browser may open", () => {
  const p = (id: string, more: Partial<ProfileEntry> = {}): ProfileEntry => ({ id, name: id, createdAt: "", ...more });
  const all = [p("owned", { userId: "u1" }), p("guest"), p("waiting", { pendingUserId: "u3" })];
  it("a login opens only its own", () => {
    expect(pickProfile(all, { userId: "u1" }, "guest")).toBe("owned");
    expect(pickProfile(all, { userId: "u9" }, "guest")).toBeNull();
  });
  it("without a login, a browser opens only a profile nobody has claimed", () => {
    expect(pickProfile(all, null, "guest")).toBe("guest");
    expect(pickProfile(all, null, "waiting")).toBe("waiting");
    expect(pickProfile(all, null, "owned")).toBeNull();
    expect(pickProfile(all, null, "nope")).toBeNull();
  });
  it("logging in connects the browser's profile only when nobody else has a claim to it", () => {
    const id = (user: string, guest?: string) => profileForLogin(all, user, guest)?.id;
    expect(id("u9", "guest")).toBe("guest");
    expect(id("u1", "guest")).toBe("owned");
    expect(id("u3", "guest")).toBe("waiting");
    expect(id("u9", "owned")).toBeUndefined();
    expect(id("u9", "waiting")).toBeUndefined();
    expect(id("u9")).toBeUndefined();
  });
});

describe("logins", () => {
  it("are off unless it's the hosted copy and both settings are there", () => {
    vi.stubEnv("JOBHUNTER_HOSTED", "1"); vi.stubEnv("SUPABASE_URL", "https://x.supabase.co"); vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    expect(accountsOn()).toBe(false);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "k");
    expect(accountsOn()).toBe(true);
    vi.stubEnv("JOBHUNTER_HOSTED", "");
    expect(accountsOn()).toBe(false);
  });
  it("slow down guessing", () => {
    vi.stubEnv("JOBHUNTER_HOSTED", "1");
    const t = Date.now();
    for (let i = 0; i < 8; i++) claimLoginTry("login", "a@example.com", t);
    expect(() => claimLoginTry("login", "a@example.com", t)).toThrow(/Too many/);
    expect(() => claimLoginTry("login", "b@example.com", t)).not.toThrow();
    expect(() => claimLoginTry("login", "a@example.com", t + 901_000)).not.toThrow();
  });
  it("passwords need 8 characters", () => {
    expect(passwordProblem("1234567")).toMatch(/1 more character\./);
    expect(passwordProblem("12345678")).toBeUndefined();
    expect(passwordProblem("a".repeat(73))).toMatch(/too long/);
  });
});
