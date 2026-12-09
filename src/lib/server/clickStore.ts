import path from "node:path";
import { mkdirSync } from "node:fs";
import { CLICKS_SCHEMA_SQL, createClickRepository, type ClickRepository } from "@/lib/analytics/clickRepository";
import { cloudflareBindings } from "./cloudflare";

let override: ClickRepository | null = null;
let local: Promise<ClickRepository> | null = null;

/** Tests swap in an in-memory repository; pass null to restore. */
export function setClickRepositoryForTests(repo: ClickRepository | null): void {
  override = repo;
}

async function openLocal(): Promise<ClickRepository> {
  const { openSqliteD1 } = await import("@/lib/letter/sqliteD1");
  const dir = path.join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  const db = openSqliteD1(path.join(dir, "clicks.db"));
  await db.exec(CLICKS_SCHEMA_SQL);
  return createClickRepository(db);
}

/** The click store for this request: D1 on Cloudflare, SQLite under data/ locally. */
export async function getClickRepository(): Promise<ClickRepository> {
  if (override) return override;
  const env = await cloudflareBindings();
  if (env?.DB) return createClickRepository(env.DB);
  local ??= openLocal();
  return local;
}
