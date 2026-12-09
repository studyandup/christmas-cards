import { nanoid } from "nanoid";
import type { ExpiryDays, Letter, LetterDraft, MaxOpenCount } from "./model";

/**
 * The slice of Cloudflare's D1 API the repository uses. Production passes
 * the real D1 binding; local dev and tests pass openSqliteD1().
 */
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface D1Like {
  prepare(sql: string): D1StatementLike;
  exec(sql: string): Promise<unknown>;
}

/**
 * Every counted opening also stamps last_opened_at (opened_at still only
 * remembers the first one). letterStore and migration 0003 reuse this exact
 * statement to refresh the trigger on databases created before it.
 */
export const LETTER_OPEN_TRIGGER_SQL = [
  "CREATE TRIGGER IF NOT EXISTS letter_open_attempts_increment AFTER INSERT ON letter_open_attempts BEGIN",
  "  UPDATE letters SET opened_at = COALESCE(opened_at, NEW.created_at), open_count = open_count + 1, last_opened_at = NEW.created_at WHERE id = NEW.letter_id;",
  "END;",
].join("\n");

export const LETTERS_SCHEMA_SQL = [
  "CREATE TABLE IF NOT EXISTS letters (",
  "  id TEXT PRIMARY KEY,",
  "  outbox_id TEXT NOT NULL,",
  "  deliver_at TEXT NOT NULL,",
  "  created_at TEXT NOT NULL,",
  "  opened_at TEXT,",
  "  recalled_at TEXT,",
  "  draft TEXT NOT NULL,",
  "  max_opens INTEGER,",
  "  open_count INTEGER NOT NULL DEFAULT 0,",
  "  expires_at TEXT,",
  "  last_opened_at TEXT",
  ");",
  "CREATE INDEX IF NOT EXISTS letters_outbox ON letters (outbox_id, created_at);",
  "CREATE TABLE IF NOT EXISTS letter_open_attempts (letter_id TEXT NOT NULL, request_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (letter_id, request_id));",
  LETTER_OPEN_TRIGGER_SQL,
].join("\n");

export type LetterCreateInput = LetterDraft & {
  deliverAt: string;
  maxOpens?: MaxOpenCount;
  expiresInDays?: ExpiryDays;
};

export type OpenResult =
  | { ok: true; letter: LetterWithOpenStats }
  | { ok: false; reason: "not-found" | "not-delivered" | "recalled" | "limit-reached" | "expired" };

export type RecallResult =
  | { ok: true; letter: LetterWithOpenStats }
  | { ok: false; reason: "not-found" | "forbidden" | "already-delivered" | "opened" };

export interface LetterRepository {
  create(input: LetterCreateInput, outboxId: string | null, now: Date): Promise<LetterWithOpenStats>;
  findById(id: string): Promise<LetterWithOpenStats | null>;
  listByOutbox(outboxId: string): Promise<LetterWithOpenStats[]>;
  markOpened(id: string, requestId: string, now: Date): Promise<OpenResult>;
  recall(id: string, outboxId: string, now: Date): Promise<RecallResult>;
  /** Admin: paged list with search + status filter (see AdminListFilter). */
  adminList(filter: AdminListFilter): Promise<{ letters: LetterWithOpenStats[]; total: number }>;
  /** Admin: delete any letter, no questions asked (the UI confirms first). */
  adminDelete(id: string): Promise<boolean>;
  /** Admin: recall a letter that has not arrived yet, without the outbox secret. */
  adminRecall(id: string, now: Date): Promise<RecallResult>;
  /** Admin: headline numbers for the overview tab. */
  adminStats(now: Date): Promise<AdminStats>;
  /** Admin: letters grouped by delivery date (YYYY-MM-DD), newest first. */
  adminCalendar(): Promise<DeliveryDay[]>;
  /** Admin: most-picked songs, by how often their name shows up in drafts. */
  adminTopSongs(limit: number): Promise<SongCount[]>;
}

