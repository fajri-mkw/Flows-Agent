/**
 * executors/editor-sosmed.js — AI Editor Template Sosial Media.
 *
 * Menyiapkan caption + hashtag dari judul + brief (dan naskah/judul
 * tugas sumber bila dipilih). Pengambilan foto tetap langkah manusia —
 * hasil hanya catat kebutuhan slot foto.
 */

import { SkipTaskError } from './base.js'

export const editorSosmedExecutor = {
  role: 'EditorTemplateSosialMedia',
  stage: 3,
  fungsi: "Membuat caption & hashtag template media sosial.",
  kemampuan: [
    "Caption sesuai identitas kehumasan",
    "Hashtag pendukung jangkauan",
    "Slot foto pendukung",
  ],
  manusia: "Menyesuaikan caption dengan visual/foto final sebelum diunggah.",
  promptVersion: 'v1',
  temperature: 0.6,
  maxTokens: 800,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — butuh pokok bahasan untuk menulis caption.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
      cuplikanNaskah: String(source?.result?.naskah || '').slice(0, 600),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah pengelola media sosial kehumasan organisasi publik. Tulis caption yang hangat, ' +
          'ringkas (maks ±280 karakter), sesuai identitas kehumasan, tanpa emoji berlebihan (maksimal 2) ' +
          'dan tanpa mengarang fakta. Jawab HANYA dengan JSON ' +
          '{"caption": string, "hashtags": string[]} (3-6 hashtag tanpa spasi).',
      },
      {
        role: 'user',
        content:
          `Buat caption unggahan sosial media untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          `Brief: ${ctx.brief}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          (ctx.cuplikanNaskah ? `Cuplikan naskah: ${ctx.cuplikanNaskah}\n` : '') +
          `\nJawab hanya dengan JSON {"caption": "...", "hashtags": ["...", "..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    const caption = String(out?.caption || '').trim()
    if (caption.length < 20) throw new Error('Sosmed: caption terlalu pendek')
    const hashtags = Array.isArray(out?.hashtags)
      ? out.hashtags.map((h) => String(h).trim()).filter(Boolean)
      : []
    if (hashtags.length < 2) throw new Error('Sosmed: minimal 2 hashtag')
    return { caption, hashtags }
  },

  buildResult(output) {
    return {
      caption: output.caption,
      hashtags: output.hashtags,
      slotFoto: 'Lampirkan 3-6 foto pendukung saat mengunggah.',
    }
  },
}
