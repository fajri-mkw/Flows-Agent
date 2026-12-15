import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initiateProject,
  registerMaterial,
  simpanFileBahan,
  runStage,
  continueProject,
  projectDetail,
  composeBrief,
  MAX_FILE_BYTES,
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
  jenisBahan: 'audio',
}

async function initProyek(env, form = {}) {
  return initiateProject(env.DB, { ...FORM, ...form })
}

async function unggah(env, projectId, jenis, isi = new Uint8Array([1, 2, 3, 4, 5]), nama = 'bahan.bin') {
  return simpanFileBahan(env.DB, projectId, {
    jenis, nama, mime: 'application/octet-stream', bytes: isi.buffer, keterangan: 'bahan utama',
  })
}

test('pipeline: brief tugas memuat data kegiatan + jenis bahan', () => {
  const brief = composeBrief({
    ...FORM,
    jenisKegiatan: ['Peliputan'],
    kebutuhan: ['Transkrip Teks'],
  })
  assert.match(brief, /Rapat Kerja Tahunan/)
  assert.match(brief, /Unit pemohon: Bagian Umum/)
  assert.match(brief, /PIC: Andi \(081234567890\)/)
  assert.match(brief, /Bahan utama \(unggahan manajer\): audio/)
})

test('pipeline: inisiasi wajib jenis bahan yang sah', async () => {
  const env = testEnv()
  await assert.rejects(() => initProyek(env, { jenisBahan: '' }), /Jenis bahan wajib/)
  await assert.rejects(() => initProyek(env, { jenisBahan: 'lukisan' }), /Jenis bahan wajib/)
})

test('pipeline: inisiasi membuat proyek + 8 tugas rantai Tahap 1-5', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  assert.equal(detail.project.status, 'berjalan')
  assert.equal(detail.project.currentStage, 0)
  assert.equal(detail.project.jenisBahan, 'audio')
  assert.equal(detail.tasks.length, 8)
  assert.deepEqual(
    detail.tasks.map((t) => t.role),
    ['KuratorBahan', 'Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis', 'EditorKonten', 'Reviewer', 'Publisher']
  )
  assert.equal(detail.tasks[0].stage.tahap, 1)
  assert.equal(detail.tasks[5].stage.tahap, 3)
  assert.equal(detail.tasks[7].stage.tahap, 5)
  assert.match(detail.tasks[0].brief, /Bahan utama \(unggahan manajer\): audio/)
})

test('pipeline: Tahap 1 tanpa bahan ditolak dengan pesan jelas', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  await assert.rejects(
    () => runStage(env.DB, env, detail.project.id, 1),
    /belum ada bahan|belum mengunggah bahan/i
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

test('pipeline: simpanFileBahan — validasi & penyimpanan berchunk', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id
  await assert.rejects(
    () => simpanFileBahan(env.DB, id, { jenis: 'lukisan', nama: 'x.bin', bytes: new Uint8Array([1]).buffer }),
    /Jenis bahan/
  )
  await assert.rejects(
    () => simpanFileBahan(env.DB, id, { jenis: 'foto', nama: 'besar.bin', bytes: new Uint8Array(MAX_FILE_BYTES + 1).buffer }),
    /melebihi batas/
  )
  // berkas lintas-chunk (> 48KB) tersimpan & bisa dirakit ulang utuh
  const isi = new Uint8Array(100 * 1024)
  for (let i = 0; i < isi.length; i++) isi[i] = i % 251
  const bahan = await unggah(env, id, 'audio', isi, 'rekaman.mp3')
  assert.ok(bahan.fileId)
  assert.equal(bahan.status, 'terdaftar')
  const { getFile, getFileChunks } = await import('../src/db.js')
  const berkas = await getFile(env.DB, bahan.fileId)
  assert.equal(berkas.ukuran, isi.length)
  assert.ok(berkas.jumlahChunk >= 3, 'harus terpecah beberapa chunk')
  const chunks = await getFileChunks(env.DB, bahan.fileId)
  let b64 = ''
  for (const c of chunks) b64 += c
  const hasil = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
  assert.equal(hasil.length, isi.length)
  assert.deepEqual([...hasil], [...isi])
})

test('pipeline: alur penuh — unggah bahan → AI Tahap 1-5 → selesai', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id

  // manajer mengunggah bahan audio (jenis lain tidak diunggah)
  await unggah(env, id, 'audio', new Uint8Array([9, 8, 7]), 'sambutan.mp3')

  // Tahap 1 — KuratorBahan
  const t1 = await runStage(env.DB, env, id, 1)
  const kurator = t1.tasks.find((t) => t.role === 'KuratorBahan')
  assert.equal(kurator.status, 'completed')
  assert.ok(kurator.result.rencanaProduksi.length >= 40)
  assert.ok(t1.materials.every((m) => m.status === 'diproses'))

  // Tahap 2 — hanya Transkriptor yang punya bahan
  const t2 = await runStage(env.DB, env, id, 2)
  const byRole = Object.fromEntries(t2.tasks.map((t) => [t.role, t]))
  assert.equal(byRole.Transkriptor.status, 'completed')
  assert.ok(byRole.Transkriptor.result.transkrip.length >= 100)
  assert.equal(byRole.EditorFoto.status, 'skipped')
  assert.match(byRole.EditorFoto.result.skippedReason, /belum diunggah manajer/i)
  assert.equal(byRole.EditorVideo.status, 'skipped')
  assert.equal(byRole.DesainerGrafis.status, 'skipped')
  assert.equal(t2.materials.find((m) => m.jenis === 'audio').status, 'jadi')

  // Tahap 3 — EditorKonten menyunting produk Transkriptor
  const t3 = await runStage(env.DB, env, id, 3)
  const konten = t3.tasks.find((t) => t.role === 'EditorKonten')
  assert.equal(konten.status, 'completed')
  assert.ok(konten.result.konten.length >= 150)
  assert.ok(konten.result.judul.length >= 5)

  // Tahap 4 — Reviewer (mock: setuju → pra-disetujui manajer)
  const t4 = await runStage(env.DB, env, id, 4)
  const reviewer = t4.tasks.find((t) => t.role === 'Reviewer')
  assert.equal(reviewer.status, 'completed')
  assert.equal(reviewer.result.completedBy, 'manajer')

  // Tahap 5 — Publisher mengemas paket, proyek selesai
  const t5 = await runStage(env.DB, env, id, 5)
  const publisher = t5.tasks.find((t) => t.role === 'Publisher')
  assert.equal(publisher.status, 'completed')
  assert.ok(publisher.result.metaJudul.length >= 10)
  assert.equal(t5.project.status, 'selesai')
  assert.equal(t5.project.currentStage, 5)

  // bahan tidak bisa ditambah setelah proyek selesai
  await assert.rejects(
    () => registerMaterial(env.DB, id, { jenis: 'audio', namaFile: 'tambahan.mp3' }),
    /berjalan/
  )
})

