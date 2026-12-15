# Flows Agent

**Sistem produksi kehumasan berbasis spesialisasi: lapangan manusia, produksi AI.** Satu Cloudflare Worker + D1, halaman login admin, dan alur empat tahap — **petugas lapangan (manusia asli) menyediakan bahan mentah; 4 AI spesialis mengolahnya menjadi produk jadi; admin memutuskan QC dan publikasi.** Tanpa dependensi runtime sama sekali (tidak ada `npm install` untuk menjalankan).

**Pembagian peran jelas sejak awal.** Yang ke lapangan harus manusia — merekam audio, memotret, merekam video, mengumpulkan bahan desain. AI worker dibangun **berdasarkan spesialisasi produksinya**: rekaman audio menjadi teks, foto menjadi foto siap publish dengan template, video menjadi video teredit siap publish (Short + versi panjang), dan bahan desain menjadi flayer/spanduk. Setiap hasil membawa *provenance* — model apa, mode apa, kapan dibuat.

![Diagram arsitektur](docs/diagram-arsitektur.png)

## Alur pemakaian

1. **Login admin** (email + kata sandi dari secret `ADMIN_EMAIL`/`ADMIN_PASSWORD`).
2. **Inisiasi proyek** di tab *Proyek*: cukup data kegiatan (judul, unit, tempat, waktu, PIC, jenis kegiatan, kebutuhan output). Petugas tidak lagi dipilih satu per satu — AI spesialis dan Reviewer otomatis ditugaskan.
3. **Tahap 1 — Pengumpulan Bahan (👤 manusia)**: petugas lapangan menyerahkan bahan mentah; admin mendaftarkannya di tab **Bahan Mentah** atas nama petugas yang merekam (jenis: `audio`/`foto`/`video`/`desain`, nama file, keterangan). Menjalankan tahap ini tanpa bahan ditolak dengan pesan jelas.
4. **Tahap 2 — Produksi (🤖 AI spesialis)**: keempat spesialis mengolah bahan jenisnya. Spesialis tanpa bahan otomatis **dilewati dengan alasan**; bahan yang selesai diolah berstatus **jadi**.
5. **Tahap 3 — Review (🤖 rekomendasi + 👤 keputusan)**: Reviewer menyusun ceklis QC + rekomendasi. *Setuju* → dipra-setujui admin saat inisiasi; *revisi* → proyek berhenti di status *menunggu tinjauan* sampai admin menekan "Setujui QC & tutup publikasi".
6. **Tahap 4 — Publikasi (👤 manusia)**: admin menegaskan produk jadi siap diunggah (transkrip, foto, video, desain) ke web/sosmed — proyek ditutup *selesai*.
7. Tab **Manajemen Petugas**: per tahap — siapa 👤 manusia (petugas lapangan per jenis bahan, admin) dan 🤖 AI spesialis beserta bagian yang tetap harus manusia.

### Pembagian peran: bahan mentah → produk (manusia vs AI)

**Prinsip: manusia menyediakan bahan nyata dari lapangan; AI spesialis mengolah bahan menjadi produk; keputusan akhir selalu manusia.**

| Tahap | 👤 Manusia | 🤖 AI | Bahan mentah → produk jadi |
| --- | --- | --- | --- |
| **1 — Pengumpulan Bahan** | **Petugas Lapangan** (merekam audio, memotret, merekam video, mengumpulkan bahan desain) + admin mendaftarkan bahan | — | bahan mentah terdaftar (audio/foto/video/desain) |
| **2 — Produksi** | — (menyediakan bahan di Tahap 1) | Transkriptor · EditorFoto · EditorVideo · DesainerGrafis | 🎙️ audio → **transkrip teks + kutipan** · 📷 foto → **foto siap publish dengan template** · 🎬 video → **video teredit Short (9:16) + panjang (16:9)** · 🎨 bahan desain → **flayer/spanduk/poster** |
| **3 — Review** | **Admin** — keputusan akhir QC (pengaman sistem) | Reviewer — **hanya rekomendasi** ceklis QC | produk → ceklis mutu + skor + rekomendasi |
| **4 — Publikasi** | **Admin** — mengunggah produk jadi & memantau tayangan | — | produk jadi tayang di web/sosmed |

