#!/usr/bin/env node
/**
 * scripts/live-check.mjs — uji hidup Flows Agent terhadap deployment nyata.
 *
 * Pemakaian:
 *   BASE_URL=https://flows-agent.subdomain.workers.dev \
 *   ACCESS_TOKEN=kunci-anda npm run live:check
 *
 * Menguji: health → buat tugas Reporter (mode ai) → jalankan → verifikasi
 * status completed + provenance → bersih-bersih (hapus tugas).
 */

const BASE = (process.env.BASE_URL || '').replace(/\/+$/, '')
const TOKEN = process.env.ACCESS_TOKEN || ''

function headers(json = true) {
  const h = {}
  if (TOKEN) h['Authorization'] = `Bearer ${TOKEN}`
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
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

if (!BASE) fail('Setel BASE_URL (dan ACCESS_TOKEN bila dipakai) sebelum menjalankan.')

const run = async () => {
  console.log(`[live-check] target: ${BASE}`)

  // 1) Health
  const health = await api('GET', '/api/health')
  if (health.status !== 200 || !health.data.ok) {
    fail(`health tidak sehat: HTTP ${health.status} ${JSON.stringify(health.data).slice(0, 120)}`)
  }
  console.log(`[live-check] health OK — penyedia: ${health.data.provider}, versi ${health.data.version}`)

  // 2) Buat tugas Reporter mode ai
  const created = await api('POST', '/api/tasks', {
    title: 'Uji hidup Flows Agent',
    brief:
      'Percobaan otomatis: kegiatan verifikasi papan tugas AI worker. ' +
      'Naskah pendek boleh untuk keperluan uji.',
    role: 'Reporter',
    mode: 'ai',
  })
  if (created.status !== 201) fail(`buat tugas gagal: HTTP ${created.status} ${JSON.stringify(created.data).slice(0, 160)}`)
  const id = created.data.task.id
  console.log(`[live-check] tugas dibuat: ${id}`)

  // 3) Jalankan
  const runRes = await api('POST', `/api/tasks/${id}/run`)
  if (runRes.status !== 200) fail(`jalankan gagal: HTTP ${runRes.status} ${JSON.stringify(runRes.data).slice(0, 160)}`)
  const task = runRes.data.task
  if (runRes.data.skipped) {
    console.log(`[live-check] SKIP: ${runRes.data.skipped}`)
  }
  if (task.status !== 'completed') {
    fail(`status "${task.status}", bukan completed (provider mock tetap harus completed pada mode ai)`)
  }
  if (!task.result?.aiGenerated || task.result.aiGenerated.agent !== 'flows-agent') {
    fail('hasil tanpa provenance aiGenerated')
  }
  console.log(`[live-check] tugas selesai oleh AI: ${task.result.aiGenerated.model} (${task.result.aiGenerated.provider})`)

  // 4) Hapus (bersih-bersih)
  const del = await api('DELETE', `/api/tasks/${id}`)
  if (del.status !== 200) fail(`hapus gagal: HTTP ${del.status}`)
  console.log('[live-check] LULUS: health → buat → jalankan AI → completed + provenance → hapus')
}

run().catch((err) => fail(err?.stack || String(err)))
