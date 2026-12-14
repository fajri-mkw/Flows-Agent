/**
 * executors/audio.js — AI petugas Audio (Tahap 1 - Produksi).
 *
 * Menyusun rencana perekaman audio: kebutuhan mikrofon, penempatan,
 * dan ceklis teknis lapangan. Dari brief kegiatan.
 */

import { SkipTaskError } from './base.js'

export const audioExecutor = {
  role: 'Audio',
  stage: 1,
  fungsi: "Merencanakan perekaman audio kegiatan (peralatan & penempatan).",
  kemampuan: [
    "Kebutuhan mikrofon (handheld/lavalier/shotgun)",
    "Redundansi perekam cadangan",
    "Antisipasi kebisingan lapangan",
  ],
  manusia: "Memasang & mengoperasikan mikrofon/perekam audio di lapangan.",
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 900,

  buildContext(task) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — petugas Audio butuh pokok bahasan untuk merencanakan perekaman.')
    }
    return { judulTugas: task.title, brief }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah petugas Audio kehumasan organisasi publik. Susun rencana perekaman audio ' +
          'kegiatan: kebutuhan mikrofon (handheld/lavalier/shotgun), penempatan, redundansi ' +
          'perekaman, dan antisipasi kebisingan. Jangan mengarang fakta di luar brief. Jawab HANYA ' +
          'dengan JSON {"kebutuhanAudio": string[], "catatanTeknis": string}. kebutuhanAudio 3-6 butir.',
      },
      {
        role: 'user',
        content:
          `Susun rencana perekaman audio untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"kebutuhanAudio": ["...", "..."], "catatanTeknis": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    const kebutuhanAudio = Array.isArray(out?.kebutuhanAudio)
      ? out.kebutuhanAudio.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (kebutuhanAudio.length < 3) throw new Error('Audio: kebutuhan audio minimal 3 butir')
    const catatanTeknis = String(out?.catatanTeknis || '').trim()
    if (catatanTeknis.length < 10) throw new Error('Audio: catatan teknis terlalu pendek')
    return { kebutuhanAudio, catatanTeknis }
  },

  buildResult(output) {
    return {
      kebutuhanAudio: output.kebutuhanAudio,
      catatanTeknis: output.catatanTeknis,
      catatan: 'Rencana audio AI — setup lapangan tetap oleh petugas manusia.',
    }
  },
}
