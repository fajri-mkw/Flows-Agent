# Flows Agent

**Sistem produksi kehumasan dengan AI worker** — satu Cloudflare Worker + D1, halaman login admin, dan form inisiasi proyek: pilih petugas AI untuk tiap tahap, lalu para worker **langsung bertugas berurutan** dari Produksi sampai Publikasi. Tanpa dependensi runtime sama sekali (tidak ada `npm install` untuk menjalankan).

**Admin adalah satu-satunya pengguna manusia.** Setelah login, admin menginisiasi proyek produksi (form setara alur produksi kehumasan: judul, unit pemohon, tempat, waktu, PIC, jenis kegiatan, kebutuhan output) dan memilih **14 AI worker untuk 5 tahap**: Reporter menyusun naskah, Photographer menyiapkan shot list, Editor Video menyusun outline, Reviewer menyiapkan ceklis QC, hingga Publisher menulis metadata publikasi. Setiap hasil membawa *provenance* — model apa, mode apa, kapan dibuat.

![Diagram arsitektur](docs/diagram-arsitektur.png)

## Alur pemakaian

1. **Login admin** (halaman login muncul lebih dulu; email + kata sandi dari secret `ADMIN_EMAIL`/`ADMIN_PASSWORD`).
2. **Inisiasi proyek** di tab *Proyek*: isi data kegiatan + pilih AI worker per tahap (mode sekuensial mewajibkan setiap tahap punya petugas; **Fast Track** hanya menjalankan Tahap 5 Publikasi).
3. **Para worker langsung bertugas**: dashboard menjalankan tahap 1→5 berurutan dan menampilkan progresnya; tugas yang tak bisa dikerjakan (mis. editor tanpa naskah sumber) otomatis **dilewati dengan alasan**.
4. **Gerbang QC Reviewer**: rekomendasi *setuju* → dipra-setujui admin saat inisiasi, publikasi berlanjut otomatis; *revisi* → proyek berhenti di status *menunggu tinjauan* sampai admin menekan "Setujui QC & lanjut publikasi".
5. Tab **Manajemen Petugas**: tim dibagi **per tahap produksi** — kartu 🤖 AI worker (fungsi, kemampuan, model, statistik) dan kartu 👤 **"tetap harus manusia"** di tiap tahap.
6. Tab **Tugas**: papan tugas lepas (ad-hoc) — semua tugas proyek juga tampil di sini.

### Analisis pembagian: AI vs manusia (per tahap)

Prinsipnya: **AI menyiapkan rencana, draf, dan teks; manusia melakukan eksekusi lapangan, pengoperasian perangkat/software, dan semua keputusan akhir.** Tab Manajemen Petugas menampilkan tabel ini secara langsung.

| Tahap | 🤖 Petugas AI (langsung bertugas saat inisiasi) | 👤 Yang tetap harus manusia |
| --- | --- | --- |
| **1 — Produksi** | Reporter · Photographer · Videographer · Audio · GraphicDesigner | Meliput & mewawancarai narasumber; memotret/merekam di lokasi; memasang & mengoperasikan audio; mengeksekusi file desain final |
| **2 — Pasca Produksi** | EditorVideo · EditorWebArticle · EditorFoto · StreamingOperator · PodcastOperator | Editing video/foto di software; mengoperasikan encoder & URL streaming; merekam & mengedit episode podcast; verifikasi akhir naskah |
| **3 — Finalization** | EditorTemplateSosialMedia | Menyesuaikan caption dengan visual/foto final sebelum unggah |
| **4 — Review** | Reviewer — **hanya rekomendasi** ceklis QC | **Keputusan akhir QC setuju/revisi milik admin** (pengaman sistem) |
| **5 — Publikasi** | PublisherWeb · PublisherSocialMedia | Mengunggah & menekan tombol tayang di CMS/sosmed; memantau tanggapan audiens |
| **Semua tahap** | — | **Admin** — satu-satunya pengguna manusia: login, inisiasi proyek & pemilihan petugas, keputusan QC revisi, tombol lanjut publikasi |

