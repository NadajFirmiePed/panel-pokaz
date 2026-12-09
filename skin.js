/* Skórka wersji 3: przełączanie motywu kołem + ruch (wejście kart, liczniki, słupki, linie, pierścienie).
   Nie zmienia logiki ani zawartości widoków. Ruch jest nakładką: bez tego pliku wszystko jest widoczne. */
(function(){
  'use strict';
  const root = document.documentElement;
  const reduce = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
  const btnText = (btn, th) => { if(btn) btn.textContent = th === 'dark' ? '☀ Jasny' : '☾ Ciemny'; };

  /* ---------- motyw: parametr ?theme=dark|light, zapamiętanie w localStorage (klucz panelu nfp_theme) ---------- */
  function setTheme(th){
    root.dataset.theme = th;
    lsSet('nfp_theme', JSON.stringify(th));
    btnText(document.getElementById('bTheme'), th);
  }
  try {
    const pq = new URLSearchParams(location.search).get('panel');
    if(pq === 'ciemny' || pq === 'jasny') lsSet('nfp_panel', pq);
    document.body.classList.toggle('panel-ciemny', (pq || lsGet('nfp_panel')) === 'ciemny');
  } catch(e){}
  try {
    const q = new URLSearchParams(location.search).get('theme');
    if(q === 'dark' || q === 'light') setTheme(q);
  } catch(e){}

  /* ---------- koło wyrastające z przycisku motywu (nadpisuje toggleTheme z app.js) ---------- */
  window.toggleTheme = function(btn){
    btn = btn || document.getElementById('bTheme');
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => setTheme(next);
    if(!document.startViewTransition || reduce() || !btn){ apply(); return; }
    const b = btn.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    let vt;
    try { vt = document.startViewTransition(apply); } catch(e){ apply(); return; }
    vt.ready.then(() => {
      root.animate(
        {clipPath:['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)']},
        {duration:520, easing:'cubic-bezier(.65,0,.25,1)', pseudoElement:'::view-transition-new(root)'}
      );
    }).catch(() => {});
    vt.finished.catch(() => {});
  };

  /* ---------- ruch po renderze ---------- */
  const main = document.getElementById('main');
  if(!main) return;
  let lastKey = null, offT = 0, timers = [];

  const keyOf = () => {
    const h1 = main.querySelector('h1, .hello'), on = main.querySelector('.tabs .on, .fn-per .on');
    return location.hash + '|' + (h1 ? h1.textContent.trim().slice(0, 40) : '') + '|' + (on ? on.textContent.trim() : '');
  };

  const fmtLike = (orig, v) => {
    /* odtwarza format oryginału: spacje tysięcy (twarda spacja), przecinek dziesiętny, przyrostek */
    const m = orig.match(/^(\s*[-+−]?)([\d   ]+)(?:,(\d+))?(.*)$/);
    if(!m) return null;
    const dec = m[3] ? m[3].length : 0;
    const s = Math.abs(v).toFixed(dec).replace('.', ',');
    const parts = s.split(',');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return m[1] + parts.join(',') + m[4];
  };
  const parseNum = txt => {
    const m = txt.match(/^(\s*[-+−]?)([\d   ]+)(?:,(\d+))?([^\d]*)$/);
    if(!m) return null;
    if(m[4].length > 8) return null;
    const n = parseFloat(m[2].replace(/[   ]/g, '') + (m[3] ? '.' + m[3] : ''));
    if(isNaN(n)) return null;
    return /[-−]/.test(m[1]) ? -n : n;
  };

  function counters(){
    const els = main.querySelectorAll('.tile b, .nt-v, .fn-big, .fn-tot');
    els.forEach(el => {
      if(el.children.length || el.dataset.skDone === el.textContent) return;
      const orig = el.textContent, n = parseNum(orig);
      if(n == null || Math.abs(n) < 2 || fmtLike(orig, n) == null) return;
      el.dataset.skDone = orig;
      const t0 = performance.now(), dur = 380 + Math.min(180, Math.log10(Math.abs(n) + 1) * 30);
      let fin = false;
      const done = () => { if(fin) return; fin = true; el.textContent = orig; };
      const step = now => {
        if(fin || !el.isConnected) return;
        const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
        if(p >= 1){ done(); return; }
        const cur = fmtLike(orig, n < 0 ? -(Math.abs(n) * e) : n * e);
        if(cur != null) el.textContent = cur;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      timers.push(setTimeout(done, dur + 400)); /* bezpiecznik: wartość końcowa zawsze */
    });
  }

  function prepare(){
    /* kolejność kaskadowa dla elementów najwyższego poziomu */
    let i = 0;
    main.querySelectorAll('.top, .card, .tiles > .tile, .tiles > .nt, .nt-grid > .nt, .tabs, .cn, .acc, .empty').forEach(el => {
      if(el.closest('.card') && el !== el.closest('.card')) return;
      el.style.setProperty('--sk-i', Math.min(i++, 9));
    });
    main.querySelectorAll('.bars').forEach(bs => bs.querySelectorAll('.b i').forEach((el, j) => el.style.setProperty('--sk-j', Math.min(j, 24))));
    /* linie wykresów: tylko ciągłe, nie przerywane, nie własne animacje */
    main.querySelectorAll('svg path[fill="none"][stroke]').forEach(p => {
      if(p.closest('#simRoot') || p.classList.contains('dr') || p.classList.contains('arc')) return;
      if(p.hasAttribute('stroke-dasharray') || (p.getAttribute('style') || '').indexOf('dash') >= 0) return;
      p.setAttribute('pathLength', '1'); p.classList.add('sk-draw');
    });
    main.querySelectorAll('svg circle[stroke-dasharray]').forEach(c => {
      if(c.closest('#simRoot')) return;
      const r = parseFloat(c.getAttribute('r')) || 0;
      if(r > 6){ c.style.setProperty('--sk-len', (2 * Math.PI * r).toFixed(1)); c.classList.add('sk-ring'); }
    });
  }

  function run(){
    const key = keyOf();
    if(key === lastKey) return; /* to samo, odświeżone w tle: bez ponownej animacji (brak migotania) */
    lastKey = key;
    if(reduce()) return;
    timers.forEach(clearTimeout); timers = [];
    prepare();
    main.classList.remove('sk-anim');
    void main.offsetWidth;
    main.classList.add('sk-anim');
    counters();
    clearTimeout(offT);
    offT = setTimeout(() => main.classList.remove('sk-anim'), 1800);
  }

  let raf = 0;
  const mo = new MutationObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { if(main.firstElementChild) run(); });
  });
  mo.observe(main, {childList:true}); /* tylko dzieci #main: zmiany tekstu liczników nie wywołują pętli */
  if(main.firstElementChild) run();
  window.addEventListener('hashchange', () => { lastKey = null; });
})();

