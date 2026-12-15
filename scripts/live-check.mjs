#!/usr/bin/env node
/**
 * scripts/live-check.mjs — uji hidup Flows Agent v4 terhadap deployment nyata.
 *
 * Pemakaian:
 *   BASE_URL=https://flows-agent.subdomain.workers.dev \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run live:check
 *   # atau memakai token programatik:
 *   BASE_URL=... ACCESS_TOKEN=kunci-anda npm run live:check
 *
 * Menguji: health → login admin (bila kredensial disetel) → profil worker
 * (5 AI spesialis + petugas lapangan) → inisiasi proyek → daftar bahan
 * mentah → jalankan Tahap 1-4 → verifikasi selesai & bahan jadi →
 * tugas lepas Transkriptor → bersih-bersih.
 */

const BASE = (process.env.BASE_URL || '').replace(/\/+$/, '')
const TOKEN = process.env.ACCESS_TOKEN || ''
const EMAIL = process.env.ADMIN_EMAIL || ''
const PASSWORD = process.env.ADMIN_PASSWORD || ''

let COOKIE = ''

function headers(json = true) {
  const h = {}
  if (TOKEN) h['Authorization'] = `Bearer ${TOKEN}`
  if (COOKIE) h['Cookie'] = COOKIE
  if (json) h['Content-Type'] = 'application/json'
  return h
}

function fail(msg) {
  console.error(`[live-check] GAGAL: ${msg}`)
  process.exit(1)
}

async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  })
  const setCookie = res.headers.get('Set-Cookie')
  if (setCookie && setCookie.includes('fa_session=')) {
    COOKIE = setCookie.split(';')[0]
  }
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

if (!BASE) fail('Setel BASE_URL (dan kredensial/token) sebelum menjalankan.')

