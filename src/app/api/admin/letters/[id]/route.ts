import { getLetterRepository } from "@/lib/server/letterStore";
import { fail, ok, toErrorResponse } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/adminApi";

type Context = { params: Promise<{ id: string }> };

/** GET /api/admin/letters/:id — one letter in full (draft, stickers, music). */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const { id } = await params;
    const letter = await (await getLetterRepository()).findById(id);
    if (!letter) return fail("找不到这封信", 404);
    return ok({ letter });
  } catch (error) {
    return toErrorResponse(error, "GET /api/admin/letters/:id");
  }
}

/** DELETE /api/admin/letters/:id — permanently deletes a letter. No undo. */
export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const { id } = await params;
    const deleted = await (await getLetterRepository()).adminDelete(id);
    if (!deleted) return fail("找不到这封信", 404);
    return ok({ deleted: true });
  } catch (error) {
    return toErrorResponse(error, "DELETE /api/admin/letters/:id");
  }
}
