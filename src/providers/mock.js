/**
 * providers/mock.js — penyedia deterministik untuk pengujian & demo.
 *
 * Tidak memanggil jaringan sama sekali. Menjawab berdasarkan antrian respons
 * yang disuntikkan; bila antrian kosong, menjawab JSON generik yang valid
 * berdasarkan kata kunci peran di dalam prompt sistem.
 */

import { ProviderError } from './openai-compatible.js'

/**
 * @param {{responses?:Array<string|{status:number,body:string}>,
 *   failFirst?:number}} opts — antrian respons (shift per panggilan);
 *   failFirst = N panggilan pertama gagal dengan 429 (uji retry).
 */
export function createMockProvider(opts = {}) {
  const { responses = [], failFirst = 0 } = opts
  let calls = 0
  let failuresLeft = failFirst

  async function chat({ messages }) {
    calls++
    if (failuresLeft > 0) {
      failuresLeft--
      throw new ProviderError('mock: kena limit (uji retry)', { status: 429 })
    }
    const next = responses.length > 0 ? responses.shift() : defaultResponse(messages)
    if (typeof next === 'object' && next.status) {
      throw new ProviderError(`mock: ${next.status} ${next.body}`, { status: next.status })
    }
    return typeof next === 'string' ? next : JSON.stringify(next)
  }

  async function visionChat({ prompt }) {
    return chat({ messages: [{ role: 'user', content: prompt }] })
  }

  return {
    name: 'mock',
    chat,
    visionChat,
    get calls() {
      return calls
    },
  }
}

function defaultResponse(messages) {
  const sys = messages.find((m) => m.role === 'system')?.content || ''
  // Pencocokan kata kunci longgar — prompt sistem tidak selalu memuat
  // nama peran secara harfiah.
  if (/naskah berita|Reporter/i.test(sys)) {
    return JSON.stringify({
      judul: 'Rapat Koordinasi Tahunan Berjalan Sukses',
      naskah:
        'Kegiatan berlangsung lancer dan dihadiri peserta dari seluruh unit kerja. ' +
        'Dalam sambutannya, pimpinan menekankan pentingnya sinergi antarunit untuk ' +
        'meningkatkan kualitas layanan publik tahun depan. Seluruh peserta berkomitmen ' +
        'menindaklanjuti hasil rapat dalam rencana kerja masing-masing unit.',
    })
  }
  if (/sunting/i.test(sys)) {
    return JSON.stringify({
      naskah:
        'Naskah hasil suntingan AI untuk keperluan pengujian. ' +
        'Panjang minimal dipenuhi dengan kalimat penjelas tambahan agar lolos validasi. ' +
        'Suntingan mencakup perbaikan ejaan, penyeragaman istilah, dan penataan paragraf.',
      ringkasanPerubahan: 'Perbaikan ejaan dan penyeragaman gaya kehumasan.',
    })
  }
  if (/caption|sosial media/i.test(sys)) {
    return JSON.stringify({
      caption: 'Sinergi makin kuat! Baca liputan lengkapnya di situs kami.',
      hashtags: ['#kehumasan', '#berita'],
    })
  }
  if (/QC|ceklis|Reviewer/i.test(sys)) {
    return JSON.stringify({
      checklist: [{ item: 'Kelengkapan naskah', lulus: true, catatan: 'Lengkap' }],
      skor: 85,
      rekomendasi: 'setuju',
      alasan: 'Naskah lengkap dan sesuai pedoman.',
    })
  }
  return JSON.stringify({ ok: true, catatan: 'respons mock generik' })
}
