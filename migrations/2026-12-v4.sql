-- Flows Agent v4 — migrasi dari v3 ke v4.
--
-- Perubahan besar v4: petugas lapangan (manusia) menyediakan bahan mentah;
-- AI worker dibangun per spesialisasi produksi (Transkriptor, EditorFoto,
-- EditorVideo, DesainerGrafis, Reviewer). Jalankan sekali:
--   npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v4.sql

-- 1) Tabel bahan mentah dari petugas lapangan (Tahap 1 Pengumpulan Bahan).
CREATE TABLE IF NOT EXISTS materials (
  id               TEXT PRIMARY KEY,
  project_id       TEXT NOT NULL,
  jenis            TEXT NOT NULL,                  -- audio | foto | video | desain
  nama_file        TEXT NOT NULL,
  keterangan       TEXT NOT NULL DEFAULT '',
  petugas_lapangan TEXT NOT NULL,                 -- nama manusia penyedia bahan
  status           TEXT NOT NULL DEFAULT 'terdaftar', -- terdaftar | diproses | jadi
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materials_project ON materials (project_id);

-- 2) Reset data contoh v3: proyek lama memakai 14 peran lama (Reporter,
--    PublisherWeb, dst.) yang tidak dikenal lagi di v4 — dibersihkan agar
--    papan tugas & pipeline v4 konsisten. (Skema tabel tidak berubah.)
DELETE FROM tasks;
DELETE FROM projects;
