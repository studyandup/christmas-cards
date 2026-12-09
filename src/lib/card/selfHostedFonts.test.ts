import { describe, expect, it } from "vitest";
import { existsSync, statSync } from "node:fs";
import { fontFamily, slotFontFamily } from "./textCanvas";

const SELF_HOSTED = [
  { id: "wenkai", file: "lxgw-wenkai-lite.woff2", family: "LXGW WenKai Lite" },
  { id: "chunfeng", file: "chill-chunfeng.woff2", family: "Chill ChunFeng" },
  { id: "qiuhong", file: "chill-qiuhong.woff2", family: "Chill QiuHong" },
  { id: "smiley", file: "smiley-sans.woff2", family: "Smiley Sans" },
] as const;

describe("self-hosted fonts", () => {
  it("ships a woff2 file for every new font", () => {
    for (const f of SELF_HOSTED) {
      const path = `public/assets/fonts/${f.file}`;
      expect(existsSync(path)).toBe(true);
      // Full, unsubsetted faces: each file must hold thousands of glyphs.
      expect(statSync(path).size).toBeGreaterThan(1_000_000);
    }
  });

  it("maps each new font id to its self-hosted family (no Google Fonts)", () => {
    for (const f of SELF_HOSTED) {
      expect(fontFamily(f.id)).toContain(`"${f.family}"`);
      expect(slotFontFamily(f.id)).toContain(`"${f.family}"`);
    }
  });
});
