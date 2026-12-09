import { ok, toErrorResponse } from "@/lib/server/http";
import { LOCAL_TRACKS } from "@/lib/server/localMusic";

/** The station's own free music library: every track here is guaranteed to play. */
export async function GET(): Promise<Response> {
  try {
    return ok({
      tracks: LOCAL_TRACKS.map((t) => ({
        id: t.id,
        name: t.title,
        artists: t.artist,
        album: null,
        source: "local" as const,
        playable: true,
      })),
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/music/local");
  }
}
