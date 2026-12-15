/**
 * providers/mock.js — penyedia deterministik untuk pengujian & demo.
 *
 * Tidak memanggil jaringan sama sekali. Menjawab berdasarkan antrian respons
 * yang disuntikkan; bila antrian kosong, menjawab JSON generik yang valid
 * berdasarkan frasa peran di dalam prompt sistem (cocok untuk semua peran
 * v4 — kata kunci diurutkan dari yang paling spesifik).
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

/** Respons default per peran — semua lolos validasi parseOutput perannya. */
const ROLE_RESPONSES = [
  [
    /Kurator Bahan|KuratorBahan/,
    {
      ringkasanBahan:
        'Bahan terdiri atas rekaman utama kegiatan beserta dokumentasi pendukung dari manajer.',
      rencanaProduksi:
        'Spesialis sesuai jenis bahan mengolah produk, EditorKonten merangkai konten final, Reviewer memeriksa, Publisher mengemas.',
      catatan: 'Rencana produksi siap diikuti worker tahap berikutnya.',
    },
  ],
  [
    /Editor Konten|EditorKonten/,
    {
      judul: 'Kegiatan Berjalan Sukses, Sinergi Unit Diperkuat',
      konten:
        'Konten final hasil suntingan: kegiatan berlangsung lancer dan dihadiri peserta dari seluruh unit kerja. ' +
        'Pimpinan menekankan pentingnya sinergi antarunit untuk meningkatkan kualitas layanan publik. ' +
        'Seluruh peserta berkomitmen menindaklanjuti hasil kegiatan dalam rencana kerja masing-masing unit.',
      caption: 'Sinergi makin kuat untuk layanan publik yang lebih baik — tonton selengkapnya!',
      hashtags: ['#kehumasan', '#layananpublik', '#sinergi'],
    },
  ],
  [
    /Publisher/,
    {
      metaJudul: 'Kegiatan Kehumasan Sukses Diselenggarakan',
      metaDeskripsi:
        'Liputan lengkap kegiatan kehumasan: sambutan pimpinan, rangkaian acara, dan hasil yang dicapai. Baca selengkapnya di situs resmi.',
      kataKunci: ['kehumasan', 'kegiatan', 'informasi publik'],
      captionPublikasi: 'Liputan lengkap kegiatan ini sudah tayang di kanal kami. Simak dan bagikan!',
      hashtag: ['#kehumasan', '#informasi', '#layananpublik'],
      waktuTerbaik: '07.30-09.00 WITA (hari kerja)',
    },
  ],
  [
    /Reviewer|QC/,
    {
      checklist: [
        { item: 'Kelengkapan produk produksi', lulus: true, catatan: 'Semua produk ada' },
        { item: 'Kesesuaian dengan brief kegiatan', lulus: true, catatan: 'Sesuai' },
        { item: 'Kesiapan publish', lulus: true, catatan: 'Siap unggah' },
      ],
      skor: 85,
      rekomendasi: 'setuju',
      alasan: 'Produk lengkap dan sesuai pedoman kehumasan.',
    },
  ],
  [
    /Transkriptor/,
    {
      transkrip:
        'Narator: Kegiatan dibuka oleh pimpinan dengan sambutan pembukaan. ' +
        'Narasumber 1: Kami berharap kegiatan ini meningkatkan kualitas layanan publik. ' +
        'Narator: Rangkaian acara dilanjutkan dengan sesi tanya jawab peserta. ' +
        'Narasumber 2: [perlu cek rekaman] Komitmen lanjut akan dituangkan dalam rencana kerja.',
      ringkasan:
        'Rekaman memuat sambutan pembukaan pimpinan, inti sambutan narasumber, dan sesi tanya jawab peserta.',
      kutipan: [
        'Kami berharap kegiatan ini meningkatkan kualitas layanan publik.',
        'Komitmen lanjut akan dituangkan dalam rencana kerja.',
      ],
    },
  ],
  [
    /Editor Foto/,
    {
      daftarPengolahan: [
        'IMG_0001: warna hangat +6, kontras +10, crop 4:5, retouch gangguan tepi',
        'IMG_0002-IMG_0006 (kelompok kegiatan inti): penyesuaian eksposur seragam, crop 4:5',
        'IMG_0007 (dokumentasi bersama): warna institusi, crop 16:9 untuk header',
      ],
      template: 'Template Berita v2 — rasio 4:5, logo kiri-atas, watermark kanan-bawah',
      caption: 'Dokumentasi lengkap kegiatan sudah siap — kunjungi kanal resmi kami!',
      hashtags: ['#kehumasan', '#dokumentasi', '#layananpublik'],
    },
  ],
  [
    /Editor Video/,
    {
      versiShort:
        'Short 9:16 (45 detik): hook 3 detik pertama momen puncak, sambutan inti 10 detik, rangkaian kegiatan 25 detik, ajakan 7 detik; teks layar besar.',
      versiPanjang:
        'Versi panjang 16:9 (3-4 menit): judul pembuka, establishing shot venue, sambutan lengkap, rangkaian acara kronologis, kesan peserta, penutup logo.',
      langkahEditing: [
        'Seleksi klip terbaik per segmen',
        'Potong hook 3 detik pertama untuk Short',
        'Subtitle otomatis + koreksi manual',
        'Musik latar instrumental lembut -18dB',
        'Lower-third nama pembicara',
      ],
      caption: 'Tonton rangkaian kegiatan kami dalam versi singkat dan lengkap!',
      hashtags: ['#kehumasan', '#video', '#shorts'],
    },
  ],
  [
    /Desainer Grafis|DesainerGrafis/,
    {
      produk: [
        'Flayer A5 — konsep bersih: foto kegiatan kanan, judul kiri, tanggal & lokasi bawah',
        'Spanduk 3x1 m — logo institusi kiri, judul besar tengah, aksen garis warna institusi',
        'Poster 1080x1350 — foto utama atas, judul & info kontak bawah',
      ],
      judulTeks: 'Sinergi untuk Layanan Publik yang Lebih Baik',
      paletWarna: 'Biru institusi #1B4F8A, aksen emas #D4A017, netral putih-abu',
      catatan: 'Resep desain siap dieksekusi di software oleh manusia.',
    },
  ],
]

function defaultResponse(messages) {
  const sys = messages.find((m) => m.role === 'system')?.content || ''
  for (const [test, response] of ROLE_RESPONSES) {
    if (test.test(sys)) return JSON.stringify(response)
  }
  return JSON.stringify({ ok: true, catatan: 'respons mock generik' })
}
