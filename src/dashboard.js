/**
 * dashboard.js — antarmuka web Flows Agent (satu berkas, tanpa dependensi).
 *
 * Disajikan oleh worker di GET / dan berbicara dengan API /api/* di
 * origin yang sama. Responsif: satu kolom di ponsel, grid di layar lebar.
 */

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flows Agent — Papan Tugas AI</title>
<style>
  :root {
    --bg: #0d1117; --panel: #161b22; --panel2: #1c2330; --line: #2b3444;
    --text: #e6edf3; --muted: #8b98a9; --accent: #4f8cff; --accent2: #7aa2ff;
    --ok: #2ea86f; --warn: #c99022; --bad: #d05b5b; --ai: #8a6ee6;
    --radius: 12px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: var(--bg); color: var(--text);
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    font-size: clamp(0.92rem, 2.6vw, 1rem); line-height: 1.55;
  }
  header {
    display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center;
    justify-content: space-between; padding: 1rem clamp(0.9rem, 3vw, 2rem);
    border-bottom: 1px solid var(--line); background: var(--panel);
    position: sticky; top: 0; z-index: 5;
  }
  .brand { display: flex; align-items: center; gap: 0.7rem; min-width: 0; }
  .logo {
    width: 2.3rem; height: 2.3rem; border-radius: 9px; flex: 0 0 auto;
    background: linear-gradient(135deg, var(--accent), var(--ai));
    display: grid; place-items: center; font-size: 1.15rem; color: #fff;
  }
  .brand h1 { font-size: clamp(1.05rem, 4vw, 1.35rem); margin: 0; }
  .brand p { margin: 0; color: var(--muted); font-size: 0.82rem; }
  .pill {
    border: 1px solid var(--line); background: var(--panel2); color: var(--muted);
    border-radius: 999px; padding: 0.28rem 0.8rem; font-size: 0.8rem; white-space: nowrap;
  }
  .pill b { color: var(--text); font-weight: 600; }
  main { max-width: 1100px; margin: 0 auto; padding: clamp(0.9rem, 3vw, 1.8rem); }
  h2 { font-size: clamp(1rem, 3.5vw, 1.15rem); margin: 1.4rem 0 0.7rem; }
  .card {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); padding: clamp(0.9rem, 3vw, 1.2rem);
  }
  form label { display: block; margin-bottom: 0.75rem; color: var(--muted); font-size: 0.85rem; }
  input[type=text], textarea, select {
    width: 100%; margin-top: 0.3rem; padding: 0.55rem 0.7rem;
    background: var(--bg); color: var(--text); border: 1px solid var(--line);
    border-radius: 8px; font: inherit; resize: vertical;
  }
  input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); border-color: transparent; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.9rem; }
  @media (max-width: 640px) { .grid2 { grid-template-columns: 1fr; } }
  button {
    font: inherit; cursor: pointer; border-radius: 8px; border: 1px solid var(--line);
    background: var(--panel2); color: var(--text); padding: 0.5rem 0.95rem;
  }
  button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
  button.primary:hover { background: var(--accent2); }
  button.ghost { background: transparent; }
  button.danger:hover { border-color: var(--bad); color: var(--bad); }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 0.9rem; }
  .task { display: flex; flex-direction: column; gap: 0.55rem; }
  .badges { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .badge {
    font-size: 0.72rem; padding: 0.14rem 0.6rem; border-radius: 999px;
    border: 1px solid var(--line); background: var(--panel2); color: var(--muted);
  }
  .badge.role { color: var(--accent2); border-color: var(--accent); }
  .badge.mode-ai { color: #b9a1f5; border-color: var(--ai); }
  .badge.mode-shadow { color: var(--warn); border-color: var(--warn); }
  .badge.mode-human { color: var(--muted); }
  .badge.st-pending { color: var(--warn); }
  .badge.st-completed { color: var(--ok); border-color: var(--ok); }
  .badge.st-failed { color: var(--bad); border-color: var(--bad); }
  .badge.stage { color: #7fb3d5; border-color: #3d5a80; }
  .ulist { margin: 0.2rem 0 0.4rem; padding-left: 1.2rem; }
  .ulist li { margin-bottom: 0.15rem; }
  .task h3 { margin: 0; font-size: 1rem; }
  .brief { color: var(--muted); font-size: 0.86rem; margin: 0; white-space: pre-wrap; word-break: break-word; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .result { border-top: 1px dashed var(--line); padding-top: 0.55rem; font-size: 0.88rem; }
  .result .judul { font-weight: 600; margin: 0 0 0.3rem; }
  .result .isi { white-space: pre-wrap; word-break: break-word; margin: 0.3rem 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; margin: 0.3rem 0; }
  .chips span { font-size: 0.75rem; color: var(--accent2); border: 1px solid var(--line); border-radius: 999px; padding: 0.1rem 0.55rem; }
  .draft-label { font-size: 0.75rem; color: var(--warn); margin-bottom: 0.3rem; }
  details.prov { margin-top: 0.4rem; font-size: 0.75rem; color: var(--muted); }
  details.prov pre { overflow-x: auto; margin: 0.4rem 0 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: auto; padding-top: 0.55rem; }
  .meta { color: var(--muted); font-size: 0.75rem; }
  .empty { color: var(--muted); text-align: center; padding: 2rem 1rem; border: 1px dashed var(--line); border-radius: var(--radius); }
  #toast {
    position: fixed; left: 50%; bottom: 1.2rem; transform: translateX(-50%);
    background: var(--panel2); border: 1px solid var(--line); color: var(--text);
    padding: 0.6rem 1rem; border-radius: 999px; font-size: 0.85rem;
    opacity: 0; pointer-events: none; transition: opacity 0.25s; max-width: min(92vw, 34rem);
  }
  #toast.show { opacity: 1; }
  .list-head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
  .src-label { font-size: 0.8rem; color: var(--muted); margin-top: 0.25rem; }
</style>
</head>
<body>
<header>
  <div class="brand">
    <div class="logo">◆</div>
    <div>
      <h1>Flows Agent</h1>
      <p>Papan tugas dengan AI worker per peran</p>
    </div>
  </div>
  <div class="pill" id="pillStatus">memuat…</div>
</header>

<main>
  <section class="card">
    <h2 style="margin-top:0">Tugas baru</h2>
    <form id="formTask">
      <label>Judul
        <input type="text" id="inTitle" maxlength="200" placeholder="mis. Sosialisasi SOP Kehumasan" required>
      </label>
      <label>Brief / pokok bahasan
        <textarea id="inBrief" rows="4" maxlength="5000" placeholder="Siapa, apa, kapan, di mana, mengapa — ringkas dan faktual"></textarea>
      </label>
      <div class="grid2">
        <label>AI worker (peran)
          <select id="inRole"></select>
        </label>
        <label>Mode
          <select id="inMode">
            <option value="shadow">shadow — draf AI, tugas tetap pending</option>
            <option value="ai">ai — AI menyelesaikan tugas</option>
            <option value="human">human — dikerjakan manusia</option>
          </select>
        </label>
      </div>
      <label>Tugas sumber (opsional — untuk editor &amp; reviewer)
        <select id="inSource"><option value="">— tanpa sumber —</option></select>
        <div class="src-label" id="srcHint">Editor Web wajib memakai sumber ber-naskah (mis. hasil Reporter); peran lain boleh memakai sumber sebagai konteks tambahan.</div>
      </label>
      <button class="primary" type="submit">+ Tambahkan tugas</button>
    </form>
  </section>

  <div class="list-head">
    <h2>Papan tugas</h2>
    <button class="ghost" id="btnRefresh">Muat ulang</button>
  </div>
  <div class="list" id="listTasks"></div>
</main>

<div id="toast"></div>

<script>
(function () {
  'use strict'
  var $ = function (s) { return document.querySelector(s) }
  var TOKEN = localStorage.getItem('fa_token') || ''

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function api(path, opts) {
    opts = opts || {}
    var h = { 'Content-Type': 'application/json' }
    if (TOKEN) h['Authorization'] = 'Bearer ' + TOKEN
    return fetch(path, { method: opts.method || 'GET', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (res) {
        if (res.status === 401) {
          var t = prompt('Masukkan kunci akses Flows Agent:')
          if (t && t.trim()) {
            TOKEN = t.trim(); localStorage.setItem('fa_token', TOKEN)
            return api(path, opts)
          }
          throw new Error('Akses ditolak')
        }
        return res.json().catch(function () { return {} }).then(function (data) {
          if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status))
          return data
        })
      })
  }

  function toast(msg) {
    var el = $('#toast')
    el.textContent = msg
    el.classList.add('show')
    clearTimeout(el._t)
    el._t = setTimeout(function () { el.classList.remove('show') }, 3500)
  }

  function fmtTime(ts) {
    if (!ts) return '-'
    try { return new Date(ts).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) }
    catch (e) { return new Date(ts).toISOString() }
  }

  // ── status header ──
  fetch('/api/health').then(function (r) { return r.json() }).then(function (h) {
    var el = $('#pillStatus')
    if (h.provider === 'mock' || !h.hasKey) {
      el.innerHTML = 'penyedia: <b>mock</b> — draf placeholder (setel AI_API_KEY untuk AI nyata)'
    } else {
      el.innerHTML = 'penyedia: <b>' + esc(h.provider) + '</b> · v' + esc(h.version)
    }
    var sel = $('#inRole')
    if (h.roleGroups && h.roleGroups.length) {
      h.roleGroups.forEach(function (g) {
        if (!g.roles || !g.roles.length) return
        var og = document.createElement('optgroup')
        og.setAttribute('label', 'Tahap ' + g.tahap + ' — ' + g.nama)
        g.roles.forEach(function (r) {
          var o = document.createElement('option')
          o.value = r; o.textContent = r
          og.appendChild(o)
        })
        sel.appendChild(og)
      })
    } else {
      (h.roles || []).forEach(function (r) {
        var o = document.createElement('option')
        o.value = r; o.textContent = r
        sel.appendChild(o)
      })
    }
  }).catch(function () {
    $('#pillStatus').textContent = 'worker tidak merespons'
  })

  // ── render ──
  var FIELD_LABELS = {
    judul: 'Judul', naskah: 'Naskah', caption: 'Caption',
    hashtags: 'Hashtag', hashtag: 'Hashtag',
    ringkasanPerubahan: 'Ringkasan perubahan', qc: 'QC',
    slotFoto: 'Kebutuhan foto', catatan: 'Catatan',
    shotList: 'Daftar bidangan (shot list)', durasiTarget: 'Durasi target',
    catatanTeknis: 'Catatan teknis', kebutuhanAudio: 'Kebutuhan audio',
    konsepDesain: 'Konsep desain', elemenVisual: 'Elemen visual',
    ukuranOutput: 'Ukuran output', outlineEditing: 'Outline editing',
    urutanSeleksi: 'Urutan seleksi', catatanEditing: 'Catatan editing',
    pengumumanStreaming: 'Pengumuman streaming', checklistSiaran: 'Ceklis siaran',
    judulEpisode: 'Judul episode', deskripsi: 'Deskripsi',
    metaJudul: 'Judul (SEO)', metaDeskripsi: 'Deskripsi (SEO)',
    kataKunci: 'Kata kunci', captionPublikasi: 'Caption publikasi',
    waktuTerbaik: 'Waktu unggah terbaik',
  }
  var HEADING_KEYS = ['judul', 'judulEpisode', 'metaJudul']
  var CHIP_KEYS = ['hashtags', 'hashtag']

  function renderQc(qc) {
    var out = [
      '<p><b>QC:</b> skor ' + (qc.skor == null ? '-' : esc(qc.skor)) +
      ' · rekomendasi <b>' + esc(qc.rekomendasi) + '</b></p>',
      '<ul class="ulist">' + (qc.checklist || []).map(function (c) {
        return '<li>' + (c.lulus ? '✅' : '⚠️') + ' <b>' + esc(c.item) + '</b> — ' + esc(c.catatan || '') + '</li>'
      }).join('') + '</ul>',
    ]
    if (qc.alasan) out.push('<p class="meta">' + esc(qc.alasan) + '</p>')
    return out.join('')
  }

  function renderResult(t) {
    var r = t.result
    if (!r) return ''
    var out = []
    if (r.draft) out.push('<div class="draft-label">✍ Draf AI (shadow) — perlu tinjauan manusia</div>')
    if (r.completedBy === 'human') out.push('<div class="draft-label">✓ Diselesaikan manusia</div>')

    // judul utama (bila ada) tampil sebagai heading
    var headingKey = null
    for (var i = 0; i < HEADING_KEYS.length; i++) {
      if (r[HEADING_KEYS[i]]) { headingKey = HEADING_KEYS[i]; break }
    }
    if (headingKey) out.push('<p class="judul">' + esc(r[headingKey]) + '</p>')

    // sisa bidang, urut sesuai FIELD_LABELS; array → daftar/chips
    Object.keys(FIELD_LABELS).forEach(function (k) {
      if (k === headingKey || r[k] === undefined || r[k] === null || r[k] === '') return
      if (k === 'qc') { out.push(renderQc(r.qc)); return }
      var label = FIELD_LABELS[k]
      var v = r[k]
      if (Array.isArray(v)) {
        if (CHIP_KEYS.indexOf(k) >= 0) {
          out.push('<div class="chips">' + v.map(function (x) { return '<span>' + esc(x) + '</span>' }).join('') + '</div>')
        } else {
          out.push('<p class="meta"><b>' + esc(label) + '</b></p><ul class="ulist">' +
            v.map(function (x) { return '<li>' + esc(x) + '</li>' }).join('') + '</ul>')
        }
      } else {
        out.push('<p class="isi"><b>' + esc(label) + ':</b> ' + esc(v) + '</p>')
      }
    })

    if (r.aiGenerated) {
      var p = r.aiGenerated
      out.push('<details class="prov"><summary>Provenance: ' + esc(p.model) + ' (' + esc(p.mode) + ')</summary><pre>' +
        esc(JSON.stringify(p, null, 2)) + '</pre></details>')
    }
    return '<div class="result">' + out.join('') + '</div>'
  }

  function renderTask(t) {
    var modeCls = 'mode-' + esc(t.mode)
    var stCls = 'st-' + esc(t.status)
    var src = t.sourceTaskId
      ? '<span class="badge">sumber: ' + esc(t.sourceTaskId.slice(0, 8)) + '…</span>'
      : ''
    var stageBadge = t.stage
      ? '<span class="badge stage">Tahap ' + esc(t.stage.tahap) + ' · ' + esc(t.stage.nama) + '</span>'
      : ''
    var actions = []
    if (t.status === 'pending') {
      actions.push('<button data-run="' + esc(t.id) + '">▶ Jalankan AI</button>')
      actions.push('<button class="ghost" data-done="' + esc(t.id) + '">✓ Selesai manual</button>')
    } else {
      actions.push('<button class="ghost" data-again="' + esc(t.id) + '">↻ Proses ulang</button>')
    }
    actions.push('<button class="danger" data-del="' + esc(t.id) + '">Hapus</button>')
    return '<article class="card task" id="task-' + esc(t.id) + '">' +
      '<div class="badges">' +
        '<span class="badge role">' + esc(t.role) + '</span>' +
        stageBadge +
        '<span class="badge ' + modeCls + '">' + esc(t.mode) + '</span>' +
        '<span class="badge ' + stCls + '">' + esc(t.status) + '</span>' + src +
      '</div>' +
      '<h3>' + esc(t.title) + '</h3>' +
      (t.brief ? '<p class="brief">' + esc(t.brief) + '</p>' : '') +
      renderResult(t) +
      '<div class="actions">' + actions.join('') + '</div>' +
      '<div class="meta">dibuat ' + esc(fmtTime(t.createdAt)) + '</div>' +
      '</article>'
  }

  function loadTasks() {
    return api('/api/tasks').then(function (d) {
      var list = d.tasks || []
      var el = $('#listTasks')
      if (list.length === 0) {
        el.innerHTML = '<div class="empty">Belum ada tugas — tambahkan dari formulir di atas.<br>Pilih peran <b>Reporter</b>, mode <b>shadow</b>, lalu klik “Jalankan AI”.</div>'
      } else {
        el.innerHTML = list.map(renderTask).join('')
      }
      // isi dropdown sumber: tugas selesai yang punya hasil
      var sel = $('#inSource')
      var cur = sel.value
      var opts = '<option value="">— tanpa sumber —</option>' +
        list.filter(function (t) { return t.status === 'completed' && t.result }).map(function (t) {
          var label = t.result.judul || t.result.caption || t.title
          return '<option value="' + esc(t.id) + '">' + esc(t.role) + ' · ' + esc(label) + '</option>'
        }).join('')
      sel.innerHTML = opts
      if (cur) sel.value = cur
    }).catch(function (e) { toast('Gagal memuat: ' + e.message) })
  }

  // ── aksi ──
  function runTask(id) {
    toast('Menjalankan AI worker…')
    return api('/api/tasks/' + encodeURIComponent(id) + '/run', { method: 'POST' })
      .then(function (d) {
        if (d.skipped) toast('Dilewati — ' + d.skipped)
        else if (d.task && d.task.result && d.task.result.draft) toast('Draf shadow tersimpan — tugas tetap pending')
        else toast('Tugas diselesaikan AI ✓')
        return loadTasks()
      })
      .catch(function (e) { toast('Error: ' + e.message) })
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null
    if (!b) return
    if (b.dataset.run || b.dataset.again) {
      runTask(b.dataset.run || b.dataset.again)
    } else if (b.dataset.del) {
      if (!confirm('Hapus tugas ini?')) return
      api('/api/tasks/' + encodeURIComponent(b.dataset.del), { method: 'DELETE' })
        .then(function () { toast('Tugas dihapus'); return loadTasks() })
        .catch(function (e) { toast('Error: ' + e.message) })
    } else if (b.dataset.done) {
      api('/api/tasks/' + encodeURIComponent(b.dataset.done), { method: 'PATCH', body: { status: 'completed' } })
        .then(function () { toast('Ditandai selesai (manusia)'); return loadTasks() })
        .catch(function (e) { toast('Error: ' + e.message) })
    }
  })

  $('#formTask').addEventListener('submit', function (ev) {
    ev.preventDefault()
    var body = {
      title: $('#inTitle').value.trim(),
      brief: $('#inBrief').value.trim(),
      role: $('#inRole').value,
      mode: $('#inMode').value,
    }
    if ($('#inSource').value) body.sourceTaskId = $('#inSource').value
    api('/api/tasks', { method: 'POST', body: body })
      .then(function (d) {
        $('#inTitle').value = ''
        $('#inBrief').value = ''
        toast('Tugas ditambahkan — klik “Jalankan AI” pada kartunya.')
        return loadTasks()
      })
      .catch(function (e) { toast('Error: ' + e.message) })
  })

  $('#btnRefresh').addEventListener('click', loadTasks)

  loadTasks()
})()
</script>
</body>
</html>
`
