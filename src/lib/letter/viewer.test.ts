import { describe, expect, it } from "vitest";
import type { PublicLetter } from "./model";
import { viewerStage } from "./viewer";

const base: PublicLetter = {
  id: "L1",
  status: "in-transit",
  recipientName: "小雪",
  envelopeColor: "ivory",
  seal: { color: "red", stamp: "star" },
  deliverAt: "2026-12-23T16:00:00.000Z",
  openCount: 0,
  maxOpens: null,
  expiresAt: null,
  templateId: "winter-moonlight",
  paper: "cold-press",
  content: null,
};
const content = { templateId: "winter-moonlight" as const, paper: "cold-press" as const, elements: [], audioUrl: null, audioName: null };

describe("viewerStage", () => {
  it("shows the travelling envelope before delivery", () => {
    expect(viewerStage(base, new Date("2026-12-20T00:00:00Z"), false)).toBe("transit");
  });

  it("asks to refetch once the delivery time passes while the page is open", () => {
    expect(viewerStage(base, new Date("2026-12-24T00:00:00Z"), false)).toBe("refetch");
  });

  it("shows the sealed envelope after delivery until this visit opens it", () => {
    expect(viewerStage({ ...base, status: "opened" }, new Date("2026-12-24T00:00:00Z"), false)).toBe("sealed");
  });

  it("shows the card only after a successful counted open", () => {
    expect(viewerStage({ ...base, status: "opened", content }, new Date("2026-12-24T00:00:00Z"), true)).toBe("card");
  });

  it("says when the sender took the letter back", () => {
    expect(viewerStage({ ...base, status: "recalled" }, new Date("2026-12-24T00:00:00Z"), false)).toBe("recalled");
  });

  it("blocks a link once its view allowance is exhausted", () => {
    expect(viewerStage({ ...base, status: "limit-reached", openCount: 1, maxOpens: 1 }, new Date("2026-12-24T00:00:00Z"), false)).toBe("limit-reached");
  });

  it("blocks a link after its validity period", () => {
    expect(viewerStage({ ...base, status: "expired" }, new Date("2026-12-24T00:00:00Z"), false)).toBe("expired");
  });
});
