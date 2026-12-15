-- Flows Agent — skema basis data D1 (v5).
-- Inisialisasi:
--   npx wrangler d1 execute flows-agent-db --remote --file=./schema.sql
-- (untuk uji lokal: --local)
-- Upgrade dari v4: jalankan migrations/2026-12-v5.sql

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
  jenis_bahan    TEXT NOT NULL DEFAULT '',       -- audio | foto | video | desain
  fast_track     INTEGER NOT NULL DEFAULT 0,     -- (usang v5, kolom dipertahankan)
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
  role           TEXT NOT NULL,                   -- KuratorBahan | Transkriptor | EditorFoto | EditorVideo | DesainerGrafis | EditorKonten | Reviewer | Publisher
  mode           TEXT NOT NULL DEFAULT 'shadow',   -- ai | shadow | human
  status         TEXT NOT NULL DEFAULT 'pending',  -- pending | completed | skipped
  source_task_id TEXT,                             -- (usang v5)
  project_id     TEXT,                             -- proyek inisiasi (null = tugas lepas)
  result         TEXT,                             -- JSON: output + provenance
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_created  ON tasks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status   ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_project  ON tasks (project_id);

-- Bahan mentah yang diunggah manajer saat inisiasi / lewat tab Bahan.
CREATE TABLE IF NOT EXISTS materials (
  id             TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL,
  jenis          TEXT NOT NULL,                    -- audio | foto | video | desain
  nama_file      TEXT NOT NULL,
  keterangan     TEXT NOT NULL DEFAULT '',
  diunggah_oleh  TEXT NOT NULL DEFAULT 'manajer',  -- pengunggah (manajer)
  file_id        TEXT,                             -- berkas tersimpan (null = nama saja)
  status         TEXT NOT NULL DEFAULT 'terdaftar', -- terdaftar | diproses | jadi
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materials_project ON materials (project_id);

-- Metadata berkas bahan (isi byte terpecah di file_chunks).
CREATE TABLE IF NOT EXISTS files (
  id             TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL,
  material_id    TEXT NOT NULL,
  nama           TEXT NOT NULL,
  mime           TEXT NOT NULL DEFAULT 'application/octet-stream',
  ukuran         INTEGER NOT NULL DEFAULT 0,
  jumlah_chunk   INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_files_project ON files (project_id);

-- Isi berkas per chunk base64 (±64KB per baris — aman di bawah batas statement D1).
CREATE TABLE IF NOT EXISTS file_chunks (
  project_id     TEXT NOT NULL,
  file_id        TEXT NOT NULL,
  seq            INTEGER NOT NULL,
  data           TEXT NOT NULL,
  PRIMARY KEY (file_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_file_chunks_file ON file_chunks (file_id);
