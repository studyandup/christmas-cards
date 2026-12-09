import type { CardTemplate } from "@/lib/types";

/**
 * Home gallery filters (colour family + style). The colour family is derived
 * from each template's accent colour hue, so cards added later classify
 * themselves; the style comes from a small map with a "经典" fallback.
 */

export type CardTone = "暖金" | "墨绿" | "酒红" | "冷蓝" | "其他";
export type CardStyle = "梦幻" | "森林" | "礼物" | "雪夜" | "经典";

const STYLE_MAP: Partial<Record<string, CardStyle>> = {
  "winter-moonlight": "梦幻",
  "forest-letter": "森林",
  "gift-atelier": "礼物",
  "snow-town": "雪夜",
};

export const CARD_TONES: CardTone[] = ["暖金", "墨绿", "酒红", "冷蓝"];
export const CARD_STYLES: CardStyle[] = ["梦幻", "森林", "礼物", "雪夜", "经典"];

function hueOf(hex: string): number | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const r = parseInt(m[1].slice(0, 2), 16) / 255;
  const g = parseInt(m[1].slice(2, 4), 16) / 255;
  const b = parseInt(m[1].slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h =
    max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return h;
}

/** Bucket an accent colour into its family: golds ~40°, greens ~140°, reds ~0°, blues ~215°. */
export function toneOf(template: CardTemplate): CardTone {
  const h = hueOf(template.accentColor);
  if (h === null) return "其他";
  if (h < 15 || h >= 345) return "酒红";
  if (h < 70) return "暖金";
  if (h < 170) return "墨绿";
  if (h < 260) return "冷蓝";
  return "其他";
}

export function styleOf(template: CardTemplate): CardStyle {
  return STYLE_MAP[template.id] ?? "经典";
}

export interface CardFilter {
  tone: CardTone | "全部";
  style: CardStyle | "全部";
}

export function filterTemplates(templates: CardTemplate[], filter: CardFilter): CardTemplate[] {
  return templates.filter(
    (t) => (filter.tone === "全部" || toneOf(t) === filter.tone) && (filter.style === "全部" || styleOf(t) === filter.style),
  );
}
