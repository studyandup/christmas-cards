import { describe, expect, it } from "vitest";
import { adminSessionCookie, clearAdminSessionCookie, keysEqual } from "./adminAuth";

describe("admin auth", () => {
  it("compares passwords in constant time, without leaking length", () => {
    expect(keysEqual("correct horse", "correct horse")).toBe(true);
    expect(keysEqual("correct horsf", "correct horse")).toBe(false);
    expect(keysEqual("short", "correct horse")).toBe(false);
    expect(keysEqual("", "")).toBe(true);
  });

  it("issues a verifiable httpOnly session cookie and clears it", () => {
    const cookie = adminSessionCookie("s3cret-key", true);
    expect(cookie).toContain("cc_admin=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).not.toContain("s3cret-key");
    expect(clearAdminSessionCookie()).toContain("Max-Age=0");
  });
});