/** A letter plus its last-opened stamp; the open count itself is Letter.openCount. */
export interface LetterWithOpenStats extends Letter {
  lastOpenedAt: string | null;
}

export type AdminStatusFilter = "all" | "opened" | "unopened" | "recalled" | "in-transit";

export interface AdminListFilter {
  search?: string;
  status?: AdminStatusFilter;
  limit: number;
  offset: number;
}

export interface AdminStats {
  total: number;
  today: number;
  thisWeek: number;
  delivered: number;
  opened: number;
  /** opened / delivered, 0 when nothing has arrived yet. */
  openRate: number;
}

export interface DeliveryDay {
  date: string;
  count: number;
  recipients: string[];
}

export interface SongCount {
  name: string;
  count: number;
}

interface Row {
  id: string;
  outbox_id: string;
  deliver_at: string;
  created_at: string;
  opened_at: string | null;
  recalled_at: string | null;
  draft: string;
  max_opens: number | null;
  open_count: number;
  expires_at: string | null;
  last_opened_at: string | null;
}

const LETTER_ID_LENGTH = 12;
const OUTBOX_ID_LENGTH = 24;
const DAY_MS = 86_400_000;

function parseMaxOpenCount(value: number | null): MaxOpenCount {
  if (value === null) return null;
  if (value === 1 || value === 3 || value === 5 || value === 10) return value;
  throw new Error("Invalid max_opens value stored for letter");
}

function toLetter(row: Row): LetterWithOpenStats {
  const draft = JSON.parse(row.draft) as LetterDraft;
  return {
    ...draft,
    id: row.id,
    outboxId: row.outbox_id,
    deliverAt: row.deliver_at,
    createdAt: row.created_at,
    openedAt: row.opened_at,
    recalledAt: row.recalled_at,
    openCount: row.open_count ?? 0,
    maxOpens: parseMaxOpenCount(row.max_opens ?? null),
    expiresAt: row.expires_at ?? null,
    lastOpenedAt: row.last_opened_at ?? null,
  };
}

function draftOf(input: LetterDraft): LetterDraft {
  return {
    templateId: input.templateId,
    paper: input.paper,
    envelopeColor: input.envelopeColor,
    seal: input.seal,
    recipientName: input.recipientName,
    elements: input.elements,
    audioUrl: input.audioUrl,
    audioName: input.audioName,
  };
}

