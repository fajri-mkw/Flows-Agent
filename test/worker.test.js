import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleRequest } from '../src/worker.js'
import { testEnv } from './helpers.js'

const BASE = 'http://flows-agent.test'

function req(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  return new Request(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function json(res) {
  return { status: res.status, data: await res.json() }
}

test('worker: GET / menyajikan dashboard', async () => {
  const res = await handleRequest(req('GET', '/'), testEnv())
  assert.equal(res.status, 200)
  assert.match(res.headers.get('Content-Type'), /text\/html/)
  const html = await res.text()
  assert.match(html, /<title>Flows Agent/)
  assert.match(html, /viewport/)
})

test('worker: GET /api/health terbuka tanpa auth', async () => {
  const { status, data } = await json(await handleRequest(req('GET', '/api/health'), testEnv()))
  assert.equal(status, 200)
  assert.equal(data.ok, true)
  assert.equal(data.agent, 'flows-agent')
  assert.equal(data.roles.length, 8)
  assert.ok(data.roles.includes('KuratorBahan'))
  assert.ok(data.roles.includes('Transkriptor'))
  assert.ok(data.roles.includes('Publisher'))
  // pengelompokan per tahap — AI worker di setiap tahap
  assert.equal(data.roleGroups.length, 5)
  assert.deepEqual(data.roleGroups[0], { tahap: 1, nama: 'Inisiasi & Bahan', roles: ['KuratorBahan'] })
  assert.deepEqual(data.roleGroups[1], {
    tahap: 2, nama: 'Produksi',
    roles: ['Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis'],
  })
  assert.deepEqual(data.roleGroups[2], { tahap: 3, nama: 'Pasca Produksi', roles: ['EditorKonten'] })
  assert.deepEqual(data.roleGroups[3], { tahap: 4, nama: 'Review', roles: ['Reviewer'] })
  assert.deepEqual(data.roleGroups[4], { tahap: 5, nama: 'Publikasi', roles: ['Publisher'] })
})

test('worker: tugas membawa metadata tahap produksinya', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Transkrip wawancara dadakan',
    brief: 'Rekaman wawancara narasumber tunggal, durasi 8 menit.',
    role: 'Transkriptor',
    mode: 'ai',
  }), env))
  assert.equal(created.status, 201)
  assert.deepEqual(created.data.task.stage, { tahap: 2, nama: 'Produksi' })
  const id = created.data.task.id
  const run = await json(await handleRequest(req('POST', `/api/tasks/${id}/run`), env))
  assert.equal(run.data.task.status, 'completed')
  assert.deepEqual(run.data.task.stage, { tahap: 2, nama: 'Produksi' })
  assert.ok(run.data.task.result.transkrip.length >= 100)
  // detail juga membawa tahap
  const detail = await json(await handleRequest(req('GET', `/api/tasks/${id}`), env))
  assert.deepEqual(detail.data.task.stage, { tahap: 2, nama: 'Produksi' })
})

test('worker: siklus penuh — buat → daftar → jalankan ai → detail', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Sosialisasi SOP Kehumasan',
    brief: 'Sosialisasi prosedur standar layanan publik untuk seluruh unit.',
    role: 'Transkriptor',
    mode: 'ai',
  }), env))
  assert.equal(created.status, 201)
  const id = created.data.task.id
  assert.equal(created.data.task.status, 'pending')

  const list = await json(await handleRequest(req('GET', '/api/tasks'), env))
  assert.equal(list.data.tasks.length, 1)

  const run = await json(await handleRequest(req('POST', `/api/tasks/${id}/run`), env))
  assert.equal(run.status, 200)
  assert.equal(run.data.task.status, 'completed')
  assert.ok(run.data.task.result.transkrip.length >= 100)
  assert.equal(run.data.task.result.aiGenerated.agent, 'flows-agent')
  assert.equal(run.data.task.result.aiGenerated.mode, 'ai')

  const detail = await json(await handleRequest(req('GET', `/api/tasks/${id}`), env))
  assert.equal(detail.data.task.status, 'completed')
})

test('worker: mode shadow — tugas tetap pending dengan draf', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Bakti sosial tahunan', brief: 'Kegiatan bakti sosial unit kehumasan.',
    role: 'Transkriptor', mode: 'shadow',
  }), env))
  const id = created.data.task.id
  const run = await json(await handleRequest(req('POST', `/api/tasks/${id}/run`), env))
  assert.equal(run.data.task.status, 'pending')
  assert.equal(run.data.task.result.draft, true)
  assert.equal(run.data.task.result.aiGenerated.mode, 'shadow')
})

test('worker: mode human — AI tidak dijalankan', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Kover acara lapangan', brief: 'Fotografi langsung.',
    role: 'Transkriptor', mode: 'human',
  }), env))
  const id = created.data.task.id
  const run = await json(await handleRequest(req('POST', `/api/tasks/${id}/run`), env))
  assert.equal(run.status, 200)
  assert.match(run.data.skipped, /Mode human/)
  assert.equal(run.data.task.status, 'pending')
})

