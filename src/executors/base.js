/**
 * executors/base.js — alur baku setiap AI worker (peran).
 *
 * Kontrak executor mandiri:
 *  - buildContext(task, deps) : rakit konteks dari tugas & lingkungan
 *    (task = {title, brief, role, mode, ...}; deps = {sourceTask,
 *    completedTasks}). Boleh melempar SkipTaskError bila konteks kurang.
 *  - buildMessages(ctx)       : pesan chat (system + user) untuk penyedia AI.
 *  - parseOutput(out)         : validasi & normalisasi keluaran JSON model.
 *  - buildResult(output, ctx) : objek hasil yang disimpan ke tugas.
 */

import { extractJson } from '../providers/openai-compatible.js'
import { buildProvenance, withProvenance } from '../provenance.js'

/**
 * Tanda tugas sengaja dilewati dengan alasan sah (mis. naskah sumber
 * belum ada). Pemanggil mencatatnya sebagai skip, bukan error.
 */
export class SkipTaskError extends Error {
  constructor(reason) {
    super(reason)
    this.name = 'SkipTaskError'
  }
}

/**
 * Jalankan satu executor terhadap satu tugas.
 * @param {{executor:object, task:object, deps:{sourceTask?:object,
 *   completedTasks:object[]}, provider:object, model:string,
 *   resolvedMode:'ai'|'shadow'}} opts
 * @returns {Promise<{result:object, provenance:object, raw:string}>}
 */
export async function runExecutor({ executor, task, deps, provider, model, resolvedMode }) {
  const context = executor.buildContext(task, deps)
  const messages = executor.buildMessages(context)
  const raw = await provider.chat({
    model,
    messages,
    temperature: executor.temperature ?? 0.4,
    maxTokens: executor.maxTokens,
  })
  const output = executor.parseOutput(extractJson(raw))
  const provenance = buildProvenance({
    role: executor.role,
    model,
    provider: provider.name,
    mode: resolvedMode,
    promptVersion: executor.promptVersion,
  })
  const result = withProvenance(executor.buildResult(output, context), provenance)
  return { result, provenance, raw }
}
