/**
 * executors/publisher-web.js — AI Publisher Web (Tahap 5 - Publikasi).
 *
 * Menyiapkan metadata publikasi web: judul halaman (SEO), deskripsi
 * meta, dan kata kunci — dari naskah/brief tugas sumber. Unggah ke
 * platform web tetap langkah manusia.
 */

import { SkipTaskError } from './base.js'

export const publisherWebExecutor = {
  role: 'PublisherWeb',
  stage: 5,
  fungsi: "Menyiapkan metadata publikasi web (SEO).",
  kemampuan: [
    "Judul halaman maks 70 karakter",
    "Deskripsi meta maks 160 karakter",
    "Kata kunci pencarian",
  ],
  manusia: "Mengunggah & menekan tombol tayang di CMS web.",
  promptVersion: 'v1',
  temperature: 0.4,
  maxTokens: 800,

  buildContext(task, deps) {
    const brief = String(task.brief || '').trim()
    if (!brief) {
      throw new SkipTaskError('Brief kosong — PublisherWeb butuh pokok bahasan untuk menyiapkan metadata.')
    }
    const source = deps?.sourceTask || null
    return {
      judulTugas: task.title,
      brief,
      judulSumber: source?.result?.judul || source?.title || '',
      naskahSumber: String(source?.result?.naskah || '').slice(0, 1000),
    }
  },

  buildMessages(ctx) {
    return [
      {
        role: 'system',
        content:
          'Anda adalah Publisher Web kehumasan organisasi publik. Siapkan metadata publikasi artikel ' +
          'web: judul halaman yang ramah mesin pencari (maks 70 karakter), deskripsi meta (maks 160 ' +
          'karakter), dan 3-6 kata kunci. Jangan mengarang fakta baru. Jawab HANYA dengan JSON ' +
          '{"metaJudul": string, "metaDeskripsi": string, "kataKunci": string[]}.',
      },
      {
        role: 'user',
        content:
          `Siapkan metadata publikasi web untuk kegiatan berikut.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n` +
          (ctx.judulSumber ? `Judul artikel: ${ctx.judulSumber}\n` : '') +
          (ctx.naskahSumber ? `Cuplikan naskah: ${ctx.naskahSumber}\n` : '') +
          `Brief: ${ctx.brief}\n\n` +
          `Jawab hanya dengan JSON {"metaJudul": "...", "metaDeskripsi": "...", "kataKunci": ["...", "..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    const metaJudul = String(out?.metaJudul || '').trim()
    if (metaJudul.length < 5) throw new Error('PublisherWeb: judul meta terlalu pendek')
    const metaDeskripsi = String(out?.metaDeskripsi || '').trim()
    if (metaDeskripsi.length < 40) throw new Error('PublisherWeb: deskripsi meta terlalu pendek')
    const kataKunci = Array.isArray(out?.kataKunci)
      ? out.kataKunci.map((s) => String(s).trim()).filter(Boolean)
      : []
    if (kataKunci.length < 2) throw new Error('PublisherWeb: minimal 2 kata kunci')
    return { metaJudul, metaDeskripsi, kataKunci }
  },

  buildResult(output) {
    return {
      metaJudul: output.metaJudul,
      metaDeskripsi: output.metaDeskripsi,
      kataKunci: output.kataKunci,
      catatan: 'Metadata AI — unggah ke platform web tetap oleh publisher manusia.',
    }
  },
}
