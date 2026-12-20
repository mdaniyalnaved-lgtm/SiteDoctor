CREATE TABLE IF NOT EXISTS audits (
 id TEXT PRIMARY KEY, url TEXT NOT NULL, created_at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('queued','running','completed','partial','failed','cancelled')),
 stage TEXT NOT NULL, report TEXT, error TEXT, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS audits_created ON audits(created_at DESC);
