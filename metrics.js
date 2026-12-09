'use strict';
/* =====================================================================================
   NFPM: wspólna biblioteka wskaźników panelu (wersja 3). Wszystkie raporty biorą liczby STĄD,
   dzięki czemu „Dashboard główny", Finanse, Sprzedaż i raporty pokazują te same wartości.

   DEFINICJE (obowiązują wszędzie)
   - SKUTECZNOŚĆ ROZMÓW SPRZEDAŻOWYCH = nowi klienci (podpisane umowy z rozmów) / ODBYTE rozmowy sprzedażowe
     w tym samym okresie, w procentach. Mianownik to rozmowy, które się odbyły (nie umówione).
   - PRZYCHODZENIE NA ROZMOWY = odbyte / umówione. Liczone tylko z dni ZAKOŃCZONYCH (bez dzisiaj),
     bo dzisiejsze rozmowy jeszcze trwają i zaniżałyby wynik.
   - (ZMIANA: procent ZAWSZE gdy odbyte > 0; próg minTrials daje tylko c.small + dopisek „mała próba"; stary opis poniżej nieaktualny) procent pokazujemy tylko, gdy w okresie odbyło się co najmniej `minTrials` rozmów
     (domyślnie 20; nadpisanie: CFG.minTrials albo localStorage nfp_cfg.minTrials). Poniżej progu pokazujemy
     „n z m" (np. „2 z 9"), podpis „za mało rozmów w tym okresie na procent" i odniesienie „w tym miesiącu: X%".
   - Bez danych funkcje zwracają null albo pola null. Nigdy zera udające dane.

   ŹRÓDŁO LICZB: buildSeries() i fnSum()/fnRange() z finanse.js (te same co „Kasa wg okresów"/„Finanse"),
   cel miesiąca: hmGoalCalc() z home.js.

   API
   NFPM.periods()            lista okresów: {id, fn, name, from, to, pf, pt, prevName, one, label}
                             id: dzis, wczoraj, tydzien (od poniedziałku), miesiac, pmiesiac, kwartal, rok
   NFPM.period(id)           jeden okres (przyjmuje też klucze finanse.js: tydz, mies, pmies, kw)
   NFPM.totals(id)           {any, wplacone, zafakturowane, zakontraktowane, koszty, reklamy, zysk, zgloszenia,
                              zgloszeniaReklamy, umowione, odbyte, klienci, prev: {...}|null}; bez danych any=false, pola null
   NFPM.conv(id)             skuteczność rozmów: {pct, num, den, ok, min, label, main, sub, ref, att} lub null
   NFPM.attendance(id)       przychodzenie na rozmowy: {pct, num, den, ok, label} lub null
   NFPM.fmtConv(c, opts)     gotowy HTML (opts.text=true: zwykły tekst; opts.short=true: sam „24%" albo „2 z 9")
   NFPM.goal()               cel miesiąca i realizacja na dziś (sprzedaż = zakontraktowane, oraz wpłacone) lub null
   NFPM.goalShare(id)        {pct, goal, value} jaki procent celu miesiąca stanowi wynik okresu (zakontraktowane)
   NFPM.delta(cur, prev, o)  strzałka = kierunek, kolor = ocena; o: {higherGood, money, pp, key, small, fmt}
                             zwraca obiekt z .html (obiekt zamienia się też w tekst HTML w szablonach)
   NFPM.minTrials()          obowiązujący próg liczby rozmów
   NFPM.today()              „dziś" panelu (w demo data z danych przykładowych)
   ===================================================================================== */
