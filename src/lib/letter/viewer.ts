import type { PublicLetter } from "./model";

export type ViewerStage =
  | "transit"
  | "refetch"
  | "sealed"
  | "card"
  | "recalled"
  | "limit-reached"
  | "expired";

/**
 * A GET response never contains card content. A successful open action returns
 * the body once and moves this visit to the card stage.
 */
export function viewerStage(letter: PublicLetter, now: Date, sealBroken: boolean): ViewerStage {
  if (letter.status === "recalled") return "recalled";
  if (letter.status === "limit-reached") return "limit-reached";
  if (letter.status === "expired") return "expired";
  if (letter.status === "in-transit") {
    return new Date(letter.deliverAt).getTime() <= now.getTime() ? "refetch" : "transit";
  }
  return sealBroken && letter.content ? "card" : "sealed";
}
