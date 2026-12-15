import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initiateProject,
  registerMaterial,
  runStage,
  continueProject,
  projectDetail,
  composeBrief,
} from '../src/pipeline.js'
import { UserError } from '../src/tasks.js'
import { testEnv } from './helpers.js'
import { getProject } from '../src/db.js'

const FORM = {
  title: 'Rapat Kerja Tahunan',
  unit: 'Bagian Umum',
  tempat: 'Aula Utama',
  waktu: '2026-12-20T08:00',
  picName: 'Andi',
  picWhatsapp: '081234567890',
  jenisKegiatan: ['Peliputan', 'Pemberitaan'],
  kebutuhan: ['Transkrip Teks', 'Foto Siap Publish'],
}

async function initProyek(env, form = {}) {
  return initiateProject(env.DB, { ...FORM, ...form })
}

async function daftarBahan(db, projectId, daftar) {
  for (const b of daftar) {
    await registerMaterial(db, projectId, b)
  }
}

test('pipeline: brief tugas dirakit dari data proyek', () => {
  const brief = composeBrief({
    ...FORM,
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Foto Siap Publish'],
  })
  assert.match(brief, /Rapat Kerja Tahunan/)
  assert.match(brief, /Unit pemohon: Bagian Umum/)
  assert.match(brief, /PIC: Andi \(081234567890\)/)
  assert.match(brief, /Jenis kegiatan: Peliputan/)
})

test('pipeline: inisiasi membuat proyek + tugas untuk 4 spesialis + Reviewer', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  assert.equal(detail.project.status, 'berjalan')
  assert.equal(detail.project.currentStage, 0)
  assert.equal(detail.tasks.length, 5)
  const tahap2 = detail.tasks.filter((t) => t.stage.tahap === 2)
  assert.deepEqual(tahap2.map((t) => t.role), ['Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis'])
  assert.equal(detail.tasks.filter((t) => t.role === 'Reviewer')[0].stage.tahap, 3)
  assert.match(detail.tasks[0].brief, /Rapat Kerja Tahunan/)
  assert.equal(detail.materials.length, 0)
})

test('pipeline: Tahap 1 tanpa bahan mentah ditolak dengan pesan jelas', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  await assert.rejects(
    () => runStage(env.DB, env, detail.project.id, 1),
    /belum ada bahan mentah|belum menyerahkan bahan/i
  )
})

test('pipeline: tahap tidak bisa lompat urutan', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  await assert.rejects(
    () => runStage(env.DB, env, detail.project.id, 2),
    /Tahap 1 .* belum selesai/
  )
})

test('pipeline: validasi pendaftaran bahan mentah', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id
  await assert.rejects(
    () => registerMaterial(env.DB, id, { jenis: 'lukisan', namaFile: 'x', petugasLapangan: 'Budi' }),
    /Jenis bahan/
  )
  await assert.rejects(
    () => registerMaterial(env.DB, id, { jenis: 'audio', namaFile: '', petugasLapangan: 'Budi' }),
    /Nama file/
  )
  await assert.rejects(
    () => registerMaterial(env.DB, id, { jenis: 'audio', namaFile: 'a.mp3', petugasLapangan: '' }),
    /petugas lapangan/i
  )
  await assert.rejects(
    () => registerMaterial(env.DB, 'proyek-hantu', { jenis: 'audio', namaFile: 'a.mp3', petugasLapangan: 'Budi' }),
    /Proyek tidak ditemukan/
  )
})

