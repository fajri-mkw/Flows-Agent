# Flows Agent

**Asisten produksi kehumasan berbasis AI worker di setiap tahap.** Satu Cloudflare Worker + D1, halaman login manajer, dan alur lima tahap — **manajer menentukan jenis bahan dan mengunggah bahan mentahnya (berkas nyata, tersimpan & bisa diunduh kembali), lalu 8 AI worker bekerja berantai sampai Publisher mengemas paket siap unggah.** Web ini menjadi pengganti petugas produksi: seluruh peran dikerjakan AI, manajer cukup memutuskan. Tanpa dependensi runtime sama sekali (tidak ada `npm install` untuk menjalankan).

**Alur langsung dari proses awal berdasarkan bahan dan kebutuhan.** Saat inisiasi manajer memilih jenis bahan (audio/foto/video/desain), mengunggah berkasnya, dan mencentang kebutuhan output. Sistem otomatis menugaskan petugas yang pas di setiap tahap berikutnya — KuratorBahan → spesialis sesuai jenis bahan → EditorKonten → Reviewer → Publisher — sampai paket publikasi jadi. Setiap hasil membawa *provenance* — model apa, mode apa, kapan dibuat.

![Diagram arsitektur](docs/diagram-arsitektur.png)

## Alur pemakaian

1. **Login manajer** (email + kata sandi dari secret `ADMIN_EMAIL`/`ADMIN_PASSWORD`).
2. **Inisiasi proyek** di tab *Proyek*: data kegiatan + **jenis bahan utama** + **unggah berkas bahan** (boleh beberapa berkas, maks 6 MB/berkas) + kebutuhan output. Setelah bahan terunggah, tahap 1-5 berjalan otomatis.
3. **Tahap 1 — Inisiasi & Bahan**: manajer mengunggah; AI **KuratorBahan** mengurai bahan menjadi ringkasan + rencana produksi. Tanpa bahan, tahap ini menolak jalan.
4. **Tahap 2 — Produksi**: AI spesialis sesuai jenis bahan bekerja; spesialis tanpa bahan otomatis **dilewati dengan alasan**; bahan yang selesai diolah berstatus **jadi**.
5. **Tahap 3 — Pasca Produksi**: AI **EditorKonten** menyunting produk spesialis menjadi konten final siap tayang (judul, isi, caption, hashtag).
6. **Tahap 4 — Review**: AI **Reviewer** merekomendasikan QC. *Setuju* → dipra-setujui manajer saat inisiasi; *revisi* → proyek berhenti sampai manajer menekan "Setujui QC & publikasikan".
7. **Tahap 5 — Publikasi**: AI **Publisher** mengemas paket siap unggah (metadata web, caption sosmed, hashtag, waktu terbaik) — proyek ditutup *selesai*; manajer tinggal menekan tombol unggah di kanal.
8. Tab **Bahan**: unggah berkas tambahan (maks 6 MB/berkas, tersimpan dalam D1 terpecah chunk & bisa diunduh kembali) atau daftar nama bahan saja; lengkap dengan status (terdaftar → diproses → jadi).
9. Tab **Manajemen Petugas**: per tahap — kartu 👤 **Manajer** dan 🤖 AI worker (fungsi, kemampuan, model, statistik, bagian yang tetap manusia).
10. Tab **Tugas**: papan tugas lepas (ad-hoc) — semua tugas proyek juga tampil di sini.

### Pembagian peran: manajer + 8 AI worker

**Prinsip: manajer memulai & memutuskan; AI mengerjakan seluruh tahap produksi.**

| Tahap | 👤 Manajer | 🤖 AI worker | Bahan → produk |
| --- | --- | --- | --- |
| **1 — Inisiasi & Bahan** | Menentukan jenis bahan + unggah berkas + kebutuhan output | KuratorBahan | bahan mentah → ringkasan bahan + rencana produksi |
| **2 — Produksi** | — | Transkriptor · EditorFoto · EditorVideo · DesainerGrafis (sesuai jenis bahan) | 🎙️ audio → **transkrip teks** · 📷 foto → **foto siap publish (template)** · 🎬 video → **Short 9:16 + panjang 16:9** · 🎨 bahan → **flayer/spanduk/poster** |
| **3 — Pasca Produksi** | — | EditorKonten | produk spesialis → **konten final siap tayang** |
| **4 — Review** | **Keputusan QC setuju/revisi** | Reviewer — **hanya rekomendasi** | produk → ceklis mutu + skor + rekomendasi |
| **5 — Publikasi** | Menekan tombol unggah di kanal | Publisher | konten final → **paket publikasi siap unggah** |

