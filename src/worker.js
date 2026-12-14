/**
 * worker.js — Flows Agent di Cloudflare Workers.
 *
 * Mandiri sepenuhnya: menyajikan dashboard + REST API + eksekusi AI
 * worker, dengan penyimpanan D1 (binding DB). Tanpa dependensi.
 *
 * Endpoint:
 *   GET    /                     → dashboard
 *   GET    /api/health           → status (tanpa auth)
 *   GET    /api/tasks            → daftar tugas
 *   POST   /api/tasks            → buat tugas {title, brief, role, mode, sourceTaskId}
 *   GET    /api/tasks/:id       → detail tugas
 *   PATCH  /api/tasks/:id       → ubah {mode, status} (status=pending mengosongkan hasil)
 *   DELETE /api/tasks/:id       → hapus tugas
 *   POST   /api/tasks/:id/run   → jalankan AI worker untuk tugas
 *
 * Bila env.ACCESS_TOKEN disetel, semua /api/tasks* membutuhkan header
 * Authorization: Bearer <token> (dashboard akan meminta token).
 */

import { DASHBOARD_HTML } from './dashboard.js'
import { AGENT_VERSION } from './provenance.js'
import { AVAILABLE_ROLES, roleGroups, stageFor } from './executors/index.js'
import { insertTask, listTasks, getTask, updateTask, deleteTask } from './db.js'
import { runTask, UserError, SkipTaskError } from './tasks.js'

export default {
  fetch: (request, env) => handleRequest(request, env),
}

const MODES = ['ai', 'shadow', 'human']

/** Tambahkan metadata tahap produksi pada tugas sebelum dikirim ke klien. */
function presentTask(task) {
  return { ...task, stage: stageFor(task.role) }
}

/** Router utama — diekspor agar dapat diuji langsung di Node. */
export async function handleRequest(request, env) {
  const url = new URL(request.url)
  const path = url.pathname
  try {
    if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
      return new Response(DASHBOARD_HTML, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      })
    }

    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse({
        ok: true,
        agent: 'flows-agent',
        version: AGENT_VERSION,
        provider: String(env.AI_PROVIDER || 'mock'),
        hasKey: Boolean(env.AI_API_KEY),
        roles: AVAILABLE_ROLES,
        roleGroups: roleGroups(),
      })
    }

    if (path === '/api/tasks') {
      if (request.method === 'GET') {
        requireAuth(request, env)
        const tasks = await listTasks(env.DB)
        return jsonResponse({ tasks: tasks.map(presentTask) })
      }
      if (request.method === 'POST') {
        requireAuth(request, env)
        return await createTask(request, env)
      }
    }

    const m = path.match(/^\/api\/tasks\/([^/]+)(\/run)?$/)
    if (m) {
      const id = decodeURIComponent(m[1])
      const isRun = Boolean(m[2])
      if (isRun && request.method === 'POST') {
        requireAuth(request, env)
        return await runOne(id, env)
      }
      if (!isRun && request.method === 'GET') {
        requireAuth(request, env)
        const task = await getTask(env.DB, id)
        if (!task) return jsonResponse({ error: 'Tugas tidak ditemukan' }, 404)
        return jsonResponse({ task: presentTask(task) })
      }
      if (!isRun && request.method === 'PATCH') {
        requireAuth(request, env)
        return await patchTask(id, request, env)
      }
      if (!isRun && request.method === 'DELETE') {
        requireAuth(request, env)
        await deleteTask(env.DB, id)
        return jsonResponse({ success: true })
      }
    }

    return jsonResponse({ error: 'Endpoint tidak ditemukan' }, 404)
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse({ error: 'Akses ditolak — kunci akses salah atau belum dikirim.' }, 401)
    }
    if (err instanceof UserError) return jsonResponse({ error: err.message }, 400)
    if (err instanceof SkipTaskError) return jsonResponse({ skipped: err.message }, 200)
    console.error('handleRequest error:', err?.stack || err)
    return jsonResponse({ error: 'Kesalahan internal server' }, 500)
  }
}

async function createTask(request, env) {
  const body = await readJson(request)

  const title = String(body.title || '').trim()
  if (title.length < 3 || title.length > 200) {
    throw new UserError('Judul wajib 3-200 karakter.')
  }
  const brief = String(body.brief || '').trim().slice(0, 5000)
  const role = String(body.role || '')
  if (!AVAILABLE_ROLES.includes(role)) {
    throw new UserError(`Peran "${role}" tidak dikenal (pilihan: ${AVAILABLE_ROLES.join(', ')})`)
  }
  const mode = body.mode === undefined ? 'shadow' : String(body.mode)
  if (!MODES.includes(mode)) {
    throw new UserError('Mode harus ai, shadow, atau human.')
  }
  let sourceTaskId = null
  if (body.sourceTaskId) {
    const source = await getTask(env.DB, String(body.sourceTaskId))
    if (!source) throw new UserError('Tugas sumber tidak ditemukan.')
    sourceTaskId = source.id
  }

  const now = Date.now()
  const task = {
    id: crypto.randomUUID(),
    title,
    brief,
    role,
    mode,
    status: 'pending',
    sourceTaskId,
    result: null,
    createdAt: now,
    updatedAt: now,
  }
  await insertTask(env.DB, task)
  return jsonResponse({ task: presentTask(task) }, 201)
}

async function runOne(id, env) {
  const task = await getTask(env.DB, id)
  if (!task) return jsonResponse({ error: 'Tugas tidak ditemukan' }, 404)

  const update = await runTask({ db: env.DB, task, env })
  if (update.skipped) {
    return jsonResponse({ task: presentTask(task), skipped: update.skipped })
  }
  await updateTask(env.DB, id, { status: update.status, result: update.result })
  const updated = await getTask(env.DB, id)
  return jsonResponse({ task: presentTask(updated) })
}

async function patchTask(id, request, env) {
  const task = await getTask(env.DB, id)
  if (!task) return jsonResponse({ error: 'Tugas tidak ditemukan' }, 404)

  const body = await readJson(request)
  const fields = {}

  if (body.mode !== undefined) {
    if (!MODES.includes(body.mode)) throw new UserError('Mode harus ai, shadow, atau human.')
    fields.mode = body.mode
  }
  if (body.status !== undefined) {
    if (!['pending', 'completed'].includes(body.status)) {
      throw new UserError('Status hanya bisa pending atau completed.')
    }
    fields.status = body.status
    if (body.status === 'completed' && task.status !== 'completed') {
      // Penandaan jujur: diselesaikan manusia, bukan AI
      fields.result = { ...(task.result || {}), completedBy: 'human' }
    }
    if (body.status === 'pending') {
      fields.result = null // reset: kosongkan hasil lama
    }
  }
  if (Object.keys(fields).length === 0) {
    throw new UserError('Tidak ada perubahan (isi mode dan/atau status).')
  }

  await updateTask(env.DB, id, fields)
  return jsonResponse({ task: presentTask(await getTask(env.DB, id)) })
}

function requireAuth(request, env) {
  const token = String(env.ACCESS_TOKEN || '')
  if (!token) return // mode terbuka (dev lokal)
  const header = request.headers.get('Authorization') || ''
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (bearer === token || request.headers.get('X-Access-Token') === token) return
  throw new AuthError()
}

class AuthError extends Error {
  constructor() {
    super('Unauthorized')
    this.name = 'AuthError'
  }
}

async function readJson(request) {
  try {
    return await request.json()
  } catch {
    throw new UserError('Body harus JSON valid.')
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}
