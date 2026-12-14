/**
 * executors/publisher-socialmedia.js — AI Publisher Social Media
 * (Tahap 5 - Publikasi).
 *
 * Menyiapkan draf caption publikasi + rekomendasi waktu unggah untuk
 * media sosial. Unggah ke platform tetap langkah manusia.
 */

import { SkipTaskError } from './base.js'

export const publisherSocialMediaExecutor = {
  role: 'PublisherSocialMedia',
  stage: 5,
  fungsi: "Menyiapkan caption & jadwal publikasi sosial media.",
  kemampuan: [
    "Caption publikasi ringkas",
    "Rekomendasi waktu unggah terbaik",
    "Hashtag pendukung jangkauan",
  ],
  manusia: "Mengunggah ke sosial media & memantau tanggapan audiens.",
  promptVersion: 'v1',
  temperature: 0.6,
  maxTokens: 800,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — PublisherSocialMedia butuh pokok bahasan untuk menulis caption.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
      captionSumber: String(source?.result?.caption || '').slice(0, 400),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Publisher Social Media kehumasan organisasi publik. Siapkan caption publikasi ' +
          '(ringkas, sesuai identitas kehumasan, maks 2 emoji) dan rekomendasi waktu unggah terbaik ' +
          'untuk audiens organisasi publik di Indonesia. Jangan mengarang fakta. Jawab HANYA dengan ' +
          'JSON {"captionPublikasi": string, "waktuTerbaik": string, "hashtag": string[]} ' +
          '(3-6 hashtag tanpa spasi).',
      },
      {
        role: 'user',
        content:
          `Siapkan caption & jadwal publikasi sosial media untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          (ctx.captionSumber ? `Caption sumber: ${ctx.captionSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"captionPublikasi": "...", "waktuTerbaik": "...", "hashtag": ["...", "..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    const captionPublikasi = String(out?.captionPublikasi || '').trim()
    if (captionPublikasi.length < 20) throw new Error('PublisherSocialMedia: caption terlalu pendek')
    const waktuTerbaik = String(out?.waktuTerbaik || '').trim()
    if (waktuTerbaik.length < 3) throw new Error('PublisherSocialMedia: waktu unggah kosong')
    const hashtag = Array.isArray(out?.hashtag)
      ? out.hashtag.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (hashtag.length < 2) throw new Error('PublisherSocialMedia: minimal 2 hashtag')
    return { captionPublikasi, waktuTerbaik, hashtag }
  },

  buildResult(output) {
    return {
      captionPublikasi: output.captionPublikasi,
      waktuTerbaik: output.waktuTerbaik,
      hashtag: output.hashtag,
      catatan: 'Draf AI — unggah ke platform tetap oleh publisher manusia.',
    }
  },
}
