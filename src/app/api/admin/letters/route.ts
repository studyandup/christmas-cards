import { getLetterRepository } from "@/lib/server/letterStore";
import { ok, toErrorResponse } from "@/lib/server/http";
import { pageParams, requireAdmin } from "@/lib/server/adminApi";

/** GET /api/admin/letters?q=&status=&page=&pageSize= — admin letter list. */
export async function GET(request: Request): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const url = new URL(request.url);
    const { limit, offset, page, pageSize } = pageParams(url);
    const status = url.searchParams.get("status") ?? "all";
    const allowed = ["all", "opened", "unopened", "recalled", "in-transit"];
    const { letters, total } = await (await getLetterRepository()).adminList({
      search: url.searchParams.get("q") ?? undefined,
      status: (allowed.includes(status) ? status : "all") as "all" | "opened" | "unopened" | "recalled" | "in-transit",
      limit,
      offset,
    });
    return ok({ letters, total, page, pageSize });
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/letters");
  }
}
