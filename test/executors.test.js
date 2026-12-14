import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reporterExecutor } from '../src/executors/reporter.js'
import { editorWebExecutor } from '../src/executors/editor-web.js'
import { editorSosmedExecutor } from '../src/executors/editor-sosmed.js'
import { reviewerExecutor } from '../src/executors/reviewer.js'
import { runExecutor, SkipTaskError } from '../src/executors/base.js'
import { executorFor, modelFor, AVAILABLE_ROLES, ROLE_MODEL_DEFAULTS } from '../src/executors/index.js'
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

test('registry: peran & model', () => {
  assert.deepEqual(AVAILABLE_ROLES, [
    'Reporter', 'EditorWebArticle', 'EditorTemplateSosialMedia', 'Reviewer',
  ])
  assert.ok(executorFor('Reporter'))
  assert.equal(executorFor('TidakAda'), null)
  assert.equal(modelFor('Reporter', ''), ROLE_MODEL_DEFAULTS.Reporter)
  assert.equal(modelFor('Reporter', 'model-global'), 'model-global')
  assert.equal(modelFor('PeranBaru', ''), 'glm-4.6')
})