Bagian yang **tetap harus manusia** per spesialis (ditampilkan di tab Manajemen Petugas): merekam bahan asli di lapangan; eksekusi pengolahan foto/video/desain di software; verifikasi transkrip terhadap rekaman; dan semua keputusan akhir.

## Mode operasi tugas

| Mode | Perilaku | Kapan dipakai |
| --- | --- | --- |
| `ai` | AI mengerjakan **dan** menandai tugas **completed** | Mode bawaan proyek (spesialis langsung bertugas) |
| `shadow` | AI menghasilkan **draf**; tugas **tetap pending** untuk diputuskan manusia | Tugas lepas yang ingin ditinjau dulu |
| `human` | AI tidak dijalankan; tugas diselesaikan lewat tombol "Selesai manual" | Kerja murni manusia |

**Pengaman editorial**: Reviewer selalu dipaksa `shadow` — keputusan QC tetap milik admin. Rekomendasi *setuju* pada pipeline dipratandai persetujuan admin saat inisiasi, rekomendasi *revisi* selalu menghentikan publikasi sampai admin memutuskan.

## AI spesialis produksi — 4 + 1 peran

| Tahap | Peran | Bahan → produk | Model |
| --- | --- | --- | --- |
| **2 — Produksi** | Transkriptor | 🎙️ rekaman audio → transkrip + ringkasan + kutipan siap pakai | `glm-4.6` |
| | EditorFoto | 📷 foto mentah → resep pengolahan per foto + template publish (rasio/logo/watermark) + caption | `glm-4.6` |
| | EditorVideo | 🎬 video mentah → resep dua versi: Short 9:16 (<60 dtk) + panjang 16:9 + langkah editing | `glm-4.6` |
| | DesainerGrafis | 🎨 bahan desain (logo/teks/foto acuan) → resep flayer, spanduk, poster + judul + palet warna | `glm-4.6` |
| **3 — Review** | Reviewer | produk spesialis → ceklis mutu + skor + rekomendasi (setuju/revisi) | `glm-4.6` |

Penyedia AI lewat endpoint **OpenAI-compatible**: `zai` (Z.ai GLM, bawaan), `openai`, atau `custom` (Ollama, OpenRouter, dsb. via `AI_BASE_URL`). Tanpa `AI_API_KEY`, worker otomatis memakai penyedia `mock` — hasil placeholder tanpa biaya, aman untuk mencoba alur.

## Deploy dari nol (±5 menit)

```bash
git clone https://github.com/fajri-mkw/Flows-Agent.git
cd Flows-Agent

# 1) Buat database D1 (satu kali) — salin database_id dari keluaran
npx wrangler d1 create flows-agent-db
#    masukkan database_id ke wrangler.jsonc → d1_databases[0].database_id

# 2) Inisialisasi skema (remote)
npx wrangler d1 execute flows-agent-db --remote --file=./schema.sql

# 3) Deploy worker
npx wrangler deploy

# 4) Login admin + kunci
npx wrangler secret put ADMIN_EMAIL     # email login admin
npx wrangler secret put ADMIN_PASSWORD  # kata sandi login admin
npx wrangler secret put SESSION_SECRET # (disarankan) kunci tanda tangan sesi acak
npx wrangler secret put AI_API_KEY     # kunci penyedia AI (bila dipakai)
```

Upgrade dari v3.x: jalankan `npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v4.sql` lalu deploy ulang (migrasi membuat tabel `materials` dan membersihkan data contoh 14 peran lama yang tidak dikenal v4).

Login Cloudflare dibutuhkan sekali (`npx wrangler login`) — atau pakai `CLOUDFLARE_API_TOKEN`. Worker akan hidup di `https://flows-agent.<subdomain-anda>.workers.dev`.

Untuk pengembangan lokal: `npx wrangler dev` (jalankan `db:init:local` dulu) dan salin `.dev.vars.example` → `.dev.vars`.

