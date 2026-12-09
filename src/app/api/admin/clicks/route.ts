import { getClickRepository } from "@/lib/server/clickStore";
import { ok, toErrorResponse } from "@/lib/server/http";
import { pageParams, requireAdmin } from "@/lib/server/adminApi";

/**
 * GET /api/admin/clicks?visitor=&page= — click log (newest first) plus the
 * hot-click ranking. ?visitor=<id> narrows to one visitor's timeline.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const url = new URL(request.url);
    const { limit, offset, page, pageSize } = pageParams(url);
    const visitorId = url.searchParams.get("visitor") ?? undefined;
    const repo = await getClickRepository();
    const [{ events, total }, ranking] = await Promise.all([
      repo.list({ visitorId, limit, offset }),
      repo.ranking(10),
    ]);
    const summary = visitorId ? await repo.visitorSummary(visitorId) : null;
    return ok({ events, total, page, pageSize, ranking, summary });
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/clicks");
  }
}
