import { fail, ok, toErrorResponse } from "@/lib/server/http";
import { searchNeteaseSongs } from "@/lib/server/netease";
import { searchLocalTracks } from "@/lib/server/localMusic";

/**
 * Search both music sources at once: the station's own free library first
 * (those tracks always play), then NetEase (proxied: the music station only
 * takes same-origin calls). NetEase tracks come back with playable null —
 * whether one plays is only known after checking it, which the picker does.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (!q) return fail("请输入歌名或歌手", 400);
    if (q.length > 50) return fail("搜索词太长了", 400);
    const local = searchLocalTracks(q).map((t) => ({
      id: t.id,
      name: t.title,
      artists: t.artist,
      album: null,
      source: "local" as const,
      playable: true,
    }));
    const netease = (await searchNeteaseSongs(q)).map((t) => ({
      ...t,
      source: "netease" as const,
      playable: null,
    }));
    return ok({ tracks: [...local, ...netease] });
  } catch (error) {
    return toErrorResponse(error, "GET /api/music/search");
  }
}