test('worker: pengaman Reviewer — mode ai dipaksa shadow', async () => {
  const env = testEnv()
  // tugas selesai sebagai konteks reviewer
  await handleRequest(req('POST', '/api/tasks', {
    title: 'Konteks', brief: 'Deskripsi konteks.', role: 'Transkriptor', mode: 'ai',
  }), env)
  const list = await json(await handleRequest(req('GET', '/api/tasks'), env))
  await handleRequest(req('POST', `/api/tasks/${list.data.tasks[0].id}/run`), env)

  const rev = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'QC hasil kerja', brief: 'Tinjau hasil.', role: 'Reviewer', mode: 'ai',
  }), env))
  const run = await json(await handleRequest(req('POST', `/api/tasks/${rev.data.task.id}/run`), env))
  assert.equal(run.data.task.status, 'pending', 'reviewer tidak boleh auto-complete')
  assert.equal(run.data.task.result.draft, true)
})

test('worker: validasi input', async () => {
  const env = testEnv()
  const badRole = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Judul sah', brief: '', role: 'Alien', mode: 'ai',
  }), env))
  assert.equal(badRole.status, 400)
  assert.match(badRole.data.error, /tidak dikenal/)

  const noTitle = await json(await handleRequest(req('POST', '/api/tasks', {
    brief: 'tanpa judul', role: 'Transkriptor',
  }), env))
  assert.equal(noTitle.status, 400)

  const badMode = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Judul sah', role: 'Transkriptor', mode: 'otomatis',
  }), env))
  assert.equal(badMode.status, 400)

  const badJson = await handleRequest(new Request(BASE + '/api/tasks', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{tidak valid',
  }), env)
  assert.equal(badJson.status, 400)
})

test('worker: reviewer tanpa produk produksi → skipped dengan alasan', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'QC hasil produksi',
    brief: 'Tinjau produk spesialis.',
    role: 'Reviewer',
    mode: 'ai',
  }), env))
  const run = await json(await handleRequest(req('POST', `/api/tasks/${created.data.task.id}/run`), env))
  assert.equal(run.status, 200)
  assert.match(run.data.skipped, /Belum ada produk produksi/)
})

test('worker: PATCH selesai manual menandai completedBy human', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Tugas manusia', brief: 'Dikerjakan manusia.', role: 'Transkriptor', mode: 'human',
  }), env))
  const id = created.data.task.id
  const done = await json(await handleRequest(req('PATCH', `/api/tasks/${id}`, {
    status: 'completed',
  }), env))
  assert.equal(done.data.task.status, 'completed')
  assert.equal(done.data.task.result.completedBy, 'human')
})

test('worker: PATCH reset pending mengosongkan hasil', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Coba reset', brief: 'Reset hasil.', role: 'Transkriptor', mode: 'ai',
  }), env))
  const id = created.data.task.id
  await handleRequest(req('POST', `/api/tasks/${id}/run`), env)
  const reset = await json(await handleRequest(req('PATCH', `/api/tasks/${id}`, {
    status: 'pending',
  }), env))
  assert.equal(reset.data.task.status, 'pending')
  assert.equal(reset.data.task.result, null)
})

test('worker: PATCH ubah mode saja', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Ganti mode', brief: 'Coba ganti mode.', role: 'Transkriptor', mode: 'human',
  }), env))
  const id = created.data.task.id
  const patched = await json(await handleRequest(req('PATCH', `/api/tasks/${id}`, {
    mode: 'ai',
  }), env))
  assert.equal(patched.data.task.mode, 'ai')
  assert.equal(patched.data.task.status, 'pending')
})

test('worker: DELETE menghapus tugas', async () => {
  const env = testEnv()
  const created = await json(await handleRequest(req('POST', '/api/tasks', {
    title: 'Akan dihapus', brief: 'Hapus saya.', role: 'Transkriptor',
  }), env))
  const id = created.data.task.id
  const del = await json(await handleRequest(req('DELETE', `/api/tasks/${id}`), env))
  assert.equal(del.status, 200)
  const detail = await json(await handleRequest(req('GET', `/api/tasks/${id}`), env))
  assert.equal(detail.status, 404)
})

test('worker: ACCESS_TOKEN mengunci API', async () => {
  const env = testEnv({ ACCESS_TOKEN: 'kunci-rahasia' })
  const noAuth = await json(await handleRequest(req('GET', '/api/tasks'), env))
  assert.equal(noAuth.status, 401)

  const wrong = await json(await handleRequest(req('GET', '/api/tasks', undefined, 'salah'), env))
  assert.equal(wrong.status, 401)

  const ok = await json(await handleRequest(req('GET', '/api/tasks', undefined, 'kunci-rahasia'), env))
  assert.equal(ok.status, 200)

  // health tetap terbuka
  const health = await json(await handleRequest(req('GET', '/api/health'), env))
  assert.equal(health.status, 200)

  // header alternatif X-Access-Token juga sah
  const alt = await handleRequest(new Request(BASE + '/api/tasks', {
    method: 'GET', headers: { 'X-Access-Token': 'kunci-rahasia' },
  }), env)
  assert.equal(alt.status, 200)
})

test('worker: endpoint tak dikenal → 404', async () => {
  const res = await handleRequest(req('GET', '/api/lain'), testEnv())
  assert.equal(res.status, 404)
})
