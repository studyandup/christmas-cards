"use client";

import { useState } from "react";
import { CARD_ASSETS } from "@/lib/cardAssets";
import { TEMPLATE_MAP } from "@/lib/templates";
import type { CardTemplateId } from "@/lib/types";

const W = 1080;
const H = 1350;

/** Word-wrap text on a canvas context, honouring \n line breaks. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const raw of text.split("\n")) {
    let line = "";
    for (const ch of raw) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("封面图加载失败"));
    img.src = src;
  });
}

async function drawPoster(templateId: CardTemplateId, recipientName: string, greeting: string | null): Promise<Blob> {
  const tpl = TEMPLATE_MAP[templateId];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("画布不可用");
  ctx.fillStyle = tpl.paperTint;
  ctx.fillRect(0, 0, W, H);

  // Cover art, full-bleed on top.
  try {
    const cover = await loadImage(CARD_ASSETS[templateId].coverSrc);
    const scale = Math.max(W / cover.width, 760 / cover.height);
    const dw = cover.width * scale;
    const dh = cover.height * scale;
    ctx.drawImage(cover, (W - dw) / 2, (760 - dh) / 2, dw, dh);
  } catch {
    /* no cover: the tinted background still makes a decent poster */
  }
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(0, 640, W, 120);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "600 54px Georgia, 'Songti SC', serif";
  ctx.fillText(`To ${recipientName}`, W / 2, 720);

  ctx.fillStyle = "#2b2113";
  ctx.textAlign = "left";
  ctx.font = "40px Georgia, 'Songti SC', serif";
  const lines = wrapLines(ctx, greeting ?? "圣诞快乐", W - 160).slice(0, 8);
  lines.forEach((line, i) => ctx.fillText(line, 80, 880 + i * 62));

  ctx.fillStyle = "#8a7a5c";
  ctx.textAlign = "center";
  ctx.font = "30px Georgia, serif";
  ctx.fillText("cards.qianzhi.pw · 圣诞信", W / 2, H - 70);
  ctx.fillStyle = tpl.accentColor;
  ctx.fillRect(W / 2 - 40, H - 110, 80, 4);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("生成图片失败");
  return blob;
}

/**
 * Share poster: canvas-composited cover + greeting, downloaded as PNG.
 * No fonts are fetched (system serif only) and nothing leaves the device.
 */
export function SharePosterButton({ templateId, recipientName, greeting }: { templateId: CardTemplateId; recipientName: string; greeting: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const blob = await drawPoster(templateId, recipientName, greeting);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `圣诞信-${recipientName}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "生成海报失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void make()}
        disabled={busy}
        data-track="share_poster"
        data-track-target={templateId}
        className="rounded-lg px-2 py-1 text-xs text-stone-600 hover:bg-stone-100 disabled:opacity-40"
      >
        {busy ? "生成中…" : "分享海报"}
      </button>
      {error && <span role="alert" className="text-[11px] text-red-600">{error}</span>}
    </span>
  );
}
