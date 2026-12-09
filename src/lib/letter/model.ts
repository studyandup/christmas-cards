import type { CardTemplateId } from "@/lib/types";

/** The two inside surfaces a sender can decorate (spec §4.3). */
export type Face = "inside-left" | "inside-right";
export type Ink = "black" | "red" | "gold";
export type FontId = "hand-en" | "hand-zh" | "serif" | "wenkai" | "chunfeng" | "qiuhong" | "smiley";

/** The fixed places text goes on the inside-right page (mobile editor spec §6). */
export const TEXT_SLOTS = ["greeting", "body", "signature"] as const;
export type TextSlot = (typeof TEXT_SLOTS)[number];

export const PAPER_STOCK_IDS = ["cold-press", "kraft", "pearl", "linen", "parchment", "sage", "blush"] as const;
export type PaperStock = (typeof PAPER_STOCK_IDS)[number];

export const ENVELOPE_COLORS = ["ivory", "kraft", "sage", "midnight"] as const;
export type EnvelopeColor = (typeof ENVELOPE_COLORS)[number];

export const SEAL_COLORS = ["red", "green", "gold", "navy"] as const;
export type SealColor = (typeof SEAL_COLORS)[number];

export const STAMP_IDS = ["snowflake", "star", "holly", "reindeer", "gift", "initials"] as const;
export type StampId = (typeof STAMP_IDS)[number];

/** Sticker ids from the winter set (spec appendix A), plus the second batch. */
export const STICKER_IDS = [
  "star-gold",
  "sparkles",
  "bell",
  "moon",
  "snowflake",
  "cloud",
  "holly",
  "pine-tree",
  "gift",
  "bow",
  "gingerbread",
  "stocking",
  "candy-cane",
  "snowman",
  "wreath",
  "candle",
  "reindeer",
  "santa-hat",
  "ornament",
  "hot-cocoa",
  "mittens",
  "penguin",
] as const;
export type StickerId = (typeof STICKER_IDS)[number];

/** 用户上传的照片贴纸 id 形如 photo_xxxx。 */
export const PHOTO_STICKER_PREFIX = "photo_";

/** 任意合法的贴纸 id：内置贴纸，或用户上传的照片贴纸。 */
export function isStickerId(v: string): boolean {
  if ((STICKER_IDS as readonly string[]).includes(v)) return true;
  return /^photo_[A-Za-z0-9_-]{8,32}$/.test(v);
}

export const LIMITS = {
  stickersPerFace: 20,
  textsPerFace: 5,
  textLength: 200,
  /** Greeting and signature are one short line each. */
  slotLineLength: 40,
  recipientLength: 40,
  minScale: 0.2,
  maxScale: 3,
} as const;

/** Available sender-selected access limits. Null means unlimited. */
export type MaxOpenCount = 1 | 3 | 5 | 10 | null;
export type ExpiryDays = 1 | 7 | 30 | 90 | null;

/** Where an element sits on its face; x/y are 0..1 of the face's size. */
export interface Placement {
  face: Face;
  x: number;
  y: number;
  scale: number;
  rotation: number; // radians
  z: number;
}

export type CardElement =
  | ({ kind: "sticker"; stickerId: string } & Placement)
  | ({ kind: "text"; text: string; font: FontId; ink: Ink; slot?: TextSlot } & Placement);

export interface Seal {
  color: SealColor;
  stamp: StampId;
  initials?: string;
}

/** Everything the sender authors; what the editor keeps as a draft. */
export interface LetterDraft {
  templateId: CardTemplateId;
  paper: PaperStock;
  envelopeColor: EnvelopeColor;
  seal: Seal;
  recipientName: string;
  elements: CardElement[];
  audioUrl: string | null;
  audioName: string | null;
}

/** A sent letter as stored. outboxId is the sender's secret. */
export interface Letter extends LetterDraft {
  id: string;
  outboxId: string;
  deliverAt: string;
  createdAt: string;
  openedAt: string | null;
  recalledAt: string | null;
  openCount: number;
  maxOpens: MaxOpenCount;
  expiresAt: string | null;
}

export type LetterStatus =
  | "in-transit"
  | "delivered"
  | "opened"
  | "recalled"
  | "limit-reached"
  | "expired";

export type DeliveryChoice =
  | { kind: "now" }
  | { kind: "christmas-eve" }
  | { kind: "christmas" }
  | { kind: "date"; date: string }; // YYYY-MM-DD, sender's local calendar

/** What a recipient may see. Card content is returned only by a successful open action. */
export interface PublicLetter {
  id: string;
  status: LetterStatus;
  recipientName: string;
  envelopeColor: EnvelopeColor;
  seal: Seal;
  deliverAt: string;
  openCount: number;
  maxOpens: MaxOpenCount;
  expiresAt: string | null;
  /**
   * The card design, visible before the open: the envelope scene needs the
   * real cover and paper from the first fetch, so neither changes when the
   * successful open returns the content. A changing cover or paper remounts
   * the envelope scene mid-break and the letter never opens.
   */
  templateId: CardTemplateId;
  paper: PaperStock;
  content: {
    templateId: CardTemplateId;
    paper: PaperStock;
    elements: CardElement[];
    audioUrl: string | null;
    audioName: string | null;
  } | null;
}

/** One row of the sender's outbox. */
export interface OutboxEntry {
  id: string;
  recipientName: string;
  createdAt: string;
  deliverAt: string;
  openedAt: string | null;
  openCount: number;
  maxOpens: MaxOpenCount;
  expiresAt: string | null;
  status: LetterStatus;
}
