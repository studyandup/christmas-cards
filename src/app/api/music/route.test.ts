import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as search } from "./search/route";
import { GET as playlist } from "./playlist/route";
import { GET as url } from "./url/route";
import { GET as local } from "./local/route";
import { LOCAL_TRACKS } from "@/lib/server/localMusic";

function stubFetch(body: unknown, status = 200) {
  return vi.fn(async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/music/search", () => {
  it("returns local tracks first, then NetEase tracks", async () => {
    vi.stubGlobal(
      "fetch",
      stubFetch({ result: { songs: [{ id: 1, name: "圣诞快乐", ar: [{ name: "歌手" }], al: { name: "专辑" } }] } }),
    );
    const res = await search(new Request("http://test/api/music/search?q=%E5%9C%A3%E8%AF%9E"));
    const json = await res.json();
    expect(res.status).toBe(200);
    const netease = json.data.tracks.find((t: { id: number }) => t.id === 1);
    expect(netease).toEqual({ id: 1, name: "圣诞快乐", artists: "歌手", album: "专辑", source: "netease", playable: null });
    for (const t of json.data.tracks.filter((t: { source: string }) => t.source === "local")) {
      expect(t.playable).toBe(true);
    }
  });

  it("rejects a blank query", async () => {
    const res = await search(new Request("http://test/api/music/search?q=%20%20"));
    expect(res.status).toBe(400);
  });
});

describe("GET /api/music/playlist", () => {
  it("returns the liked playlist's tracks", async () => {
    vi.stubGlobal("fetch", stubFetch({ songs: [{ id: 2, name: "Die For You", ar: [{ name: "The Weeknd" }], al: null }] }));
    const res = await playlist();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.tracks).toHaveLength(1);
  });
});

describe("GET /api/music/local", () => {
  it("returns the whole free library, all playable", async () => {
    const res = await local();
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.tracks.length).toBe(LOCAL_TRACKS.length);
    for (const t of json.data.tracks) {
      expect(t.source).toBe("local");
      expect(t.playable).toBe(true);
      expect(t.id).toMatch(/^local-/);
    }
  });
});

describe("GET /api/music/url", () => {
  it("redirects to the mp3 for a guest-playable song", async () => {
    vi.stubGlobal(
      "fetch",
      stubFetch({ data: [{ id: 1, code: 200, url: "http://m801.music.126.net/x/y.mp3" }] }),
    );
    const res = await url(new Request("http://test/api/music/url?id=1"));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://m801.music.126.net/x/y.mp3");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("answers 404 when the song needs a login", async () => {
    vi.stubGlobal("fetch", stubFetch({ data: [{ id: 2, code: 404, url: null }] }));
    const res = await url(new Request("http://test/api/music/url?id=2"));
    expect(res.status).toBe(404);
  });

  it("rejects a non-numeric id", async () => {
    const res = await url(new Request("http://test/api/music/url?id=abc"));
    expect(res.status).toBe(400);
  });

  it("redirects a local track to its file in Static Assets", async () => {
    const first = LOCAL_TRACKS[0];
    const res = await url(new Request(`http://test/api/music/url?id=${first.id}`));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`/music/${first.file}`);
  });

  it("answers 404 for an unknown local id", async () => {
    const res = await url(new Request("http://test/api/music/url?id=local-does-not-exist"));
    expect(res.status).toBe(404);
  });

  it("answers check=1 with JSON instead of a redirect", async () => {
    const first = LOCAL_TRACKS[0];
    const localCheck = await url(new Request(`http://test/api/music/url?id=${first.id}&check=1`));
    expect(localCheck.status).toBe(200);
    expect((await localCheck.json()).data).toEqual({ playable: true });

    vi.stubGlobal(
      "fetch",
      stubFetch({ data: [{ id: 1, code: 200, url: "http://m801.music.126.net/x/y.mp3" }] }),
    );
    const neteaseOk = await url(new Request("http://test/api/music/url?id=1&check=1"));
    expect(neteaseOk.status).toBe(200);
    expect((await neteaseOk.json()).data).toEqual({ playable: true });

    vi.stubGlobal("fetch", stubFetch({ data: [{ id: 2, code: 404, url: null }] }));
    const neteaseNo = await url(new Request("http://test/api/music/url?id=2&check=1"));
    expect(neteaseNo.status).toBe(200);
    expect((await neteaseNo.json()).data).toEqual({ playable: false });
  });
});