Bagian yang **tetap harus manusia** per worker ditampilkan di tab Manajemen Petugas: mengunggah bahan nyata, eksekusi pengolahan foto/video/desain di software, verifikasi transkrip terhadap rekaman, keputusan QC, dan menekan tombol unggah.

## Mode operasi tugas

| Mode | Perilaku | Kapan dipakai |
| --- | --- | --- |
| `ai` | AI mengerjakan **dan** menandai tugas **completed** | Mode bawaan proyek (worker langsung bertugas) |
| `shadow` | AI menghasilkan **draf**; tugas **tetap pending** untuk diputuskan manusia | Tugas lepas yang ingin ditinjau dulu |
| `human` | AI tidak dijalankan; tugas diselesaikan lewat tombol "Selesai manual" | Kerja murni manusia |

**Pengaman editorial**: Reviewer selalu dipaksa `shadow` — keputusan QC tetap milik manajer. Rekomendasi *setuju* pada pipeline dipratandai persetujuan manajer saat inisiasi, rekomendasi *revisi* selalu menghentikan publikasi sampai manajer memutuskan.

## 8 AI worker — rantai produksi

| Tahap | Peran | Tugas | Model |
| --- | --- | --- | --- |
| **1 — Inisiasi & Bahan** | KuratorBahan | Mengurai bahan manajer → ringkasan + rencana produksi | `glm-4.6` |
| **2 — Produksi** | Transkriptor | 🎙️ audio → transkrip + ringkasan + kutipan siap pakai | `glm-4.6` |
| | EditorFoto | 📷 foto → resep pengolahan + template publish (rasio/logo/watermark) + caption | `glm-4.6` |
| | EditorVideo | 🎬 video → resep dua versi: Short 9:16 (<60 dtk) + panjang 16:9 | `glm-4.6` |
| | DesainerGrafis | 🎨 bahan desain → resep flayer, spanduk, poster + judul + palet warna | `glm-4.6` |
| **3 — Pasca Produksi** | EditorKonten | produk spesialis → konten final siap tayang (judul, isi, caption, hashtag) | `glm-4.6` |
| **4 — Review** | Reviewer | produk → ceklis mutu + skor + rekomendasi (setuju/revisi) | `glm-4.6` |
| **5 — Publikasi** | Publisher | konten final → paket publikasi (metadata, caption, hashtag, waktu terbaik) | `glm-4.6` |

Penyedia AI lewat endpoint **OpenAI-compatible**: `zai` (Z.ai GLM, bawaan), `openai`, atau `custom` (Ollama, OpenRouter, dsb. via `AI_BASE_URL`). Tanpa `AI_API_KEY`, worker otomatis memakai penyedia `mock` — hasil placeholder tanpa biaya, aman untuk mencoba alur.

## Unggah & unduh berkas bahan

- Form inisiasi dan tab Bahan menerima **berkas nyata** (multipart): audio, foto, video, bahan desain.
- Berkas disimpan di D1 terpecah **chunk base64 ±64KB** (aman di bawah batas statement D1) dan bisa **diunduh utuh** kembali lewat `GET /api/files/:id`.
- Batas: **6 MB per berkas**, 10 berkas per unggahan. Untuk berkas lebih besar, daftarkan nama bahan saja (alur produksi tetap berjalan dari metadata/keterangan).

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

# 4) Login manajer + kunci
npx wrangler secret put ADMIN_EMAIL     # email login manajer
npx wrangler secret put ADMIN_PASSWORD  # kata sandi login manajer
npx wrangler secret put SESSION_SECRET # (disarankan) kunci tanda tangan sesi acak
npx wrangler secret put AI_API_KEY     # kunci penyedia AI (bila dipakai)
```

Upgrade dari v4.x: jalankan `npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v5.sql` lalu deploy ulang (migrasi menata ulang tabel bahan untuk unggahan manajer + penyimpanan berkas, dan membersihkan data contoh v4).

Login Cloudflare dibutuhkan sekali (`npx wrangler login`) — atau pakai `CLOUDFLARE_API_TOKEN`. Worker akan hidup di `https://flows-agent.<subdomain-anda>.workers.dev`.

