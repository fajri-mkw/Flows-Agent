/**
 * pipeline.js — inisiasi proyek & orkestrasi AI worker v5.
 *
 * Web asisten produksi berbasis AI worker di setiap tahap:
 *  - Tahap 1 Inisiasi & Bahan: manajer menentukan jenis bahan + mengunggah
 *    bahan mentah; AI KuratorBahan menyusun rencana produksi.
 *  - Tahap 2 Produksi: AI spesialis sesuai jenis bahan (audio→teks,
 *    foto→siap publish, video→teredit, bahan→flayer/spanduk); spesialis
 *    tanpa bahan otomatis dilewati dengan alasan.
 *  - Tahap 3 Pasca Produksi: AI EditorKonten menyunting produk menjadi
 *    konten final siap tayang.
 *  - Tahap 4 Review: Reviewer merekomendasikan QC — gerbang keputusan
 *    manajer (revisi menghentikan proyek sampai disetujui).
 *  - Tahap 5 Publikasi: AI Publisher mengemas paket siap unggah — proyek
 *    ditutup selesai.
 */

import {
  AVAILABLE_ROLES,
  EXECUTORS,
  ROLE_STAGE,
  STAGES,
  JENIS_BAHAN,
} from './executors/index.js'
import { runTask, UserError, SkipTaskError } from './tasks.js'
import {
  getProject,
  getTask,
  insertProject,
  insertTask,
  insertMaterial,
  insertFile,
  insertFileChunk,
  listProjects,
  listTasksByProject,
  listMaterialsByProject,
  updateProject,
  updateTask,
  updateMaterial,
  deleteProject,
} from './db.js'

/** Ukuran satu chunk bahan (byte biner) → ±64KB base64 per statement D1. */
const CHUNK_BYTES = 48 * 1024
/** Batas ukuran satu berkas bahan. */
export const MAX_FILE_BYTES = 6 * 1024 * 1024
/** Batas jumlah berkas per unggahan. */
export const MAX_FILES_PER_UPLOAD = 10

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
    p.jenisBahan && `Bahan utama (unggahan manajer): ${p.jenisBahan}`,
  ]
  return bagian.filter(Boolean).join('. ') + '.'
}

/** Preferensi tugas sumber lintas tahap (produk mengalir ke bawah). */
const SOURCE_PREF = {
  EditorKonten: [2],
  Publisher: [3, 2],
}

function validateArray(nilai, maks) {
  if (!Array.isArray(nilai)) return []
  return [...new Set(nilai.map((s) => String(s).trim()).filter(Boolean))].slice(0, maks)
}

/**
 * Inisiasi proyek: manajer mengisi data kegiatan + menentukan jenis bahan.
 * Tugas langsung dibuat untuk seluruh AI worker rantai produksi (Tahap 1-5);
 * spesialis yang tidak sesuai bahan otomatis dilewati saat tahapnya berjalan.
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
  const jenisBahan = String(body.jenisBahan || '').trim().toLowerCase()
  if (!JENIS_BAHAN.includes(jenisBahan)) {
    throw new UserError(`Jenis bahan wajib dipilih: ${JENIS_BAHAN.join(', ')}.`)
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
    jenisBahan,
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

/** Validasi inti sebuah bahan (dipakai registrasi nama & unggahan berkas). */
function validasiBahan(project, body) {
  if (project.status !== 'berjalan') {
    throw new UserError('Bahan hanya bisa ditambahkan selama proyek berjalan.')
  }
  const jenis = String(body.jenis || '').trim().toLowerCase()
  if (!JENIS_BAHAN.includes(jenis)) {
    throw new UserError(`Jenis bahan harus salah satu dari: ${JENIS_BAHAN.join(', ')}.`)
  }
  const namaFile = String(body.namaFile || '').trim().slice(0, 200)
  if (namaFile.length < 1) throw new UserError('Nama file bahan wajib diisi.')
  return { jenis, namaFile }
}

/**
 * Daftarkan bahan tanpa berkas (nama/penanda saja) ke sebuah proyek.
 * Bahan tetap tercatat atas nama pengunggah (default: manajer).
 */
export async function registerMaterial(db, projectId, body) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  const { jenis, namaFile } = validasiBahan(project, body)
  const now = Date.now()
  return insertMaterial(db, {
    id: crypto.randomUUID(),
    projectId,
    jenis,
    namaFile,
    keterangan: String(body.keterangan || '').trim().slice(0, 500),
    diunggahOleh: String(body.diunggahOleh || 'manajer').trim().slice(0, 120) || 'manajer',
    fileId: null,
    status: 'terdaftar',
    createdAt: now,
    updatedAt: now,
  })
}

/**
 * Simpan berkas bahan yang diunggah manajer: baris material + berkas
 * terpecah chunk base64 (tabel files + file_chunks) agar bisa diunduh
 * kembali. Mengembalikan objek bahan (dengan fileId).
 */
