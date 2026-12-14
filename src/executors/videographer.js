/**
 * executors/videographer.js — AI Videographer (Tahap 1 - Produksi).
 *
 * Menyusun rencana bidangan video: urutan adegan yang harus diambil,
 * durasi target, dan catatan teknis perekaman. Dari brief (dan sumber).
 */

import { SkipTaskError } from './base.js'

export const videographerExecutor = {
  role: 'Videographer',
  stage: 1,
  fungsi: "Menyiapkan rencana bidangan video dan durasi target perekaman.",
  kemampuan: [
    "Shot list video multi-sudut + cutaway",
    "Durasi target video akhir",
    "Catatan teknis resolusi, frame rate & audio terpisah",
  ],
  manusia: "Merekam video di lokasi (kamera, gerakan, sudut ambil).",
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 1400,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — Videographer butuh pokok bahasan untuk menyusun rencana bidangan.')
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
          'Anda adalah Videographer dokumenter kehumasan organisasi publik. Susun rencana bidangan ' +
          'video: urutan adegan wajib (wide, medium, close-up, cutaway), momen kunci, dan kebutuhan ' +
          'stabilitas/pencahayaan. Jangan mengarang fakta di luar brief. Jawab HANYA dengan JSON ' +
          '{"shotList": string[], "durasiTarget": string, "catatanTeknis": string}. shotList 6-10 butir.',
      },
      {
        role: 'user',
        content:
          `Susun rencana bidangan video untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"shotList": ["...", "..."], "durasiTarget": "mis. 3-5 menit", "catatanTeknis": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const shotList = Array.isArray(out?.shotList)
      ? out.shotList.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (shotList.length < 3) throw new Error('Videographer: shot list minimal 3 butir')
    const durasiTarget = String(out?.durasiTarget || '').trim()
    if (durasiTarget.length < 2) throw new Error('Videographer: durasi target kosong')
    const catatanTeknis = String(out?.catatanTeknis || '').trim()
    if (catatanTeknis.length < 10) throw new Error('Videographer: catatan teknis terlalu pendek')
    return { shotList, durasiTarget, catatanTeknis }
  },

  buildResult(output) {
    return {
      shotList: output.shotList,
      durasiTarget: output.durasiTarget,
      catatanTeknis: output.catatanTeknis,
      catatan: 'Rencana bidangan AI — perekaman tetap oleh videografer manusia.',
    }
  },
}
