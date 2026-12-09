import { describe, expect, it } from "vitest";
import { getVisitorId, VISITOR_STORAGE_KEY } from "./visitor";

function memoryStorage(initial?: Record<string, string>): Pick<Storage, "getItem" | "setItem"> {
  const store = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
}

describe("visitor id", () => {
  it("reuses the stored id and generates one when missing", () => {
    const storage = memoryStorage();
    const first = getVisitorId(storage);
    expect(first.length).toBeGreaterThan(0);
    expect(getVisitorId(storage)).toBe(first);
    expect(storage.getItem(VISITOR_STORAGE_KEY)).toBe(first);
  });

  it("falls back to a fresh id when storage throws", () => {
    const broken: Pick<Storage, "getItem" | "setItem"> = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(getVisitorId(broken).length).toBeGreaterThan(0);
  });
});
