/**
 * executors/reporter.js — AI Reporter.
 *
 * Menyusun draf naskah berita kehumasan dari judul + brief tugas.
 * Keluaran: { judul, naskah } — naskah siap ditinjau manusia.
 */

import { SkipTaskError } from './base.js'

export const reporterExecutor = {
  role: 'Reporter',
  stage: 1,
  fungsi: "Menyusun draf naskah berita kehumasan dari data kegiatan.",
  kemampuan: [
    "Judul berita siap pakai",
    "Naskah lengkap dengan struktur kehumasan",
    "Provenance model & waktu pembuatan",
  ],
  manusia: "Meliput di lapangan, mewawancarai narasumber, dan memverifikasi fakta di lokasi.",
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 2000,

  buildContext(task) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — Reporter butuh pokok bahasan untuk menulis.')
    }
    return { judulTugas: task.title, brief }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Reporter kehumasan profesional pada organisasi publik. ' +
          'Tulis naskah berita yang faktual, formal namun hangat, tanpa mengarang fakta, ' +
          'nama pejabat, atau kutipan yang tidak ada di brief. Jawab HANYA dengan JSON valid ' +
          'berbentuk {"judul": string, "naskah": string}. Judul maksimal 90 karakter. ' +
          'Naskah 3-5 paragraf, siap disunting editor.',
      },
      {
        role: 'user',
        content:
          `Susun draf naskah berita dari brief kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"judul": "...", "naskah": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('Reporter: keluaran bukan objek JSON')
    }
    const judul = String(out.judul || '').trim()
    const naskah = String(out.naskah || '').trim()
    if (judul.length < 5) throw new Error('Reporter: judul terlalu pendek')
    if (naskah.length < 200) {
      throw new Error('Reporter: naskah terlalu pendek (minimal ±200 karakter)')
    }
    return { judul, naskah }
  },

  buildResult(output) {
    return {
      judul: output.judul,
      naskah: output.naskah,
      catatan: 'Draf dihasilkan AI — perlu peninjauan manusia sebelum dipakai.',
    }
  },
}
