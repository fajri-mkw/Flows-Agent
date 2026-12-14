/**
 * executors/editor-foto.js — AI Editor Foto (Tahap 2 - Pasca Produksi).
 *
 * Menyusun panduan seleksi & pemrosesan foto: urutan prioritas foto,
 * kriteria seleksi, dan catatan penyuntingan — dari brief dan/atau
 * shot list tugas sumber (biasanya hasil Photographer).
 */

import { SkipTaskError } from './base.js'

export const editorFotoExecutor = {
  role: 'EditorFoto',
  stage: 2,
  fungsi: "Menyusun panduan seleksi & pemrosesan foto.",
  kemampuan: [
    "Urutan prioritas foto terbaik",
    "Kriteria seleksi (tajam/momen/komposisi)",
    "Panduan warna, crop & retouch ringan",
  ],
  manusia: "Menyeleksi & memproses foto di software (Lightroom/Photoshop).",
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 1000,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — EditorFoto butuh pokok bahasan untuk menyusun panduan seleksi.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
      shotListSumber: Array.isArray(source?.result?.shotList) ? source.result.shotList.slice(0, 10) : [],
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Foto kehumasan organisasi publik. Susun panduan seleksi dan pemrosesan ' +
          'foto: prioritas foto yang dipakai, kriteria seleksi (tajam, momen, komposisi), dan ' +
          'penyuntingan yang dibutuhkan (warna, crop, retouch ringan). Jangan menambah fakta baru. ' +
          'Jawab HANYA dengan JSON {"urutanSeleksi": string[], "catatanEditing": string}. ' +
          'urutanSeleksi 3-6 butir berurutan.',
      },
      {
        role: 'user',
        content:
          `Susun panduan seleksi & pemrosesan foto untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul berita terkait: ${ctx.judulSumber}\n` : '') +
          (ctx.shotListSumber.length ? `Shot list sumber: ${ctx.shotListSumber.join('; ')}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"urutanSeleksi": ["...", "..."], "catatanEditing": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const urutanSeleksi = Array.isArray(out?.urutanSeleksi)
      ? out.urutanSeleksi.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (urutanSeleksi.length < 3) throw new Error('EditorFoto: urutan seleksi minimal 3 butir')
    const catatanEditing = String(out?.catatanEditing || '').trim()
    if (catatanEditing.length < 10) throw new Error('EditorFoto: catatan editing terlalu pendek')
    return { urutanSeleksi, catatanEditing }
  },

  buildResult(output) {
    return {
      urutanSeleksi: output.urutanSeleksi,
      catatanEditing: output.catatanEditing,
      catatan: 'Panduan AI — seleksi & pemrosesan tetap oleh editor foto manusia.',
    }
  },
}
