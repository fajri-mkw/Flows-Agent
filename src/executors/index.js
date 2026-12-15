/**
 * executors/index.js — registry AI worker (peran) + metadata tahap.
 *
 * Arsitektur v5 — web asisten produksi berbasis AI worker di setiap tahap:
 *  - Tahap 1 Inisiasi & Bahan: MANAJER (manusia) menentukan jenis bahan +
 *    unggah bahan mentah, lalu AI KuratorBahan menyusun rencana produksi.
 *  - Tahap 2 Produksi: AI SPESIALIS sesuai jenis bahan mengolah bahan
 *    mentah menjadi produk (audio→teks, foto→siap publish, video→teredit,
 *    bahan→flayer/spanduk).
 *  - Tahap 3 Pasca Produksi: AI EditorKonten menyunting produk menjadi
 *    konten final siap tayang.
 *  - Tahap 4 Review: AI Reviewer merekomendasikan QC — keputusan manajer.
 *  - Tahap 5 Publikasi: AI Publisher mengemas paket siap unggah.
 */

import { kuratorBahanExecutor } from './kurator-bahan.js'
import { transkriptorExecutor } from './transkriptor.js'
import { editorFotoExecutor } from './editor-foto.js'
import { editorVideoExecutor } from './editor-video.js'
import { desainerExecutor } from './desainer.js'
import { editorKontenExecutor } from './editor-konten.js'
import { reviewerExecutor } from './reviewer.js'
import { publisherExecutor } from './publisher.js'

export const EXECUTORS = {
  // Tahap 1 — Inisiasi & Bahan (manajer unggah, AI mengkurai)
  KuratorBahan: kuratorBahanExecutor,
  // Tahap 2 — Produksi (AI spesialis sesuai jenis bahan)
  Transkriptor: transkriptorExecutor,
  EditorFoto: editorFotoExecutor,
  EditorVideo: editorVideoExecutor,
  DesainerGrafis: desainerExecutor,
  // Tahap 3 — Pasca Produksi
  EditorKonten: editorKontenExecutor,
  // Tahap 4 — Review
  Reviewer: reviewerExecutor,
  // Tahap 5 — Publikasi
  Publisher: publisherExecutor,
}

/** Nama tahap alur produksi. */
export const STAGES = {
  1: 'Inisiasi & Bahan',
  2: 'Produksi',
  3: 'Pasca Produksi',
  4: 'Review',
  5: 'Publikasi',
}

/** Jenis bahan mentah yang ditentukan manajer saat inisiasi. */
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

/** Manajer — satu-satunya pengguna manusia: inisiasi + unggah bahan + keputusan. */
export const MANAGER_INFO = {
  peran: 'Manajer',
  jenis: 'manusia',
  tugas:
    'Menentukan jenis bahan + mengunggah bahan mentah saat inisiasi, memilih kebutuhan output, ' +
    'memutuskan QC (setuju/revisi), dan menekan tombol unggah produk di kanal. Seluruh pekerjaan ' +
    'produksi dikerjakan AI worker tahap demi tahap.',
}

/** Model default per peran (teks = GLM-4.6). */
export const ROLE_MODEL_DEFAULTS = {
  KuratorBahan: 'glm-4.6',
  Transkriptor: 'glm-4.6',
  EditorFoto: 'glm-4.6',
  EditorVideo: 'glm-4.6',
  DesainerGrafis: 'glm-4.6',
  EditorKonten: 'glm-4.6',
  Reviewer: 'glm-4.6',
  Publisher: 'glm-4.6',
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
 * (manajer) dan bagian AI (kurator, spesialis, editor konten, reviewer,
 * publisher).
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
      manusia: [MANAGER_INFO],
      ai: aiPerTahap[1] || [],
    },
    {
      tahap: 2,
      nama: STAGES[2],
      manusia: [
        {
          peran: MANAGER_INFO.peran,
          tugas: 'Menyediakan bahan lewat unggahan — AI spesialis tanpa bahan otomatis melewatkan tugasnya.',
        },
      ],
      ai: aiPerTahap[2] || [],
    },
    {
      tahap: 3,
      nama: STAGES[3],
      manusia: [],
      ai: aiPerTahap[3] || [],
    },
    {
      tahap: 4,
      nama: STAGES[4],
      manusia: [
        {
          peran: MANAGER_INFO.peran,
          tugas: 'Keputusan akhir QC (setuju/revisi) — pengaman sistem memaksa AI hanya merekomendasikan.',
        },
      ],
      ai: aiPerTahap[4] || [],
    },
    {
      tahap: 5,
      nama: STAGES[5],
      manusia: [
        {
          peran: MANAGER_INFO.peran,
          tugas: 'Menekan tombol unggah paket publikasi di CMS/sosmed & memantau tayangan.',
        },
      ],
      ai: aiPerTahap[5] || [],
    },
  ]
}
