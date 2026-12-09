/**
 * The station's own free music library: tracks bundled with the site in
 * public/music/ (CC0 / CC-BY / public-domain recordings — see
 * public/music/ATTRIBUTION.md for the licence of each track).
 *
 * These files ship with the Worker as Static Assets, so they play for
 * everyone, guest or not, with no login and no extra service. A letter
 * stores only the track id (inside its audioUrl as
 * /api/music/url?id=local-...), exactly like a NetEase song.
 */
import catalog from "../../../public/music/catalog.json";

export interface LocalTrack {
  id: string;
  title: string;
  artist: string;
  file: string;
  license: string;
  source: string;
  attribution: string | null;
}

/** Local ids are namespaced so the url route can tell them from NetEase ids. */
const LOCAL_ID_PATTERN = /^local-[a-z0-9-]+$/;
const FILE_PATTERN = /^[^/]+\.(mp3|ogg)$/i;

function isValidEntry(entry: unknown): entry is LocalTrack {
  if (!entry || typeof entry !== "object") return false;
  const e = entry as Partial<LocalTrack>;
  return (
    typeof e.id === "string" &&
    LOCAL_ID_PATTERN.test(e.id) &&
    typeof e.title === "string" &&
    e.title.trim().length > 0 &&
    typeof e.artist === "string" &&
    e.artist.trim().length > 0 &&
    typeof e.file === "string" &&
    FILE_PATTERN.test(e.file) &&
    typeof e.license === "string" &&
    e.license.trim().length > 0 &&
    typeof e.source === "string" &&
    e.source.trim().length > 0 &&
    (e.attribution === null || typeof e.attribution === "string")
  );
}

/** The catalog, in order, with bad rows dropped and duplicate ids removed. */
export const LOCAL_TRACKS: LocalTrack[] = (() => {
  const seen = new Set<string>();
  const out: LocalTrack[] = [];
  for (const entry of catalog as unknown[]) {
    if (!isValidEntry(entry) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    out.push(entry);
  }
  return out;
})();

/** One local track by id, or null for anything else. */
export function getLocalTrack(id: string): LocalTrack | null {
  if (!LOCAL_ID_PATTERN.test(id)) return null;
  return LOCAL_TRACKS.find((t) => t.id === id) ?? null;
}

/** Local tracks whose title or artist contains the query (case-insensitive); an empty query lists them all. */
export function searchLocalTracks(query: string): LocalTrack[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...LOCAL_TRACKS];
  return LOCAL_TRACKS.filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(q));
}

/** The audioUrl value a letter stores for a local track. */
export function localAudioUrl(id: string): string {
  return `/api/music/url?id=${id}`;
}

/** Where the track's file is served from (Workers Static Assets). */
export function localFileUrl(track: LocalTrack): string {
  return `/music/${track.file}`;
}
