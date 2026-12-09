import { isAdminRequest } from "@/lib/server/adminAuth";
import { fail } from "@/lib/server/http";

/**
 * Guard for every /api/admin/* route: returns a 401 Response when the
 * request is not from a logged-in admin, or null when it may proceed.
 */
export async function requireAdmin(request: Request): Promise<Response | null> {
  if (await isAdminRequest(request)) return null;
  return fail("请先登录后台", 401);
}

/** Parse a page number (?page=1..&pageSize=..) with sane caps. */
export function pageParams(url: URL, defaultSize = 20, maxSize = 50): { limit: number; offset: number; page: number; pageSize: number } {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Number(url.searchParams.get("pageSize") ?? String(defaultSize)) || defaultSize));
  return { limit: pageSize, offset: (page - 1) * pageSize, page, pageSize };
}
