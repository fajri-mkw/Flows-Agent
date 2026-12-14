/**
 * pipeline.js — inisiasi proyek & orkestrasi AI worker per tahap produksi.
 *
 * Admin (satu-satunya manusia) menginisiasi proyek dengan memilih AI
 * worker untuk tiap tahap. Para worker langsung bertugas berurutan:
 * Tahap 1 Produksi → 2 Pasca Produksi → 3 Finalization → 4 Review →
 * 5 Publikasi. Gerbang Reviewer: rekomendasi "setuju" (dipra-setujui
 * admin saat inisiasi) melanjutkan otomatis; "revisi" menghentikan
 * proyek pada status menunggu-tinjauan sampai admin memutuskan.
 */

import { AVAILABLE_ROLES, ROLE_STAGE, STAGES } from './executors/index.js'
import { runTask, UserError, SkipTaskError } from './tasks.js'
import {
  getProject,
  getTask,
  insertProject,
  insertTask,
  listProjects,
  listTasksByProject,
  updateProject,
  updateTask,
  deleteProject,
} from './db.js'

/**
 * Preferensi tugas sumber per peran (di dalam satu proyek).
 * EditorFoto memakai shot list Photographer, PublisherWeb memakai naskah
 * EditorWebArticle, dst.
 */
const SOURCE_PREFERENCE = {
  EditorVideo: ['Videographer', 'Reporter'],
  EditorWebArticle: ['Reporter'],
  EditorFoto: ['Photographer', 'Videographer'],
  EditorTemplateSosialMedia: ['EditorWebArticle', 'Reporter'],
  PodcastOperator: ['EditorWebArticle', 'Reporter'],
  PublisherWeb: ['EditorWebArticle', 'Reporter'],
  PublisherSocialMedia: ['EditorTemplateSosialMedia', 'Reporter'],
}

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

/** Tugas sumber terbaik untuk sebuah peran dari tugas-tugas proyek. */
export function pickSource(role, projectTasks) {
  const selesai = projectTasks.filter((t) => t.status === 'completed' && t.result)
  const preferensi = SOURCE_PREFERENCE[role] || []
  for (const sumberRole of preferensi) {
    const kandidat = selesai.find((t) => t.role === sumberRole)
    if (kandidat) return kandidat
  }
  // tanpa preferensi khusus: tugas selesai terakhir proyek
  return selesai.length ? selesai[selesai.length - 1] : null
}

function validateArray(nilai, maks, label) {
  if (!Array.isArray(nilai)) return []
  return [...new Set(nilai.map((s) => String(s).trim()).filter(Boolean))].slice(0, maks)
}

/** Validasi & normalisasi assignments {tahap: [peran]}. */
export function normalizeAssignments(raw, fastTrack) {
  const perTahap = {}
  for (let tahap = 1; tahap <= 5; tahap++) {
    const daftar = Array.isArray(raw?.[tahap]) || Array.isArray(raw?.[String(tahap)])
      ? raw[tahap] || raw[String(tahap)]
      : []
    perTahap[tahap] = [...new Set(daftar.map(String))].filter((r) => AVAILABLE_ROLES.includes(r))
  }
  if (fastTrack) {
    // Fast Track: hanya Tahap 5 (Publikasi) yang dikerjakan — Tahap 1-4 dilewati
    for (let tahap = 1; tahap <= 4; tahap++) perTahap[tahap] = []
    if (perTahap[5].length === 0) {
      throw new UserError('Fast Track: pilih minimal satu petugas Tahap 5 (Publikasi).')
    }
    return perTahap
  }
  const kosong = []
  for (let tahap = 1; tahap <= 5; tahap++) {
    if (perTahap[tahap].length === 0) kosong.push(`Tahap ${tahap} (${STAGES[tahap]})`)
  }
  if (kosong.length) {
    throw new UserError(
      `Wajib memilih petugas di setiap tahapan! Tahap yang belum memiliki petugas: ${kosong.join(', ')}. ` +
        'Alur kerja akan terhambat jika ada tahapan tanpa petugas.'
    )
  }
  return perTahap
}

/** Inisiasi proyek: simpan proyek + buat tugas per petugas terpilih. */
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
  const fastTrack = Boolean(body.fastTrack)
  const assignments = normalizeAssignments(body.assignments, fastTrack)

  const now = Date.now()
  const project = {
    id: crypto.randomUUID(),
    title,
    unit: String(body.unit).trim().slice(0, 200),
    tempat: String(body.tempat).trim().slice(0, 200),
    waktu: String(body.waktu).trim().slice(0, 60),
    picName: String(body.picName).trim().slice(0, 120),
    picWhatsapp: String(body.picWhatsapp).trim().slice(0, 40),
    jenisKegiatan: validateArray(body.jenisKegiatan, 8, 'jenis kegiatan'),
    kebutuhan: validateArray(body.kebutuhan, 15, 'kebutuhan output'),
    fastTrack,
    status: 'berjalan',
    currentStage: 0,
    createdAt: now,
    updatedAt: now,
  }
  await insertProject(db, project)

  const brief = composeBrief(project)
  for (let tahap = 1; tahap <= 5; tahap++) {
    for (const role of assignments[tahap]) {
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
  }
  return projectDetail(db, project.id)
}

