# Flows Agent

**Papan tugas mandiri dengan AI worker per peran** — satu Cloudflare Worker + D1, dashboard web bawaan, dan tiga mode operasi `ai` / `shadow` / `human`. Tanpa dependensi runtime sama sekali (tidak ada `npm install` untuk menjalankan).

**14 AI worker untuk seluruh 5 tahap alur produksi kehumasan**: Reporter menyusun naskah, Photographer menyiapkan shot list foto, Editor Video menyusun outline editing, Reviewer menyiapkan ceklis QC, hingga Publisher menulis metadata publikasi. Setiap hasil membawa *provenance* — model apa, mode apa, kapan dibuat.

![Diagram arsitektur](docs/diagram-arsitektur.png)

## Mode operasi

| Mode | Perilaku | Kapan dipakai |
| --- | --- | --- |
| `shadow` *(default)* | AI menghasilkan **draf** pada tugas; tugas **tetap pending** untuk diputuskan/diselesaikan manusia | Mulai di sini — nol risiko, hasil langsung terlihat |
| `ai` | AI mengerjakan **dan** menandai tugas **completed** | Setelah mutu draf shadow terbukti |
| `human` | AI tidak dijalankan sama sekali; tugas diselesaikan lewat tombol “Selesai manual” | Kerja murni manusia |

**Pengaman editorial**: Reviewer selalu dipaksa `shadow` (hanya rekomendasi QC) kecuali `ALLOW_REVIEWER_AI` disetel eksplisit — keputusan akhir tetap milik manusia.

## AI worker (peran) & model — 14 peran, 5 tahap

Setiap peran menyiapkan **draf untuk petugas tahapnya** — eksekusi lapangan dan unggahan tetap milik manusia. Tugas juga membawa metadata `stage` (tahap produksinya), dan dropdown peran di dashboard dikelompokkan per tahap.

| Tahap | Peran | Draf yang disiapkan AI | Model |
| --- | --- | --- | --- |
| **1 — Produksi** | Reporter | Naskah berita (judul + naskah) | `glm-4.6` |
| | Photographer | Shot list foto (6-10 bidangan + catatan teknis) | `glm-4.6` |
| | Videographer | Shot list video + durasi target | `glm-4.6` |
| | Audio | Kebutuhan peralatan & penempatan mikrofon | `glm-4.6` |
| | GraphicDesigner | Konsep desain, elemen visual, ukuran output | `glm-4.6` |
| **2 — Pasca Produksi** | EditorVideo | Outline editing (urutan segmen + b-roll) | `glm-4.6` |
| | EditorWebArticle | Naskah tersunting dari tugas sumber (wajib sumber ber-naskah) | `glm-4.6` |
| | EditorFoto | Urutan seleksi foto + panduan pemrosesan | `glm-4.6` |
| | StreamingOperator | Pengumuman siaran + ceklis teknis streaming | `glm-4.6` |
| | PodcastOperator | Judul + deskripsi episode podcast/YouTube | `glm-4.6` |
| **3 — Finalization** | EditorTemplateSosialMedia | Caption + hashtag dari brief/naskah | `glm-4.6` |
| **4 — Review** | Reviewer | Ceklis QC + rekomendasi atas tugas selesai | `glm-4.6` |
| **5 — Publikasi** | PublisherWeb | Metadata web (judul SEO, deskripsi, kata kunci) | `glm-4.6` |
| | PublisherSocialMedia | Caption publikasi + waktu unggah terbaik + hashtag | `glm-4.6` |

Penyedia AI lewat endpoint **OpenAI-compatible**: `zai` (Z.ai GLM, bawaan), `openai`, atau `custom` (Ollama, OpenRouter, dsb. via `AI_BASE_URL`). Tanpa `AI_API_KEY`, worker otomatis memakai penyedia `mock` — draf placeholder tanpa biaya, aman untuk mencoba alur.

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

# 4) (disarankan) kunci akses + kunci AI
npx wrangler secret put ACCESS_TOKEN   # kunci akses dashboard & API
npx wrangler secret put AI_API_KEY     # kunci penyedia AI (bila dipakai)
```

Login Cloudflare dibutuhkan sekali (`npx wrangler login`) — atau pakai `CLOUDFLARE_API_TOKEN`. Worker akan hidup di `https://flows-agent.<subdomain-anda>.workers.dev`.

Untuk pengembangan lokal: `npx wrangler dev` (jalankan `db:init:local` dulu) dan salin `.dev.vars.example` → `.dev.vars`.

