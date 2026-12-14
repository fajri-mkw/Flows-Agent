import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleRequest } from '../src/worker.js'
import { testEnv, testEnvAdmin } from './helpers.js'

const BASE = 'http://flows-agent.test'

function req(method, path, body, headers = {}) {
  return new Request(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

test('auth: login benar → cookie sesi + /api/auth/me', async () => {
  const env = testEnvAdmin()
  const res = await handleRequest(
    req('POST', '/api/auth/login', { email: 'admin@uji.id', password: 'rahasia-uji' }),
    env
  )
  assert.equal(res.status, 200)
  const cookie = res.headers.get('Set-Cookie') || ''
  assert.match(cookie, /fa_session=/)
  assert.match(cookie, /HttpOnly/)

  const me = await handleRequest(req('GET', '/api/auth/me', undefined, { Cookie: cookie }), env)
  assert.equal(me.status, 200)
  const data = await me.json()
  assert.equal(data.email, 'admin@uji.id')
  assert.equal(data.via, 'session')
})

test('auth: login salah → 401 tanpa cookie', async () => {
  const env = testEnvAdmin()
  const salah = await handleRequest(
    req('POST', '/api/auth/login', { email: 'admin@uji.id', password: 'salah' }),
    env
  )
  assert.equal(salah.status, 401)
  assert.equal(salah.headers.get('Set-Cookie'), null)

  // email salah juga ditolak
  const emailSalah = await handleRequest(
    req('POST', '/api/auth/login', { email: 'bukan@admin.id', password: 'rahasia-uji' }),
    env
  )
  assert.equal(emailSalah.status, 401)
})

test('auth: tanpa login, API dilindungi (loginRequired)', async () => {
  const env = testEnvAdmin()
  const res = await handleRequest(req('GET', '/api/tasks'), env)
  assert.equal(res.status, 401)
  const data = await res.json()
  assert.match(data.error, /login admin/)

  // health tetap terbuka + menandai login diperlukan
  const health = await handleRequest(req('GET', '/api/health'), env)
  const hd = await health.json()
  assert.equal(hd.loginRequired, true)
})

test('auth: bearer ACCESS_TOKEN tetap dihormati untuk klien programatik', async () => {
  const env = testEnvAdmin({ ACCESS_TOKEN: 'kunci-api' })
  const res = await handleRequest(
    req('GET', '/api/tasks', undefined, { Authorization: 'Bearer kunci-api' }),
    env
  )
  assert.equal(res.status, 200)

  const me = await handleRequest(
    req('GET', '/api/auth/me', undefined, { Authorization: 'Bearer kunci-api' }),
    env
  )
  assert.equal(me.status, 200)
  const data = await me.json()
  assert.equal(data.via, 'token')
})

test('auth: cookie sesi dipakai untuk mengakses API', async () => {
  const env = testEnvAdmin()
  const login = await handleRequest(
    req('POST', '/api/auth/login', { email: 'admin@uji.id', password: 'rahasia-uji' }),
    env
  )
  const cookie = login.headers.get('Set-Cookie').split(';')[0]
  const res = await handleRequest(req('GET', '/api/tasks', undefined, { Cookie: cookie }), env)
  assert.equal(res.status, 200)
})

test('auth: cookie yang dimanipulasi ditolak', async () => {
  const env = testEnvAdmin()
  const res = await handleRequest(
    req('GET', '/api/tasks', undefined, { Cookie: 'fa_session=abc.def' }),
    env
  )
  assert.equal(res.status, 401)
})

test('auth: logout mengirim pembersihan cookie', async () => {
  const env = testEnvAdmin()
  const login = await handleRequest(
    req('POST', '/api/auth/login', { email: 'admin@uji.id', password: 'rahasia-uji' }),
    env
  )
  const cookie = login.headers.get('Set-Cookie').split(';')[0]
  const out = await handleRequest(req('POST', '/api/auth/logout', undefined, { Cookie: cookie }), env)
  assert.equal(out.status, 200)
  assert.match(out.headers.get('Set-Cookie'), /Max-Age=0/)
})

test('auth: tanpa ADMIN_PASSWORD → mode terbuka (dev lokal)', async () => {
  const env = testEnv() // tanpa password admin
  const res = await handleRequest(req('GET', '/api/tasks'), env)
  assert.equal(res.status, 200)
  const me = await handleRequest(req('GET', '/api/auth/me'), env)
  const data = await me.json()
  assert.equal(data.via, 'open')
})
