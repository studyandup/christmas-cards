import { z } from "zod";
import { toPublicLetter } from "@/lib/letter/delivery";
import { getLetterRepository } from "@/lib/server/letterStore";
import { fail, ok, readJson, toErrorResponse } from "@/lib/server/http";

type Context = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  requestId: z.string().regex(/^[A-Za-z0-9_-]{16,80}$/, "无效的打开请求"),
});

const REFUSALS = {
  "not-found": ["找不到这封信", 404],
  "not-delivered": ["这封信还在路上", 409],
  recalled: ["这封信已被寄件人撤回", 410],
  "limit-reached": ["这封信已达到打开次数上限", 410],
  expired: ["这封信已超过有效期", 410],
} as const;

/** Open the sealed letter; each unique successful request consumes one view. */
export async function POST(request: Request, { params }: Context): Promise<Response> {
  try {
    const { id } = await params;
    const parsed = bodySchema.safeParse(await readJson(request));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "请求参数不合法", 400);
    const now = new Date();
    const result = await (await getLetterRepository()).markOpened(id, parsed.data.requestId, now);
    if (!result.ok) {
      const [message, status] = REFUSALS[result.reason];
      return fail(message, status);
    }
    const response = ok(toPublicLetter(result.letter, now, true));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  } catch (error) {
    return toErrorResponse(error, "POST /api/letters/:id/opened");
  }
}
