import { afterEach, describe, expect, it, vi } from "vitest";
import { mouth, moveMouth, shapeAt, type MouthShape } from "@/components/bounce/face";

afterEach(() => vi.useRealTimers());

describe("Bounce's mouth", () => {
  it("makes a shape for each sound, and shuts between words", () => {
    expect([..."aeopt ."].map((_, i) => shapeAt("aeopt .", i))).toEqual(["open", "wide", "round", "shut", "small", "shut", "shut"]);
    expect(shapeAt("hi", 99)).toBe("shut");
  });
  it("follows the voice, jumps to the word it's on, and shuts when it stops", () => {
    vi.useFakeTimers();
    const seen: MouthShape[] = [];
    const off = mouth.on((s) => seen.push(s));
    const lips = moveMouth("mmmmmmmmmm aaaaaaaaaa");
    vi.advanceTimersByTime(240);
    expect(new Set(seen)).toEqual(new Set(["shut"]));
    lips.word(11);
    vi.advanceTimersByTime(80);
    expect(seen.at(-1)).toBe("open");
    lips.stop();
    expect(seen.at(-1)).toBe("shut");
    const n = seen.length;
    vi.advanceTimersByTime(1000);
    expect(seen).toHaveLength(n);
    off();
  });
});
