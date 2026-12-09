import { fail, ok, readJson, toErrorResponse } from "@/lib/server/http";

const AUDIO_EXT = /\.(mp3|ogg|m4a|wav|flac|webm)(\?.*)?$/i;
const CHECK_TIMEOUT_MS = 10_000;

function isAudioContentType(contentType: string | null, url: string): boolean {
  if (!contentType) return false;
  const c = contentType.split(";")[0].trim().toLowerCase();
  if (c.startsWith("audio/")) return true;
  // Some hosts serve mp3s as a generic binary type; then the extension is
  // the only signal.
  if (c === "application/octet-stream" && AUDIO_EXT.test(url)) return true;
  return false;
}

/**
 * Check whether a pasted URL is a playable audio direct link, before the
 * sender puts it in a letter: https only, reachable, and serving audio.
 * HEAD first; some hosts refuse HEAD, so a 1-byte Range GET is the fallback.
 * Only headers are read — the file itself is never downloaded here.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await readJson(request)) as { url?: unknown };
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return fail("链接格式不对", 400);
    }
    if (parsed.protocol !== "https:") return fail("只支持 https 链接", 400);
    let res: Response | null = null;
    try {
      res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(CHECK_TIMEOUT_MS), redirect: "follow" });
    } catch {
      res = null;
    }
    if (!res || !res.ok) {
      try {
        res = await fetch(url, {
          headers: { range: "bytes=0-0" },
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
          redirect: "follow",
        });
      } catch {
        res = null;
      }
    }
    if (!res || (!res.ok && res.status !== 206)) return fail("这个链接打不开", 400);
    const contentType = res.headers.get("content-type");
    if (!isAudioContentType(contentType, url)) return fail("这个链接不是音频直链", 400);
    const size = res.headers.get("content-length");
    return ok({ ok: true, contentType, size: size ? Number(size) : null });
  } catch (error) {
    return toErrorResponse(error, "POST /api/music/check-link");
  }
}
