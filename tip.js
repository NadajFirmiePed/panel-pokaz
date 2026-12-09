/* Wspólny dymek wykresów panelu (V3). Obiekt: window.NFPTip.
   Dane w atrybucie data-tip (JSON): {h: nagłówek, rows: [{c: kolor, l: nazwa, v: kwota, d?: różnica, dt?: 'up'|'dn', p?: 1 (poprzedni okres)}], n: notka,
   g?: {x, y1, y2, d: [[cy, kolor]]} (prowadnica i kropki w układzie viewBox SVG)}.
   Zgodność: zwykłe title="..." i <title> w SVG są przechwytywane i pokazywane w tym samym dymku. */
(function(){
  if(window.NFPTip) return;
  const DN = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
  const MG = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const MN = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  const D = s => { s = String(s).slice(0, 10); if(s.length === 7) s += '-01'; return new Date(s + 'T12:00:00'); };
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const T = window.NFPTip = {};
  /* ---- etykiety dat (jedno źródło dla wszystkich wykresów) ---- */
  T.day = s => { const d = D(s); return DN[d.getDay()] + ', ' + d.getDate() + ' ' + MG[d.getMonth()] + ' ' + d.getFullYear(); };
  T.dm = s => { const d = D(s); return d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0'); };
  T.week = (a, b) => 'tydzień ' + T.dm(a) + ' do ' + T.dm(b) + ' ' + D(b).getFullYear();
  T.month = s => { const d = D(s); return MN[d.getMonth()] + ' ' + d.getFullYear(); };
  T.quarter = s => { const d = D(s); return (Math.floor(d.getMonth() / 3) + 1) + '. kwartał ' + d.getFullYear(); };
  /* rodzaj kroku: 'd' dzień, 'w' tydzień, 'm' miesiąc, 'q' kwartał; a, b = granice */
  T.span = (kind, a, b) => kind === 'd' ? T.day(a) : kind === 'w' ? T.week(a, b || a) : kind === 'm' ? T.month(a) : kind === 'q' ? T.quarter(a) : T.day(a);
  /* odgadnięcie rodzaju po granicach (gdy wykres nie podaje go wprost) */
  T.kindOf = (a, b) => { if(!b || a === b) return 'd'; const n = Math.round((D(b) - D(a)) / 864e5) + 1; return n <= 8 ? 'w' : n <= 32 ? 'm' : 'q'; };
  /* różnica z kolorem oceny; hg = czy więcej znaczy lepiej */
  T.diff = (cur, prev, fmt, hg) => {
    if(cur == null || prev == null || isNaN(cur) || isNaN(prev)) return {};
    const x = cur - prev; if(Math.abs(x) < 1e-9) return {d: 'bez zmian'};
    const good = hg === false ? x < 0 : x > 0;
    return {d: (x > 0 ? '+' : '-') + fmt(Math.abs(x)), dt: good ? 'up' : 'dn'};
  };
  T.attr = o => ' data-tip="' + e(JSON.stringify(o)) + '"';
  T.zl = v => (v == null || isNaN(v)) ? '–' : (typeof zl === 'function' ? zl(v) : String(Math.round(v)) + ' zł');

  /* ---- karta dymku ---- */
  let box = null, cur = null, mark = null, mx = 0, my = 0, touchT = 0;
  const ensure = () => {
    if(box) return box;
    box = document.createElement('div'); box.id = 'nfpTip'; box.setAttribute('role', 'tooltip'); document.body.appendChild(box); return box;
  };
  const parse = el => {
    const raw = el.getAttribute('data-tip'); if(!raw) return null;
    try { const o = JSON.parse(raw); return o && typeof o === 'object' ? o : {n: String(o)}; } catch(_){ return {n: raw}; }
  };
  const fromText = t => {
    t = String(t).trim(); const ls = t.split('\n').map(x => x.trim()).filter(Boolean);
    if(ls.length > 1) return {h: ls[0], n: ls.slice(1).join('\n')};
    const m = /^(.{1,64}?): (.+)$/.exec(t); if(m && /\d/.test(m[2]) && m[2].length < 90) return {h: m[1], rows: [{l: '', v: m[2]}]};
    return {n: t};
  };
  const html = o => {
    let s = '';
    if(o.h) s += '<div class="tp-h">' + e(o.h) + '</div>';
    const any = !!(o.rows && o.rows.some(r => r.c));
    if(o.rows && o.rows.length) s += '<div class="tp-rs">' + o.rows.map(r => '<div class="tp-r' + (r.p ? ' tp-p' : '') + '">' + (r.c ? '<i style="' + (r.p ? 'border-top:2px dashed ' : 'background:') + e(r.c) + '"></i>' : (any ? '<i class="tp-no"></i>' : '')) + (() => { const k = r.p && r.l ? r.l.indexOf(', ') : -1; return r.l ? '<span class="tp-l">' + e(k > 0 ? r.l.slice(0, k) : r.l) + (k > 0 ? '<small>' + e(r.l.slice(k + 2)) + '</small>' : '') + '</span>' : '<span class="tp-l"></span>'; })() + '<b class="tp-v">' + e(r.v) + '</b>' + (r.d ? '<em class="tp-d ' + (r.dt || '') + '">' + e(r.d) + '</em>' : '') + '</div>').join('') + '</div>';
    if(o.n) s += '<div class="tp-n">' + String(o.n).split(/\n/).map(x => '<span class="tp-s">' + e(x) + '</span>').join('') + '</div>';
    return s;
  };
  const place = () => {
    if(!box || !box.classList.contains('on')) return;
    const w = box.offsetWidth, h = box.offsetHeight, vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    let x = mx + 16, y = my + 16;
    if(x + w > vw - 8) x = mx - 16 - w;
    if(x < 8) x = Math.max(8, Math.min(vw - w - 8, mx - w / 2));
    if(y + h > vh - 8) y = my - 16 - h;
    if(y < 8) y = Math.max(8, vh - h - 8);
    box.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  };
  const unmark = () => { if(mark){ mark.remove(); mark = null; } };
  const drawMark = (el, g) => {
    unmark(); const svg = el.ownerSVGElement || (el.closest && el.closest('svg')); if(!svg || !g || g.x == null) return;
    const ns = 'http://www.w3.org/2000/svg', k = document.createElementNS(ns, 'g'); k.setAttribute('class', 'nfp-mark'); k.setAttribute('pointer-events', 'none');
    if(g.y1 != null){ const l = document.createElementNS(ns, 'line'); l.setAttribute('x1', g.x); l.setAttribute('x2', g.x); l.setAttribute('y1', g.y1); l.setAttribute('y2', g.y2); k.appendChild(l); }
    (g.d || []).forEach(p => { const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', g.x); c.setAttribute('cy', p[0]); c.setAttribute('r', 6); c.setAttribute('fill', p[1] || 'var(--or)'); k.appendChild(c); });
    svg.appendChild(k); mark = k;
  };
  const show = (el, o) => {
    ensure(); cur = el; box.innerHTML = html(o); box.classList.add('on'); place();
    if(o.g) drawMark(el, o.g); else unmark();
  };
  const hide = () => { cur = null; unmark(); if(box) box.classList.remove('on'); };
  T.show = (x, y, o) => { mx = x; my = y; show(null, o); };
  T.hide = hide;

  /* ---- znajdowanie elementu z dymkiem (także przechwycenie title) ---- */
  const grab = el => {
    if(el.hasAttribute('data-tip')) return el;
    let t = null;
    const own = el.namespaceURI === 'http://www.w3.org/2000/svg' ? Array.prototype.find.call(el.children, c => c.localName === 'title') : null;
    if(own){ t = own.textContent; own.remove(); }
    else if(el.hasAttribute && el.hasAttribute('title') && el.getAttribute('title').trim()){ t = el.getAttribute('title'); el.removeAttribute('title'); if(!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', t); }
    if(t == null) return null;
    el.setAttribute('data-tip', JSON.stringify(fromText(t)));
    return el;
  };
  const find = n => {
    for(let i = 0; n && n.nodeType === 1 && n !== document.body && i < 8; i++, n = n.parentNode){
      const f = grab(n); if(f) return f;
    }
    return null;
  };
  const onMove = ev => {
    if(ev.pointerType === 'touch') return;
    mx = ev.clientX; my = ev.clientY;
    const el = find(ev.target);
    if(!el){ if(cur !== null || (box && box.classList.contains('on'))) hide(); return; }
    if(el === cur){ place(); return; }
    const o = parse(el); if(!o){ hide(); return; }
    show(el, o);
  };
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('pointerover', onMove, true);
  document.addEventListener('pointerleave', hide, true);
  document.addEventListener('mouseleave', hide);
  document.addEventListener('pointerdown', ev => {
    if(ev.pointerType !== 'touch'){ return; }
    mx = ev.clientX; my = ev.clientY; clearTimeout(touchT);
    const el = find(ev.target), o = el && parse(el);
    if(!o){ hide(); return; }
    show(el, o); touchT = setTimeout(hide, 3500);
  }, true);
  document.addEventListener('scroll', () => { if(cur) hide(); }, true);
  document.addEventListener('keydown', ev => { if(ev.key === 'Escape') hide(); });
  document.addEventListener('focusin', ev => {
    const el = find(ev.target); if(!el || el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
    const o = parse(el); if(!o) return; const r = el.getBoundingClientRect(); mx = r.left + r.width / 2; my = r.top; show(el, o);
  });
  document.addEventListener('focusout', hide);
  /* wiersze/komórki, które nie mają wspólnego rodzica z title (np. po przebudowie DOM) */
  new MutationObserver(() => { if(cur && !cur.isConnected) hide(); }).observe(document.body, {childList: true, subtree: true});

})();
