import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CLICKS_SCHEMA_SQL, createClickRepository } from "@/lib/analytics/clickRepository";
import { openSqliteD1 } from "@/lib/letter/sqliteD1";
import { setClickRepositoryForTests } from "@/lib/server/clickStore";
import { POST as recordClick } from "./route";

function post(json: unknown): Request {
  return new Request("http://test/api/clicks", { method: "POST", body: JSON.stringify(json), headers: { "content-type": "application/json" } });
}

beforeEach(async () => {
  const db = openSqliteD1(":memory:");
  await db.exec(CLICKS_SCHEMA_SQL);
  setClickRepositoryForTests(createClickRepository(db));
});

afterEach(() => setClickRepositoryForTests(null));

describe("POST /api/clicks", () => {
  it("stores a valid click", async () => {
    const res = await recordClick(post({ visitorId: "v-1", page: "/", label: "制作贺卡", kind: "link" }));
    expect(res.status).toBe(201);
    expect((await res.json()).success).toBe(true);
  });

  it("rejects a click without a visitor or label", async () => {
    expect((await recordClick(post({ page: "/", label: "x" }))).status).toBe(400);
    expect((await recordClick(post({ visitorId: "v-1", page: "/" }))).status).toBe(400);
    expect((await recordClick(post({ visitorId: "bad id with spaces!", page: "/", label: "x" }))).status).toBe(400);
  });
});
