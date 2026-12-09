-- Admin password installed through the one-time setup route (2026-12-05):
-- only the SHA-256 hash is stored, under key 'admin_key_hash'. The
-- ADMIN_KEY Worker variable still takes precedence when set.
CREATE TABLE IF NOT EXISTS admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
