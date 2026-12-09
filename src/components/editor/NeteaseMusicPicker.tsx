"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ListMusic, Music, Pause, Play, Search, Upload, X } from "lucide-react";

interface MusicTrack {
  id: number | string;
  name: string;
  artists: string;
  album: string | null;
  source: "local" | "netease";
  playable?: boolean | null;
}

interface NeteaseMusicPickerProps {
  audioName: string | null;
  audioUrl: string | null;
  onChange(audio: { url: string; name: string } | null): void;
}

/** The audioUrl a letter stores for a song of either source (the id is all it holds). */
const audioUrlFor = (id: number | string): string => `/api/music/url?id=${id}`;

/** How many NetEase tracks to check for playability at once. */
const PROBE_LIMIT = 60;

/** A song the sender imported: an uploaded file or a pasted direct link. */
interface MyMusicItem {
  kind: "upload" | "link";
  /** Upload: the KV id (up_...); link: the direct URL itself. */
  id: string;
  url: string;
  name: string;
  addedAt: number;
}

/** The sender's imports live in this device's localStorage, not on the server. */
const MY_MUSIC_KEY = "christmas-cards-my-music-v1";

type Category = "local" | "netease" | "mine";
type NeteaseTab = "search" | "liked";

/**
 * Pick one song for the letter, from two sources: the station's own free
 * library (every track there is guaranteed to play for the recipient) or
 * NetEase (search by name or artist, or browse the account's "我喜欢的音乐"
 * playlist). No upload: the letter only stores the song id, and the playable
 * link is resolved fresh when the letter is opened. NetEase keeps some songs
 * behind a login — those are checked and marked 放不了, so the sender finds
 * out here instead of the recipient finding out later.
 */