## Mode operasi tugas

| Mode | Perilaku | Kapan dipakai |
| --- | --- | --- |
| `ai` | AI mengerjakan **dan** menandai tugas **completed** | Mode bawaan proyek (worker langsung bertugas) |
| `shadow` | AI menghasilkan **draf**; tugas **tetap pending** untuk diputuskan manusia | Tugas lepas yang ingin ditinjau dulu |
| `human` | AI tidak dijalankan; tugas diselesaikan lewat tombol “Selesai manual” | Kerja murni manusia |

**Pengaman editorial**: Reviewer selalu dipaksa `shadow` — keputusan QC tetap milik admin. Rekomendasi *setuju* pada pipeline dipratandai persetujuan admin (pilihan admin saat inisiasi), rekomendasi *revisi* selalu menghentikan publikasi sampai admin memutuskan.

## AI worker (peran) & model — 14 peran, 5 tahap

| Tahap | Peran | Draf yang disiapkan AI | Model |
| --- | --- | --- | --- |
| **1 — Produksi** | Reporter | Naskah berita (judul + naskah) | `glm-4.6` |
| | Photographer | Shot list foto (6-10 bidangan + catatan teknis) | `glm-4.6` |
| | Videographer | Shot list video + durasi target | `glm-4.6` |
| | Audio | Kebutuhan peralatan & penempatan mikrofon | `glm-4.6` |
| | GraphicDesigner | Konsep desain, elemen visual, ukuran output | `glm-4.6` |
| **2 — Pasca Produksi** | EditorVideo | Outline editing (urutan segmen + b-roll) | `glm-4.6` |
| | EditorWebArticle | Naskah tersunting dari sumber Reporter (otomatis dari proyek) | `glm-4.6` |
| | EditorFoto | Urutan seleksi foto + panduan pemrosesan | `glm-4.6` |
| | StreamingOperator | Pengumuman siaran + ceklis teknis streaming | `glm-4.6` |
| | PodcastOperator | Judul + deskripsi episode podcast/YouTube | `glm-4.6` |
| **3 — Finalization** | EditorTemplateSosialMedia | Caption + hashtag dari brief/naskah | `glm-4.6` |
| **4 — Review** | Reviewer | Ceklis QC + rekomendasi atas tugas selesai | `glm-4.6` |
| **5 — Publikasi** | PublisherWeb | Metadata web (judul SEO, deskripsi, kata kunci) | `glm-4.6` |
| | PublisherSocialMedia | Caption publikasi + waktu unggah terbaik + hashtag | `glm-4.6` |

Dalam satu proyek, tugas sumber mengalir otomatis: EditorWebArticle & PublisherWeb memakai naskah Reporter/Editor, EditorFoto memakai shot list Photographer, PublisherSocialMedia memakai caption EditorTemplateSosialMedia.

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

Upgrade dari v2.x: jalankan `npx wrangler d1 execute flows-agent-db --remote --file=./migrations/2026-12-v3.sql` lalu deploy ulang.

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
| `GET /api/workers` | Profil 14 AI worker (fungsi, kemampuan, tugas yang tetap manusia, statistik) + pembagian per tahap |
| `POST /api/projects` | Inisiasi proyek `{title, unit, tempat, waktu, picName, picWhatsapp, jenisKegiatan[], kebutuhan[], fastTrack, assignments:{1:[peran]…5:[peran]}}` |
| `GET /api/projects` | Daftar proyek + progres |
| `GET /api/projects/:id` | Detail proyek: tugas per tahap + hasil |
| `POST /api/projects/:id/run-stage` | Jalankan satu tahap `{stage:1-5}` (urutan dijaga server) |
| `POST /api/projects/:id/continue` | Setujui QC revisi & lanjut publikasi |
| `DELETE /api/projects/:id` | Hapus proyek + tugasnya |
| `GET /api/tasks` · `POST /api/tasks` | Daftar / buat tugas lepas `{title, brief, role, mode, sourceTaskId?}` |
| `GET /api/tasks/:id` | Detail tugas |
| `PATCH /api/tasks/:id` | Ubah `{mode}` atau `{status}` (`pending` mengosongkan hasil) |
| `DELETE /api/tasks/:id` | Hapus tugas |
| `POST /api/tasks/:id/run` | Jalankan AI worker untuk tugas |

