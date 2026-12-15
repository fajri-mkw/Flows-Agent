import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kuratorBahanExecutor } from '../src/executors/kurator-bahan.js'
import { transkriptorExecutor } from '../src/executors/transkriptor.js'
import { editorFotoExecutor } from '../src/executors/editor-foto.js'
import { editorVideoExecutor } from '../src/executors/editor-video.js'
import { desainerExecutor } from '../src/executors/desainer.js'
import { editorKontenExecutor } from '../src/executors/editor-konten.js'
import { reviewerExecutor } from '../src/executors/reviewer.js'
import { publisherExecutor } from '../src/executors/publisher.js'
import { runExecutor, SkipTaskError } from '../src/executors/base.js'
import {
  executorFor, modelFor, bahanFor, AVAILABLE_ROLES, ROLE_MODEL_DEFAULTS, stageFor, roleGroups,
  stageDivisions, MANAGER_INFO, JENIS_BAHAN,
} from '../src/executors/index.js'
import { createMockProvider } from '../src/providers/mock.js'

function run(ex, task, deps = {}, over = {}) {
  return runExecutor({
    executor: ex,
    task,
    deps: { completedTasks: [], ...deps },
    provider: createMockProvider(),
    model: 'glm-4.6',
    resolvedMode: 'shadow',
    ...over,
  })
}

const T = (over = {}) => ({
  id: 't1', title: 'Rapat Koordinasi Tahunan',
  brief: 'Evaluasi kinerja tahunan dan rencana kerja unit kehumasan.',
  role: 'KuratorBahan', mode: 'shadow', status: 'pending',
  sourceTaskId: null, projectId: null, result: null, createdAt: 1, updatedAt: 1,
  ...over,
})

const BAHAN = (jenis, namaFile = 'bahan-01') => ({
  id: 'm1', projectId: 'p1', jenis, namaFile,
  keterangan: 'bahan utama kegiatan', diunggahOleh: 'manajer',
  fileId: 'f1', status: 'terdaftar', createdAt: 1, updatedAt: 1,
})

// ── KuratorBahan (Tahap 1) ──

test('KuratorBahan: bahan manajer → ringkasan + rencana produksi', async () => {
  const { result, provenance } = await run(
    kuratorBahanExecutor,
    T({ role: 'KuratorBahan', projectId: 'p1' }),
    { materials: [BAHAN('audio', 'sambutan.mp3')] }
  )
  assert.ok(result.ringkasanBahan.length >= 30)
  assert.ok(result.rencanaProduksi.length >= 40)
  assert.equal(result.aiGenerated.agent, 'flows-agent')
  assert.equal(provenance.role, 'KuratorBahan')
})

test('KuratorBahan: tugas proyek tanpa bahan → SkipTaskError', async () => {
  await assert.rejects(
    () => run(kuratorBahanExecutor, T({ role: 'KuratorBahan', projectId: 'p1' }), { materials: [] }),
    { name: 'SkipTaskError' }
  )
})

test('KuratorBahan: tugas lepas memakai brief', async () => {
  const { result } = await run(kuratorBahanExecutor, T({ role: 'KuratorBahan', projectId: null }))
  assert.ok(result.rencanaProduksi.length >= 40)
})

// ── Transkriptor (audio → teks, Tahap 2) ──

test('Transkriptor: bahan audio → transkrip + ringkasan + kutipan', async () => {
  const { result } = await run(
    transkriptorExecutor,
    T({ role: 'Transkriptor', projectId: 'p1' }),
    { materials: [BAHAN('audio', 'sambutan.mp3')] }
  )
  assert.ok(result.transkrip.length >= 100)
  assert.ok(result.ringkasan.length >= 30)
  assert.ok(result.kutipan.length >= 1)
  assert.equal(result.aiGenerated.role, 'Transkriptor')
})

test('Transkriptor: tugas proyek tanpa bahan audio → pesan unggahan manajer', async () => {
  await assert.rejects(
    () => run(transkriptorExecutor, T({ role: 'Transkriptor', projectId: 'p1' }), { materials: [] }),
    (err) => err.name === 'SkipTaskError' && /belum diunggah manajer/.test(err.message)
  )
})

// ── EditorFoto / EditorVideo / DesainerGrafis (Tahap 2) ──

