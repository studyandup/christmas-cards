import { clearAdminSessionCookie } from "@/lib/server/adminAuth";
import { ok, toErrorResponse } from "@/lib/server/http";

/** POST /api/admin/logout — clears the admin session cookie. */
export async function POST(): Promise<Response> {
  try {
    const res = ok({ loggedIn: false });
    res.headers.set("Set-Cookie", clearAdminSessionCookie());
    return res;
  } catch (error) {
    return toErrorResponse(error, "POST /api/admin/logout");
  }
}
