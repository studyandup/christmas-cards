import { nanoid } from "nanoid";
import type { D1Like } from "@/lib/letter/repository";

/**
 * Our own click log (Umami is optional and may be unconfigured, so the admin
 * dashboard cannot depend on it). One row per visitor click; visitors are
 * anonymous browser-generated ids, never names or accounts.
 */
export const CLICKS_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS click_events (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  page TEXT NOT NULL,
  label TEXT NOT NULL,
  kind TEXT NOT NULL,
  target TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS click_events_created ON click_events (created_at);
CREATE INDEX IF NOT EXISTS click_events_visitor ON click_events (visitor_id, created_at);
CREATE INDEX IF NOT EXISTS click_events_label ON click_events (label);`;

export interface ClickEvent {
  id: string;
  visitorId: string;
  page: string;
  label: string;
  kind: string;
  target: string | null;
  createdAt: string;
}

export interface ClickInput {
  visitorId: string;
  page: string;
  label: string;
  kind: string;
  target?: string | null;
}

export interface ClickListFilter {
  visitorId?: string;
  limit: number;
  offset: number;
}

export interface ClickRanking {
  label: string;
  kind: string;
  count: number;
}

export interface ClickRepository {
  record(input: ClickInput, now: Date): Promise<ClickEvent>;
  list(filter: ClickListFilter): Promise<{ events: ClickEvent[]; total: number }>;
  /** Most-clicked labels, most first. */
  ranking(limit: number): Promise<ClickRanking[]>;
  /** How many clicks one visitor made, and when their first/last was. */
  visitorSummary(visitorId: string): Promise<{ count: number; firstAt: string | null; lastAt: string | null }>;
}

interface Row {
  id: string;
  visitor_id: string;
  page: string;
  label: string;
  kind: string;
  target: string | null;
  created_at: string;
}

function toEvent(row: Row): ClickEvent {
  return {
    id: row.id,
    visitorId: row.visitor_id,
    page: row.page,
    label: row.label,
    kind: row.kind,
    target: row.target,
    createdAt: row.created_at,
  };
}

export function createClickRepository(db: D1Like): ClickRepository {
  return {
    async record(input, now) {
      const id = nanoid(12);
      await db
        .prepare("INSERT INTO click_events (id, visitor_id, page, label, kind, target, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, input.visitorId, input.page, input.label, input.kind, input.target ?? null, now.toISOString())
        .run();
      return { id, visitorId: input.visitorId, page: input.page, label: input.label, kind: input.kind, target: input.target ?? null, createdAt: now.toISOString() };
    },

    async list(filter) {
      if (filter.visitorId) {
        const { results } = await db
          .prepare("SELECT * FROM click_events WHERE visitor_id = ? ORDER BY created_at DESC")
          .bind(filter.visitorId)
          .all<Row>();
        const events = results.map(toEvent);
        return { events: events.slice(filter.offset, filter.offset + filter.limit), total: events.length };
      }
      const { results } = await db.prepare("SELECT * FROM click_events ORDER BY created_at DESC").all<Row>();
      const events = results.map(toEvent);
      return { events: events.slice(filter.offset, filter.offset + filter.limit), total: events.length };
    },

    async ranking(limit) {
      const { results } = await db.prepare("SELECT label, kind, COUNT(*) AS n FROM click_events GROUP BY label, kind ORDER BY n DESC LIMIT ?").bind(limit).all<{ label: string; kind: string; n: number }>();
      return results.map((r) => ({ label: r.label, kind: r.kind, count: r.n }));
    },

    async visitorSummary(visitorId) {
      const { results } = await db
        .prepare("SELECT COUNT(*) AS n, MIN(created_at) AS first_at, MAX(created_at) AS last_at FROM click_events WHERE visitor_id = ?")
        .bind(visitorId)
        .all<{ n: number; first_at: string | null; last_at: string | null }>();
      const row = results[0];
      return { count: row?.n ?? 0, firstAt: row?.first_at ?? null, lastAt: row?.last_at ?? null };
    },
  };
}
