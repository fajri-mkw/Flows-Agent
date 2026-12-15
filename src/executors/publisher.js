/**
 * executors/publisher.js — AI Publisher (Tahap 5 — Publikasi).
 *
 * Petugas terakhir rantai produksi: mengemas konten final (hasil
 * EditorKonten / spesialis) menjadi paket siap unggah — metadata web,
 * caption sosmed, hashtag, dan waktu unggah terbaik. Menekan tombol
 * unggah di kanal yang sebenarnya tetap dilakukan manajer.
 * Tanpa konten sumber → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const publisherExecutor = {
  role: 'Publisher',
  stage: 5,
  fungsi: 'Mengemas konten final menjadi paket publikasi siap unggah ke web & sosmed.',
  kemampuan: [
    'Metadata web (judul SEO, deskripsi, kata kunci)',
    'Caption publikasi sosmed + hashtag',
    'Rekomendasi waktu unggah terbaik',
  ],
  manusia: 'Manajer menekan tombol unggah di CMS/sosmed dan memantau tayangan.',
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 1600,

  buildContext(task, deps) {
    const sumber = deps?.sourceTask || null
    const brief = String(task.brief || '').trim()
    if (!sumber || !sumber.result) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Konten final belum ada — Publisher tidak punya konten untuk dikemas.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — Publisher butuh konten untuk dikemas.')
      }
    }
    const isiSumber = sumber?.result
      ? Object.keys(sumber.result)
          .filter((k) => !['aiGenerated', 'catatan', 'draft'].includes(k))
          .map((k) => `${k}: ${typeof sumber.result[k] === 'string' ? String(sumber.result[k]).slice(0, 300) : JSON.stringify(sumber.result[k]).slice(0, 250)}`)
          .join('\n')
      : brief
    return { judulTugas: task.title, brief, sumberRole: sumber?.role || null, isiSumber }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Publisher kehumasan profesional. Anda mengemas konten final menjadi ' +
          'paket publikasi lengkap untuk web dan sosial media. Jawab HANYA dengan JSON valid ' +
          'berbentuk {"metaJudul": string, "metaDeskripsi": string, "kataKunci": string[], ' +
          '"captionPublikasi": string, "hashtag": string[], "waktuTerbaik": string} — ' +
          'metaJudul minimal 10 karakter, metaDeskripsi minimal 50 karakter, kataKunci ' +
          'minimal 3 butir, captionPublikasi minimal 20 karakter, hashtag minimal 2 butir, ' +
          'waktuTerbaik menjelaskan rentang jam unggah.',
      },
      {
        role: 'user',
        content:
          `Kemas konten berikut menjadi paket publikasi siap unggah.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.sumberRole ? `Konten final (hasil ${ctx.sumberRole}):\n${ctx.isiSumber}\n` : `Bahan: ${ctx.isiSumber}\n`) +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"metaJudul": "...", "metaDeskripsi": "...", "kataKunci": ["..."], "captionPublikasi": "...", "hashtag": ["..."], "waktuTerbaik": "..."}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('Publisher: keluaran bukan objek JSON')
    }
    const metaJudul = String(out.metaJudul || '').trim()
    const metaDeskripsi = String(out.metaDeskripsi || '').trim()
    const kataKunci = Array.isArray(out.kataKunci)
      ? out.kataKunci.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : []
    const captionPublikasi = String(out.captionPublikasi || '').trim()
    const hashtag = Array.isArray(out.hashtag)
      ? out.hashtag.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : []
    const waktuTerbaik = String(out.waktuTerbaik || '').trim()
    if (metaJudul.length < 10) throw new Error('Publisher: judul meta terlalu pendek')
    if (metaDeskripsi.length < 50) throw new Error('Publisher: deskripsi meta terlalu pendek')
    if (kataKunci.length < 3) throw new Error('Publisher: minimal 3 kata kunci')
    if (captionPublikasi.length < 20) throw new Error('Publisher: caption publikasi terlalu pendek')
    if (hashtag.length < 2) throw new Error('Publisher: minimal 2 hashtag')
    if (waktuTerbaik.length < 5) throw new Error('Publisher: waktu unggah terbaik belum diisi')
    return { metaJudul, metaDeskripsi, kataKunci, captionPublikasi, hashtag, waktuTerbaik }
  },

  buildResult(output) {
    return {
      metaJudul: output.metaJudul,
      metaDeskripsi: output.metaDeskripsi,
      kataKunci: output.kataKunci,
      captionPublikasi: output.captionPublikasi,
      hashtag: output.hashtag,
      waktuTerbaik: output.waktuTerbaik,
      catatan: 'Paket publikasi siap — manajer tinggal menekan tombol unggah di kanal.',
    }
  },
}
