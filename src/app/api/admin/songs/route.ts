import { getLetterRepository } from "@/lib/server/letterStore";
import { ok, toErrorResponse } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/adminApi";

/** GET /api/admin/songs — top 10 most-picked songs. */
export async function GET(request: Request): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const songs = await (await getLetterRepository()).adminTopSongs(10);
    return ok({ songs });
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/songs");
  }
}
