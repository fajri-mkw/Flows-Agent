/**
 * executors/editor-web.js — AI Editor Web Article.
 *
 * Menyunting naskah dari tugas sumber (biasanya hasil Reporter).
 * Sumber diambil dari deps.sourceTask.result.naskah; bila tugas sumber
 * tidak punya naskah, tugas dilewati dengan alasan jelas.
 */

import { SkipTaskError } from './base.js'

export const editorWebExecutor = {
  role: 'EditorWebArticle',
  stage: 2,
  fungsi: "Menyunting naskah web dari tugas sumber (hasil Reporter).",
  kemampuan: [
    "Naskah web tervalidasi panjang & gaya",
    "Ringkasan perubahan suntingan",
    "Wajib sumber ber-naskah — dilewati bila tidak ada",
  ],
  manusia: "Verifikasi akhir naskah & keputusan tayang tetap milik admin.",
  promptVersion: 'v1',
  temperature: 0.3,
  maxTokens: 3000,

  buildContext(task, deps) {
    const source = deps?.sourceTask || null
    const naskah = String(source?.result?.naskah || '').trim()
    if (!naskah) {
      throw new SkipTaskError(
        'Naskah sumber tidak tersedia — pilih tugas sumber yang punya hasil naskah (mis. hasil Reporter).'
      )
    }
    return {
      judulTugas: task.title,
      judulSumber: source.result.judul || source.title,
      naskah,
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Web Article kehumasan. Sunting naskah: perbaiki ejaan, tata bahasa, ' +
          'konsistensi istilah, dan alur paragraf. JANGAN menambah fakta baru. Pertahankan gaya formal-kehumasan. ' +
          'Jawab HANYA dengan JSON {"naskah": string, "ringkasanPerubahan": string}.',
      },
      {
        role: 'user',
        content:
          `Sunting naskah berikut untuk publikasi web.\n\n` +
          `Judul (rujukan): ${ctx.judulSumber}\n\n` +
          `NASKAH:\n${ctx.naskah}\n\n` +
          `Jawab hanya dengan JSON {"naskah": "...", "ringkasanPerubahan": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const naskah = String(out?.naskah || '').trim()
    if (naskah.length < 150) throw new Error('EditorWeb: hasil suntingan terlalu pendek')
    const ringkasan = String(out?.ringkasanPerubahan || '').trim() || 'Perbaikan menyeluruh.'
    return { naskah, ringkasanPerubahan: ringkasan }
  },

  buildResult(output) {
    return {
      naskah: output.naskah,
      ringkasanPerubahan: output.ringkasanPerubahan,
    }
  },
}
