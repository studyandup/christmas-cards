import { fail, toErrorResponse } from "@/lib/server/http";
import { getPhotoStore, isPhotoId } from "@/lib/server/photoStickers";

/** 读回上传的照片贴纸。 */
export async function GET(request: Request): Promise<Response> {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!isPhotoId(id)) return fail("无效的图片 id", 400);
    const store = await getPhotoStore();
    const hit = await store.get(id);
    if (!hit) return fail("图片不存在", 404);
    return new Response(hit.bytes, {
      headers: {
        "Content-Type": hit.meta.mime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Length": String(hit.bytes.byteLength),
      },
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/photo-sticker/file");
  }
}