(function(){
  const ID = {dzis:'dzis', wczoraj:'wczoraj', tydzien:'tydz', ptydzien:'ptydz', miesiac:'mies', pmiesiac:'pmies', kwartal:'kw', rok:'rok'};
  const REV = {}; Object.keys(ID).forEach(k => REV[ID[k]] = k);
  const NAME = {dzis:'Dziś', wczoraj:'Wczoraj', tydzien:'Ten tydzień', ptydzien:'Poprzedni tydzień', miesiac:'Ten miesiąc', pmiesiac:'Poprzedni miesiąc', kwartal:'Ten kwartał', rok:'Ten rok'};
  const PREVN = {dzis:'wczoraj', wczoraj:'przedwczoraj', tydzien:'tydzień temu', ptydzien:'tydzień wcześniej', miesiac:'miesiąc temu', pmiesiac:'miesiąc wcześniej', kwartal:'kwartał temu', rok:'rok temu'};
  const nid = id => ID[id] ? id : REV[id] ? REV[id] : null;

  /* zakres własny (daty ustawiane ręcznie w Dashboardzie): okres o kluczu 'custom', porównanie = poprzedni równy odcinek */
  let CUSTOM = null;
  function setCustom(from, to){
    if(!from || !to || from > to){ CUSTOM = null; return null; }
    const len = Math.round((fnD(to) - fnD(from)) / 864e5) + 1;
    const pt = fnAdd(from, -1), pf = fnAdd(pt, -(len - 1));
    CUSTOM = {from, to, pf, pt};
    return CUSTOM;
  }

  /* ---- serie (z pamięcią podręczną na jedno wczytanie danych) ---- */
  let cache = {d: null, s: null, v: null};
  function ser(){
    if(!D) return null;
    const ck = VATM + '|' + (CFG.realizacja || 0) + '|' + CFG.prowSprz + '|' + CFG.prowSetter; if(cache.d !== D || !cache.s || cache.v !== ck){ try { cache = {d: D, s: buildSeries(), v: ck}; } catch(e){ console.error(e); return null; } }
    return cache.s;
  }
  const today = () => fnToday();
  const R0 = v => v == null ? null : Math.round(v);

  function minTrials(){
    let v = null;
    try { v = nn(CFG && CFG.minTrials); } catch(e){}
    if(v == null){ try { v = nn((store.get('cfg', {}) || {}).minTrials); } catch(e){} }
    if(v == null){ try { v = nn(D && D.ustawienia && D.ustawienia.minTrials); } catch(e){} }
    return v != null && v > 0 ? Math.round(v) : 20;
  }

  /* ---- okresy ---- */
  function period(id){
    if(id === 'custom'){
      const S = ser(); if(!S || !CUSTOM) return null;
      const one = CUSTOM.from === CUSTOM.to;
      return {id: 'custom', fn: 'custom', name: 'Wybrany zakres', from: CUSTOM.from, to: CUSTOM.to, pf: CUSTOM.pf, pt: CUSTOM.pt,
        prevName: 'poprzedni taki sam okres', one, label: one ? fnFmt(CUSTOM.from) : fnFmt(CUSTOM.from) + ' do ' + fnFmt(CUSTOM.to)};
    }
    const k = nid(id); if(!k) return null;
    const S = ser(); if(!S) return null;
    const r = fnRange(ID[k], S), one = r.from === r.to;
    return {id: k, fn: ID[k], name: NAME[k], from: r.from, to: r.to, pf: r.pf, pt: r.pt, prevName: PREVN[k], one,
      label: one ? fnFmt(r.from) : fnFmt(r.from) + ' do ' + fnFmt(r.to)};
  }
  function periods(){ return Object.keys(ID).map(period).filter(Boolean); }

  /* ---- sumy ---- */
  function pack(c){
    if(!c || !c.any) return {any: false, hist: false, wplacone: null, zafakturowane: null, zakontraktowane: null, koszty: null, reklamy: null, zysk: null,
      zgloszenia: null, zgloszeniaReklamy: null, umowione: null, odbyte: null, klienci: null};
    const s = c.s;
    return {any: true, hist: !!c.hist, wplacone: s.wplacone, zafakturowane: s.zafakturowane, zakontraktowane: s.zakontraktowane, koszty: s.koszty, reklamy: s.reklamy, zysk: s.zysk,
      zgloszenia: R0(s.leady), zgloszeniaReklamy: R0(s.leadyReklamy), umowione: R0(s.zapisy), odbyte: R0(s.rozmowy), klienci: R0(s.klienci)};
  }
  /* Bez trybu demo: pole bez źródła w danych (pusta baza Notion, brak Mety) to null, nie zero. */
  function gate(t, S){
    if(!t.any || S.demo) return t;
    let src = {};
    try {
      const L = leads().length > 0, ml = metaLeadRows().length > 0;
      src = {fakt: fInv().length > 0, szanse: R('szanse').length > 0, kosz: R('koszty').length > 0 || ml, meta: ml, leady: L || ml, rozm: L && hasCallData(), klienci: R('szanse').length > 0 || L};
    } catch(e){ return t; }
    const cut = (k, ok) => { if(!ok) t[k] = null; };
    cut('wplacone', src.fakt); cut('zafakturowane', src.fakt); cut('zakontraktowane', src.szanse); cut('koszty', src.kosz); cut('reklamy', src.meta);
    cut('zgloszenia', src.leady); cut('zgloszeniaReklamy', src.meta); cut('umowione', src.rozm); cut('odbyte', src.rozm); cut('klienci', src.klienci);
    if(t.wplacone == null || t.koszty == null) t.zysk = null;
    const keys = ['wplacone', 'zafakturowane', 'zakontraktowane', 'koszty', 'reklamy', 'zgloszenia', 'umowione', 'odbyte', 'klienci'];
    if(!keys.some(k => t[k] != null && Math.abs(t[k]) > 1e-9)) return pack(null);
    return t;
  }
  /* Wartość umowy z rozmów: w demo jest podział zakontraktowanych na rozmowy / powroty (panel ma jeden produkt); średnia = z rozmów / nowi klienci.
     Bez demo podziału nie ma, więc średnia = zakontraktowane / nowi klienci (avgSplit=false). Jedno miejsce źródłowe: sdPack w dash-sales.js też je wywołuje. */
  function dealOf(s, demo, t){
    const R1 = v => v == null ? null : Math.round(v * 100) / 100;
    const o = {zakRozmowy: null, zakMikro: null, zakPowrot: null, mikroSzt: null, avgDeal: null, avgSplit: !!demo};
    if(demo){ o.zakRozmowy = R1(s.zakontraktowaneRozmowy); o.zakMikro = R1(s.zakontraktowaneMikro); o.zakPowrot = R1(s.zakontraktowanePowrot); o.mikroSzt = R0(s.mikroSzt); if(t.klienci > 0) o.avgDeal = o.zakRozmowy / t.klienci; }
    else if(t.klienci > 0 && t.zakontraktowane != null) o.avgDeal = t.zakontraktowane / t.klienci;
    return o;
  }
  function totalsRange(from, to){ const S = ser(); if(!S || S.empty || from > to) return pack(null); const c = fnSum(S, from, to), t = gate(pack(c), S); if(t.any) Object.assign(t, dealOf(c.s, S.demo, t)); return t; }
  function totals(id){
    const p = period(id); if(!p) return null;
    const t = totalsRange(p.from, p.to);
    t.id = p.id; t.from = p.from; t.to = p.to;
    t.prev = p.pf ? totalsRange(p.pf, p.pt) : null;
    if(t.prev && !t.prev.any) t.prev = null;
    return t;
  }

  /* ---- skuteczność i przychodzenie ---- */
  const pf1 = v => (v < 10 && v % 1 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v)));
  function convFrom(klienci, odbyte, id){
    if(klienci == null || odbyte == null) return null;
    const min = minTrials(), den = odbyte, n = klienci, ok = den > 0, small = den > 0 && den < min;
    const pct = den > 0 ? n / den * 100 : null;
    let main, sub, tip;
    if(ok){ main = pf1(pct) + '%'; tip = n + ' ' + plu(n, 'klient', 'klientów', 'klientów') + ' z ' + den + ' ' + plu(den, 'rozmowy', 'rozmów', 'rozmów'); sub = 'nowi klienci z odbytych rozmów'; }
    else { main = '–'; sub = 'brak odbytych rozmów'; tip = sub; }
    return {pct, rawPct: pct, num: n, den, ok, small, min, label: main, main, sub, tip, ref: null, att: null};
  }
  function conv(id){
    const p = period(id); if(!p) return null;
    const t = totalsRange(p.from, p.to); if(!t.any) return null;
    const c = convFrom(t.klienci, t.odbyte, p.id); if(!c) return null;
    c.id = p.id;
    if(!c.ok){
      const refs = p.id === 'miesiac' ? ['pmiesiac'] : ['miesiac', 'pmiesiac'];
      for(const rid of refs){
        const rp = period(rid), rt = rp && totalsRange(rp.from, rp.to), rc = rt && rt.any ? convFrom(rt.klienci, rt.odbyte, rid) : null;
        if(rc && rc.ok){ c.ref = {id: rid, pct: rc.pct, text: (rid === 'miesiac' ? 'w tym miesiącu: ' : 'w poprzednim miesiącu: ') + pf1(rc.pct) + '%'}; break; }
      }
    }
    c.att = attendance(id);
    /* skuteczność w poprzednim okresie (do porównania; liczba procentowa tylko gdy próba wystarczająca) */
    const pt = p.pf ? totalsRange(p.pf, p.pt) : null;
    c.prev = pt && pt.any ? convFrom(pt.klienci, pt.odbyte, p.id) : null;
    return c;
  }
  function attendance(id){
    const p = period(id); if(!p) return null;
    const t = today(), to = p.to >= t ? fnAdd(t, -1) : p.to;
    if(p.from > to) return null;
    const x = totalsRange(p.from, to); if(!x.any || x.umowione == null) return null;
    const min = minTrials(), ok = x.umowione > 0, pct = x.umowione > 0 ? x.odbyte / x.umowione * 100 : null;
    return {pct, rawPct: pct, num: x.odbyte, den: x.umowione, ok, small: ok && x.umowione < min, min, label: ok ? pf1(pct) + '%' : '–', tip: 'odbyło się ' + x.odbyte + ', umówiono ' + x.umowione};
  }
  function fmtConv(c, o){
    o = o || {};
    if(!c) return o.text ? '–' : '<span class="nfpm-main">–</span>';
    if(o.short) return o.text ? c.main : `<span class="nfpm-main">${esc(c.main)}</span>`;
    if(o.text) return c.main + ', ' + c.sub + (c.small ? ', mała próba' : '');
    return `<span class="nfpm-main" title="${esc(c.tip || c.sub)}">${esc(c.main)}</span> <span class="nfpm-sub">${esc(c.sub)}</span>${c.small ? ' <span class="nfpm-ref">mała próba</span>' : ''}`;
  }

  /* ---- cel miesiąca ---- */
  function goal(){
    if(typeof hmGoalCalc !== 'function') return null;
    let c; try { c = hmGoalCalc(); } catch(e){ return null; }
    if(!c) return null;
    const pack1 = o => {
      if(!(o.goal > 0)) return null;
      const fcp = o.forecast / o.goal * 100;
      return {cur: o.cur, goal: o.goal, pct: o.pct, forecast: o.forecast, forecastPct: fcp, perDay: o.perDay, need: o.need, expected: o.expected,
        expectedPct: o.expected != null ? o.expected / o.goal * 100 : null, done: o.done, onTrack: o.done || (o.need == null ? o.cur >= o.goal : o.perDay >= o.need)};
    };
    const zak = pack1(c.zak), wpl = pack1(c.wpl);
    if(!zak && !wpl) return {has: false, any: c.any, month: c.month, zak: null, wpl: null};
    return {has: true, any: c.any, month: c.month, dim: c.dim, el: c.el, left: c.left, zak, wpl, def: !!(c.g && (c.g.zakDef || c.g.wplDef))};
  }
  function goalShare(id){
    const g = goal(); if(!g || !g.has || !g.zak) return null;
    const t = totals(id); if(!t || !t.any) return null;
    const pr = t.prev && t.prev.any ? t.prev.zakontraktowane / g.zak.goal * 100 : null;
    return {pct: t.zakontraktowane / g.zak.goal * 100, prevPct: pr, goal: g.zak.goal, value: t.zakontraktowane, monthly: nid(id) === 'miesiac'};
  }

  /* ---- zmiana względem poprzedniego okresu: strzałka = kierunek, kolor = ocena ---- */
  function delta(cur, prev, o){
    o = o || {};
    const none = {html: '', dir: null, text: '', toString(){ return ''; }};
    if(cur == null || prev == null || isNaN(cur) || isNaN(prev)) return none;
    const good = o.higherGood === false ? -1 : 1, diff = cur - prev;
    const p = o.key ? period(o.key) : null, when = o.when || (p ? p.prevName : 'poprzednio');
    const fm = o.fmt || (o.money ? zl : o.pp ? (v => pf1(v) + '%') : num);
    const flat = o.pp ? Math.abs(diff) < 0.5 : (Math.abs(diff) < 1e-9 || (!o.money ? false : prev > 0 && Math.round(Math.abs(diff) / prev * 100) < 1));
    const dir = flat ? 'flat' : diff > 0 ? 'up' : 'down';
    const arrow = dir === 'up' ? '▲' : dir === 'down' ? '▼' : '►';
    const color = flat || o.neutral ? 'var(--mut)' : (diff * good > 0 ? 'var(--ok)' : 'var(--bad)');
    let small = o.small != null ? o.small : (!o.money && !o.pp && Math.max(Math.abs(cur), Math.abs(prev)) < 20);
    if(!o.pp && prev > 0 && Math.abs(diff) / prev > 3) small = true;
    if(!o.pp && (cur < 0 || (prev > 0 && diff / prev <= -1))) small = true; /* spadek o 100% i więcej albo wartość ujemna: same liczby */ /* zmiana ponad 300% względem małej bazy: same liczby */
    if(!o.pp && o.money && prev > 0 && prev < 500) small = true;
    let txt;
    if(flat) txt = (Math.abs(diff) < 1e-9 ? 'tyle samo co ' : 'prawie tyle samo co ') + when;
    else if(o.pp) txt = 'o ' + pf1(Math.abs(diff)) + ' p.p. ' + (diff > 0 ? 'więcej' : 'mniej') + ' niż ' + when + ' (było ' + fm(prev) + ')';
    else if(small || prev <= 0) txt = (diff > 0 ? 'więcej' : 'mniej') + ' niż ' + when + ' (było ' + fm(prev) + ')';
    else txt = 'o ' + Math.round(Math.abs(diff) / prev * 100) + '% ' + (diff > 0 ? 'więcej' : 'mniej') + ' niż ' + when + ' (było ' + fm(prev) + ')';
    const html = `<span class="nfpm-d" style="color:${color}">${arrow} ${esc(txt)}</span>`;
    return {html, dir, text: txt, color, toString(){ return html; }};
  }

  /* ---- KROK 3: skuteczność dla dowolnego zakresu dat i podział wg wymiaru (źródło, osoba, branża, problem, kampania) ---- */
  function ratio(klienci, odbyte){ if(klienci == null || odbyte == null) return null; return convFrom(Math.round(klienci), Math.round(odbyte)); }
  function rangeOf(fnKey){ const S = ser(); if(!S) return null; const r = fnRange(fnKey, S); return {from: r.from, to: r.to, pf: r.pf, pt: r.pt}; }
  function attRange(from, to){
    const t = today(), e = to >= t ? fnAdd(t, -1) : to;
    if(from > e) return null;
    const x = totalsRange(from, e); if(!x.any || x.umowione == null) return null;
    const ok = x.umowione > 0, pct = ok ? x.odbyte / x.umowione * 100 : null;
    return {pct, ok, num: x.odbyte, den: x.umowione, small: ok && x.umowione < minTrials(), label: ok ? pf1(pct) + '%' : '–', tip: 'odbyło się ' + x.odbyte + ', umówiono ' + x.umowione};
  }
  function convRange(from, to){
    const t = totalsRange(from, to); if(!t.any) return null;
    const c = convFrom(t.klienci, t.odbyte); if(!c) return null;
    c.att = attRange(from, to); c.t = t;
    return c;
  }
  const NONE = 'brak danych', BSET = 'Bart (bez settera)';
  function breakdown(from, to, dim){
    const S = ser(); if(!S || S.empty) return null;
    const t = today(), demo = !!(D && D.demo);
    let L = []; try { L = leads(); } catch(e){}
    const SZ = R('szanse'), won = SZ.filter(r => r['Etap'] === 'Wygrana');
    const person = l => { const a = arr(l.setter).filter(Boolean); return a.length ? String(a[0]) : BSET; };
    const keyL = l => dim === 'src' ? fnSrcOf({zrodlo: l.zrodlo}) : dim === 'person' ? person(l) : dim === 'branza' ? (l.branza || NONE) : dim === 'problem' ? (l.problem || NONE) : (l.utm || 'bez kampanii');
    const lk = {}, fs = {};
    L.forEach(l => { const f = String(l.firma || '').trim(); if(!f) return; if(!lk[f]) lk[f] = l; (fs[f] = fs[f] || new Set()).add(person(l)); });
    const rows = {}, g = k => rows[k] || (rows[k] = {zg: 0, um: 0, od: 0, kl: 0});
    L.forEach(l => {
      const k = keyL(l);
      if(l.data && l.data >= from && l.data <= to) g(k).zg++; /* każdy lead z CRM liczony RAZ, bez odejmowania i bez dodawania Mety (CRM = źródło prawdy, wszystkie z reklam) */
      if(l.rozmowa && l.rozmowa >= from && l.rozmowa <= to){ const r = g(k); r.um++; if(l.rozmowa <= t && l.rozmowaOdbyta !== false) r.od++; } /* odbyte tylko faktycznie odbyte (CRM: rozmowaOdbyta false = nie przyszedł) */
    });
    const clientKey = r => {
      const f = String(titleOf(r)).split(' · ')[0].trim();
      if(dim === 'src') return fnSrcOf({zrodlo: r['Źródło']});
      if(dim === 'person'){ const w = arr(r['Setter']).filter(Boolean)[0]; if(w) return String(w); const st = fs[f]; return st && st.size === 1 ? [...st][0] : BSET; }
      return lk[f] ? keyL(lk[f]) : NONE;
    };
    if(won.length) won.forEach(r => { const d = d10(r['Data zamknięcia'] || r['Data wygranej'] || r['Data następnego kroku'] || r['Utworzono']); if(d && d >= from && d <= to) g(clientKey(r)).kl++; });
    else L.forEach(l => { if(/Skonwertowany/.test(l.status || '') && l.data && l.data >= from && l.data <= to) g(keyL(l)).kl++; });
    /* NA ŻYWO Mety nie dokładamy: wszystkie leady są z reklam i mają kartę w CRM, więc podział wg źródła sumuje się do kafla z samego CRM. Meta służy tylko do wydatków/kosztu zgłoszenia. */
    const tot = totalsRange(from, to), MAP = {zg: 'zgloszenia', um: 'umowione', od: 'odbyte', kl: 'klienci'};
    if(demo && tot.any){
      /* dane przykładowe: karty leadów nie odzwierciedlają modelu dziennego, więc skaluję podział do sum modelu (metoda największych reszt), tak jak w Dashboardzie sprzedaży */
      Object.keys(MAP).forEach(f => {
        const tgt = tot[MAP[f]]; if(tgt == null) return;
        const ks = Object.keys(rows), sm = ks.reduce((a, x) => a + rows[x][f], 0);
        if(sm <= 0){ if(tgt > 0) g(NONE)[f] = Math.round(tgt); return; }
        const raw = ks.map(x => ({x, v: rows[x][f] * tgt / sm})); raw.forEach(r => { r.f = Math.floor(r.v); });
        let rest = Math.round(tgt) - raw.reduce((a, r) => a + r.f, 0);
        raw.slice().sort((a, b) => (b.v - b.f) - (a.v - a.f)).forEach(r => { if(rest > 0){ r.f++; rest--; } });
        raw.forEach(r => { rows[r.x][f] = r.f; });
      });
    }
    const order = dim === 'src' ? ['Facebook', 'Instagram', 'Formularz www', 'Polecenie', 'LinkedIn', 'Inne'] : dim === 'person' ? [BSET, 'Setterka Ania', 'Setter Marek'] : [];
    let keys = Object.keys(rows).filter(k => rows[k].zg || rows[k].um || rows[k].od || rows[k].kl);
    keys.sort((a, b) => { const ia = order.indexOf(a), ib = order.indexOf(b); if(ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); if(a === NONE) return 1; if(b === NONE) return -1; return rows[b].od - rows[a].od || rows[b].kl - rows[a].kl || a.localeCompare(b, 'pl'); });
    const out = keys.map(k => Object.assign({k}, rows[k], {c: convFrom(rows[k].kl, rows[k].od)}));
    const sumT = {zg: 0, um: 0, od: 0, kl: 0}; out.forEach(r => Object.keys(sumT).forEach(f => sumT[f] += r[f]));
    sumT.c = convFrom(sumT.kl, sumT.od);
    return {rows: out, tot: sumT, model: tot, att: attRange(from, to), from, to, dim};
  }

  window.NFPM = {version: 2, dealOf, ratio, rangeOf, convRange, attRange, breakdown, totalsRange,  periods, period, totals, conv, attendance, fmtConv, goal, goalShare, delta, minTrials, today, series: ser,
    setCustom, names: NAME};
})();
