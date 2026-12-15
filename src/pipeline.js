/**
 * pipeline.js — inisiasi proyek & orkestrasi alur produksi v4.
 *
 * Pembagian peran berdasar spesialisasi:
 *  - Tahap 1 Pengumpulan Bahan (MANUSIA): petugas lapangan merekam &
 *    menyerahkan bahan mentah (audio/foto/video/desain) — didaftarkan
 *    admin lewat tab Bahan Mentah.
 *  - Tahap 2 Produksi (AI): 4 spesialis mengolah bahan mentahnya menjadi
 *    produk jadi; spesialis tanpa bahan otomatis dilewati dengan alasan.
 *  - Tahap 3 Review (AI rekomendasi + MANUSIA keputusan): gerbang Reviewer.
 *  - Tahap 4 Publikasi (MANUSIA): admin menegaskan produk siap diunggah.
 */

import { AVAILABLE_ROLES, EXECUTORS, ROLE_STAGE, STAGES, JENIS_BAHAN } from './executors/index.js'
import { runTask, UserError, SkipTaskError } from './tasks.js'
import {
  getProject,
  getTask,
  insertProject,
  insertTask,
  insertMaterial,
  listProjects,
  listTasksByProject,
  listMaterialsByProject,
  updateProject,
  updateTask,
  updateMaterial,
  deleteProject,
} from './db.js'

/** Brief tiap tugas dirakit dari data proyek (paritas form inisiasi). */
export function composeBrief(p) {
  const bagian = [
    `Kegiatan: ${p.title}`,
    p.unit && `Unit pemohon: ${p.unit}`,
    p.waktu && `Waktu pelaksanaan: ${p.waktu}`,
    p.tempat && `Tempat/lokasi: ${p.tempat}`,
    (p.picName || p.picWhatsapp) && `PIC: ${p.picName}${p.picWhatsapp ? ' (' + p.picWhatsapp + ')' : ''}`,
    p.jenisKegiatan.length && `Jenis kegiatan: ${p.jenisKegiatan.join(', ')}`,
    p.kebutuhan.length && `Kebutuhan output: ${p.kebutuhan.join(', ')}`,
  ]
  return bagian.filter(Boolean).join('. ') + '.'
}

function validateArray(nilai, maks) {
  if (!Array.isArray(nilai)) return []
  return [...new Set(nilai.map((s) => String(s).trim()).filter(Boolean))].slice(0, maks)
}

/**
 * Inisiasi proyek: simpan data kegiatan + buat tugas untuk seluruh AI
 * spesialis produksi (Tahap 2) dan Reviewer (Tahap 3). Petugas tidak lagi
 * dipilih satu per satu — pembagian mengikuti spesialisasi bahan.
 */
