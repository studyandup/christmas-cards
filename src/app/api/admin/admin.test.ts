import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLetterRepository, LETTERS_SCHEMA_SQL } from "@/lib/letter/repository";
import { openSqliteD1 } from "@/lib/letter/sqliteD1";
import { setLetterRepositoryForTests } from "@/lib/server/letterStore";
import { GET as session, POST as login } from "./login/route";
import { GET as listLetters } from "./letters/route";
import { DELETE as deleteLetter } from "./letters/[id]/route";
import { POST as adminRecall } from "./letters/[id]/recall/route";

const KEY = "test-admin-key-12345";

function postJson(url: string, json: unknown, cookie?: string): Request {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  return new Request(url, { method: "POST", body: JSON.stringify(json), headers });
}

function get(url: string, cookie?: string): Request {
  const headers: Record<string, string> = {};
  if (cookie) headers.cookie = cookie;
  return new Request(url, { headers });
}

const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

async function loginCookie(): Promise<string> {
  const res = await login(postJson("http://test/api/admin/login", { key: KEY }));
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

beforeEach(async () => {
  process.env.ADMIN_KEY = KEY;
  const db = openSqliteD1(":memory:");
  await db.exec(LETTERS_SCHEMA_SQL);
  setLetterRepositoryForTests(createLetterRepository(db));
});

afterEach(() => {
  delete process.env.ADMIN_KEY;
  setLetterRepositoryForTests(null);
});

describe("admin login + guarded routes", () => {
  it("reports configured + logged out before login", async () => {
    const res = await session(get("http://test/api/admin/login"));
    expect(await res.json()).toEqual({ success: true, data: { configured: true, loggedIn: false } });
  });

  it("rejects a wrong password and accepts the right one", async () => {
    expect((await login(postJson("http://test/api/admin/login", { key: "nope" })))).toHaveProperty("status", 401);
    const res = await login(postJson("http://test/api/admin/login", { key: KEY }));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("cc_admin=");
    expect(res.headers.get("set-cookie")).not.toContain(KEY);
  });

  it("says 503 when no password is configured at all", async () => {
    delete process.env.ADMIN_KEY;
    const res = await login(postJson("http://test/api/admin/login", { key: "anything" }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("ADMIN_KEY");
  });

  it("blocks the letters list without a session cookie", async () => {
    expect((await listLetters(get("http://test/api/admin/letters"))).status).toBe(401);
  });

  it("lists, recalls and deletes letters with a session cookie", async () => {
    const cookie = await loginCookie();
    // Seed one letter through the repo directly.
    const { POST: send } = await import("@/app/api/letters/route");
    const sent = await send(
      postJson("http://test/api/letters", {
        templateId: "winter-moonlight",
        paper: "kraft",
        envelopeColor: "sage",
        seal: { color: "gold", stamp: "star" },
        recipientName: "阿树",
        elements: [],
        audioUrl: null,
        audioName: null,
        deliverAt: new Date(Date.now() + 86_400_000).toISOString(),
        outboxId: null,
      }),
    );
    const { id } = (await sent.json()).data as { id: string };

    const list = await listLetters(get("http://test/api/admin/letters", cookie));
    expect(list.status).toBe(200);
    const body = await list.json();
    expect(body.data.total).toBe(1);
    expect(body.data.letters[0].recipientName).toBe("阿树");

    const recalled = await adminRecall(get("http://test/api/admin/letters/x/recall", cookie), ctx({ id }));
    expect(recalled.status).toBe(200);

    const deleted = await deleteLetter(get("http://test/api/admin/letters/x", cookie), ctx({ id }));
    expect(deleted.status).toBe(200);
    const gone = await listLetters(get("http://test/api/admin/letters", cookie));
    expect((await gone.json()).data.total).toBe(0);
  });
});
