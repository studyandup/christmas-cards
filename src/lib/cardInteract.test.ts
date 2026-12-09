import { describe, expect, it } from "vitest";
import { isTapGesture, tapSlopPx } from "./cardInteract";

describe("isTapGesture: a phone tap still counts as a tap", () => {
  it("keeps the tight mouse budget", () => {
    expect(isTapGesture(3, 200, "mouse")).toBe(true);
    expect(isTapGesture(12, 200, "mouse")).toBe(false);
  });

  it("accepts fingertip drift on touch", () => {
    // A fingertip rolls as it lands and lifts: 10-15px of drift is a tap,
    // not a drag. The old 7px budget swallowed these and the card cover
    // would not open on phones.
    expect(isTapGesture(12, 250, "touch")).toBe(true);
    expect(isTapGesture(17, 700, "touch")).toBe(true);
  });

  it("still rejects real touch drags and long presses", () => {
    expect(isTapGesture(40, 250, "touch")).toBe(false);
    expect(isTapGesture(4, 1200, "touch")).toBe(false);
  });

  it("defaults to the mouse budget without a pointer type", () => {
    expect(tapSlopPx(undefined)).toBe(7);
    expect(isTapGesture(12, 200)).toBe(false);
  });
});
