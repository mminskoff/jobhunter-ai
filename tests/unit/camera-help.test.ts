import { describe, expect, it } from "vitest";
import { cameraHelp } from "@/lib/practice/camera-help";

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)";
const chrome = `${mac} Chrome/143.0.0.0 Safari/537.36`;
const safari = `${mac} Version/26.0 Safari/605.1.15`;

describe("camera help", () => {
  it("points at the Mac's settings when the computer is the one blocking", () => {
    const t = cameraHelp("NotAllowedError", "Permission denied by system", chrome);
    expect(t).toContain("Your Mac is blocking");
    expect(t).toContain("quit Chrome");
  });
  it("gives each browser its own steps when the site is blocked", () => {
    expect(cameraHelp("NotAllowedError", "Permission denied", chrome)).toContain("left of the web address");
    expect(cameraHelp("NotAllowedError", "", safari)).toContain("Settings for This Website");
    expect(cameraHelp("NotAllowedError", "", "Mozilla/5.0 (iPhone) Version/26.0 Mobile Safari/604.1")).not.toContain("Mac");
  });
  it("explains a missing or busy camera", () => {
    expect(cameraHelp("NotFoundError", "", chrome)).toContain("couldn't find");
    expect(cameraHelp("NotReadableError", "", chrome)).toContain("Another app");
  });
});
