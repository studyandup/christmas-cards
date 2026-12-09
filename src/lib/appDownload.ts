/**
 * 设置页「App 下载」区：站里四个 App 的下载入口。
 *
 * 地址核实情况（2026-11-29，仓库实查，不编地址）：
 *  - 主站 / 管理版 / 音乐下载：安装包文件就在 qznb 仓库 public/app/ 里，
 *    随主站 GitHub Pages 发布，地址即 https://qianzhi.pw/app/<文件名>；
 *    音乐下载的地址还被 public/app/musicdl-version.json 里的 apkUrl 印证。
 *  - 电台：安装包只在本地 ~/workspace/your_files/radio-app/ 里，没有发布到
 *    qianzhi.pw/app/，所以 downloadUrl 留空、按钮置灰写“待提供”。
 *  - 圣诞贺卡站本身没有 APK，不在这批里新打，见设置页里的说明。
 *
 * “检查更新”规则（用户定）：已经在某个 App 里打开本站（App 内 WebView 的
 * UA 标识）时，那个 App 的按钮显示“检查更新”而不是“下载”，点它走该 App
 * 已有的更新检查方式；没有现成方式的（电台）先弹提示说明。
 */

/** UA 里的 App 标识，都是从各 App 的壳源码里抄来的原样。 */
export const APP_UA_MARKERS = {
  main: "QianzhiApp/",
  admin: "QianzhiAdmin/",
  musicdl: "QianzhiMusicDL/",
  radio: "QianzhiRadio/",
} as const;

export type AppId = keyof typeof APP_UA_MARKERS;

/** 点“检查更新”时走的方式。 */
export type UpdateCheck =
  | { kind: "open-home"; homeUrl: string; note: string }
  | { kind: "version-file"; versionUrl: string; note: string }
  | { kind: "none"; note: string };

export interface AppDownloadEntry {
  id: AppId;
  name: string;
  description: string;
  /** null = 地址未核实，按钮置灰“待提供”。 */
  downloadUrl: string | null;
  updateCheck: UpdateCheck;
}

export const APP_DOWNLOADS: AppDownloadEntry[] = [
  {
    id: "main",
    name: "Class Memory（主站 App）",
    description: "班级档案主站，动态、表白墙、私聊都在里面。",
    downloadUrl: "https://qianzhi.pw/app/qingchun-dangan.apk",
    updateCheck: {
      kind: "open-home",
      homeUrl: "https://qianzhi.pw/",
      note: "打开主站首页，主站 App 会自动比对后台版本、有新版就弹更新框。",
    },
  },
  {
    id: "admin",
    name: "青春管理（管理版 App）",
    description: "管理后台 App，审核、广播、成员管理都在里面。",
    downloadUrl: "https://qianzhi.pw/app/qingchun-dangan-admin.apk",
    updateCheck: {
      kind: "open-home",
      homeUrl: "https://admin.qianzhi.pw/",
      note: "打开管理后台，管理版 App 会走自己的更新通道比对版本。",
    },
  },
  {
    id: "musicdl",
    name: "千栀音乐下载",
    description: "下载网易云音乐到手机，支持 NCM 转 MP3。",
    downloadUrl: "https://qianzhi.pw/app/qianzhi-musicdl.apk",
    updateCheck: {
      kind: "version-file",
      versionUrl: "https://qianzhi.pw/app/musicdl-version.json",
      note: "拉取版本文件比对序号，有新版就给下载链接。",
    },
  },
  {
    id: "radio",
    name: "千栀电台",
    description: "3D 音乐电台，横屏使用。",
    downloadUrl: null,
    updateCheck: {
      kind: "none",
      note: "电台 App 暂无在线更新检查，安装包也还没发布到下载站。",
    },
  },
];

export interface InstalledApp {
  id: AppId;
  name: string;
  code: number;
}

function parseCode(ua: string, marker: string): number | null {
  const m = ua.match(new RegExp(`${marker.replace("/", "\\/")}([0-9.]+) \\((\\d+)\\)`));
  return m ? Number(m[2]) : null;
}

/**
 * 从 UA 里认出当前是在哪个 App 的 WebView 里。返回 null = 在浏览器里打开，
 * 全部显示“下载”。只认壳源码里写死的那几个标记，不猜。
 */
export function detectInstalledApp(userAgent: string): InstalledApp | null {
  for (const entry of APP_DOWNLOADS) {
    const marker = APP_UA_MARKERS[entry.id];
    if (!userAgent.includes(marker)) continue;
    const code = parseCode(userAgent, marker);
    return { id: entry.id, name: entry.name, code: code ?? 1 };
  }
  return null;
}

/** 音乐下载的版本文件长这样；序号比 UA 里的大就是有新版。 */
export interface MusicDlVersion {
  versionName: string;
  versionCode: number;
  apkUrl: string;
}

export async function checkMusicDlUpdate(
  currentCode: number,
  fetchImpl: typeof fetch = fetch,
): Promise<{ hasUpdate: boolean; version: MusicDlVersion }> {
  const res = await fetchImpl("https://qianzhi.pw/app/musicdl-version.json");
  if (!res.ok) throw new Error(`版本文件请求失败 (${res.status})`);
  const version = (await res.json()) as MusicDlVersion;
  if (typeof version.versionCode !== "number" || typeof version.apkUrl !== "string") {
    throw new Error("版本文件格式不对");
  }
  return { hasUpdate: version.versionCode > currentCode, version };
}