const run = async () => {
  console.log(`[live-check] target: ${BASE}`)

  // 1) Health
  const health = await api('GET', '/api/health')
  if (health.status !== 200 || !health.data.ok) {
    fail(`health tidak sehat: HTTP ${health.status} ${JSON.stringify(health.data).slice(0, 120)}`)
  }
  console.log(
    `[live-check] health OK — penyedia: ${health.data.provider}, versi ${health.data.version}` +
      (health.data.loginRequired ? ', login diperlukan' : ', mode terbuka')
  )
  if ((health.data.roles || []).length !== 5) fail('jumlah peran AI bukan 5')

  // 2) Login admin (bila kredensial disetel)
  if (PASSWORD) {
    const login = await api('POST', '/api/auth/login', {
      email: EMAIL || 'admin@flows.agent',
      password: PASSWORD,
    })
    if (login.status !== 200 || !COOKIE) {
      fail(`login gagal: HTTP ${login.status} ${JSON.stringify(login.data).slice(0, 120)}`)
    }
    console.log(`[live-check] login admin OK (${EMAIL || 'admin@flows.agent'})`)
    const salah = await api('POST', '/api/auth/login', { email: EMAIL, password: 'salah' })
    if (salah.status !== 401) fail('password salah seharusnya 401')
  }

  // 3) Profil worker: 5 AI spesialis + petugas lapangan (manusia)
  const workers = await api('GET', '/api/workers')
  if (workers.status !== 200 || (workers.data.workers || []).length !== 5) {
    fail(`profil worker gagal: HTTP ${workers.status} (${(workers.data.workers || []).length} worker)`)
  }
  if (!workers.data.lapangan || workers.data.lapangan.jenis !== 'manusia') {
    fail('petugas lapangan (manusia) tidak tercantum di /api/workers')
  }
  console.log(`[live-check] 5 AI spesialis OK — petugas lapangan: ${workers.data.lapangan.jenis}`)

  // 4) Inisiasi proyek (data kegiatan saja — petugas otomatis per spesialisasi)
  const FORM = {
    title: 'Uji Hidup Produksi Spesialis',
    unit: 'Live Check',
    tempat: 'Server Produksi',
    waktu: '2026-12-15T08:00',
    picName: 'Live Check',
    picWhatsapp: '080000000000',
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Transkrip Teks', 'Foto Siap Publish', 'Video Short', 'Flayer'],
  }
  const init = await api('POST', '/api/projects', FORM)
  if (init.status !== 201) {
    fail(`inisiasi gagal: HTTP ${init.status} ${JSON.stringify(init.data).slice(0, 160)}`)
  }
  const pid = init.data.project.id
  console.log(`[live-check] proyek diinisiasi: ${pid}`)

  // Tahap 1 tanpa bahan harus ditolak
  const tolak = await api('POST', `/api/projects/${pid}/run-stage`, { stage: 1 })
  if (tolak.status !== 400 || !/bahan/i.test(tolak.data.error || '')) {
    fail(`tahap 1 tanpa bahan seharusnya 400: HTTP ${tolak.status} ${JSON.stringify(tolak.data).slice(0, 120)}`)
  }
  console.log('[live-check] Tahap 1 tanpa bahan ditolak OK (gerbang manusia)')

  // 5) Daftarkan bahan mentah dari petugas lapangan (audio + foto + video + desain)
  const BAHAN = [
    { jenis: 'audio', namaFile: 'sambutan-pimpinan.mp3', petugasLapangan: 'Budi', keterangan: 'durasi 12 menit' },
    { jenis: 'foto', namaFile: 'IMG_0001.jpg', petugasLapangan: 'Sari' },
    { jenis: 'video', namaFile: 'take-01.mp4', petugasLapangan: 'Dodi' },
    { jenis: 'desain', namaFile: 'bahan-flayer.zip', petugasLapangan: 'Rina' },
  ]
  for (const b of BAHAN) {
    const daftar = await api('POST', `/api/projects/${pid}/materials`, b)
    if (daftar.status !== 201) {
      fail(`daftar bahan ${b.jenis} gagal: HTTP ${daftar.status} ${JSON.stringify(daftar.data).slice(0, 120)}`)
    }
  }
  const bahanRes = await api('GET', '/api/materials')
  const milik = (bahanRes.data.materials || []).filter((m) => m.projectId === pid)
  if (milik.length !== 4) fail(`bahan terdaftar ${milik.length}, bukan 4`)
  console.log('[live-check] 4 bahan mentah dari petugas lapangan terdaftar OK')

  // 6) Jalankan Tahap 1-4 berurutan
  for (let tahap = 1; tahap <= 4; tahap++) {
    const st = await api('POST', `/api/projects/${pid}/run-stage`, { stage: tahap })
    if (st.status !== 200) {
      fail(`tahap ${tahap} gagal: HTTP ${st.status} ${JSON.stringify(st.data).slice(0, 160)}`)
    }
    console.log(`[live-check] Tahap ${tahap} OK — status proyek: ${st.data.project.status}`)
  }
  const detail = await api('GET', `/api/projects/${pid}`)
  if (detail.data.project.status !== 'selesai') {
    fail(`status akhir "${detail.data.project.status}", bukan selesai`)
  }
  const belum = (detail.data.tasks || []).filter((t) => t.status === 'skipped')
  if (belum.length) {
    fail(`ada tugas ter-skip padahal semua bahan tersedia: ${belum.map((t) => t.role).join(', ')}`)
  }
  const jadi = (detail.data.materials || []).filter((m) => m.status === 'jadi')
  if (jadi.length !== 4) {
    fail(`bahan jadi ${jadi.length}, bukan 4 — produk spesialis tidak tuntas`)
  }
  const transkrip = detail.data.tasks.find((t) => t.role === 'Transkriptor')
  if (!transkrip?.result?.transkrip) fail('Transkriptor tanpa transkrip')
  console.log('[live-check] alur penuh OK — 4 bahan → produk 4 spesialis → QC → selesai')

  // 7) Tugas lepas Transkriptor (brief sebagai bahan)
  const created = await api('POST', '/api/tasks', {
    title: 'Uji hidup tugas lepas',
    brief: 'Percobaan otomatis: rekaman wawancara narasumber tunggal durasi 8 menit.',
    role: 'Transkriptor',
    mode: 'ai',
  })
  if (created.status !== 201) fail(`buat tugas gagal: HTTP ${created.status}`)
  const runRes = await api('POST', `/api/tasks/${created.data.task.id}/run`)
  if (runRes.data.task?.status !== 'completed' || !runRes.data.task.result?.aiGenerated) {
    fail('tugas lepas tidak selesai berprovenance')
  }
  console.log(`[live-check] tugas lepas OK — selesai oleh AI (${runRes.data.task.result.aiGenerated.model})`)

  // 8) Bersih-bersih
  const delTask = await api('DELETE', `/api/tasks/${created.data.task.id}`)
  const delProj = await api('DELETE', `/api/projects/${pid}`)
  if (delTask.status !== 200 || delProj.status !== 200) fail('bersih-bersih gagal')

  // logout bila login
  if (PASSWORD) await api('POST', '/api/auth/logout')

  console.log('[live-check] LULUS: health → login → workers → inisiasi → bahan → 4 tahap → selesai → bersih')
}

run().catch((err) => fail(err?.stack || String(err)))
