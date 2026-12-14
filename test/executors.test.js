import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reporterExecutor } from '../src/executors/reporter.js'
import { editorWebExecutor } from '../src/executors/editor-web.js'
import { editorSosmedExecutor } from '../src/executors/editor-sosmed.js'
import { reviewerExecutor } from '../src/executors/reviewer.js'
import { runExecutor, SkipTaskError } from '../src/executors/base.js'
import {
  executorFor, modelFor, AVAILABLE_ROLES, ROLE_MODEL_DEFAULTS, stageFor, roleGroups,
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
  role: 'Reporter', mode: 'shadow', status: 'pending',
  sourceTaskId: null, result: null, createdAt: 1, updatedAt: 1,
  ...over,
})

test('executor Reporter: hasil berisi judul+naskah+provenance', async () => {
  const { result, provenance } = await run(reporterExecutor, T())
  assert.ok(result.judul.length >= 5)
  assert.ok(result.naskah.length >= 200)
  assert.equal(result.aiGenerated.agent, 'flows-agent')
  assert.equal(result.aiGenerated.model, 'glm-4.6')
  assert.equal(provenance.role, 'Reporter')
  assert.equal(provenance.mode, 'shadow')
})

test('executor Reporter: brief kosong → SkipTaskError', async () => {
  await assert.rejects(() => run(reporterExecutor, T({ brief: '' })), SkipTaskError)
})

test('executor Reporter: naskah terlalu pendek ditolak', async () => {
  const provider = createMockProvider({ responses: ['{"judul":"X","naskah":"pendek"}'] })
  await assert.rejects(
    () => run(reporterExecutor, T(), {}, { provider }),
    /terlalu pendek/
  )
})

test('executor EditorWeb: tanpa naskah sumber → SkipTaskError', async () => {
  await assert.rejects(
    () => run(editorWebExecutor, T({ role: 'EditorWebArticle' }), { sourceTask: null }),
    SkipTaskError
  )
})

test('executor EditorWeb: menyunting naskah dari tugas sumber', async () => {
  const { result } = await run(
    editorWebExecutor,
    T({ role: 'EditorWebArticle', sourceTaskId: 't0' }),
    { sourceTask: T({ id: 't0', role: 'Reporter', status: 'completed', result: { judul: 'J', naskah: 'Naskah asli yang cukup panjang untuk disunting.' } }) }
  )
  assert.ok(result.naskah.length >= 150)
  assert.ok(result.ringkasanPerubahan)
  assert.equal(result.aiGenerated.role, 'EditorWebArticle')
})

test('executor Sosmed: caption + hashtag dari brief', async () => {
  const { result } = await run(editorSosmedExecutor, T({ role: 'EditorTemplateSosialMedia' }))
  assert.ok(result.caption.length >= 20)
  assert.ok(result.hashtags.length >= 2)
  assert.match(result.slotFoto, /foto/)
})

test('executor Sosmed: brief kosong → SkipTaskError', async () => {
  await assert.rejects(
    () => run(editorSosmedExecutor, T({ brief: '', role: 'EditorTemplateSosialMedia' })),
    SkipTaskError
  )
})

test('executor Reviewer: tanpa tugas selesai → SkipTaskError', async () => {
  await assert.rejects(
    () => run(reviewerExecutor, T({ role: 'Reviewer' }), { completedTasks: [] }),
    SkipTaskError
  )
})

test('executor Reviewer: ceklis QC dari tugas selesai', async () => {
  const { result } = await run(
    reviewerExecutor,
    T({ role: 'Reviewer' }),
    { completedTasks: [T({ status: 'completed', result: { naskah: 'isi' } })] }
  )
  assert.ok(Array.isArray(result.qc.checklist) && result.qc.checklist.length >= 1)
  assert.ok(['setuju', 'revisi'].includes(result.qc.rekomendasi))
  assert.match(result.catatan, /manusia/)
})

test('registry: 14 peran, tahap, dan pengelompokan', () => {
  assert.equal(AVAILABLE_ROLES.length, 14)
  assert.deepEqual(AVAILABLE_ROLES, [
    'Reporter', 'Photographer', 'Videographer', 'Audio', 'GraphicDesigner',
    'EditorVideo', 'EditorWebArticle', 'EditorFoto', 'StreamingOperator', 'PodcastOperator',
    'EditorTemplateSosialMedia', 'Reviewer', 'PublisherWeb', 'PublisherSocialMedia',
  ])
  assert.deepEqual(stageFor('Reporter'), { tahap: 1, nama: 'Produksi' })
  assert.deepEqual(stageFor('EditorWebArticle'), { tahap: 2, nama: 'Pasca Produksi' })
  assert.deepEqual(stageFor('EditorTemplateSosialMedia'), { tahap: 3, nama: 'Finalization' })
  assert.deepEqual(stageFor('Reviewer'), { tahap: 4, nama: 'Review' })
  assert.deepEqual(stageFor('PublisherSocialMedia'), { tahap: 5, nama: 'Publikasi' })
  assert.equal(stageFor('TidakAda'), null)

  const groups = roleGroups()
  assert.equal(groups.length, 5)
  assert.deepEqual(groups[0], {
    tahap: 1, nama: 'Produksi',
    roles: ['Reporter', 'Photographer', 'Videographer', 'Audio', 'GraphicDesigner'],
  })
  assert.deepEqual(groups[3], { tahap: 4, nama: 'Review', roles: ['Reviewer'] })
  assert.deepEqual(groups[4], { tahap: 5, nama: 'Publikasi', roles: ['PublisherWeb', 'PublisherSocialMedia'] })

  assert.ok(executorFor('Reporter'))
  assert.equal(executorFor('TidakAda'), null)
  assert.equal(modelFor('Photographer', ''), ROLE_MODEL_DEFAULTS.Photographer)
  assert.equal(modelFor('Reporter', 'model-global'), 'model-global')
  assert.equal(modelFor('PeranBaru', ''), 'glm-4.6')
})

