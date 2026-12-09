import { describe, expect, it } from "vitest";
import { filterTemplates, styleOf, toneOf } from "./cardFilters";
import { CARD_TEMPLATES } from "./templates";

describe("card filters", () => {
  it("derives the colour family from the accent colour", () => {
    const byId = Object.fromEntries(CARD_TEMPLATES.map((t) => [t.id, t]));
    expect(toneOf(byId["winter-moonlight"])).toBe("暖金");
    expect(toneOf(byId["forest-letter"])).toBe("墨绿");
    expect(toneOf(byId["gift-atelier"])).toBe("酒红");
    expect(toneOf(byId["snow-town"])).toBe("冷蓝");
    // The four newer cards classify themselves from their accent hue.
    expect(toneOf(byId["candlelight-noel"])).toBe("暖金");
    expect(toneOf(byId["gingerbread-house"])).toBe("暖金");
    expect(toneOf(byId["reindeer-flight"])).toBe("冷蓝");
    expect(toneOf(byId["aurora-night"])).toBe("冷蓝");
  });

  it("maps the four known styles and falls back to 经典", () => {
    expect(styleOf(CARD_TEMPLATES[0])).toBe("梦幻");
    expect(styleOf({ ...CARD_TEMPLATES[0], id: "first-snow" })).toBe("经典");
    expect(styleOf({ ...CARD_TEMPLATES[0], id: "aurora-night" })).toBe("经典");
  });

  it("filters by tone and style, and passes everything through on 全部", () => {
    expect(filterTemplates(CARD_TEMPLATES, { tone: "全部", style: "全部" })).toHaveLength(8);
    expect(filterTemplates(CARD_TEMPLATES, { tone: "暖金", style: "全部" }).map((t) => t.id)).toEqual([
      "winter-moonlight",
      "candlelight-noel",
      "gingerbread-house",
    ]);
    expect(filterTemplates(CARD_TEMPLATES, { tone: "全部", style: "雪夜" }).map((t) => t.id)).toEqual(["snow-town"]);
    expect(filterTemplates(CARD_TEMPLATES, { tone: "暖金", style: "雪夜" })).toHaveLength(0);
  });
});
