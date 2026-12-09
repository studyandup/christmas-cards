import { describe, expect, it, vi } from "vitest";
import { APP_DOWNLOADS, checkMusicDlUpdate, detectInstalledApp } from "./appDownload";

describe("app downloads", () => {
  it("lists the four apps; only the radio one has no verified address", () => {
    expect(APP_DOWNLOADS.map((a) => a.id)).toEqual(["main", "admin", "musicdl", "radio"]);
    expect(APP_DOWNLOADS.find((a) => a.id === "main")?.downloadUrl).toBe("https://qianzhi.pw/app/qingchun-dangan.apk");
    expect(APP_DOWNLOADS.find((a) => a.id === "admin")?.downloadUrl).toBe("https://qianzhi.pw/app/qingchun-dangan-admin.apk");
    expect(APP_DOWNLOADS.find((a) => a.id === "musicdl")?.downloadUrl).toBe("https://qianzhi.pw/app/qianzhi-musicdl.apk");
    expect(APP_DOWNLOADS.find((a) => a.id === "radio")?.downloadUrl).toBeNull();
  });

  it("recognises each app from its WebView UA marker", () => {
    const base = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
    expect(detectInstalledApp(`${base} QianzhiApp/1.6 (7)`)).toEqual({ id: "main", name: "Class Memory（主站 App）", code: 7 });
    expect(detectInstalledApp(`${base} QianzhiAdmin/1.1 (2)`)).toEqual({ id: "admin", name: "青春管理（管理版 App）", code: 2 });
    expect(detectInstalledApp(`${base} QianzhiMusicDL/1.2.2 (5)`)).toEqual({ id: "musicdl", name: "千栀音乐下载", code: 5 });
    expect(detectInstalledApp(`${base} QianzhiRadio/1.0 (1)`)).toEqual({ id: "radio", name: "千栀电台", code: 1 });
    expect(detectInstalledApp(base)).toBeNull();
    expect(detectInstalledApp(`${base} MicroMessenger/8.0`)).toBeNull();
  });

  it("compares the music-download version file against the installed code", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ versionName: "1.2.2", versionCode: 5, apkUrl: "https://qianzhi.pw/app/qianzhi-musicdl.apk" })));
    await expect(checkMusicDlUpdate(2, fetchImpl as unknown as typeof fetch)).resolves.toEqual({
      hasUpdate: true,
      version: { versionName: "1.2.2", versionCode: 5, apkUrl: "https://qianzhi.pw/app/qianzhi-musicdl.apk" },
    });
    await expect(checkMusicDlUpdate(5, fetchImpl as unknown as typeof fetch)).resolves.toMatchObject({ hasUpdate: false });
    expect(fetchImpl).toHaveBeenCalledWith("https://qianzhi.pw/app/musicdl-version.json");
  });
});
