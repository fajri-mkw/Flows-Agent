/**
 * executors/kurator-bahan.js — AI Kurator Bahan (Tahap 1 — Inisiasi & Bahan).
 *
 * Berjalan setelah manajer mengunggah bahan mentah (audio/foto/video/desain).
 * Produk jadi: ringkasan bahan + rencana produksi — dasar kerja AI worker
 * di tahap-tahap berikutnya. Tanpa bahan → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const kuratorBahanExecutor = {
  role: 'KuratorBahan',
  stage: 1,
  fungsi: 'Mengurai bahan yang diunggah manajer menjadi ringkasan + rencana produksi.',
  kemampuan: [
    'Ringkasan bahan mentah per jenis (audio/foto/video/desain)',
    'Rencana produksi menuju kebutuhan output',
    'Catatan kelengkapan bahan',
  ],
  manusia: 'Manajer menentukan jenis bahan dan mengunggah bahan mentahnya.',
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 1600,

  buildContext(task, deps) {
    const bahan = deps?.materials || []
    const brief = String(task.brief || '').trim()
    if (bahan.length === 0) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Belum ada bahan yang diunggah manajer — KuratorBahan tidak punya bahan untuk dikurasi.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — KuratorBahan butuh keterangan bahan.')
      }
    }
    return {
      judulTugas: task.title,
      brief,
      daftarBahan: bahan.map(
        (m) =>
          `${m.jenis}: ${m.namaFile}` +
          (m.keterangan ? ` — catatan: ${m.keterangan}` : '') +
          (m.diunggahOleh ? ` (diunggah: ${m.diunggahOleh})` : '')
      ),
    }
  },

  buildMessages(ctx) {
    const bahan = ctx.daftarBahan.length
      ? `Bahan mentah yang diunggah manajer:\n- ${ctx.daftarBahan.join('\n- ')}`
      : `Keterangan bahan: ${ctx.brief}`
    return [
      {
        role: 'system',
        content:
          'Anda adalah Kurator Bahan produksi kehumasan. Anda menerima bahan mentah dari ' +
          'manajer dan menyusun ringkasan bahan + rencana produksi untuk AI worker tahap ' +
          'berikutnya. Jangan mengarang fakta yang tidak ada di bahan. Jawab HANYA dengan ' +
          'JSON valid berbentuk {"ringkasanBahan": string, "rencanaProduksi": string, ' +
          '"catatan": string} — ringkasanBahan minimal 30 karakter, rencanaProduksi minimal ' +
          '40 karakter (spesialis apa mengerjakan apa), catatan boleh singkat.',
      },
      {
        role: 'user',
        content:
          `Kurasi bahan berikut untuk produksi kehumasan.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n${bahan}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"ringkasanBahan": "...", "rencanaProduksi": "...", "catatan": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('KuratorBahan: keluaran bukan objek JSON')
    }
    const ringkasanBahan = String(out.ringkasanBahan || '').trim()
    const rencanaProduksi = String(out.rencanaProduksi || '').trim()
    if (ringkasanBahan.length < 30) throw new Error('KuratorBahan: ringkasan bahan terlalu pendek')
    if (rencanaProduksi.length < 40) throw new Error('KuratorBahan: rencana produksi terlalu pendek')
    return { ringkasanBahan, rencanaProduksi }
  },

  buildResult(output) {
    return {
      ringkasanBahan: output.ringkasanBahan,
      rencanaProduksi: output.rencanaProduksi,
      catatan: 'Rencana produksi dari bahan manajer — AI worker tahap berikutnya tinggal menggarap.',
    }
  },
}
