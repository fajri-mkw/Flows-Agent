/**
 * executors/editor-konten.js — AI Editor Konten (Tahap 3 — Pasca Produksi).
 *
 * Mengambil produk spesialis Tahap 2 (transkrip / foto siap publish /
 * video teredit / resep desain) dan menyusunnya menjadi konten final
 * siap tayang: judul + konten + caption + hashtag.
 * Tanpa produk sumber → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const editorKontenExecutor = {
  role: 'EditorKonten',
  stage: 3,
  fungsi: 'Menyunting produk Tahap 2 menjadi konten final siap tayang (judul, isi, caption).',
  kemampuan: [
    'Judul siap tayang',
    'Konten final (naskah/deskripsi produk)',
    'Caption + hashtag siap unggah',
  ],
  manusia: 'Manajer memutuskan konten final layak tayang (gerbang Review di Tahap 4).',
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 2000,

  buildContext(task, deps) {
    const sumber = deps?.sourceTask || null
    const brief = String(task.brief || '').trim()
    if (!sumber || !sumber.result) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Produk Tahap 2 (Produksi) belum ada — EditorKonten tidak punya bahan untuk disunting.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — EditorKonten butuh produk/bahan untuk disunting.')
      }
    }
    const isiSumber = sumber?.result
      ? Object.keys(sumber.result)
          .filter((k) => !['aiGenerated', 'catatan', 'draft'].includes(k))
          .map((k) => `${k}: ${typeof sumber.result[k] === 'string' ? String(sumber.result[k]).slice(0, 400) : JSON.stringify(sumber.result[k]).slice(0, 300)}`)
          .join('\n')
      : brief
    return { judulTugas: task.title, brief, sumberRole: sumber?.role || null, isiSumber }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Konten kehumasan profesional. Anda menerima produk AI spesialis ' +
          'produksi (transkrip teks, foto siap publish, video teredit, atau resep desain) dan ' +
          'menyuntingnya menjadi konten final siap tayang. Jujur pada bahan — jangan mengarang ' +
          'fakta. Jawab HANYA dengan JSON valid berbentuk {"judul": string, "konten": string, ' +
          '"caption": string, "hashtags": string[]} — judul maksimal 90 karakter, konten ' +
          'minimal 150 karakter, caption minimal 20 karakter, hashtags minimal 2 butir.',
      },
      {
        role: 'user',
        content:
          `Susun konten final siap tayang dari produk berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.sumberRole ? `Sumber (hasil ${ctx.sumberRole}):\n${ctx.isiSumber}\n` : `Bahan: ${ctx.isiSumber}\n`) +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"judul": "...", "konten": "...", "caption": "...", "hashtags": ["..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('EditorKonten: keluaran bukan objek JSON')
    }
    const judul = String(out.judul || '').trim()
    const konten = String(out.konten || '').trim()
    const caption = String(out.caption || '').trim()
    const hashtags = Array.isArray(out.hashtags)
      ? out.hashtags.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : []
    if (judul.length < 5 || judul.length > 90) throw new Error('EditorKonten: judul tidak valid (5-90 karakter)')
    if (konten.length < 150) throw new Error('EditorKonten: konten terlalu pendek (minimal ±150 karakter)')
    if (caption.length < 20) throw new Error('EditorKonten: caption terlalu pendek')
    if (hashtags.length < 2) throw new Error('EditorKonten: minimal 2 hashtag')
    return { judul, konten, caption, hashtags }
  },

  buildResult(output) {
    return {
      judul: output.judul,
      konten: output.konten,
      caption: output.caption,
      hashtags: output.hashtags,
      catatan: 'Konten final hasil suntingan AI — tetap melalui gerbang Review sebelum tayang.',
    }
  },
}
