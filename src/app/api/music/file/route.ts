import { fail, toErrorResponse } from "@/lib/server/http";
import { getMusicFileStore, isUploadId, parseRangeHeader } from "@/lib/server/musicFiles";

/**
 * Stream an uploaded song back, with Range support so the recipient can
 * seek: a plain request answers 200 with the whole file, a Range request
 * answers 206 with just that slice. Files are immutable per id, so the
 * answer may be cached.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!isUploadId(id)) return fail("无效的歌曲", 400);
    const store = await getMusicFileStore();
    const found = await store.get(id);
    if (!found) return fail("找不到这首歌", 404);
    const { meta, bytes } = found;
    const range = parseRangeHeader(request.headers.get("range"), meta.size);
    const baseHeaders = {
      "content-type": meta.mime,
      "accept-ranges": "bytes",
      "cache-control": "public, max-age=86400",
    };
    if (!range) {
      return new Response(bytes, {
        status: 200,
        headers: { ...baseHeaders, "content-length": String(meta.size) },
      });
    }
    return new Response(bytes.slice(range.start, range.end + 1), {
      status: 206,
      headers: {
        ...baseHeaders,
        "content-length": String(range.end - range.start + 1),
        "content-range": `bytes ${range.start}-${range.end}/${meta.size}`,
      },
    });
  } catch (error) {
    return toErrorResponse(error, "GET /api/music/file");
  }
}
