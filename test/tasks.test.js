import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveMode, createProviderFromEnv, runTask, UserError } from '../src/tasks.js'
import { createFakeD1, testEnv } from './helpers.js'
import { insertTask, getTask, updateTask } from '../src/db.js'

const T = (over = {}) => ({
  id: 't1', title: 'Rapat Koordinasi Tahunan',
  brief: 'Evaluasi kinerja tahunan dan rencana kerja unit kehumasan.',
  role: 'Reporter', mode: 'shadow', status: 'pending',
  sourceTaskId: null, result: null, createdAt: 1, updatedAt: 1,
  ...over,
})

test('resolveMode: pengaman Reviewer — ai turun ke shadow', () => {
  const env = testEnv()
  assert.equal(resolveMode(T({ role: 'Reviewer', mode: 'ai' }), env), 'shadow')
  env.ALLOW_REVIEWER_AI = 'true'
  assert.equal(resolveMode(T({ role: 'Reviewer', mode: 'ai' }), env), 'ai')
  // peran lain tidak terpengaruh
  assert.equal(resolveMode(T({ mode: 'ai' }), env), 'ai')
})

test('createProviderFromEnv: fallback mock tanpa kunci', () => {
  const { provider, fellBackToMock } = createProviderFromEnv(
    testEnv({ AI_PROVIDER: 'zai', AI_API_KEY: '' })
  )
  assert.equal(provider.name, 'mock')
  assert.equal(fellBackToMock, true)

  const ok = createProviderFromEnv(testEnv({ AI_PROVIDER: 'zai', AI_API_KEY: 'kunci' }))
  assert.equal(ok.provider.name, 'zai')
  assert.equal(ok.fellBackToMock, false)
})

test('runTask: mode human tidak menjalankan AI', async () => {
  const db = createFakeD1()
  const task = T({ mode: 'human' })
  await insertTask(db, task)
  const out = await runTask({ db, task, env: testEnv({ DB: db }) })
  assert.equal(out.skipped, 'Mode human — tugas dikerjakan manusia, AI tidak dijalankan.')
  assert.equal(out.status, 'pending')
  assert.equal(out.result, null)
})

test('runTask: peran tidak dikenal → UserError', async () => {
  const db = createFakeD1()
  const task = T({ role: 'Alien' })
  await insertTask(db, task)
  await assert.rejects(() => runTask({ db, task, env: testEnv({ DB: db }) }), UserError)
})

test('runTask: shadow menghasilkan draf (pending) dengan penanda draft', async () => {
  const db = createFakeD1()
  const task = T({ mode: 'shadow' })
  await insertTask(db, task)
  const out = await runTask({ db, task, env: testEnv({ DB: db }) })
  assert.equal(out.status, 'pending')
  assert.equal(out.result.draft, true)
  assert.equal(out.result.aiGenerated.mode, 'shadow')
  assert.ok(out.result.naskah)
})

test('runTask: ai menyelesaikan tugas dengan provenance', async () => {
  const db = createFakeD1()
  const task = T({ mode: 'ai' })
  await insertTask(db, task)
  const out = await runTask({ db, task, env: testEnv({ DB: db }) })
  assert.equal(out.status, 'completed')
  assert.ok(!out.result.draft)
  assert.equal(out.result.aiGenerated.agent, 'flows-agent')
})

test('runTask: editor tanpa naskah sumber → SkipTaskError', async () => {
  const db = createFakeD1()
  const task = T({ role: 'EditorWebArticle', sourceTaskId: 't0' })
  await insertTask(db, task)
  // tugas sumber tidak punya naskah
  await insertTask(db, T({ id: 't0', role: 'Reporter', status: 'completed', result: { link: 'https://x' } }))
  await assert.rejects(() => runTask({ db, task, env: testEnv({ DB: db }) }), { name: 'SkipTaskError' })
})

test('runTask: editor dengan sumber ber-naskah berhasil', async () => {
  const db = createFakeD1()
  // insertTask selalu menyimpan result NULL (tugas baru) — set hasil
  // tugas sumber lewat updateTask seperti alur nyata.
  await insertTask(db, T({ id: 't0', role: 'Reporter' }))
  await updateTask(db, 't0', {
    status: 'completed',
    result: { judul: 'J', naskah: 'Naskah asli yang panjang dan layak untuk disunting lebih lanjut.' },
  })
  const task = T({ role: 'EditorWebArticle', sourceTaskId: 't0' })
  await insertTask(db, task)
  const out = await runTask({ db, task, env: testEnv({ DB: db }) })
  assert.ok(out.result.naskah.length >= 150)
})

test('runTask: reviewer mengambil tugas selesai sebagai konteks', async () => {
  const db = createFakeD1()
  await insertTask(db, T({ id: 't0', status: 'completed', result: { naskah: 'isi' } }))
  const task = T({ role: 'Reviewer', mode: 'ai' })
  await insertTask(db, task)
  // pengaman memaksa shadow walau mode ai
  const out = await runTask({ db, task, env: testEnv({ DB: db }) })
  assert.equal(out.status, 'pending')
  assert.equal(out.result.draft, true)
  assert.ok(out.result.qc.checklist.length >= 1)
})

test('db: updateTask mengubah kolom yang diberikan saja', async () => {
  const db = createFakeD1()
  const task = T({ id: 't9' })
  await insertTask(db, task)
  await updateTask(db, 't9', { status: 'completed', result: { naskah: 'x' } })
  const after = await getTask(db, 't9')
  assert.equal(after.status, 'completed')
  assert.deepEqual(after.result, { naskah: 'x' })
  assert.equal(after.title, task.title, 'judul tidak ikut berubah')
})
