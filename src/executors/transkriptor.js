/**
 * executors/transkriptor.js — AI Transkriptor (spesialis audio → teks).
 *
 * Bahan mentah: rekaman audio dari petugas lapangan (manusia).
 * Produk jadi: transkrip teks + ringkasan + kutipan siap pakai.
 * Tanpa bahan audio → tugas dilewati dengan alasan.
 */

import { SkipTaskError } from './base.js'

export const transkriptorExecutor = {
  role: 'Transkriptor',
  stage: 2,
  bahan: 'audio',
  produk: 'Transkrip teks + ringkasan + kutipan siap pakai',
  fungsi: 'Mengubah rekaman audio liputan menjadi transkrip teks siap dipakai.',
  kemampuan: [
    'Transkrip berstruktur dari catatan petugas lapangan',
    'Ringkasan inti rekaman',
    'Kutipan siap pakai untuk naskah berita',
  ],
  manusia: 'Manajer mengunggah rekaman audio; verifikasi transkrip terhadap rekaman tetap milik manusia.',
  promptVersion: 'v1',
  temperature: 0.3,
  maxTokens: 2500,

  buildContext(task, deps) {
    const bahan = (deps?.materials || []).filter((m) => m.jenis === 'audio')
    const brief = String(task.brief || '').trim()
    if (bahan.length === 0) {
      if (task.projectId) {
        throw new SkipTaskError(
          'Bahan audio belum diunggah manajer — Transkriptor tidak punya bahan untuk diproses.'
        )
      }
      if (!brief) {
        throw new SkipTaskError('Brief kosong — Transkriptor butuh keterangan rekaman audio.')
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
      ? `Bahan audio dari petugas lapangan:\n- ${ctx.daftarBahan.join('\n- ')}`
      : `Keterangan rekaman: ${ctx.brief}`
    return [
      {
        role: 'system',
        content:
          'Anda adalah Transkriptor profesional kehumasan. Anda mengolah catatan petugas ' +
          'lapangan atas rekaman audio menjadi transkrip kerja yang rapi dan jujur. ' +
          'Jangan mengarang nama narasumber atau kutipan yang tidak ada di bahan. Bagian yang ' +
          'belum pasti tandai [perlu cek rekaman]. Jawab HANYA dengan JSON valid berbentuk ' +
          '{"transkrip": string, "ringkasan": string, "kutipan": string[]} — transkrip minimal ' +
          '100 karakter (boleh berstruktur per segmen pembicara), ringkasan minimal 30 karakter, ' +
          'kutipan 1-6 butir siap pakai.',
      },
      {
        role: 'user',
        content:
          `Transkripsikan bahan audio berikut untuk keperluan naskah kehumasan.\n\n` +
          `Judul tugas: ${ctx.judulTugas}\n${bahan}\n` +
          (ctx.brief ? `Brief kegiatan: ${ctx.brief}\n` : '') +
          `\nJawab hanya dengan JSON {"transkrip": "...", "ringkasan": "...", "kutipan": ["..."]}.`,
      },
    ]
  },

  parseOutput(out) {
    if (!out || typeof out !== 'object') {
      throw new Error('Transkriptor: keluaran bukan objek JSON')
    }
    const transkrip = String(out.transkrip || '').trim()
    const ringkasan = String(out.ringkasan || '').trim()
    const kutipan = Array.isArray(out.kutipan)
      ? out.kutipan.map((k) => String(k).trim()).filter(Boolean).slice(0, 6)
      : []
    if (transkrip.length < 100) throw new Error('Transkriptor: transkrip terlalu pendek')
    if (ringkasan.length < 30) throw new Error('Transkriptor: ringkasan terlalu pendek')
    if (kutipan.length < 1) throw new Error('Transkriptor: minimal satu kutipan')
    return { transkrip, ringkasan, kutipan }
  },

  buildResult(output, ctx) {
    return {
      transkrip: output.transkrip,
      ringkasan: output.ringkasan,
      kutipan: output.kutipan,
      catatan:
        'Transkrip kerja dari catatan petugas lapangan — verifikasi akhir terhadap rekaman tetap manusia.',
    }
  },
}
