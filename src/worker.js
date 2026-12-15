/**
 * worker.js — Flows Agent di Cloudflare Workers.
 *
 * Mandiri sepenuhnya: menyajikan dashboard + REST API + eksekusi AI
 * worker, dengan penyimpanan D1 (binding DB). Tanpa dependensi.
 *
 * Endpoint:
 *   GET    /                     → dashboard (login manajer bila perlu)
 *   GET    /api/health           → status (tanpa auth)
 *   POST   /api/auth/login       → login manajer {email, password} → cookie sesi
 *   POST   /api/auth/logout      → hapus sesi
 *   GET    /api/auth/me          → identitas manajer saat ini
 *   GET    /api/workers          → profil AI worker + pembagian per tahap
 *   POST   /api/projects         → inisiasi proyek (data kegiatan + jenis bahan)
 *   GET    /api/projects         → daftar proyek + progres
 *   GET    /api/projects/:id     → detail proyek (bahan + tugas per tahap)
 *   POST   /api/projects/:id/run-stage  → jalankan satu tahap {stage}
 *   POST   /api/projects/:id/continue  → setujui QC revisi & publikasikan
 *   POST   /api/projects/:id/materials  → daftar bahan (JSON, tanpa berkas)
 *   POST   /api/projects/:id/materials/upload → unggah berkas bahan (multipart)
 *   DELETE /api/projects/:id     → hapus proyek + tugas + bahan + berkasnya
 *   GET    /api/materials        → semua bahan
 *   DELETE /api/materials/:id    → hapus bahan (hanya status terdaftar)
 *   GET    /api/files/:id        → unduh berkas bahan
 *   GET    /api/tasks            → daftar tugas
 *   POST   /api/tasks            → buat tugas lepas {title, brief, role, mode, sourceTaskId}
 *   GET    /api/tasks/:id        → detail tugas
 *   PATCH  /api/tasks/:id        → ubah {mode, status}
 *   DELETE /api/tasks/:id        → hapus tugas
 *   POST   /api/tasks/:id/run    → jalankan AI worker untuk tugas
 *
 * Auth: sesi login manajer (cookie fa_session) atau Bearer ACCESS_TOKEN
 * untuk klien programatik. Tanpa ADMIN_PASSWORD → mode terbuka (dev).
 */

import { DASHBOARD_HTML } from './dashboard.js'
import { AGENT_VERSION } from './provenance.js'
import {
  AVAILABLE_ROLES,
  MANAGER_INFO,
  roleGroups,
  stageFor,
  workerProfiles,
  stageDivisions,
} from './executors/index.js'
import {
  insertTask,
  listTasks,
  getTask,
  updateTask,
  deleteTask,
  listTasksByProject,
  listMaterials,
  getMaterial,
  deleteMaterial,
  getFile,
  getFileChunks,
} from './db.js'
import { runTask, UserError, SkipTaskError } from './tasks.js'
import {
  getAuthState,
  verifyAdminCredentials,
  createSessionCookie,
  clearSessionCookie,
} from './auth.js'
import {
  initiateProject,
  registerMaterial,
  simpanFileBahan,
  MAX_FILE_BYTES,
  MAX_FILES_PER_UPLOAD,
  projectDetail,
  listProjectSummaries,
  runStage,
  continueProject,
  deleteProject,
} from './pipeline.js'

export default {
  fetch: (request, env) => handleRequest(request, env),
}

const MODES = ['ai', 'shadow', 'human']

