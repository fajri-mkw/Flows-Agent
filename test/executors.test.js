import { test } from 'node:test'
import assert from 'node:assert/strict'
import { transkriptorExecutor } from '../src/executors/transkriptor.js'
import { editorFotoExecutor } from '../src/executors/editor-foto.js'
import { editorVideoExecutor } from '../src/executors/editor-video.js'
import { desainerExecutor } from '../src/executors/desainer.js'
import { reviewerExecutor } from '../src/executors/reviewer.js'
import { runExecutor, SkipTaskError } from '../src/executors/base.js'
import {
  executorFor, modelFor, bahanFor, AVAILABLE_ROLES, ROLE_MODEL_DEFAULTS, stageFor, roleGroups,
  stageDivisions, FIELD_CREW, JENIS_BAHAN,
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
  role: 'Transkriptor', mode: 'shadow', status: 'pending',
  sourceTaskId: null, projectId: null, result: null, createdAt: 1, updatedAt: 1,
  ...over,
})

const BAHAN = (jenis, namaFile = 'bahan-01') => ({
  id: 'm1', projectId: 'p1', jenis, namaFile,
  keterangan: 'rekaman utama kegiatan', petugasLapangan: 'Budi',
  status: 'terdaftar', createdAt: 1, updatedAt: 1,
})

// ── Transkriptor (audio → teks) ──

test('Transkriptor: bahan audio → transkrip + ringkasan + kutipan', async () => {
  const { result, provenance } = await run(
    transkriptorExecutor,
    T({ role: 'Transkriptor', projectId: 'p1' }),
    { materials: [BAHAN('audio', 'sambutan.mp3')] }
  )
  assert.ok(result.transkrip.length >= 100)
  assert.ok(result.ringkasan.length >= 30)
  assert.ok(result.kutipan.length >= 1)
  assert.equal(result.aiGenerated.agent, 'flows-agent')
  assert.equal(provenance.role, 'Transkriptor')
})

test('Transkriptor: tugas proyek tanpa bahan audio → SkipTaskError', async () => {
  await assert.rejects(
    () => run(transkriptorExecutor, T({ role: 'Transkriptor', projectId: 'p1' }), { materials: [] }),
    { name: 'SkipTaskError' }
  )
})

test('Transkriptor: tugas lepas memakai brief sebagai bahan', async () => {
  const { result } = await run(transkriptorExecutor, T({ role: 'Transkriptor', projectId: null }))
  assert.ok(result.transkrip.length >= 100)
})

test('Transkriptor: brief kosong pada tugas lepas → SkipTaskError', async () => {
  await assert.rejects(
    () => run(transkriptorExecutor, T({ role: 'Transkriptor', brief: '', projectId: null })),
    { name: 'SkipTaskError' }
  )
})

// ── EditorFoto (foto → siap publish dengan template) ──

test('EditorFoto: bahan foto → pengolahan + template + caption + hashtag', async () => {
  const { result } = await run(
    editorFotoExecutor,
    T({ role: 'EditorFoto', projectId: 'p1' }),
    { materials: [BAHAN('foto', 'IMG_0001.jpg')] }
  )
  assert.ok(result.daftarPengolahan.length >= 2)
  assert.ok(result.template.length >= 10)
  assert.ok(result.caption.length >= 20)
  assert.ok(result.hashtags.length >= 2)
  assert.equal(result.aiGenerated.role, 'EditorFoto')
})

test('EditorFoto: tugas proyek tanpa bahan foto → SkipTaskError', async () => {
  await assert.rejects(
    () => run(editorFotoExecutor, T({ role: 'EditorFoto', projectId: 'p1' }), { materials: [] }),
    { name: 'SkipTaskError' }
  )
})

// ── EditorVideo (video → Short + versi panjang) ──

test('EditorVideo: bahan video → resep Short + panjang + langkah editing', async () => {
  const { result } = await run(
    editorVideoExecutor,
    T({ role: 'EditorVideo', projectId: 'p1' }),
    { materials: [BAHAN('video', 'take-01.mp4')] }
  )
  assert.ok(result.versiShort.length >= 40)
  assert.ok(result.versiPanjang.length >= 40)
  assert.ok(result.langkahEditing.length >= 3)
  assert.ok(result.caption.length >= 20)
  assert.equal(result.aiGenerated.role, 'EditorVideo')
})

test('EditorVideo: tugas proyek tanpa bahan video → SkipTaskError', async () => {
  await assert.rejects(
    () => run(editorVideoExecutor, T({ role: 'EditorVideo', projectId: 'p1' }), { materials: [] }),
    { name: 'SkipTaskError' }
  )
})

// ── DesainerGrafis (bahan desain → flayer/spanduk) ──

