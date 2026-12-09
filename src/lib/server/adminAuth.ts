import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cloudflareBindings } from "./cloudflare";

/**
 * Admin login for /admin (the site has no user accounts, so the back office
 * is locked with one shared password instead). The password lives only in
 * the Cloudflare Worker variable ADMIN_KEY (or ADMIN_KEY in .env.local for
 * local dev) — never in code, never in a log.
 *
 * When ADMIN_KEY is not set, the password can instead be installed through
 * POST /api/admin/setup-key (guarded by the one-time SETUP_TOKEN secret);
 * only its SHA-256 hash is kept, in the D1 admin_settings table. The
 * environment variable still takes precedence whenever it is set.
 *
 * A successful login sets an httpOnly cookie holding an HMAC of a fixed
 * string under the password itself (or its stored hash), so the server can
 * verify the session without storing anything. The cookie lasts 7 days.
 */

export const ADMIN_COOKIE = "cc_admin";
const ADMIN_COOKIE_MAX_AGE = 7 * 24 * 3600;
const SESSION_LABEL = "christmas-cards-admin-session";
const ADMIN_KEY_HASH_ROW = "admin_key_hash";

/** The configured password from the environment, or null when unset. */
export async function getAdminKey(): Promise<string | null> {
  const env = await cloudflareBindings();
  const key = env?.ADMIN_KEY ?? process.env.ADMIN_KEY ?? "";
  return key.length > 0 ? key : null;
}

/** SHA-256 hex of a candidate password. */
export function hashAdminKey(candidate: string): string {
  return createHash("sha256").update(candidate, "utf8").digest("hex");
}

/** The stored password hash from D1, or null when none was installed. */
export async function getAdminKeyHash(): Promise<string | null> {
  try {
    const env = await cloudflareBindings();
    if (!env?.DB) return null;
    const row = await env.DB.prepare(
      "SELECT value FROM admin_settings WHERE key = ?",
    )
      .bind(ADMIN_KEY_HASH_ROW)
      .first<{ value: string }>();
    return row?.value ? row.value : null;
  } catch {
    return null;
  }
}

/** Store (or replace) the password hash installed via the setup route. */
export async function setAdminKeyHash(hash: string): Promise<void> {
  const env = await cloudflareBindings();
  if (!env?.DB) throw new Error("D1 binding unavailable");
  await env.DB.prepare(
    "INSERT INTO admin_settings (key, value) VALUES (?, ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  )
    .bind(ADMIN_KEY_HASH_ROW, hash)
    .run();
}

/** True when a password exists, from the environment or installed in D1. */
export async function adminConfigured(): Promise<boolean> {
  if (await getAdminKey()) return true;
  return (await getAdminKeyHash()) !== null;
}

/** Check a candidate password against the environment key or stored hash. */
export async function verifyAdminKey(candidate: string): Promise<boolean> {
  const key = await getAdminKey();
  if (key) return keysEqual(candidate, key);
  const hash = await getAdminKeyHash();
  if (!hash) return false;
  return keysEqual(hashAdminKey(candidate), hash);
}

/** Secret the session cookie is HMACed under: the env key, else its hash. */
export async function adminSessionSecret(): Promise<string | null> {
  return (await getAdminKey()) ?? (await getAdminKeyHash());
}

/** Constant-time comparison: no early exit, and a dummy compare on mismatch length. */
export function keysEqual(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    // Still spend the comparison so length alone does not leak timing.
    timingSafeEqual(Buffer.alloc(b.length), b);
    return false;
  }
  return timingSafeEqual(a, b);
}

function sessionToken(key: string): string {
  return createHmac("sha256", key).update(SESSION_LABEL).digest("hex");
}

/** Cookie header value for a fresh login. */
export function adminSessionCookie(key: string, secure: boolean): string {
  const parts = [
    `${ADMIN_COOKIE}=${sessionToken(key)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${ADMIN_COOKIE_MAX_AGE}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

/** Cookie header value that clears the session. */
export function clearAdminSessionCookie(): string {
  return `${ADMIN_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

/** True when the request carries a session cookie matching the configured password. */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const secret = await adminSessionSecret();
  if (!secret) return false;
  const token = readCookie(request, ADMIN_COOKIE);
  if (!token) return false;
  return keysEqual(token, sessionToken(secret));
}
