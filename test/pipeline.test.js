import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initiateProject,
  runStage,
  continueProject,
  projectDetail,
  normalizeAssignments,
  composeBrief,
} from '../src/pipeline.js'
import { UserError } from '../src/tasks.js'
import { createFakeD1, testEnv } from './helpers.js'
import { getProject } from '../src/db.js'

const FORM = {
  title: 'Rapat Kerja Tahunan',
  unit: 'Bagian Umum',
  tempat: 'Aula Utama',
  waktu: '2026-12-20T08:00',
  picName: 'Andi',
  picWhatsapp: '081234567890',
  jenisKegiatan: ['Peliputan', 'Pemberitaan'],
  kebutuhan: ['Text (article)', 'Foto'],
}

const ASSIGN_LENGKAP = {
  1: ['Reporter'],
  2: ['EditorWebArticle'],
  3: ['EditorTemplateSosialMedia'],
  4: ['Reviewer'],
  5: ['PublisherWeb'],
}

async function initDengan(env, assignments, form = {}) {
  const detail = await initiateProject(env.DB, { ...FORM, ...form, assignments })
  return detail
}

test('pipeline: validasi assignments — wajib petugas tiap tahap (sekuensial)', () => {
  assert.throws(
    () => normalizeAssignments({ 1: ['Reporter'], 2: ['EditorWebArticle'], 3: ['Reviewer'], 4: ['Reviewer'], 5: [] }, false),
    /Wajib memilih petugas/
  )
  // fast track: hanya tahap 5 yang dibutuhkan, tahap 1-4 dikosongkan
  const ft = normalizeAssignments({ 1: ['Reporter'], 5: ['PublisherWeb'] }, true)
  assert.deepEqual(ft[1], [])
  assert.deepEqual(ft[5], ['PublisherWeb'])
  assert.throws(() => normalizeAssignments({ 1: ['Reporter'] }, true), /Fast Track/)
  // peran tak dikenal disaring
  const hasil = normalizeAssignments(
    { 1: ['Reporter', 'Hantu'], 2: ['EditorWebArticle'], 3: ['Reviewer'], 4: ['Reviewer'], 5: ['PublisherWeb'] },
    false
  )
  assert.deepEqual(hasil[1], ['Reporter'])
})

test('pipeline: brief tugas dirakit dari data proyek', () => {
  const brief = composeBrief({
    ...FORM,
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Foto'],
  })
  assert.match(brief, /Rapat Kerja Tahunan/)
  assert.match(brief, /Unit pemohon: Bagian Umum/)
  assert.match(brief, /PIC: Andi \(081234567890\)/)
  assert.match(brief, /Jenis kegiatan: Peliputan/)
})

test('pipeline: inisiasi membuat proyek + tugas per tahap', async () => {
  const env = testEnv()
  const detail = await initDengan(env, ASSIGN_LENGKAP)
  assert.equal(detail.project.status, 'berjalan')
  assert.equal(detail.tasks.length, 5)
  assert.deepEqual(detail.tasks[0].stage, { tahap: 1, nama: 'Produksi' })
  assert.match(detail.tasks[0].brief, /Rapat Kerja Tahunan/)
  // progres awal: semua pending di tahap masing-masing
  assert.equal(detail.progres.filter((p) => p.pending > 0).length, 5)
})

test('pipeline: tahap tidak bisa lompat urutan', async () => {
  const env = testEnv()
  const detail = await initDengan(env, ASSIGN_LENGKAP)
  await assert.rejects(
    () => runStage(env.DB, env, detail.project.id, 2),
    /Tahap 1 .* belum selesai/
  )
})