test('pipeline: alur penuh — bahan petugas lapangan → produk AI → QC → publikasi', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id

  // Tahap 1 (manusia): petugas lapangan menyerahkan audio + foto (video & desain tidak ada)
  await daftarBahan(env.DB, id, [
    { jenis: 'audio', namaFile: 'sambutan-pimpinan.mp3', petugasLapangan: 'Budi', keterangan: 'durasi 12 menit' },
    { jenis: 'foto', namaFile: 'IMG_0001.jpg', petugasLapangan: 'Sari' },
  ])

  const t1 = await runStage(env.DB, env, id, 1)
  assert.equal(t1.project.currentStage, 1)
  assert.ok(t1.materials.every((m) => m.status === 'diproses'))
  assert.equal(t1.progres[0].total, 2, 'progres tahap 1 = jumlah bahan')

  // Tahap 2 (AI): spesialis audio & foto menuntaskan produk; video & desain dilewati
  const t2 = await runStage(env.DB, env, id, 2)
  const byRole = Object.fromEntries(t2.tasks.map((t) => [t.role, t]))
  assert.equal(byRole.Transkriptor.status, 'completed')
  assert.ok(byRole.Transkriptor.result.transkrip.length >= 100)
  assert.equal(byRole.EditorFoto.status, 'completed')
  assert.ok(byRole.EditorFoto.result.template.length >= 10)
  assert.equal(byRole.EditorVideo.status, 'skipped')
  assert.match(byRole.EditorVideo.result.skippedReason, /bahan video/i)
  assert.equal(byRole.DesainerGrafis.status, 'skipped')
  assert.match(byRole.DesainerGrafis.result.skippedReason, /bahan desain/i)
  // bahan audio & foto menjadi produk jadi
  const bahanJadi = t2.materials.filter((m) => m.status === 'jadi').map((m) => m.jenis)
  assert.deepEqual(bahanJadi.sort(), ['audio', 'foto'])

  // Tahap 3 (review): reviewer setuju (mock) → pra-disetujui admin
  const t3 = await runStage(env.DB, env, id, 3)
  const reviewer = t3.tasks.find((t) => t.role === 'Reviewer')
  assert.equal(reviewer.status, 'completed')
  assert.equal(reviewer.result.completedBy, 'admin')
  assert.equal(reviewer.result.qc.rekomendasi, 'setuju')

  // Tahap 4 (publikasi manusia): admin menegaskan produk siap diunggah
  const t4 = await runStage(env.DB, env, id, 4)
  assert.equal(t4.project.status, 'selesai')
  assert.equal(t4.project.currentStage, 4)

  // bahan sudah jadi tidak bisa ditambah setelah proyek selesai
  await assert.rejects(
    () => registerMaterial(env.DB, id, { jenis: 'audio', namaFile: 'tambahan.mp3', petugasLapangan: 'Budi' }),
    /berjalan/
  )
})

test('pipeline: QC revisi → menunggu-tinjauan → continue menutup publikasi', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id
  await daftarBahan(env.DB, id, [
    { jenis: 'audio', namaFile: 'wawancara.mp3', petugasLapangan: 'Budi' },
  ])
  await runStage(env.DB, env, id, 1)
  await runStage(env.DB, env, id, 2)

  // simulasikan reviewer merekomendasikan revisi: draf pending + proyek menunggu keputusan
  const { updateProject, updateTask } = await import('../src/db.js')
  const reviewer = (await projectDetail(env.DB, id)).tasks.find((t) => t.role === 'Reviewer')
  await updateTask(env.DB, reviewer.id, {
    status: 'pending',
    result: {
      qc: {
        checklist: [{ item: 'Kelengkapan produk', lulus: false, catatan: 'kurang' }],
        skor: 60, rekomendasi: 'revisi', alasan: 'produk perlu dilengkapi',
      },
      draft: true,
    },
  })
  await updateProject(env.DB, id, { status: 'menunggu-tinjauan' })

  // tahap lain terblokir selama menunggu keputusan
  await assert.rejects(
    () => runStage(env.DB, env, id, 2),
    /menunggu keputusan admin/
  )

  const lanjut = await continueProject(env.DB, env, id)
  assert.equal(lanjut.project.status, 'selesai')
  assert.equal(lanjut.project.currentStage, 4)
  const rev = lanjut.tasks.find((t) => t.role === 'Reviewer')
  assert.equal(rev.result.completedBy, 'human')

  await assert.rejects(() => continueProject(env.DB, env, id), /tidak menunggu/)
})

test('pipeline: hapus proyek menghapus tugas dan bahannya', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  await daftarBahan(env.DB, detail.project.id, [
    { jenis: 'foto', namaFile: 'f.jpg', petugasLapangan: 'Sari' },
  ])
  const { deleteProject, listTasks, listMaterials } = await import('../src/db.js')
  await deleteProject(env.DB, detail.project.id)
  assert.equal((await listTasks(env.DB)).length, 0)
  assert.equal((await listMaterials(env.DB, {})).length, 0)
})

test('pipeline: data proyek tidak valid ditolak', async () => {
  const env = testEnv()
  await assert.rejects(() => initProyek(env, { title: 'ab' }), /Judul/)
  await assert.rejects(() => initProyek(env, { unit: '' }), /Unit pemohon/)
  await assert.rejects(() => initProyek(env, { picWhatsapp: '' }), /WhatsApp/)
})

