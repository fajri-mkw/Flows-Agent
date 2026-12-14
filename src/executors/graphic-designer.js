/**
 * executors/graphic-designer.js — AI Graphic Designer (Tahap 1 - Produksi).
 *
 * Menyusun konsep desain grafis: gagasan visual, elemen pendukung,
 * dan ukuran output yang dibutuhkan. Dari brief kegiatan.
 */

import { SkipTaskError } from './base.js'

export const graphicDesignerExecutor = {
  role: 'GraphicDesigner',
  stage: 1,
  fungsi: "Menyusun konsep desain grafis untuk kebutuhan kegiatan.",
  kemampuan: [
    "Konsep visual & palet warna institusi",
    "Elemen pendukung (foto/ikon/teks)",
    "Ukuran output feed, potret & web",
  ],
  manusia: "Mengeksekusi file desain final (Photoshop/Illustrator) dari konsep AI.",
  promptVersion: 'v1',
  temperature: 0.7,
  maxTokens: 1000,

  buildContext(task) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — GraphicDesigner butuh pokok bahasan untuk menyusun konsep desain.')
    }
    return { judulTugas: task.title, brief }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Graphic Designer kehumasan organisasi publik. Susun konsep desain untuk ' +
          'kebutuhan kegiatan: gagasan visual, elemen pendukung (foto/ikon/teks), dan ukuran output. ' +
          'Jangan mengarang fakta di luar brief. Jawab HANYA dengan JSON ' +
          '{"konsepDesain": string, "elemenVisual": string[], "ukuranOutput": string[]}.',
      },
      {
        role: 'user',
        content:
          `Susun konsep desain grafis untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"konsepDesain": "...", "elemenVisual": ["...", "..."], "ukuranOutput": ["...", "..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    const konsepDesain = String(out?.konsepDesain || '').trim()
    if (konsepDesain.length < 20) throw new Error('GraphicDesigner: konsep desain terlalu pendek')
    const elemenVisual = Array.isArray(out?.elemenVisual)
      ? out.elemenVisual.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (elemenVisual.length < 2) throw new Error('GraphicDesigner: minimal 2 elemen visual')
    const ukuranOutput = Array.isArray(out?.ukuranOutput)
      ? out.ukuranOutput.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (ukuranOutput.length < 2) throw new Error('GraphicDesigner: minimal 2 ukuran output')
    return { konsepDesain, elemenVisual, ukuranOutput }
  },

  buildResult(output) {
    return {
      konsepDesain: output.konsepDesain,
      elemenVisual: output.elemenVisual,
      ukuranOutput: output.ukuranOutput,
      catatan: 'Konsep AI — pengerjaan desain tetap oleh desainer manusia.',
    }
  },
}
