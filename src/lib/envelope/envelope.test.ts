import { describe, expect, it } from "vitest";
import { BREAK_MS, COOL_MS, initialSeal, sealPressStep, sealVisual, SPREAD_MS, type SealState } from "./sealPress";
import { STAMP_IDS } from "@/lib/letter/model";
import { stampPath } from "./stamps";

const tick = (s: SealState, ms: number, reduced = false) => sealPressStep(s, { type: "tick", dt: ms }, reduced);

describe("sealPressStep", () => {
  it("seals on one tap: no hold, letting go cannot cancel it", () => {
    let s = sealPressStep(initialSeal("idle"), { type: "press" });
    expect(s.stage).toBe("spreading");
    s = sealPressStep(s, { type: "release" });
    expect(s.stage).toBe("spreading");
    s = tick(s, SPREAD_MS);
    expect(s.stage).toBe("cooling");
    s = tick(s, COOL_MS);
    expect(s.stage).toBe("sealed");
  });

  it("ignores extra taps once the seal has started", () => {
    let s = sealPressStep(initialSeal("idle"), { type: "press" });
    s = tick(s, SPREAD_MS);
    s = tick(s, COOL_MS);
    expect(s.stage).toBe("sealed");
    expect(sealPressStep(s, { type: "press" }).stage).toBe("sealed");
  });

  it("only breaks a sealed seal", () => {
    expect(sealPressStep(initialSeal("idle"), { type: "break" }).stage).toBe("idle");
    let s = sealPressStep(initialSeal("sealed"), { type: "break" });
    expect(s.stage).toBe("breaking");
    s = tick(s, BREAK_MS);
    expect(s.stage).toBe("broken");
  });

  it("skips the animations under reduced motion", () => {
    const s = sealPressStep(initialSeal("idle"), { type: "press" }, true);
    expect(s.stage).toBe("sealed");
    expect(sealPressStep(s, { type: "break" }, true).stage).toBe("broken");
  });

  it("reports the tap as committed for the seal ring", () => {
    const s = sealPressStep(initialSeal("idle"), { type: "press" });
    expect(sealVisual(s).press).toBe(1);
    expect(sealVisual(initialSeal("idle")).press).toBe(0);
  });
});

describe("stampPath", () => {
  it("has a design for every stamp except initials", () => {
    for (const id of STAMP_IDS) {
      if (id === "initials") continue;
      expect(stampPath(id).length).toBeGreaterThan(10);
    }
  });
});
