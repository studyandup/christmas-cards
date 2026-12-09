"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminLetterPage, type AdminSession } from "@/lib/client/adminApi";
import { hideChristmasLoading } from "@/lib/loadingVeil";
import type { AdminStats, DeliveryDay, LetterWithOpenStats, SongCount } from "@/lib/letter/repository";

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });

const STATUS_LABELS: Record<string, string> = {
  all: "全部",
  opened: "已打开",
  unopened: "未打开",
  recalled: "已撤回",
  "in-transit": "在路上",
};

type Tab = "overview" | "letters" | "calendar" | "songs";

/** /admin: login gate + overview, letters, delivery calendar, top songs. */
export function AdminDashboard() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [key, setKey] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    // No 3D scene on this page: drop the loading veil as soon as React mounts.
    hideChristmasLoading();
    adminApi.session().then(setSession).catch(() => setSession({ configured: false, loggedIn: false }));
  }, []);

  const login = async () => {
    setBusy(true);
    setAuthError(null);
    try {
      await adminApi.login(key);
      setSession({ configured: true, loggedIn: true });
      setKey("");
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "登录失败");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await adminApi.logout().catch(() => undefined);
    setSession({ configured: true, loggedIn: false });
  };

  if (!session) return <Shell><p className="text-sm text-stone-400">加载中…</p></Shell>;

  if (!session.loggedIn) {
    return (
      <Shell>
        <div className="mx-auto max-w-sm rounded-2xl border border-stone-200/70 bg-white p-5">
          <h1 className="text-base font-semibold text-stone-900">后台登录</h1>
          <p className="mt-1 text-xs leading-relaxed text-stone-500">这里能看到所有人写的信和点击记录，只有管理员能进。</p>
          {session.configured ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void login();
              }}
              className="mt-4 space-y-3"
            >
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="输入后台口令"
                autoComplete="current-password"
                className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-stone-900"
              />
              {authError && <p role="alert" className="text-xs text-red-600">{authError}</p>}
              <button type="submit" disabled={busy || key.length === 0} className="w-full rounded-xl bg-stone-900 py-2.5 text-sm font-medium text-white disabled:opacity-40">
                {busy ? "登录中…" : "进入后台"}
              </button>
            </form>
          ) : (
            <div className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
              还没设置后台口令。去 Cloudflare 控制台 → Workers → christmas-letters → 设置 → 变量，新增变量
              <code className="mx-1 rounded bg-white px-1 py-0.5 font-mono">ADMIN_KEY</code>
              ，粘贴一个口令，重新部署后就能登录。
            </div>
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell onLogout={logout}>
      <nav className="mb-4 flex gap-1 overflow-x-auto" aria-label="后台分区">
        {(["overview", "letters", "calendar", "songs"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${tab === t ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {t === "overview" ? "总览" : t === "letters" ? "信件" : t === "calendar" ? "送达日历" : "热门歌曲"}
          </button>
        ))}
        <a href="/admin/clicks" className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-stone-600 ring-1 ring-stone-200">
          点击统计 →
        </a>
      </nav>
      {tab === "overview" && <Overview />}
      {tab === "letters" && <Letters />}
      {tab === "calendar" && <Calendar />}
      {tab === "songs" && <Songs />}
    </Shell>
  );
}

function Shell({ children, onLogout }: { children: React.ReactNode; onLogout?: () => void }) {
  return (
    <main className="min-h-dvh bg-[#fbfaf9] px-4 py-6">
      <div className="mx-auto max-w-2xl">
        <header className="mb-5 flex items-end justify-between">
          <div>
            <h1 className="text-lg font-semibold text-stone-900">圣诞信 · 后台</h1>
            <p className="text-xs text-stone-500">信件内容仅管理员可见，请勿外传。</p>
          </div>
          {onLogout && (
            <button type="button" onClick={onLogout} className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100">
              退出登录
            </button>
          )}
        </header>
        {children}
      </div>
    </main>
  );
}