Untuk pengembangan lokal: `npx wrangler dev` (jalankan `db:init:local` dulu) dan salin `.dev.vars.example` → `.dev.vars`.

### Konfigurasi

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `AI_PROVIDER` | ✔ (`vars`) | `mock` / `zai` / `openai` / `custom` |
| `AI_API_KEY` | bila bukan mock (`secret`) | Kunci penyedia AI |
| `AI_BASE_URL` | bila `custom` (`vars`) | Endpoint OpenAI-compatible |
| `AI_MODEL` | – (`vars`) | Override model global; kosong = default per peran |
| `ADMIN_EMAIL` | disarankan (`secret`) | Email login manajer (default `admin@flows.agent`) |
| `ADMIN_PASSWORD` | disarankan (`secret`) | Kata sandi login manajer; terisi = seluruh app meminta login |
| `SESSION_SECRET` | – (`secret`) | Kunci HMAC sesi; kosong = diturunkan dari password |
| `ACCESS_TOKEN` | – (`secret`) | Token programatik `Authorization: Bearer` untuk API |
| `ALLOW_REVIEWER_AI` | – | `true` = izinkan Reviewer menyelesaikan tugas lepas |

## API

| Endpoint | Keterangan |
| --- | --- |
| `GET /` | Dashboard (login manajer bila perlu) |
| `GET /api/health` | Status worker (tanpa auth) |
| `POST /api/auth/login` · `/logout` · `GET /api/auth/me` | Sesi manajer (cookie `fa_session`, HttpOnly) |
| `GET /api/workers` | Profil 8 AI worker (fungsi, kemampuan, statistik) + manajer + pembagian per tahap |
| `POST /api/projects` | Inisiasi `{title, unit, tempat, waktu, picName, picWhatsapp, jenisKegiatan[], kebutuhan[], jenisBahan}` |
| `GET /api/projects` | Daftar proyek + progres + jumlah bahan |
| `GET /api/projects/:id` | Detail proyek: bahan + tugas per tahap + hasil |
| `POST /api/projects/:id/run-stage` | Jalankan satu tahap `{stage:1-5}` (urutan dijaga server) |
| `POST /api/projects/:id/continue` | Setujui QC revisi & publikasikan |
| `POST /api/projects/:id/materials` | Daftar bahan tanpa berkas (JSON) `{jenis, namaFile, keterangan?}` |
| `POST /api/projects/:id/materials/upload` | **Unggah berkas bahan** (multipart: `bahan`, `jenis`, `keterangan?`) |
| `DELETE /api/projects/:id` | Hapus proyek + tugas + bahan + berkasnya |
| `GET /api/materials` | Semua bahan (+ judul proyeknya) |
| `DELETE /api/materials/:id` | Hapus bahan (hanya status `terdaftar`) |
| `GET /api/files/:id` | **Unduh berkas bahan** (dirakit ulang dari chunk) |
| `GET /api/tasks` · `POST /api/tasks` | Daftar / buat tugas lepas `{title, brief, role, mode}` |
| `GET /api/tasks/:id` | Detail tugas |
| `PATCH /api/tasks/:id` | Ubah `{mode}` atau `{status}` (`pending` mengosongkan hasil) |
| `DELETE /api/tasks/:id` | Hapus tugas |
| `POST /api/tasks/:id/run` | Jalankan AI worker untuk tugas |

Contoh cepat (klien programatik memakai `ACCESS_TOKEN`, browser cukup login):

```bash
BASE=https://flows-agent.contoh.workers.dev
TOKEN=token-api-anda

# 1) inisiasi proyek — manajer menentukan jenis bahan
curl -X POST "$BASE/api/projects" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{
    "title":"Sosialisasi SOP Kehumasan","unit":"Bagian Umum","tempat":"Aula Utama",
    "waktu":"2026-12-20T08:00","picName":"Andi","picWhatsapp":"081234567890",
    "jenisKegiatan":["Peliputan"],"kebutuhan":["Transkrip Teks"],
    "jenisBahan":"audio"}'

# 2) manajer mengunggah berkas bahan (multipart)
curl -X POST "$BASE/api/projects/<id>/materials/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F jenis=audio -F keterangan="rekaman sambutan" -F bahan=@sambutan.mp3

# 3) AI worker Tahap 1-5 bekerja berantai sampai Publisher
for s in 1 2 3 4 5; do
  curl -X POST "$BASE/api/projects/<id>/run-stage" -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' -d "{\"stage\":$s}"
done
```