export async function initiateProject(db, body) {
  const title = String(body.title || '').trim()
  if (title.length < 3 || title.length > 200) {
    throw new UserError('Judul proyek wajib 3-200 karakter.')
  }
  const wajib = [
    ['unit', 'Unit pemohon'],
    ['tempat', 'Tempat/lokasi'],
    ['waktu', 'Waktu pelaksanaan'],
    ['picName', 'Nama PIC'],
    ['picWhatsapp', 'No. WhatsApp PIC'],
  ]
  for (const [k, label] of wajib) {
    if (!String(body[k] || '').trim()) throw new UserError(`${label} wajib diisi.`)
  }

  const now = Date.now()
  const project = {
    id: crypto.randomUUID(),
    title,
    unit: String(body.unit).trim().slice(0, 200),
    tempat: String(body.tempat).trim().slice(0, 200),
    waktu: String(body.waktu).trim().slice(0, 60),
    picName: String(body.picName).trim().slice(0, 120),
    picWhatsapp: String(body.picWhatsapp).trim().slice(0, 40),
    jenisKegiatan: validateArray(body.jenisKegiatan, 8),
    kebutuhan: validateArray(body.kebutuhan, 15),
    fastTrack: false,
    status: 'berjalan',
    currentStage: 0,
    createdAt: now,
    updatedAt: now,
  }
  await insertProject(db, project)

  const brief = composeBrief(project)
  for (const role of AVAILABLE_ROLES) {
    await insertTask(db, {
      id: crypto.randomUUID(),
      title: `${project.title} — ${role}`,
      brief,
      role,
      mode: 'ai',
      status: 'pending',
      sourceTaskId: null,
      projectId: project.id,
      result: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
  }
  return projectDetail(db, project.id)
}

/**
 * Daftarkan bahan mentah dari petugas lapangan (manusia) ke sebuah proyek.
 * Dipanggil admin atas nama petugas lapangan; jenis wajib salah satu dari
 * JENIS_BAHAN dan nama petugas lapangan wajib diisi (bahan berasal dari
 * manusia, bukan AI).
 */
export async function registerMaterial(db, projectId, body) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  const jenis = String(body.jenis || '').trim().toLowerCase()
  if (!JENIS_BAHAN.includes(jenis)) {
    throw new UserError(`Jenis bahan harus salah satu dari: ${JENIS_BAHAN.join(', ')}.`)
  }
  const namaFile = String(body.namaFile || '').trim().slice(0, 200)
  if (namaFile.length < 1) throw new UserError('Nama file bahan wajib diisi.')
  const petugasLapangan = String(body.petugasLapangan || '').trim().slice(0, 120)
  if (petugasLapangan.length < 2) {
    throw new UserError('Nama petugas lapangan (manusia) wajib diisi — bahan mentah berasal dari lapangan.')
  }
  if (project.status !== 'berjalan') {
    throw new UserError('Bahan hanya bisa ditambahkan selama proyek berjalan.')
  }
  const now = Date.now()
  return insertMaterial(db, {
    id: crypto.randomUUID(),
    projectId,
    jenis,
    namaFile,
    keterangan: String(body.keterangan || '').trim().slice(0, 500),
    petugasLapangan,
    status: 'terdaftar',
    createdAt: now,
    updatedAt: now,
  })
}

/** Tahap 1 selesai = minimal satu bahan mentah terdaftar. */
async function tahap1Selesai(db, projectId) {
  const bahan = await listMaterialsByProject(db, projectId)
  return bahan.length > 0
}

/** Tahap s.d. N selesai? Tahap 1 = ada bahan; tahap AI = tugasnya tuntas. */
async function tahapAwalSelesai(db, semua, tahap, projectId) {
  if (tahap === 1) return tahap1Selesai(db, projectId)
  const tugas = semua.filter((t) => ROLE_STAGE[t.role] === tahap)
  return tugas.length > 0 && tugas.every((t) => t.status === 'completed' || t.status === 'skipped')
}

/** Tandai bahan satu jenis menjadi 'jadi' setelah spesialisnya tuntas. */
async function tandaiBahanJadi(db, projectId, jenis) {
  const bahan = (await listMaterialsByProject(db, projectId)).filter(
    (m) => m.jenis === jenis && m.status !== 'jadi'
  )
  for (const m of bahan) {
    await updateMaterial(db, m.id, { status: 'jadi' })
  }
}

/** Jalankan satu tahap alur produksi (1-4). */
export async function runStage(db, env, projectId, tahap) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  tahap = Number(tahap)
  if (!(tahap >= 1 && tahap <= 4)) throw new UserError('Tahap harus 1-4.')

  const semua = await listTasksByProject(db, projectId)
  if (project.status === 'menunggu-tinjauan' && tahap !== 4) {
    throw new UserError('Proyek menunggu keputusan admin atas QC Reviewer — gunakan lanjutkan publikasi.')
  }
  for (let m = 1; m < tahap; m++) {
    if (!(await tahapAwalSelesai(db, semua, m, projectId))) {
      throw new UserError(`Tahap ${m} (${STAGES[m]}) belum selesai — jalankan berurutan.`)
    }
  }

  if (tahap === 1) {
    // Gerbang manusia: petugas lapangan harus sudah menyerahkan bahan.
    if (!(await tahap1Selesai(db, projectId))) {
      throw new UserError(
        'Tahap 1 (Pengumpulan Bahan) belum ada bahan mentah — petugas lapangan belum ' +
          'menyerahkan bahan. Daftarkan bahan (audio/foto/video/desain) di tab Bahan Mentah.'
      )
    }
    const bahan = await listMaterialsByProject(db, projectId)
    for (const m of bahan.filter((x) => x.status === 'terdaftar')) {
      await updateMaterial(db, m.id, { status: 'diproses' })
    }
    await updateProject(db, projectId, { current_stage: Math.max(project.currentStage, 1) })
    return projectDetail(db, projectId)
  }

  if (tahap === 4) {
    // Gerbang manusia: admin menegaskan produk jadi siap diunggah.
    await updateProject(db, projectId, { current_stage: 4, status: 'selesai' })
    return projectDetail(db, projectId)
  }

  // Tahap 2 (produksi AI) & 3 (review AI)
  const bahanProyek = await listMaterialsByProject(db, projectId)
  const tugasTahap = semua.filter(
    (t) => ROLE_STAGE[t.role] === tahap && t.status === 'pending'
  )
  for (const task of tugasTahap) {
    const terkini = await getTask(db, task.id)
    if (terkini.status !== 'pending') continue
    try {
      const jenis = EXECUTORS[task.role]?.bahan
      const deps = {
        sourceTask: null,
        completedTasks: semua.filter((t) => t.status === 'completed'),
        materials: jenis ? bahanProyek.filter((m) => m.jenis === jenis) : bahanProyek,
      }
      const update = await runTask({ db, task: terkini, env, deps })
      if (update.skipped) {
        await updateTask(db, task.id, {
          status: 'skipped',
          result: { skippedReason: update.skipped },
        })
        continue
      }
      // Reviewer (shadow): gerbang keputusan manusia
      if (task.role === 'Reviewer' && update.status === 'pending' && update.result?.qc) {
        if (String(update.result.qc.rekomendasi) === 'setuju') {
          await updateTask(db, task.id, {
            status: 'completed',
            result: {
              ...update.result,
              draft: false,
              completedBy: 'admin',
              qcDisetujui: 'Pra-disetujui admin saat inisiasi — QC setuju, publikasi dilanjutkan otomatis.',
            },
          })
        } else {
          await updateTask(db, task.id, { status: 'pending', result: update.result })
          await updateProject(db, projectId, { status: 'menunggu-tinjauan' })
        }
        continue
      }
      await updateTask(db, task.id, { status: update.status, result: update.result })
      // spesialis tuntas → bahan jenisnya menjadi produk jadi
      if (jenis) await tandaiBahanJadi(db, projectId, jenis)
    } catch (err) {
      if (err instanceof SkipTaskError) {
        await updateTask(db, task.id, {
          status: 'skipped',
          result: { skippedReason: err.message },
        })
        continue
      }
      throw err
    }
  }

  await updateProject(db, projectId, { current_stage: Math.max(project.currentStage, tahap) })
  return projectDetail(db, projectId)
}

