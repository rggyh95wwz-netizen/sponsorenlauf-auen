// Gemeinsames Menü für alle Bildschirme (Rundenzähler, Motivationswand, Foto-Mosaik).
// Geschützt mit dem Admin-Code; nach dem Entsperren bleibt das Menü 30 Minuten in diesem Tab offen.
'use strict';

(function () {
  const FN_URL  = 'https://soofmsmdcmgqdkehiigc.supabase.co/functions/v1/lap';
  const API_KEY = 'sb_publishable_FasBN-zjBdJjY346hEGI3A_Mz2rY8iz';
  const UNLOCK_MS = 30 * 60000;
  const SS_KEY = 'rz.admin.v1';
  const SCREENS = [
    { href: 'index.html',  title: 'Rundenzähler',     sub: 'iPad-Posten: Runden mit oder ohne Foto' },
    { href: 'wall.html',   title: 'Motivationswand',  sub: 'Gesamtstand, Ranglisten, Collage und Mosaik' },
    { href: 'mosaik.html', title: 'Foto-Mosaik',      sub: 'Alle Fotos ergeben zusammen den Clown' },
  ];

  function eventCode() {
    try {
      const w = localStorage.getItem('rz.wall.code.v1');
      if (w) return w;
      const c = JSON.parse(localStorage.getItem('rz.cfg.v1') || 'null');
      return c && c.secret ? c.secret : null;
    } catch (e) { return null; }
  }
  function session() {
    try { const s = JSON.parse(sessionStorage.getItem(SS_KEY) || 'null'); return s && s.until > Date.now() ? s : null; } catch (e) { return null; }
  }
  async function api(payload) {
    const r = await fetch(FN_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'apikey': API_KEY }, body: JSON.stringify(payload) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error(j.error || r.status); e.status = r.status; throw e; }
    return j;
  }

  const css = `
  .nv-btn{position:fixed;left:14px;bottom:14px;z-index:40;display:flex;align-items:center;gap:8px;min-height:40px;padding:0 14px;border-radius:999px;
    border:1px solid rgba(148,163,184,.5);background:rgba(15,23,42,.72);color:#F8FAFC;font:700 14px -apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;
    -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  .nv-ov{position:fixed;inset:0;z-index:60;background:rgba(2,6,23,.6);display:flex;align-items:center;justify-content:center;padding:24px}
  .nv-ov.hidden,.nv-hidden{display:none!important}
  .nv-pn{width:min(560px,100%);max-height:100%;overflow:auto;background:#fff;color:#111827;border-radius:24px;padding:26px;display:flex;flex-direction:column;gap:14px;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.4)}
  .nv-pn h2{margin:0;font-size:24px}.nv-pn p{margin:0;color:#4B5563;font-size:15px;line-height:1.4}
  .nv-pn label{display:flex;flex-direction:column;gap:6px;font-weight:600;font-size:15px}
  .nv-pn input,.nv-pn textarea{font:inherit;font-size:18px;padding:12px 14px;border-radius:12px;border:1px solid #D1D5DB;color:#111827}
  .nv-row{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end}
  .nv-b{min-height:46px;padding:0 18px;border-radius:12px;border:1px solid #D1D5DB;background:#fff;font-weight:700;font-size:16px;font-family:inherit;cursor:pointer;color:#111827}
  .nv-b.pri{background:#1D4ED8;border-color:#1D4ED8;color:#fff}
  .nv-list{display:flex;flex-direction:column;gap:10px}
  .nv-it{display:flex;flex-direction:column;gap:2px;padding:14px 16px;border-radius:14px;border:2px solid #E5E7EB;text-decoration:none;color:#111827}
  .nv-it b{font-size:18px}.nv-it span{font-size:14px;color:#4B5563}
  .nv-it.cur{border-color:#1D4ED8;background:#EFF6FF}
  .nv-err{color:#B91C1C!important;font-weight:600}
  .nv-ok{color:#15803D!important;font-weight:600}`;

  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  function init(opts) {
    const o = Object.assign({ button: true, onClassesSaved: null }, opts || {});
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const here = (location.pathname.split('/').pop() || 'index.html');

    const ov = el(`<div class="nv-ov hidden" role="dialog" aria-modal="true" aria-label="Menü"><div class="nv-pn">
      <div id="nvLock">
        <h2>Menü</h2>
        <p>Zum Wechseln zwischen den Bildschirmen den Admin-Code eingeben.</p>
        <form id="nvForm" style="display:flex;flex-direction:column;gap:12px;margin-top:12px" autocomplete="off">
          <label>Admin-Code<input id="nvCode" placeholder="ADMIN-XXXX-XXXX" autocapitalize="characters" spellcheck="false"></label>
          <p id="nvErr" class="nv-err nv-hidden"></p>
          <div class="nv-row"><button type="button" class="nv-b" data-close>Abbrechen</button><button type="submit" class="nv-b pri">Entsperren</button></div>
        </form>
      </div>
      <div id="nvMenu" class="nv-hidden" style="display:flex;flex-direction:column;gap:14px">
        <h2>Bildschirm wählen</h2>
        <div class="nv-list" id="nvList"></div>
        <label>Vorschläge für «Wer läuft?» (Klassen, mit Komma getrennt)<textarea id="nvClasses" rows="2" placeholder="1a, 1b, 2a, 2b"></textarea></label>
        <p id="nvMsg" class="nv-hidden"></p>
        <div class="nv-row">
          <button type="button" class="nv-b" id="nvLogout">Admin abmelden</button>
          <button type="button" class="nv-b" id="nvSave">Vorschläge speichern</button>
          <button type="button" class="nv-b pri" data-close>Schliessen</button>
        </div>
      </div>
    </div></div>`);
    document.body.appendChild(ov);
    const $ = (id) => ov.querySelector('#' + id);

    SCREENS.forEach((s) => {
      const a = el(`<a class="nv-it" href="${s.href}"><b></b><span></span></a>`);
      a.querySelector('b').textContent = s.title + (s.href === here ? ' (aktuell)' : '');
      a.querySelector('span').textContent = s.sub;
      if (s.href === here) a.classList.add('cur');
      $('nvList').appendChild(a);
    });

    async function showMenu() {
      $('nvLock').classList.add('nv-hidden'); $('nvMenu').classList.remove('nv-hidden');
      $('nvMsg').classList.add('nv-hidden');
      try {
        const j = await api({ action: 'state', secret: eventCode() });
        $('nvClasses').value = ((j.state && j.state.classes) || []).join(', ');
      } catch (e) {}
    }
    function open() {
      ov.classList.remove('hidden');
      if (session()) { showMenu(); return; }
      $('nvMenu').classList.add('nv-hidden'); $('nvLock').classList.remove('nv-hidden');
      $('nvErr').classList.add('nv-hidden'); $('nvCode').value = '';
      setTimeout(() => $('nvCode').focus(), 50);
    }
    function close() { ov.classList.add('hidden'); }
    ov.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    ov.addEventListener('click', (e) => { if (e.target === ov) close(); });

    $('nvForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const admin = $('nvCode').value.trim().toUpperCase();
      const code = eventCode();
      const err = $('nvErr');
      if (!code) { err.textContent = 'Dieses Gerät ist noch nicht eingerichtet (Anlass-Code fehlt).'; err.classList.remove('nv-hidden'); return; }
      try {
        await api({ action: 'admin_check', secret: code, admin });
        sessionStorage.setItem(SS_KEY, JSON.stringify({ admin, until: Date.now() + UNLOCK_MS }));
        showMenu();
      } catch (ex) {
        err.textContent = ex.status === 403 ? 'Falscher Admin-Code.' : 'Keine Verbindung zum Server.';
        err.classList.remove('nv-hidden');
      }
    });
    $('nvLogout').addEventListener('click', () => { sessionStorage.removeItem(SS_KEY); close(); });
    $('nvSave').addEventListener('click', async () => {
      const s = session(); const msg = $('nvMsg');
      if (!s) { open(); return; }
      const classes = $('nvClasses').value.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
      try {
        const j = await api({ action: 'set_classes', secret: eventCode(), admin: s.admin, classes });
        msg.textContent = 'Gespeichert: ' + (j.state.classes.join(', ') || '(keine Klassen)');
        msg.className = 'nv-ok';
        if (o.onClassesSaved) o.onClassesSaved(j.state);
      } catch (ex) {
        msg.textContent = ex.status === 403 ? 'Admin-Code abgelaufen – bitte neu entsperren.' : 'Speichern nicht möglich.';
        msg.className = 'nv-err';
      }
    });

    if (o.button) {
      const b = el('<button class="nv-btn" type="button" aria-label="Menü öffnen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>Menü</button>');
      b.addEventListener('click', open);
      document.body.appendChild(b);
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ov.classList.contains('hidden')) close(); });
    return { open, close };
  }

  window.initNav = init;
})();