export async function simpanFileBahan(db, projectId, { jenis, nama, mime, bytes, keterangan = '' }) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  const valid = validasiBahan(project, { jenis, namaFile: nama, keterangan })
  const ukuran = bytes.byteLength
  if (ukuran < 1) throw new UserError('Berkas kosong.')
  if (ukuran > MAX_FILE_BYTES) {
    throw new UserError(
      `Berkas ${nama} (${(ukuran / 1024 / 1024).toFixed(1)} MB) melebihi batas ` +
        `${MAX_FILE_BYTES / 1024 / 1024} MB — unggah versi ringkas atau daftarkan namanya saja.`
    )
  }

  const now = Date.now()
  const materialId = crypto.randomUUID()
  const fileId = crypto.randomUUID()
  const material = {
    id: materialId,
    projectId,
    jenis: valid.jenis,
    namaFile: valid.namaFile,
    keterangan: String(keterangan || '').trim().slice(0, 500),
    diunggahOleh: 'manajer',
    fileId,
    status: 'terdaftar',
    createdAt: now,
    updatedAt: now,
  }
  await insertMaterial(db, material)

  // pecah berkas → chunk base64 (ukuran statement D1 aman di bawah 100KB)
  const biner = new Uint8Array(bytes)
  const jumlahChunk = Math.max(1, Math.ceil(ukuran / CHUNK_BYTES))
  await insertFile(db, {
    id: fileId,
    projectId,
    materialId,
    nama: valid.namaFile,
    mime: String(mime || 'application/octet-stream').slice(0, 120),
    ukuran,
    jumlahChunk,
    createdAt: now,
  })
  for (let seq = 0; seq < jumlahChunk; seq++) {
    const potongan = biner.subarray(seq * CHUNK_BYTES, (seq + 1) * CHUNK_BYTES)
    let b64 = ''
    for (let i = 0; i < potongan.length; i++) b64 += String.fromCharCode(potongan[i])
    await insertFileChunk(db, projectId, fileId, seq, btoa(b64))
  }
  return material
}

/** Tahap selesai = tugas tahapnya tuntas (+ bahan ada untuk Tahap 1). */
async function tahapSelesai(db, semua, tahap, projectId) {
  const tugas = semua.filter((t) => ROLE_STAGE[t.role] === tahap)
  const tuntas = tugas.length > 0 && tugas.every((t) => t.status === 'completed' || t.status === 'skipped')
  if (tahap === 1) {
    const adaBahan = (await listMaterialsByProject(db, projectId)).length > 0
    return adaBahan && tuntas
  }
  return tuntas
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

/** Tugas sumber lintas tahap (produk mengalir: t2 → t3 → t5). */
function cariSumber(role, semua) {
  const pref = SOURCE_PREF[role]
  if (!pref) return null
  for (const tahap of pref) {
    const kandidat = semua
      .filter((t) => ROLE_STAGE[t.role] === tahap && t.status === 'completed' && t.result)
      .sort((a, b) => b.createdAt - a.createdAt)
    if (kandidat.length) return kandidat[0]
  }
  return null
}

/** Jalankan satu tahap alur produksi (1-5). */
export async function runStage(db, env, projectId, tahap) {
  const project = await getProject(db, projectId)
  if (!project) throw new UserError('Proyek tidak ditemukan.')
  tahap = Number(tahap)
  if (!(tahap >= 1 && tahap <= 5)) throw new UserError('Tahap harus 1-5.')

  const semua = await listTasksByProject(db, projectId)
  if (project.status === 'menunggu-tinjauan' && tahap !== 5) {
    throw new UserError('Proyek menunggu keputusan manajer atas QC Reviewer — gunakan lanjutkan publikasi.')
  }
  for (let m = 1; m < tahap; m++) {
    if (!(await tahapSelesai(db, semua, m, projectId))) {
      throw new UserError(`Tahap ${m} (${STAGES[m]}) belum selesai — jalankan berurutan.`)
    }
  }

  if (tahap === 1) {
    // Gerbang bahan: manajer harus sudah mengunggah bahan.
    const bahan = await listMaterialsByProject(db, projectId)
    if (bahan.length === 0) {
      throw new UserError(
        'Tahap 1 (Inisiasi & Bahan) belum ada bahan — manajer belum mengunggah bahan mentah ' +
          `(jenis ${project.jenisBahan || 'bahan'}). Unggah bahan di tab Bahan.`
      )
    }
    for (const m of bahan.filter((x) => x.status === 'terdaftar')) {
      await updateMaterial(db, m.id, { status: 'diproses' })
    }
  }

  // Jalankan tugas AI tahap ini (kurator/spesialis/editor/reviewer/publisher)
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
        sourceTask: cariSumber(task.role, semua),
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
      // Reviewer (Tahap 4): gerbang keputusan manajer
      if (task.role === 'Reviewer' && update.status === 'pending' && update.result?.qc) {
        if (String(update.result.qc.rekomendasi) === 'setuju') {
          await updateTask(db, task.id, {
            status: 'completed',
            result: {
              ...update.result,
              draft: false,
              completedBy: 'manajer',
              qcDisetujui: 'Pra-disetujui manajer saat inisiasi — QC setuju, publikasi dilanjutkan otomatis.',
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

  // Tahap 5 tuntas → proyek selesai (paket publikasi siap diunggah manajer)
  if (tahap === 5) {
    await updateProject(db, projectId, { current_stage: 5, status: 'selesai' })
  } else {
    await updateProject(db, projectId, { current_stage: Math.max(project.currentStage, tahap) })
  }
  return projectDetail(db, projectId)
}

/** Manajer melanjutkan proyek setelah QC 'revisi': setujui & publikasikan. */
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
      result: { ...(reviewer.result || {}), draft: false, completedBy: 'manajer' },
    })
  }
  await updateProject(db, projectId, { status: 'berjalan' })
  return runStage(db, env, projectId, 5)
}

/** Detail proyek: data + bahan (+berkas) + tugas (dengan tahap) + progres. */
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
