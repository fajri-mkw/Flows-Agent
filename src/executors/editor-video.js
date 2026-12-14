/**
 * executors/editor-video.js — AI Editor Video (Tahap 2 - Pasca Produksi).
 *
 * Menyusun outline editing video: urutan adegan, struktur durasi, dan
 * catatan teknis — dari brief dan/atau naskah tugas sumber (biasanya
 * hasil Reporter/Videographer).
 */

import { SkipTaskError } from './base.js'

export const editorVideoExecutor = {
  role: 'EditorVideo',
  stage: 2,
  fungsi: "Menyusun outline editing video dari naskah/brief kegiatan.",
  kemampuan: [
    "Urutan segmen + perkiraan durasi",
    "Kebutuhan b-roll & musik latar",
    "Lower-third nama pembicara",
  ],
  manusia: "Mengedit video di software editing (Premiere/CapCut) sesuai outline AI.",
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 1400,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — EditorVideo butuh pokok bahasan untuk menyusun outline.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
      naskahSumber: String(source?.result?.naskah || '').slice(0, 1500),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Video kehumasan organisasi publik. Susun outline editing video: ' +
          'urutan segmen (pembuka, isi, penutup), perkiraan durasi tiap segmen, kebutuhan b-roll, ' +
          'dan musik latar. Jangan menambah fakta baru di luar naskah/brief. Jawab HANYA dengan JSON ' +
          '{"outlineEditing": string[], "catatanTeknis": string}. outlineEditing 4-8 butir berurutan.',
      },
      {
        role: 'user',
        content:
          `Susun outline editing video untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          (ctx.naskahSumber ? `Cuplikan naskah: ${ctx.naskahSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"outlineEditing": ["...", "..."], "catatanTeknis": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const outlineEditing = Array.isArray(out?.outlineEditing)
      ? out.outlineEditing.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (outlineEditing.length < 3) throw new Error('EditorVideo: outline minimal 3 butir')
    const catatanTeknis = String(out?.catatanTeknis || '').trim()
    if (catatanTeknis.length < 10) throw new Error('EditorVideo: catatan teknis terlalu pendek')
    return { outlineEditing, catatanTeknis }
  },

  buildResult(output) {
    return {
      outlineEditing: output.outlineEditing,
      catatanTeknis: output.catatanTeknis,
      catatan: 'Outline AI — eksekusi editing tetap oleh editor video manusia.',
    }
  },
}