/** Admin melanjutkan proyek setelah QC 'revisi': setujui & tutup publikasi. */
export async function continueProject(db, env, projectId) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  if (project.status !== 'menunggu-tinjauan') {
    throw new UserError('Proyek sedang tidak menunggu tinjauan.')
  }
  const semua = await listTasksByProject(db, projectId)
  const reviewer = semua.find((t) => t.role === 'Reviewer' && t.status === 'pending')
  if (reviewer) {
    await updateTask(db, reviewer.id, {
      status: 'completed',
      result: { ...(reviewer.result || {}), draft: false, completedBy: 'human' },
    })
  }
  await updateProject(db, projectId, { status: 'berjalan' })
  return runStage(db, env, projectId, 4)
}

/** Detail proyek: data + bahan mentah + tugas (dengan tahap) + progres. */
export async function projectDetail(db, projectId) {
  const project = await getProject(db, projectId)
  if (!project) return null
  const tasks = await listTasksByProject(db, projectId)
  const materials = await listMaterialsByProject(db, projectId)
  const withStage = tasks.map((t) => ({
    ...t,
    stage: ROLE_STAGE[t.role] ? { tahap: ROLE_STAGE[t.role], nama: STAGES[ROLE_STAGE[t.role]] } : null,
  }))
  const progres = Object.entries(STAGES).map(([tahap, nama]) => {
    const nomor = Number(tahap)
    if (nomor === 1) {
      return {
        tahap: nomor,
        nama,
        total: materials.length,
        completed: materials.filter((m) => m.status === 'jadi').length,
        skipped: 0,
        pending: materials.filter((m) => m.status !== 'jadi').length,
      }
    }
    const tugas = withStage.filter((t) => t.stage?.tahap === nomor)
    return {
      tahap: nomor,
      nama,
      total: tugas.length,
      completed: tugas.filter((t) => t.status === 'completed').length,
      skipped: tugas.filter((t) => t.status === 'skipped').length,
      pending: tugas.filter((t) => t.status === 'pending').length,
    }
  })
  return { project, materials, tasks: withStage, progres }
}

/** Daftar proyek + ringkasan progres. */
export async function listProjectSummaries(db) {
  const projects = await listProjects(db)
  const hasil = []
  for (const p of projects) {
    const tasks = await listTasksByProject(db, p.id)
    const materials = await listMaterialsByProject(db, p.id)
    hasil.push({
      ...p,
      totalTugas: tasks.length,
      selesai: tasks.filter((t) => t.status === 'completed').length,
      dilewati: tasks.filter((t) => t.status === 'skipped').length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      totalBahan: materials.length,
      bahanJadi: materials.filter((m) => m.status === 'jadi').length,
    })
  }
  return hasil
}

export { deleteProject }
