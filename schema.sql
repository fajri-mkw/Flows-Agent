-- Flows Agent — skema basis data D1.
-- Inisialisasi:
--   npx wrangler d1 execute flows-agent-db --remote --file=./schema.sql
-- (untuk uji lokal: --local)
-- Upgrade dari v2 (tanpa tabel projects): jalankan migrations/2026-12-v3.sql

CREATE TABLE IF NOT EXISTS projects (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  unit           TEXT NOT NULL DEFAULT '',
  tempat         TEXT NOT NULL DEFAULT '',
  waktu          TEXT NOT NULL DEFAULT '',
  pic_name       TEXT NOT NULL DEFAULT '',
  pic_whatsapp   TEXT NOT NULL DEFAULT '',
  jenis_kegiatan TEXT NOT NULL DEFAULT '[]',     -- JSON array string
  kebutuhan      TEXT NOT NULL DEFAULT '[]',     -- JSON array string
  fast_track     INTEGER NOT NULL DEFAULT 0,     -- 1 = hanya Tahap 5 (Publikasi)
  status         TEXT NOT NULL DEFAULT 'berjalan', -- berjalan | menunggu-tinjauan | selesai
  current_stage  INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_created ON projects (created_at DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  brief          TEXT NOT NULL DEFAULT '',
  role           TEXT NOT NULL,
  mode           TEXT NOT NULL DEFAULT 'shadow',   -- ai | shadow | human
  status         TEXT NOT NULL DEFAULT 'pending',  -- pending | completed | skipped
  source_task_id TEXT,                             -- tugas acuan (mis. naskah Reporter)
  project_id     TEXT,                             -- proyek inisiasi (null = tugas lepas)
  result         TEXT,                             -- JSON: output + provenance
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_created  ON tasks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status   ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_project  ON tasks (project_id);
