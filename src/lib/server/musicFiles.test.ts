import { describe, expect, it } from "vitest";
import {
  createMemoryMusicFileStore,
  isUploadId,
  MAX_UPLOAD_BYTES,
  musicFileAudioUrl,
  newUploadId,
  parseRangeHeader,
  resolveAudioMime,
  validateAudioFile,
  type MusicFileMeta,
} from "./musicFiles";

describe("validateAudioFile", () => {
  it("accepts common audio types", () => {
    expect(validateAudioFile("song.mp3", "audio/mpeg", 1_000_000)).toBeNull();
    expect(validateAudioFile("song.ogg", "audio/ogg", 1_000_000)).toBeNull();
    expect(validateAudioFile("song.m4a", "audio/mp4", 1_000_000)).toBeNull();
    expect(validateAudioFile("song.wav", "audio/wav", 1_000_000)).toBeNull();
  });

  it("accepts an empty MIME when the extension is known", () => {
    expect(validateAudioFile("song.mp3", "", 1_000_000)).toBeNull();
  });

  it("rejects unknown extensions and wrong MIME types", () => {
    expect(validateAudioFile("song.exe", "application/octet-stream", 100)).not.toBeNull();
    expect(validateAudioFile("song.mp3", "text/html", 100)).not.toBeNull();
  });

  it("rejects empty and oversized files", () => {
    expect(validateAudioFile("song.mp3", "audio/mpeg", 0)).not.toBeNull();
    expect(validateAudioFile("song.mp3", "audio/mpeg", MAX_UPLOAD_BYTES + 1)).not.toBeNull();
    expect(validateAudioFile("song.mp3", "audio/mpeg", MAX_UPLOAD_BYTES)).toBeNull();
  });
});

describe("newUploadId / isUploadId", () => {
  it("generates ids that pass the pattern and are unique", () => {
    const a = newUploadId();
    const b = newUploadId();
    expect(isUploadId(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(isUploadId("local-jingle-bells")).toBe(false);
    expect(isUploadId("up_short")).toBe(false);
  });
});

describe("resolveAudioMime", () => {
  it("prefers the browser MIME when it matches", () => {
    expect(resolveAudioMime("song.mp3", "audio/mpeg")).toBe("audio/mpeg");
  });

  it("falls back to the canonical MIME for the extension", () => {
    expect(resolveAudioMime("song.mp3", "")).toBe("audio/mpeg");
    expect(resolveAudioMime("song.ogg", "application/octet-stream")).toBe("audio/ogg");
  });
});

describe("musicFileAudioUrl", () => {
  it("points at the file route", () => {
    expect(musicFileAudioUrl("up_abcdefghijklmnop")).toBe("/api/music/file?id=up_abcdefghijklmnop");
  });
});

describe("parseRangeHeader", () => {
  it("returns null without a usable range", () => {
    expect(parseRangeHeader(null, 100)).toBeNull();
    expect(parseRangeHeader("bytes=abc-def", 100)).toBeNull();
    expect(parseRangeHeader("bytes=-", 100)).toBeNull();
  });

  it("parses start-end, open end and suffix ranges", () => {
    expect(parseRangeHeader("bytes=0-99", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRangeHeader("bytes=10-", 100)).toEqual({ start: 10, end: 99 });
    expect(parseRangeHeader("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
  });

  it("clamps the end to the file size and rejects out-of-range starts", () => {
    expect(parseRangeHeader("bytes=0-1000", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRangeHeader("bytes=100-", 100)).toBeNull();
    expect(parseRangeHeader("bytes=50-10", 100)).toBeNull();
  });
});

describe("createMemoryMusicFileStore", () => {
  it("round-trips a file", async () => {
    const store = createMemoryMusicFileStore();
    const meta: MusicFileMeta = {
      id: newUploadId(),
      name: "song.mp3",
      mime: "audio/mpeg",
      size: 4,
      createdAt: new Date().toISOString(),
    };
    const bytes = new Uint8Array([1, 2, 3, 4]).buffer;
    await store.save(meta, bytes);
    const found = await store.get(meta.id);
    expect(found?.meta.name).toBe("song.mp3");
    expect(new Uint8Array(found?.bytes ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(await store.get(newUploadId())).toBeNull();
  });
});
