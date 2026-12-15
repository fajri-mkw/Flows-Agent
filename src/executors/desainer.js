/**
 * executors/desainer.js — AI Desainer Grafis (spesialis bahan desain → produk jadi).
 *
 * Bahan mentah: bahan desain dari petugas lapangan (manusia) — logo, teks
 * acuan, foto acuan, tema kegiatan.
 * Produk jadi: resep desain produk jadi — flayer, spanduk, poster, dan
 * materi visual lain, lengkap dengan judul, palet warna, dan spesifikasi.
 * Tanpa bahan desain → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const desainerExecutor = {
  role: 'DesainerGrafis',
  stage: 2,
  bahan: 'desain',
  produk: 'Flayer, spanduk, poster, dan materi visual siap dieksekusi',
  fungsi: 'Mengolah bahan desain menjadi resep produk jadi: flayer, spanduk, poster, dll.',
  kemampuan: [
    'Resep desain per produk (flayer, spanduk, poster)',
    'Judul & teks promosi siap pakai',
    'Palet warna + spesifikasi ukuran',
  ],
  manusia: 'Manajer mengunggah bahan desain (logo/teks/foto acuan); eksekusi di software desain tetap manusia.',
  promptVersion: 'v1',
  temperature: 0.5,
  maxTokens: 2000,

  buildContext(task, deps) {
    const bahan = (deps?.materials || []).filter((m) => m.jenis === 'desain')
    const brief = String(task.brief || '').trim()
    if (bahan.length === 0) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Bahan desain belum diunggah manajer — DesainerGrafis tidak punya bahan untuk diproses.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — DesainerGrafis butuh bahan/keterangan desain.')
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
      ? `Bahan desain dari petugas lapangan:\n- ${ctx.daftarBahan.join('\n- ')}`
      : `Keterangan kebutuhan desain: ${ctx.brief}`
    return [
      {
        role: 'system',
        content:
          'Anda adalah Desainer Grafis kehumasan profesional. Anda mengolah bahan dari ' +
          'petugas lapangan menjadi resep desain produk jadi: flayer, spanduk, poster, ' +
          'dan materi visual lain. Jawab HANYA dengan JSON valid berbentuk ' +
          '{"produk": string[], "judulTeks": string, "paletWarna": string, "catatan": string} — ' +
          'produk minimal 2 butir (masing-masing: jenis produk + ukuran + konsep + isi teks), ' +
          'judulTeks minimal 5 karakter, paletWarna minimal 10 karakter (warna institusi).',
      },
      {
        role: 'user',
        content:
          `Susun resep desain produk jadi dari bahan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n${bahan}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"produk": ["..."], "judulTeks": "...", "paletWarna": "...", "catatan": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('DesainerGrafis: keluaran bukan objek JSON')
    }
    const produk = Array.isArray(out.produk)
      ? out.produk.map((s) => String(s).trim()).filter(Boolean).slice(0, 8)
      : []
    const judulTeks = String(out.judulTeks || '').trim()
    const paletWarna = String(out.paletWarna || '').trim()
    if (produk.length < 2) throw new Error('DesainerGrafis: minimal 2 produk desain')
    if (judulTeks.length < 5) throw new Error('DesainerGrafis: judul teks terlalu pendek')
    if (paletWarna.length < 10) throw new Error('DesainerGrafis: palet warna terlalu pendek')
    return { produk, judulTeks, paletWarna }
  },

  buildResult(output) {
    return {
      produk: output.produk,
      judulTeks: output.judulTeks,
      paletWarna: output.paletWarna,
      catatan: 'Resep desain produk jadi siap — eksekusi di software desain tetap manusia.',
    }
  },
}
