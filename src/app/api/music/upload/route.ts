import { fail, ok, toErrorResponse } from "@/lib/server/http";
import {
  MAX_UPLOAD_BYTES,
  getMusicFileStore,
  musicFileAudioUrl,
  newUploadId,
  resolveAudioMime,
  validateAudioFile,
  type MusicFileMeta,
} from "@/lib/server/musicFiles";

/**
 * Upload one song of the sender's own: the file goes into KV (free tier,
 * 20 MiB cap — under KV's 25 MiB per-value limit), and the answer is the
 * audioUrl the letter stores (/api/music/file?id=...).
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail("请选择一个音频文件", 400);
    const error = validateAudioFile(file.name, file.type, file.size);
    if (error) return fail(error, file.size > MAX_UPLOAD_BYTES ? 413 : 400);
    const id = newUploadId();
    const meta: MusicFileMeta = {
      id,
      name: file.name,
      mime: resolveAudioMime(file.name, file.type),
      size: file.size,
      createdAt: new Date().toISOString(),
    };
    const store = await getMusicFileStore();
    await store.save(meta, await file.arrayBuffer());
    return ok({ id, name: meta.name, mime: meta.mime, size: meta.size, audioUrl: musicFileAudioUrl(id) });
  } catch (error) {
    return toErrorResponse(error, "POST /api/music/upload");
  }
}
