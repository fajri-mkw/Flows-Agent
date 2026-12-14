-- Flows Agent — skema basis data D1.
-- Inisialisasi:
--   npx wrangler d1 execute flows-agent-db --remote --file=./schema.sql
-- (untuk uji lokal: --local)

CREATE TABLE IF NOT EXISTS tasks (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  brief          TEXT NOT NULL DEFAULT '',
  role           TEXT NOT NULL,
  mode           TEXT NOT NULL DEFAULT 'shadow',   -- ai | shadow | human
  status         TEXT NOT NULL DEFAULT 'pending',  -- pending | completed | failed
  source_task_id TEXT,                             -- tugas acuan (mis. naskah Reporter)
  result         TEXT,                             -- JSON: output + provenance
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status  ON tasks (status);
