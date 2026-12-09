import { describe, expect, it } from "vitest";
import {
  LOCAL_TRACKS,
  getLocalTrack,
  localAudioUrl,
  localFileUrl,
  searchLocalTracks,
} from "./localMusic";

describe("local music catalog", () => {
  it("has 10-20 verified tracks with unique local ids", () => {
    expect(LOCAL_TRACKS.length).toBeGreaterThanOrEqual(10);
    expect(LOCAL_TRACKS.length).toBeLessThanOrEqual(20);
    const ids = LOCAL_TRACKS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of LOCAL_TRACKS) {
      expect(t.id).toMatch(/^local-[a-z0-9-]+$/);
      expect(t.title.trim()).not.toBe("");
      expect(t.artist.trim()).not.toBe("");
      expect(t.file).toMatch(/^[^/]+\.(mp3|ogg)$/i);
      expect(t.license.trim()).not.toBe("");
      expect(t.source.trim()).not.toBe("");
    }
  });

  it("finds tracks by id", () => {
    const first = LOCAL_TRACKS[0];
    expect(getLocalTrack(first.id)).toEqual(first);
    expect(getLocalTrack("local-does-not-exist")).toBeNull();
    expect(getLocalTrack("123")).toBeNull();
  });

  it("searches by title or artist, case-insensitively", () => {
    expect(searchLocalTracks("")).toHaveLength(LOCAL_TRACKS.length);
    const first = LOCAL_TRACKS[0];
    const byTitle = searchLocalTracks(first.title.slice(0, 4));
    expect(byTitle.map((t) => t.id)).toContain(first.id);
    expect(searchLocalTracks(first.artist.toUpperCase().slice(0, 4)).map((t) => t.id)).toContain(first.id);
    expect(searchLocalTracks("zzzz-no-such-track")).toHaveLength(0);
  });

  it("builds the stored audioUrl and the file url", () => {
    const first = LOCAL_TRACKS[0];
    expect(localAudioUrl(first.id)).toBe(`/api/music/url?id=${first.id}`);
    expect(localFileUrl(first)).toBe(`/music/${first.file}`);
  });
});