export function NeteaseMusicPicker({ audioName, audioUrl, onChange }: NeteaseMusicPickerProps) {
  const [category, setCategory] = useState<Category>("local");
  const [neteaseTab, setNeteaseTab] = useState<NeteaseTab>("search");
  const [localTracks, setLocalTracks] = useState<MusicTrack[] | null>(null);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localFilter, setLocalFilter] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [liked, setLiked] = useState<MusicTrack[] | null>(null);
  const [likedLoading, setLikedLoading] = useState(false);
  const [likedError, setLikedError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  /** NetEase song id -> whether it plays for a guest (only set after checking). */
  const [playable, setPlayable] = useState<Record<number, boolean>>({});
  const probedRef = useRef<Set<number>>(new Set());
  const [myMusic, setMyMusic] = useState<MyMusicItem[]>([]);
  const [myLoaded, setMyLoaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [checkingLink, setCheckingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const stop = () => {
    audio.current?.pause();
    setPlaying(false);
  };

  const preview = (url: string) => {
    stop();
    setWarning(null);
    const el = new Audio(url);
    el.onended = () => setPlaying(false);
    el.onerror = () => {
      setPlaying(false);
      setWarning("这首歌可能放不出来，换一首试试");
    };
    audio.current = el;
    el.play()
      .then(() => setPlaying(true))
      .catch(() => {
        setPlaying(false);
        setWarning("这首歌可能放不出来，换一首试试");
      });
  };

  const toggle = () => {
    if (!audioUrl) return;
    if (playing) {
      stop();
      return;
    }
    preview(audioUrl);
  };

  const select = (track: MusicTrack) => {
    const url = audioUrlFor(track.id);
    const name = track.artists ? `${track.name} — ${track.artists}` : track.name;
    onChange({ url, name });
    preview(url);
  };

  const remove = () => {
    stop();
    setWarning(null);
    onChange(null);
  };

  const saveMyMusic = (items: MyMusicItem[]) => {
    setMyMusic(items);
    try {
      window.localStorage.setItem(MY_MUSIC_KEY, JSON.stringify(items));
    } catch {
      // Private mode or full storage: the list just does not persist.
    }
  };

  const selectMy = (item: MyMusicItem) => {
    onChange({ url: item.url, name: item.name });
    preview(item.url);
  };

  const removeMy = (id: string) => {
    const target = myMusic.find((m) => m.id === id);
    if (target?.url === audioUrl) {
      stop();
      onChange(null);
    }
    saveMyMusic(myMusic.filter((m) => m.id !== id));
  };

  const uploadFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/music/upload", { method: "POST", body: form });
      const body = (await res.json()) as {
        success: boolean;
        data?: { id: string; name: string; audioUrl: string };
        error?: string;
      };
      if (!res.ok || !body.success || !body.data) throw new Error(body.error ?? "上传失败");
      const item: MyMusicItem = {
        kind: "upload",
        id: body.data.id,
        url: body.data.audioUrl,
        name: body.data.name,
        addedAt: Date.now(),
      };
      saveMyMusic([item, ...myMusic.filter((m) => m.id !== item.id)]);
      onChange({ url: item.url, name: item.name });
      preview(item.url);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const addLink = async () => {
    const url = linkUrl.trim();
    if (!url) return;
    setCheckingLink(true);
    setLinkError(null);
    try {
      const res = await fetch("/api/music/check-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const body = (await res.json()) as { success: boolean; error?: string };
      if (!res.ok || !body.success) throw new Error(body.error ?? "这个链接放不了");
      const tail = url.split("/").pop()?.split("?")[0] ?? "";
      const name = tail ? decodeURIComponent(tail) : "音乐链接";
      const item: MyMusicItem = { kind: "link", id: url, url, name, addedAt: Date.now() };
      saveMyMusic([item, ...myMusic.filter((m) => m.url !== url)]);
      setLinkUrl("");
      onChange({ url, name });
      preview(url);
    } catch (e) {
      setLinkError(e instanceof Error ? e.message : "这个链接放不了");
    } finally {
      setCheckingLink(false);
    }
  };

  // The sender's own imports live on this device; load them once.
  useEffect(() => {
    if (category !== "mine" || myLoaded) return;
    try {
      const raw = window.localStorage.getItem(MY_MUSIC_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setMyMusic(
        Array.isArray(parsed)
          ? parsed.filter(
              (m): m is MyMusicItem =>
                !!m &&
                typeof m === "object" &&
                ((m as MyMusicItem).kind === "upload" || (m as MyMusicItem).kind === "link") &&
                typeof (m as MyMusicItem).id === "string" &&
                typeof (m as MyMusicItem).url === "string" &&
                typeof (m as MyMusicItem).name === "string",
            )
          : [],
      );
    } catch {
      setMyMusic([]);
    }
    setMyLoaded(true);
  }, [category, myLoaded]);

  // The local library loads once, when its tab is first opened.
  useEffect(() => {
    if (category !== "local" || localTracks !== null || localLoading) return;
    setLocalLoading(true);
    fetch("/api/music/local")
      .then(async (res) => {
        const body = (await res.json()) as { success: boolean; data?: { tracks: MusicTrack[] }; error?: string };
        if (!res.ok || !body.success) throw new Error(body.error ?? "打不开站内音乐");
        setLocalTracks(body.data?.tracks ?? []);
        setLocalError(null);
      })
      .catch(() => {
        setLocalError("站内音乐打不开，再试一次");
      })
      .finally(() => setLocalLoading(false));
  }, [category, localTracks, localLoading]);

  // Debounced search: the sender types a name or an artist (NetEase).
  useEffect(() => {
    if (category !== "netease" || neteaseTab !== "search") return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      fetch(`/api/music/search?q=${encodeURIComponent(q)}`)
        .then(async (res) => {
          const body = (await res.json()) as { success: boolean; data?: { tracks: MusicTrack[] }; error?: string };
          if (!res.ok || !body.success) throw new Error(body.error ?? "搜不到");
          setResults(body.data?.tracks ?? []);
          setSearchError(null);
        })
        .catch(() => {
          setResults([]);
          setSearchError("搜不到，再试一次");
        })
        .finally(() => setSearching(false));
    }, 400);
    return () => clearTimeout(timer);
  }, [query, category, neteaseTab]);

  // The liked playlist loads once, when its tab is first opened.
  useEffect(() => {
    if (category !== "netease" || neteaseTab !== "liked" || liked !== null || likedLoading) return;
    setLikedLoading(true);
    fetch("/api/music/playlist")
      .then(async (res) => {
        const body = (await res.json()) as { success: boolean; data?: { tracks: MusicTrack[] }; error?: string };
        if (!res.ok || !body.success) throw new Error(body.error ?? "打不开歌单");
        setLiked(body.data?.tracks ?? []);
        setLikedError(null);
      })
      .catch(() => {
        setLikedError("歌单打不开，再试一次");
      })
      .finally(() => setLikedLoading(false));
  }, [category, neteaseTab, liked, likedLoading]);

  // Check whether NetEase tracks play for a guest, so the ones that do not
  // are marked instead of failing on the recipient. Local tracks always play
  // and are never checked. Unknown (unprobed or failed check) stays enabled.
  const probeNetease = useCallback((tracks: MusicTrack[]) => {
    const fresh = tracks
      .filter((t) => t.source === "netease" && typeof t.id === "number" && !probedRef.current.has(t.id))
      .slice(0, PROBE_LIMIT);
    if (fresh.length === 0) return;
    fresh.forEach((t) => probedRef.current.add(t.id as number));
    Promise.all(
      fresh.map(async (t) => {
        try {
          const res = await fetch(`/api/music/url?id=${t.id}&check=1`);
          const body = (await res.json()) as { success?: boolean; data?: { playable?: boolean } };
          return [t.id, body?.data?.playable === false ? false : body?.data?.playable === true ? true : null] as const;
        } catch {
          return [t.id, null] as const;
        }
      }),
    ).then((pairs) => {
      setPlayable((prev) => {
        const next = { ...prev };
        for (const [id, p] of pairs) if (p !== null) next[id as number] = p;
        return next;
      });
    });
  }, []);

  useEffect(() => {
    if (category !== "netease" || neteaseTab !== "search") return;
    probeNetease(results);
  }, [category, neteaseTab, results, probeNetease]);

  const visibleLiked = (liked ?? []).filter((t) => {
    const f = filter.trim();
    if (!f) return true;
    return `${t.name} ${t.artists}`.includes(f);
  });

  useEffect(() => {
    if (category !== "netease" || neteaseTab !== "liked") return;
    probeNetease(visibleLiked);
    // Already-checked ids are skipped inside probeNetease, so typing in the
    // filter only checks tracks that have not been checked yet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, neteaseTab, liked, filter, probeNetease]);

  const filteredLocal = (localTracks ?? []).filter((t) => {
    const f = localFilter.trim().toLowerCase();
    if (!f) return true;
    return `${t.name} ${t.artists}`.toLowerCase().includes(f);
  });

  const localRow = (track: MusicTrack) => (
    <li key={track.id}>
      <button
        type="button"
        onClick={() => select(track)}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-stone-100"
      >
        <Music className="h-3.5 w-3.5 shrink-0 text-stone-400" />
        <span className="min-w-0 flex-1 truncate">
          {track.name}
          {track.artists && <span className="text-stone-400"> — {track.artists}</span>}
        </span>
        <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">免费</span>
      </button>
    </li>
  );

  const neteaseRow = (track: MusicTrack) => {
    const checked = typeof track.id === "number" ? playable[track.id] : undefined;
    const unplayable = checked === false;
    return (
      <li key={track.id}>
        <button
          type="button"
          disabled={unplayable}
          onClick={() => select(track)}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-stone-100 ${unplayable ? "opacity-50" : ""}`}
        >
          <Music className="h-3.5 w-3.5 shrink-0 text-stone-400" />
          <span className="min-w-0 flex-1 truncate">
            {track.name}
            {track.artists && <span className="text-stone-400"> — {track.artists}</span>}
          </span>
          {unplayable && (
            <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">放不了</span>
          )}
        </button>
      </li>
    );
  };

  const categoryTabs = (
    <div className="flex gap-1 rounded-lg bg-stone-100 p-0.5 text-[11px]">
      <button
        type="button"
        onClick={() => setCategory("local")}
        className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 ${category === "local" ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
      >
        <Music className="h-3 w-3" />
        站内免费音乐
      </button>
      <button
        type="button"
        onClick={() => setCategory("netease")}
        className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 ${category === "netease" ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
      >
        <Search className="h-3 w-3" />
        网易云音乐
      </button>
      <button
        type="button"
        onClick={() => setCategory("mine")}
        className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 ${category === "mine" ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
      >
        <Upload className="h-3 w-3" />
        我的音乐
      </button>
    </div>
  );

  const neteaseTabs = (
    <div className="flex gap-1 rounded-lg bg-stone-100 p-0.5 text-[11px]">
      <button
        type="button"
        onClick={() => setNeteaseTab("search")}
        className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 ${neteaseTab === "search" ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
      >
        <Search className="h-3 w-3" />
        搜歌
      </button>
      <button
        type="button"
        onClick={() => setNeteaseTab("liked")}
        className={`flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 ${neteaseTab === "liked" ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}
      >
        <ListMusic className="h-3 w-3" />
        我喜欢的
      </button>
    </div>
  );

  return (
    <div className="space-y-2">
      {audioName && audioUrl ? (
        <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs">
          <button type="button" aria-label={playing ? "暂停" : "试听"} onClick={toggle} className="text-stone-700 hover:text-stone-900">
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <Music className="h-3.5 w-3.5 shrink-0 text-stone-400" />
          <span className="min-w-0 flex-1 truncate">{audioName}</span>
          <button type="button" aria-label="移除歌曲" onClick={remove} className="text-stone-400 hover:text-red-600">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-stone-400">
          站内音乐和你自己传的歌一定能放；网易云有些歌因为版权放不了，会标出来。不选就是没有音乐。
        </p>
      )}
      {warning && <p className="text-[11px] text-amber-600">{warning}</p>}
      {categoryTabs}
      {category === "local" ? (
        <div className="space-y-1.5">
          <input
            type="search"
            value={localFilter}
            onChange={(e) => setLocalFilter(e.target.value)}
            placeholder="在站内音乐里找"
            aria-label="在站内音乐里筛选"
            className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none placeholder:text-stone-400 focus:border-stone-400"
          />
          {localLoading && <p className="px-1 text-[11px] text-stone-400">正在打开站内音乐…</p>}
          {localError && <p className="px-1 text-[11px] text-red-600">{localError}</p>}
          {localTracks && (
            <>
              <p className="px-1 text-[11px] text-stone-400">
                共 {localTracks.length} 首，全部免费、收信人一定能听到
              </p>
              <ul className="max-h-56 space-y-0.5 overflow-y-auto">{filteredLocal.map(localRow)}</ul>
              <p className="px-1 text-[11px] text-stone-400">
                音乐来源与署名见{" "}
                <a href="/music/ATTRIBUTION.md" target="_blank" rel="noreferrer" className="underline">
                  音乐署名
                </a>
              </p>
            </>
          )}
        </div>
      ) : category === "mine" ? (
        <div className="space-y-2">
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,.mp3,.ogg,.m4a,.wav,.flac,.webm"
            className="hidden"
            aria-label="上传音乐文件"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void uploadFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
            className="w-full rounded-xl border border-dashed border-stone-300 px-3 py-2.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            {uploading ? "正在上传…" : "上传音乐文件"}
          </button>
          <p className="px-1 text-[11px] text-stone-400">
            mp3、ogg、m4a、wav、flac、webm，20 MB 以内；传到站里，收信人直接播
          </p>
          {uploadError && <p className="px-1 text-[11px] text-red-600">{uploadError}</p>}
          <div className="flex gap-1.5">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="粘贴音乐直链，例如 https://…/song.mp3"
              aria-label="粘贴音乐链接"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none placeholder:text-stone-400 focus:border-stone-400"
            />
            <button
              type="button"
              onClick={() => void addLink()}
              disabled={checkingLink || !linkUrl.trim()}
              className="shrink-0 rounded-xl bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {checkingLink ? "正在检查…" : "添加"}
            </button>
          </div>
          {linkError && <p className="px-1 text-[11px] text-red-600">{linkError}</p>}
          <p className="px-1 text-[11px] text-stone-400">先检查是不是音频直链，能播才放进信里</p>
          {myMusic.length > 0 && (
            <ul className="max-h-56 space-y-0.5 overflow-y-auto">
              {myMusic.map((item) => {
                const selected = audioUrl === item.url;
                return (
                  <li key={item.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectMy(item)}
                      className={`min-w-0 flex-1 rounded-xl px-3 py-2 text-left text-xs transition ${
                        selected ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      <span className="block truncate">{item.name}</span>
                      <span className={`text-[10px] ${selected ? "text-stone-300" : "text-stone-400"}`}>
                        {item.kind === "upload" ? "已上传" : "链接"}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`移除 ${item.name}`}
                      onClick={() => removeMy(item.id)}
                      className="shrink-0 rounded-lg px-1.5 py-1 text-stone-400 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {myMusic.length === 0 && (
            <p className="px-1 text-[11px] text-stone-400">
              还没导入过音乐；导入的歌只保存在这台设备上，信发出后收信人按信里的地址播放
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {neteaseTabs}
          {neteaseTab === "search" ? (
            <div className="space-y-1.5">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="输入歌名或歌手名"
                aria-label="搜索歌曲"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none placeholder:text-stone-400 focus:border-stone-400"
              />
              {searching && <p className="px-1 text-[11px] text-stone-400">正在搜…</p>}
              {searchError && <p className="px-1 text-[11px] text-red-600">{searchError}</p>}
              {!searching && query.trim() && results.length === 0 && !searchError && (
                <p className="px-1 text-[11px] text-stone-400">没搜到这首歌，换个词试试</p>
              )}
              {results.length > 0 && (
                <ul className="max-h-56 space-y-0.5 overflow-y-auto">{results.map(neteaseRow)}</ul>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <input
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="在歌单里找"
                aria-label="在歌单里筛选"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs outline-none placeholder:text-stone-400 focus:border-stone-400"
              />
              {likedLoading && <p className="px-1 text-[11px] text-stone-400">正在打开歌单…</p>}
              {likedError && <p className="px-1 text-[11px] text-red-600">{likedError}</p>}
              {liked && (
                <>
                  <p className="px-1 text-[11px] text-stone-400">
                    共 {liked.length} 首{visibleLiked.length > PROBE_LIMIT ? `，只检测了前 ${PROBE_LIMIT} 首的播放状态` : ""}
                  </p>
                  <ul className="max-h-56 space-y-0.5 overflow-y-auto">{visibleLiked.map(neteaseRow)}</ul>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
