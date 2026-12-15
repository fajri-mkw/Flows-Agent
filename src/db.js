/**
 * db.js — akses D1 (Cloudflare) untuk tabel tasks, projects & materials.
 *
 * Semua fungsi menerima objek `db` (binding env.DB) sehingga mudah
 * diuji dengan implementasi palsu di test/. Baris kolom snake_case
 * dipetakan ke bentuk kameled (task/project/material) untuk API & executor.
 */

const LIST_LIMIT = 200

/** Baris D1 → objek tugas (result diparse dari JSON). */
export function taskFromRow(row) {
  if (!row) return null
  return {
    id: String(row.id),
    title: String(row.title || ''),
    brief: String(row.brief || ''),
    role: String(row.role || ''),
    mode: String(row.mode || 'shadow'),
    status: String(row.status || 'pending'),
    sourceTaskId: row.source_task_id ? String(row.source_task_id) : null,
    projectId: row.project_id ? String(row.project_id) : null,
    result: parseJson(row.result),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  }
}

/** Baris D1 → objek proyek (array JSON diparse). */
export function projectFromRow(row) {
  if (!row) return null
  return {
    id: String(row.id),
    title: String(row.title || ''),
    unit: String(row.unit || ''),
    tempat: String(row.tempat || ''),
    waktu: String(row.waktu || ''),
    picName: String(row.pic_name || ''),
    picWhatsapp: String(row.pic_whatsapp || ''),
    jenisKegiatan: parseJson(row.jenis_kegiatan) || [],
    kebutuhan: parseJson(row.kebutuhan) || [],
    jenisBahan: String(row.jenis_bahan || ''),
    fastTrack: Number(row.fast_track || 0) === 1,
    status: String(row.status || 'berjalan'),
    currentStage: Number(row.current_stage || 0),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  }
}

export function parseJson(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'object') return v
  try {
    return JSON.parse(v)
  } catch {
    return null
  }
}

// ── tasks ──

export async function insertTask(db, task) {
  await db
    .prepare(
      `INSERT INTO tasks (id, title, brief, role, mode, status, source_task_id, project_id, result, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      task.id,
      task.title,
      task.brief,
      task.role,
      task.mode,
      task.status,
      task.sourceTaskId || null,
      task.projectId || null,
      null,
      task.createdAt,
      task.updatedAt
    )
    .run()
  return task
}

export async function listTasks(db, { status = null, limit = LIST_LIMIT } = {}) {
  const rows = status
    ? await db
        .prepare(`SELECT * FROM tasks WHERE status = ? ORDER BY created_at DESC LIMIT ?`)
        .bind(status, limit)
        .all()
    : await db.prepare(`SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?`).bind(limit).all()
  return (rows.results || []).map(taskFromRow)
}

/** Semua tugas satu proyek, urut pembuatan (tahap berurutan). */
export async function listTasksByProject(db, projectId) {
  const rows = await db
    .prepare(`SELECT * FROM tasks WHERE project_id = ? ORDER BY created_at ASC`)
    .bind(projectId)
    .all()
  return (rows.results || []).map(taskFromRow)
}

export async function getTask(db, id) {
  const row = await db.prepare(`SELECT * FROM tasks WHERE id = ?`).bind(id).first()
  return taskFromRow(row)
}

/** Perbarui kolom yang diberikan (hanya kolom yang sah). */
export async function updateTask(db, id, fields) {
  const allowed = ['status', 'result', 'mode', 'title', 'brief']
  const sets = []
  const args = []
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`)
      args.push(k === 'result' && fields[k] !== null ? JSON.stringify(fields[k]) : fields[k])
    }
  }
  if (sets.length === 0) return
  sets.push('updated_at = ?')
  args.push(Date.now(), id)
  await db
    .prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...args)
    .run()
}

export async function deleteTask(db, id) {
  await db.prepare(`DELETE FROM tasks WHERE id = ?`).bind(id).run()
}

// ── projects ──

export async function insertProject(db, p) {
  await db
    .prepare(
      `INSERT INTO projects (id, title, unit, tempat, waktu, pic_name, pic_whatsapp,
         jenis_kegiatan, kebutuhan, jenis_bahan, fast_track, status, current_stage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      p.id,
      p.title,
      p.unit,
      p.tempat,
      p.waktu,
      p.picName,
      p.picWhatsapp,
      JSON.stringify(p.jenisKegiatan || []),
      JSON.stringify(p.kebutuhan || []),
      p.jenisBahan || '',
      p.fastTrack ? 1 : 0,
      p.status,
      p.currentStage,
      p.createdAt,
      p.updatedAt
    )
    .run()
  return p
}

export async function getProject(db, id) {
  const row = await db.prepare(`SELECT * FROM projects WHERE id = ?`).bind(id).first()
  return projectFromRow(row)
}

export async function listProjects(db, limit = LIST_LIMIT) {
  const rows = await db
    .prepare(`SELECT * FROM projects ORDER BY created_at DESC LIMIT ?`)
    .bind(limit)
    .all()
  return (rows.results || []).map(projectFromRow)
}

/** Perbarui kolom proyek yang sah. */
export async function updateProject(db, id, fields) {
  const allowed = ['status', 'current_stage', 'title']
  const sets = []
  const args = []
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`)
      args.push(fields[k])
    }
  }
  if (sets.length === 0) return
  sets.push('updated_at = ?')
  args.push(Date.now(), id)
  await db
    .prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...args)
    .run()
}