/** Semua tugas proyek sudah selesai/dilewati? */
function tahapSelesai(tasks, tahap) {
  return tasks
    .filter((t) => ROLE_STAGE[t.role] === tahap)
    .every((t) => t.status === 'completed' || t.status === 'skipped')
}

/** Jalankan satu tahap produksi proyek. */
export async function runStage(db, env, projectId, tahap) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  tahap = Number(tahap)
  if (!(tahap >= 1 && tahap <= 5)) throw new UserError('Tahap harus 1-5.')

  const semua = await listTasksByProject(db, projectId)
  if (project.status === 'menunggu-tinjauan' && tahap === 5) {
    throw new UserError('Proyek menunggu keputusan admin atas QC Reviewer — gunakan lanjutkan publikasi.')
  }
  for (let m = 1; m < tahap; m++) {
    if (!tahapSelesai(semua, m)) {
      throw new UserError(`Tahap ${m} (${STAGES[m]}) belum selesai — jalankan berurutan.`)
    }
  }

  const tugasTahap = semua.filter(
    (t) => ROLE_STAGE[t.role] === tahap && t.status === 'pending'
  )
  for (const task of tugasTahap) {
    const terkini = await getTask(db, task.id)
    if (terkini.status !== 'pending') continue
    try {
      const deps = {
        sourceTask: pickSource(task.role, semua),
        completedTasks: semua.filter((t) => t.status === 'completed'),
      }
      const update = await runTask({ db, task: terkini, env, deps })
      if (update.skipped) {
        await updateTask(db, task.id, {
          status: 'skipped',
          result: { skippedReason: update.skipped },
        })
        continue
      }
      // Reviewer (shadow): gerbang keputusan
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
  const akhir = await getProject(db, projectId)
  const semuaAkhir = await listTasksByProject(db, projectId)
  if (akhir.status !== 'menunggu-tinjauan' && semuaAkhir.every((t) => t.status !== 'pending')) {
    await updateProject(db, projectId, { status: 'selesai' })
  }
  return projectDetail(db, projectId)
}

/** Admin melanjutkan proyek setelah QC 'revisi': setujui & jalankan publikasi. */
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
  const masihAdaTahap5 = semua.some((t) => ROLE_STAGE[t.role] === 5 && t.status === 'pending')
  if (masihAdaTahap5) {
    return runStage(db, env, projectId, 5)
  }
  const semuaAkhir = await listTasksByProject(db, projectId)
  if (semuaAkhir.every((t) => t.status !== 'pending')) {
    await updateProject(db, projectId, { status: 'selesai' })
  }
  return projectDetail(db, projectId)
}

/** Detail proyek: data + tugas (dengan tahap) + progres per tahap. */
export async function projectDetail(db, projectId) {
  const project = await getProject(db, projectId)
  if (!project) return null
  const tasks = await listTasksByProject(db, projectId)
  const withStage = tasks.map((t) => ({
    ...t,
    stage: ROLE_STAGE[t.role] ? { tahap: ROLE_STAGE[t.role], nama: STAGES[ROLE_STAGE[t.role]] } : null,
  }))
  const progres = Object.entries(STAGES).map(([tahap, nama]) => {
    const tugas = withStage.filter((t) => t.stage?.tahap === Number(tahap))
    return {
      tahap: Number(tahap),
      nama,
      total: tugas.length,
      completed: tugas.filter((t) => t.status === 'completed').length,
      skipped: tugas.filter((t) => t.status === 'skipped').length,
      pending: tugas.filter((t) => t.status === 'pending').length,
    }
  })
  return { project, tasks: withStage, progres }
}

/** Daftar proyek + ringkasan progres. */
export async function listProjectSummaries(db) {
  const projects = await listProjects(db)
  const hasil = []
  for (const p of projects) {
    const tasks = await listTasksByProject(db, p.id)
    hasil.push({
      ...p,
      totalTugas: tasks.length,
      selesai: tasks.filter((t) => t.status === 'completed').length,
      dilewati: tasks.filter((t) => t.status === 'skipped').length,
      pending: tasks.filter((t) => t.status === 'pending').length,
    })
  }
  return hasil
}

export { deleteProject }
