import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createOpenAICompatibleProvider, extractJson, ProviderError } from '../src/providers/openai-compatible.js'

test('extractJson: JSON polos, fenced, dan berbingkai teks', () => {
  assert.deepEqual(extractJson('{"a":1}'), { a: 1 })
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 })
  assert.deepEqual(extractJson('Berikut hasilnya:\n{"judul":"X","naskah":"Y"} semoga membantu.'), { judul: 'X', naskah: 'Y' })
  assert.deepEqual(extractJson('teks [1,2,3] akhir'), [1, 2, 3])
})

test('extractJson: keluaran kosong / tanpa JSON melempar', () => {
  assert.throws(() => extractJson(''), ProviderError)
  assert.throws(() => extractJson('maaf, saya tidak bisa'), ProviderError)
})

test('provider: bentuk permintaan chat sesuai skema OpenAI-compatible', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init })
    return new Response(
      JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
      { status: 200 }
    )
  }
  const p = createOpenAICompatibleProvider({
    name: 'zai',
    baseUrl: 'https://api.example/v4',
    apiKey: 'kunci-uji',
    fetchImpl,
  })
  const out = await p.chat({
    model: 'glm-4.6',
    messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: 'hai' }],
  })
  assert.equal(out, '{"ok":true}')
  assert.equal(calls[0].url, 'https://api.example/v4/chat/completions')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers.Authorization, 'Bearer kunci-uji')
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.model, 'glm-4.6')
  assert.equal(body.messages.length, 2)
})

test('provider: 429 diulang lalu sukses (jeda menaik)', async () => {
  let n = 0
  const fetchImpl = async () => {
    n++
    if (n === 1) return new Response('{"error":"rate limit"}', { status: 429 })
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'hasil kedua' } }] }),
      { status: 200 }
    )
  }
  const p = createOpenAICompatibleProvider({ name: 't', baseUrl: 'https://api.example', fetchImpl })
  const out = await p.chat({ model: 'm', messages: [] })
  assert.equal(out, 'hasil kedua')
  assert.equal(n, 2)
})

test('provider: 400 tidak diulang', async () => {
  let n = 0
  const fetchImpl = async () => {
    n++
    return new Response('{"error":"bad request"}', { status: 400 })
  }
  const p = createOpenAICompatibleProvider({ name: 't', baseUrl: 'https://api.example', fetchImpl })
  await assert.rejects(
    () => p.chat({ model: 'm', messages: [] }),
    (err) => err instanceof ProviderError && err.status === 400
  )
  assert.equal(n, 1)
})

test('provider: visionChat mengemas content-parts gambar', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push(init)
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'ada logo' } }] }),
      { status: 200 }
    )
  }
  const p = createOpenAICompatibleProvider({ name: 'zai', baseUrl: 'https://api.example', fetchImpl })
  const out = await p.visionChat({ model: 'glm-4.6v', prompt: 'apa ini?', imageUrl: 'https://x/img.jpg' })
  assert.equal(out, 'ada logo')
  const body = JSON.parse(calls[0].body)
  const parts = body.messages[0].content
  assert.equal(parts[0].type, 'text')
  assert.equal(parts[1].type, 'image_url')
  assert.equal(parts[1].image_url.url, 'https://x/img.jpg')
})

test('provider: visionChat tanpa gambar melempar', async () => {
  const p = createOpenAICompatibleProvider({ name: 'zai', baseUrl: 'https://api.example', fetchImpl: async () => { throw new Error('tidak boleh terpanggil') } })
  await assert.rejects(() => p.visionChat({ model: 'm', prompt: 'x' }), ProviderError)
})