test('DesainerGrafis: bahan desain → produk flayer/spanduk + palet', async () => {
  const { result } = await run(
    desainerExecutor,
    T({ role: 'DesainerGrafis', projectId: 'p1' }),
    { materials: [BAHAN('desain', 'logo+tehs-acuan.zip')] }
  )
  assert.ok(result.produk.length >= 2)
  assert.ok(result.judulTeks.length >= 5)
  assert.ok(result.paletWarna.length >= 10)
  assert.equal(result.aiGenerated.role, 'DesainerGrafis')
})

test('DesainerGrafis: tugas proyek tanpa bahan desain → SkipTaskError', async () => {
  await assert.rejects(
    () => run(desainerExecutor, T({ role: 'DesainerGrafis', projectId: 'p1' }), { materials: [] }),
    { name: 'SkipTaskError' }
  )
})

// ── Reviewer (Tahap 3, rekomendasi QC) ──

test('Reviewer: tanpa produk selesai → SkipTaskError', async () => {
  await assert.rejects(
    () => run(reviewerExecutor, T({ role: 'Reviewer' }), { completedTasks: [] }),
    { name: 'SkipTaskError' }
  )
})

test('Reviewer: ceklis QC dari produk spesialis yang selesai', async () => {
  const { result } = await run(
    reviewerExecutor,
    T({ role: 'Reviewer' }),
    {
      completedTasks: [
        T({
          id: 't0', role: 'Transkriptor', status: 'completed',
          result: { transkrip: 'isi transkrip panjang', kutipan: ['kutipan'] },
        }),
      ],
    }
  )
  assert.ok(Array.isArray(result.qc.checklist) && result.qc.checklist.length >= 1)
  assert.ok(['setuju', 'revisi'].includes(result.qc.rekomendasi))
  assert.match(result.catatan, /manusia/)
})

// ── registry & pembagian peran ──

test('registry: 5 peran AI, tahap 2/3, spesialisasi bahan', () => {
  assert.deepEqual(AVAILABLE_ROLES, ['Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis', 'Reviewer'])
  assert.deepEqual(stageFor('Transkriptor'), { tahap: 2, nama: 'Produksi' })
  assert.deepEqual(stageFor('Reviewer'), { tahap: 3, nama: 'Review' })
  assert.equal(stageFor('TidakAda'), null)
  assert.equal(bahanFor('Transkriptor'), 'audio')
  assert.equal(bahanFor('EditorFoto'), 'foto')
  assert.equal(bahanFor('EditorVideo'), 'video')
  assert.equal(bahanFor('DesainerGrafis'), 'desain')
  assert.equal(bahanFor('Reviewer'), '')
  assert.deepEqual(JENIS_BAHAN, ['audio', 'foto', 'video', 'desain'])

  const groups = roleGroups()
  assert.equal(groups.length, 4)
  assert.deepEqual(groups[0], { tahap: 1, nama: 'Pengumpulan Bahan', roles: [] })
  assert.deepEqual(groups[1], {
    tahap: 2, nama: 'Produksi',
    roles: ['Transkriptor', 'EditorFoto', 'EditorVideo', 'DesainerGrafis'],
  })
  assert.deepEqual(groups[2], { tahap: 3, nama: 'Review', roles: ['Reviewer'] })
  assert.deepEqual(groups[3], { tahap: 4, nama: 'Publikasi', roles: [] })

  assert.ok(executorFor('Transkriptor'))
  assert.equal(executorFor('TidakAda'), null)
  assert.equal(modelFor('EditorFoto', ''), ROLE_MODEL_DEFAULTS.EditorFoto)
  assert.equal(modelFor('Transkriptor', 'model-global'), 'model-global')
  assert.equal(modelFor('PeranBaru', ''), 'glm-4.6')
})

test('semua 5 peran menghasilkan hasil valid berprovenance (mock)', async () => {
  for (const role of AVAILABLE_ROLES) {
    const deps = { materials: [BAHAN('audio'), BAHAN('foto'), BAHAN('video'), BAHAN('desain')] }
    if (role === 'Reviewer') {
      deps.materials = []
      deps.completedTasks = [
        T({ id: 't0', status: 'completed', result: { transkrip: 'isi' } }),
      ]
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

test('stageDivisions: Tahap 1 & 4 tanpa AI, manusia petugas lapangan tercantum', () => {
  const bagi = stageDivisions()
  assert.equal(bagi.length, 4)
  assert.equal(bagi[0].ai.length, 0)
  assert.ok(bagi[0].manusia.some((m) => m.peran === FIELD_CREW.peran))
  assert.equal(bagi[1].ai.length, 4)
  assert.equal(bagi[1].ai[0].bahan, 'audio')
  assert.ok(bagi[1].ai[0].produk)
  assert.equal(bagi[2].ai.length, 1)
  assert.equal(bagi[3].ai.length, 0)
  assert.ok(bagi[3].manusia.some((m) => m.peran === 'Admin'))
})
