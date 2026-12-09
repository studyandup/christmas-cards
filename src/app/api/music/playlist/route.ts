import { ok, toErrorResponse } from "@/lib/server/http";
import { likedPlaylistTracks } from "@/lib/server/netease";

/** Tracks of the account's "我喜欢的音乐" playlist (proxied, same reason as search). */
export async function GET(): Promise<Response> {
  try {
    return ok({ tracks: await likedPlaylistTracks() });
  } catch (error) {
    return toErrorResponse(error, "GET /api/music/playlist");
  }
}