Contoh cepat (klien programatik memakai `ACCESS_TOKEN`, browser cukup login):

```bash
BASE=https://flows-agent.contoh.workers.dev
TOKEN=token-api-anda

curl -X POST "$BASE/api/projects" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{
    "title":"Sosialisasi SOP Kehumasan","unit":"Bagian Umum","tempat":"Aula Utama",
    "waktu":"2026-12-20T08:00","picName":"Andi","picWhatsapp":"081234567890",
    "jenisKegiatan":["Peliputan"],"kebutuhan":["Text (article)"],
    "assignments":{"1":["Reporter"],"2":["EditorWebArticle"],
      "3":["EditorTemplateSosialMedia"],"4":["Reviewer"],"5":["PublisherWeb"]}}'

curl -X POST "$BASE/api/projects/<id>/run-stage" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"stage":1}'
```

Hasil selalu berprovenance:

```json
{
  "judul": "...", "naskah": "...",
  "aiGenerated": {
    "agent": "flows-agent", "agentVersion": "3.0.0", "role": "Reporter",
    "model": "glm-4.6", "provider": "zai", "mode": "ai",
    "promptVersion": "v1", "generatedAt": "2026-12-14T09:00:00.000Z"
  }
}
```

## Pengujian

```bash
npm test        # 69 pengujian: auth, pipeline inisiasi & tahap, 14 executor, provider, API (D1 palsu)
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
│   ├── dashboard.js     Login + tab Proyek/Tugas/Manajemen Petugas (satu berkas)
│   ├── auth.js          Login admin + sesi cookie bertanda tangan HMAC
│   ├── pipeline.js      Inisiasi proyek + orkestrasi tahap + gerbang QC Reviewer
│   ├── tasks.js         Resolusi mode + pengaman Reviewer + alur eksekusi
│   ├── db.js            Akses D1 (tabel tasks & projects)
│   ├── provenance.js    Tanda "dihasilkan AI" pada setiap hasil
│   ├── executors/       14 AI worker: 5 tahap Produksi → Pasca Produksi → Finalization → Review → Publikasi
│   └── providers/       OpenAI-compatible (zai/openai/custom) + mock
├── test/                69 pengujian node:test (D1 palsu 2 tabel)
├── migrations/          Upgrade skema D1 antar versi
├── scripts/live-check.mjs   Uji hidup terhadap deployment
├── schema.sql           Skema D1
└── wrangler.jsonc       Konfigurasi deploy
```

## Peta jalan

- [x] v2.0 — worker mandiri: dashboard + REST API + 4 AI worker + mode ai/shadow/human + provenance
- [x] v2.1 — 14 AI worker untuk seluruh 5 tahap produksi + metadata tahap pada tugas
- [x] v3.0 — login admin + inisiasi proyek (form setara alur produksi) + worker langsung bertugas per tahap + gerbang QC + tab manajemen petugas
- [x] v3.0.1 — tab manajemen petugas dibagi per tahap: analisis eksplisit AI vs yang tetap harus manusia
- [ ] v3.1 — peran visi (analisis foto/video, model `glm-4.6v`)
- [ ] v3.2 — ekspor hasil & statistik mutu per worker
- [ ] v3.3 — multi-admin dengan peran berbeda (manager/operator)

## Lisensi

[MIT](LICENSE) — © 2026 fajri-mkw
