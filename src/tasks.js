/**
 * tasks.js — inti eksekusi AI worker atas sebuah tugas.
 *
 * Alur: resolusi mode (dengan pengaman Reviewer) → rakit dependensi
 * (tugas sumber, tugas selesai untuk reviewer) → jalankan executor
 * lewat penyedia AI → hasil berprovenance disimpan sesuai mode:
 *  - ai     : status 'completed'
 *  - shadow : status tetap 'pending', hasil ditandai draft:true
 *  - human  : AI tidak dijalankan sama sekali
 */

import { executorFor, modelFor } from './executors/index.js'
import { runExecutor, SkipTaskError } from './executors/base.js'
import { createProvider } from './providers/index.js'
import { getTask, listTasks, listMaterialsByProject } from './db.js'

/** Kesalahan input pengguna (HTTP 400). */
export class UserError extends Error {
  constructor(message) {
    super(message)
    this.name = 'UserError'
  }
}

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on'])

/**
 * Resolusi mode akhir sebuah tugas. Pengaman: Reviewer mode 'ai'
 * diturunkan ke 'shadow' kecuali env ALLOW_REVIEWER_AI eksplisit.
 */
export function resolveMode(task, env) {
  const mode = String(task.mode || 'shadow')
  if (
    mode === 'ai' &&
    task.role === 'Reviewer' &&
    !TRUE_VALUES.has(String(env?.ALLOW_REVIEWER_AI || '').toLowerCase())
  ) {
    return 'shadow'
  }
  return mode
}

/** Base URL default per penyedia (endpoint OpenAI-compatible). */
const PROVIDER_BASE_URLS = {
  zai: 'https://api.z.ai/api/paas/v4',
  openai: 'https://api.openai.com/v1',
}

/** Penyedia AI dari env, dengan fallback aman ke mock. */
export function createProviderFromEnv(env) {
  const provider = String(env.AI_PROVIDER || 'mock').toLowerCase()
  const apiKey = String(env.AI_API_KEY || '')
  if (provider !== 'mock' && !apiKey) {
    // Tanpa kunci: jangan gagal — pakai mock agar percobaan tetap jalan
    return { provider: createProvider({ provider: 'mock' }), fellBackToMock: true }
  }
  const baseUrl = String(env.AI_BASE_URL || PROVIDER_BASE_URLS[provider] || '').replace(/\/+$/, '')
  if (provider !== 'mock' && !baseUrl) {
    throw new UserError('AI_BASE_URL wajib diisi untuk penyedia custom.')
  }
  return {
    provider: createProvider({ provider, baseUrl, apiKey }),
    fellBackToMock: false,
  }
}

/**
 * Jalankan AI worker untuk satu tugas.
 * @param {{db:object, task:object, env:object, deps?:{sourceTask:object|null,
 *   completedTasks:object[]}}} opts — deps opsional menggantikan resolusi
 *   otomatis (dipakai pipeline agar sumber/review terbatas satu proyek).
 * @returns {Promise<{status:string, result:object|null,
 *   skipped?:string}>} pembaruan yang harus disimpan worker
 * @throws {SkipTaskError} bila konteks kurang (sumber belum ada, dsb.)
 */
export async function runTask({ db, task, env, deps }) {
  const executor = executorFor(task.role)
  if (!executor) {
    throw new UserError(`Peran "${task.role}" tidak dikenal — pilih peran yang tersedia.`)
  }

  const mode = resolveMode(task, env)
  if (mode === 'human') {
    return {
      status: task.status,
      result: task.result,
      skipped: 'Mode human — tugas dikerjakan manusia, AI tidak dijalankan.',
    }
  }

  let sourceTask
  let completedTasks
  let materials
  if (deps) {
    sourceTask = deps.sourceTask || null
    completedTasks = deps.completedTasks || []
    materials = deps.materials || []
  } else {
    sourceTask = task.sourceTaskId ? await getTask(db, task.sourceTaskId) : null
    if (task.sourceTaskId && !sourceTask) {
      throw new UserError('Tugas sumber tidak ditemukan.')
    }
    completedTasks = await listTasks(db, { status: 'completed', limit: 50 })
    materials = task.projectId ? await listMaterialsByProject(db, task.projectId) : []
  }

  const { provider: aiProvider, fellBackToMock } = createProviderFromEnv(env)
  const model = modelFor(task.role, env.AI_MODEL)

  const { result } = await runExecutor({
    executor,
    task,
    deps: { sourceTask, completedTasks, materials },
    provider: aiProvider,
    model,
    resolvedMode: mode,
  })

  if (fellBackToMock) {
    result.aiGenerated = {
      ...result.aiGenerated,
      warning: 'AI_API_KEY belum disetel — hasil ini dibuat penyedia mock (placeholder).',
    }
  }

  if (mode === 'ai') {
    return { status: 'completed', result }
  }
  return { status: 'pending', result: { ...result, draft: true } }
}

export { SkipTaskError }
