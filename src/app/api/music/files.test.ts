import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getFile } from "./file/route";
import { POST as checkLink } from "./check-link/route";
import { POST as upload } from "./upload/route";
import { createMemoryMusicFileStore, setMusicFileStoreForTests } from "@/lib/server/musicFiles";

async function uploadSong(name = "song.mp3", type = "audio/mpeg", bytes = new Uint8Array([1, 2, 3])) {
  const form = new FormData();
  form.append("file", new File([bytes], name, { type }));
  const res = await upload(new Request("http://localhost/api/music/upload", { method: "POST", body: form }));
  const body = (await res.json()) as { success: boolean; data?: { id: string; audioUrl: string }; error?: string };
  return { res, body };
}

describe("POST /api/music/upload", () => {
  beforeEach(() => setMusicFileStoreForTests(createMemoryMusicFileStore()));
  afterEach(() => setMusicFileStoreForTests(null));

  it("stores an audio file and returns its file URL", async () => {
    const { res, body } = await uploadSong();
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data?.audioUrl).toMatch(/^\/api\/music\/file\?id=up_/);
  });

  it("rejects a non-audio file", async () => {
    const { res } = await uploadSong("song.exe", "application/octet-stream");
    expect(res.status).toBe(400);
  });

  it("rejects a file over the 20 MiB cap", async () => {
    const big = new Uint8Array(20 * 1024 * 1024 + 1);
    const { res } = await uploadSong("song.mp3", "audio/mpeg", big);
    expect(res.status).toBe(413);
  });

  it("rejects a request with no file", async () => {
    const res = await upload(
      new Request("http://localhost/api/music/upload", { method: "POST", body: new FormData() }),
    );
    expect(res.status).toBe(400);
  });
});

describe("GET /api/music/file", () => {
  beforeEach(() => setMusicFileStoreForTests(createMemoryMusicFileStore()));
  afterEach(() => setMusicFileStoreForTests(null));

  it("streams the whole file and answers Range requests with 206", async () => {
    const { body } = await uploadSong();
    const id = body.data!.id;
    const full = await getFile(new Request(`http://localhost/api/music/file?id=${id}`));
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("audio/mpeg");
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));

    const ranged = await getFile(
      new Request(`http://localhost/api/music/file?id=${id}`, { headers: { range: "bytes=1-2" } }),
    );
    expect(ranged.status).toBe(206);
    expect(ranged.headers.get("content-range")).toBe("bytes 1-2/3");
    expect(new Uint8Array(await ranged.arrayBuffer())).toEqual(new Uint8Array([2, 3]));
  });

  it("answers 404 for an unknown id and 400 for a bad id", async () => {
    const missing = await getFile(new Request("http://localhost/api/music/file?id=up_abcdefghijklmnop"));
    expect(missing.status).toBe(404);
    const bad = await getFile(new Request("http://localhost/api/music/file?id=local-jingle-bells"));
    expect(bad.status).toBe(400);
  });
});

describe("POST /api/music/check-link", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => handler(url, init)),
    );
  }

  async function postCheck(url: string) {
    const res = await checkLink(
      new Request("http://localhost/api/music/check-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      }),
    );
    return { res, body: (await res.json()) as { success: boolean; data?: { ok: boolean }; error?: string } };
  }

  it("accepts a link whose HEAD answers audio/mpeg", async () => {
    stubFetch(
      () =>
        new Response(null, {
          status: 200,
          headers: { "content-type": "audio/mpeg", "content-length": "12345" },
        }),
    );
    const { res, body } = await postCheck("https://example.com/song.mp3");
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data?.ok).toBe(true);
  });

  it("rejects a link that serves a web page", async () => {
    stubFetch(() => new Response("hello", { status: 200, headers: { "content-type": "text/html" } }));
    const { res, body } = await postCheck("https://example.com/song.mp3");
    expect(res.status).toBe(400);
    expect(body.error).toContain("不是音频直链");
  });

  it("falls back to a 1-byte Range GET when HEAD fails", async () => {
    stubFetch((_, init) => {
      if (init?.method === "HEAD") throw new Error("HEAD refused");
      return new Response(null, { status: 206, headers: { "content-type": "audio/ogg" } });
    });
    const { res, body } = await postCheck("https://example.com/song.ogg");
    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
  });

  it("rejects a link that does not answer at all", async () => {
    stubFetch(() => {
      throw new Error("down");
    });
    const { res } = await postCheck("https://example.com/song.mp3");
    expect(res.status).toBe(400);
  });

  it("rejects http links and non-URLs", async () => {
    const { res: httpRes } = await postCheck("http://example.com/song.mp3");
    expect(httpRes.status).toBe(400);
    const { res: badRes } = await postCheck("not a url");
    expect(badRes.status).toBe(400);
  });
});
