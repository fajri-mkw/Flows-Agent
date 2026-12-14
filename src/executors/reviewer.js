/**
 * executors/reviewer.js — AI Reviewer (asisten QC).
 *
 * Meninjau hasil kerja dari tugas-tugas selesai (deps.completedTasks),
 * menghasilkan ceklis mutu + rekomendasi. PENTING: secara bawaan executor
 * ini hanya berjalan mode shadow (draf rekomendasi, tugas tetap pending)
 * karena keputusan editorial adalah tanggung jawab manusia — pengaman
 * ditegakkan di tasks.js (env ALLOW_REVIEWER_AI untuk membuka eksplisit).
 */

import { SkipTaskError } from './base.js'

export const reviewerExecutor = {
  role: 'Reviewer',
  stage: 4,
  fungsi: "Quality control: ceklis QC & rekomendasi atas tugas-tugas selesai.",
  kemampuan: [
    "Ceklis QC per aspek mutu",
    "Skor & rekomendasi setuju/revisi",
    "Selalu shadow — keputusan akhir tetap admin",
  ],
  manusia: "Keputusan akhir QC (setuju/revisi) — pengaman sistem memaksa AI hanya sebagai rekomendasi.",
  promptVersion: 'v1',
  temperature: 0.2,
  maxTokens: 1200,

  buildContext(task, deps) {
    const selesai = (deps?.completedTasks || []).filter((t) => t.status === 'completed')
    if (selesai.length === 0) {
      throw new SkipTaskError('Belum ada tugas selesai untuk direview.')
    }
    return {
      judulTugas: task.title,
      hasil: selesai.map((t) => ({
        judul: t.title,
        peran: t.role,
        ringkasData: ringkasHasil(t.result),
      })),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah asisten QC kehumasan. Nilai kelengkapan dan kualitas hasil kerja ' +
          'berdasarkan ceklis: kelengkapan output, keterbacaan bahasa, kesesuaian dengan brief, ' +
          'dan jejak provenance AI (bila ada). Anda HANYA memberi rekomendasi — keputusan akhir ' +
          'diambil manusia. Jawab HANYA dengan JSON {"checklist": [{"item": string, "lulus": ' +
          'boolean, "catatan": string}], "skor": number, "rekomendasi": "setuju"|"revisi", "alasan": string}.',
      },
      {
        role: 'user',
        content:
          `Tinjau hasil kerja berikut.\n\n` +
          `HASIL KERJA:\n${JSON.stringify(ctx.hasil, null, 2)}\n\n` +
          `Jawab hanya dengan JSON ceklis sesuai skema.`,
      },
    ]
  },

  parseOutput(out) {
    const checklist = Array.isArray(out?.checklist) ? out.checklist : []
    if (checklist.length < 1) throw new Error('Reviewer: ceklis kosong')
    const rekomendasi = out?.rekomendasi === 'revisi' ? 'revisi' : 'setuju'
    const skor = Number.isFinite(Number(out?.skor)) ? Math.max(0, Math.min(100, Number(out.skor))) : null
    return { checklist, skor, rekomendasi, alasan: String(out?.alasan || '').trim() }
  },

  buildResult(output) {
    return {
      qc: {
        checklist: output.checklist,
        skor: output.skor,
        rekomendasi: output.rekomendasi,
        alasan: output.alasan,
      },
      catatan: 'Rekomendasi AI — keputusan final tetap pada Reviewer manusia.',
    }
  },
}

/** Ringkas hasil tugas agar konteks prompt tetap ramping. */
function ringkasHasil(result) {
  const r = result || {}
  const out = {}
  for (const k of ['judul', 'naskah', 'ringkasanPerubahan', 'caption', 'hashtags']) {
    if (r[k] !== undefined) out[k] = typeof r[k] === 'string' ? r[k].slice(0, 400) : r[k]
  }
  out.aiGenerated = Boolean(r.aiGenerated)
  return out
}
