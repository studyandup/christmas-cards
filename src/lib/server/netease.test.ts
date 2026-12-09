import { describe, expect, it } from "vitest";
import {
  likedPlaylistTracks,
  neteaseAudioUrl,
  parseNeteaseAudioUrl,
  resolveNeteaseSongUrl,
  searchNeteaseSongs,
} from "./netease";

function stubFetch(body: unknown, status = 200) {
  return (async () =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as (
    input: string,
    init?: RequestInit,
  ) => Promise<Response>;
}

const SONG = { id: 2013932443, name: "天空之城(B哥版)", ar: [{ name: "B哥" }], al: { name: "钢琴曲" } };

describe("searchNeteaseSongs", () => {
  it("returns tracks from cloudsearch results", async () => {
    const tracks = await searchNeteaseSongs("天空之城", stubFetch({ result: { songs: [SONG] } }));
    expect(tracks).toEqual([{ id: 2013932443, name: "天空之城(B哥版)", artists: "B哥", album: "钢琴曲" }]);
  });

  it("returns an empty list for a blank query without fetching", async () => {
    let called = false;
    const fetchImpl = (async () => {
      called = true;
      return new Response("{}");
    }) as unknown as (input: string, init?: RequestInit) => Promise<Response>;
    expect(await searchNeteaseSongs("  ", fetchImpl)).toEqual([]);
    expect(called).toBe(false);
  });

  it("returns an empty list when the upstream is down", async () => {
    expect(await searchNeteaseSongs("天空之城", stubFetch({}, 502))).toEqual([]);
  });
});

describe("likedPlaylistTracks", () => {
  it("returns tracks from playlist/track/all", async () => {
    const tracks = await likedPlaylistTracks(stubFetch({ songs: [SONG] }));
    expect(tracks).toHaveLength(1);
    expect(tracks[0].id).toBe(2013932443);
  });
});

describe("resolveNeteaseSongUrl", () => {
  it("returns the https mp3 url for a guest-playable song", async () => {
    const url = await resolveNeteaseSongUrl(
      2013932443,
      stubFetch({ data: [{ id: 2013932443, code: 200, url: "http://m801.music.126.net/x/y.mp3" }] }),
    );
    expect(url).toBe("https://m801.music.126.net/x/y.mp3");
  });

  it("returns null when the song needs a login", async () => {
    const url = await resolveNeteaseSongUrl(
      2030154467,
      stubFetch({ data: [{ id: 2030154467, code: 404, url: null }] }),
    );
    expect(url).toBeNull();
  });

  it("returns null for an invalid id", async () => {
    expect(await resolveNeteaseSongUrl(0)).toBeNull();
    expect(await resolveNeteaseSongUrl(-3)).toBeNull();
  });
});

describe("neteaseAudioUrl / parseNeteaseAudioUrl", () => {
  it("round-trips a song id", () => {
    expect(parseNeteaseAudioUrl(neteaseAudioUrl(123))).toBe(123);
    expect(parseNeteaseAudioUrl("/api/audio/abc.mp3")).toBeNull();
    expect(parseNeteaseAudioUrl("/api/music/url?id=abc")).toBeNull();
    expect(parseNeteaseAudioUrl(null)).toBeNull();
  });
});
