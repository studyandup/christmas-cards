ALTER TABLE letters ADD COLUMN max_opens INTEGER;
ALTER TABLE letters ADD COLUMN open_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE letters ADD COLUMN expires_at TEXT;

-- Preserve the fact that pre-migration letters were opened once.
UPDATE letters SET open_count = 1 WHERE opened_at IS NOT NULL AND open_count = 0;

CREATE TABLE IF NOT EXISTS letter_open_attempts (
  letter_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (letter_id, request_id)
);

CREATE TRIGGER IF NOT EXISTS letter_open_attempts_increment
AFTER INSERT ON letter_open_attempts
BEGIN
  UPDATE letters
  SET opened_at = COALESCE(opened_at, NEW.created_at),
      open_count = open_count + 1
  WHERE id = NEW.letter_id;
END;
