import { describe, expect, it } from "vitest";
import { classifyField, pickOption, selfIdKind } from "@/lib/apps/fill-dom";

describe("voluntary self-identification questions", () => {
  it("recognizes which question a field asks", () => {
    expect(selfIdKind("gender | eeo[gender]")).toBe("gender");
    expect(selfIdKind("please identify your race | race")).toBe("race");
    expect(selfIdKind("race/ethnicity (including hispanic or latino)")).toBe("race");
    expect(selfIdKind("are you hispanic/latino?")).toBe("hispanic");
    expect(selfIdKind("veteran status | eeo[veteran_status]")).toBe("veteran");
    expect(selfIdKind("disability status")).toBe("disability");
    expect(selfIdKind("sexual orientation")).toBeNull();
    expect(selfIdKind("are you transgender?")).toBeNull();
  });

  it("answers selects and choice groups, but leaves text boxes and other sensitive questions alone", () => {
    expect(classifyField({ tag: "select", type: "select", descriptor: "gender" })).toBe("self:gender");
    expect(classifyField({ tag: "input", type: "radio", descriptor: "veteran status | i am not a protected veteran" })).toBe("self:veteran");
    expect(classifyField({ tag: "input", type: "text", descriptor: "gender" })).toBe("sensitive");
    expect(classifyField({ tag: "select", type: "select", descriptor: "are you authorized to work in the us?" })).toBe("sensitive");
    expect(classifyField({ tag: "select", type: "select", descriptor: "sexual orientation" })).toBe("sensitive");
  });

  it("picks the option matching the saved answer", () => {
    const gender = ["Select…", "Female", "Male", "Non-binary", "I don't wish to answer"];
    expect(pickOption("gender", "male", gender)).toBe(2); // not "Female"
    expect(pickOption("gender", "decline", gender)).toBe(4);
    const race = ["Please select", "American Indian or Alaskan Native", "Asian", "Black or African American", "Hispanic or Latino", "White (Not Hispanic or Latino)", "Two or More Races", "Decline To Self Identify"];
    expect(pickOption("race", "white", race)).toBe(5);
    const vet = ["I am a veteran", "I identify as one or more of the classifications of protected veteran", "I am not a protected veteran", "I don't wish to answer"];
    expect(pickOption("veteran", "not", vet)).toBe(2);
    const dis = ["Yes, I have a disability (or previously had a disability)", "No, I do not have a disability and have not had one in the past", "I do not want to answer"];
    expect(pickOption("disability", "no", dis)).toBe(1);
    expect(pickOption("disability", "decline", dis)).toBe(2);
    expect(pickOption("hispanic", "no", ["Yes", "No", "Decline to self-identify"])).toBe(1);
  });

  it("returns -1 when nothing matches, so the question is left for you", () => {
    expect(pickOption("gender", "male", ["Select…", "Woman", "Prefer to self-describe"])).toBe(-1);
    expect(pickOption("race", "", ["White"])).toBe(-1);
  });
});