/* krok 1a: klik w nagłówek sektora otwiera pierwszą stronę tego sektora (na wąskim ekranie to zakładki) */
(function(){
  const nav = document.getElementById('nav'); if(!nav) return;
  nav.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('.grp'); if(!g) return;
    const a = g.parentNode.querySelector('a[data-p]'); if(a) a.click();
  });
  /* z klawiatury: Enter lub spacja na nagłówku sektora */
  nav.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const g = e.target.closest && e.target.closest('.grp'); if(!g || e.target !== g) return;
    e.preventDefault(); const a = g.parentNode.querySelector('a[data-p]'); if(a){ a.click(); const on = nav.querySelector('a.on'); if(on) on.focus({preventScroll:true}); }
  });
})();

/* ==========================================================================
   RUCH (faza A4): aurora w tle, żywa karta podsumowania, spotlight, płynący wskaźnik menu,
   liczniki z różnicą, przejścia stron, ping na wykresach, szkielety ładowania.
   Wszystko dekoracyjne (transform/opacity), treść zawsze w DOM. Tryb: localStorage nfp_anim
   = pelne | ogr | wyl, parametr adresu ?anim=, przycisk "Ruch" w górnym pasku.
   ========================================================================== */
(function(){
  'use strict';
  const root = document.documentElement, body = document.body, main = document.getElementById('main');
  if(!main) return;
  const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
  const reduceMQ = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const okMode = m => (m === 'pelne' || m === 'ogr' || m === 'wyl') ? m : null;
  let override = null;
  try { override = okMode(new URLSearchParams(location.search).get('anim')); } catch(e){}
  const mode = () => (reduceMQ && reduceMQ.matches) ? 'wyl' : (override || okMode(lsGet('nfp_anim')) || 'pelne');
  const LBL = {pelne:'Ruch: pełny', ogr:'Ruch: ogr.', wyl:'Ruch: wył.'};
  let btn = null;
  function applyMode(){ const m = mode(); root.dataset.anim = m; if(btn) btn.textContent = LBL[m]; }

  /* ---------- przycisk "Ruch" ---------- */
  const th = document.getElementById('bTheme');
  if(th && th.parentNode){
    btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'bAnim'; btn.type = 'button'; btn.title = 'Ruch interfejsu: pełny, ograniczony albo wyłączony (kolejne kliknięcia przełączają po kolei)'; btn.setAttribute('aria-live', 'polite');
    th.parentNode.insertBefore(btn, th);
    btn.addEventListener('click', () => { const cur = mode(); override = null; lsSet('nfp_anim', cur === 'pelne' ? 'ogr' : cur === 'ogr' ? 'wyl' : 'pelne'); applyMode(); });
  }
  applyMode();
  if(reduceMQ && reduceMQ.addEventListener) reduceMQ.addEventListener('change', applyMode);

  /* ---------- aurora: dryfujące plamy światła ---------- */
  const au = document.createElement('div'); au.className = 'aurora'; au.setAttribute('aria-hidden', 'true'); au.innerHTML = '<i></i><i></i><i></i><i></i>';
  body.insertBefore(au, body.firstChild);
  document.addEventListener('visibilitychange', () => root.classList.toggle('nfp-paused', document.hidden));

  /* ---------- pomocnicze: liczby ---------- */
  const fmtLike = (orig, v) => {
    const m = orig.match(/^(\s*[-+−]?)([\d   ]+)(?:,(\d+))?(.*)$/); if(!m) return null;
    const dec = m[3] ? m[3].length : 0, parts = Math.abs(v).toFixed(dec).replace('.', ',').split(',');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return m[1] + parts.join(',') + m[4];
  };
  const parseNum = txt => {
    const m = txt.match(/^(\s*[-+−]?)([\d   ]+)(?:,(\d+))?([^\d]*)$/); if(!m || m[4].length > 8) return null;
    const n = parseFloat(m[2].replace(/[   ]/g, '') + (m[3] ? '.' + m[3] : '')); if(isNaN(n)) return null;
    return /[-−]/.test(m[1]) ? -n : n;
  };
  const easeOutExpo = p => p >= 1 ? 1 : 1 - Math.pow(2, -10 * p);
  function animateNum(el, from, to, orig, dur){
    if(el._nfpT) clearTimeout(el._nfpT); el._nfpRun = (el._nfpRun || 0) + 1; const run = el._nfpRun, t0 = performance.now();
    const fin = () => { if(el._nfpRun === run){ el.textContent = orig; el._nfpRun = 0; } };
    const step = now => {
      if(el._nfpRun !== run || !el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur); if(p >= 1){ fin(); return; }
      const cur = fmtLike(orig, from + (to - from) * easeOutExpo(p)); if(cur != null) el.textContent = cur;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step); el._nfpT = setTimeout(fin, dur + 300);
  }
  const HERO = '.st-v,.fd-v,.sd-v,.mk3-v,.nt-v,.hm-kpi b,.fn-hero b', DIFF = HERO + ',.tile b,.fn-tot';
  const vals = new Map();
  function numbers(changed){
    if(mode() === 'wyl') return;
    let i = 0;
    main.querySelectorAll(DIFF).forEach(el => {
      if(el.children.length) return;
      const orig = el.textContent, n = parseNum(orig); if(n == null) return;
      const id = lastKey + '|' + (i++), prev = vals.get(id);
      if(!changed && prev != null && prev !== n && fmtLike(orig, n) != null) animateNum(el, prev, n, orig, 700);
      else if(changed && el.matches(HERO) && !el.matches('.tile b') && Math.abs(n) >= 2 && fmtLike(orig, n) != null) animateNum(el, 0, n, orig, 700);
      vals.set(id, n);
    });
  }

  /* ---------- karta podsumowania: ✦, błysk, iskry, pisanie słowo po słowie ---------- */
  const LEAD = '.hm-lead,.sd-lead,.fd-say,.mk3-sent,.st-lead';
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('nfp-live', e.isIntersecting)), {threshold:.05}) : null;
  function wordify(el){
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), nodes = []; let n;
    while((n = w.nextNode())){ if(/\S/.test(n.nodeValue) && !n.parentNode.closest('.nfp-shine,.nfp-sp')) nodes.push(n); }
    let idx = 0; const frag = [];
    nodes.forEach(t => {
      const f = document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(part => {
        if(!part) return;
        if(/^\s+$/.test(part)){ f.appendChild(document.createTextNode(part)); return; }
        const s = document.createElement('span'); s.className = 'nfp-w'; s.style.setProperty('--i', idx++); s.textContent = part; f.appendChild(s);
      });
      frag.push([t, f]);
    });
    frag.forEach(([t, f]) => t.parentNode.replaceChild(f, t));
    el.style.setProperty('--wd', Math.max(10, Math.min(30, Math.floor(1100 / Math.max(1, idx)))) + 'ms');
  }
  function leads(changed){
    main.querySelectorAll(LEAD).forEach(el => {
      if(!el.querySelector(':scope > .nfp-shine')){
        const s = document.createElement('span'); s.className = 'nfp-shine'; s.setAttribute('aria-hidden', 'true'); el.appendChild(s);
        const p = document.createElement('span'); p.className = 'nfp-sp'; p.setAttribute('aria-hidden', 'true'); p.innerHTML = '<i></i><i></i><i></i><i></i>'; el.appendChild(p);
      }
      if(io) io.observe(el); else el.classList.add('nfp-live');
      if(changed && mode() === 'pelne'){ const tgt = el.matches('.mk3-sent') ? el.querySelector('p') : el; if(tgt && !tgt.querySelector('.nfp-w')) wordify(tgt); }
    });
  }

  /* ---------- ping na ostatnim punkcie linii ---------- */
  function pings(){
    const NS = 'http://www.w3.org/2000/svg';
    main.querySelectorAll('svg').forEach(svg => {
      if(svg.querySelector('.nfp-ping') || svg.closest('#simRoot')) return;
      const p = svg.querySelector('path[stroke="var(--or)"]:not([stroke-dasharray]), path.l1, path.l3, path.sd-la, path.hm-lcur'); if(!p) return;
      const nums = (p.getAttribute('d') || '').match(/-?\d+(?:\.\d+)?/g); if(!nums || nums.length < 4) return;
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'nfp-ping'); c.setAttribute('cx', nums[nums.length - 2]); c.setAttribute('cy', nums[nums.length - 1]); c.setAttribute('r', '5'); try { c.style.stroke = getComputedStyle(p).stroke; } catch(e){}
      c.setAttribute('aria-hidden', 'true'); svg.appendChild(c);
    });
  }

  /* ---------- rozłożone opóźnienia słupków ---------- */
  function stagger(){
    main.querySelectorAll('svg').forEach(svg => svg.querySelectorAll('rect.b1,rect.b2,rect.b3').forEach((r, j) => r.style.setProperty('--sk-j', Math.min(j, 40))));
    main.querySelectorAll('.st-bs,.fn-bs').forEach(c => c.querySelectorAll('u').forEach((u, j) => u.style.setProperty('--sk-j', Math.min(j, 40))));
  }

  /* ---------- obserwator #main: dekoracje po renderze ---------- */
  const keyOf = () => {
    const h1 = main.querySelector('h1,.hello'), on = main.querySelector('.tabs .on,.fn-per .on');
    return location.hash + '|' + (h1 ? h1.textContent.trim().slice(0, 40) : '') + '|' + (on ? on.textContent.trim() : '');
  };
  let lastKey = null, raf = 0;
  function after(){
    raf = 0; if(!main.firstElementChild || main.querySelector(':scope > .nfp-skel')) return;
    const key = keyOf(), changed = key !== lastKey; lastKey = key;
    if(mode() === 'wyl'){ leads(false); return; }
    leads(changed); numbers(changed); pings(); if(changed) stagger();
  }
  new MutationObserver(() => { if(!raf) raf = requestAnimationFrame(after); }).observe(main, {childList:true});
  if(main.firstElementChild) after();

  /* ---------- skeleton przy pierwszym wejściu ---------- */
  if(!main.firstElementChild && mode() !== 'wyl'){
    main.innerHTML = '<div class="nfp-skel" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i class="wide"></i></div>';
  }

  /* ---------- spotlight pod kursorem ---------- */
  const SPOT = '.card,.tile,.st-card,.fd-card,details.sd-card,.mk3-card,.mk3-rng,.fn-hero,.hm-card,.st-tile,.fd-t,.sd-tile,.mk3-tile,.hm-kpi,.nt';
  let px = 0, py = 0, pt = null, praf = 0;
  document.addEventListener('pointermove', e => {
    if(e.pointerType === 'touch' || mode() === 'wyl') return;
    px = e.clientX; py = e.clientY; pt = e.target; if(!praf) praf = requestAnimationFrame(spot);
  }, {passive:true});
  function spot(){
    praf = 0; let el = pt && pt.closest ? pt.closest(SPOT) : null; const list = [];
    for(let d = 0; el && d < 3; d++){ list.push([el, el.getBoundingClientRect()]); el = el.parentElement ? el.parentElement.closest(SPOT) : null; }
    list.forEach(([e, r]) => { e.style.setProperty('--mx', (px - r.left) + 'px'); e.style.setProperty('--my', (py - r.top) + 'px'); });
  }

  /* ---------- płynący wskaźnik aktywnej pozycji menu ---------- */
  const aside = document.querySelector('aside'), nav = document.getElementById('nav');
  if(aside && nav){
    const ind = document.createElement('div'); ind.id = 'nfpInd'; ind.setAttribute('aria-hidden', 'true'); aside.insertBefore(ind, aside.firstChild);
    let first = true;
    const place = instant => {
      const a = nav.querySelector('a.on');
      if(!a || !aside.getClientRects().length){ ind.classList.remove('on'); body.classList.remove('has-ind'); return; }
      const ar = aside.getBoundingClientRect(), r = a.getBoundingClientRect();
      if(first || instant) ind.style.transition = 'none';
      ind.style.width = r.width + 'px'; ind.style.height = r.height + 'px';
      ind.style.transform = 'translate3d(' + (r.left - ar.left - aside.clientLeft) + 'px,' + (r.top - ar.top - aside.clientTop) + 'px,0)';
      ind.classList.add('on'); body.classList.add('has-ind');
      if(first || instant){ void ind.offsetWidth; ind.style.transition = ''; first = false; }
    };
    let nraf = 0;
    new MutationObserver(() => {
      if(nav.classList.contains('na')) nav.querySelectorAll('.sec.act a').forEach((a, i) => a.style.setProperty('--ni', i));
      cancelAnimationFrame(nraf); nraf = requestAnimationFrame(() => place(false));
    }).observe(nav, {childList:true});
    nav.addEventListener('scroll', () => place(true), {passive:true});
    window.addEventListener('resize', () => place(true));
    place(false);
    window.nfpNavNa = () => { nav.classList.add('na'); setTimeout(() => nav.classList.remove('na'), 900); };
  }

  /* ---------- przejścia między stronami (View Transitions) ---------- */
  let lastHash = location.hash, vtBusy = false;
  const origRender = window.render;
  if(typeof origRender === 'function'){
    window.render = function(a){
      const h = location.hash;
      if(h === lastHash || vtBusy || !document.startViewTransition || mode() === 'wyl'){ lastHash = h; return origRender.apply(this, arguments); }
      lastHash = h; vtBusy = true; if(window.nfpNavNa) window.nfpNavNa(); root.classList.add('vt-page');
      const done = () => { root.classList.remove('vt-page'); vtBusy = false; };
      try { document.startViewTransition(() => { origRender.call(null, a); }).finished.then(done, done); }
      catch(e){ done(); return origRender.apply(this, arguments); }
    };
  }
})();

