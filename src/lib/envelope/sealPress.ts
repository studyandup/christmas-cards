/** Wax seal timings (spec §4.5, tap-to-seal). */
export const SPREAD_MS = 650;
export const COOL_MS = 1100;
export const BREAK_MS = 700;

export type SealStage = "idle" | "spreading" | "cooling" | "sealed" | "breaking" | "broken";

export interface SealState {
  stage: SealStage;
  /** ms spent in the current stage. */
  t: number;
}

export type SealEvent = { type: "press" } | { type: "release" } | { type: "break" } | { type: "tick"; dt: number };

export function initialSeal(stage: "idle" | "sealed"): SealState {
  return { stage, t: 0 };
}

const at = (stage: SealStage): SealState => ({ stage, t: 0 });

/**
 * Tap-to-seal wax seal: one tap commits immediately, then the wax spreads
 * and cools into the finished seal. Reduced motion skips straight to the
 * end of each animation.
 *
 * This used to be press-and-hold for 1 second, but on phones the system
 * long-press menu (copy / search / ask AI) kept interrupting the hold and
 * resetting progress, so the seal was nearly impossible to stamp. A tap
 * cannot be interrupted that way, and the host element also blocks the
 * context menu and the iOS touch callout as a second layer.
 */
export function sealPressStep(state: SealState, event: SealEvent, reducedMotion = false): SealState {
  switch (event.type) {
    case "press":
      return state.stage === "idle" ? (reducedMotion ? at("sealed") : at("spreading")) : state;
    case "release":
      // Nothing to cancel any more: the tap already committed the seal.
      return state;
    case "break":
      if (state.stage !== "sealed") return state;
      return reducedMotion ? at("broken") : at("breaking");
    case "tick": {
      const t = state.t + event.dt;
      switch (state.stage) {
        case "spreading":
          return t < SPREAD_MS ? { stage: "spreading", t } : at("cooling");
        case "cooling":
          return t < COOL_MS ? { stage: "cooling", t } : at("sealed");
        case "breaking":
          return t < BREAK_MS ? { stage: "breaking", t } : at("broken");
        default:
          return state;
      }
    }
  }
}

export interface SealVisual {
  /** 1 once the tap has committed the seal. */
  press: number;
  /** 0..1 how far the wax has spread (1 once sealed). */
  spread: number;
  /** 0 hot and glossy → 1 set. */
  cool: number;
  /** 0..1 how far the broken halves have fallen away. */
  crack: number;
}

export function sealVisual(s: SealState): SealVisual {
  const done = { press: 1, spread: 1, cool: 1, crack: 0 };
  switch (s.stage) {
    case "idle":
      return { press: 0, spread: 0, cool: 0, crack: 0 };
    case "spreading":
      return { press: 1, spread: s.t / SPREAD_MS, cool: 0, crack: 0 };
    case "cooling":
      return { press: 1, spread: 1, cool: s.t / COOL_MS, crack: 0 };
    case "sealed":
      return done;
    case "breaking":
      return { ...done, crack: s.t / BREAK_MS };
    case "broken":
      return { ...done, crack: 1 };
  }
}
