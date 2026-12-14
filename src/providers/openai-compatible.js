/**
 * providers/openai-compatible.js — klien chat completions OpenAI-compatible.
 *
 * Mendukung Z.ai (GLM), OpenAI, Ollama, OpenRouter, dan endpoint lain yang
 * mengikuti skema POST {baseUrl}/chat/completions. Teks maupun visi
 * (pesan berisi gambar, format content-parts) lewat jalur yang sama.
 *
 * Ketahanan: ulangi otomatis pada 429/5xx/kegagalan jaringan dengan
 * jeda menaik, plus batas waktu via AbortController.
 */

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])

/** Ekstrak JSON dari keluaran model (tahan blok kode & teks pengantar). */
export function extractJson(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new ProviderError('Keluaran model kosong')
  }
  const direct = tryParse(text)
  if (direct.ok) return direct.value
  // Coba di dalam ```json ... ``` atau ``` ... ```
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) {
    const inner = tryParse(fenced[1].trim())
    if (inner.ok) return inner.value
  }
  // Cari objek/array JSON pertama yang seimbang
  for (const [open, close] of [
    ['{', '}'],
    ['[', ']'],
  ]) {
    const start = text.indexOf(open)
    if (start === -1) continue
    let depth = 0
    for (let i = start; i < text.length; i++) {
      if (text[i] === open) depth++
      else if (text[i] === close) {
        depth--
        if (depth === 0) {
          const found = tryParse(text.slice(start, i + 1))
          if (found.ok) return found.value
          break
        }
      }
    }
  }
  throw new ProviderError('Tidak menemukan JSON valid dalam keluaran model')
}

function tryParse(s) {
  try {
    return { ok: true, value: JSON.parse(s) }
  } catch {
    return { ok: false }
  }
}

export class ProviderError extends Error {
  constructor(message, { status = 0, attempt = 0 } = {}) {
    super(message)
    this.name = 'ProviderError'
    this.status = status
    this.attempt = attempt
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Buat penyedia OpenAI-compatible.
 * @param {{name?:string, baseUrl:string, apiKey?:string,
 *   fetchImpl?:typeof fetch, timeoutMs?:number, maxAttempts?:number}} opts
 */
export function createOpenAICompatibleProvider(opts) {
  const {
    name = 'openai-compatible',
    baseUrl,
    apiKey = '',
    fetchImpl = fetch,
    timeoutMs = 120_000,
    maxAttempts = 3,
  } = opts

  if (!baseUrl) throw new ProviderError('baseUrl penyedia AI wajib diisi')

  /**
   * Kirim satu percakapan chat.
   * @param {{model:string, messages:Array<object>, temperature?:number,
   *   maxTokens?:number}} params
   * @returns {Promise<string>} isi pesan asisten
   */
  async function chat(params) {
    const { model, messages, temperature = 0.4, maxTokens } = params
    let lastErr
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await chatOnce({ model, messages, temperature, maxTokens })
      } catch (err) {
        lastErr = err
        const canRetry =
          err instanceof ProviderError &&
          (RETRYABLE_STATUS.has(err.status) || err.status === 0) &&
          attempt < maxAttempts
        if (!canRetry) throw err
        await sleep(800 * attempt) // jeda menaik: ~0.8s, 1.6s
      }
    }
    throw lastErr
  }

  async function chatOnce({ model, messages, temperature, maxTokens }) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let res
    try {
      res = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          ...(maxTokens ? { max_tokens: maxTokens } : {}),
        }),
      })
    } catch (err) {
      const msg = err?.name === 'AbortError'
        ? `Permintaan ke ${name} melewati batas waktu ${timeoutMs} ms`
        : `Gagal menghubungi ${name}: ${err?.message || err}`
      throw new ProviderError(msg)
    } finally {
      clearTimeout(timer)
    }

    if (!res.ok) {
      const body = await safeText(res)
      throw new ProviderError(
        `${name} menjawab ${res.status}: ${body.slice(0, 300)}`,
        { status: res.status }
      )
    }
    const json = await res.json().catch(() => {
      throw new ProviderError(`Respons ${name} bukan JSON valid`)
    })
    const content = json?.choices?.[0]?.message?.content
    if (typeof content !== 'string') {
      throw new ProviderError(`Struktur respons ${name} tidak dikenal (choices[0].message.content hilang)`)
    }
    return content
  }

  /**
   * Chat dengan input gambar (model visi) — content-parts OpenAI-style.
   * @param {{model:string, prompt:string, imageUrl?:string,
   *   imageBase64?:string, mimeType?:string, temperature?:number}} params
   */
  async function visionChat({ model, prompt, imageUrl, imageBase64, mimeType = 'image/jpeg', temperature = 0.2 }) {
    const parts = [{ type: 'text', text: prompt }]
    if (imageUrl) {
      parts.push({ type: 'image_url', image_url: { url: imageUrl } })
    } else if (imageBase64) {
      parts.push({
        type: 'image_url',
        image_url: { url: `data:${mimeType};base64,${imageBase64}` },
      })
    } else {
      throw new ProviderError('visionChat butuh imageUrl atau imageBase64')
    }
    return chat({ model, messages: [{ role: 'user', content: parts }], temperature })
  }

  return { name, chat, visionChat }
}

async function safeText(res) {
  try {
    return (await res.text()) || ''
  } catch {
    return ''
  }
}