test('pipeline: alur penuh sekuensial — setiap tahap selesai, sumber mengalir', async () => {
  const env = testEnv()
  const detail = await initDengan(env, ASSIGN_LENGKAP)
  const id = detail.project.id

  const t1 = await runStage(env.DB, env, id, 1)
  assert.equal(t1.tasks.find((t) => t.role === 'Reporter').status, 'completed')

  const t2 = await runStage(env.DB, env, id, 2)
  const editor = t2.tasks.find((t) => t.role === 'EditorWebArticle')
  assert.equal(editor.status, 'completed')
  // editor memakai naskah Reporter dari proyek yang sama (sumber otomatis)
  assert.ok(editor.result.naskah.length >= 150)

  const t3 = await runStage(env.DB, env, id, 3)
  assert.equal(t3.tasks.find((t) => t.role === 'EditorTemplateSosialMedia').status, 'completed')

  // Tahap 4: reviewer setuju (mock) → pra-disetujui admin, lanjut otomatis
  const t4 = await runStage(env.DB, env, id, 4)
  const reviewer = t4.tasks.find((t) => t.role === 'Reviewer')
  assert.equal(reviewer.status, 'completed')
  assert.equal(reviewer.result.completedBy, 'admin')
  assert.equal(reviewer.result.qc.rekomendasi, 'setuju')

  const t5 = await runStage(env.DB, env, id, 5)
  const pub = t5.tasks.find((t) => t.role === 'PublisherWeb')
  assert.equal(pub.status, 'completed')
  assert.ok(pub.result.metaJudul.length >= 5)

  const akhir = await getProject(env.DB, id)
  assert.equal(akhir.status, 'selesai')
  assert.equal(akhir.currentStage, 5)
})

test('pipeline: editor tanpa sumber naskah → dilewati dengan alasan, alur lanjut', async () => {
  const env = testEnv()
  const detail = await initDengan(env, {
    1: ['Photographer'],                       // tidak menghasilkan naskah
    2: ['EditorWebArticle'],                   // butuh naskah → skip
    3: ['EditorTemplateSosialMedia'],
    4: ['Reviewer'],
    5: ['PublisherSocialMedia'],
  })
  const id = detail.project.id
  await runStage(env.DB, env, id, 1)
  const t2 = await runStage(env.DB, env, id, 2)
  const editor = t2.tasks.find((t) => t.role === 'EditorWebArticle')
  assert.equal(editor.status, 'skipped')
  assert.match(editor.result.skippedReason, /naskah/i)

  await runStage(env.DB, env, id, 3)
  await runStage(env.DB, env, id, 4)
  await runStage(env.DB, env, id, 5)
  const akhir = await getProject(env.DB, id)
  assert.equal(akhir.status, 'selesai')
})

test('pipeline: QC revisi → menunggu-tinjauan → continue menyelesaikan', async () => {
  const env = testEnv()
  const detail = await initDengan(env, ASSIGN_LENGKAP)
  const id = detail.project.id
  await runStage(env.DB, env, id, 1)
  await runStage(env.DB, env, id, 2)
  await runStage(env.DB, env, id, 3)
  await runStage(env.DB, env, id, 4)

  // simulasikan reviewer merekomendasikan revisi: set status proyek manual
  const { updateProject } = await import('../src/db.js')
  const reviewerTask = (await projectDetail(env.DB, id)).tasks.find((t) => t.role === 'Reviewer')
  // reviewer sudah 'completed' (setuju via mock) — pakai jalur continueProject
  // dengan proyek yang dipaksa menunggu-tinjauan:
  await updateProject(env.DB, id, { status: 'menunggu-tinjauan' })

  const lanjut = await continueProject(env.DB, env, id)
  assert.equal(lanjut.project.status, 'selesai')
  // tahap 5 dijalankan continue
  const pub = lanjut.tasks.find((t) => t.role === 'PublisherWeb')
  assert.equal(pub.status, 'completed')
  assert.equal(reviewerTask.result.qc.rekomendasi, 'setuju')

  // continueProject hanya untuk status menunggu-tinjauan
  await assert.rejects(() => continueProject(env.DB, env, id), /tidak menunggu/)
})

