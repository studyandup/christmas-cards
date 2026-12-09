import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cloudflareBindings, type KVNamespaceLike } from "./cloudflare";

/**
 * Songs the sender uploads themselves: one audio file per KV value.
 * Cloudflare KV is free-tier (no card) and one value holds up to 25 MiB,
 * so uploads are capped below that. A letter stores only the file id
 * (inside its audioUrl as /api/music/file?id=...); the bytes are streamed
 * back with Range support when the letter is opened.
 */

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export interface MusicFileMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

const UPLOAD_ID_PATTERN = /^up_[A-Za-z0-9_-]{16}$/;

/** Extension -> MIME types browsers send for it. */
const AUDIO_TYPES: Record<string, string[]> = {
  ".mp3": ["audio/mpeg", "audio/mp3"],
  ".ogg": ["audio/ogg", "application/ogg"],
  ".m4a": ["audio/mp4", "audio/x-m4a", "audio/aac"],
  ".wav": ["audio/wav", "audio/x-wav", "audio/wave"],
  ".flac": ["audio/flac", "audio/x-flac"],
  ".webm": ["audio/webm"],
};

/** Check an uploaded file before it is stored; returns an error message or null. */
export function validateAudioFile(name: string, mime: string, size: number): string | null {
  if (!name || size <= 0) return "请选择一个音频文件";
  if (size > MAX_UPLOAD_BYTES) return "文件太大了，请传 20 MB 以内的音频";
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  const mimes = AUDIO_TYPES[ext];
  if (!mimes) return "只支持 mp3、ogg、m4a、wav、flac、webm 音频";
  const m = mime.trim().toLowerCase();
  if (m && m !== "application/octet-stream" && !mimes.includes(m)) return "这不是受支持的音频格式";
  return null;
}

/** Canonical MIME per extension, used when the browser sends none. */
const CANONICAL_MIME: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
};

/** The MIME to serve a file as: the browser's, when it matches, else the canonical one for its extension. */
export function resolveAudioMime(name: string, mime: string): string {
  const m = mime.trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  if (m && m !== "application/octet-stream" && (AUDIO_TYPES[ext] ?? []).includes(m)) return m;
  return CANONICAL_MIME[ext] ?? "application/octet-stream";
}

/** A fresh upload id: up_ plus 16 URL-safe random characters. */
export function newUploadId(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return "up_" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** The audioUrl value a letter stores for an uploaded song. */
export function musicFileAudioUrl(id: string): string {
  return `/api/music/file?id=${id}`;
}

export function isUploadId(id: string): boolean {
  return UPLOAD_ID_PATTERN.test(id);
}

/** Parse a Range header against a file size; null means serve the whole file. */
export function parseRangeHeader(range: string | null, size: number): { start: number; end: number } | null {
  if (!range) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m) return null;
  const [, startStr, endStr] = m;
  if (startStr === "" && endStr === "") return null;
  let start: number;
  let end: number;
  if (startStr === "") {
    const suffix = Number(endStr);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startStr);
    end = endStr === "" ? size - 1 : Number(endStr);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    if (start >= size || end < start) return null;
    end = Math.min(end, size - 1);
  }
  return { start, end };
}

export interface MusicFileStore {
  save(meta: MusicFileMeta, bytes: ArrayBuffer): Promise<void>;
  get(id: string): Promise<{ meta: MusicFileMeta; bytes: ArrayBuffer } | null>;
}

function kvStore(kv: KVNamespaceLike): MusicFileStore {
  return {
    async save(meta, bytes) {
      await kv.put(`file:${meta.id}`, bytes);
      await kv.put(`meta:${meta.id}`, JSON.stringify(meta));
    },
    async get(id) {
      if (!isUploadId(id)) return null;
      const [bytes, metaText] = await Promise.all([
        kv.get(`file:${id}`, "arrayBuffer"),
        kv.get(`meta:${id}`, "text"),
      ]);
      if (!bytes || !metaText) return null;
      try {
        return { meta: JSON.parse(metaText) as MusicFileMeta, bytes };
      } catch {
        return null;
      }
    },
  };
}

function localStore(): MusicFileStore {
  const dir = path.join(process.cwd(), "data", "music-files");
  mkdirSync(dir, { recursive: true });
  return {
    async save(meta, bytes) {
      writeFileSync(path.join(dir, `${meta.id}.bin`), Buffer.from(bytes));
      writeFileSync(path.join(dir, `${meta.id}.json`), JSON.stringify(meta));
    },
    async get(id) {
      if (!isUploadId(id)) return null;
      const binPath = path.join(dir, `${id}.bin`);
      const metaPath = path.join(dir, `${id}.json`);
      if (!existsSync(binPath) || !existsSync(metaPath)) return null;
      try {
        const meta = JSON.parse(readFileSync(metaPath, "utf8")) as MusicFileMeta;
        const buf = readFileSync(binPath);
        return { meta, bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
      } catch {
        return null;
      }
    },
  };
}

/** In-memory store for tests. */
export function createMemoryMusicFileStore(): MusicFileStore {
  const files = new Map<string, { meta: MusicFileMeta; bytes: ArrayBuffer }>();
  return {
    async save(meta, bytes) {
      files.set(meta.id, { meta, bytes });
    },
    async get(id) {
      return files.get(id) ?? null;
    },
  };
}

let override: MusicFileStore | null = null;
let local: MusicFileStore | null = null;

/** Tests swap in an in-memory store; pass null to restore. */
export function setMusicFileStoreForTests(store: MusicFileStore | null): void {
  override = store;
}

/**
 * The upload store for this request: the KV binding on Cloudflare, a
 * directory under data/ in local development.
 */
export async function getMusicFileStore(): Promise<MusicFileStore> {
  if (override) return override;
  const env = await cloudflareBindings();
  if (env?.MUSIC_FILES) return kvStore(env.MUSIC_FILES);
  local ??= localStore();
  return local;
}