Hasil selalu berprovenance:

```json
{
  "judul": "...", "konten": "...", "caption": "...", "hashtags": ["..."],
  "aiGenerated": {
    "agent": "flows-agent", "agentVersion": "5.0.0", "role": "EditorKonten",
    "model": "glm-4.6", "provider": "zai", "mode": "ai",
    "promptVersion": "v1", "generatedAt": "2026-12-15T09:00:00.000Z"
  }
}
```

## Pengujian

```bash
npm test        # 70 pengujian: auth, pipeline 5 tahap + unggah/unduh berkas, 8 executor, provider, API (D1 palsu)
npm run live:check   # uji hidup terhadap BASE_URL nyata (lihat scripts/live-check.mjs)
```

Semua logika diuji di Node tanpa Cloudflare — `handleRequest` worker diekspor dan diuji dengan D1 palsu + penyedia mock.

## Keamanan

- Setel `ADMIN_PASSWORD` sebelum worker dipakai publik — tanpa itu (dan tanpa `ACCESS_TOKEN`), app terbuka (dev lokal).
- Sesi manajer = cookie `HttpOnly` + `Secure` + `SameSite=Lax`, bertanda tangan HMAC-SHA256, kedaluwarsa 24 jam; kata sandi dibandingkan waktu-konstan.
- Kunci AI, kata sandi manajer, dan token disimpan sebagai **secret** (`wrangler secret put`), bukan `vars` — tidak pernah terekspor ke klien.
- `.dev.vars` dan `.env` ada di `.gitignore` — jangan pernah commit kredensial.
- **Kunci/token yang pernah tertulis di chat/issue = anggap bocor; revoke segera.**
- Tanpa dependensi npm = permukaan serangan rantai pasokan nol.

## Struktur

```
├── src/
│   ├── worker.js        Router REST API + penyaji dashboard (Cloudflare Worker)
│   ├── dashboard.js     Login + tab Proyek/Bahan/Tugas/Manajemen Petugas (satu berkas)
│   ├── auth.js          Login manajer + sesi cookie bertanda tangan HMAC
│   ├── pipeline.js      Inisiasi + unggah bahan (chunk base64) + orkestrasi 5 tahap + gerbang QC
│   ├── tasks.js         Resolusi mode + pengaman Reviewer + alur eksekusi
│   ├── db.js            Akses D1 (tasks, projects, materials, files, file_chunks)
│   ├── provenance.js    Tanda "dihasilkan AI" pada setiap hasil
│   ├── executors/       8 AI worker: KuratorBahan, 4 spesialis, EditorKonten, Reviewer, Publisher
│   └── providers/       OpenAI-compatible (zai/openai/custom) + mock
├── test/                70 pengujian node:test (D1 palsu 5 tabel)
├── migrations/          Upgrade skema D1 antar versi (v3, v4, v5)
├── scripts/live-check.mjs   Uji hidup terhadap deployment
├── schema.sql           Skema D1
└── wrangler.jsonc       Konfigurasi deploy
```

## Peta jalan

- [x] v2.x — worker mandiri: dashboard + REST API + mode ai/shadow/human + provenance
- [x] v3.x — login admin + inisiasi proyek + 14 AI worker 5 tahap + gerbang QC
- [x] v4.x — arsitektur spesialisasi: bahan mentah per jenis, 4 spesialis produksi
- [x] v5.0 — asisten produksi AI penuh: manajer unggah bahan saat inisiasi (berkas nyata tersimpan/unduh), rantai 8 AI worker Tahap 1-5 sampai Publisher
- [ ] v5.1 — peran visi (analisis isi foto/video langsung, model `glm-4.6v`)
- [ ] v5.2 — penyimpanan berkas ke R2 (batas >6 MB) + ASR transkrip nyata
- [ ] v5.3 — integrasi kanal (unggah otomatis ke CMS/sosmed via API resmi)

## Lisensi

[MIT](LICENSE) — © 2026 fajri-mkw
