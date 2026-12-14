#!/usr/bin/env node
/**
 * scripts/live-check.mjs — uji hidup Flows Agent v3 terhadap deployment nyata.
 *
 * Pemakaian:
 *   BASE_URL=https://flows-agent.subdomain.workers.dev \
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run live:check
 *   # atau memakai token programatik:
 *   BASE_URL=... ACCESS_TOKEN=kunci-anda npm run live:check
 *
 * Menguji: health → login admin (bila kredensial disetel) → profil worker →
 * inisiasi proyek 5 tahap → jalankan tahap 1-5 → verifikasi selesai →
 * tugas lepas Reporter → bersih-bersih.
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
  if ((health.data.roles || []).length !== 14) fail('jumlah peran bukan 14')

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

  // 3) Profil AI worker
  const workers = await api('GET', '/api/workers')
  if (workers.status !== 200 || (workers.data.workers || []).length !== 14) {
    fail(`profil worker gagal: HTTP ${workers.status} (${(workers.data.workers || []).length} worker)`)
  }
  console.log(`[live-check] 14 AI worker OK — admin: ${workers.data.admin?.jenis}`)

  // 4) Inisiasi proyek 5 tahap
  const FORM = {
    title: 'Uji Hidup Pipeline Produksi',
    unit: 'Live Check',
    tempat: 'Server Produksi',
    waktu: '2026-12-14T08:00',
    picName: 'Live Check',
    picWhatsapp: '080000000000',
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Text (article)', 'Publish Web'],
    assignments: {
      1: ['Reporter'],
      2: ['EditorWebArticle'],
      3: ['EditorTemplateSosialMedia'],
      4: ['Reviewer'],
      5: ['PublisherWeb'],
    },
  }
  const init = await api('POST', '/api/projects', FORM)
  if (init.status !== 201) {
    fail(`inisiasi gagal: HTTP ${init.status} ${JSON.stringify(init.data).slice(0, 160)}`)
  }
  const pid = init.data.project.id
  console.log(`[live-check] proyek diinisiasi: ${pid}`)

  // 5) Jalankan tahap 1-5 berurutan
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
  const belum = (detail.data.tasks || []).filter((t) => t.status !== 'completed')
  if (belum.length) {
    fail(`tugas belum selesai: ${belum.map((t) => t.role + ':' + t.status).join(', ')}`)
  }
  const pub = detail.data.tasks.find((t) => t.role === 'PublisherWeb')
  if (!pub?.result?.metaJudul) fail('PublisherWeb tanpa metadata')
  console.log('[live-check] pipeline penuh OK — 5 tahap selesai, sumber mengalir antar worker')

  // 6) Tugas lepas Reporter
  const created = await api('POST', '/api/tasks', {
    title: 'Uji hidup tugas lepas',
    brief: 'Percobaan otomatis: kegiatan verifikasi papan tugas AI worker.',
    role: 'Reporter',
    mode: 'ai',
  })
  if (created.status !== 201) fail(`buat tugas gagal: HTTP ${created.status}`)
  const runRes = await api('POST', `/api/tasks/${created.data.task.id}/run`)
  if (runRes.data.task?.status !== 'completed' || !runRes.data.task.result?.aiGenerated) {
    fail('tugas lepas tidak selesai berprovenance')
  }
  console.log(`[live-check] tugas lepas OK — selesai oleh AI (${runRes.data.task.result.aiGenerated.model})`)

  // 7) Bersih-bersih
  const delTask = await api('DELETE', `/api/tasks/${created.data.task.id}`)
  const delProj = await api('DELETE', `/api/projects/${pid}`)
  if (delTask.status !== 200 || delProj.status !== 200) fail('bersih-bersih gagal')

  // logout bila login
  if (PASSWORD) await api('POST', '/api/auth/logout')

  console.log('[live-check] LULUS: health → login → workers → inisiasi → 5 tahap → selesai → bersih')
}

run().catch((err) => fail(err?.stack || String(err)))
