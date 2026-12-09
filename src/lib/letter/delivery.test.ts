import { describe, expect, it } from "vitest";
import type { Letter } from "./model";
import { letterStatus, toPublicLetter } from "./delivery";

const letter: Letter = {
  id: "letter-001",
  outboxId: "private-outbox-001",
  templateId: "winter-moonlight",
  paper: "kraft",
  envelopeColor: "sage",
  seal: { color: "gold", stamp: "star" },
  recipientName: "小雪",
  elements: [],
  audioUrl: null,
  audioName: null,
  deliverAt: "2026-12-23T16:00:00.000Z",
  createdAt: "2026-12-10T04:00:00.000Z",
  openedAt: null,
  recalledAt: null,
  openCount: 0,
  maxOpens: null,
  expiresAt: null,
};

const AFTER_DELIVERY = new Date("2026-12-24T00:00:00.000Z");

describe("letter access status", () => {
  it("does not expose card content from the ordinary GET representation", () => {
    const publicLetter = toPublicLetter({ ...letter, openCount: 1, openedAt: AFTER_DELIVERY.toISOString() }, AFTER_DELIVERY);
    expect(publicLetter.status).toBe("opened");
    expect(publicLetter.content).toBeNull();
  });

  it("includes card content only for a successful counted open response", () => {
    const publicLetter = toPublicLetter({ ...letter, openCount: 1, openedAt: AFTER_DELIVERY.toISOString() }, AFTER_DELIVERY, true);
    expect(publicLetter.content?.templateId).toBe("winter-moonlight");
  });

  it("reports the limit as reached when the maximum count is consumed", () => {
    expect(letterStatus({ ...letter, maxOpens: 1, openCount: 1 }, AFTER_DELIVERY)).toBe("limit-reached");
  });

  it("reports expiry before the open limit", () => {
    expect(letterStatus({
      ...letter,
      maxOpens: 1,
      openCount: 1,
      expiresAt: "2026-12-23T18:00:00.000Z",
    }, AFTER_DELIVERY)).toBe("expired");
  });

  it("keeps recall as the final state even if another limit also applies", () => {
    expect(letterStatus({
      ...letter,
      recalledAt: "2026-12-20T00:00:00.000Z",
      maxOpens: 1,
      openCount: 1,
    }, AFTER_DELIVERY)).toBe("recalled");
  });
});
