import { getLetterRepository } from "@/lib/server/letterStore";
import { fail, ok, toErrorResponse } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/adminApi";

type Context = { params: Promise<{ id: string }> };

const REFUSALS = {
  "not-found": ["找不到这封信", 404],
  opened: ["这封信已经被拆开，撤不回了", 409],
  "already-delivered": ["这封信已经送达或撤回，撤不回了", 409],
  forbidden: ["无权撤回这封信", 403],
} as const;

/** POST /api/admin/letters/:id/recall — admin recalls a letter that has not arrived yet. */
export async function POST(request: Request, { params }: Context): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const { id } = await params;
    const result = await (await getLetterRepository()).adminRecall(id, new Date());
    if (!result.ok) {
      const [message, status] = REFUSALS[result.reason];
      return fail(message, status);
    }
    return ok({ id: result.letter.id, recalledAt: result.letter.recalledAt });
  } catch (error) {
    return toErrorResponse(error, "POST /api/admin/letters/:id/recall");
  }
}