/* ==========================================================================
   POKAZ (rozmywanie kwot): przycisk „Pokaz" rozmywa KAŻDĄ kwotę w złotych w widokach i w dymkach,
   także w nowych kafelkach, zdaniach podsumowania, podpisach wykresów i osiach (audyt systemu 2026-11-01).
   Wykrywanie po tekście („12 345 zł", „40 tys. zł"), więc działa dla każdego widoku bez list klas.
   Działa tylko przy body.pokaz; klasa .sens rozmywa się w index.html (.pokaz .sens) i niżej w skin.css.
   ========================================================================== */
(function(){
  'use strict';
  const body = document.body, main = document.getElementById('main');
  if(!main) return;
  const MONEY = /-?(?:\d{1,3}(?:[   ]\d{3})+|\d+)(?:,\d+)?[   ]*(?:tys\.|mln)?[   ]*zł/g;
  const FULL = /^\s*[+\-−▲▼►]?\s*(?:-?(?:\d{1,3}(?:[   ]\d{3})+|\d+)(?:,\d+)?[   ]*(?:tys\.|mln)?[   ]*zł)\s*$/;
  const SKIP = {SCRIPT:1, STYLE:1, TEXTAREA:1, INPUT:1, SELECT:1, OPTION:1};
  const on = () => body.classList.contains('pokaz');
  const mark = el => { if(!el.classList.contains('sens')) el.classList.add('sens'); };
  function wordRuns(root){
    /* zdania ze słowami w osobnych <span class="nfp-w">: składam tekst i zaznaczam słowa kwoty */
    const hosts = new Set();
    (root.nodeType === 1 ? [root] : []).concat(root.querySelectorAll ? [].slice.call(root.querySelectorAll('.nfp-w')) : []).forEach(w => {
      const h = w.classList && w.classList.contains('nfp-w') ? w.parentElement : null; if(h) hosts.add(h);
    });
    hosts.forEach(h => {
      const ws = [].slice.call(h.querySelectorAll(':scope > .nfp-w, :scope > * .nfp-w'));
      if(!ws.length) return;
      let txt = '', idx = [];
      ws.forEach((w, i) => { const s = txt.length; txt += w.textContent + ' '; idx.push([s, txt.length - 1, i]); });
      let m; MONEY.lastIndex = 0;
      while((m = MONEY.exec(txt))){
        const a = m.index, b = m.index + m[0].length;
        idx.forEach(r => { if(r[0] < b && r[1] > a) mark(ws[r[2]]); });
      }
    });
  }
  function scan(root){
    if(!root) return;
    if(root.nodeType === 3){ root = root.parentNode; if(!root) return; }
    if(root.nodeType !== 1 || SKIP[root.tagName]) return;
    if(root.querySelector && (root.classList.contains('nfp-w') || root.querySelector('.nfp-w'))) wordRuns(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), hits = [];
    let n;
    while((n = w.nextNode())){
      const v = n.nodeValue; if(v.indexOf('zł') < 0) continue;
      const p = n.parentElement; if(!p || SKIP[p.tagName] || p.closest('.sens, .nfp-w.sens')) continue;
      if(p.classList.contains('nfp-w') || p.closest('.nfp-w')) continue;
      MONEY.lastIndex = 0; if(!MONEY.test(v)) continue;
      hits.push(n);
    }
    hits.forEach(n => {
      const p = n.parentElement, v = n.nodeValue;
      /* cały element to kwota (kafel, komórka, etykieta osi): wystarczy klasa, bez dokładania węzłów */
      if(FULL.test(v) && p.childNodes.length === 1){ mark(p); return; }
      if(p.namespaceURI === 'http://www.w3.org/2000/svg'){ mark(p); return; }
      const f = document.createDocumentFragment(); let last = 0, m; MONEY.lastIndex = 0;
      while((m = MONEY.exec(v))){
        if(m.index > last) f.appendChild(document.createTextNode(v.slice(last, m.index)));
        const s = document.createElement('span'); s.className = 'sens'; s.textContent = m[0]; f.appendChild(s); last = m.index + m[0].length;
      }
      if(last < v.length) f.appendChild(document.createTextNode(v.slice(last)));
      p.replaceChild(f, n);
    });
  }
  window.NFPPokaz = {scan};
  let tipBox = null;
  const mo = new MutationObserver(recs => {
    if(!on()) return;
    recs.forEach(r => { r.addedNodes.forEach(a => scan(a)); if(r.type === 'characterData') scan(r.target); });
    mo.takeRecords(); /* własne zmiany (opakowanie kwot) nie wywołują kolejnego przebiegu */
  });
  let obsTip = false;
  function attach(){
    if(!attach.done){ mo.observe(main, {childList:true, subtree:true, characterData:true}); attach.done = true; }
    tipBox = tipBox || document.getElementById('nfpTip');
    if(tipBox && !obsTip){ mo.observe(tipBox, {childList:true, subtree:true}); obsTip = true; }
  }
  /* dymek powstaje leniwie: wyłapuję go w <body> */
  new MutationObserver(() => { if(!tipBox){ const t = document.getElementById('nfpTip'); if(t){ tipBox = t; attach(); } } }).observe(body, {childList:true});
  /* włączenie/wyłączenie Pokazu */
  let wasOn = on();
  new MutationObserver(() => { const now = on(); if(now && !wasOn){ scan(main); if(tipBox) scan(tipBox); mo.takeRecords(); } wasOn = now; }).observe(body, {attributes:true, attributeFilter:['class']});
  attach();
  if(on()) scan(main);
})();