export function createLetterRepository(db: D1Like): LetterRepository {
  const findById = async (id: string): Promise<LetterWithOpenStats | null> => {
    const row = await db.prepare("SELECT * FROM letters WHERE id = ?").bind(id).first<Row>();
    return row ? toLetter(row) : null;
  };

  return {
    async create(input, outboxId, now) {
      const id = nanoid(LETTER_ID_LENGTH);
      const outbox = outboxId ?? nanoid(OUTBOX_ID_LENGTH);
      // A delivery time already behind us means now (clock skew, a slow send).
      const deliverAt = new Date(Math.max(new Date(input.deliverAt).getTime(), now.getTime())).toISOString();
      const maxOpens = input.maxOpens ?? null;
      const expiresAt = input.expiresInDays == null
        ? null
        : new Date(new Date(deliverAt).getTime() + input.expiresInDays * DAY_MS).toISOString();

      await db
        .prepare(
          "INSERT INTO letters (id, outbox_id, deliver_at, created_at, opened_at, recalled_at, draft, max_opens, open_count, expires_at) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, 0, ?)",
        )
        .bind(id, outbox, deliverAt, now.toISOString(), JSON.stringify(draftOf(input)), maxOpens, expiresAt)
        .run();
      const letter = await findById(id);
      if (!letter) throw new Error("letter vanished right after insert");
      return letter;
    },

    findById,

    async listByOutbox(outboxId) {
      const { results } = await db
        .prepare("SELECT * FROM letters WHERE outbox_id = ? ORDER BY created_at DESC")
        .bind(outboxId)
        .all<Row>();
      return results.map(toLetter);
    },

    async markOpened(id, requestId, now) {
      const letter = await findById(id);
      if (!letter) return { ok: false, reason: "not-found" };

      // A retry of the same browser action returns the previously authorized
      // result without consuming another view, even if the response was lost.
      const wasOpenedByThisRequest = await db
        .prepare("SELECT letter_id FROM letter_open_attempts WHERE letter_id = ? AND request_id = ?")
        .bind(id, requestId)
        .first<{ letter_id: string }>();
      if (wasOpenedByThisRequest) return { ok: true, letter };

      if (letter.recalledAt) return { ok: false, reason: "recalled" };
      if (new Date(letter.deliverAt).getTime() > now.getTime()) return { ok: false, reason: "not-delivered" };
      if (letter.expiresAt && new Date(letter.expiresAt).getTime() <= now.getTime()) {
        return { ok: false, reason: "expired" };
      }
      if (letter.maxOpens !== null && letter.openCount >= letter.maxOpens) {
        return { ok: false, reason: "limit-reached" };
      }

      // The INSERT and trigger increment are one atomic SQLite statement.
      // Eligibility is checked in the INSERT itself to prevent concurrent
      // requests from exceeding the configured open limit.
      const inserted = await db
        .prepare(
          "INSERT INTO letter_open_attempts (letter_id, request_id, created_at) SELECT id, ?, ? FROM letters WHERE id = ? AND recalled_at IS NULL AND deliver_at <= ? AND (expires_at IS NULL OR expires_at > ?) AND (max_opens IS NULL OR open_count < max_opens) ON CONFLICT(letter_id, request_id) DO NOTHING RETURNING letter_id",
        )
        .bind(requestId, now.toISOString(), id, now.toISOString(), now.toISOString())
        .first<{ letter_id: string }>();

      if (!inserted) {
        const duplicate = await db
          .prepare("SELECT letter_id FROM letter_open_attempts WHERE letter_id = ? AND request_id = ?")
          .bind(id, requestId)
          .first<{ letter_id: string }>();
        const latest = await findById(id);
        if (!latest) return { ok: false, reason: "not-found" };
        if (duplicate) return { ok: true, letter: latest };
        if (latest.recalledAt) return { ok: false, reason: "recalled" };
        if (new Date(latest.deliverAt).getTime() > now.getTime()) return { ok: false, reason: "not-delivered" };
        if (latest.expiresAt && new Date(latest.expiresAt).getTime() <= now.getTime()) {
          return { ok: false, reason: "expired" };
        }
        if (latest.maxOpens !== null && latest.openCount >= latest.maxOpens) {
          return { ok: false, reason: "limit-reached" };
        }
        return { ok: false, reason: "not-found" };
      }

      const updated = await findById(id);
      return updated ? { ok: true, letter: updated } : { ok: false, reason: "not-found" };
    },

    async recall(id, outboxId, now) {
      const letter = await findById(id);
      if (!letter) return { ok: false, reason: "not-found" };
      if (letter.outboxId !== outboxId) return { ok: false, reason: "forbidden" };

      // Delivery and first-open checks are part of the write itself.
      const update = await db
        .prepare(
          "UPDATE letters SET recalled_at = ? WHERE id = ? AND outbox_id = ? AND recalled_at IS NULL AND opened_at IS NULL AND deliver_at > ?",
        )
        .bind(now.toISOString(), id, outboxId, now.toISOString())
        .run();

      if (update.meta.changes === 0) {
        const latest = await findById(id);
        if (!latest) return { ok: false, reason: "not-found" };
        if (latest.outboxId !== outboxId) return { ok: false, reason: "forbidden" };
        if (latest.openedAt) return { ok: false, reason: "opened" };
        if (latest.recalledAt) return { ok: true, letter: latest };
        return { ok: false, reason: "already-delivered" };
      }

      const updated = await findById(id);
      return updated ? { ok: true, letter: updated } : { ok: false, reason: "not-found" };
    },

    async adminList(filter) {
      // Recipient names live inside the draft JSON, so the search runs in JS;
      // the mailbox is class-sized (tens of letters), never a firehose.
      const { results } = await db.prepare("SELECT * FROM letters ORDER BY created_at DESC").all<Row>();
      const q = (filter.search ?? "").trim().toLowerCase();
      const now = Date.now();
      const letters = results.map(toLetter).filter((l) => {
        if (q && ![l.recipientName, l.templateId, l.audioName ?? ""].join(" ").toLowerCase().includes(q)) return false;
        switch (filter.status ?? "all") {
          case "opened":
            return l.openedAt !== null;
          case "unopened":
            return l.openedAt === null && l.recalledAt === null;
          case "recalled":
            return l.recalledAt !== null;
          case "in-transit":
            return l.recalledAt === null && new Date(l.deliverAt).getTime() > now;
          default:
            return true;
        }
      });
      return { letters: letters.slice(filter.offset, filter.offset + filter.limit), total: letters.length };
    },

    async adminDelete(id) {
      const { meta } = await db.prepare("DELETE FROM letters WHERE id = ?").bind(id).run();
      return meta.changes > 0;
    },

    async adminRecall(id, now) {
      const letter = await findById(id);
      if (!letter) return { ok: false, reason: "not-found" };
      if (letter.openedAt) return { ok: false, reason: "opened" };
      if (letter.recalledAt) return { ok: false, reason: "already-delivered" };
      if (new Date(letter.deliverAt).getTime() <= now.getTime()) return { ok: false, reason: "already-delivered" };
      const update = await db
        .prepare("UPDATE letters SET recalled_at = ? WHERE id = ? AND recalled_at IS NULL AND opened_at IS NULL AND deliver_at > ?")
        .bind(now.toISOString(), id, now.toISOString())
        .run();
      if (update.meta.changes === 0) return { ok: false, reason: "already-delivered" };
      const updated = await findById(id);
      return updated ? { ok: true, letter: updated } : { ok: false, reason: "not-found" };
    },

    async adminStats(now) {
      const { results } = await db.prepare("SELECT * FROM letters").all<Row>();
      const letters = results.map(toLetter);
      const dayStart = new Date(now);
      dayStart.setUTCHours(0, 0, 0, 0);
      const weekStart = new Date(dayStart.getTime() - 6 * 86_400_000);
      const delivered = letters.filter((l) => l.recalledAt === null && new Date(l.deliverAt).getTime() <= now.getTime());
      const opened = letters.filter((l) => l.openedAt !== null);
      return {
        total: letters.length,
        today: letters.filter((l) => new Date(l.createdAt).getTime() >= dayStart.getTime()).length,
        thisWeek: letters.filter((l) => new Date(l.createdAt).getTime() >= weekStart.getTime()).length,
        delivered: delivered.length,
        opened: opened.length,
        openRate: delivered.length === 0 ? 0 : opened.length / delivered.length,
      };
    },

    async adminCalendar() {
      const { results } = await db.prepare("SELECT * FROM letters ORDER BY deliver_at DESC").all<Row>();
      const days = new Map<string, DeliveryDay>();
      for (const l of results.map(toLetter)) {
        const date = l.deliverAt.slice(0, 10);
        const day = days.get(date) ?? { date, count: 0, recipients: [] };
        day.count += 1;
        if (!day.recipients.includes(l.recipientName)) day.recipients.push(l.recipientName);
        days.set(date, day);
      }
      return [...days.values()].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 120);
    },

    async adminTopSongs(limit) {
      const counts = new Map<string, number>();
      const { results } = await db.prepare("SELECT draft FROM letters").all<{ draft: string }>();
      for (const { draft } of results) {
        let parsed: LetterDraft;
        try {
          parsed = JSON.parse(draft) as LetterDraft;
        } catch {
          continue;
        }
        const name = parsed.audioName?.trim();
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      return [...counts.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"))
        .slice(0, limit);
    },
  };
}
