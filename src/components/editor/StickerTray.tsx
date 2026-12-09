"use client";

import { useEffect, useRef, useState } from "react";
import { loadStickerManifest, registerPhotoSticker } from "@/lib/stickers/stickerSurface";
import type { StickerEntry } from "@/lib/stickers/stickerManifest";
import { PHOTO_STICKER_PREFIX } from "@/lib/letter/model";

interface Props {
  /** Tap: drop the sticker in the middle of the current page. */
  onTap(id: string): void;
  /** Drag released at a screen point (desktop). */
  onDrop(id: string, clientX: number, clientY: number): void;
}

const DRAG_THRESHOLD = 6;

/** 把一张图片压到贴纸烘焙尺寸以内，返回 objectURL。 */
async function shrinkImage(file: File): Promise<{ url: string; w: number; h: number }> {
  const bitmap = await createImageBitmap(file);
  const MAX = 768;
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法处理图片");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.9));
  if (!blob) throw new Error("无法压缩图片");
  return { url: URL.createObjectURL(blob), w, h };
}

export function StickerTray({ onTap, onDrop }: Props) {
  const [stickers, setStickers] = useState<StickerEntry[]>([]);
  const [photos, setPhotos] = useState<StickerEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ghost, setGhost] = useState<{ src: string; x: number; y: number } | null>(null);
  const press = useRef<{ id: string; src: string; x: number; y: number; dragging: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadStickerManifest()
      .then((m) => setStickers(m.stickers))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "贴纸加载失败"));
  }, []);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          setError("请选择图片文件");
          continue;
        }
        if (file.size > 8 * 1024 * 1024) {
          setError("图片太大了，请选 8 MB 以内的");
          continue;
        }
        const { url } = await shrinkImage(file);
        const id = PHOTO_STICKER_PREFIX + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
        const entry: StickerEntry = {
          id,
          label: file.name.replace(/\.[^.]+$/, "").slice(0, 20) || "我的照片",
          material: "paint",
          src: url,
        };
        // 注册到贴纸缓存，3D 渲染时能查到
        registerPhotoSticker(entry);
        setPhotos((prev) => [...prev, entry]);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "图片处理失败");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function removePhoto(id: string) {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }

  const all = [...photos, ...stickers];

  return (
    <div className="pb-4">
      {/* 上传入口 */}
      <div className="px-3 pb-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 py-2.5 text-xs text-stone-600 transition hover:bg-stone-100 disabled:opacity-50"
        >
          <span className="text-base leading-none">＋</span>
          {busy ? "处理中…" : "上传照片当贴纸"}
        </button>
        {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
        {photos.length > 0 && (
          <p className="mt-2 text-[11px] text-stone-500">已上传 {photos.length} 张，点一下放到信里</p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 px-3" role="listbox" aria-label="贴纸">
        {all.map((s) => {
          const isPhoto = s.id.startsWith(PHOTO_STICKER_PREFIX);
          return (
            <div key={s.id} className="relative">
              <button
                type="button"
                title={s.label}
                aria-label={`添加贴纸：${s.label}`}
                className="aspect-square w-full touch-none rounded-xl bg-stone-50 p-1.5 ring-1 ring-stone-200 transition hover:bg-stone-100"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  press.current = { id: s.id, src: s.src, x: e.clientX, y: e.clientY, dragging: false };
                }}
                onPointerMove={(e) => {
                  const p = press.current;
                  if (!p) return;
                  if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD) p.dragging = true;
                  if (p.dragging) setGhost({ src: p.src, x: e.clientX, y: e.clientY });
                }}
                onPointerUp={(e) => {
                  const p = press.current;
                  press.current = null;
                  setGhost(null);
                  if (!p) return;
                  if (p.dragging) onDrop(p.id, e.clientX, e.clientY);
                  else onTap(p.id);
                }}
                onPointerCancel={() => {
                  press.current = null;
                  setGhost(null);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={s.src}
                  alt=""
                  className={`h-full w-full ${isPhoto ? "rounded-lg object-cover" : "object-contain"}`}
                  draggable={false}
                />
              </button>
              {isPhoto && (
                <button
                  type="button"
                  aria-label="删除这张照片"
                  onClick={() => removePhoto(s.id)}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-stone-700 text-[10px] text-white shadow"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      {ghost && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={ghost.src}
          alt=""
          className="pointer-events-none fixed z-50 h-24 w-24 -translate-x-1/2 -translate-y-1/2 object-contain opacity-90 drop-shadow-lg"
          style={{ left: ghost.x, top: ghost.y }}
        />
      )}
    </div>
  );
}
