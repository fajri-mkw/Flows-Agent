/**
 * providers/mock.js — penyedia deterministik untuk pengujian & demo.
 *
 * Tidak memanggil jaringan sama sekali. Menjawab berdasarkan antrian respons
 * yang disuntikkan; bila antrian kosong, menjawab JSON generik yang valid
 * berdasarkan frasa peran di dalam prompt sistem (cocok untuk semua 14
 * peran — kata kunci diurutkan dari yang paling spesifik).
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
    /Publisher Social Media|PublisherSocialMedia/,
    {
      captionPublikasi: 'Liputan lengkap kegiatan ini sudah tayang di kanal kami. Simak dan bagikan!',
      waktuTerbaik: '07.30-09.00 WITA (hari kerja)',
      hashtag: ['#kehumasan', '#informasi', '#layananpublik'],
    },
  ],
  [
    /Publisher Web|PublisherWeb/,
    {
      metaJudul: 'Kegiatan Kehumasan Sukses Diselenggarakan',
      metaDeskripsi:
        'Liputan lengkap kegiatan kehumasan: sambutan pimpinan, rangkaian acara, dan hasil yang dicapai. Baca selengkapnya di situs resmi.',
      kataKunci: ['kehumasan', 'kegiatan', 'informasi publik'],
    },
  ],
  [
    /Streaming Operator|StreamingOperator/,
    {
      pengumumanStreaming:
        'Siaran langsung kegiatan akan tersedia melalui kanal resmi kami. Nantikan dan saksikan seluruh rangkaian acara secara daring.',
      checklistSiaran: [
        'Cek kamera dan komposisi frame',
        'Uji audio input dan level suara',
        'Pastikan jaringan cadangan siap',
        'Rehearsal 15 menit sebelum mulai',
        'Siapkan penjaga siaran selama acara',
      ],
    },
  ],
  [
    /Podcast Operator|PodcastOperator/,
    {
      judulEpisode: 'Sinergi untuk Layanan Publik yang Lebih Baik',
      deskripsi:
        'Episode ini membahas rangkaian kegiatan terbaru serta langkah lanjut yang disepakati. ' +
        'Dengarkan sampai akhir untuk memahami arah kebijakan dan rencana kerja ke depan.',
    },
  ],
  [
    /Editor Video|EditorVideo/,
    {
      outlineEditing: [
        'Pembuka: judul kegiatan + lokasi (5-8 detik)',
        'Establishing shot suasana kegiatan',
        'Sambutan pimpinan (potong bagian inti)',
        'Rangkaian kegiatan utama (b-roll pendukung)',
        'Suasana partisipasi peserta',
        'Penutup: kesimpulan + logo organisasi',
      ],
      catatanTeknis: 'Gunakan transisi halus, musik latar instrumental lembut, dan lower-third nama pembicara.',
    },
  ],
  [
    /Editor Foto|EditorFoto/,
    {
      urutanSeleksi: [
        'Foto pembukaan/protokoler dengan pimpinan',
        'Foto kegiatan inti (3-5 foto terbaik)',
        'Foto interaksi dan partisipasi peserta',
        'Foto suasana venue sebagai pelengkap',
      ],
      catatanEditing: 'Samaran warna hangat konsisten, crop 3:2 untuk web, retouch ringan pada gangguan tepi.',
    },
  ],
  [
    /Photographer/,
    {
      shotList: [
        'Wide shot venue sebelum acara dimulai',
        'Dokumentasi spanduk/backdrop kegiatan',
        'Foto sambutan pimpinan (medium + close-up)',
        'Foto kegiatan inti dari beberapa sudut',
        'Foto partisipasi dan interaksi peserta',
        'Foto dokumentasi bersama seluruh peserta',
      ],
      catatanTeknis: 'Bawa lensa lebar dan tele; utamakan cahaya alami; siapkan baterai dan kartu memori cadangan.',
    },
  ],
  [
    /Videographer/,
    {
      shotList: [
        'Establishing shot venue dan lingkungan',
        'Rekaman sambutan pimpinan (tripod, stabil)',
        'B-roll kegiatan inti dari 2-3 sudut',
        'Close-up detail kegiatan (hands, props)',
        'Reaksi partisipasi peserta',
        'Penutup: suasana akhir kegiatan',
      ],
      durasiTarget: '3-5 menit',
      catatanTeknis: 'Rekam 4K bila memungkinkan, frame rate 25fps, audio ambil dari sumber terpisah.',
    },
  ],
  [
    /petugas Audio/,
    {
      kebutuhanAudio: [
        'Mikrofon handheld untuk sambutan',
        'Lavalier untuk pembicara utama',
        'Perekam cadangan (handy recorder)',
        'Perekam ambient ruangan',
      ],
      catatanTeknis: 'Uji level sebelum acara; hindari penempatan kabel di jalur lalu-lalang; siapkan baterai cadangan.',
    },
  ],
  [
    /Graphic Designer|GraphicDesigner/,
    {
      konsepDesain:
        'Konsep bersih dan formal: komposisi foto kegiatan sebagai elemen utama, judul tegas di sepertiga atas, palet warna institusi.',
      elemenVisual: ['Foto kegiatan utama', 'Logo organisasi', 'Judul & tanggal kegiatan', 'Aksen garis warna institusi'],
      ukuranOutput: ['1080x1080 (feed)', '1080x1350 (potret)', '1920x1080 (web/header)'],
    },
  ],
  [
    /Editor Web Article|menyunting naskah/,
    {
      naskah:
        'Naskah hasil suntingan AI untuk keperluan pengujian. ' +
        'Panjang minimal dipenuhi dengan kalimat penjelas tambahan agar lolos validasi. ' +
        'Suntingan mencakup perbaikan ejaan, penyeragaman istilah, dan penataan paragraf.',
      ringkasanPerubahan: 'Perbaikan ejaan dan penyeragaman gaya kehumasan.',
    },
  ],
  [
    /Reporter|naskah berita/,
    {
      judul: 'Rapat Koordinasi Tahunan Berjalan Sukses',
      naskah:
        'Kegiatan berlangsung lancer dan dihadiri peserta dari seluruh unit kerja. ' +
        'Dalam sambutannya, pimpinan menekankan pentingnya sinergi antarunit untuk ' +
        'meningkatkan kualitas layanan publik tahun depan. Seluruh peserta berkomitmen ' +
        'menindaklanjuti hasil rapat dalam rencana kerja masing-masing unit.',
    },
  ],
  [
    /caption|sosial media/,
    {
      caption: 'Sinergi makin kuat! Baca liputan lengkapnya di situs kami.',
      hashtags: ['#kehumasan', '#berita'],
    },
  ],
  [
    /QC|ceklis/,
    {
      checklist: [{ item: 'Kelengkapan naskah', lulus: true, catatan: 'Lengkap' }],
      skor: 85,
      rekomendasi: 'setuju',
      alasan: 'Naskah lengkap dan sesuai pedoman.',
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