test('EditorFoto: bahan foto → pengolahan + template + caption', async () => {
  const { result } = await run(
    editorFotoExecutor,
    T({ role: 'EditorFoto', projectId: 'p1' }),
    { materials: [BAHAN('foto', 'IMG_0001.jpg')] }
  )
  assert.ok(result.daftarPengolahan.length >= 2)
  assert.ok(result.template.length >= 10)
  assert.ok(result.hashtags.length >= 2)
})

test('EditorVideo: bahan video → resep Short + panjang', async () => {
  const { result } = await run(
    editorVideoExecutor,
    T({ role: 'EditorVideo', projectId: 'p1' }),
    { materials: [BAHAN('video', 'take-01.mp4')] }
  )
  assert.ok(result.versiShort.length >= 40)
  assert.ok(result.versiPanjang.length >= 40)
  assert.ok(result.langkahEditing.length >= 3)
})

test('DesainerGrafis: bahan desain → produk flayer/spanduk', async () => {
  const { result } = await run(
    desainerExecutor,
    T({ role: 'DesainerGrafis', projectId: 'p1' }),
    { materials: [BAHAN('desain', 'bahan-flayer.zip')] }
  )
  assert.ok(result.produk.length >= 2)
  assert.ok(result.judulTeks.length >= 5)
  assert.ok(result.paletWarna.length >= 10)
})

// ── EditorKonten (Tahap 3) ──

test('EditorKonten: produk Tahap 2 → konten final siap tayang', async () => {
  const { result } = await run(
    editorKontenExecutor,
    T({ role: 'EditorKonten', projectId: 'p1' }),
    {
      sourceTask: T({
        id: 't0', role: 'Transkriptor', status: 'completed',
        result: { transkrip: 'isi transkrip panjang', kutipan: ['kutipan'] },
      }),
    }
  )
  assert.ok(result.judul.length >= 5)
  assert.ok(result.konten.length >= 150)
  assert.ok(result.caption.length >= 20)
  assert.ok(result.hashtags.length >= 2)
})

test('EditorKonten: tugas proyek tanpa produk sumber → SkipTaskError', async () => {
  await assert.rejects(
    () => run(editorKontenExecutor, T({ role: 'EditorKonten', projectId: 'p1' }), { sourceTask: null }),
    { name: 'SkipTaskError' }
  )
})

// ── Reviewer (Tahap 4) ──

test('Reviewer: tanpa produk selesai → SkipTaskError', async () => {
  await assert.rejects(
    () => run(reviewerExecutor, T({ role: 'Reviewer' }), { completedTasks: [] }),
    { name: 'SkipTaskError' }
  )
})

test('Reviewer: ceklis QC dari produk spesialis', async () => {
  const { result } = await run(
    reviewerExecutor,
    T({ role: 'Reviewer' }),
    {
      completedTasks: [
        T({ id: 't0', role: 'EditorKonten', status: 'completed', result: { judul: 'J', konten: 'isi' } }),
      ],
    }
  )
  assert.ok(result.qc.checklist.length >= 1)
  assert.ok(['setuju', 'revisi'].includes(result.qc.rekomendasi))
})

// ── Publisher (Tahap 5) ──

test('Publisher: konten final → paket publikasi siap unggah', async () => {
  const { result } = await run(
    publisherExecutor,
    T({ role: 'Publisher', projectId: 'p1' }),
    {
      sourceTask: T({
        id: 't0', role: 'EditorKonten', status: 'completed',
        result: { judul: 'Judul final', konten: 'Konten final yang panjang dan lengkap.' },
      }),
    }
  )
  assert.ok(result.metaJudul.length >= 10)
  assert.ok(result.metaDeskripsi.length >= 50)
  assert.ok(result.kataKunci.length >= 3)
  assert.ok(result.captionPublikasi.length >= 20)
  assert.ok(result.hashtag.length >= 2)
  assert.ok(result.waktuTerbaik.length >= 5)
})

test('Publisher: tugas proyek tanpa konten sumber → SkipTaskError', async () => {
  await assert.rejects(
    () => run(publisherExecutor, T({ role: 'Publisher', projectId: 'p1' }), { sourceTask: null }),
    { name: 'SkipTaskError' }
  )
})

// ── registry & pembagian peran ──

