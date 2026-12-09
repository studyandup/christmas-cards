import { beforeEach, describe, expect, it } from "vitest";
import { CLICKS_SCHEMA_SQL, createClickRepository, type ClickRepository } from "./clickRepository";
import { openSqliteD1 } from "@/lib/letter/sqliteD1";

let repo: ClickRepository;

beforeEach(async () => {
  const db = openSqliteD1(":memory:");
  await db.exec(CLICKS_SCHEMA_SQL);
  repo = createClickRepository(db);
});

describe("click repository", () => {
  it("records a click and lists it newest first", async () => {
    const first = await repo.record({ visitorId: "v-1", page: "/", label: "制作贺卡", kind: "link" }, new Date("2026-12-10T04:00:00.000Z"));
    await repo.record({ visitorId: "v-1", page: "/", label: "翻开贺卡", kind: "button" }, new Date("2026-12-10T04:01:00.000Z"));
    const { events, total } = await repo.list({ limit: 10, offset: 0 });
    expect(total).toBe(2);
    expect(events.map((e) => e.label)).toEqual(["翻开贺卡", "制作贺卡"]);
    expect(first.visitorId).toBe("v-1");
  });

  it("narrows to one visitor's timeline", async () => {
    await repo.record({ visitorId: "v-1", page: "/", label: "a", kind: "button" }, new Date("2026-12-10T04:00:00.000Z"));
    await repo.record({ visitorId: "v-2", page: "/", label: "b", kind: "button" }, new Date("2026-12-10T04:01:00.000Z"));
    const { events, total } = await repo.list({ visitorId: "v-1", limit: 10, offset: 0 });
    expect(total).toBe(1);
    expect(events[0].label).toBe("a");
  });

  it("ranks the most-clicked labels", async () => {
    const t = new Date("2026-12-10T04:00:00.000Z");
    await repo.record({ visitorId: "v-1", page: "/", label: "制作贺卡", kind: "link" }, t);
    await repo.record({ visitorId: "v-2", page: "/", label: "制作贺卡", kind: "link" }, t);
    await repo.record({ visitorId: "v-1", page: "/", label: "翻开贺卡", kind: "button" }, t);
    expect(await repo.ranking(10)).toEqual([
      { label: "制作贺卡", kind: "link", count: 2 },
      { label: "翻开贺卡", kind: "button", count: 1 },
    ]);
  });

  it("summarises one visitor", async () => {
    await repo.record({ visitorId: "v-1", page: "/", label: "a", kind: "button" }, new Date("2026-12-10T04:00:00.000Z"));
    await repo.record({ visitorId: "v-1", page: "/editor", label: "b", kind: "button" }, new Date("2026-12-10T05:00:00.000Z"));
    expect(await repo.visitorSummary("v-1")).toEqual({
      count: 2,
      firstAt: "2026-12-10T04:00:00.000Z",
      lastAt: "2026-12-10T05:00:00.000Z",
    });
    expect(await repo.visitorSummary("nobody")).toEqual({ count: 0, firstAt: null, lastAt: null });
  });
});
