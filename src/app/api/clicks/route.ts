import { getClickRepository } from "@/lib/server/clickStore";
import { fail, ok, readJson, toErrorResponse } from "@/lib/server/http";

/** Largest click payload; one row is a few hundred bytes at most. */
const MAX_CLICK_BYTES = 4 * 1024;

const VISITOR_PATTERN = /^[A-Za-z0-9:_-]{1,64}$/;

/** Public: one visitor click, stored for the admin dashboard. No login here — the endpoint only ever writes anonymous rows. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await readJson(request, MAX_CLICK_BYTES)) as {
      visitorId?: unknown;
      page?: unknown;
      label?: unknown;
      kind?: unknown;
      target?: unknown;
    };
    const visitorId = typeof body.visitorId === "string" && VISITOR_PATTERN.test(body.visitorId) ? body.visitorId : null;
    const page = typeof body.page === "string" && body.page.length > 0 && body.page.length <= 200 ? body.page : null;
    const label = typeof body.label === "string" && body.label.length > 0 && body.label.length <= 80 ? body.label : null;
    const kind = typeof body.kind === "string" && body.kind.length > 0 && body.kind.length <= 40 ? body.kind : "click";
    const target = typeof body.target === "string" && body.target.length <= 120 ? body.target : null;
    if (!visitorId || !page || !label) return fail("点击数据不完整", 400);
    const event = await (await getClickRepository()).record({ visitorId, page, label, kind, target }, new Date());
    return ok({ id: event.id }, 201);
  } catch (error) {
    return toErrorResponse(error, "POST /api/clicks");
  }
}
