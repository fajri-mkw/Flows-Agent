-- Flows Agent v5 — migrasi dari v4 ke v5.
--
-- Perubahan besar v5: web menjadi asisten produksi berbasis AI worker di
-- setiap tahap. Manajer menentukan jenis bahan + mengunggah berkas bahan
-- saat inisiasi; 8 AI worker bekerja berantai (KuratorBahan → spesialis →
-- EditorKonten → Reviewer → Publisher). Jalankan sekali:
--   npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v5.sql

-- 1) Reset data v4 (proyek lama memakai skema bahan petugas lapangan yang
--    tidak dikenal v5) dan susun ulang tabel.
DROP TABLE IF EXISTS materials;
DELETE FROM tasks;
DELETE FROM projects;

-- 2) Skema v5: kolom jenis bahan pada proyek.
ALTER TABLE projects ADD COLUMN jenis_bahan TEXT NOT NULL DEFAULT '';

-- 3) Bahan mentah versi v5 (diunggah manajer, boleh berisi berkas).
CREATE TABLE IF NOT EXISTS materials (
  id             TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL,
  jenis          TEXT NOT NULL,
  nama_file      TEXT NOT NULL,
  keterangan     TEXT NOT NULL DEFAULT '',
  diunggah_oleh  TEXT NOT NULL DEFAULT 'manajer',
  file_id        TEXT,
  status         TEXT NOT NULL DEFAULT 'terdaftar',
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materials_project ON materials (project_id);

-- 4) Penyimpanan berkas bahan: metadata + isi per chunk base64.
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

CREATE TABLE IF NOT EXISTS file_chunks (
  project_id     TEXT NOT NULL,
  file_id        TEXT NOT NULL,
  seq            INTEGER NOT NULL,
  data           TEXT NOT NULL,
  PRIMARY KEY (file_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_file_chunks_file ON file_chunks (file_id);
