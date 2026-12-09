-- Admin stats (2026-11-29): last_opened_at remembers the most recent
-- counted opening. The open count itself lives in open_count (migration
-- 0002, trigger on letter_open_attempts); this migration only adds the
-- stamp, backfills it from the first opening, and refreshes the trigger
-- so future openings keep stamping it.
ALTER TABLE letters ADD COLUMN last_opened_at TEXT;
UPDATE letters SET last_opened_at = opened_at WHERE opened_at IS NOT NULL;
DROP TRIGGER IF EXISTS letter_open_attempts_increment;
CREATE TRIGGER letter_open_attempts_increment AFTER INSERT ON letter_open_attempts BEGIN
  UPDATE letters SET opened_at = COALESCE(opened_at, NEW.created_at), open_count = open_count + 1, last_opened_at = NEW.created_at WHERE id = NEW.letter_id;
END;
