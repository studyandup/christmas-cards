import { describe, expect, it } from "vitest";
import { sendLetterSchema } from "./schema";

const draft = {
  templateId: "winter-moonlight",
  paper: "kraft",
  envelopeColor: "sage",
  seal: { color: "gold", stamp: "star" },
  recipientName: "小雪",
  elements: [],
  audioUrl: null,
  audioName: null,
  deliverAt: "2026-12-23T16:00:00.000Z",
  outboxId: null,
};

describe("letter access options", () => {
  it("defaults older clients to unlimited views and no expiry", () => {
    const result = sendLetterSchema.parse(draft);
    expect(result.maxOpens).toBeNull();
    expect(result.expiresInDays).toBeNull();
  });

  it("accepts supported open counts and validity windows", () => {
    const result = sendLetterSchema.parse({ ...draft, maxOpens: 3, expiresInDays: 30 });
    expect(result.maxOpens).toBe(3);
    expect(result.expiresInDays).toBe(30);
  });

  it("rejects unsupported values rather than silently changing the limit", () => {
    expect(sendLetterSchema.safeParse({ ...draft, maxOpens: 2 }).success).toBe(false);
    expect(sendLetterSchema.safeParse({ ...draft, expiresInDays: 365 }).success).toBe(false);
  });
});
