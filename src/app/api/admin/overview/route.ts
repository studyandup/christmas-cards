import { getLetterRepository } from "@/lib/server/letterStore";
import { ok, toErrorResponse } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/adminApi";

/** GET /api/admin/overview — today / this-week counts and the open rate. */
export async function GET(request: Request): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const stats = await (await getLetterRepository()).adminStats(new Date());
    return ok(stats);
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/overview");
  }
}