export async function deleteProject(db, id) {
  await db.prepare(`DELETE FROM tasks WHERE project_id = ?`).bind(id).run()
  await db.prepare(`DELETE FROM materials WHERE project_id = ?`).bind(id).run()
  await db.prepare(`DELETE FROM file_chunks WHERE project_id = ?`).bind(id).run()
  await db.prepare(`DELETE FROM files WHERE project_id = ?`).bind(id).run()
  await db.prepare(`DELETE FROM projects WHERE id = ?`).bind(id).run()
}

// ── materials (bahan mentah yang diunggah manajer) ──

/** Baris D1 → objek bahan mentah. */
export function materialFromRow(row) {
  if (!row) return null
  return {
    id: String(row.id),
    projectId: row.project_id ? String(row.project_id) : null,
    jenis: String(row.jenis || ''),
    namaFile: String(row.nama_file || ''),
    keterangan: String(row.keterangan || ''),
    diunggahOleh: String(row.diunggah_oleh || 'manajer'),
    fileId: row.file_id ? String(row.file_id) : null,
    status: String(row.status || 'terdaftar'), // terdaftar | diproses | jadi
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  }
}

export async function insertMaterial(db, m) {
  await db
    .prepare(
      `INSERT INTO materials (id, project_id, jenis, nama_file, keterangan, diunggah_oleh, file_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      m.id,
      m.projectId,
      m.jenis,
      m.namaFile,
      m.keterangan,
      m.diunggahOleh,
      m.fileId || null,
      m.status,
      m.createdAt,
      m.updatedAt
    )
    .run()
  return m
}

/** Semua bahan mentah (terbaru dulu), opsional per proyek. */
export async function listMaterials(db, { projectId = null, limit = LIST_LIMIT } = {}) {
  const rows = projectId
    ? await db
        .prepare(`SELECT * FROM materials WHERE project_id = ? ORDER BY created_at DESC LIMIT ?`)
        .bind(projectId, limit)
        .all()
    : await db.prepare(`SELECT * FROM materials ORDER BY created_at DESC LIMIT ?`).bind(limit).all()
  return (rows.results || []).map(materialFromRow)
}

/** Semua bahan satu proyek, urut pendaftaran. */
export async function listMaterialsByProject(db, projectId) {
  const rows = await db
    .prepare(`SELECT * FROM materials WHERE project_id = ? ORDER BY created_at ASC`)
    .bind(projectId)
    .all()
  return (rows.results || []).map(materialFromRow)
}

export async function getMaterial(db, id) {
  const row = await db.prepare(`SELECT * FROM materials WHERE id = ?`).bind(id).first()
  return materialFromRow(row)
}

/** Perbarui kolom bahan yang sah. */
export async function updateMaterial(db, id, fields) {
  const allowed = ['status']
  const sets = []
  const args = []
  for (const k of allowed) {
    if (k in fields) {
      sets.push(`${k} = ?`)
      args.push(fields[k])
    }
  }
  if (sets.length === 0) return
  sets.push('updated_at = ?')
  args.push(Date.now(), id)
  await db
    .prepare(`UPDATE materials SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...args)
    .run()
}

export async function deleteMaterial(db, id, fileId = null) {
  if (fileId) {
    await db.prepare(`DELETE FROM file_chunks WHERE file_id = ?`).bind(fileId).run()
    await db.prepare(`DELETE FROM files WHERE id = ?`).bind(fileId).run()
  }
  await db.prepare(`DELETE FROM materials WHERE id = ?`).bind(id).run()
}

// ── files (berkas bahan tersimpan, dipecah chunk base64 di D1) ──

/** Baris D1 → objek berkas. */
export function fileFromRow(row) {
  if (!row) return null
  return {
    id: String(row.id),
    projectId: row.project_id ? String(row.project_id) : null,
    materialId: row.material_id ? String(row.material_id) : null,
    nama: String(row.nama || ''),
    mime: String(row.mime || 'application/octet-stream'),
    ukuran: Number(row.ukuran || 0),
    jumlahChunk: Number(row.jumlah_chunk || 0),
    createdAt: Number(row.created_at || 0),
  }
}

export async function insertFile(db, f) {
  await db
    .prepare(
      `INSERT INTO files (id, project_id, material_id, nama, mime, ukuran, jumlah_chunk, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      f.id,
      f.projectId,
      f.materialId,
      f.nama,
      f.mime,
      f.ukuran,
      f.jumlahChunk,
      f.createdAt
    )
    .run()
  return f
}

/** Simpan satu chunk base64 (seq mulai 0). */
export async function insertFileChunk(db, projectId, fileId, seq, dataBase64) {
  await db
    .prepare(
      `INSERT INTO file_chunks (project_id, file_id, seq, data) VALUES (?, ?, ?, ?)`
    )
    .bind(projectId, fileId, seq, dataBase64)
    .run()
}

export async function getFile(db, id) {
  const row = await db.prepare(`SELECT * FROM files WHERE id = ?`).bind(id).first()
  return fileFromRow(row)
}

/** Semua berkas satu proyek, urut unggahan. */
export async function listFilesByProject(db, projectId) {
  const rows = await db
    .prepare(`SELECT * FROM files WHERE project_id = ? ORDER BY created_at ASC`)
    .bind(projectId)
    .all()
  return (rows.results || []).map(fileFromRow)
}

/** Chunk berkas urut seq — untuk dirakit ulang saat diunduh. */
export async function getFileChunks(db, fileId) {
  const rows = await db
    .prepare(`SELECT data FROM file_chunks WHERE file_id = ? ORDER BY seq ASC`)
    .bind(fileId)
    .all()
  return (rows.results || []).map((r) => String(r.data || ''))
}
