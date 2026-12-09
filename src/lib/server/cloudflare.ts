import type { D1Like } from "@/lib/letter/repository";

/** The slice of Cloudflare's KV API the music upload store uses. */
export interface KVNamespaceLike {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  get(key: string, type: "text"): Promise<string | null>;
  put(key: string, value: ArrayBuffer | string): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Bindings declared in wrangler.jsonc. */
export interface CloudflareBindings {
  DB?: D1Like;
  MUSIC_FILES?: KVNamespaceLike;
  /** Admin password for /admin. Set as a Worker variable, never in code. */
  ADMIN_KEY?: string;
}

/**
 * The Worker's bindings when running on Cloudflare (or `wrangler`-backed
 * preview); null under plain `next dev`, where local stores are used.
 */
export async function cloudflareBindings(): Promise<CloudflareBindings | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    return env as unknown as CloudflareBindings;
  } catch {
    return null;
  }
}