test('registry: 8 peran AI pada 5 tahap, spesialisasi bahan benar', () => {
  assert.deepEqual(AVAILABLE_ROLES, [
    'KuratorBahan', 'Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis',
    'EditorKonten', 'Reviewer', 'Publisher',
  ])
  assert.deepEqual(stageFor('KuratorBahan'), { tahap: 1, nama: 'Inisiasi & Bahan' })
  assert.deepEqual(stageFor('Transkriptor'), { tahap: 2, nama: 'Produksi' })
  assert.deepEqual(stageFor('EditorKonten'), { tahap: 3, nama: 'Pasca Produksi' })
  assert.deepEqual(stageFor('Reviewer'), { tahap: 4, nama: 'Review' })
  assert.deepEqual(stageFor('Publisher'), { tahap: 5, nama: 'Publikasi' })
  assert.equal(stageFor('TidakAda'), null)
  assert.equal(bahanFor('Transkriptor'), 'audio')
  assert.equal(bahanFor('EditorFoto'), 'foto')
  assert.equal(bahanFor('EditorVideo'), 'video')
  assert.equal(bahanFor('DesainerGrafis'), 'desain')
  assert.equal(bahanFor('KuratorBahan'), '')
  assert.equal(bahanFor('Publisher'), '')
  assert.deepEqual(JENIS_BAHAN, ['audio', 'foto', 'video', 'desain'])

  const groups = roleGroups()
  assert.equal(groups.length, 5)
  assert.deepEqual(groups[0], { tahap: 1, nama: 'Inisiasi & Bahan', roles: ['KuratorBahan'] })
  assert.deepEqual(groups[1], {
    tahap: 2, nama: 'Produksi',
    roles: ['Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis'],
  })
  assert.deepEqual(groups[2], { tahap: 3, nama: 'Pasca Produksi', roles: ['EditorKonten'] })
  assert.deepEqual(groups[3], { tahap: 4, nama: 'Review', roles: ['Reviewer'] })
  assert.deepEqual(groups[4], { tahap: 5, nama: 'Publikasi', roles: ['Publisher'] })

  assert.ok(executorFor('Publisher'))
  assert.equal(executorFor('TidakAda'), null)
  assert.equal(modelFor('EditorKonten', ''), ROLE_MODEL_DEFAULTS.EditorKonten)
  assert.equal(modelFor('Publisher', 'model-global'), 'model-global')
  assert.equal(modelFor('PeranBaru', ''), 'glm-4.6')
})

test('semua 8 peran menghasilkan hasil valid berprovenance (mock)', async () => {
  const semuaBahan = [BAHAN('audio'), BAHAN('foto'), BAHAN('video'), BAHAN('desain')]
  for (const role of AVAILABLE_ROLES) {
    const deps = { materials: semuaBahan, sourceTask: null }
    if (role === 'Reviewer') {
      deps.completedTasks = [T({ id: 't0', status: 'completed', result: { konten: 'isi' } })]
    } else if (role === 'EditorKonten' || role === 'Publisher') {
      deps.sourceTask = T({
        id: 't0', role: 'Transkriptor', status: 'completed',
        result: { transkrip: 'isi', kutipan: ['k'] },
      })
    }
    const { result, provenance } = await run(executorFor(role), T({ role, projectId: 'p1' }), deps)
    assert.ok(result.aiGenerated, role + ': tanpa provenance')
    assert.equal(result.aiGenerated.agent, 'flows-agent', role)
    assert.equal(result.aiGenerated.role, role, role)
    assert.equal(provenance.role, role, role)
    const isi = Object.keys(result).filter((k) => !['aiGenerated', 'catatan'].includes(k))
    assert.ok(isi.length >= 1, role + ': hasil tanpa isi')
  }
})

test('stageDivisions: manajer di Tahap 1 & AI di setiap tahap', () => {
  const bagi = stageDivisions()
  assert.equal(bagi.length, 5)
  assert.ok(bagi[0].manusia.some((m) => m.peran === MANAGER_INFO.peran))
  assert.equal(bagi[0].ai.length, 1) // KuratorBahan
  assert.equal(bagi[1].ai.length, 4) // 4 spesialis
  assert.equal(bagi[2].ai.length, 1) // EditorKonten
  assert.equal(bagi[3].ai.length, 1) // Reviewer
  assert.equal(bagi[4].ai.length, 1) // Publisher
  assert.ok(bagi[1].ai[0].bahan)
  assert.ok(bagi[1].ai[0].produk)
  assert.ok(bagi[4].manusia.some((m) => m.peran === 'Manajer'))
  assert.equal(MANAGER_INFO.jenis, 'manusia')
})
