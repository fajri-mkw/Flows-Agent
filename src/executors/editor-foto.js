/**
 * executors/editor-foto.js — AI Editor Foto (spesialis foto → siap publish).
 *
 * Bahan mentah: foto dari petugas lapangan (manusia).
 * Produk jadi: resep pengolahan per foto dengan template siap pakai
 * (rasio, watermark/logo, penyesuaian warna) + caption siap publish.
 * Tanpa bahan foto → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const editorFotoExecutor = {
  role: 'EditorFoto',
  stage: 2,
  bahan: 'foto',
  produk: 'Foto siap publish dengan template (rasio, watermark, warna)',
  fungsi: 'Mengolah foto mentah menjadi foto siap publish dengan template yang sudah siap.',
  kemampuan: [
    'Resep pengolahan per foto (warna, crop, retouch ringan)',
    'Template siap pakai: rasio, logo, watermark',
    'Caption + hashtag siap publish',
  ],
  manusia: 'Manajer mengunggah foto mentah; eksekusi pengolahan final di software tetap milik manusia.',
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 2000,

  buildContext(task, deps) {
    const bahan = (deps?.materials || []).filter((m) => m.jenis === 'foto')
    const brief = String(task.brief || '').trim()
    if (bahan.length === 0) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Bahan foto belum diunggah manajer — EditorFoto tidak punya bahan untuk diproses.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — EditorFoto butuh keterangan foto mentah.')
      }
    }
    return {
      judulTugas: task.title,
      brief,
      daftarBahan: bahan.map(
        (m) =>
          `${m.namaFile} — diunggah: ${m.diunggahOleh || 'manajer'}` +
          (m.keterangan ? ` — catatan: ${m.keterangan}` : '')
      ),
    }
  },

  buildMessages(ctx) {
    const bahan = ctx.daftarBahan.length
      ? `Foto mentah dari petugas lapangan:\n- ${ctx.daftarBahan.join('\n- ')}`
      : `Keterangan foto: ${ctx.brief}`
    return [
      {
        role: 'system',
        content:
          'Anda adalah Editor Foto kehumasan profesional. Anda mengolah foto mentah dari ' +
          'petugas lapangan menjadi foto siap publish memakai template baku institusi. ' +
          'Jawab HANYA dengan JSON valid berbentuk {"daftarPengolahan": string[], ' +
          '"template": string, "caption": string, "hashtags": string[]} — daftarPengolahan ' +
          'minimal 2 butir (satu per foto/kelompok foto: penyesuaian warna, crop rasio, retouch), ' +
          'template = nama + spesifikasi template publish (rasio, posisi logo, watermark), ' +
          'caption minimal 20 karakter, hashtags minimal 2 butir.',
      },
      {
        role: 'user',
        content:
          `Siapkan foto mentah berikut agar siap publish.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n${bahan}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"daftarPengolahan": ["..."], "template": "...", "caption": "...", "hashtags": ["..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('EditorFoto: keluaran bukan objek JSON')
    }
    const daftarPengolahan = Array.isArray(out.daftarPengolahan)
      ? out.daftarPengolahan.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
      : []
    const template = String(out.template || '').trim()
    const caption = String(out.caption || '').trim()
    const hashtags = Array.isArray(out.hashtags)
      ? out.hashtags.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : []
    if (daftarPengolahan.length < 2) throw new Error('EditorFoto: minimal 2 butir pengolahan')
    if (template.length < 10) throw new Error('EditorFoto: spesifikasi template terlalu pendek')
    if (caption.length < 20) throw new Error('EditorFoto: caption terlalu pendek')
    if (hashtags.length < 2) throw new Error('EditorFoto: minimal 2 hashtag')
    return { daftarPengolahan, template, caption, hashtags }
  },

  buildResult(output) {
    return {
      daftarPengolahan: output.daftarPengolahan,
      template: output.template,
      caption: output.caption,
      hashtags: output.hashtags,
      catatan: 'Resep pengolahan + template siap — eksekusi final di software tetap manusia.',
    }
  },
}