### Konfigurasi

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `AI_PROVIDER` | ✔ (`vars`) | `mock` / `zai` / `openai` / `custom` |
| `AI_API_KEY` | bila bukan mock (`secret`) | Kunci penyedia AI |
| `AI_BASE_URL` | bila `custom` (`vars`) | Endpoint OpenAI-compatible |
| `AI_MODEL` | – (`vars`) | Override model global; kosong = default per peran |
| `ADMIN_EMAIL` | disarankan (`secret`) | Email login admin (default `admin@flows.agent`) |
| `ADMIN_PASSWORD` | disarankan (`secret`) | Kata sandi login admin; terisi = seluruh app meminta login |
| `SESSION_SECRET` | – (`secret`) | Kunci HMAC sesi; kosong = diturunkan dari password |
| `ACCESS_TOKEN` | – (`secret`) | Token programatik `Authorization: Bearer` untuk API |
| `ALLOW_REVIEWER_AI` | – | `true` = izinkan Reviewer menyelesaikan tugas lepas |

## API

| Endpoint | Keterangan |
| --- | --- |
| `GET /` | Dashboard (login admin bila perlu) |
| `GET /api/health` | Status worker (tanpa auth) |
| `POST /api/auth/login` · `/logout` · `GET /api/auth/me` | Sesi admin (cookie `fa_session`, HttpOnly) |
| `GET /api/workers` | Profil 5 AI spesialis (spesialisasi, tugas yang tetap manusia, statistik) + petugas lapangan (manusia) + pembagian per tahap |
| `POST /api/projects` | Inisiasi proyek `{title, unit, tempat, waktu, picName, picWhatsapp, jenisKegiatan[], kebutuhan[]}` |
| `GET /api/projects` | Daftar proyek + progres + jumlah bahan |
| `GET /api/projects/:id` | Detail proyek: bahan mentah + tugas per tahap + hasil |
| `POST /api/projects/:id/run-stage` | Jalankan satu tahap `{stage:1-4}` (urutan dijaga server) |
| `POST /api/projects/:id/continue` | Setujui QC revisi & tutup publikasi |
| `POST /api/projects/:id/materials` | Daftar bahan mentah petugas lapangan `{jenis, namaFile, keterangan?, petugasLapangan}` |
| `DELETE /api/projects/:id` | Hapus proyek + tugas + bahannya |
| `GET /api/materials` | Semua bahan mentah (+ judul proyeknya) |
| `DELETE /api/materials/:id` | Hapus bahan (hanya status `terdaftar`) |
| `GET /api/tasks` · `POST /api/tasks` | Daftar / buat tugas lepas `{title, brief, role, mode}` |
| `GET /api/tasks/:id` | Detail tugas |
| `PATCH /api/tasks/:id` | Ubah `{mode}` atau `{status}` (`pending` mengosongkan hasil) |
| `DELETE /api/tasks/:id` | Hapus tugas |
| `POST /api/tasks/:id/run` | Jalankan AI worker untuk tugas |

Contoh cepat (klien programatik memakai `ACCESS_TOKEN`, browser cukup login):

```bash
BASE=https://flows-agent.contoh.workers.dev
TOKEN=token-api-anda

# inisiasi proyek
curl -X POST "$BASE/api/projects" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{
    "title":"Sosialisasi SOP Kehumasan","unit":"Bagian Umum","tempat":"Aula Utama",
    "waktu":"2026-12-20T08:00","picName":"Andi","picWhatsapp":"081234567890",
    "jenisKegiatan":["Peliputan"],"kebutuhan":["Transkrip Teks","Foto Siap Publish"]}'

# petugas lapangan (Budi) menyerahkan bahan — admin mendaftarkan
curl -X POST "$BASE/api/projects/<id>/materials" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{
    "jenis":"audio","namaFile":"sambutan-pimpinan.mp3",
    "keterangan":"durasi 12 menit","petugasLapangan":"Budi"}'

# jalankan tahap 1-4 berurutan
for s in 1 2 3 4; do
  curl -X POST "$BASE/api/projects/<id>/run-stage" -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' -d "{\"stage\":$s}"
done
```