test('pipeline: QC revisi → menunggu-tinjauan → continue menutup publikasi', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  const id = detail.project.id
  await unggah(env, id, 'foto', new Uint8Array([1]), 'IMG_0001.jpg')
  await runStage(env.DB, env, id, 1)
  await runStage(env.DB, env, id, 2)
  await runStage(env.DB, env, id, 3)

  // simulasikan reviewer merekomendasikan revisi: draf pending + proyek menunggu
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
    /menunggu keputusan manajer/
  )

  const lanjut = await continueProject(env.DB, env, id)
  assert.equal(lanjut.project.status, 'selesai')
  assert.equal(lanjut.project.currentStage, 5)
  const rev = lanjut.tasks.find((t) => t.role === 'Reviewer')
  assert.equal(rev.result.completedBy, 'manajer')
  const publisher = lanjut.tasks.find((t) => t.role === 'Publisher')
  assert.equal(publisher.status, 'completed')

  await assert.rejects(() => continueProject(env.DB, env, id), /tidak menunggu/)
})

test('pipeline: hapus proyek menghapus tugas, bahan, berkas, dan chunk', async () => {
  const env = testEnv()
  const detail = await initProyek(env)
  await unggah(env, detail.project.id, 'desain', new Uint8Array(200 * 1024), 'bahan.zip')
  const { deleteProject, listTasks, listMaterials, getFile, getFileChunks, listMaterialsByProject } =
    await import('../src/db.js')
  const bahan = (await listMaterialsByProject(env.DB, detail.project.id))[0]
  await deleteProject(env.DB, detail.project.id)
  assert.equal((await listTasks(env.DB)).length, 0)
  assert.equal((await listMaterials(env.DB, {})).length, 0)
  assert.equal(await getFile(env.DB, bahan.fileId), null)
  assert.equal((await getFileChunks(env.DB, bahan.fileId)).length, 0)
})

test('pipeline: data proyek tidak valid ditolak', async () => {
  const env = testEnv()
  await assert.rejects(() => initProyek(env, { title: 'ab' }), /Judul/)
  await assert.rejects(() => initProyek(env, { unit: '' }), /Unit pemohon/)
  await assert.rejects(() => initProyek(env, { picWhatsapp: '' }), /WhatsApp/)
})

