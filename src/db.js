/**
 * db.js — akses D1 (Cloudflare) untuk tabel tasks.
 *
 * Semua fungsi menerima objek `db` (binding env.DB) sehingga mudah
 * diuji dengan implementasi palsu di test/. Baris kolom snake_case
 * dipetakan ke bentuk kameledTask untuk API & executor.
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
    result: parseJson(row.result),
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

export async function insertTask(db, task) {
  await db
    .prepare(
      `INSERT INTO tasks (id, title, brief, role, mode, status, source_task_id, result, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      task.id,
      task.title,
      task.brief,
      task.role,
      task.mode,
      task.status,
      task.sourceTaskId,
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