test('pipeline: fast track — hanya tahap publikasi', async () => {
  const env = testEnv()
  const detail = await initDengan(env, { 5: ['PublisherSocialMedia'] }, { fastTrack: true })
  assert.equal(detail.tasks.length, 1)
  assert.equal(detail.tasks[0].role, 'PublisherSocialMedia')

  const t5 = await runStage(env.DB, env, detail.project.id, 5)
  assert.equal(t5.tasks[0].status, 'completed')
  assert.equal((await getProject(env.DB, detail.project.id)).status, 'selesai')
})

test('pipeline: hapus proyek menghapus tugasnya', async () => {
  const env = testEnv()
  const detail = await initDengan(env, ASSIGN_LENGKAP)
  const { deleteProject, listTasks } = await import('../src/db.js')
  await deleteProject(env.DB, detail.project.id)
  assert.equal((await listTasks(env.DB)).length, 0)
})

test('pipeline: data proyek tidak valid ditolak', async () => {
  const env = testEnv()
  await assert.rejects(() => initDengan(env, ASSIGN_LENGKAP, { title: 'ab' }), /Judul/)
  await assert.rejects(() => initDengan(env, ASSIGN_LENGKAP, { unit: '' }), /Unit pemohon/)
  await assert.rejects(() => initDengan(env, ASSIGN_LENGKAP, { picWhatsapp: '' }), /WhatsApp/)
})

test('API projects: inisiasi + jalankan tahap via HTTP', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const req = (method, path, body) =>
    new Request('http://x.test' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  const buat = await handleRequest(
    req('POST', '/api/projects', { ...FORM, assignments: ASSIGN_LENGKAP }),
    env
  )
  assert.equal(buat.status, 201)
  const { project } = await buat.json()

  const daftar = await handleRequest(req('GET', '/api/projects'), env)
  const list = (await daftar.json()).projects
  assert.equal(list.length, 1)
  assert.equal(list[0].totalTugas, 5)

  const tahap1 = await handleRequest(
    req('POST', `/api/projects/${project.id}/run-stage`, { stage: 1 }),
    env
  )
  assert.equal(tahap1.status, 200)
  const d1 = await tahap1.json()
  assert.equal(d1.project.currentStage, 1)

  const detail = await handleRequest(req('GET', `/api/projects/${project.id}`), env)
  assert.equal((await detail.json()).tasks.length, 5)

  const hapus = await handleRequest(req('DELETE', `/api/projects/${project.id}`), env)
  assert.equal(hapus.status, 200)
  const kosong = await handleRequest(req('GET', '/api/projects'), env)
  assert.equal((await kosong.json()).projects.length, 0)
})

test('API workers: 14 profil AI + pembagian AI vs manusia per tahap', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const res = await handleRequest(new Request('http://x.test/api/workers'), env)
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.admin.jenis, 'manusia')
  assert.ok(data.admin.tugas.length >= 10, 'admin tanpa uraian tugas')
  assert.equal(data.workers.length, 14)
  for (const w of data.workers) {
    assert.ok(w.fungsi.length >= 10, w.role + ' tanpa fungsi')
    assert.ok(w.kemampuan.length >= 2, w.role + ' kurang kemampuan')
    assert.ok(w.manusia && w.manusia.length >= 10, w.role + ' tanpa tugas yang tetap manusia')
    assert.ok(w.statistik && typeof w.statistik.total === 'number')
    assert.ok([1, 2, 3, 4, 5].includes(w.tahap))
  }
  // pembagian per tahap: 5 tahap, tiap tahap punya daftar AI + tugas manusia
  assert.equal(data.tahapan.length, 5)
  const jumlahAI = data.tahapan.reduce((n, t) => n + t.ai.length, 0)
  assert.equal(jumlahAI, 14)
  for (const t of data.tahapan) {
    for (const bagi of t.ai) {
      assert.ok(bagi.tugasAI && bagi.tugasManusia, bagi.role + ' kurang pembagian AI/manusia')
    }
  }
})
