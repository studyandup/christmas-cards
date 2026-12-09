import { fail, ok, toErrorResponse } from "@/lib/server/http";
import { resolveNeteaseSongUrl } from "@/lib/server/netease";
import { getLocalTrack, localFileUrl } from "@/lib/server/localMusic";

/**
 * Resolve a stored song id to something playable, fresh on every open.
 *
 * Local tracks (id local-...) are the station's own files: the answer is a
 * 302 to the mp3 in Static Assets, which always plays. NetEase ids resolve
 * through the proxy — URLs expire after ~20 minutes, so they are never
 * stored in the letter. A NetEase song answers 302 when it plays for
 * guests, 404 when it needs a login — the letter's audio element then just
 * stays silent.
 *
 * With ?check=1 the answer is JSON { playable: boolean } instead of a
 * redirect, so the picker can mark NetEase songs that will not play
 * before the sender picks one.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const params = new URL(request.url).searchParams;
    const raw = params.get("id") ?? "";
    const check = params.get("check") === "1";
    if (raw.startsWith("local-")) {
      const track = getLocalTrack(raw);
      if (!track) return fail("找不到这首歌", 404);
      if (check) return ok({ playable: true });
      return new Response(null, {
        status: 302,
        headers: { location: localFileUrl(track), "cache-control": "no-store" },
      });
    }
    if (!/^\d+$/.test(raw)) return fail("无效的歌曲", 400);
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0) return fail("无效的歌曲", 400);
    const url = await resolveNeteaseSongUrl(id);
    if (!url) {
      if (check) return ok({ playable: false });
      return fail("这首歌暂时放不了", 404);
    }
    if (check) return ok({ playable: true });
    return new Response(null, {
      status: 302,
      headers: { location: url, "cache-control": "no-store" },
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/music/url");
  }
}
