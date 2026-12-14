/**
 * executors/streaming-operator.js — AI Streaming Operator (Tahap 2 - Pasca
 * Produksi).
 *
 * Menyiapkan draf pengumuman siaran streaming + ceklis teknis siaran.
 * Penempatan tautan streaming (URL) tetap langkah manusia.
 */

import { SkipTaskError } from './base.js'

export const streamingOperatorExecutor = {
  role: 'StreamingOperator',
  stage: 2,
  fungsi: "Menyiapkan pengumuman & ceklis teknis siaran streaming.",
  kemampuan: [
    "Draf pengumuman siaran",
    "Ceklis kamera/audio/jaringan/rehearsal",
    "Tautan URL tetap dikelola manusia",
  ],
  manusia: "Mengoperasikan encoder/siaran & menempelkan URL streaming ke platform.",
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 900,

  buildContext(task) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — StreamingOperator butuh pokok bahasan untuk menyiapkan siaran.')
    }
    return { judulTugas: task.title, brief }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Streaming Operator kehumasan organisasi publik. Siapkan draf pengumuman siaran ' +
          'streaming (untuk web/sosial media) dan ceklis teknis siaran (kamera, audio, jaringan, ' +
          'rehearsal). Jangan mengarang fakta atau tautan. Jawab HANYA dengan JSON ' +
          '{"pengumumanStreaming": string, "checklistSiaran": string[]}. checklistSiaran 4-8 butir.',
      },
      {
        role: 'user',
        content:
          `Siapkan pengumuman streaming untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"pengumumanStreaming": "...", "checklistSiaran": ["...", "..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    const pengumumanStreaming = String(out?.pengumumanStreaming || '').trim()
    if (pengumumanStreaming.length < 30) throw new Error('StreamingOperator: pengumuman terlalu pendek')
    const checklistSiaran = Array.isArray(out?.checklistSiaran)
      ? out.checklistSiaran.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (checklistSiaran.length < 3) throw new Error('StreamingOperator: ceklis siaran minimal 3 butir')
    return { pengumumanStreaming, checklistSiaran }
  },

  buildResult(output) {
    return {
      pengumumanStreaming: output.pengumumanStreaming,
      checklistSiaran: output.checklistSiaran,
      catatan: 'Draf AI — tautan streaming & siaran tetap dikelola operator manusia.',
    }
  },
}
