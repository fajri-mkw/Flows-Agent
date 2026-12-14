/**
 * executors/podcast-operator.js — AI Podcast Operator (Tahap 2 - Pasca
 * Produksi).
 *
 * Menyiapkan draf judul episode + deskripsi untuk unggahan podcast /
 * YouTube. Penempatan tautan (URL) tetap langkah manusia.
 */

import { SkipTaskError } from './base.js'

export const podcastOperatorExecutor = {
  role: 'PodcastOperator',
  stage: 2,
  fungsi: "Menulis judul & deskripsi episode podcast/YouTube.",
  kemampuan: [
    "Judul episode yang menarik",
    "Deskripsi 2-4 kalimat",
    "Siap tempel di platform podcast",
  ],
  manusia: "Merekam & mengedit audio episode podcast.",
  promptVersion: 'v1',
  temperature: 0.6,
  maxTokens: 800,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — PodcastOperator butuh pokok bahasan untuk menulis deskripsi.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Podcast Operator kehumasan organisasi publik. Tulis judul episode yang menarik ' +
          'dan deskripsi episode (ringkasan isi + ajakan mendengarkan). Jangan mengarang fakta atau ' +
          'narasumber di luar brief. Jawab HANYA dengan JSON ' +
          '{"judulEpisode": string, "deskripsi": string}. Deskripsi 2-4 kalimat.',
      },
      {
        role: 'user',
        content:
          `Siapkan judul & deskripsi episode podcast untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"judulEpisode": "...", "deskripsi": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const judulEpisode = String(out?.judulEpisode || '').trim()
    if (judulEpisode.length < 5) throw new Error('PodcastOperator: judul episode terlalu pendek')
    const deskripsi = String(out?.deskripsi || '').trim()
    if (deskripsi.length < 40) throw new Error('PodcastOperator: deskripsi terlalu pendek')
    return { judulEpisode, deskripsi }
  },

  buildResult(output) {
    return {
      judulEpisode: output.judulEpisode,
      deskripsi: output.deskripsi,
      catatan: 'Draf AI — unggahan & tautan tetap dikelola operator manusia.',
    }
  },
}
