import { describe, expect, it } from "vitest";
import { ALL_GREETINGS, GREETING_GROUPS } from "./greetings";

describe("greeting library", () => {
  it("has 12 greetings in 4 groups of 3", () => {
    expect(GREETING_GROUPS.map((g) => g.label)).toEqual(["圣诞", "新年", "友情", "家人"]);
    expect(GREETING_GROUPS.every((g) => g.items.length === 3)).toBe(true);
    expect(ALL_GREETINGS).toHaveLength(12);
    expect(new Set(ALL_GREETINGS).size).toBe(12);
  });
});
