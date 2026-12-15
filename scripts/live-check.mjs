#!/usr/bin/env node
/**
 * scripts/live-check.mjs — uji hidup Flows Agent v5 terhadap deployment nyata.
 *
 * Pemakaian:
 *   BASE_URL=https://flows-agent.subdomain.workers.dev \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run live:check
 *   # atau memakai token programatik:
 *   BASE_URL=... ACCESS_TOKEN=kunci-anda npm run live:check
 *
 * Menguji: health → login manajer (bila kredensial disetel) → profil 8 AI
 * worker + manajer → inisiasi proyek (jenis bahan) → unggah berkas bahan
 * (multipart) → unduh & verifikasi isi berkas → jalankan Tahap 1-5 →
 * verifikasi selesai & bahan jadi → tugas lepas → bersih-bersih.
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
  if ((health.data.roles || []).length !== 8) fail('jumlah peran AI bukan 8')

  // 2) Login manajer (bila kredensial disetel)
  if (PASSWORD) {
    const login = await api('POST', '/api/auth/login', {
      email: EMAIL || 'admin@flows.agent',
      password: PASSWORD,
    })
    if (login.status !== 200 || !COOKIE) {
      fail(`login gagal: HTTP ${login.status} ${JSON.stringify(login.data).slice(0, 120)}`)
    }
    console.log(`[live-check] login manajer OK (${EMAIL || 'admin@flows.agent'})`)
    const salah = await api('POST', '/api/auth/login', { email: EMAIL, password: 'salah' })
    if (salah.status !== 401) fail('password salah seharusnya 401')
  }

  // 3) Profil worker: 8 AI + manajer (manusia)
  const workers = await api('GET', '/api/workers')
  if (workers.status !== 200 || (workers.data.workers || []).length !== 8) {
    fail(`profil worker gagal: HTTP ${workers.status} (${(workers.data.workers || []).length} worker)`)
  }
  if (!workers.data.manajer || workers.data.manajer.jenis !== 'manusia') {
    fail('manajer (manusia) tidak tercantum di /api/workers')
  }
  console.log(`[live-check] 8 AI worker OK — manajer: ${workers.data.manajer.jenis}`)

  // 4) Inisiasi proyek: data kegiatan + jenis bahan
  const FORM = {
    title: 'Uji Hidup Produksi AI Worker',
    unit: 'Live Check',
    tempat: 'Server Produksi',
    waktu: '2026-12-15T08:00',
    picName: 'Live Check',
    picWhatsapp: '080000000000',
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Transkrip Teks', 'Video Short'],
    jenisBahan: 'audio',
  }
  const init = await api('POST', '/api/projects', FORM)
  if (init.status !== 201) {
    fail(`inisiasi gagal: HTTP ${init.status} ${JSON.stringify(init.data).slice(0, 160)}`)
  }
  const pid = init.data.project.id
  console.log(`[live-check] proyek diinisiasi: ${pid} (bahan utama: audio)`)

  // Tahap 1 tanpa bahan harus ditolak
  const tolak = await api('POST', `/api/projects/${pid}/run-stage`, { stage: 1 })
  if (tolak.status !== 400 || !/bahan/i.test(tolak.data.error || '')) {
    fail(`tahap 1 tanpa bahan seharusnya 400: HTTP ${tolak.status} ${JSON.stringify(tolak.data).slice(0, 120)}`)
  }
  console.log('[live-check] Tahap 1 tanpa bahan ditolak OK (gerbang bahan)')

  // 5) Manajer mengunggah bahan (multipart, isi lintas chunk > 48KB)
  const isi = new Uint8Array(60 * 1024)
  for (let i = 0; i < isi.length; i++) isi[i] = (i * 7) % 256
  const fd = new FormData()
  fd.append('jenis', 'audio')
  fd.append('keterangan', 'rekaman sambutan — uji hidup')
  fd.append('bahan', new File([isi], 'sambutan-pimpinan.mp3', { type: 'audio/mpeg' }))
  const up = await fetch(`${BASE}/api/projects/${pid}/materials/upload`, {
    method: 'POST',
    headers: headers(false),
    body: fd,
  })
  if (up.status !== 201) {
    fail(`unggah bahan gagal: HTTP ${up.status} ${(await up.text()).slice(0, 160)}`)
  }
  const upData = await up.json()
  const berkasId = upData.materials?.[0]?.fileId
  if (!berkasId) fail('bahan terunggah tanpa berkas tersimpan')
  console.log('[live-check] unggah berkas bahan OK (60KB, lintas chunk)')

  // 6) Unduh & verifikasi isi berkas identik (uji roundtrip chunk)
  const unduh = await fetch(`${BASE}/api/files/${berkasId}`, { headers: headers(false) })
  if (unduh.status !== 200) fail(`unduh berkas gagal: HTTP ${unduh.status}`)
  const balik = new Uint8Array(await unduh.arrayBuffer())
  if (balik.length !== isi.length) {
    fail(`panjang berkas balik ${balik.length}, bukan ${isi.length}`)
  }
  for (let i = 0; i < balik.length; i += 997) {
    if (balik[i] !== isi[i]) fail(`isi berkas berubah pada byte ${i}`)
  }
  console.log('[live-check] unduh berkas OK — isi identik (roundtrip chunk ✓)')

  // 7) Jalankan Tahap 1-5 berurutan
  for (let tahap = 1; tahap <= 5; tahap++) {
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
  const peranSelesai = Object.fromEntries(
    (detail.data.tasks || []).map((t) => [t.role, t.status])
  )
  const harus = ['KuratorBahan', 'Transkriptor', 'EditorKonten', 'Reviewer', 'Publisher']
  for (const r of harus) {
    if (peranSelesai[r] !== 'completed') fail(`${r} berstatus "${peranSelesai[r]}", bukan completed`)
  }
  if (peranSelesai.EditorFoto !== 'skipped' || peranSelesai.EditorVideo !== 'skipped') {
    fail('spesialis non-audio seharusnya ter-skip dengan alasan')
  }
  if (!(detail.data.materials || []).every((m) => m.status === 'jadi')) {
    fail('ada bahan yang belum menjadi produk jadi')
  }
  const pub = detail.data.tasks.find((t) => t.role === 'Publisher')
  if (!pub?.result?.metaJudul) fail('Publisher tanpa metadata publikasi')
  console.log('[live-check] rantai lengkap OK — kurator → transkriptor → editor konten → reviewer → publisher')

  // 8) Tugas lepas Transkriptor (brief sebagai bahan)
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

  // 9) Bersih-bersih
  const delTask = await api('DELETE', `/api/tasks/${created.data.task.id}`)
  const delProj = await api('DELETE', `/api/projects/${pid}`)
  if (delTask.status !== 200 || delProj.status !== 200) fail('bersih-bersih gagal')
  const cek = await fetch(`${BASE}/api/files/${berkasId}`, { headers: headers(false) })
  if (cek.status !== 404) fail(`berkas seharusnya terhapus (HTTP ${cek.status})`)

  // logout bila login
  if (PASSWORD) await api('POST', '/api/auth/logout')

  console.log('[live-check] LULUS: health → login → workers → inisiasi → unggah → unduh → 5 tahap → selesai → bersih')
}

run().catch((err) => fail(err?.stack || String(err)))