Hasil selalu berprovenance:

```json
{
  "transkrip": "...", "ringkasan": "...", "kutipan": ["..."],
  "aiGenerated": {
    "agent": "flows-agent", "agentVersion": "4.0.0", "role": "Transkriptor",
    "model": "glm-4.6", "provider": "zai", "mode": "ai",
    "promptVersion": "v1", "generatedAt": "2026-12-15T09:00:00.000Z"
  }
}
```

## Pengujian

```bash
npm test        # 67 pengujian: auth, pipeline inisiasi & 4 tahap, 5 executor, provider, API, bahan mentah (D1 palsu)
npm run live:check   # uji hidup terhadap BASE_URL nyata (lihat scripts/live-check.mjs)
```

Semua logika diuji di Node tanpa Cloudflare — `handleRequest` worker diekspor dan diuji dengan D1 palsu + penyedia mock.

## Keamanan

- Setel `ADMIN_PASSWORD` sebelum worker dipakai publik — tanpa itu (dan tanpa `ACCESS_TOKEN`), app terbuka (dev lokal).
- Sesi admin = cookie `HttpOnly` + `Secure` + `SameSite=Lax`, bertanda tangan HMAC-SHA256, kedaluwarsa 24 jam; kata sandi dibandingkan waktu-konstan.
- Kunci AI, kata sandi admin, dan token disimpan sebagai **secret** (`wrangler secret put`), bukan `vars` — tidak pernah terekspor ke klien.
- `.dev.vars` dan `.env` ada di `.gitignore` — jangan pernah commit kredensial.
- **Kunci/token yang pernah tertulis di chat/issue = anggap bocor; revoke segera.**
- Tanpa dependensi npm = permukaan serangan rantai pasokan nol.

## Struktur

```
├── src/
│   ├── worker.js        Router REST API + penyaji dashboard (Cloudflare Worker)
│   ├── dashboard.js     Login + tab Proyek/Bahan Mentah/Tugas/Manajemen Petugas (satu berkas)
│   ├── auth.js          Login admin + sesi cookie bertanda tangan HMAC
│   ├── pipeline.js      Inisiasi proyek + bahan mentah + orkestrasi 4 tahap + gerbang QC
│   ├── tasks.js         Resolusi mode + pengaman Reviewer + alur eksekusi
│   ├── db.js            Akses D1 (tabel tasks, projects & materials)
│   ├── provenance.js    Tanda "dihasilkan AI" pada setiap hasil
│   ├── executors/       5 AI worker: 4 spesialis produksi (Tahap 2) + Reviewer (Tahap 3)
│   └── providers/       OpenAI-compatible (zai/openai/custom) + mock
├── test/                67 pengujian node:test (D1 palsu 3 tabel)
├── migrations/          Upgrade skema D1 antar versi (v3, v4)
├── scripts/live-check.mjs   Uji hidup terhadap deployment
├── schema.sql           Skema D1
└── wrangler.jsonc       Konfigurasi deploy
```

## Peta jalan

- [x] v2.x — worker mandiri: dashboard + REST API + mode ai/shadow/human + provenance
- [x] v3.x — login admin + inisiasi proyek + 14 AI worker 5 tahap + gerbang QC + tab manajemen petugas
- [x] v4.0 — arsitektur spesialisasi: petugas lapangan (manusia) penyedia bahan mentah, 4 AI spesialis produksi (audio→teks, foto→siap publish, video→teredit, desain→flayer/spanduk), alur 4 tahap, tab Bahan Mentah
- [ ] v4.1 — peran visi (analisis isi foto/video langsung, model `glm-4.6v`) untuk verifikasi bahan
- [ ] v4.2 — unggah berkas bahan nyata ke R2 + pemrosesan asli (ASR transkrip, render template foto)
- [ ] v4.3 — multi-admin dengan peran berbeda (manager/operator/petugas lapangan)

## Lisensi

[MIT](LICENSE) — © 2026 fajri-mkw
