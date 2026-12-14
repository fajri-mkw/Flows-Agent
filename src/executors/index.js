/**
 * executors/index.js — registry AI worker (peran) + metadata tahap.
 *
 * Peta peran mengikuti alur produksi kehumasan lima tahap:
 *  1 Produksi → 2 Pasca Produksi → 3 Finalization → 4 Review →
 *  5 Publikasi. Setiap peran punya executor dengan prompt khusus,
 *  dan model default per peran (dapat diganti global via env AI_MODEL).
 */

import { reporterExecutor } from './reporter.js'
import { editorWebExecutor } from './editor-web.js'
import { editorSosmedExecutor } from './editor-sosmed.js'
import { reviewerExecutor } from './reviewer.js'
import { photographerExecutor } from './photographer.js'
import { videographerExecutor } from './videographer.js'
import { audioExecutor } from './audio.js'
import { graphicDesignerExecutor } from './graphic-designer.js'
import { editorVideoExecutor } from './editor-video.js'
import { editorFotoExecutor } from './editor-foto.js'
import { streamingOperatorExecutor } from './streaming-operator.js'
import { podcastOperatorExecutor } from './podcast-operator.js'
import { publisherWebExecutor } from './publisher-web.js'
import { publisherSocialMediaExecutor } from './publisher-socialmedia.js'

export const EXECUTORS = {
  // Tahap 1 — Produksi
  Reporter: reporterExecutor,
  Photographer: photographerExecutor,
  Videographer: videographerExecutor,
  Audio: audioExecutor,
  GraphicDesigner: graphicDesignerExecutor,
  // Tahap 2 — Pasca Produksi
  EditorVideo: editorVideoExecutor,
  EditorWebArticle: editorWebExecutor,
  EditorFoto: editorFotoExecutor,
  StreamingOperator: streamingOperatorExecutor,
  PodcastOperator: podcastOperatorExecutor,
  // Tahap 3 — Finalization
  EditorTemplateSosialMedia: editorSosmedExecutor,
  // Tahap 4 — Review
  Reviewer: reviewerExecutor,
  // Tahap 5 — Publikasi
  PublisherWeb: publisherWebExecutor,
  PublisherSocialMedia: publisherSocialMediaExecutor,
}

/** Nama tahap produksi (mengikuti alur kerja kehumasan). */
export const STAGES = {
  1: 'Produksi',
  2: 'Pasca Produksi',
  3: 'Finalization',
  4: 'Review',
  5: 'Publikasi',
}

/** Peran → nomor tahap. */
export const ROLE_STAGE = Object.fromEntries(
  Object.entries(EXECUTORS).map(([role, ex]) => [role, ex.stage])
)

/** Peran yang tersedia untuk dipilih di dashboard/API. */
export const AVAILABLE_ROLES = Object.keys(EXECUTORS)

/** Metadata tahap sebuah peran: {tahap, nama} atau null. */
export function stageFor(role) {
  const tahap = ROLE_STAGE[role]
  if (!tahap) return null
  return { tahap, nama: STAGES[tahap] }
}

/** Daftar peran dikelompokkan per tahap (untuk dropdown/API). */
export function roleGroups() {
  return Object.entries(STAGES).map(([tahap, nama]) => ({
    tahap: Number(tahap),
    nama,
    roles: AVAILABLE_ROLES.filter((r) => ROLE_STAGE[r] === Number(tahap)),
  }))
}

/** Model default per peran (teks = GLM-4.6; visi dijadwalkan v2.2). */
export const ROLE_MODEL_DEFAULTS = {
  Reporter: 'glm-4.6',
  Photographer: 'glm-4.6',
  Videographer: 'glm-4.6',
  Audio: 'glm-4.6',
  GraphicDesigner: 'glm-4.6',
  EditorVideo: 'glm-4.6',
  EditorWebArticle: 'glm-4.6',
  EditorFoto: 'glm-4.6',
  StreamingOperator: 'glm-4.6',
  PodcastOperator: 'glm-4.6',
  EditorTemplateSosialMedia: 'glm-4.6',
  Reviewer: 'glm-4.6',
  PublisherWeb: 'glm-4.6',
  PublisherSocialMedia: 'glm-4.6',
}

/** Model global override (env AI_MODEL) menang atas default per peran. */
export function modelFor(role, globalModel) {
  return String(globalModel || '').trim() || ROLE_MODEL_DEFAULTS[role] || 'glm-4.6'
}

/** Ambil executor untuk sebuah peran, atau null bila tidak ada. */
export function executorFor(role) {
  return EXECUTORS[role] || null
}

/**
 * Profil semua AI worker untuk tab Manajemen Petugas & API /api/workers:
 * peran, tahap, fungsi, kemampuan, tugas yang tetap manusia, model, jenis.
 */
export function workerProfiles() {
  return AVAILABLE_ROLES.map((role) => {
    const ex = EXECUTORS[role]
    return {
      role,
      jenis: 'ai',
      tahap: ex.stage,
      namaTahap: STAGES[ex.stage],
      fungsi: ex.fungsi,
      kemampuan: ex.kemampuan,
      manusia: ex.manusia,
      model: ROLE_MODEL_DEFAULTS[role],
    }
  })
}

/**
 * Ringkasan pembagian peran per tahap untuk tab Manajemen Petugas:
 * apa yang dikerjakan AI, dan apa yang tetap harus manusia.
 */
export function stageDivisions() {
  const perTahap = {}
  for (const role of AVAILABLE_ROLES) {
    const ex = EXECUTORS[role]
    ;(perTahap[ex.stage] = perTahap[ex.stage] || []).push({
      role,
      tugasAI: ex.fungsi,
      tugasManusia: ex.manusia,
    })
  }
  return Object.entries(STAGES).map(([tahap, nama]) => ({
    tahap: Number(tahap),
    nama,
    ai: perTahap[Number(tahap)] || [],
  }))
}
