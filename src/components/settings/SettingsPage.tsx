"use client";

import { useEffect, useState } from "react";
import { APP_DOWNLOADS, checkMusicDlUpdate, detectInstalledApp, type AppDownloadEntry, type InstalledApp } from "@/lib/appDownload";
import { ClickTracker } from "@/lib/analytics/clickClient";
import { hideChristmasLoading } from "@/lib/loadingVeil";

type CheckState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "latest"; version: string }
  | { status: "update"; version: string; url: string }
  | { status: "notice"; text: string }
  | { status: "error"; text: string };

/** /settings: App 下载区（站里四个 App）+ 说明。 */
export function SettingsPage() {
  const [installed, setInstalled] = useState<InstalledApp | null>(null);
  const [checks, setChecks] = useState<Partial<Record<string, CheckState>>>({});

  useEffect(() => {
    // No 3D scene on this page: drop the loading veil as soon as React mounts.
    hideChristmasLoading();
    setInstalled(detectInstalledApp(window.navigator.userAgent));
  }, []);

  const setCheck = (id: string, state: CheckState) => setChecks((prev) => ({ ...prev, [id]: state }));

  const checkUpdate = async (app: AppDownloadEntry) => {
    if (app.updateCheck.kind === "open-home") {
      // 该 App 已有的更新检查在它自己的首页里：跳过去，它会自动弹更新框。
      window.location.href = app.updateCheck.homeUrl;
      return;
    }
    if (app.updateCheck.kind === "none") {
      setCheck(app.id, { status: "notice", text: app.updateCheck.note });
      return;
    }
    setCheck(app.id, { status: "checking" });
    try {
      const current = installed?.id === app.id ? installed.code : 0;
      const { hasUpdate, version } = await checkMusicDlUpdate(current);
      setCheck(
        app.id,
        hasUpdate
          ? { status: "update", version: version.versionName, url: version.apkUrl }
          : { status: "latest", version: version.versionName },
      );
    } catch (e) {
      setCheck(app.id, { status: "error", text: e instanceof Error ? e.message : "检查失败，请稍后再试" });
    }
  };

  return (
    <main className="min-h-dvh bg-[#fbfaf9] px-4 py-10">
      <ClickTracker />
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="text-lg font-semibold text-stone-900">设置</h1>
            <p className="text-xs text-stone-500">下载站里其他 App，或者看看你是不是在 App 里打开本站。</p>
          </div>
          <a href="/" className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white">回首页</a>
        </div>

        <section aria-label="App 下载" className="rounded-2xl border border-stone-200/70 bg-white">
          <h2 className="border-b border-stone-200/70 px-4 py-3 text-sm font-medium text-stone-900">App 下载</h2>
          <ul className="divide-y divide-stone-200/70">
            {APP_DOWNLOADS.map((app) => {
              const inThisApp = installed?.id === app.id;
              const check = checks[app.id] ?? { status: "idle" };
              return (
                <li key={app.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-stone-900">
                        {app.name}
                        {inThisApp && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">你正在用这个 App 打开</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500">{app.description}</p>
                    </div>
                    {inThisApp ? (
                      <button
                        type="button"
                        data-track="check_update"
                        data-track-target={app.name}
                        onClick={() => void checkUpdate(app)}
                        disabled={check.status === "checking"}
                        className="shrink-0 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-medium text-white disabled:opacity-40"
                      >
                        {check.status === "checking" ? "检查中…" : "检查更新"}
                      </button>
                    ) : app.downloadUrl ? (
                      <a
                        href={app.downloadUrl}
                        data-track="download_app"
                        data-track-target={app.name}
                        className="shrink-0 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-medium text-white"
                      >
                        下载 App
                      </a>
                    ) : (
                      <button type="button" disabled title="安装包还没发布到下载站" className="shrink-0 cursor-not-allowed rounded-xl bg-stone-100 px-3.5 py-2 text-xs font-medium text-stone-400">
                        待提供
                      </button>
                    )}
                  </div>
                  {check.status === "latest" && <p className="mt-2 text-xs text-emerald-700">已是最新版（v{check.version}）。</p>}
                  {check.status === "update" && (
                    <p className="mt-2 text-xs text-stone-700">
                      发现新版 v{check.version}：
                      <a href={check.url} data-track="download_app_update" data-track-target={app.name} className="ml-1 font-medium text-stone-900 underline">
                        下载新版
                      </a>
                    </p>
                  )}
                  {check.status === "notice" && <p className="mt-2 text-xs text-stone-500">{check.text}</p>}
                  {check.status === "error" && <p role="alert" className="mt-2 text-xs text-red-600">{check.text}</p>}
                  {inThisApp && check.status === "idle" && app.updateCheck.kind !== "none" && (
                    <p className="mt-2 text-xs text-stone-400">{app.updateCheck.note}</p>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="border-t border-stone-200/70 px-4 py-3 text-[11px] leading-relaxed text-stone-400">
            圣诞贺卡还没有自己的 App（贺卡 App 需另立项）。上面三个安装包来自主站下载站，点下载会在浏览器里保存 APK，安装时按手机提示允许“安装未知应用”即可。
          </p>
        </section>
      </div>
    </main>
  );
}
