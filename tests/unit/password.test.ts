import { describe, expect, it } from "vitest";
import { loosePassword } from "@/middleware";

const real = "abcde-fghij-0123";

describe("loosePassword", () => {
  it("accepts the ways people mistype or paste it", () => {
    for (const typed of [
      real,
      "Abcde-fghij-0123", // phone capitalized the first letter
      "abcde-fghij-0123 ", // space after autocorrect
      "abcde-fghij-0123\n", // pasted with a line break
      "\u200babcde-fghij-0123", // hidden character from a message
      "abcde–fghij–0123", // dashes turned into en dashes
      "JOBHUNTER_PASSWORD=abcde-fghij-0123", // whole line copied
      "abcde-fghIj-O123", // I for i, O for 0
    ]) {
      expect(loosePassword(typed)).toBe(loosePassword(real));
    }
  });

  it("still rejects a different password", () => {
    expect(loosePassword("abcde-fghij-0124")).not.toBe(loosePassword(real));
    expect(loosePassword("")).not.toBe(loosePassword(real));
  });
});
