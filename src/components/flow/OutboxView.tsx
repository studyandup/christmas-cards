"use client";

import { useCallback, useEffect, useState } from "react";
import { Toast, useToast } from "@/components/Toast";
import { ClickTracker } from "@/lib/analytics/clickClient";
import { SharePosterButton } from "@/components/share/SharePoster";
import { copyText } from "@/lib/client/clipboard";
import { lettersApi, type OutboxEntryWithStats } from "@/lib/client/lettersApi";
import { rememberOutbox } from "@/lib/client/outboxStorage";
import { hideChristmasLoading } from "@/lib/loadingVeil";
import type { LetterStatus } from "@/lib/letter/model";

const STATUS: Record<LetterStatus, { label: string; className: string }> = {
  "in-transit": { label: "在路上", className: "bg-amber-50 text-amber-800" },
  delivered: { label: "已送达", className: "bg-sky-50 text-sky-800" },
  opened: { label: "已拆封", className: "bg-emerald-50 text-emerald-800" },
  recalled: { label: "已撤回", className: "bg-stone-100 text-stone-500" },
  "limit-reached": { label: "已达打开上限", className: "bg-stone-100 text-stone-600" },
  expired: { label: "已过期", className: "bg-stone-100 text-stone-500" },
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** The sender's outbox (spec §6): where each letter is, plus copy / recall. */
export function OutboxView({ outboxId }: { outboxId: string }) {
  const [letters, setLetters] = useState<OutboxEntryWithStats[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmRecallId, setConfirmRecallId] = useState<string | null>(null);
  const [recallingId, setRecallingId] = useState<string | null>(null);
  const { toast, show } = useToast();

  useEffect(() => {
    hideChristmasLoading();
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await lettersApi.getOutbox(outboxId);
      setLetters(r.letters);
      setError(null);
      rememberOutbox(window.localStorage, outboxId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "寄件箱加载失败");
    }
  }, [outboxId]);
  useEffect(() => { void load(); }, [load]);

  const copy = async (id: string) => {
    const url = `${window.location.origin}/letter/${id}`;
    if (await copyText(url)) {
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
      show({ tone: "ok", text: "链接已复制" });
    } else {
      show({ tone: "error", text: "没能自动复制，请打开这封信后复制地址" });
    }
  };

  const recall = async (id: string) => {
    if (recallingId) return;
    setRecallingId(id);
    try {
      await lettersApi.recall(id, outboxId);
      setLetters((current) => current?.map((letter) =>
        letter.id === id ? { ...letter, status: "recalled" as const } : letter
      ) ?? current);
      setConfirmRecallId(null);
      show({ tone: "ok", text: "信件已成功撤回" });
      await load();
    } catch (e) {
      const message = e instanceof Error ? e.message : "撤回失败";
      setError(message);
      show({ tone: "error", text: message });
      setConfirmRecallId(null);
      await load();
    } finally {
      setRecallingId(null);
    }
  };

  const pendingRecall = letters?.find((letter) => letter.id === confirmRecallId);

  return (
    <main className="min-h-dvh bg-[#fbfaf9] px-4 py-10">
      <ClickTracker />
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="text-lg font-semibold text-stone-900">寄件箱</h1>
            <p className="text-xs text-stone-500">只有知道这个链接的人能看到这里。</p>
          </div>
          <a href="/" className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white">再写一封</a>
        </div>
        {error && <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600" role="alert">{error}</p>}
        {letters === null && !error && <p className="text-sm text-stone-400">加载中…</p>}
        {letters?.length === 0 && <p className="text-sm text-stone-500">还没有寄出的信。</p>}
        <ul className="divide-y divide-stone-200/70 rounded-2xl border border-stone-200/70 bg-white">
          {letters?.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="text-sm font-medium text-stone-900">{l.recipientName}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${STATUS[l.status].className}`}>{STATUS[l.status].label}</span>
              <span className="text-[11px] text-stone-400">
                {l.openedAt ? `${fmt(l.openedAt)} 首次拆开` : `${fmt(l.deliverAt)} 送达`}
              </span>
              <span className="w-full pl-0 text-[11px] text-stone-400 sm:w-auto">
                已打开 {l.openCount} / {l.maxOpens ?? "不限"} 次
                {l.expiresAt ? ` · 有效至 ${fmt(l.expiresAt)}` : " · 不过期"}
                {l.lastOpenedAt ? ` · 最后 ${fmt(l.lastOpenedAt)}` : ""}
              </span>
              <span className="ml-auto flex gap-1">
                <SharePosterButton templateId={l.templateId} recipientName={l.recipientName} greeting={l.greeting} />
                {!["recalled", "limit-reached", "expired"].includes(l.status) && (
                  <button type="button" onClick={() => copy(l.id)} data-track="copy_letter_link" className="rounded-lg px-2 py-1 text-xs text-stone-600 hover:bg-stone-100">
                    {copied === l.id ? "已复制" : "复制链接"}
                  </button>
                )}
                {l.status === "in-transit" && (
                  <button
                    type="button"
                    onClick={() => setConfirmRecallId(l.id)}
                    disabled={recallingId !== null}
                    data-track="recall_letter"
                    className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    撤回
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {pendingRecall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/35 px-5 py-8" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !recallingId) setConfirmRecallId(null);
        }}>
          <section
            aria-labelledby="recall-title"
            aria-describedby="recall-description"
            aria-modal="true"
            role="dialog"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
          >
            <h2 id="recall-title" className="text-base font-semibold text-stone-900">确认撤回这封信？</h2>
            <p id="recall-description" className="mt-2 text-sm leading-6 text-stone-600">
              撤回后，收件人将无法再通过原链接查看信件内容。此操作不可恢复。
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={recallingId !== null}
                onClick={() => setConfirmRecallId(null)}
                className="rounded-xl px-3 py-2 text-sm text-stone-600 hover:bg-stone-100 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="button"
                disabled={recallingId !== null}
                onClick={() => void recall(pendingRecall.id)}
                className="rounded-xl bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
              >
                {recallingId === pendingRecall.id ? "正在撤回…" : "确认撤回"}
              </button>
            </div>
          </section>
        </div>
      )}
      <Toast toast={toast} />
    </main>
  );
}