### Konfigurasi

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `AI_PROVIDER` | ✔ (`vars`) | `mock` / `zai` / `openai` / `custom` |
| `AI_API_KEY` | bila bukan mock (`secret`) | Kunci penyedia AI |
| `AI_BASE_URL` | bila `custom` (`vars`) | Endpoint OpenAI-compatible |
| `AI_MODEL` | – (`vars`) | Override model global; kosong = default per peran |
| `ACCESS_TOKEN` | disarankan (`secret`) | Kunci akses API & dashboard; kosong = terbuka (dev lokal) |
| `ALLOW_REVIEWER_AI` | – | `true` = izinkan Reviewer menyelesaikan tugas |

## API

| Endpoint | Keterangan |
| --- | --- |
| `GET /` | Dashboard web |
| `GET /api/health` | Status worker (tanpa auth) |
| `GET /api/tasks` · `POST /api/tasks` | Daftar / buat tugas `{title, brief, role, mode, sourceTaskId?}` |
| `GET /api/tasks/:id` | Detail tugas |
| `PATCH /api/tasks/:id` | Ubah `{mode}` atau `{status}` (`pending` mengosongkan hasil) |
| `DELETE /api/tasks/:id` | Hapus tugas |
| `POST /api/tasks/:id/run` | Jalankan AI worker untuk tugas |

Contoh cepat:

```bash
BASE=https://flows-agent.contoh.workers.dev
TOKEN=kunci-akses-anda

curl -X POST "$BASE/api/tasks" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Sosialisasi SOP","brief":"Deskripsi kegiatan...","role":"Reporter","mode":"shadow"}'

curl -X POST "$BASE/api/tasks/<id>/run" -H "Authorization: Bearer $TOKEN"
```

Hasil selalu berprovenance:

```json
{
  "judul": "...", "naskah": "...",
  "aiGenerated": {
    "agent": "flows-agent", "agentVersion": "2.1.0", "role": "Reporter",
    "model": "glm-4.6", "provider": "zai", "mode": "shadow",
    "promptVersion": "v1", "generatedAt": "2026-12-14T09:00:00.000Z"
  }
}
```

## Pengujian

```bash
npm test        # 49 pengujian: 14 executor, mode & pengaman, provider, worker API (D1 palsu)
npm run live:check   # uji hidup terhadap BASE_URL nyata (lihat scripts/live-check.mjs)
```

Semua logika diuji di Node tanpa Cloudflare — `handleRequest` worker diekspor dan diuji dengan D1 palsu + penyedia mock.

## Keamanan

- Setel `ACCESS_TOKEN` sebelum worker dipakai publik — tanpa itu, dashboard & API terbuka siapa saja.
- Kunci AI dan token akses disimpan sebagai **secret** (`wrangler secret put`), bukan `vars` — tidak pernah terekspor ke klien.
- `.dev.vars` dan `.env` ada di `.gitignore` — jangan pernah commit kredensial.
- **Kunci/token yang pernah tertulis di chat/issue = anggap bocor; revoke segera.**
- Tanpa dependensi npm = permukaan serangan rantai pasokan nol.

## Struktur

```
├── src/
│   ├── worker.js        Router REST API + penyaji dashboard (Cloudflare Worker)
│   ├── dashboard.js     Antarmuka web (satu berkas, tanpa dependensi)
│   ├── tasks.js         Resolusi mode + pengaman Reviewer + alur eksekusi
│   ├── db.js            Akses D1 (tabel tasks)
│   ├── provenance.js    Tanda "dihasilkan AI" pada setiap hasil
│   ├── executors/       14 AI worker: 5 tahap Produksi → Pasca Produksi → Finalization → Review → Publikasi
│   └── providers/       OpenAI-compatible (zai/openai/custom) + mock
├── test/                49 pengujian node:test (termasuk D1 palsu)
├── scripts/live-check.mjs   Uji hidup terhadap deployment
├── schema.sql           Skema D1
└── wrangler.jsonc       Konfigurasi deploy
```

## Peta jalan

- [x] v2.0 — worker mandiri: dashboard + REST API + 4 AI worker + mode ai/shadow/human + provenance
- [x] v2.1 — 14 AI worker untuk seluruh 5 tahap produksi + metadata tahap pada tugas
- [ ] v2.2 — peran visi (analisis foto/video, model `glm-4.6v`)
- [ ] v2.3 — alur berantai otomatis (naskah → sunting → caption → publikasi)
- [ ] v2.4 — ekspor hasil & statistik mutu per peran

## Lisensi

[MIT](LICENSE) — © 2026 fajri-mkw
