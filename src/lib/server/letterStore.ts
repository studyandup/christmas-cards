import path from "node:path";
import { mkdirSync } from "node:fs";
import { createLetterRepository, LETTER_OPEN_TRIGGER_SQL, LETTERS_SCHEMA_SQL, type LetterRepository } from "@/lib/letter/repository";
import { cloudflareBindings } from "./cloudflare";

let override: LetterRepository | null = null;
let local: Promise<LetterRepository> | null = null;

/** Tests swap in an in-memory repository; pass null to restore. */
export function setLetterRepositoryForTests(repo: LetterRepository | null): void {
  override = repo;
}

async function openLocal(): Promise<LetterRepository> {
  const { openSqliteD1 } = await import("@/lib/letter/sqliteD1");
  const dir = path.join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  const db = openSqliteD1(path.join(dir, "letters.db"));

  // Bring forward an existing local database as well as creating a fresh one.
  await db.exec([
    "CREATE TABLE IF NOT EXISTS letters (",
    "id TEXT PRIMARY KEY, outbox_id TEXT NOT NULL, deliver_at TEXT NOT NULL,",
    "created_at TEXT NOT NULL, opened_at TEXT, recalled_at TEXT, draft TEXT NOT NULL",
    ");",
  ].join(" "));
  const { results } = await db.prepare("PRAGMA table_info(letters)").all<{ name: string }>();
  const columns = new Set(results.map((column) => column.name));
  if (!columns.has("max_opens")) await db.exec("ALTER TABLE letters ADD COLUMN max_opens INTEGER");
  if (!columns.has("open_count")) await db.exec("ALTER TABLE letters ADD COLUMN open_count INTEGER NOT NULL DEFAULT 0");
  if (!columns.has("expires_at")) await db.exec("ALTER TABLE letters ADD COLUMN expires_at TEXT");
  if (!columns.has("last_opened_at")) await db.exec("ALTER TABLE letters ADD COLUMN last_opened_at TEXT");

  await db.exec("UPDATE letters SET open_count = 1 WHERE opened_at IS NOT NULL AND open_count = 0");
  await db.exec("UPDATE letters SET last_opened_at = opened_at WHERE opened_at IS NOT NULL AND last_opened_at IS NULL");
  await db.exec(LETTERS_SCHEMA_SQL);
  // Databases created before migration 0003 keep the old trigger, which
  // never stamps last_opened_at: refresh it to the current definition.
  await db.exec("DROP TRIGGER IF EXISTS letter_open_attempts_increment");
  await db.exec(LETTER_OPEN_TRIGGER_SQL);
  return createLetterRepository(db);
}

/**
 * The letter store for this request: the D1 binding on Cloudflare, a
 * SQLite file under data/ in local development.
 */
export async function getLetterRepository(): Promise<LetterRepository> {
  if (override) return override;
  const env = await cloudflareBindings();
  if (env?.DB) return createLetterRepository(env.DB);
  local ??= openLocal();
  return local;
}
