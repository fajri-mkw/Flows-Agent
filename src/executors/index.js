/**
 * executors/index.js — registry AI worker (peran) + model default per peran.
 *
 * "AI terbaik untuk setiap peran": model default dipilih sesuai jenis
 * pekerjaannya, dan dapat diganti global via env AI_MODEL atau per
 * penyedia (AI_PROVIDER / AI_BASE_URL).
 */

import { reporterExecutor } from './reporter.js'
import { editorWebExecutor } from './editor-web.js'
import { editorSosmedExecutor } from './editor-sosmed.js'
import { reviewerExecutor } from './reviewer.js'

export const EXECUTORS = {
  Reporter: reporterExecutor,
  EditorWebArticle: editorWebExecutor,
  EditorTemplateSosialMedia: editorSosmedExecutor,
  Reviewer: reviewerExecutor,
}

/** Peran yang tersedia untuk dipilih di dashboard/API. */
export const AVAILABLE_ROLES = Object.keys(EXECUTORS)

/** Model default per peran (teks = GLM-4.6; visi dijadwalkan v1.1). */
export const ROLE_MODEL_DEFAULTS = {
  Reporter: 'glm-4.6',
  EditorWebArticle: 'glm-4.6',
  EditorTemplateSosialMedia: 'glm-4.6',
  Reviewer: 'glm-4.6',
}

/** Model global override (env AI_MODEL) menang atas default per peran. */
export function modelFor(role, globalModel) {
  return String(globalModel || '').trim() || ROLE_MODEL_DEFAULTS[role] || 'glm-4.6'
}

/** Ambil executor untuk sebuah peran, atau null bila tidak ada. */
export function executorFor(role) {
  return EXECUTORS[role] || null
}
