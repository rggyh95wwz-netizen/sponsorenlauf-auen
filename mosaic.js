// Foto-Mosaik: viele kleine Fotos, eingefärbt nach einem Motivbild (mosaik-motiv.png).
// Wird von wall.html und mosaik.html verwendet. Klick auf ein Mini-Foto öffnet es gross.
'use strict';

(function () {
  const TINT = 0.35;         // Standard: wie stark die Fotos eingefärbt werden (0 = gar nicht, 1 = nur Farbe)

  function createMosaic(canvas, opts) {
    const o = Object.assign({ motif: 'mosaik-motiv.png', cols: 64, onOpen: null, tint: TINT }, opts || {});
    const ctx = canvas.getContext('2d');
    const photos = new Map();          // id -> { p, img, lum, ok }
    let motif = null, cells = [], cellPhoto = [], cols = o.cols, rows = 36, cw = 10, ch = 10, raf = 0, hover = -1;

    // Motiv laden
    const m = new Image();
    m.onload = () => { motif = m; layout(); };
    m.src = o.motif;

    function lumOf(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

    function layout() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      cols = o.cols;
      rows = Math.max(8, Math.round(cols * rect.height / rect.width));
      cw = canvas.width / cols; ch = canvas.height / rows;
      if (motif) sampleMotif();
      assign();
      draw();
    }

    // Motiv auf das Raster herunterrechnen (wie object-fit: cover)
    function sampleMotif() {
      const t = document.createElement('canvas'); t.width = cols; t.height = rows;
      const tc = t.getContext('2d');
      const ra = cols / rows, mr = motif.width / motif.height;
      let sw = motif.width, sh = motif.height, sx = 0, sy = 0;
      if (mr > ra) { sw = motif.height * ra; sx = (motif.width - sw) / 2; } else { sh = motif.width / ra; sy = (motif.height - sh) / 2; }
      tc.drawImage(motif, sx, sy, sw, sh, 0, 0, cols, rows);
      const d = tc.getImageData(0, 0, cols, rows).data;
      cells = [];
      for (let i = 0; i < cols * rows; i++) {
        const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
        cells.push({ r, g, b, lum: lumOf(r, g, b) });
      }
    }

    // Jeder Zelle ein Foto mit passender Helligkeit zuordnen (Fotos wiederholen sich, wenn es wenige sind)
    function assign() {
      const list = [...photos.values()].filter((x) => x.ok);
      cellPhoto = new Array(cells.length).fill(null);
      if (!list.length || !cells.length) return;
      const byLum = list.slice().sort((a, b) => a.lum - b.lum);
      const k = Math.min(5, byLum.length);
      for (let i = 0; i < cells.length; i++) {
        const target = cells[i].lum;
        // nächstgelegene Fotos nach Helligkeit
        let lo = 0, hi = byLum.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (byLum[mid].lum < target) lo = mid + 1; else hi = mid; }
        const start = Math.max(0, Math.min(byLum.length - k, lo - Math.floor(k / 2)));
        const left = i % cols ? cellPhoto[i - 1] : null, up = i >= cols ? cellPhoto[i - cols] : null;
        let pick = null, seed = (i * 2654435761) >>> 0;
        for (let t = 0; t < k; t++) {
          const cand = byLum[start + ((seed + t) % k)];
          if (cand !== left && cand !== up) { pick = cand; break; }
        }
        cellPhoto[i] = pick || byLum[start];
      }
    }

    function drawCell(i) {
      const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, c = cells[i] || { r: 220, g: 220, b: 220 };
      const ph = cellPhoto[i];
      const x0 = Math.floor(x), y0 = Math.floor(y), w = Math.ceil(x + cw) - x0, h = Math.ceil(y + ch) - y0;
      if (ph) {
        const img = ph.img, s = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - s) / 2, sy = (img.naturalHeight - s) / 2;
        const ar = w / h; let sw = s, sh = s;
        if (ar > 1) sh = s / ar; else sw = s * ar;
        ctx.drawImage(img, sx + (s - sw) / 2, sy + (s - sh) / 2, sw, sh, x0, y0, w, h);
        ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${o.tint})`;
      } else {
        ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
      }
      ctx.fillRect(x0, y0, w, h);
      if (i === hover && ph && o.onOpen) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, cw / 8);
        ctx.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
      }
    }

    function draw() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < cells.length; i++) drawCell(i);
      });
    }

    let redrawTimer = 0;
    function scheduleRedraw() { clearTimeout(redrawTimer); redrawTimer = setTimeout(() => { assign(); draw(); }, 250); }

    function setPhotos(list) {
      const now = Date.now();
      const keep = new Set(list.map((p) => p.id));
      for (const id of photos.keys()) if (!keep.has(id)) photos.delete(id);
      list.forEach((p) => {
        const ex = photos.get(p.id);
        if (ex) { ex.p = p; if (now - ex.ts > 40 * 60000) { ex.img.src = p.url; ex.ts = now; } return; }
        const rec = { p, img: new Image(), lum: 128, ok: false, ts: now };
        rec.img.crossOrigin = 'anonymous';
        rec.img.onload = () => {
          // durchschnittliche Helligkeit des Fotos bestimmen (für die Zuordnung)
          try {
            const t = document.createElement('canvas'); t.width = t.height = 8;
            const tc = t.getContext('2d'); tc.drawImage(rec.img, 0, 0, 8, 8);
            const d = tc.getImageData(0, 0, 8, 8).data; let sum = 0;
            for (let j = 0; j < d.length; j += 4) sum += lumOf(d[j], d[j + 1], d[j + 2]);
            rec.lum = sum / 64;
          } catch (e) { rec.lum = 128; }
          rec.ok = true; scheduleRedraw();
        };
        rec.img.onerror = () => {
          // Ohne CORS nochmals laden: Mosaik geht trotzdem, nur ohne Helligkeits-Zuordnung
          if (rec.img.crossOrigin) { rec.img.crossOrigin = null; rec.img.removeAttribute('crossorigin'); rec.img.src = p.url; }
        };
        rec.img.src = p.url;
        photos.set(p.id, rec);
      });
      if (!list.length) { assign(); draw(); }
    }

    function cellAt(ev) {
      const r = canvas.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width * cols, y = (ev.clientY - r.top) / r.height * rows;
      if (x < 0 || y < 0 || x >= cols || y >= rows) return -1;
      return Math.floor(y) * cols + Math.floor(x);
    }
    canvas.addEventListener('click', (ev) => {
      const i = cellAt(ev); const ph = i >= 0 ? cellPhoto[i] : null;
      if (ph && o.onOpen) o.onOpen(ph.p);
    });
    canvas.addEventListener('mousemove', (ev) => {
      const i = cellAt(ev);
      if (i === hover) return;
      const old = hover; hover = i;
      canvas.style.cursor = o.onOpen && i >= 0 && cellPhoto[i] ? 'zoom-in' : 'default';
      if (old >= 0) drawCell(old);
      if (i >= 0) drawCell(i);
    });
    canvas.addEventListener('mouseleave', () => { const old = hover; hover = -1; if (old >= 0) drawCell(old); });
    window.addEventListener('resize', () => { clearTimeout(redrawTimer); redrawTimer = setTimeout(layout, 200); });

    return { setPhotos, layout, count: () => [...photos.values()].filter((x) => x.ok).length };
  }

  // Grosse Ansicht eines Fotos (Lightbox), mit Wischen/Pfeiltasten zum nächsten Foto
  function createLightbox() {
    const box = document.createElement('div');
    box.className = 'lb hidden';
    box.innerHTML = '<button class="lb-x" type="button" aria-label="Schliessen">×</button>' +
      '<button class="lb-nav lb-prev" type="button" aria-label="Vorheriges Foto">‹</button>' +
      '<figure><img alt="Foto einer Läuferin oder eines Läufers"><figcaption></figcaption></figure>' +
      '<button class="lb-nav lb-next" type="button" aria-label="Nächstes Foto">›</button>';
    document.body.appendChild(box);
    const st = document.createElement('style');
    st.textContent = '.lb{position:fixed;inset:0;z-index:50;background:rgba(2,6,23,.88);display:flex;align-items:center;justify-content:center;gap:2vmin;padding:4vmin}' +
      '.lb.hidden{display:none}.lb figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px;max-width:80vw;max-height:88vh}' +
      '.lb img{max-width:80vw;max-height:78vh;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:lbin .35s ease-out}' +
      '@keyframes lbin{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}' +
      '.lb figcaption{color:#F8FAFC;font:600 clamp(16px,2.2vmin,26px) -apple-system,Segoe UI,Roboto,sans-serif}' +
      '.lb button{border:none;background:rgba(30,41,59,.85);color:#fff;cursor:pointer;font:700 34px/1 -apple-system,Segoe UI,sans-serif}' +
      '.lb-x{position:absolute;top:2vmin;right:2vmin;width:56px;height:56px;border-radius:50%}' +
      '.lb-nav{width:64px;height:64px;border-radius:50%;flex:0 0 auto}';
    document.head.appendChild(st);
    const img = box.querySelector('img'), cap = box.querySelector('figcaption');
    let list = [], idx = 0, timer = 0;
    function show(i) {
      if (!list.length) return;
      idx = (i + list.length) % list.length;
      const p = list[idx];
      img.src = p.url;
      const t = new Date(p.at).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
      cap.textContent = (p.klasse ? 'Klasse ' + p.klasse + ' · ' : '') + (p.device ? p.device + ' · ' : '') + t + '  ·  Foto ' + (idx + 1) + ' von ' + list.length;
      clearTimeout(timer); timer = setTimeout(close, 20000);   // schliesst sich nach 20 s von selbst
    }
    function open(p, all) { list = all && all.length ? all : [p]; box.classList.remove('hidden'); show(Math.max(0, list.findIndex((x) => x.id === p.id))); }
    function close() { clearTimeout(timer); box.classList.add('hidden'); }
    box.querySelector('.lb-x').addEventListener('click', close);
    box.querySelector('.lb-prev').addEventListener('click', (e) => { e.stopPropagation(); show(idx - 1); });
    box.querySelector('.lb-next').addEventListener('click', (e) => { e.stopPropagation(); show(idx + 1); });
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', (e) => {
      if (box.classList.contains('hidden')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
    let sx = null;
    box.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); sx = null; });
    return { open, close };
  }

  window.createMosaic = createMosaic;
  window.createLightbox = createLightbox;
})();
