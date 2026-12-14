/**
 * executors/photographer.js — AI Photographer (Tahap 1 - Produksi).
 *
 * Menyusun shot list foto: daftar bidangan wajib untuk dokumentasi
 * kegiatan, dari brief (dan judul tugas sumber bila dipilih).
 * Pengambilan foto tetap langkah manusia — hasil ini rencana bidangan.
 */

import { SkipTaskError } from './base.js'

export const photographerExecutor = {
  role: 'Photographer',
  stage: 1,
  fungsi: "Menyiapkan rencana bidangan (shot list) foto dokumentasi kegiatan.",
  kemampuan: [
    "Shot list 6-10 bidangan wajib (wide/medium/close-up)",
    "Catatan teknis lensa, cahaya & cadangan daya",
    "Memanfaatkan judul berita terkait sebagai konteks",
  ],
  manusia: "Memotret di lokasi kegiatan — momen nyata hanya bisa diambil manusia.",
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 1200,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — Photographer butuh pokok bahasan untuk menyusun rencana bidangan.')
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
          'Anda adalah Photographer dokumenter kehumasan organisasi publik. Susun shot list foto ' +
          'kegiatan: bidangan wajib, variasi (wide/medium/close-up), dan momen kunci. Jangan mengarang ' +
          'fakta di luar brief. Jawab HANYA dengan JSON {"shotList": string[], "catatanTeknis": string}. ' +
          'shotList berisi 6-10 butir, tiap butir satu kalimat.',
      },
      {
        role: 'user',
        content:
          `Susun rencana bidangan foto untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"shotList": ["...", "..."], "catatanTeknis": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const shotList = Array.isArray(out?.shotList)
      ? out.shotList.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (shotList.length < 3) throw new Error('Photographer: shot list minimal 3 butir')
    const catatanTeknis = String(out?.catatanTeknis || '').trim()
    if (catatanTeknis.length < 10) throw new Error('Photographer: catatan teknis terlalu pendek')
    return { shotList, catatanTeknis }
  },

  buildResult(output) {
    return {
      shotList: output.shotList,
      catatanTeknis: output.catatanTeknis,
      catatan: 'Rencana bidangan AI — eksekusi foto tetap oleh fotografer manusia.',
    }
  },
}