test('API projects & materials: inisiasi → bahan → tahap → detail via HTTP', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const req = (method, path, body) =>
    new Request('http://x.test' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  const buat = await handleRequest(req('POST', '/api/projects', FORM), env)
  assert.equal(buat.status, 201)
  const { project } = await buat.json()
  const pid = project.id

  // tahap 1 tanpa bahan → 400 dengan pesan jelas
  const tolak = await handleRequest(req('POST', `/api/projects/${pid}/run-stage`, { stage: 1 }), env)
  assert.equal(tolak.status, 400)
  assert.match((await tolak.json()).error, /bahan/i)

  // daftarkan bahan via HTTP
  const bahan = await handleRequest(
    req('POST', `/api/projects/${pid}/materials`, {
      jenis: 'audio', namaFile: 'live.mp3', petugasLapangan: 'Budi',
    }),
    env
  )
  assert.equal(bahan.status, 201)
  const { material } = await bahan.json()
  assert.equal(material.status, 'terdaftar')

  // daftar bahan membawa judul proyek
  const semua = await handleRequest(req('GET', '/api/materials'), env)
  const listBahan = (await semua.json()).materials
  assert.equal(listBahan.length, 1)
  assert.equal(listBahan[0].judulProyek, 'Rapat Kerja Tahunan')

  // hapus bahan terdaftar sah
  const hapusBahan = await handleRequest(req('DELETE', `/api/materials/${material.id}`), env)
  assert.equal(hapusBahan.status, 200)
  const setelahHapus = await handleRequest(req('GET', '/api/materials'), env)
  assert.equal((await setelahHapus.json()).materials.length, 0)

  // daftar ulang bahan + jalankan 4 tahap
  await handleRequest(
    req('POST', `/api/projects/${pid}/materials`, {
      jenis: 'foto', namaFile: 'IMG_0001.jpg', petugasLapangan: 'Sari',
    }),
    env
  )
  for (let tahap = 1; tahap <= 4; tahap++) {
    const st = await handleRequest(req('POST', `/api/projects/${pid}/run-stage`, { stage: tahap }), env)
    assert.equal(st.status, 200, 'tahap ' + tahap)
  }
  const detail = await handleRequest(req('GET', `/api/projects/${pid}`), env)
  const d = await detail.json()
  assert.equal(d.project.status, 'selesai')
  assert.equal(d.materials.length, 1)
  assert.equal(d.materials[0].status, 'jadi')

  const hapus = await handleRequest(req('DELETE', `/api/projects/${pid}`), env)
  assert.equal(hapus.status, 200)
  const kosong = await handleRequest(req('GET', '/api/projects'), env)
  assert.equal((await kosong.json()).projects.length, 0)
})

test('API workers: 5 AI spesialis + petugas lapangan (manusia) per tahap', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const res = await handleRequest(new Request('http://x.test/api/workers'), env)
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.admin.jenis, 'manusia')
  assert.equal(data.lapangan.jenis, 'manusia')
  assert.match(data.lapangan.tugas, /bahan mentah/i)
  assert.equal(data.workers.length, 5)
  for (const w of data.workers) {
    assert.ok(w.fungsi.length >= 10, w.role + ' tanpa fungsi')
    assert.ok(w.kemampuan.length >= 2, w.role + ' kurang kemampuan')
    assert.ok(w.manusia && w.manusia.length >= 10, w.role + ' tanpa tugas yang tetap manusia')
    assert.ok(w.statistik && typeof w.statistik.total === 'number')
    assert.ok([2, 3].includes(w.tahap))
  }
  const spesialis = data.workers.find((w) => w.role === 'Transkriptor')
  assert.equal(spesialis.bahan, 'audio')
  assert.match(spesialis.produk, /transkrip/i)

  assert.equal(data.tahapan.length, 4)
  assert.equal(data.tahapan[0].ai.length, 0, 'Tahap 1 tanpa AI')
  assert.ok(data.tahapan[0].manusia.length >= 3, 'Tahap 1 = petugas lapangan manusia')
  assert.equal(data.tahapan[1].ai.length, 4, 'Tahap 2 = 4 AI spesialis')
  assert.equal(data.tahapan[2].ai.length, 1, 'Tahap 3 = reviewer')
  assert.equal(data.tahapan[3].ai.length, 0, 'Tahap 4 tanpa AI')
})
