import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cloudflareBindings, type KVNamespaceLike } from "./cloudflare";

/**
 * 用户上传的照片贴纸：一张图存成一份。
 * 本地开发存在 data/photo-stickers/，Cloudflare 上走 KV。
 * 信件里只存 /api/photo-sticker/file?id=... 这个地址。
 */

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export interface PhotoStickerMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

const PHOTO_ID_PATTERN = /^photo_[A-Za-z0-9_-]{16}$/;

const PHOTO_TYPES: Record<string, string[]> = {
  ".png": ["image/png"],
  ".jpg": ["image/jpeg", "image/jpg"],
  ".jpeg": ["image/jpeg", "image/jpg"],
  ".webp": ["image/webp"],
  ".gif": ["image/gif"],
};

export function validatePhotoFile(name: string, mime: string, size: number): string | null {
  if (!name || size <= 0) return "请选择一张图片";
  if (size > MAX_PHOTO_BYTES) return "图片太大了，请传 8 MB 以内的图片";
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  const mimes = PHOTO_TYPES[ext];
  if (!mimes) return "只支持 png、jpg、webp、gif 图片";
  const m = mime.trim().toLowerCase();
  if (m && m !== "application/octet-stream" && !mimes.includes(m)) return "这不是受支持的图片格式";
  return null;
}

const CANONICAL_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function resolvePhotoMime(name: string, mime: string): string {
  const m = mime.trim().toLowerCase();
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  if (m && m !== "application/octet-stream" && (PHOTO_TYPES[ext] ?? []).includes(m)) return m;
  return CANONICAL_MIME[ext] ?? "application/octet-stream";
}

export function newPhotoId(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return "photo_" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** 信件里存的照片地址。 */
export function photoStickerUrl(id: string): string {
  return `/api/photo-sticker/file?id=${id}`;
}

export function isPhotoId(id: string): boolean {
  return PHOTO_ID_PATTERN.test(id);
}

export interface PhotoStore {
  save(meta: PhotoStickerMeta, bytes: ArrayBuffer): Promise<void>;
  get(id: string): Promise<{ meta: PhotoStickerMeta; bytes: ArrayBuffer } | null>;
}

function kvStore(kv: KVNamespaceLike): PhotoStore {
  return {
    async save(meta, bytes) {
      await kv.put(`photo:${meta.id}`, bytes);
      await kv.put(`photometa:${meta.id}`, JSON.stringify(meta));
    },
    async get(id) {
      if (!isPhotoId(id)) return null;
      const [bytes, metaText] = await Promise.all([
        kv.get(`photo:${id}`, "arrayBuffer"),
        kv.get(`photometa:${id}`, "text"),
      ]);
      if (!bytes || !metaText) return null;
      try {
        return { meta: JSON.parse(metaText) as PhotoStickerMeta, bytes };
      } catch {
        return null;
      }
    },
  };
}

function localStore(): PhotoStore {
  const dir = path.join(process.cwd(), "data", "photo-stickers");
  mkdirSync(dir, { recursive: true });
  return {
    async save(meta, bytes) {
      writeFileSync(path.join(dir, `${meta.id}.bin`), Buffer.from(bytes));
      writeFileSync(path.join(dir, `${meta.id}.json`), JSON.stringify(meta));
    },
    async get(id) {
      if (!isPhotoId(id)) return null;
      const binPath = path.join(dir, `${id}.bin`);
      const metaPath = path.join(dir, `${id}.json`);
      if (!existsSync(binPath) || !existsSync(metaPath)) return null;
      try {
        const meta = JSON.parse(readFileSync(metaPath, "utf8")) as PhotoStickerMeta;
        const buf = readFileSync(binPath);
        return { meta, bytes: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
      } catch {
        return null;
      }
    },
  };
}

let override: PhotoStore | null = null;
let local: PhotoStore | null = null;

export function setPhotoStoreForTests(store: PhotoStore | null): void {
  override = store;
}

export async function getPhotoStore(): Promise<PhotoStore> {
  if (override) return override;
  const env = await cloudflareBindings();
  if (env?.MUSIC_FILES) return kvStore(env.MUSIC_FILES);
  local ??= localStore();
  return local;
}
