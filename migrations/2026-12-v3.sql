-- Upgrade v2.x → v3.0: tabel projects + relasi tugas ke proyek.
-- Jalankan terhadap basis data yang sudah ada:
--   npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v3.sql

CREATE TABLE IF NOT EXISTS projects (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  unit           TEXT NOT NULL DEFAULT '',
  tempat         TEXT NOT NULL DEFAULT '',
  waktu          TEXT NOT NULL DEFAULT '',
  pic_name       TEXT NOT NULL DEFAULT '',
  pic_whatsapp   TEXT NOT NULL DEFAULT '',
  jenis_kegiatan TEXT NOT NULL DEFAULT '[]',
  kebutuhan      TEXT NOT NULL DEFAULT '[]',
  fast_track     INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'berjalan',
  current_stage  INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_created ON projects (created_at DESC);

-- Kolom project_id pada tasks (aman diulang tidak — cek dulu bila ragu).
ALTER TABLE tasks ADD COLUMN project_id TEXT;

CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks (project_id);