test('semua 14 peran menghasilkan hasil valid berprovenance (mock)', async () => {
  for (const role of AVAILABLE_ROLES) {
    const deps = {}
    if (role === 'EditorWebArticle') {
      deps.sourceTask = T({
        id: 't0', status: 'completed',
        result: { judul: 'J', naskah: 'Naskah asli yang cukup panjang untuk disunting lebih lanjut.' },
      })
    }
    if (role === 'Reviewer') {
      deps.completedTasks = [T({ status: 'completed', result: { naskah: 'isi' } })]
    }
    const { result, provenance } = await run(executorFor(role), T({ role }), deps)
    assert.ok(result.aiGenerated, role + ': tanpa provenance')
    assert.equal(result.aiGenerated.agent, 'flows-agent', role)
    assert.equal(result.aiGenerated.role, role, role)
    assert.equal(provenance.role, role, role)
    const isi = Object.keys(result).filter((k) => !['aiGenerated', 'catatan'].includes(k))
    assert.ok(isi.length >= 1, role + ': hasil tanpa isi')
  }
})

test('peran baru Tahap 1 — Produksi: Photographer/Videographer/Audio/GraphicDesigner', async () => {
  const foto = await run(executorFor('Photographer'), T({ role: 'Photographer' }))
  assert.ok(foto.result.shotList.length >= 3)
  assert.ok(foto.result.catatanTeknis.length >= 10)
  assert.match(foto.result.catatan, /manusia/)

  const video = await run(executorFor('Videographer'), T({ role: 'Videographer' }))
  assert.ok(video.result.shotList.length >= 3)
  assert.ok(video.result.durasiTarget.length >= 2)

  const audio = await run(executorFor('Audio'), T({ role: 'Audio' }))
  assert.ok(audio.result.kebutuhanAudio.length >= 3)

  const desain = await run(executorFor('GraphicDesigner'), T({ role: 'GraphicDesigner' }))
  assert.ok(desain.result.konsepDesain.length >= 20)
  assert.ok(desain.result.ukuranOutput.length >= 2)
})

test('peran baru Tahap 2 — Pasca Produksi: EditorVideo/EditorFoto/Streaming/Podcast', async () => {
  const video = await run(executorFor('EditorVideo'), T({ role: 'EditorVideo' }))
  assert.ok(video.result.outlineEditing.length >= 3)

  const foto = await run(executorFor('EditorFoto'), T({ role: 'EditorFoto' }))
  assert.ok(foto.result.urutanSeleksi.length >= 3)
  assert.ok(foto.result.catatanEditing.length >= 10)

  const siaran = await run(executorFor('StreamingOperator'), T({ role: 'StreamingOperator' }))
  assert.ok(siaran.result.pengumumanStreaming.length >= 30)
  assert.ok(siaran.result.checklistSiaran.length >= 3)

  const podcast = await run(executorFor('PodcastOperator'), T({ role: 'PodcastOperator' }))
  assert.ok(podcast.result.judulEpisode.length >= 5)
  assert.ok(podcast.result.deskripsi.length >= 40)
})

test('peran baru Tahap 5 — Publikasi: PublisherWeb/PublisherSocialMedia', async () => {
  const web = await run(executorFor('PublisherWeb'), T({ role: 'PublisherWeb' }))
  assert.ok(web.result.metaJudul.length >= 5)
  assert.ok(web.result.metaDeskripsi.length >= 40)
  assert.ok(web.result.kataKunci.length >= 2)

  const sos = await run(executorFor('PublisherSocialMedia'), T({ role: 'PublisherSocialMedia' }))
  assert.ok(sos.result.captionPublikasi.length >= 20)
  assert.ok(sos.result.waktuTerbaik.length >= 3)
  assert.ok(sos.result.hashtag.length >= 2)
})

test('peran baru: brief kosong → SkipTaskError', async () => {
  const baru = [
    'Photographer', 'Videographer', 'Audio', 'GraphicDesigner',
    'EditorVideo', 'EditorFoto', 'StreamingOperator', 'PodcastOperator',
    'PublisherWeb', 'PublisherSocialMedia',
  ]
  for (const role of baru) {
    await assert.rejects(
      () => run(executorFor(role), T({ role, brief: '' })),
      SkipTaskError,
      role + ' harus melempar SkipTaskError saat brief kosong'
    )
  }
})

test('peran baru: sumber dipakai sebagai konteks tambahan (opsional)', async () => {
  const { result } = await run(
    executorFor('PublisherWeb'),
    T({ role: 'PublisherWeb' }),
    { sourceTask: T({ id: 't0', status: 'completed', result: { judul: 'Judul Sumber', naskah: 'Naskah sumber.' } }) }
  )
  assert.ok(result.metaJudul.length >= 5)
  assert.equal(result.aiGenerated.role, 'PublisherWeb')
})
