/**
 * NetEase music through the user's own music station (music.qianzhi.pw).
 *
 * The station exposes the NetEase API at /api/netease/*, but it only accepts
 * same-origin browser calls (cross-site requests get 403). The cards Worker
 * calls it server to server instead, so no browser on either side needs a
 * NetEase login: search, the liked playlist and playable URLs are all fetched
 * as a guest. That also means only songs NetEase serves to guests play —
 * login-only songs resolve to nothing and the letter simply has no music.
 *
 * Playable URLs expire after ~20 minutes, so a letter stores only the song
 * id (inside its audioUrl as /api/music/url?id=...); the real URL is
 * resolved fresh every time the letter is opened.
 */

export interface NeteaseTrack {
  id: number;
  name: string;
  artists: string;
  album: string | null;
}

const NETEASE_API_BASE = "https://music.qianzhi.pw/api/netease";
/** The account's "我喜欢的音乐" playlist. */
export const LIKED_PLAYLIST_ID = 8288383507;

const FETCH_TIMEOUT_MS = 15_000;
const SEARCH_LIMIT = 20;
const PLAYLIST_LIMIT = 250;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function getJson(url: string, fetchImpl: FetchLike): Promise<unknown> {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) return null;
  try {
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

function toTrack(song: unknown): NeteaseTrack | null {
  if (!song || typeof song !== "object") return null;
  const s = song as { id?: unknown; name?: unknown; ar?: unknown; al?: unknown };
  if (typeof s.id !== "number" || !Number.isSafeInteger(s.id) || s.id <= 0) return null;
  if (typeof s.name !== "string" || !s.name.trim()) return null;
  const artists = Array.isArray(s.ar)
    ? (s.ar as { name?: unknown }[])
        .map((a) => (typeof a?.name === "string" ? a.name : ""))
        .filter(Boolean)
        .join(" / ")
    : "";
  const album =
    s.al && typeof s.al === "object" && typeof (s.al as { name?: unknown }).name === "string"
      ? (s.al as { name: string }).name
      : null;
  return { id: s.id, name: s.name, artists, album };
}

function toTracks(body: unknown, key: "result.songs" | "songs"): NeteaseTrack[] {
  const songs =
    key === "result.songs"
      ? (body as { result?: { songs?: unknown } } | null)?.result?.songs
      : (body as { songs?: unknown } | null)?.songs;
  if (!Array.isArray(songs)) return [];
  const out: NeteaseTrack[] = [];
  for (const song of songs) {
    const track = toTrack(song);
    if (track) out.push(track);
  }
  return out;
}

/** Search NetEase by song or artist name, as a guest. */
export async function searchNeteaseSongs(query: string, fetchImpl: FetchLike = fetch): Promise<NeteaseTrack[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `${NETEASE_API_BASE}/cloudsearch?keywords=${encodeURIComponent(q)}&type=1&limit=${SEARCH_LIMIT}`;
  return toTracks(await getJson(url, fetchImpl), "result.songs");
}

/** Tracks of the account's "我喜欢的音乐" playlist, as a guest. */
export async function likedPlaylistTracks(fetchImpl: FetchLike = fetch): Promise<NeteaseTrack[]> {
  const url = `${NETEASE_API_BASE}/playlist/track/all?id=${LIKED_PLAYLIST_ID}&limit=${PLAYLIST_LIMIT}`;
  return toTracks(await getJson(url, fetchImpl), "songs");
}

/**
 * A playable mp3 URL for a song, as a guest — or null when NetEase will not
 * serve this song without a login. The URL is http by default; browsers on
 * an https page would block it as mixed content, so it is upgraded to https
 * (the same file serves over both).
 */
export async function resolveNeteaseSongUrl(id: number, fetchImpl: FetchLike = fetch): Promise<string | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const url = `${NETEASE_API_BASE}/song/url/v1?id=${id}&level=standard`;
  const body = await getJson(url, fetchImpl);
  const item = (body as { data?: unknown } | null)?.data;
  const first = Array.isArray(item) ? item[0] : null;
  if (!first || typeof first !== "object") return null;
  const f = first as { code?: unknown; url?: unknown };
  if (f.code !== 200 || typeof f.url !== "string" || !f.url) return null;
  return f.url.replace(/^http:\/\//, "https://");
}

/** The audioUrl value a letter stores for a NetEase song. */
export function neteaseAudioUrl(id: number): string {
  return `/api/music/url?id=${id}`;
}

/** The song id inside a stored NetEase audioUrl, or null for anything else. */
export function parseNeteaseAudioUrl(value: string | null): number | null {
  if (!value || !value.startsWith("/api/music/url?")) return null;
  const id = new URL(value, "http://localhost").searchParams.get("id") ?? "";
  if (!/^\d+$/.test(id)) return null;
  const n = Number(id);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
