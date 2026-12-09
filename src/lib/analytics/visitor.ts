/**
 * Anonymous visitor id for click stats. The site has no login, so visitors
 * are told apart only by a random id generated in their own browser and kept
 * in localStorage — it identifies a browser, never a person, and the admin
 * pages say so on screen.
 */
export const VISITOR_STORAGE_KEY = "christmas-cards:visitor";

function randomId(): string {
  try {
    const uuid = (globalThis.crypto as Crypto | undefined)?.randomUUID?.();
    if (uuid) return uuid;
  } catch {
    /* fall through to the Math.random id */
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Read the stored id, or generate and store one. Never throws. */
export function getVisitorId(storage: Pick<Storage, "getItem" | "setItem">): string {
  try {
    const existing = storage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length > 0 && existing.length <= 64) return existing;
    const id = randomId();
    storage.setItem(VISITOR_STORAGE_KEY, id);
    return id;
  } catch {
    return randomId();
  }
}