function Overview() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [songs, setSongs] = useState<SongCount[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.overview().then(setStats).catch((e: unknown) => setError(e instanceof Error ? e.message : "加载失败"));
    adminApi.songs().then((r) => setSongs(r.songs.slice(0, 3))).catch(() => undefined);
  }, []);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!stats) return <p className="text-sm text-stone-400">加载中…</p>;
  const cards: { label: string; value: string }[] = [
    { label: "今日写信", value: String(stats.today) },
    { label: "本周写信", value: String(stats.thisWeek) },
    { label: "已送达", value: String(stats.delivered) },
    { label: "已打开", value: String(stats.opened) },
    { label: "打开率", value: `${Math.round(stats.openRate * 100)}%` },
    { label: "信件总数", value: String(stats.total) },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-stone-200/70 bg-white px-3 py-3">
            <div className="text-xl font-semibold tabular-nums text-stone-900">{c.value}</div>
            <div className="mt-0.5 text-[11px] text-stone-500">{c.label}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-stone-500">打开率 = 已打开 ÷ 已送达（{stats.opened} ÷ {stats.delivered}）。</p>
      {songs.length > 0 && (
        <section className="rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
          <h2 className="text-sm font-medium text-stone-900">最常被选的歌</h2>
          <ol className="mt-2 space-y-1">
            {songs.map((s, i) => (
              <li key={s.name} className="flex justify-between text-xs text-stone-600">
                <span>{i + 1}. {s.name}</span>
                <span className="tabular-nums">×{s.count}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Letters() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState<AdminLetterPage | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<LetterWithOpenStats | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(() => {
    adminApi
      .letters(q, status, pageNo)
      .then(setPage)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "加载失败"));
  }, [q, status, pageNo]);
  useEffect(load, [load]);
  // A new search or filter starts from page 1.
  useEffect(() => setPageNo(1), [q, status]);

  const doRecall = async (id: string) => {
    try {
      await adminApi.recall(id);
      setSelected(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "撤回失败");
    }
  };
  const doDelete = async (id: string) => {
    try {
      await adminApi.deleteLetter(id);
      setConfirmDelete(null);
      setSelected(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "删除失败");
    }
  };

  return (
    <div className="space-y-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="搜收件人 / 卡片 / 歌曲"
        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-stone-900"
      />
      <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="按状态筛选">
        {Object.entries(STATUS_LABELS).map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => setStatus(v)}
            aria-pressed={status === v}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${status === v ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>}
      {page === null && !error && <p className="text-sm text-stone-400">加载中…</p>}
      {page && page.letters.length === 0 && <p className="text-sm text-stone-500">没有符合条件的信。</p>}
      <ul className="space-y-2">
        {page?.letters.map((l) => {
          const state = l.recalledAt ? "已撤回" : l.openedAt ? "已打开" : new Date(l.deliverAt).getTime() <= Date.now() ? "已送达" : "在路上";
          return (
            <li key={l.id} className="rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
              <button type="button" onClick={() => setSelected(l)} className="block w-full text-left">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium text-stone-900">{l.recipientName}</span>
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">{state}</span>
                  <span className="text-[11px] text-stone-400">{l.templateId}</span>
                </span>
                <span className="mt-1 block text-xs text-stone-500">
                  写于 {fmtDateTime(l.createdAt)} · {fmtDate(l.deliverAt)}送达 · 打开 {l.openCount} 次
                  {l.lastOpenedAt ? ` · 最后 ${fmtDateTime(l.lastOpenedAt)}` : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {page && page.total > page.pageSize && (
        <div className="flex items-center justify-between text-xs text-stone-500">
          <span>共 {page.total} 封 · 第 {page.page} 页</span>
          <span className="flex gap-1">
            <button type="button" disabled={pageNo <= 1} onClick={() => setPageNo((n) => n - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-stone-200 disabled:opacity-40">上一页</button>
            <button type="button" disabled={pageNo * page.pageSize >= page.total} onClick={() => setPageNo((n) => n + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-stone-200 disabled:opacity-40">下一页</button>
          </span>
        </div>
      )}

      {selected && (
        <div role="dialog" aria-label="信件详情" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6" onClick={() => setSelected(null)}>
          <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-stone-900">给 {selected.recipientName} 的信</h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  {selected.templateId} · 写于 {fmtDateTime(selected.createdAt)} · {fmtDate(selected.deliverAt)}送达
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  打开 {selected.openCount} 次{selected.lastOpenedAt ? ` · 最后打开 ${fmtDateTime(selected.lastOpenedAt)}` : ""}
                  {selected.audioName ? ` · 音乐：${selected.audioName}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label="关闭" className="rounded-lg px-2 py-1 text-lg leading-none text-stone-400 hover:bg-stone-100">×</button>
            </div>
            <div className="mt-4 space-y-2">
              {selected.elements.length === 0 && <p className="text-sm text-stone-400">这封信里没有文字和贴纸。</p>}
              {selected.elements.map((el, i) => (
                <p key={i} className="rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-700">
                  {el.kind === "text" ? el.text : `贴纸：${el.stickerId}`}
                </p>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {!selected.recalledAt && !selected.openedAt && new Date(selected.deliverAt).getTime() > Date.now() && (
                <button type="button" onClick={() => void doRecall(selected.id)} className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700">
                  撤回这封信
                </button>
              )}
              {confirmDelete === selected.id ? (
                <span className="flex items-center gap-2">
                  <span className="text-xs text-red-600">删除后不可恢复，确定？</span>
                  <button type="button" onClick={() => void doDelete(selected.id)} className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-medium text-white">确定删除</button>
                  <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-xl border border-stone-300 px-3 py-2 text-xs">取消</button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(selected.id)} className="rounded-xl border border-red-200 px-3.5 py-2 text-xs font-medium text-red-600">
                  删除这封信
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Calendar() {
  const [days, setDays] = useState<DeliveryDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.calendar().then((r) => setDays(r.days)).catch((e: unknown) => setError(e instanceof Error ? e.message : "加载失败"));
  }, []);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!days) return <p className="text-sm text-stone-400">加载中…</p>;
  if (days.length === 0) return <p className="text-sm text-stone-500">还没有要送的信。</p>;
  return (
    <ul className="space-y-2">
      {days.map((d) => (
        <li key={d.date} className="rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-stone-900">{d.date}</span>
            <span className="text-xs text-stone-500">{d.count} 封</span>
          </div>
          <p className="mt-1 text-xs text-stone-500">给：{d.recipients.join("、")}</p>
        </li>
      ))}
    </ul>
  );
}

function Songs() {
  const [songs, setSongs] = useState<SongCount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    adminApi.songs().then((r) => setSongs(r.songs)).catch((e: unknown) => setError(e instanceof Error ? e.message : "加载失败"));
  }, []);
  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!songs) return <p className="text-sm text-stone-400">加载中…</p>;
  if (songs.length === 0) return <p className="text-sm text-stone-500">还没有人选过音乐。</p>;
  return (
    <ol className="space-y-2">
      {songs.map((s, i) => (
        <li key={s.name} className="flex items-center justify-between rounded-2xl border border-stone-200/70 bg-white px-4 py-3">
          <span className="text-sm text-stone-800">
            <span className="mr-2 tabular-nums text-stone-400">{i + 1}</span>
            {s.name}
          </span>
          <span className="text-xs tabular-nums text-stone-500">被选 {s.count} 次</span>
        </li>
      ))}
    </ol>
  );
}