/** Tambahkan metadata tahap produksi pada tugas sebelum dikirim ke klien. */
function presentTask(task) {
  return { ...task, stage: stageFor(task.role) }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
  })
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
        loginRequired: Boolean(env.ADMIN_PASSWORD),
        roles: AVAILABLE_ROLES,
        roleGroups: roleGroups(),
      })
    }

    // ── auth admin ──
    if (path === '/api/auth/login' && request.method === 'POST') {
      const body = await readJson(request)
      if (!verifyAdminCredentials(body.email, body.password, env)) {
        return jsonResponse({ error: 'Email atau kata sandi salah.' }, 401)
      }
      const cookie = await createSessionCookie(String(env.ADMIN_EMAIL || 'admin@flows.agent'), env)
      return jsonResponse(
        { ok: true, email: String(env.ADMIN_EMAIL || 'admin@flows.agent') },
        200,
        { 'Set-Cookie': cookie }
      )
    }
    if (path === '/api/auth/logout' && request.method === 'POST') {
      await requireAuth(request, env)
      return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() })
    }
    if (path === '/api/auth/me' && request.method === 'GET') {
      const auth = await getAuthState(request, env)
      if (!auth.ok) return jsonResponse({ error: 'Belum login.' }, 401)
      return jsonResponse({ email: auth.email, via: auth.via })
    }

    // ── profil worker + pembagian peran manusia/AI per tahap ──
    if (path === '/api/workers' && request.method === 'GET') {
      await requireAuth(request, env)
      const tasks = await listTasks(env.DB, { limit: 1000 })
      const profil = workerProfiles().map((w) => {
        const milik = tasks.filter((t) => t.role === w.role)
        return {
          ...w,
          statistik: {
            total: milik.length,
            selesai: milik.filter((t) => t.status === 'completed').length,
            dilewati: milik.filter((t) => t.status === 'skipped').length,
            pending: milik.filter((t) => t.status === 'pending').length,
          },
        }
      })
      return jsonResponse({
        manajer: MANAGER_INFO,
        workers: profil,
        tahapan: stageDivisions(),
      })
    }

    // ── unduh berkas bahan ──
    const mf = path.match(/^\/api\/files\/([^/]+)$/)
    if (mf && request.method === 'GET') {
      await requireAuth(request, env)
      const berkas = await getFile(env.DB, decodeURIComponent(mf[1]))
      if (!berkas) return jsonResponse({ error: 'Berkas tidak ditemukan' }, 404)
      const chunks = await getFileChunks(env.DB, berkas.id)
      if (chunks.length === 0) return jsonResponse({ error: 'Berkas kosong/tidak utuh' }, 410)
      let b64 = ''
      for (const c of chunks) b64 += c
      const biner = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
      const namaAman = berkas.nama.replace(/[^\w.\-() ]+/g, '_')
      return new Response(biner, {
        headers: {
          'Content-Type': berkas.mime || 'application/octet-stream',
          'Content-Length': String(biner.length),
          'Content-Disposition':
            `attachment; filename="${namaAman}"; filename*=UTF-8''${encodeURIComponent(berkas.nama)}`,
          'Cache-Control': 'private, no-store',
        },
      })
    }

    // ── bahan mentah (semua proyek) ──
    if (path === '/api/materials' && request.method === 'GET') {
      await requireAuth(request, env)
      const projects = await listProjectSummaries(env.DB)
      const byId = new Map(projects.map((p) => [p.id, p]))
      const bahan = await listMaterials(env.DB, { limit: 500 })
      return jsonResponse({
        materials: bahan.map((m) => ({
          ...m,
          judulProyek: byId.get(m.projectId)?.title || null,
        })),
      })
    }
    const mm = path.match(/^\/api\/materials\/([^/]+)$/)
    if (mm && request.method === 'DELETE') {
      await requireAuth(request, env)
      const bahan = await getMaterial(env.DB, decodeURIComponent(mm[1]))
      if (!bahan) return jsonResponse({ error: 'Bahan tidak ditemukan' }, 404)
      if (bahan.status !== 'terdaftar') {
        throw new UserError(
          `Bahan berstatus "${bahan.status}" tidak bisa dihapus — hanya bahan terdaftar yang dapat dihapus.`
        )
      }
      await deleteMaterial(env.DB, bahan.id, bahan.fileId)
      return jsonResponse({ success: true })
    }

    // ── proyek (inisiasi & orkestrasi tahap) ──
    if (path === '/api/projects') {
      await requireAuth(request, env)
      if (request.method === 'GET') {
        return jsonResponse({ projects: await listProjectSummaries(env.DB) })
      }
      if (request.method === 'POST') {
        const body = await readJson(request)
        const detail = await initiateProject(env.DB, body)
        return jsonResponse(detail, 201)
      }
    }

    const mp = path.match(/^\/api\/projects\/([^/]+)(\/run-stage|\/continue|\/materials|\/materials\/upload)?$/)
    if (mp) {
      await requireAuth(request, env)
      const id = decodeURIComponent(mp[1])
      if (mp[2] === '/run-stage' && request.method === 'POST') {
        const body = await readJson(request)
        const detail = await runStage(env.DB, env, id, body.stage)
        if (!detail) return jsonResponse({ error: 'Proyek tidak ditemukan' }, 404)
        return jsonResponse(detail)
      }
      if (mp[2] === '/continue' && request.method === 'POST') {
        const detail = await continueProject(env.DB, env, id)
        if (!detail) return jsonResponse({ error: 'Proyek tidak ditemukan' }, 404)
        return jsonResponse(detail)
      }
      if (mp[2] === '/materials/upload' && request.method === 'POST') {
        return await unggahBahan(request, env, id)
      }
      if (mp[2] === '/materials' && request.method === 'POST') {
        const body = await readJson(request)
        const bahan = await registerMaterial(env.DB, id, body)
        return jsonResponse({ material: bahan }, 201)
      }
      if (!mp[2] && request.method === 'GET') {
        const detail = await projectDetail(env.DB, id)
        if (!detail) return jsonResponse({ error: 'Proyek tidak ditemukan' }, 404)
        return jsonResponse(detail)
      }
      if (!mp[2] && request.method === 'DELETE') {
        await deleteProject(env.DB, id)
        return jsonResponse({ success: true })
      }
    }

    // ── tugas (papan lepas + tugas proyek) ──
    if (path === '/api/tasks') {
      if (request.method === 'GET') {
        await requireAuth(request, env)
        const tasks = await listTasks(env.DB)
        return jsonResponse({ tasks: tasks.map(presentTask) })
      }
      if (request.method === 'POST') {
        await requireAuth(request, env)
        return await createTask(request, env)
      }
    }

    const m = path.match(/^\/api\/tasks\/([^/]+)(\/run)?$/)
    if (m) {
      const id = decodeURIComponent(m[1])
      const isRun = Boolean(m[2])
      if (isRun && request.method === 'POST') {
        await requireAuth(request, env)
        return await runOne(id, env)
      }
      if (!isRun && request.method === 'GET') {
        await requireAuth(request, env)
        const task = await getTask(env.DB, id)
        if (!task) return jsonResponse({ error: 'Tugas tidak ditemukan' }, 404)
        return jsonResponse({ task: presentTask(task) })
      }
      if (!isRun && request.method === 'PATCH') {
        await requireAuth(request, env)
        return await patchTask(id, request, env)
      }
      if (!isRun && request.method === 'DELETE') {
        await requireAuth(request, env)
        await deleteTask(env.DB, id)
        return jsonResponse({ success: true })
      }
    }

    return jsonResponse({ error: 'Endpoint tidak ditemukan' }, 404)
  } catch (err) {
    if (err instanceof AuthError) {
      return jsonResponse({ error: 'Akses ditolak — login admin diperlukan.' }, 401)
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
    projectId: null,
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

async function requireAuth(request, env) {
  const auth = await getAuthState(request, env)
  if (!auth.ok) throw new AuthError()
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

/**
 * Unggah berkas bahan (multipart/form-data): bidang `bahan` (satu atau
 * banyak berkas), `jenis`, dan `keterangan` opsional. Setiap berkas
 * disimpan sebagai bahan proyek dan bisa diunduh kembali.
 */
async function unggahBahan(request, env, projectId) {
  let form
  try {
    form = await request.formData()
  } catch {
    throw new UserError('Body harus multipart/form-data dengan berkas pada bidang "bahan".')
  }
  const jenis = String(form.get('jenis') || '').trim().toLowerCase()
  const keterangan = String(form.get('keterangan') || '').trim()
  const berkas = form.getAll('bahan').filter((v) => typeof v === 'object' && v && v.size !== undefined)
  if (berkas.length === 0) {
    throw new UserError('Tidak ada berkas pada bidang "bahan".')
  }
  if (berkas.length > MAX_FILES_PER_UPLOAD) {
    throw new UserError(`Maksimal ${MAX_FILES_PER_UPLOAD} berkas per unggahan.`)
  }
  for (const f of berkas) {
    if (f.size === 0) throw new UserError(`Berkas "${f.name}" kosong.`)
    if (f.size > MAX_FILE_BYTES) {
      throw new UserError(
        `Berkas "${f.name}" (${(f.size / 1024 / 1024).toFixed(1)} MB) melebihi batas ` +
          `${MAX_FILE_BYTES / 1024 / 1024} MB — unggah versi ringkas atau daftarkan namanya saja.`
      )
    }
  }

  const hasil = []
  for (const f of berkas) {
    const bytes = await f.arrayBuffer()
    const bahan = await simpanFileBahan(env.DB, projectId, {
      jenis,
      nama: f.name,
      mime: f.type,
      bytes,
      keterangan,
    })
    hasil.push(bahan)
  }
  return jsonResponse({ materials: hasil }, 201)
}
