/**
 * executors/editor-video.js — AI Editor Video (spesialis video → siap publish).
 *
 * Bahan mentah: video mentah dari petugas lapangan (manusia).
 * Produk jadi: resep editing dua versi siap publish — Short vertikal
 * (9:16, <60 detik) dan versi panjang (16:9) + langkah editing + caption.
 * Tanpa bahan video → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const editorVideoExecutor = {
  role: 'EditorVideo',
  stage: 2,
  bahan: 'video',
  produk: 'Video teredit siap publish — Short (9:16) + versi panjang (16:9)',
  fungsi: 'Mengedit video mentah menjadi video siap publish: versi Short dan versi panjang.',
  kemampuan: [
    'Resep versi Short (9:16, <60 detik, hook pembuka)',
    'Resep versi panjang (16:9, kronologis lengkap)',
    'Langkah editing + caption siap publish',
  ],
  manusia: 'Manajer mengunggah video mentah; rendering final di software editing tetap milik manusia.',
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 2200,

  buildContext(task, deps) {
    const bahan = (deps?.materials || []).filter((m) => m.jenis === 'video')
    const brief = String(task.brief || '').trim()
    if (bahan.length === 0) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Bahan video belum diunggah manajer — EditorVideo tidak punya bahan untuk diproses.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — EditorVideo butuh keterangan video mentah.')
      }
    }
    return {
      judulTugas: task.title,
      brief,
      daftarBahan: bahan.map(
        (m) =>
          `${m.namaFile} — diunggah: ${m.diunggahOleh || 'manajer'}` +
          (m.keterangan ? ` — catatan: ${m.keterangan}` : '')
      ),
    }
  },

  buildMessages(ctx) {
    const bahan = ctx.daftarBahan.length
      ? `Video mentah dari petugas lapangan:\n- ${ctx.daftarBahan.join('\n- ')}`
      : `Keterangan video: ${ctx.brief}`
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Video kehumasan profesional. Anda menyusun resep editing lengkap ' +
          'dari video mentah petugas lapangan menjadi dua versi siap publish: Short vertikal ' +
          '9:16 (maksimal 60 detik, hook kuat di 3 detik pertama, teks layar) dan versi panjang ' +
          '16:9 (kronologis lengkap). Jawab HANYA dengan JSON valid berbentuk ' +
          '{"versiShort": string, "versiPanjang": string, "langkahEditing": string[], ' +
          '"caption": string, "hashtags": string[]} — versiShort & versiPanjang masing-masing ' +
          'minimal 40 karakter (konsep + alur + durasi), langkahEditing minimal 3 butir, ' +
          'caption minimal 20 karakter, hashtags minimal 2 butir.',
      },
      {
        role: 'user',
        content:
          `Susun resep editing dua versi dari video mentah berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n${bahan}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"versiShort": "...", "versiPanjang": "...", "langkahEditing": ["..."], "caption": "...", "hashtags": ["..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('EditorVideo: keluaran bukan objek JSON')
    }
    const versiShort = String(out.versiShort || '').trim()
    const versiPanjang = String(out.versiPanjang || '').trim()
    const langkahEditing = Array.isArray(out.langkahEditing)
      ? out.langkahEditing.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
      : []
    const caption = String(out.caption || '').trim()
    const hashtags = Array.isArray(out.hashtags)
      ? out.hashtags.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : []
    if (versiShort.length < 40) throw new Error('EditorVideo: resep versi Short terlalu pendek')
    if (versiPanjang.length < 40) throw new Error('EditorVideo: resep versi panjang terlalu pendek')
    if (langkahEditing.length < 3) throw new Error('EditorVideo: minimal 3 langkah editing')
    if (caption.length < 20) throw new Error('EditorVideo: caption terlalu pendek')
    if (hashtags.length < 2) throw new Error('EditorVideo: minimal 2 hashtag')
    return { versiShort, versiPanjang, langkahEditing, caption, hashtags }
  },

  buildResult(output) {
    return {
      versiShort: output.versiShort,
      versiPanjang: output.versiPanjang,
      langkahEditing: output.langkahEditing,
      caption: output.caption,
      hashtags: output.hashtags,
      catatan: 'Resep editing dua versi siap — rendering di software tetap manusia.',
    }
  },
}
