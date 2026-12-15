/**
 * executors/index.js — registry AI worker (peran) + metadata tahap.
 *
 * Arsitektur v4 — pembagian peran berdasar SPESIALISASI PRODUKSI:
 *  - Tahap 1 Pengumpulan Bahan: PETUGAS LAPANGAN (manusia) menyediakan
 *    bahan mentah — audio, foto, video, bahan desain.
 *  - Tahap 2 Produksi: AI SPESIALIS mengolah bahan mentah menjadi produk
 *    jadi (audio→teks, foto→siap publish, video→teredit Short+panjang,
 *    bahan desain→flayer/spanduk).
 *  - Tahap 3 Review: AI Reviewer merekomendasikan QC — keputusan manusia.
 *  - Tahap 4 Publikasi: admin (manusia) mengunggah produk jadi.
 */

import { transkriptorExecutor } from './transkriptor.js'
import { editorFotoExecutor } from './editor-foto.js'
import { editorVideoExecutor } from './editor-video.js'
import { desainerExecutor } from './desainer.js'
import { reviewerExecutor } from './reviewer.js'

export const EXECUTORS = {
  // Tahap 2 — Produksi (AI spesialis; Tahap 1 dikerjakan petugas lapangan manusia)
  Transkriptor: transkriptorExecutor,
  EditorFoto: editorFotoExecutor,
  EditorVideo: editorVideoExecutor,
  DesainerGrafis: desainerExecutor,
  // Tahap 3 — Review
  Reviewer: reviewerExecutor,
}

/** Nama tahap alur produksi (Tahap 1 & 4 dikerjakan manusia, tanpa AI). */
export const STAGES = {
  1: 'Pengumpulan Bahan',
  2: 'Produksi',
  3: 'Review',
  4: 'Publikasi',
}

/** Jenis bahan mentah dari petugas lapangan. */
export const JENIS_BAHAN = ['audio', 'foto', 'video', 'desain']

/** Peran → nomor tahap. */
export const ROLE_STAGE = Object.fromEntries(
  Object.entries(EXECUTORS).map(([role, ex]) => [role, ex.stage])
)

/** Peran yang tersedia untuk tugas lepas di dashboard/API. */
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

/** Petugas lapangan — MANUSIA penyedia bahan mentah (bukan AI worker). */
export const FIELD_CREW = {
  peran: 'Petugas Lapangan',
  jenis: 'manusia',
  tugas:
    'Petugas manusia di lapangan merekam & menyerahkan bahan mentah (audio, foto, video, ' +
    'bahan desain) sebagai bahan kerja AI spesialis produksi.',
  perJenis: {
    audio: 'Merekam audio liputan (wawancara, sambutan, suasana).',
    foto: 'Memotret dokumentasi foto kegiatan di lokasi.',
    video: 'Merekam video mentah kegiatan dari beberapa sudut.',
    desain: 'Mengumpulkan bahan desain: logo, teks acuan, foto acuan.',
  },
}

/** Model default per peran (teks = GLM-4.6). */
export const ROLE_MODEL_DEFAULTS = {
  Transkriptor: 'glm-4.6',
  EditorFoto: 'glm-4.6',
  EditorVideo: 'glm-4.6',
  DesainerGrafis: 'glm-4.6',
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

/** Jenis bahan yang diproses sebuah peran AI spesialis ('' untuk non-spesialis). */
export function bahanFor(role) {
  return EXECUTORS[role]?.bahan || ''
}

/**
 * Profil semua AI worker untuk tab Manajemen Petugas & API /api/workers:
 * peran, tahap, spesialisasi (bahan → produk), fungsi, kemampuan, tugas
 * yang tetap manusia, model.
 */
export function workerProfiles() {
  return AVAILABLE_ROLES.map((role) => {
    const ex = EXECUTORS[role]
    return {
      role,
      jenis: 'ai',
      tahap: ex.stage,
      namaTahap: STAGES[ex.stage],
      bahan: ex.bahan || null,
      produk: ex.produk || null,
      fungsi: ex.fungsi,
      kemampuan: ex.kemampuan,
      manusia: ex.manusia,
      model: ROLE_MODEL_DEFAULTS[role],
    }
  })
}

/**
 * Pembagian peran per tahap untuk tab Manajemen Petugas: bagian MANUSIA
 * (petugas lapangan & admin) dan bagian AI (spesialis produksi + reviewer).
 */
export function stageDivisions() {
  const aiPerTahap = {}
  for (const role of AVAILABLE_ROLES) {
    const ex = EXECUTORS[role]
    ;(aiPerTahap[ex.stage] = aiPerTahap[ex.stage] || []).push({
      role,
      bahan: ex.bahan || null,
      produk: ex.produk || null,
      tugasAI: ex.fungsi,
      tugasManusia: ex.manusia,
    })
  }
  return [
    {
      tahap: 1,
      nama: STAGES[1],
      manusia: [
        { peran: FIELD_CREW.peran, tugas: FIELD_CREW.tugas },
        ...Object.entries(FIELD_CREW.perJenis).map(([jenis, tugas]) => ({
          peran: `Petugas bahan ${jenis}`,
          tugas,
        })),
      ],
      ai: [],
    },
    {
      tahap: 2,
      nama: STAGES[2],
      manusia: [
        {
          peran: FIELD_CREW.peran,
          tugas: 'Menyediakan bahan mentah — AI spesialis tanpa bahan otomatis melewatkan tugasnya.',
        },
      ],
      ai: aiPerTahap[2] || [],
    },
    {
      tahap: 3,
      nama: STAGES[3],
      manusia: [
        {
          peran: 'Admin',
          tugas: 'Keputusan akhir QC (setuju/revisi) — pengaman sistem memaksa AI hanya merekomendasikan.',
        },
      ],
      ai: aiPerTahap[3] || [],
    },
    {
      tahap: 4,
      nama: STAGES[4],
      manusia: [
        {
          peran: 'Admin',
          tugas: 'Mengunggah produk jadi (transkrip, foto, video, desain) ke web/sosmed & memantau tayangan.',
        },
      ],
      ai: [],
    },
  ]
}
