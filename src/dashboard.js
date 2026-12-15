/**
 * dashboard.js — antarmuka web Flows Agent v5 (satu berkas, tanpa dependensi).
 *
 * Alur: login manajer → tab Proyek (inisiasi: data kegiatan + jenis bahan +
 * unggah berkas bahan → AI worker Tahap 1-5 bekerja otomatis sampai
 * Publisher) + tab Bahan (unggah/daftar bahan + unduh berkas) + tab Tugas
 * (papan lepas) + tab Manajemen Petugas (peran AI per tahap + manajer).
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
    <p class="sub">Login manajer.<br>Seluruh petugas produksi dikerjakan AI worker tahap demi tahap.</p>
    <form id="formLogin">
      <label>Email manajer
        <input type="email" id="inEmail" placeholder="admin@flows.agent" autocomplete="username" required>
      </label>
      <label>Kata sandi
        <input type="password" id="inPass" placeholder="kata sandi manajer" autocomplete="current-password" required>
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
      <p>Manajer unggah bahan · AI worker mengerjakan setiap tahap sampai publish</p>
    </div>
  </div>
  <nav class="tabs">
    <button id="tabBtnProyek" class="aktif">📁 Proyek</button>
    <button id="tabBtnBahan">📦 Bahan</button>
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
        Manajer menentukan jenis bahan, mengunggah bahan mentahnya, dan memilih kebutuhan
        output — lalu AI worker bekerja berurutan sampai Publisher:
        <b>Tahap 1</b> KuratorBahan menyusun rencana → <b>Tahap 2</b> spesialis sesuai jenis
        bahan mengolah (audio→teks, foto→siap publish, video→teredit, bahan→flayer/spanduk) →
        <b>Tahap 3</b> EditorKonten merangkai konten final → <b>Tahap 4</b> Reviewer QC →
        <b>Tahap 5</b> Publisher mengemas siap unggah.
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
        <div class="grid2">
          <label>Jenis bahan utama (ditentukan manajer)
            <select id="pJenisBahan" required>
              <option value="audio">🎙️ Audio — rekaman liputan</option>
              <option value="foto">📷 Foto — dokumentasi mentah</option>
              <option value="video">🎬 Video — rekaman mentah</option>
              <option value="desain">🎨 Desain — logo/teks/foto acuan</option>
            </select>
          </label>
          <label>Unggah bahan (boleh beberapa berkas, maks 6 MB/berkas)
            <input type="file" id="pBerkas" multiple required>
          </label>
        </div>
        <label>Keterangan bahan (opsional)
          <input type="text" id="pKetBahan" maxlength="500" placeholder="mis. durasi 12 menit, narasumber: Kepala Bagian">
        </label>
        <button class="primary" type="submit" id="btnInisiasi">🚀 Inisiasi — AI Worker Langsung Bekerja</button>
        <p class="meta" style="margin:0.6rem 0 0">Setelah bahan terunggah, tahap 1-5 berjalan otomatis dan berhenti hanya bila QC merekomendasikan revisi.</p>
      </form>
    </section>

    <div class="list-head">
      <h2>Proyek</h2>
      <button class="ghost" id="btnRefreshProyek">Muat ulang</button>
    </div>
    <div class="list" id="listProyek"></div>
  </section>

  <!-- TAB BAHAN -->
  <section id="tabBahan" class="hidden">
    <section class="card">
      <h2 style="margin-top:0">Unggah / Daftar Bahan</h2>
      <p class="meta" style="margin-top:0">
        Bahan mentah diunggah oleh <b>manajer</b> (rekaman audio, foto, video mentah, bahan
        desain). Unggah berkas (maks 6 MB per berkas) agar tersimpan & bisa diunduh kembali;
        atau daftarkan nama bahan saja bila berkasnya terlalu besar.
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
          <label>Unggah berkas (opsional, beberapa berkas)
            <input type="file" id="bBerkas" multiple>
          </label>
        </div>
        <label>Nama file / penanda bahan (wajib bila tanpa berkas)
          <input type="text" id="bFile" maxlength="200" placeholder="mis. rekaman-sambutan-01.mp3">
        </label>
        <label>Keterangan (opsional)
          <textarea id="bKet" rows="2" maxlength="500" placeholder="mis. durasi 12 menit, narasumber: Kepala Bagian"></textarea>
        </label>
        <button class="primary" type="submit" id="btnBahan">+ Simpan bahan</button>
      </form>
    </section>
    <div class="list-head">
      <h2>Bahan</h2>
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
      <h2>Tim produksi — manajer + AI worker</h2>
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
    ringkasanBahan: 'Ringkasan bahan', rencanaProduksi: 'Rencana produksi',
    transkrip: 'Transkrip', ringkasan: 'Ringkasan', kutipan: 'Kutipan siap pakai',
    daftarPengolahan: 'Pengolahan per foto', template: 'Template publish',
    versiShort: 'Versi Short (9:16)', versiPanjang: 'Versi panjang (16:9)',
    langkahEditing: 'Langkah editing', produk: 'Produk desain',
    konten: 'Konten final',
    judulTeks: 'Judul teks', paletWarna: 'Palet warna',
    metaJudul: 'Judul (SEO)', metaDeskripsi: 'Deskripsi (SEO)', kataKunci: 'Kata kunci',
    captionPublikasi: 'Caption publikasi', waktuTerbaik: 'Waktu unggah terbaik',
    caption: 'Caption', hashtags: 'Hashtag', hashtag: 'Hashtag',
    qc: 'QC', catatan: 'Catatan', qcDisetujui: 'Status QC',
  }
  var HEADING_KEYS = ['judul', 'judulTeks', 'metaJudul']
  var CHIP_KEYS = ['hashtags', 'hashtag', 'kataKunci']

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
    if (r.draft) out.push('<div class="draft-label">✍ Draf AI (shadow) — perlu tinjauan manajer</div>')
    if (r.completedBy === 'human') out.push('<div class="draft-label">✓ Diselesaikan manusia</div>')
    if (r.completedBy === 'manajer') out.push('<div class="draft-label">✓ QC disetujui manajer</div>')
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

  /** Unggah berkas bahan (multipart) ke sebuah proyek. */
  function unggahBerkasBahan(proyekId, jenis, keterangan, berkasList, nomor) {
    var fd = new FormData()
    fd.append('jenis', jenis)
    fd.append('keterangan', keterangan || '')
    for (var i = 0; i < berkasList.length; i++) fd.append('bahan', berkasList[i])
    return fetch('/api/projects/' + encodeURIComponent(proyekId) + '/materials/upload', {
      method: 'POST',
      body: fd,
      credentials: 'same-origin',
    }).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (data) {
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status))
        return data
      })
    })
  }

  $('#formProyek').addEventListener('submit', function (ev) {
    ev.preventDefault()
    var berkasList = Array.prototype.slice.call($('#pBerkas').files || [])
    if (!berkasList.length) { toast('Pilih minimal satu berkas bahan untuk diunggah.'); return }
    var terlaluBesar = berkasList.filter(function (f) { return f.size > 6 * 1024 * 1024 })
    if (terlaluBesar.length) {
      toast('Berkas > 6 MB: ' + terlaluBesar.map(function (f) { return f.name }).join(', '))
      return
    }
    $('#btnInisiasi').disabled = true
    toast('Membuat proyek…')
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
        jenisBahan: $('#pJenisBahan').value,
      },
    }).then(function (d) {
      var pid = d.project.id
      toast('Mengunggah ' + berkasList.length + ' bahan…')
      return unggahBerkasBahan(pid, $('#pJenisBahan').value, $('#pKetBahan').value.trim(), berkasList)
        .then(function () {
          $('#formProyek').reset()
          pilihanJenis.length = 0; pilihanOutput.length = 0
          bangunFormInisiasi()
          muatProyek(); muatBahan()
          toast('Bahan terunggah ✓ — AI worker mulai bekerja Tahap 1-5…')
          jalankanPipeline(pid, 1)
        })
    }).catch(function (e) {
      toast('Error: ' + e.message)
    }).then(function () { $('#btnInisiasi').disabled = false })
  })

  /** Jalankan tahap 1→5 berurutan; berhenti bila menunggu keputusan manajer. */
  function jalankanPipeline(id, mulai) {
    var urutan = [1, 2, 3, 4, 5].filter(function (s) { return s >= mulai })
    var i = 0
    function lanjut() {
      if (i >= urutan.length) {
        toast('Alur produksi selesai ✓ — paket publikasi siap diunggah manajer.')
        muatProyek(); muatTasks(); muatBahan()
        return
      }
      var s = urutan[i++]
      var namaTahap = {
        1: 'Inisiasi & Bahan (kurator AI)', 2: 'Produksi (AI spesialis)',
        3: 'Pasca Produksi (editor konten)', 4: 'Review (QC)', 5: 'Publikasi (publisher)',
      }[s]
      toast('Tahap ' + s + ' — ' + namaTahap + '…')
      api('/api/projects/' + encodeURIComponent(id) + '/run-stage', { method: 'POST', body: { stage: s } })
        .then(function (d) {
          if (d.project.status === 'menunggu-tinjauan') {
            toast('QC Reviewer merekomendasikan revisi — menunggu keputusan manajer.')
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
    for (var t = 1; t <= 5; t++) {
      var kls = 'seg'
      if (t <= p.currentStage) kls += ' on'
      else if (t === p.currentStage + 1 && (p.pending > 0 || p.totalBahan > 0)) kls += ' jalan'
      html += '<div class="' + kls + '" title="Tahap ' + t + '"></div>'
    }
    return html + '</div>'
  }

  function badgeStatusProyek(p) {
    var label = { berjalan: 'berjalan', 'menunggu-tinjauan': 'menunggu tinjauan manajer', selesai: 'selesai' }[p.status] || p.status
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
        if (p.status === 'berjalan' && p.currentStage < 5 && p.totalBahan > 0 && p.pending > 0) {
          aksi.push('<button data-planjut="' + esc(p.id) + '" data-dari="' + (p.currentStage + 1) + '">▶ Jalankan tahap berikutnya</button>')
        }
        if (p.status === 'berjalan' && p.totalBahan === 0) {
          aksi.push('<button data-pbahan="1">📦 Unggah bahan dulu</button>')
        }
        if (p.status === 'menunggu-tinjauan') {
          aksi.push('<button class="primary" data-psetuju="' + esc(p.id) + '">✓ Setujui QC &amp; publikasikan</button>')
        }
        aksi.push('<button class="danger" data-phapus="' + esc(p.id) + '">Hapus</button>')
        return '<article class="card task">' +
          '<div class="badges">' + badgeStatusProyek(p) +
          '<span class="badge proj">' + esc(p.unit) + '</span>' +
          (p.jenisBahan ? '<span class="badge role">' + (IKON_BAHAN[p.jenisBahan] || '📦') + ' bahan: ' + esc(p.jenisBahan) + '</span>' : '') +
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

  function tautanBerkas(m) {
    return m.fileId
      ? ' · <a href="/api/files/' + encodeURIComponent(m.fileId) + '" target="_blank" style="color:var(--accent2)">📎 unduh berkas</a>'
      : ''
  }

  function renderBahanBaris(m) {
    return '<div class="tugas-baris"><b>' + (IKON_BAHAN[m.jenis] || '📦') + ' ' + esc(m.namaFile) + '</b>' +
      '<p class="meta" style="margin:0.15rem 0">diunggah: <b>' + esc(m.diunggahOleh || 'manajer') + '</b>' +
      (m.keterangan ? ' · ' + esc(m.keterangan) : '') + tautanBerkas(m) + '</p>' +
      '<span class="badge st-' + esc(m.status) + '">' + esc(m.status) + '</span></div>'
  }

  function muatDetailProyek(id) {
    api('/api/projects/' + encodeURIComponent(id)).then(function (d) {
      var el = document.querySelector('[data-isi="' + id + '"]')
      if (!el) return
      var html = ''
      var byTahap = {}
      ;(d.tasks || []).forEach(function (t) {
        var th = t.stage ? t.stage.tahap : 0
        ;(byTahap[th] = byTahap[th] || []).push(t)
      })
      // Tahap 1 — bahan manajer + KuratorBahan AI
      var bahan = d.materials || []
      var tugas1 = byTahap[1] || []
      html += '<div class="tahap-hasil"><div class="th"><b>Tahap 1 — Inisiasi &amp; Bahan (👤 manajer unggah → 🤖 kurasi)</b>' +
        '<span>' + bahan.length + ' bahan</span></div>' +
        (bahan.length ? bahan.map(renderBahanBaris).join('')
          : '<p class="meta">belum ada bahan — unggah di tab Bahan</p>') +
        tugas1.map(function (t) {
          return '<div class="tugas-baris"><b>' + esc(t.role) + '</b>' + renderResult(t) + '</div>'
        }).join('') + '</div>'
      // Tahap 2-5 — tugas AI berantai
      var judulTahap = {
        2: ' (🤖 AI spesialis)', 3: ' (🤖 AI)',
        4: ' (🤖 rekomendasi + 👤 keputusan)', 5: ' (🤖 AI + 👤 unggah)',
      }
      for (var tahap = 2; tahap <= 5; tahap++) {
        var tugas = byTahap[tahap] || []
        if (!tugas.length) continue
        var stat = tugas.map(function (t) {
          return '<span class="badge st-' + esc(t.status) + '">' + esc(t.status) + '</span>'
        }).join('')
        html += '<div class="tahap-hasil"><div class="th"><b>Tahap ' + tahap + ' — ' +
          esc(tugas[0].stage ? tugas[0].stage.nama : '') + (judulTahap[tahap] || '') + '</b><span>' + stat + '</span></div>' +
          tugas.map(function (t) {
            return '<div class="tugas-baris"><b>' + esc(t.role) + '</b>' + renderResult(t) + '</div>'
          }).join('') + '</div>'
      }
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

  // ── tab bahan (unggahan manajer) ──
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
    var jenis = $('#bJenis').value
    var ket = $('#bKet').value.trim()
    var berkasList = Array.prototype.slice.call($('#bBerkas').files || [])
    var terlaluBesar = berkasList.filter(function (f) { return f.size > 6 * 1024 * 1024 })
    if (terlaluBesar.length) {
      toast('Berkas > 6 MB: ' + terlaluBesar.map(function (f) { return f.name }).join(', '))
      return
    }
    if (!berkasList.length && !$('#bFile').value.trim()) {
      toast('Pilih berkas atau isi nama file bahan.')
      return
    }
    $('#btnBahan').disabled = true
    var aksi = berkasList.length
      ? unggahBerkasBahan(proyekId, jenis, ket, berkasList)
        .then(function () { toast(berkasList.length + ' bahan terunggah & tersimpan ✓') })
      : api('/api/projects/' + encodeURIComponent(proyekId) + '/materials', {
        method: 'POST',
        body: { jenis: jenis, namaFile: $('#bFile').value.trim(), keterangan: ket },
      }).then(function () { toast('Bahan terdaftar (tanpa berkas) ✓') })
    aksi.then(function () {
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
        el.innerHTML = '<div class="empty">Belum ada bahan — manajer mengunggah bahan mentah dari formulir di atas atau saat inisiasi proyek.</div>'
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
          '<p class="meta">diunggah oleh: <b>' + esc(m.diunggahOleh || 'manajer') + '</b>' +
          (m.keterangan ? ' · ' + esc(m.keterangan) : '') + '</p>' +
          '<div class="actions">' +
            (m.fileId ? '<a class="ghost" href="/api/files/' + encodeURIComponent(m.fileId) + '" target="_blank">📎 Unduh berkas</a>' : '') +
            (m.status === 'terdaftar' ? '<button class="danger" data-bhapus="' + esc(m.id) + '">Hapus</button>' : '') +
          '</div>' +
          '<div class="meta">diunggah ' + esc(fmtTime(m.createdAt)) + '</div>' +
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

      // Manajer — satu-satunya pengguna manusia
      if (d.manajer) html += kartuManusia(d.manajer.peran + ' — pengendali sistem', d.manajer.tugas)

      var perTahapAI = {}
      ;(d.workers || []).forEach(function (w) {
        ;(perTahapAI[w.tahap] = perTahapAI[w.tahap] || []).push(w)
      })
      var tahapan = d.tahapan || []

      for (var tahap = 1; tahap <= 5; tahap++) {
        var info = tahapan.find(function (t) { return t.tahap === tahap }) || { nama: '', manusia: [], ai: [] }
        var aiDaftar = perTahapAI[tahap] || []
        html += '<section class="stage-sec">' +
          '<div class="stage-bar">' +
          '<span class="stage-no">Tahap ' + tahap + '</span>' +
          '<span class="stage-nama">' + esc(info.nama) + '</span>' +
          '<span class="meta">' +
          (aiDaftar.length ? '🤖 ' + aiDaftar.length + ' AI worker' : '👤 dikerjakan manusia') +
          '</span></div>'

        if (aiDaftar.length) {
          html += '<div class="list">' + aiDaftar.map(kartuAI).join('') + '</div>'
        }
        if ((info.manusia || []).length) {
          // Tahap 1: manajer sebagai kartu peran manusia utama; tahap lain: catatan "tetap manusia"
          if (tahap === 1) {
            html += '<div class="list">' +
              (info.manusia || []).map(function (h) {
                return kartuManusia(h.peran, h.tugas)
              }).join('') + '</div>'
          } else {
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




