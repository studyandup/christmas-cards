import { cloudflareBindings } from "@/lib/server/cloudflare";

/**
 * GET /api/public/stats — public letter counters for the Class Memory
 * admin overview (cross-site status card).
 *
 * Counts only: this endpoint never returns letter rows, recipients or any
 * draft content. "Today" is the Asia/Shanghai calendar day; letter
 * timestamps are stored as UTC ISO strings, so the day bounds are computed
 * in JS (+08:00, no DST) and bound into the query.
 */

const ALLOWED_ORIGINS = new Set([
  "https://admin.qianzhi.pw",
  "https://qianzhi.pw",
]);

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    return { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  }
  return {};
}

/** UTC ISO bounds [start, end) of the Asia/Shanghai day containing `now`. */
function shanghaiDayBounds(now: Date): { start: string; end: string } {
  const shanghai = new Date(now.getTime() + SHANGHAI_OFFSET_MS);
  const startMs =
    Date.UTC(shanghai.getUTCFullYear(), shanghai.getUTCMonth(), shanghai.getUTCDate()) -
    SHANGHAI_OFFSET_MS;
  return {
    start: new Date(startMs).toISOString(),
    end: new Date(startMs + DAY_MS).toISOString(),
  };
}

interface StatsRow {
  letters_today: number;
  opens_today: number;
  total_letters: number;
  total_opens: number;
}

export async function GET(request: Request): Promise<Response> {
  const headers: Record<string, string> = {
    "Cache-Control": "public, max-age=60",
    ...corsHeaders(request),
  };
  try {
    const env = await cloudflareBindings();
    if (!env?.DB) {
      return Response.json({ error: "stats unavailable" }, { status: 503, headers });
    }
    const now = new Date();
    const { start, end } = shanghaiDayBounds(now);
    const row = await env.DB.prepare(
      [
        "SELECT",
        "  (SELECT COUNT(*) FROM letters WHERE created_at >= ? AND created_at < ?) AS letters_today,",
        "  (SELECT COUNT(*) FROM letter_open_attempts WHERE created_at >= ? AND created_at < ?) AS opens_today,",
        "  (SELECT COUNT(*) FROM letters) AS total_letters,",
        "  (SELECT COALESCE(SUM(open_count), 0) FROM letters) AS total_opens",
      ].join("\n"),
    )
      .bind(start, end, start, end)
      .first<StatsRow>();
    return Response.json(
      {
        lettersToday: row?.letters_today ?? 0,
        opensToday: row?.opens_today ?? 0,
        totalLetters: row?.total_letters ?? 0,
        totalOpens: row?.total_opens ?? 0,
        generatedAt: now.toISOString(),
      },
      { headers },
    );
  } catch (error) {
    console.error("[GET /api/public/stats]", error);
    return Response.json({ error: "stats unavailable" }, { status: 500, headers });
  }
}

export async function OPTIONS(request: Request): Promise<Response> {
  const cors = corsHeaders(request);
  if (!cors["Access-Control-Allow-Origin"]) {
    return new Response(null, { status: 204 });
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...cors,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400",
    },
  });
}
