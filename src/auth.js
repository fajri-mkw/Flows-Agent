/**
 * auth.js — login admin (satu-satunya manusia) + sesi cookie bertanda tangan.
 *
 * Kredensial dari env: ADMIN_EMAIL (default admin@flows.agent) dan
 * ADMIN_PASSWORD. Bila ADMIN_PASSWORD kosong → mode terbuka (dev lokal);
 * bila terisi, seluruh app & API meminta login (bearer ACCESS_TOKEN tetap
 * dihormati untuk klien programatik).
 *
 * Sesi = cookie fa_session berisi payload base64url + tanda tangan
 * HMAC-SHA256 (SESSION_SECRET; turunan dari password bila tidak disetel).
 */

const COOKIE_NAME = 'fa_session'
const SESSION_MS = 24 * 60 * 60 * 1000 // 24 jam
const encoder = new TextEncoder()

/** Bandingkan dua string waktu-konstan (anti timing attack). */
function safeEqual(a, b) {
  const A = encoder.encode(String(a))
  const B = encoder.encode(String(b))
  const n = Math.max(A.length, B.length)
  let diff = A.length === B.length ? 0 : 1
  for (let i = 0; i < n; i++) {
    diff |= (A[i] || 0) ^ (B[i] || 0)
  }
  return diff === 0
}

function b64url(bytes) {
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  return b64url(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
}

function sessionSecret(env) {
  return String(env.SESSION_SECRET || '') || `flows-agent::${env.ADMIN_PASSWORD || 'open'}`
}

/** Kredensial admin valid? (email case-insensitive) */
export function verifyAdminCredentials(email, password, env) {
  const wantEmail = String(env.ADMIN_EMAIL || 'admin@flows.agent')
  const wantPass = String(env.ADMIN_PASSWORD || '')
  if (!wantPass) return false // tanpa password tersimpan tidak ada login
  return (
    safeEqual(String(email || '').toLowerCase(), wantEmail.toLowerCase()) &&
    safeEqual(String(password || ''), wantPass)
  )
}

/** Buat nilai cookie sesi untuk sebuah email admin. */
export async function createSessionCookie(email, env) {
  const payload = b64url(encoder.encode(JSON.stringify({ u: email, exp: Date.now() + SESSION_MS })))
  const sig = await hmac(sessionSecret(env), payload)
  return `${COOKIE_NAME}=${payload}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MS / 1000}`
}

/** Cookie pembersih sesi (logout). */
export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
}

/** Verifikasi nilai cookie fa_session → email, atau null. */
export async function verifySessionCookie(cookieHeader, env) {
  const raw = String(cookieHeader || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(COOKIE_NAME + '='))
  if (!raw) return null
  const [payload, sig] = raw.slice(COOKIE_NAME.length + 1).split('.')
  if (!payload || !sig) return null
  const want = await hmac(sessionSecret(env), payload)
  if (!safeEqual(sig, want)) return null
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)))
    if (!data.u || !data.exp || Date.now() > data.exp) return null
    return { email: data.u }
  } catch {
    return null
  }
}

/**
 * Status auth sebuah permintaan.
 * @returns {{ok:boolean, email?:string, via?:'session'|'token'|'open'}}
 */
export async function getAuthState(request, env) {
  // sesi login admin (browser)
  const session = await verifySessionCookie(request.headers.get('Cookie'), env)
  if (session) return { ok: true, email: session.email, via: 'session' }

  // token programatik (klien API / skrip)
  const token = String(env.ACCESS_TOKEN || '')
  if (token) {
    const header = request.headers.get('Authorization') || ''
    const bearer = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (safeEqual(bearer, token) || safeEqual(request.headers.get('X-Access-Token') || '', token)) {
      return { ok: true, email: 'api', via: 'token' }
    }
  }

  // mode terbuka: tidak ada kredensial sama sekali (dev lokal)
  if (!String(env.ADMIN_PASSWORD || '') && !String(env.ACCESS_TOKEN || '')) {
    return { ok: true, email: 'dev', via: 'open' }
  }
  return { ok: false }
}
