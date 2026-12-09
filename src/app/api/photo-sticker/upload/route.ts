import { fail, ok, toErrorResponse } from "@/lib/server/http";
import {
  MAX_PHOTO_BYTES,
  getPhotoStore,
  newPhotoId,
  photoStickerUrl,
  resolvePhotoMime,
  validatePhotoFile,
  type PhotoStickerMeta,
} from "@/lib/server/photoStickers";

/**
 * 上传一张照片当贴纸用：图片存进本地 data/ 或 KV，
 * 返回的 url 直接塞进贴纸的 src。
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("请选择一张图片", 400);
    const error = validatePhotoFile(file.name, file.type, file.size);
    if (error) return fail(error, file.size > MAX_PHOTO_BYTES ? 413 : 400);
    const id = newPhotoId();
    const meta: PhotoStickerMeta = {
      id,
      name: file.name,
      mime: resolvePhotoMime(file.name, file.type),
      size: file.size,
      createdAt: new Date().toISOString(),
    };
    const store = await getPhotoStore();
    await store.save(meta, await file.arrayBuffer());
    return ok({ id, name: meta.name, mime: meta.mime, size: meta.size, url: photoStickerUrl(id) });
  } catch (error) {
    return toErrorResponse(error, "POST /api/photo-sticker/upload");
  }
}
