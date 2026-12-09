"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminClickPage } from "@/lib/client/adminApi";
import { hideChristmasLoading } from "@/lib/loadingVeil";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

/**
 * /admin/clicks: what visitors clicked, where, when; the hot-click ranking;
 * tap a visitor id to see that browser's click timeline. Visitors are
 * anonymous browser ids (localStorage), never names — the page says so.
 */
export function ClickStats() {
  const [visitor, setVisitor] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState<AdminClickPage | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi
      .clicks(applied, pageNo)
      .then(setPage)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "加载失败"));
  }, [applied, pageNo]);
  useEffect(() => {
    // No 3D scene on this page: drop the loading veil as soon as React mounts.
    hideChristmasLoading();
  }, []);
  useEffect(load, [load]);
  useEffect(() => setPageNo(1), [applied]);

  return (
    <main className="min-h-dvh bg-[#fbfaf9] px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <header className="mb-1 flex items-end justify-between">
          <h1 className="text-lg font-semibold text-stone-900">点击统计</h1>
          <a href="/admin" className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100">← 回后台</a>
        </header>
        <p className="mb-5 text-xs leading-relaxed text-stone-500">
          访客用浏览器里随机生成的匿名编号区分，站里没有登录，看不到任何人的真名；只能看到“某个浏览器点了什么”。
        </p>

        {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}

        <section className="mb-5 rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
          <h2 className="text-sm font-medium text-stone-900">热门点击</h2>
          {page === null && !error && <p className="mt-2 text-sm text-stone-400">加载中…</p>}
          {page && page.ranking.length === 0 && <p className="mt-2 text-sm text-stone-500">还没有记录到点击。</p>}
          <ol className="mt-2 space-y-1">
            {page?.ranking.map((r, i) => (
              <li key={`${r.label}-${r.kind}`} className="flex items-center justify-between text-xs text-stone-600">
                <span>
                  <span className="mr-2 tabular-nums text-stone-400">{i + 1}</span>
                  {r.label}
                  <span className="ml-2 rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">{r.kind}</span>
                </span>
                <span className="tabular-nums">×{r.count}</span>
              </li>
            ))}
          </ol>
        </section>

        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied(visitor.trim());
          }}
        >
          <input
            value={visitor}
            onChange={(e) => setVisitor(e.target.value)}
            placeholder="按访客编号看他的点击时间线"
            className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-900"
          />
          <button type="submit" className="shrink-0 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-medium text-white">查看</button>
          {applied && (
            <button type="button" onClick={() => { setVisitor(""); setApplied(""); }} className="shrink-0 rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-600">
              清除
            </button>
          )}
        </form>

        {page?.summary && (
          <p className="mb-3 rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-600">
            访客 <code className="font-mono">{applied}</code> 共点了 {page.summary.count} 次
            {page.summary.firstAt ? `，第一次 ${fmt(page.summary.firstAt)}，最后一次 ${fmt(page.summary.lastAt ?? page.summary.firstAt)}` : ""}
          </p>
        )}

        {page && page.events.length === 0 && <p className="text-sm text-stone-500">没有点击记录。</p>}
        <ul className="space-y-2">
          {page?.events.map((ev) => (
            <li key={ev.id} className="rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-medium text-stone-900">{ev.label}</span>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">{ev.kind}</span>
                <span className="text-[11px] text-stone-400">{ev.page}</span>
                <span className="ml-auto text-[11px] tabular-nums text-stone-400">{fmt(ev.createdAt)}</span>
              </div>
              <button
                type="button"
                onClick={() => { setVisitor(ev.visitorId); setApplied(ev.visitorId); }}
                className="mt-1 block font-mono text-[11px] text-stone-400 hover:text-stone-700"
                title="看这个访客的时间线"
              >
                {ev.visitorId}
              </button>
            </li>
          ))}
        </ul>
        {page && page.total > page.pageSize && (
          <div className="mt-3 flex items-center justify-between text-xs text-stone-500">
            <span>共 {page.total} 条 · 第 {page.page} 页</span>
            <span className="flex gap-1">
              <button type="button" disabled={pageNo <= 1} onClick={() => setPageNo((n) => n - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-stone-200 disabled:opacity-40">上一页</button>
              <button type="button" disabled={pageNo * page.pageSize >= page.total} onClick={() => setPageNo((n) => n + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-stone-200 disabled:opacity-40">下一页</button>
            </span>
          </div>
        )}
      </div>
    </main>
  );
}