test('API: inisiasi → unggah multipart → 5 tahap → unduh berkas → hapus', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const reqJson = (method, path, body) =>
    new Request('http://x.test' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  // inisiasi via HTTP
  const buat = await handleRequest(reqJson('POST', '/api/projects', FORM), env)
  assert.equal(buat.status, 201)
  const pid = (await buat.json()).project.id

  // Tahap 1 tanpa bahan → 400
  const tolak = await handleRequest(reqJson('POST', `/api/projects/${pid}/run-stage`, { stage: 1 }), env)
  assert.equal(tolak.status, 400)
  assert.match((await tolak.json()).error, /bahan/i)

  // unggah bahan via multipart
  const isiUnggah = new Uint8Array(60 * 1024)
  for (let i = 0; i < isiUnggah.length; i++) isiUnggah[i] = (i * 7) % 256
  const fd = new FormData()
  fd.append('jenis', 'video')
  fd.append('keterangan', 'rekaman utama')
  fd.append('bahan', new File([isiUnggah], 'liputan-01.mp4', { type: 'video/mp4' }))
  fd.append('bahan', new File([new Uint8Array([1, 2, 3])], 'liputan-02.mp4', { type: 'video/mp4' }))
  const upRes = await handleRequest(
    new Request(`http://x.test/api/projects/${pid}/materials/upload`, { method: 'POST', body: fd }),
    env
  )
  assert.equal(upRes.status, 201)
  const { materials: unggahan } = await upRes.json()
  assert.equal(unggahan.length, 2)
  assert.ok(unggahan[0].fileId)
  assert.equal(unggahan[0].diunggahOleh, 'manajer')

  // unduh berkas & bandingkan isi (lintas chunk)
  const unduh = await handleRequest(
    new Request(`http://x.test/api/files/${unggahan[0].fileId}`),
    env
  )
  assert.equal(unduh.status, 200)
  assert.equal(unduh.headers.get('Content-Type'), 'video/mp4')
  const balik = new Uint8Array(await unduh.arrayBuffer())
  assert.equal(balik.length, isiUnggah.length)
  assert.deepEqual([...balik], [...isiUnggah])

  // daftar bahan membawa judul proyek
  const semua = await handleRequest(new Request('http://x.test/api/materials'), env)
  const listBahan = (await semua.json()).materials
  assert.equal(listBahan.length, 2)
  assert.equal(listBahan[0].judulProyek, 'Rapat Kerja Tahunan')

  // berkas melebihi batas ditolak
  const besar = new Uint8Array(MAX_FILE_BYTES + 1)
  const fdBesar = new FormData()
  fdBesar.append('jenis', 'video')
  fdBesar.append('bahan', new File([besar], 'besar.mp4', { type: 'video/mp4' }))
  const tolakBesar = await handleRequest(
    new Request(`http://x.test/api/projects/${pid}/materials/upload`, { method: 'POST', body: fdBesar }),
    env
  )
  assert.equal(tolakBesar.status, 400)

  // jalankan 5 tahap via HTTP — jenis bahan video → EditorVideo bekerja
  for (let tahap = 1; tahap <= 5; tahap++) {
    const st = await handleRequest(reqJson('POST', `/api/projects/${pid}/run-stage`, { stage: tahap }), env)
    assert.equal(st.status, 200, 'tahap ' + tahap)
  }
  const detail = await handleRequest(new Request(`http://x.test/api/projects/${pid}`), env)
  const d = await detail.json()
  assert.equal(d.project.status, 'selesai')
  assert.equal(d.materials.length, 2)
  assert.ok(d.materials.every((m) => m.status === 'jadi'))
  const ev = d.tasks.find((t) => t.role === 'EditorVideo')
  assert.equal(ev.status, 'completed')
  const pub = d.tasks.find((t) => t.role === 'Publisher')
  assert.equal(pub.status, 'completed')

  // hapus proyek → berkas ikut terhapus
  const hapus = await handleRequest(reqJson('DELETE', `/api/projects/${pid}`), env)
  assert.equal(hapus.status, 200)
  const unduh2 = await handleRequest(new Request(`http://x.test/api/files/${unggahan[0].fileId}`), env)
  assert.equal(unduh2.status, 404)
})

test('API workers: 8 AI worker + manajer (manusia) di 5 tahap', async () => {
  const { handleRequest } = await import('../src/worker.js')
  const env = testEnv()
  const res = await handleRequest(new Request('http://x.test/api/workers'), env)
  assert.equal(res.status, 200)
  const data = await res.json()
  assert.equal(data.manajer.jenis, 'manusia')
  assert.match(data.manajer.tugas, /mengunggah bahan mentah/i)
  assert.equal(data.workers.length, 8)
  for (const w of data.workers) {
    assert.ok(w.fungsi.length >= 10, w.role + ' tanpa fungsi')
    assert.ok(w.kemampuan.length >= 2, w.role + ' kurang kemampuan')
    assert.ok(w.manusia && w.manusia.length >= 10, w.role + ' tanpa tugas yang tetap manusia')
    assert.ok(w.statistik && typeof w.statistik.total === 'number')
    assert.ok([1, 2, 3, 4, 5].includes(w.tahap))
  }
  const tr = data.workers.find((w) => w.role === 'Transkriptor')
  assert.equal(tr.bahan, 'audio')
  assert.match(tr.produk, /transkrip/i)
  const pub = data.workers.find((w) => w.role === 'Publisher')
  assert.equal(pub.tahap, 5)

  assert.equal(data.tahapan.length, 5)
  assert.equal(data.tahapan[0].ai.length, 1, 'Tahap 1 = KuratorBahan')
  assert.ok(data.tahapan[0].manusia.some((m) => m.peran === 'Manajer'))
  assert.equal(data.tahapan[1].ai.length, 4, 'Tahap 2 = 4 AI spesialis')
  assert.equal(data.tahapan[2].ai.length, 1, 'Tahap 3 = EditorKonten')
  assert.equal(data.tahapan[3].ai.length, 1, 'Tahap 4 = Reviewer')
  assert.equal(data.tahapan[4].ai.length, 1, 'Tahap 5 = Publisher')
})
