import { getLetterRepository } from "@/lib/server/letterStore";
import { ok, toErrorResponse } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/adminApi";

/** GET /api/admin/calendar — letters grouped by delivery date. */
export async function GET(request: Request): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const days = await (await getLetterRepository()).adminCalendar();
    return ok({ days });
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/calendar");
  }
}
