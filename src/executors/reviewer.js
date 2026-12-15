/**
 * executors/reviewer.js — AI Reviewer (asisten QC, Tahap 4 — Review).
 *
 * Meninjau produk spesialis produksi dari tugas-tugas selesai
 * (deps.completedTasks), menghasilkan ceklis mutu + rekomendasi.
 * PENTING: secara bawaan executor ini hanya berjalan mode shadow
 * (draf rekomendasi, tugas tetap pending) karena keputusan editorial
 * adalah tanggung jawab manusia — pengaman ditegakkan di tasks.js
 * (env ALLOW_REVIEWER_AI untuk membuka eksplisit).
 */

import { SkipTaskError } from './base.js'

export const reviewerExecutor = {
  role: 'Reviewer',
  stage: 4,
  fungsi: 'Quality control produk produksi: ceklis mutu + rekomendasi (keputusan akhir tetap manusia).',
  kemampuan: [
    'Ceklis mutu produk (transkrip, foto, video, desain)',
    'Skor & rekomendasi setuju/revisi',
    'Provenance model & waktu tinjauan',
  ],
  manusia: 'Keputusan akhir QC (setuju/revisi) — pengaman sistem memaksa AI hanya sebagai rekomendasi.',
  promptVersion: 'v1',
  temperature: 0.3,
  maxTokens: 1600,

  buildContext(task, deps) {
    const selesai = (deps?.completedTasks || []).filter((t) => t.status === 'completed' && t.result)
    if (selesai.length === 0) {
      throw new SkipTaskError('Belum ada produk produksi yang selesai untuk ditinjau.')
    }
    const brief = String(task.brief || '').trim()
    return {
      judulTugas: task.title,
      brief,
      produk: selesai.map(
        (t) =>
          `- ${t.role}: ` +
          Object.keys(t.result)
            .filter((k) => k !== 'aiGenerated' && k !== 'catatan')
            .map((k) => `${k} (${typeof t.result[k] === 'string' ? String(t.result[k]).slice(0, 60) : 'daftar'})`)
            .join(', ')
      ),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Reviewer QC kehumasan. Anda meninjau produk produksi AI (transkrip teks, ' +
          'foto siap publish, video teredit, desain) terhadap brief kegiatan. Tulis ceklis mutu ' +
          'yang jujur — tandai butir yang belum bisa dipastikan dari data yang ada. Jawab HANYA ' +
          'dengan JSON valid berbentuk {"checklist": [{"item": string, "lulus": boolean, ' +
          '"catatan": string}], "skor": number, "rekomendasi": "setuju"|"revisi", "alasan": string} ' +
          '— checklist minimal 3 butir, skor 0-100, alasan minimal 20 karakter.',
      },
      {
        role: 'user',
        content:
          `Tinjau produk produksi berikut terhadap kebutuhan kehumasan.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `Produk selesai:\n${ctx.produk.join('\n')}\n\n` +
          `Jawab hanya dengan JSON {"checklist": [...], "skor": 0, "rekomendasi": "setuju", "alasan": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('Reviewer: keluaran bukan objek JSON')
    }
    const checklist = Array.isArray(out.checklist)
      ? out.checklist
          .map((c) => ({
            item: String(c?.item || '').trim(),
            lulus: Boolean(c?.lulus),
            catatan: String(c?.catatan || '').trim(),
          }))
          .filter((c) => c.item)
          .slice(0, 10)
      : []
    const skor = Number(out.skor)
    const rekomendasi = String(out.rekomendasi || '').trim().toLowerCase()
    const alasan = String(out.alasan || '').trim()
    if (checklist.length < 1) throw new Error('Reviewer: ceklis kosong')
    if (!Number.isFinite(skor) || skor < 0 || skor > 100) {
      throw new Error('Reviewer: skor harus 0-100')
    }
    if (!['setuju', 'revisi'].includes(rekomendasi)) {
      throw new Error('Reviewer: rekomendasi harus setuju atau revisi')
    }
    if (alasan.length < 20) throw new Error('Reviewer: alasan terlalu pendek')
    return { qc: { checklist, skor, rekomendasi, alasan } }
  },

  buildResult(output) {
    return {
      qc: output.qc,
      catatan: 'Rekomendasi QC oleh AI — keputusan akhir (setuju/revisi) tetap di tangan manusia.',
    }
  },
}
