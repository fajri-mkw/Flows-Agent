/**
 * dashboard.js — antarmuka web Flows Agent v3 (satu berkas, tanpa dependensi).
 *
 * Alur: login admin → tab Proyek (inisiasi seperti form produksi kehumasan:
 * pilih AI worker per tahap → worker langsung bertugas berurutan) + tab
 * Tugas (papan lepas) + tab Manajemen Petugas (fungsi & kemampuan worker).
 * Responsif: satu kolom di ponsel, grid di layar lebar.
 */

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flows Agent — Sistem Produksi AI</title>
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
  nav.tabs { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  nav.tabs button {
    border: 1px solid var(--line); background: var(--panel2); color: var(--muted);
    border-radius: 999px; padding: 0.4rem 1rem; font: inherit; font-size: 0.88rem; cursor: pointer;
  }
  nav.tabs button.aktif { color: #fff; border-color: var(--accent); background: var(--accent); }
  main { max-width: 1100px; margin: 0 auto; padding: clamp(0.9rem, 3vw, 1.8rem); }
  h2 { font-size: clamp(1rem, 3.5vw, 1.15rem); margin: 1.4rem 0 0.7rem; }
  h3 { margin: 0; font-size: 1rem; }
  .card {
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); padding: clamp(0.9rem, 3vw, 1.2rem);
  }
  form label { display: block; margin-bottom: 0.75rem; color: var(--muted); font-size: 0.85rem; }
  input[type=text], input[type=email], input[type=password], input[type=datetime-local], textarea, select {
    width: 100%; margin-top: 0.3rem; padding: 0.55rem 0.7rem;
    background: var(--bg); color: var(--text); border: 1px solid var(--line);
    border-radius: 8px; font: inherit; resize: vertical;
  }
  input:focus, textarea:focus, select:focus { outline: 2px solid var(--accent); border-color: transparent; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 0.9rem; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0 0.9rem; }
  @media (max-width: 640px) { .grid2, .grid3 { grid-template-columns: 1fr; } }
  button {
    font: inherit; cursor: pointer; border-radius: 8px; border: 1px solid var(--line);
    background: var(--panel2); color: var(--text); padding: 0.5rem 0.95rem;
  }
  button:hover { border-color: var(--accent); }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
  button.primary:hover { background: var(--accent2); }
  button.ghost { background: transparent; }
  button.danger:hover { border-color: var(--bad); color: var(--bad); }
  .chips { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.3rem; }
  .chips button.chip {
    font-size: 0.78rem; padding: 0.22rem 0.7rem; border-radius: 999px; color: var(--muted);
  }
  .chips button.chip.on { color: #fff; border-color: var(--ai); background: rgba(138,110,230,0.25); }
  .tahap-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr)); gap: 0.7rem; }
  .tahap-box { border: 1px solid var(--line); border-radius: 10px; padding: 0.6rem 0.7rem; background: var(--bg); }
  .tahap-box .tahap-judul { font-size: 0.78rem; color: var(--accent2); font-weight: 600; margin-bottom: 0.35rem; }
  .tahap-box .chips button.chip.on { border-color: var(--ok); background: rgba(46,168,111,0.22); }
  .toggle-bar { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; padding: 0.6rem 0.8rem; border: 1px dashed var(--line); border-radius: 10px; margin-bottom: 0.8rem; }
  .toggle-bar label { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .toggle-bar input[type=checkbox] { width: auto; }
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 0.9rem; }
  .task { display: flex; flex-direction: column; gap: 0.55rem; }
  .badges { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .badge {
    font-size: 0.72rem; padding: 0.14rem 0.6rem; border-radius: 999px;
    border: 1px solid var(--line); background: var(--panel2); color: var(--muted);
  }
  .badge.role { color: var(--accent2); border-color: var(--accent); }
  .badge.stage { color: #7fb3d5; border-color: #3d5a80; }
  .badge.proj { color: #c9a86f; border-color: #6e5a33; }
  .badge.mode-ai { color: #b9a1f5; border-color: var(--ai); }
  .badge.mode-shadow { color: var(--warn); border-color: var(--warn); }
  .badge.mode-human { color: var(--muted); }
  .badge.st-pending { color: var(--warn); }
  .badge.st-completed { color: var(--ok); border-color: var(--ok); }
  .badge.st-skipped { color: var(--muted); border-color: var(--muted); }
  .badge.st-terdaftar { color: #c9a86f; border-color: #c9a86f; }
  .badge.st-diproses { color: var(--accent2); border-color: var(--accent2); }
  .badge.st-jadi { color: var(--ok); border-color: var(--ok); }
  .brief { color: var(--muted); font-size: 0.86rem; margin: 0; white-space: pre-wrap; word-break: break-word; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .result { border-top: 1px dashed var(--line); padding-top: 0.55rem; font-size: 0.88rem; }
  .result .judul { font-weight: 600; margin: 0 0 0.3rem; }
  .result .isi { white-space: pre-wrap; word-break: break-word; margin: 0.3rem 0; }
  .chips-span { display: flex; flex-wrap: wrap; gap: 0.3rem; margin: 0.3rem 0; }
  .chips-span span { font-size: 0.75rem; color: var(--accent2); border: 1px solid var(--line); border-radius: 999px; padding: 0.1rem 0.55rem; }
  .ulist { margin: 0.2rem 0 0.4rem; padding-left: 1.2rem; }
  .ulist li { margin-bottom: 0.15rem; }
  .draft-label { font-size: 0.75rem; color: var(--warn); margin-bottom: 0.3rem; }
  details.prov { margin-top: 0.4rem; font-size: 0.75rem; color: var(--muted); }
  details.prov pre { overflow-x: auto; margin: 0.4rem 0 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: auto; padding-top: 0.55rem; }
  .meta { color: var(--muted); font-size: 0.75rem; }
  .empty { color: var(--muted); text-align: center; padding: 2rem 1rem; border: 1px dashed var(--line); border-radius: var(--radius); }
  .segmen { display: flex; gap: 0.25rem; margin: 0.45rem 0; }
  .segmen .seg { flex: 1; height: 0.5rem; border-radius: 999px; background: var(--panel2); border: 1px solid var(--line); }
  .segmen .seg.on { background: var(--ok); border-color: var(--ok); }
  .segmen .seg.jalan { background: var(--warn); border-color: var(--warn); }
  .segmen .seg.bolong { opacity: 0.35; }
  .tahap-hasil { border: 1px solid var(--line); border-radius: 10px; padding: 0.55rem 0.7rem; margin: 0.45rem 0; background: var(--bg); }
  .tahap-hasil .th { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.3rem; align-items: baseline; }
  .tahap-hasil .th b { font-size: 0.85rem; }
  .tugas-baris { border-top: 1px dashed var(--line); margin-top: 0.45rem; padding-top: 0.45rem; }
  #loginView { min-height: 100dvh; display: grid; place-items: center; padding: 1rem; }
  #loginView .card { width: min(100%, 26rem); }
  #loginView .logo-besar {
    width: 3.2rem; height: 3.2rem; border-radius: 12px; margin: 0 auto 0.8rem;
    background: linear-gradient(135deg, var(--accent), var(--ai));
    display: grid; place-items: center; font-size: 1.6rem; color: #fff;
  }
  #loginView h2 { text-align: center; margin: 0 0 0.2rem; }
  #loginView .sub { text-align: center; color: var(--muted); font-size: 0.85rem; margin-bottom: 1rem; }
  .login-error { color: var(--bad); font-size: 0.85rem; min-height: 1.2rem; margin: 0.2rem 0 0.6rem; }
  .worker-card { display: flex; flex-direction: column; gap: 0.45rem; }
  .worker-card .kemampuan { margin: 0; padding-left: 1.2rem; color: var(--muted); font-size: 0.85rem; }
  .worker-card .man-line { font-size: 0.8rem; color: #c9a86f; border-top: 1px dashed var(--line); padding-top: 0.4rem; }
  .stage-sec { margin-top: 1.7rem; }
  .stage-bar { display: flex; align-items: baseline; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 0.7rem; }
  .stage-bar .stage-no { font-weight: 700; color: var(--accent2); border: 1px solid var(--accent); border-radius: 8px; padding: 0.12rem 0.6rem; font-size: 0.85rem; }
  .stage-bar .stage-nama { font-weight: 700; font-size: 1rem; }
  .human-card { margin-top: 0.7rem; border: 1px solid #6e5a33; background: rgba(201,168,111,0.08); border-radius: 10px; padding: 0.7rem 0.95rem; }
  .human-card .hc-head { font-size: 0.85rem; font-weight: 700; color: #c9a86f; margin-bottom: 0.4rem; }
  .human-card ul { margin: 0; padding-left: 1.25rem; color: var(--muted); font-size: 0.85rem; }
  .human-card li { margin-bottom: 0.25rem; }
  .admin-card { border-color: var(--ok); }
  #toast {
    position: fixed; left: 50%; bottom: 1.2rem; transform: translateX(-50%);
    background: var(--panel2); border: 1px solid var(--line); color: var(--text);
    padding: 0.6rem 1rem; border-radius: 999px; font-size: 0.85rem;
    opacity: 0; pointer-events: none; transition: opacity 0.25s; max-width: min(92vw, 34rem);
  }
  #toast.show { opacity: 1; }
  .list-head { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; }
  .hidden { display: none !important; }
</style>
</head>
<body>

<div id="loginView" class="hidden">
  <div class="card">
    <div class="logo-besar">◆</div>
    <h2>Flows Agent</h2>
    <p class="sub">Login admin — satu-satunya pengguna manusia.<br>Para petugas produksi adalah AI worker.</p>
    <form id="formLogin">
      <label>Email admin
        <input type="email" id="inEmail" placeholder="admin@flows.agent" autocomplete="username" required>
      </label>
      <label>Kata sandi
        <input type="password" id="inPass" placeholder="kata sandi admin" autocomplete="current-password" required>
      </label>
      <p class="login-error" id="loginError"></p>
      <button class="primary" type="submit" style="width:100%">Masuk</button>
    </form>
  </div>
</div>

<div id="appView" class="hidden">
<header>
  <div class="brand">
    <div class="logo">◆</div>
    <div>
      <h1>Flows Agent</h1>
      <p>Lapangan manusia menyediakan bahan · AI spesialis mengolah menjadi produk</p>
    </div>
  </div>
  <nav class="tabs">
    <button id="tabBtnProyek" class="aktif">📁 Proyek</button>
    <button id="tabBtnBahan">🎙️ Bahan Mentah</button>
    <button id="tabBtnTugas">🗒️ Tugas</button>
    <button id="tabBtnPetugas">👥 Manajemen Petugas</button>
  </nav>
  <div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap">
    <span class="pill" id="pillStatus">memuat…</span>
    <span class="pill" id="pillUser"></span>
    <button class="ghost" id="btnLogout" style="font-size:0.8rem">Keluar</button>
  </div>
</header>

<main>
  <!-- TAB PROYEK -->
  <section id="tabProyek">
    <section class="card">
      <h2 style="margin-top:0">Inisiasi Proyek Produksi</h2>
      <p class="meta" style="margin-top:0">
        Isi data kegiatan. Alur produksi: <b>Tahap 1</b> petugas lapangan (manusia)
        menyerahkan bahan mentah → <b>Tahap 2</b> AI spesialis produksi mengolahnya
        (audio→teks, foto→siap publish, video→teredit, bahan→flayer/spanduk) →
        <b>Tahap 3</b> QC Reviewer (keputusan admin) → <b>Tahap 4</b> publikasi oleh admin.
      </p>
      <form id="formProyek">
        <label>Judul Proyek / Liputan
          <input type="text" id="pTitle" maxlength="200" placeholder="mis. Sosialisasi SOP Kehumasan" required>
        </label>
        <div class="grid3">
          <label>Unit Pemohon
            <input type="text" id="pUnit" placeholder="mis. Bagian Akademik" required>
          </label>
          <label>Tempat / Lokasi
            <input type="text" id="pTempat" placeholder="mis. Aula Utama" required>
          </label>
          <label>Waktu Pelaksanaan
            <input type="datetime-local" id="pWaktu" required>
          </label>
        </div>
        <div class="grid2">
          <label>Nama PIC
            <input type="text" id="pPic" placeholder="nama penanggung jawab" required>
          </label>
          <label>No. WhatsApp PIC
            <input type="text" id="pWa" placeholder="08…" required>
          </label>
        </div>
        <label>Jenis Kegiatan
          <div class="chips" id="pJenis"></div>
        </label>
        <label>Kebutuhan Output
          <div class="chips" id="pOutput"></div>
        </label>
        <button class="primary" type="submit" id="btnInisiasi">🚀 Inisiasi Proyek</button>
        <p class="meta" style="margin:0.6rem 0 0">Setelah inisiasi: daftarkan bahan mentah dari petugas lapangan di tab <b>Bahan Mentah</b>, lalu jalankan tahap berikutnya dari kartu proyek.</p>
      </form>
    </section>

    <div class="list-head">
      <h2>Proyek</h2>
      <button class="ghost" id="btnRefreshProyek">Muat ulang</button>
    </div>
    <div class="list" id="listProyek"></div>
  </section>

  <!-- TAB BAHAN MENTAH -->
  <section id="tabBahan" class="hidden">
    <section class="card">
      <h2 style="margin-top:0">Pendaftaran Bahan Mentah</h2>
      <p class="meta" style="margin-top:0">
        Bahan mentah diserahkan oleh <b>petugas lapangan (manusia)</b> — rekaman audio,
        foto, video mentah, dan bahan desain. Setiap bahan didaftarkan atas nama petugas
        yang merekamnya; AI spesialis produksi hanya mengolah bahan yang sudah terdaftar.
      </p>
      <form id="formBahan">
        <label>Proyek tujuan
          <select id="bProyek" required></select>
        </label>
        <div class="grid2">
          <label>Jenis bahan
            <select id="bJenis" required>
              <option value="audio">🎙️ Audio — rekaman liputan</option>
              <option value="foto">📷 Foto — dokumentasi mentah</option>
              <option value="video">🎬 Video — rekaman mentah</option>
              <option value="desain">🎨 Desain — logo/teks/foto acuan</option>
            </select>
          </label>
          <label>Nama petugas lapangan (manusia)
            <input type="text" id="bPetugas" maxlength="120" placeholder="mis. Budi — juru kamera" required>
          </label>
        </div>
        <label>Nama file / penanda bahan
          <input type="text" id="bFile" maxlength="200" placeholder="mis. rekaman-sambutan-01.mp3" required>
        </label>
        <label>Keterangan (opsional)
          <textarea id="bKet" rows="2" maxlength="500" placeholder="mis. durasi 12 menit, narasumber: Kepala Bagian"></textarea>
        </label>
        <button class="primary" type="submit" id="btnBahan">+ Daftarkan bahan</button>
      </form>
    </section>
    <div class="list-head">
      <h2>Bahan mentah</h2>
      <button class="ghost" id="btnRefreshBahan">Muat ulang</button>
    </div>
    <div class="list" id="listBahan"></div>
  </section>

  <!-- TAB TUGAS -->
  <section id="tabTugas" class="hidden">
    <section class="card">
      <h2 style="margin-top:0">Tugas lepas</h2>
      <form id="formTask">
        <label>Judul
          <input type="text" id="inTitle" maxlength="200" placeholder="mis. Liputan dadakan" required>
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
        <label>Tugas sumber (opsional)
          <select id="inSource"><option value="">— tanpa sumber —</option></select>
        </label>
        <button class="primary" type="submit">+ Tambahkan tugas</button>
      </form>
    </section>
    <div class="list-head">
      <h2>Papan tugas</h2>
      <button class="ghost" id="btnRefresh">Muat ulang</button>
    </div>
    <div class="list" id="listTasks"></div>
  </section>

  <!-- TAB MANAJEMEN PETUGAS -->
  <section id="tabPetugas" class="hidden">
    <div class="list-head">
      <h2>Tim produksi</h2>
      <button class="ghost" id="btnRefreshWorkers">Muat ulang</button>
    </div>
    <div class="list" id="listWorkers"></div>
  </section>
</main>
</div>

<div id="toast"></div>

<script>
(function () {
  'use strict'
  var $ = function (s) { return document.querySelector(s) }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function api(path, opts) {
    opts = opts || {}
    return fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
    }).then(function (res) {
      if (res.status === 401) { showLogin(); throw new Error('Belum login') }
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

  // ── login / sesi admin ──
  function showLogin() {
    $('#loginView').classList.remove('hidden')
    $('#appView').classList.add('hidden')
  }
  function showApp(email) {
    $('#loginView').classList.add('hidden')
    $('#appView').classList.remove('hidden')
    $('#pillUser').innerHTML = '👤 <b>' + esc(email || 'admin') + '</b>'
    initApp()
  }

  $('#formLogin').addEventListener('submit', function (ev) {
    ev.preventDefault()
    $('#loginError').textContent = ''
    fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email: $('#inEmail').value.trim(), password: $('#inPass').value }),
    }).then(function (res) {
      return res.json().then(function (d) { return { ok: res.ok, data: d } })
    }).then(function (r) {
      if (!r.ok) { $('#loginError').textContent = r.data.error || 'Login gagal.'; return }
      $('#inPass').value = ''
      showApp(r.data.email)
    }).catch(function () { $('#loginError').textContent = 'Tidak dapat menghubungi server.' })
  })

  $('#btnLogout').addEventListener('click', function () {
    api('/api/auth/logout', { method: 'POST' })
      .then(function () { showLogin() })
      .catch(function () { showLogin() })
  })

  // ── tab ──
  var TABS = [['#tabBtnProyek', '#tabProyek'], ['#tabBtnBahan', '#tabBahan'], ['#tabBtnTugas', '#tabTugas'], ['#tabBtnPetugas', '#tabPetugas']]
  TABS.forEach(function (pair) {
    $(pair[0]).addEventListener('click', function () {
      TABS.forEach(function (p) {
        $(p[0]).classList.toggle('aktif', p[0] === pair[0])
        $(p[1]).classList.toggle('hidden', p[1] !== pair[1])
      })
      if (pair[0] === '#tabBtnPetugas') muatWorkers()
      if (pair[0] === '#tabBtnBahan') muatBahan()
    })
  })

  var ROLE_GROUPS = []
  var H_ROLES = []

  var appSiap = false
  function initApp() {
    if (appSiap) { muatProyek(); muatTasks(); muatBahan(); return }
    appSiap = true
    fetch('/api/health').then(function (r) { return r.json() }).then(function (h) {
      var el = $('#pillStatus')
      if (h.provider === 'mock' || !h.hasKey) {
        el.innerHTML = 'penyedia: <b>mock</b> — draf placeholder (setel AI_API_KEY untuk AI nyata)'
      } else {
        el.innerHTML = 'penyedia: <b>' + esc(h.provider) + '</b> · v' + esc(h.version)
      }
      ROLE_GROUPS = h.roleGroups || []
      H_ROLES = h.roles || []
      bangunFormInisiasi()
      bangunDropdownPeran()
    }).catch(function () {
      $('#pillStatus').textContent = 'worker tidak merespons'
    })
    muatProyek()
    muatTasks()
    muatBahan()
  }

  // ── render hasil generik (semua skema keluaran worker) ──
  var FIELD_LABELS = {
    transkrip: 'Transkrip', ringkasan: 'Ringkasan', kutipan: 'Kutipan siap pakai',
    daftarPengolahan: 'Pengolahan per foto', template: 'Template publish',
    versiShort: 'Versi Short (9:16)', versiPanjang: 'Versi panjang (16:9)',
    langkahEditing: 'Langkah editing', produk: 'Produk desain',
    judulTeks: 'Judul teks', paletWarna: 'Palet warna',
    caption: 'Caption', hashtags: 'Hashtag', hashtag: 'Hashtag',
    qc: 'QC', catatan: 'Catatan', qcDisetujui: 'Status QC',
  }
  var HEADING_KEYS = ['judulTeks']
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
    if (r.skippedReason) {
      out.push('<p class="meta">⏭ Dilewati — ' + esc(r.skippedReason) + '</p>')
      return '<div class="result">' + out.join('') + '</div>'
    }
    if (r.draft) out.push('<div class="draft-label">✍ Draf AI (shadow) — perlu tinjauan admin</div>')
    if (r.completedBy === 'human') out.push('<div class="draft-label">✓ Diselesaikan manusia</div>')
    if (r.completedBy === 'admin') out.push('<div class="draft-label">✓ QC disetujui admin (pra-setuju inisiasi)</div>')
    var headingKey = null
    for (var i = 0; i < HEADING_KEYS.length; i++) {
      if (r[HEADING_KEYS[i]]) { headingKey = HEADING_KEYS[i]; break }
    }
    if (headingKey) out.push('<p class="judul">' + esc(r[headingKey]) + '</p>')
    Object.keys(FIELD_LABELS).forEach(function (k) {
      if (k === headingKey || r[k] === undefined || r[k] === null || r[k] === '') return
      if (k === 'qc') { out.push(renderQc(r.qc)); return }
      var label = FIELD_LABELS[k]
      var v = r[k]
      if (Array.isArray(v)) {
        if (CHIP_KEYS.indexOf(k) >= 0) {
          out.push('<div class="chips-span">' + v.map(function (x) { return '<span>' + esc(x) + '</span>' }).join('') + '</div>')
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

  // ── form inisiasi proyek (data kegiatan; petugas otomatis per spesialisasi) ──
  var OPSI_KEGIATAN = ['Peliputan', 'Pemberitaan', 'Live Streaming', 'Podcast', 'Desain', 'Lainnya']
  var OPSI_OUTPUT = ['Transkrip Teks', 'Foto Siap Publish', 'Video Short', 'Video Panjang', 'Flayer', 'Spanduk', 'Poster', 'Lainnya']
  var pilihanJenis = []
  var pilihanOutput = []

  function buatChips(containerId, daftar, state, onChange) {
    var el = $('#' + containerId)
    el.innerHTML = ''
    daftar.forEach(function (item) {
      var b = document.createElement('button')
      b.type = 'button'
      b.className = 'chip'
      b.textContent = item
      b.addEventListener('click', function () {
        var i = state.indexOf(item)
        if (i >= 0) { state.splice(i, 1); b.classList.remove('on') }
        else { state.push(item); b.classList.add('on') }
        if (onChange) onChange()
      })
      el.appendChild(b)
    })
  }

  function bangunFormInisiasi() {
    buatChips('pJenis', OPSI_KEGIATAN, pilihanJenis)
    buatChips('pOutput', OPSI_OUTPUT, pilihanOutput)
  }

  $('#formProyek').addEventListener('submit', function (ev) {
    ev.preventDefault()
    $('#btnInisiasi').disabled = true
    api('/api/projects', {
      method: 'POST',
      body: {
        title: $('#pTitle').value.trim(),
        unit: $('#pUnit').value.trim(),
        tempat: $('#pTempat').value.trim(),
        waktu: $('#pWaktu').value,
        picName: $('#pPic').value.trim(),
        picWhatsapp: $('#pWa').value.trim(),
        jenisKegiatan: pilihanJenis.slice(),
        kebutuhan: pilihanOutput.slice(),
      },
    }).then(function (d) {
      toast('Proyek diinisiasi ✓ — serahkan ke petugas lapangan, lalu daftarkan bahan mentahnya.')
      $('#formProyek').reset()
      pilihanJenis.length = 0; pilihanOutput.length = 0
      bangunFormInisiasi()
      muatProyek(); muatBahan()
    }).catch(function (e) {
      toast('Error: ' + e.message)
    }).then(function () { $('#btnInisiasi').disabled = false })
  })

  /** Jalankan tahap 1→4 berurutan; berhenti bila menunggu tinjauan admin. */
  function jalankanPipeline(id, mulai) {
    var urutan = [1, 2, 3, 4].filter(function (s) { return s >= mulai })
    var i = 0
    function lanjut() {
      if (i >= urutan.length) {
        toast('Alur produksi selesai ✓ — produk jadi siap diunggah admin.')
        muatProyek(); muatTasks(); muatBahan()
        return
      }
      var s = urutan[i++]
      var namaTahap = { 1: 'Pengumpulan Bahan', 2: 'Produksi (AI spesialis)', 3: 'Review (QC)', 4: 'Publikasi' }[s]
      toast('Tahap ' + s + ' — ' + namaTahap + '…')
      api('/api/projects/' + encodeURIComponent(id) + '/run-stage', { method: 'POST', body: { stage: s } })
        .then(function (d) {
          if (d.project.status === 'menunggu-tinjauan') {
            toast('QC Reviewer merekomendasikan revisi — menunggu keputusan admin.')
            muatProyek(); muatTasks(); muatBahan()
            return
          }
          muatProyek()
          lanjut()
        })
        .catch(function (e) {
          toast('Tahap ' + s + ': ' + e.message)
          muatProyek(); muatBahan()
        })
    }
    lanjut()
  }

  // ── daftar proyek ──
  function segmenProyek(p) {
    var html = '<div class="segmen">'
    for (var t = 1; t <= 4; t++) {
      var kls = 'seg'
      if (t <= p.currentStage) kls += ' on'
      else if (t === p.currentStage + 1 && (p.pending > 0 || p.totalBahan > 0)) kls += ' jalan'
      html += '<div class="' + kls + '" title="Tahap ' + t + '"></div>'
    }
    return html + '</div>'
  }

  function badgeStatusProyek(p) {
    var label = { berjalan: 'berjalan', 'menunggu-tinjauan': 'menunggu tinjauan admin', selesai: 'selesai' }[p.status] || p.status
    var warna = { berjalan: 'st-pending', 'menunggu-tinjauan': 'mode-shadow', selesai: 'st-completed' }[p.status] || ''
    return '<span class="badge ' + warna + '">' + esc(label) + '</span>'
  }

  function muatProyek() {
    return api('/api/projects').then(function (d) {
      var list = d.projects || []
      var el = $('#listProyek')
      muatDropdownProyekBahan(list)
      if (!list.length) {
        el.innerHTML = '<div class="empty">Belum ada proyek — inisiasi dari formulir di atas.</div>'
        return
      }
      el.innerHTML = list.map(function (p) {
        var aksi = []
        if (p.status === 'berjalan' && p.currentStage === 0) {
          aksi.push('<button data-pbahan="1">🎙️ Daftarkan bahan mentah</button>')
        }
        if (p.status === 'berjalan' && (p.pending > 0 || p.currentStage < 4)) {
          aksi.push('<button data-planjut="' + esc(p.id) + '" data-dari="' + (p.currentStage + 1) + '">▶ Jalankan tahap berikutnya</button>')
        }
        if (p.status === 'menunggu-tinjauan') {
          aksi.push('<button class="primary" data-psetuju="' + esc(p.id) + '">✓ Setujui QC &amp; tutup publikasi</button>')
        }
        aksi.push('<button class="danger" data-phapus="' + esc(p.id) + '">Hapus</button>')
        return '<article class="card task">' +
          '<div class="badges">' + badgeStatusProyek(p) +
          '<span class="badge proj">' + esc(p.unit) + '</span>' +
          '<span class="badge">bahan: <b>' + (p.totalBahan || 0) + '</b>' +
          ((p.totalBahan || 0) > 0 ? ' · jadi ' + (p.bahanJadi || 0) : '') + '</span></div>' +
          '<h3>' + esc(p.title) + '</h3>' +
          '<p class="meta">' + esc(p.waktu) + ' · ' + esc(p.tempat) + ' · PIC ' + esc(p.picName) + '</p>' +
          segmenProyek(p) +
          '<p class="meta">tugas selesai ' + p.selesai + '/' + p.totalTugas +
          (p.dilewati ? ' · dilewati ' + p.dilewati : '') + ' · tahap terakhir: ' + p.currentStage + '</p>' +
          '<details data-pdetail="' + esc(p.id) + '"><summary class="meta">Rincian per tahap</summary>' +
          '<div class="detail-isi" data-isi="' + esc(p.id) + '"><p class="meta">memuat…</p></div></details>' +
          '<div class="actions">' + aksi.join('') + '</div>' +
          '<div class="meta">dibuat ' + esc(fmtTime(p.createdAt)) + '</div>' +
          '</article>'
      }).join('')

      el.querySelectorAll('details[data-pdetail]').forEach(function (det) {
        det.addEventListener('toggle', function () {
          if (det.open) muatDetailProyek(det.getAttribute('data-pdetail'))
        })
      })
    }).catch(function (e) { toast('Gagal memuat proyek: ' + e.message) })
  }

  var IKON_BAHAN = { audio: '🎙️', foto: '📷', video: '🎬', desain: '🎨' }

  function renderBahanBaris(m) {
    return '<div class="tugas-baris"><b>' + (IKON_BAHAN[m.jenis] || '📦') + ' ' + esc(m.namaFile) + '</b>' +
      '<p class="meta" style="margin:0.15rem 0">petugas lapangan: <b>' + esc(m.petugasLapangan) + '</b>' +
      (m.keterangan ? ' · ' + esc(m.keterangan) : '') + '</p>' +
      '<span class="badge st-' + esc(m.status) + '">' + esc(m.status) + '</span></div>'
  }

  function muatDetailProyek(id) {
    api('/api/projects/' + encodeURIComponent(id)).then(function (d) {
      var el = document.querySelector('[data-isi="' + id + '"]')
      if (!el) return
      var html = ''
      // Tahap 1 — bahan mentah dari petugas lapangan (manusia)
      var bahan = d.materials || []
      html += '<div class="tahap-hasil"><div class="th"><b>Tahap 1 — Pengumpulan Bahan (👤 manusia)</b>' +
        '<span>' + bahan.length + ' bahan</span></div>' +
        (bahan.length ? bahan.map(renderBahanBaris).join('')
          : '<p class="meta">belum ada bahan — daftarkan di tab Bahan Mentah</p>') + '</div>'
      // Tahap 2 & 3 — tugas AI
      var byTahap = {}
      ;(d.tasks || []).forEach(function (t) {
        var th = t.stage ? t.stage.tahap : 0
        ;(byTahap[th] = byTahap[th] || []).push(t)
      })
      for (var tahap = 2; tahap <= 3; tahap++) {
        var tugas = byTahap[tahap] || []
        if (!tugas.length) continue
        var stat = tugas.map(function (t) {
          return '<span class="badge st-' + esc(t.status) + '">' + esc(t.status) + '</span>'
        }).join('')
        html += '<div class="tahap-hasil"><div class="th"><b>Tahap ' + tahap + ' — ' +
          esc(tugas[0].stage ? tugas[0].stage.nama : '') + (tahap === 2 ? ' (🤖 AI)' : ' (🤖 rekomendasi + 👤 keputusan)') + '</b><span>' + stat + '</span></div>' +
          tugas.map(function (t) {
            return '<div class="tugas-baris"><b>' + esc(t.role) + '</b>' + renderResult(t) + '</div>'
          }).join('') + '</div>'
      }
      // Tahap 4 — publikasi manusia
      var jadi = bahan.filter(function (m) { return m.status === 'jadi' }).length
      html += '<div class="tahap-hasil"><div class="th"><b>Tahap 4 — Publikasi (👤 manusia)</b></div>' +
        '<p class="meta" style="margin:0.3rem 0">Admin mengunggah produk jadi (transkrip, foto, video, desain) ' +
        'ke web/sosmed — ' + jadi + ' bahan telah menjadi produk jadi.</p></div>'
      el.innerHTML = html || '<p class="meta">tidak ada data</p>'
    }).catch(function (e) { el_inner_error(id, e) })
  }
  function el_inner_error(id, e) {
    var el = document.querySelector('[data-isi="' + id + '"]')
    if (el) el.innerHTML = '<p class="meta">gagal memuat: ' + esc(e.message) + '</p>'
  }

  // aksi proyek & bahan (delegasi)
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null
    if (!b) return
    if (b.dataset.planjut) {
      jalankanPipeline(b.dataset.planjut, Number(b.dataset.dari || 1))
    } else if (b.dataset.psetuju) {
      api('/api/projects/' + encodeURIComponent(b.dataset.psetuju) + '/continue', { method: 'POST' })
        .then(function () { toast('QC disetujui — proyek ditutup sebagai selesai.'); muatProyek(); muatTasks(); muatBahan() })
        .catch(function (e) { toast('Error: ' + e.message) })
    } else if (b.dataset.phapus) {
      if (!confirm('Hapus proyek ini beserta seluruh tugas dan bahannya?')) return
      api('/api/projects/' + encodeURIComponent(b.dataset.phapus), { method: 'DELETE' })
        .then(function () { toast('Proyek dihapus'); muatProyek(); muatTasks(); muatBahan() })
        .catch(function (e) { toast('Error: ' + e.message) })
    } else if (b.dataset.pbahan) {
      $('#tabBtnBahan').click()
    } else if (b.dataset.bhapus) {
      api('/api/materials/' + encodeURIComponent(b.dataset.bhapus), { method: 'DELETE' })
        .then(function () { toast('Bahan dihapus'); muatBahan(); muatProyek() })
        .catch(function (e) { toast('Error: ' + e.message) })
    }
  })

  // ── tab bahan mentah (dari petugas lapangan — manusia) ──
  function muatDropdownProyekBahan(list) {
    var sel = $('#bProyek')
    if (!sel) return
    var lama = sel.value
    var jalan = (list || []).filter(function (p) { return p.status === 'berjalan' })
    sel.innerHTML = jalan.length
      ? jalan.map(function (p) {
        return '<option value="' + esc(p.id) + '">' + esc(p.title) + ' — ' + esc(p.unit) + '</option>'
      }).join('')
      : '<option value="">— belum ada proyek berjalan —</option>'
    if (lama && jalan.some(function (p) { return p.id === lama })) sel.value = lama
  }

  $('#formBahan').addEventListener('submit', function (ev) {
    ev.preventDefault()
    var proyekId = $('#bProyek').value
    if (!proyekId) { toast('Belum ada proyek berjalan — inisiasi proyek dulu.'); return }
    $('#btnBahan').disabled = true
    api('/api/projects/' + encodeURIComponent(proyekId) + '/materials', {
      method: 'POST',
      body: {
        jenis: $('#bJenis').value,
        namaFile: $('#bFile').value.trim(),
        keterangan: $('#bKet').value.trim(),
        petugasLapangan: $('#bPetugas').value.trim(),
      },
    }).then(function () {
      toast('Bahan mentah terdaftar atas nama petugas lapangan ✓')
      $('#formBahan').reset()
      muatBahan(); muatProyek()
    }).catch(function (e) {
      toast('Error: ' + e.message)
    }).then(function () { $('#btnBahan').disabled = false })
  })

  function muatBahan() {
    return api('/api/materials').then(function (d) {
      var list = d.materials || []
      var el = $('#listBahan')
      if (!el) return
      if (!list.length) {
        el.innerHTML = '<div class="empty">Belum ada bahan mentah — petugas lapangan (manusia) menyediakan bahan, admin mendaftarkannya di sini.</div>'
        return
      }
      el.innerHTML = list.map(function (m) {
        return '<article class="card task">' +
          '<div class="badges">' +
            '<span class="badge role">' + (IKON_BAHAN[m.jenis] || '📦') + ' ' + esc(m.jenis) + '</span>' +
            '<span class="badge st-' + esc(m.status) + '">' + esc(m.status) + '</span>' +
            (m.judulProyek ? '<span class="badge proj">' + esc(m.judulProyek) + '</span>' : '') +
          '</div>' +
          '<h3>' + esc(m.namaFile) + '</h3>' +
          '<p class="meta">👤 petugas lapangan: <b>' + esc(m.petugasLapangan) + '</b>' +
          (m.keterangan ? ' · ' + esc(m.keterangan) : '') + '</p>' +
          '<div class="actions">' +
            (m.status === 'terdaftar' ? '<button class="danger" data-bhapus="' + esc(m.id) + '">Hapus</button>' : '') +
          '</div>' +
          '<div class="meta">didaftarkan ' + esc(fmtTime(m.createdAt)) + '</div>' +
          '</article>'
      }).join('')
    }).catch(function (e) { toast('Gagal memuat bahan: ' + e.message) })
  }
  $('#btnRefreshBahan').addEventListener('click', muatBahan)

  // ── tab tugas (papan lepas + tugas proyek) ──
  function bangunDropdownPeran() {
    var sel = $('#inRole')
    sel.innerHTML = ''
    if (ROLE_GROUPS.length) {
      ROLE_GROUPS.forEach(function (g) {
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
      H_ROLES.forEach(function (r) {
        var o = document.createElement('option')
        o.value = r; o.textContent = r
        sel.appendChild(o)
      })
    }
  }

  function renderTask(t) {
    var modeCls = 'mode-' + esc(t.mode)
    var stCls = 'st-' + esc(t.status)
    var src = t.sourceTaskId
      ? '<span class="badge">sumber: ' + esc(t.sourceTaskId.slice(0, 8)) + '…</span>'
      : ''
    var proj = t.projectId
      ? '<span class="badge proj">proyek: ' + esc(t.projectId.slice(0, 8)) + '…</span>'
      : ''
    var stageBadge = t.stage
      ? '<span class="badge stage">Tahap ' + esc(t.stage.tahap) + ' · ' + esc(t.stage.nama) + '</span>'
      : ''
    var actions = []
    if (t.status === 'pending') {
      actions.push('<button data-run="' + esc(t.id) + '">▶ Jalankan AI</button>')
      actions.push('<button class="ghost" data-done="' + esc(t.id) + '">✓ Selesai manual</button>')
    } else if (t.status !== 'skipped') {
      actions.push('<button class="ghost" data-again="' + esc(t.id) + '">↻ Proses ulang</button>')
    }
    actions.push('<button class="danger" data-del="' + esc(t.id) + '">Hapus</button>')
    return '<article class="card task" id="task-' + esc(t.id) + '">' +
      '<div class="badges">' +
        '<span class="badge role">' + esc(t.role) + '</span>' + stageBadge +
        '<span class="badge ' + modeCls + '">' + esc(t.mode) + '</span>' +
        '<span class="badge ' + stCls + '">' + esc(t.status) + '</span>' + proj + src +
      '</div>' +
      '<h3>' + esc(t.title) + '</h3>' +
      (t.brief ? '<p class="brief">' + esc(t.brief) + '</p>' : '') +
      renderResult(t) +
      '<div class="actions">' + actions.join('') + '</div>' +
      '<div class="meta">dibuat ' + esc(fmtTime(t.createdAt)) + '</div>' +
      '</article>'
  }

  function muatTasks() {
    return api('/api/tasks').then(function (d) {
      var list = d.tasks || []
      var el = $('#listTasks')
      if (list.length === 0) {
        el.innerHTML = '<div class="empty">Belum ada tugas — inisiasi proyek di tab Proyek, atau tambah tugas lepas di sini.</div>'
      } else {
        el.innerHTML = list.map(renderTask).join('')
      }
      var sel = $('#inSource')
      var cur = sel.value
      var opts = '<option value="">— tanpa sumber —</option>' +
        list.filter(function (t) { return t.status === 'completed' && t.result }).map(function (t) {
          var label = t.result.judul || t.result.judulEpisode || t.result.caption || t.result.metaJudul || t.title
          return '<option value="' + esc(t.id) + '">' + esc(t.role) + ' · ' + esc(label) + '</option>'
        }).join('')
      sel.innerHTML = opts
      if (cur) sel.value = cur
    }).catch(function (e) { toast('Gagal memuat: ' + e.message) })
  }

  function runTaskLepas(id) {
    toast('Menjalankan AI worker…')
    return api('/api/tasks/' + encodeURIComponent(id) + '/run', { method: 'POST' })
      .then(function (d) {
        if (d.skipped) toast('Dilewati — ' + d.skipped)
        else if (d.task && d.task.result && d.task.result.draft) toast('Draf shadow tersimpan — tugas tetap pending')
        else toast('Tugas diselesaikan AI ✓')
        return muatTasks()
      })
      .catch(function (e) { toast('Error: ' + e.message) })
  }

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
      .then(function () {
        $('#inTitle').value = ''
        $('#inBrief').value = ''
        toast('Tugas ditambahkan — klik "Jalankan AI" pada kartunya.')
        return muatTasks()
      })
      .catch(function (e) { toast('Error: ' + e.message) })
  })

  $('#listTasks').addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null
    if (!b) return
    if (b.dataset.run || b.dataset.again) {
      runTaskLepas(b.dataset.run || b.dataset.again)
    } else if (b.dataset.del) {
      if (!confirm('Hapus tugas ini?')) return
      api('/api/tasks/' + encodeURIComponent(b.dataset.del), { method: 'DELETE' })
        .then(function () { toast('Tugas dihapus'); return muatTasks() })
        .catch(function (e) { toast('Error: ' + e.message) })
    } else if (b.dataset.done) {
      api('/api/tasks/' + encodeURIComponent(b.dataset.done), { method: 'PATCH', body: { status: 'completed' } })
        .then(function () { toast('Ditandai selesai (manusia)'); return muatTasks() })
        .catch(function (e) { toast('Error: ' + e.message) })
    }
  })

  // ── tab manajemen petugas: manusia vs AI spesialis, per tahap ──
  function kartuManusia(peran, tugas, kelas) {
    return '<article class="card task worker-card ' + (kelas || 'admin-card') + '">' +
      '<div class="badges"><span class="badge st-completed">👤 MANUSIA</span></div>' +
      '<h3>' + esc(peran) + '</h3>' +
      '<p class="meta" style="margin:0">' + esc(tugas) + '</p>' +
      '</article>'
  }

  function kartuAI(w) {
    var s = w.statistik || {}
    return '<article class="card task worker-card">' +
      '<div class="badges"><span class="badge role">' + esc(w.role) + '</span>' +
      '<span class="badge mode-ai">🤖 AI · ' + esc(w.model) + '</span></div>' +
      (w.bahan ? '<p class="meta" style="margin:0"><b>' + (IKON_BAHAN[w.bahan] || '📦') + ' bahan ' + esc(w.bahan) +
        ' → produk: ' + esc(w.produk) + '</b></p>' : '') +
      '<h3>' + esc(w.fungsi) + '</h3>' +
      '<ul class="kemampuan">' + (w.kemampuan || []).map(function (k) { return '<li>' + esc(k) + '</li>' }).join('') + '</ul>' +
      (w.manusia ? '<div class="man-line">👤 Tetap manusia: ' + esc(w.manusia) + '</div>' : '') +
      '<div class="stat-line">' +
        '<span class="badge">tugas: <b>' + (s.total || 0) + '</b></span>' +
        '<span class="badge st-completed">selesai: <b>' + (s.selesai || 0) + '</b></span>' +
        '<span class="badge st-skipped">dilewati: <b>' + (s.dilewati || 0) + '</b></span>' +
        '<span class="badge st-pending">pending: <b>' + (s.pending || 0) + '</b></span>' +
      '</div></article>'
  }

  function kartuHarusManusia(daftar, judul) {
    return '<article class="human-card">' +
      '<div class="hc-head">👤 ' + esc(judul) + '</div>' +
      '<ul>' + daftar.map(function (h) {
        return '<li><b>' + esc(h.peran) + '</b> — ' + esc(h.tugas) + '</li>'
      }).join('') + '</ul>' +
      '</article>'
  }

  function muatWorkers() {
    api('/api/workers').then(function (d) {
      var el = $('#listWorkers')
      var html = ''

      // Admin & petugas lapangan — dua peran manusia inti
      if (d.admin) html += kartuManusia(d.admin.peran + ' — pengendali sistem', d.admin.tugas)
      if (d.lapangan) html += kartuManusia(d.lapangan.peran + ' — penyedia bahan mentah', d.lapangan.tugas)

      var perTahapAI = {}
      ;(d.workers || []).forEach(function (w) {
        ;(perTahapAI[w.tahap] = perTahapAI[w.tahap] || []).push(w)
      })
      var tahapan = d.tahapan || []

      for (var tahap = 1; tahap <= 4; tahap++) {
        var info = tahapan.find(function (t) { return t.tahap === tahap }) || { nama: '', manusia: [], ai: [] }
        var aiDaftar = perTahapAI[tahap] || []
        html += '<section class="stage-sec">' +
          '<div class="stage-bar">' +
          '<span class="stage-no">Tahap ' + tahap + '</span>' +
          '<span class="stage-nama">' + esc(info.nama) + '</span>' +
          '<span class="meta">' +
          (aiDaftar.length ? '🤖 ' + aiDaftar.length + ' AI spesialis' : '👤 dikerjakan manusia') +
          '</span></div>'

        if (tahap === 1) {
          // petugas lapangan (manusia) per jenis bahan
          html += '<div class="list">' +
            (info.manusia || []).map(function (h) {
              return kartuManusia(h.peran, h.tugas)
            }).join('') + '</div>'
        } else {
          if (aiDaftar.length) {
            html += '<div class="list">' + aiDaftar.map(kartuAI).join('') + '</div>'
          }
          if ((info.manusia || []).length) {
            html += kartuHarusManusia(
              info.manusia,
              'Yang tetap harus manusia di Tahap ' + tahap + ' (' + info.nama + ')'
            )
          }
        }
        html += '</section>'
      }

      el.innerHTML = html || '<div class="empty">Gagal memuat daftar petugas.</div>'
    }).catch(function (e) { toast('Gagal memuat petugas: ' + e.message) })
  }

  $('#btnRefreshProyek').addEventListener('click', muatProyek)
  $('#btnRefresh').addEventListener('click', muatTasks)
  $('#btnRefreshWorkers').addEventListener('click', muatWorkers)

  // ── boot ──
  fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (res) {
    if (res.ok) {
      return res.json().then(function (d) { showApp(d.email) })
    }
    showLogin()
  }).catch(function () { showLogin() })
})()
</script>
</body>
</html>
`




