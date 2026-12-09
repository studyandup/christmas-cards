import type { FontId, Ink, TextSlot } from "@/lib/letter/model";
import { splitTextLines } from "./elementLayout";
import { slotCore, SLOTS } from "./slots";
import { layoutSlotText, SLOT_FONT_FRACTION, SLOT_LINE_HEIGHT } from "./slotText";

/** Rendering resolution: px per line of text. */
const FONT_PX = 96;
const LINE_HEIGHT = 1.35;
const PAD = 24;

/** CSS variables next/font defines in app/layout.tsx; serif uses system faces. */
const FONT_VARS: Record<FontId, string | null> = {
  "hand-en": "--font-caveat",
  "hand-zh": "--font-hand-zh",
  serif: null,
  wenkai: null,
  chunfeng: null,
  qiuhong: null,
  smiley: null,
};
/** Self-hosted faces (@font-face in globals.css) plus system fallbacks. */
const FALLBACK: Record<FontId, string> = {
  "hand-en": '"Caveat", cursive',
  "hand-zh": '"Kaiti SC", "STKaiti", cursive',
  serif: 'Georgia, "Songti SC", "STSong", serif',
  wenkai: '"LXGW WenKai Lite", "Kaiti SC", "STKaiti", serif',
  chunfeng: '"Chill ChunFeng", "Kaiti SC", "STKaiti", serif',
  qiuhong: '"Chill QiuHong", "Kaiti SC", "STKaiti", serif',
  smiley: '"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif',
};

export const INK_COLORS: Record<Ink, string> = {
  black: "#2b2623",
  red: "#a8322c",
  gold: "#c9a24a",
};

export function fontFamily(font: FontId): string {
  const cssVar = FONT_VARS[font];
  if (cssVar && typeof document !== "undefined") {
    const family = getComputedStyle(document.body).getPropertyValue(cssVar).trim();
    if (family) return `${family}, ${FALLBACK[font]}`;
  }
  return FALLBACK[font];
}

export interface TextImage {
  canvas: HTMLCanvasElement;
  /** width / height */
  aspect: number;
  lineCount: number;
}

/**
 * Draw a text element into a transparent canvas, centred line by line.
 * Waits for the web font so the first frame is not drawn in a fallback face.
 */
export async function renderTextImage(text: string, font: FontId, ink: Ink): Promise<TextImage> {
  const family = fontFamily(font);
  const spec = `500 ${FONT_PX}px ${family}`;
  try {
    await document.fonts.load(spec, text);
  } catch {
    /* draw with whatever face is available */
  }
  const lines = splitTextLines(text);
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("2D canvas unavailable: cannot draw text");
  measure.font = spec;
  const widest = Math.max(FONT_PX, ...lines.map((l) => measure.measureText(l).width));

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(widest + PAD * 2);
  canvas.height = Math.ceil(lines.length * FONT_PX * LINE_HEIGHT + PAD * 2);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable: cannot draw text");
  ctx.font = spec;
  ctx.fillStyle = INK_COLORS[ink];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    ctx.fillText(line, canvas.width / 2, PAD + (i + 0.5) * FONT_PX * LINE_HEIGHT);
  });
  return { canvas, aspect: canvas.width / canvas.height, lineCount: lines.length };
}

/** One line of text is this fraction of its face's height at scale 1. */
export const TEXT_LINE_FRACTION = 0.052;

/**
 * The slots' handwriting: system hands named in full, so the card's canvas and
 * the field typed into on top of it pick the very same face (no jump on focus).
 */
const SLOT_HAND = '"Bradley Hand", Noteworthy, "Hannotate SC", "HanziPen SC", "Kaiti SC", "Segoe Print", "Comic Sans MS", cursive';
const SLOT_SERIF = 'Georgia, "Songti SC", "STSong", serif';

export function slotFontFamily(font: FontId): string {
  if (font === "hand-en") return SLOT_HAND;
  if (font === "serif") return SLOT_SERIF;
  if (font === "wenkai" || font === "chunfeng" || font === "qiuhong" || font === "smiley") {
    return `${fontFamily(font)}, ${SLOT_HAND}`;
  }
  return `${fontFamily("hand-zh")}, ${SLOT_HAND}`;
}

/** Grey of the editor-only hints in empty slots. */
export const HINT_COLOR = "rgba(120, 113, 108, 0.55)";

/**
 * Draw a slot's text into a canvas the exact shape of its box (spec §6.1):
 * wrapped, shrunk to fit and aligned like the slot, top-aligned for the body
 * and vertically centred for the one-line slots.
 */
export async function renderSlotImage(
  text: string,
  slot: TextSlot,
  font: FontId,
  color: string,
  faceAspect: number,
  /** Empty slot in the editor: the placeholder in grey, the printed prefix still in ink. */
  hint = false,
): Promise<{ canvas: HTMLCanvasElement; aspect: number }> {
  const { prefix, suffix, placeholder } = SLOTS[slot];
  const core = hint ? placeholder : slotCore(slot, text);
  const coreColor = hint ? HINT_COLOR : color;
  text = prefix + core + suffix;
  const family = slotFontFamily(font);
  const spec = (px: number) => `500 ${px}px ${family}`;
  try {
    await document.fonts.load(spec(FONT_PX), text);
  } catch {
    /* draw with whatever face is available */
  }
  const measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) throw new Error("2D canvas unavailable: cannot draw text");
  measureCtx.font = spec(FONT_PX);
  const layout = layoutSlotText(text, slot, { measure: (l) => measureCtx.measureText(l).width / FONT_PX, faceAspect });

  const { box, align, multiline } = SLOTS[slot];
  const pxPerUnit = FONT_PX / SLOT_FONT_FRACTION[slot];
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((box.x1 - box.x0) * faceAspect * pxPerUnit);
  canvas.height = Math.ceil((box.y1 - box.y0) * pxPerUnit);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable: cannot draw text");
  const px = FONT_PX * layout.fontScale;
  const lineH = px * SLOT_LINE_HEIGHT;
  ctx.font = spec(px);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  const top = multiline ? 0 : (canvas.height - layout.lines.length * lineH) / 2;
  if (multiline) {
    ctx.fillStyle = coreColor;
    const x = align === "left" ? 0 : canvas.width;
    layout.lines.forEach((line, i) => ctx.fillText(line, x, top + (i + 0.5) * lineH));
  } else {
    // One line in up to three inks: printed prefix · the sender's words · suffix.
    const parts: [string, string][] = [[prefix, color], [core, coreColor], [suffix, hint ? HINT_COLOR : color]];
    const total = parts.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
    let x = align === "left" ? 0 : canvas.width - total;
    ctx.textAlign = "left";
    for (const [t, c] of parts) {
      ctx.fillStyle = c;
      ctx.fillText(t, x, top + lineH / 2);
      x += ctx.measureText(t).width;
    }
  }
  return { canvas, aspect: canvas.width / canvas.height };
}
