import { describe, expect, it } from "vitest";
import { placeOf } from "@/lib/geo";
import { suggestPlaces } from "@/lib/places";

describe("suggestPlaces", () => {
  it("puts big cities first", () => {
    expect(suggestPlaces("Ne")[0]).toBe("New York, NY");
    expect(suggestPlaces("newark")[0]).toBe("Newark, NJ");
    expect(suggestPlaces("bos")[0]).toBe("Boston, MA");
  });
  it("understands states, nicknames, St. and ZIP codes", () => {
    expect(suggestPlaces("Newark, d")[0]).toBe("Newark, DE");
    expect(suggestPlaces("Portland, Maine")[0]).toBe("Portland, ME");
    expect(suggestPlaces("nyc")[0]).toBe("New York, NY");
    expect(suggestPlaces("St. Lou")[0]).toBe("Saint Louis, MO");
    expect(suggestPlaces("07102")).toEqual(["Newark, NJ 07102"]);
  });
  it("stays quiet for one letter or nonsense", () => {
    expect(suggestPlaces("n")).toEqual([]);
    expect(suggestPlaces("zzzzq")).toEqual([]);
  });
  it("only suggests places the distance check can find", () => {
    for (const q of ["ne", "san", "st", "por", "0710"]) for (const p of suggestPlaces(q)) expect(placeOf(p), p).not.toBeNull();
  });
});
