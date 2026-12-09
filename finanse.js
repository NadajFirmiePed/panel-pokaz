'use strict';
/* Widoki „Finanse" i „Sprzedaż i leady": proste, jeden ekran, okresy do wyklikania.
   Korzysta z helperów app.js (zl, num, dec, esc, tile, empty, table, leads, R, fInv, nettoPLN, plnRate, pozostalo, metaLeadRows, d10, nn, iso, TODAY, store). */

const FN_F = ['wplacone','zafakturowane','zakontraktowane','koszty','reklamy','zysk','leady','leadyReklamy','leadyOrg','zapisy','rozmowy','klienci','leadyFB','leadyIG','zakontraktowaneRozmowy','zakontraktowaneMikro','zakontraktowanePowrot','mikroSzt'];
const FN_BTN = [['dzis','Dziś'],['wczoraj','Wczoraj'],['tydz','Ten tydzień'],['mies','Ten miesiąc'],['pmies','Poprzedni miesiąc'],['kw','Kwartał'],['rok','Rok'],['lata','Kilka lat'],['wszystko','Wszystko']];
const FN_ROWS = [['dzis','Dziś'],['wczoraj','Wczoraj'],['tydz','Ten tydzień'],['ptydz','Poprzedni tydzień'],['mies','Ten miesiąc'],['pmies','Poprzedni miesiąc'],['kw','Ten kwartał'],['pkw','Poprzedni kwartał'],['rok','Ten rok'],['prok','Poprzedni rok']];
const FN_NAMES = {dzis:'Dziś', wczoraj:'Wczoraj', tydz:'Ten tydzień', ptydz:'Poprzedni tydzień', mies:'Ten miesiąc', pmies:'Poprzedni miesiąc', kw:'Ten kwartał', pkw:'Poprzedni kwartał', rok:'Ten rok', prok:'Poprzedni rok', lata:'Kilka lat', wszystko:'Wszystko'};
const FN_PREV = {dzis:'wczoraj', wczoraj:'przedwczoraj', tydz:'w tym samym czasie tydzień temu', ptydz:'tydzień wcześniej', mies:'w tym samym czasie miesiąc temu', pmies:'miesiąc wcześniej', kw:'w tym samym czasie kwartał temu', pkw:'kwartał wcześniej', rok:'w tym samym czasie rok temu', prok:'rok wcześniej'};
const FN_VAT_F = ['wplacone', 'zafakturowane', 'zakontraktowane', 'zakontraktowaneRozmowy', 'zakontraktowaneMikro', 'zakontraktowanePowrot']; /* pola przychodowe: przełącznik brutto/netto */
const FN_ADS_RE = /reklam/i; /* kategoria kosztu = reklamy (faktury za Meta Ads) */
const FN = {okres: store.get('fn_okres', 'mies')};
try { const q = new URLSearchParams(location.search).get('okres'); if(q) FN.okres = q; } catch(e){}
if(!FN_NAMES[FN.okres]) FN.okres = 'mies';

/* ---------- daty ---------- */
const fnD = s => new Date(s + 'T12:00:00');
const fnAdd = (s, n) => iso(new Date(fnD(s).getTime() + n * 864e5));
const fnMon = s => { const d = fnD(s), w = (d.getDay() + 6) % 7; return fnAdd(s, -w); };
const fnPad = n => String(n).padStart(2, '0');
const fnMEnd = (y, m) => y + '-' + fnPad(m) + '-' + fnPad(new Date(y, m, 0).getDate());
const fnQ = s => Math.floor((+s.slice(5, 7) - 1) / 3);
const fnQStart = (y, q) => y + '-' + fnPad(q * 3 + 1) + '-01';
const fnQEnd = (y, q) => fnMEnd(y, q * 3 + 3);
const fnFmt = s => { const d = fnD(s); return d.getDate() + ' ' + MIESG[d.getMonth()] + ' ' + d.getFullYear(); };
const fnMin = (a, b) => a < b ? a : b;

/* przychód netto bez względu na przełącznik: ZYSK i MARŻA liczę zawsze od wpłat NETTO (VAT nie jest zyskiem firmy), koszty są netto */
const fnNetW = x => x == null ? x : (vatNetto() ? x : x / (1 + VAT_RATE));
function fnToday(){ return (D && D.demo && D.demo.dzis) ? String(D.demo.dzis).slice(0, 10) : TODAY(); }

/* ---------- serie danych ---------- */
/* koszt realizacji usług = procent wpłat NETTO ustawiony przez właściciela (Stan i ustawienia); domyślnie 0, bez założeń. Dodawany do kosztów łącznych każdego dnia i miesiąca. */
function fnRealizacja(days, months){
  const rp = (CFG.realizacja || 0) / 100; if(!(rp > 0)) return;
  [days, months].forEach(g => Object.values(g).forEach(o => { o.koszty += rp * fnNetW(o.wplacone); }));
}
function buildSeries(){
  const z = () => { const o = {}; FN_F.forEach(k => o[k] = 0); return o; };
  const days = {}, months = {};
  let demo = false;
  if(D && D.demo && (Array.isArray(D.demo.dni) || Array.isArray(D.demo.mies))){
    demo = true;
    (D.demo.dni || []).forEach(r => { if(!r || !r.d) return; const k = String(r.d).slice(0, 10), o = z(); FN_F.forEach(f => o[f] = nn(r[f]) || 0); days[k] = o; });
    (D.demo.mies || []).forEach(r => { if(!r) return; const k = r.rok + '-' + fnPad(r.m), o = z(); FN_F.forEach(f => o[f] = nn(r[f]) || 0); o.hist = !!r.hist; months[k] = o; });
    /* dane przykładowe są BRUTTO po stronie przychodów; w trybie netto dzielę przez (1 + VAT), zysk = przychód netto minus koszty */
    if(vatNetto()) [days, months].forEach(g => Object.values(g).forEach(o => { FN_VAT_F.forEach(f => o[f] = fnVat(o[f])); }));
  } else if(D){
    const add = (d, f, v) => { if(!d || !v) return; d = String(d).slice(0, 10); if(!/^\d{4}-\d\d-\d\d$/.test(d)) return; (days[d] = days[d] || z())[f] += v; };
    /* faktury: w trybie netto biorę kwoty netto z faktury, a gdy ich brak, dzielę brutto przez (1 + VAT) */
    const netOf = r => { const b = kwotaBrutto(r); return nn(r['Kwota netto PLN']) ?? (nn(r['Kwota netto']) != null ? r['Kwota netto'] * plnRate(r) : (b != null ? fnVat(b * plnRate(r)) : 0)); };
    fInv().forEach(r => {
      const b = kwotaBrutto(r);
      add(d10(r['Data wystawienia']), 'zafakturowane', vatNetto() ? netOf(r) : (b != null ? b * plnRate(r) : nettoPLN(r)));
      if(nn(r['Kwota zapłacona']) && d10(r['Data zapłaty'])){
        const paid = r['Kwota zapłacona'] * plnRate(r), full = b != null ? b * plnRate(r) : null, ne = netOf(r);
        add(d10(r['Data zapłaty']), 'wplacone', vatNetto() ? (full ? paid * (ne / full) : fnVat(paid)) : paid);
      }
    });
    /* reklamy: Meta liczy wydatki osobno, więc faktury za reklamy z bazy Koszty pomijam w miesiącach, w których są wydatki z Mety (bez podwójnego liczenia) */
    const metaMon = fnMetaMonths();
    R('koszty').forEach(r => { if(fnKosztRowRole(r, metaMon)) return; add(d10(r['Data']), 'koszty', nettoPLN(r)); });
    /* wynagrodzenia stałe (kwota miesiąca rozłożona równo na dni, do dziś) i prowizje (w dniu podpisania umowy) wchodzą do kosztów łącznych tak samo jak w demo */
    { const tdy = TODAY(); R('wynagrodzenia').forEach(r => { const m = String(r['Miesiąc'] || '').slice(0, 7), kw = nn(r['Kwota']) || 0; if(!/^\d{4}-\d\d$/.test(m) || !kw) return; const dim = +fnMEnd(+m.slice(0, 4), +m.slice(5, 7)).slice(8); for(let i = 1; i <= dim; i++){ const d = m + '-' + fnPad(i); if(d > tdy) break; add(d, 'koszty', kw / dim); } }); }
    /* Meta daje TYLKO wydatki (i koszty). Liczba zgłoszeń idzie wyłącznie z CRM (decyzja Barta: przy rozbieżności liczy się CRM). Meta do porównania jest w tabeli na stronie Leady. */
    metaLeadRows().forEach(x => { add(x.d, 'reklamy', x.wydatki); add(x.d, 'koszty', x.wydatki); });
    const won = R('szanse').filter(r => r['Etap'] === 'Wygrana');
    won.forEach(r => { const d = d10(r['Data zamknięcia'] || r['Data wygranej'] || r['Data następnego kroku'] || r['Utworzono']); add(d, 'zakontraktowane', fnVatNet(nn(r['Wartość PLN']) ?? nn(r['Wartość netto']) ?? 0)); add(d, 'klienci', 1); });
    const t = TODAY();
    leads().forEach(l => {
      add(l.data, 'leady', 1); /* każde zgłoszenie z CRM liczone RAZ (źródło prawdy dla liczby leadów) */
      add(l.data, 'leadyReklamy', 1); /* WSZYSTKIE leady są z reklam (Bart: brak innego pozyskiwania); bez UTM = też z reklam, tylko platforma nieznana */
      const cS = srcCanon(l.zrodlo);
      if(cS === 'Facebook') add(l.data, 'leadyFB', 1);
      else if(cS === 'Instagram') add(l.data, 'leadyIG', 1);
      if(l.rozmowa){ add(l.rozmowa, 'zapisy', 1); if(l.rozmowa <= t && l.rozmowaOdbyta !== false) add(l.rozmowa, 'rozmowy', 1); } /* odbyte = rozmowa z przeszłości, która FAKTYCZNIE się odbyła; CRM podaje rozmowaOdbyta (false = nie przyszedł), demo/Notion nie podaje = liczy jak dawniej */
      if(!won.length && /Skonwertowany/.test(l.status || '')) add(l.data, 'klienci', 1);
    });
  }
  /* koszty zależne od ustawień właściciela: realizacja (% wpłat netto) i prowizje (stawka × podstawa, w dniu podpisania umowy); potem zysk NETTO w obu trybach */
  fnRealizacja(days, months);
  R('prowizje').forEach(r => { const d = d10(r['Data podpisania']), v = fnProwKw(r); if(!d || !v) return; const o = days[d] || (demo ? null : (days[d] = z())); if(o) o.koszty += v; const mo = months[d.slice(0, 7)]; if(mo) mo.koszty += v; });
  [days, months].forEach(g => Object.values(g).forEach(o => { o.zysk = fnNetW(o.wplacone) - o.koszty; }));
  const dayMonths = {}; Object.keys(days).forEach(k => dayMonths[k.slice(0, 7)] = 1);
  const keys = Object.keys(days).concat(Object.keys(months).map(k => k + '-01')).sort();
  return {demo, days, months, dayMonths, first: keys[0] || null, empty: !keys.length};
}

function fnSum(S, from, to){
  const o = {}; FN_F.forEach(k => o[k] = 0); let any = false, hist = false;
  if(from > to) return {s:o, any:false, hist:false};
  let y = +from.slice(0, 4), m = +from.slice(5, 7); const ey = +to.slice(0, 4), em = +to.slice(5, 7);
  while(y < ey || (y === ey && m <= em)){
    const mk = y + '-' + fnPad(m), ms = mk + '-01', me = fnMEnd(y, m);
    const a = from > ms ? from : ms, b = to < me ? to : me;
    if(S.dayMonths[mk]){
      for(let d = a; d <= b; d = fnAdd(d, 1)){ const r = S.days[d]; if(r){ any = true; FN_F.forEach(k => o[k] += r[k]); } }
    } else if(S.months[mk]){
      const r = S.months[mk], dim = +me.slice(8), frac = (Math.round((fnD(b) - fnD(a)) / 864e5) + 1) / dim;
      any = true; if(r.hist) hist = true; FN_F.forEach(k => o[k] += r[k] * frac);
    }
    m++; if(m > 12){ m = 1; y++; }
  }
  return {s:o, any, hist};
}

/* ---------- okresy ---------- */
function fnRange(key, S){
  const t = fnToday(), y = +t.slice(0, 4), mo = +t.slice(5, 7);
  const prevMonth = (yy, mm) => mm === 1 ? [yy - 1, 12] : [yy, mm - 1];
  let from, to, pf = null, pt = null;
  const lenPrev = (pstart, pend, len) => [pstart, fnMin(fnAdd(pstart, len - 1), pend)];
  const dl = (a, b) => Math.round((fnD(b) - fnD(a)) / 864e5) + 1;
  if(key === 'dzis'){ from = to = t; pf = pt = fnAdd(t, -1); }
  else if(key === 'wczoraj'){ from = to = fnAdd(t, -1); pf = pt = fnAdd(t, -2); }
  else if(key === 'tydz'){ from = fnMon(t); to = t; const ps = fnAdd(from, -7); [pf, pt] = lenPrev(ps, fnAdd(from, -1), dl(from, to)); }
  else if(key === 'ptydz'){ to = fnAdd(fnMon(t), -1); from = fnAdd(to, -6); pf = fnAdd(from, -7); pt = fnAdd(to, -7); }
  else if(key === 'mies'){ from = y + '-' + fnPad(mo) + '-01'; to = t; const [py, pm] = prevMonth(y, mo); [pf, pt] = lenPrev(py + '-' + fnPad(pm) + '-01', fnMEnd(py, pm), dl(from, to)); }
  else if(key === 'pmies'){ const [py, pm] = prevMonth(y, mo); from = py + '-' + fnPad(pm) + '-01'; to = fnMEnd(py, pm); const [qy, qm] = prevMonth(py, pm); pf = qy + '-' + fnPad(qm) + '-01'; pt = fnMEnd(qy, qm); }
  else if(key === 'kw'){ const q = fnQ(t); from = fnQStart(y, q); to = t; const pq = q === 0 ? [y - 1, 3] : [y, q - 1]; [pf, pt] = lenPrev(fnQStart(pq[0], pq[1]), fnQEnd(pq[0], pq[1]), dl(from, to)); }
  else if(key === 'pkw'){ const q = fnQ(t), pq = q === 0 ? [y - 1, 3] : [y, q - 1]; from = fnQStart(pq[0], pq[1]); to = fnQEnd(pq[0], pq[1]); const p2 = pq[1] === 0 ? [pq[0] - 1, 3] : [pq[0], pq[1] - 1]; pf = fnQStart(p2[0], p2[1]); pt = fnQEnd(p2[0], p2[1]); }
  else if(key === 'rok'){ from = y + '-01-01'; to = t; pf = (y - 1) + '-01-01'; pt = (y - 1) + t.slice(4); }
  else if(key === 'prok'){ from = (y - 1) + '-01-01'; to = (y - 1) + '-12-31'; pf = (y - 2) + '-01-01'; pt = (y - 2) + '-12-31'; }
  else if(key === 'lata'){ from = (y - 3) + '-01-01'; to = t; }
  else { from = S.first ? S.first.slice(0, 4) + '-01-01' : y + '-01-01'; to = t; }
  return {from, to, pf, pt};
}

/* ---------- rozbicie ---------- */
function fnBreak(key, r){
  const rows = [];
  if(key === 'lata' || key === 'wszystko'){
    for(let y = +r.from.slice(0, 4); y <= +r.to.slice(0, 4); y++) rows.push({l:String(y), from:y + '-01-01', to:fnMin(y + '-12-31', r.to)});
    return {mode:'lata', rows};
  }
  if(key === 'kw' || key === 'pkw' || key === 'rok' || key === 'prok'){
    let y = +r.from.slice(0, 4), m = +r.from.slice(5, 7); const ey = +r.to.slice(0, 4), em = +r.to.slice(5, 7);
    while(y < ey || (y === ey && m <= em)){ rows.push({l:MIES[m - 1] + ' ' + y, sl:MIES3[m - 1], from:y + '-' + fnPad(m) + '-01', to:fnMin(fnMEnd(y, m), r.to)}); m++; if(m > 12){ m = 1; y++; } }
    return {mode:'mies', rows};
  }
  let a = r.from; if(key === 'dzis' || key === 'wczoraj') a = fnAdd(r.to, -6);
  for(let d = a; d <= r.to; d = fnAdd(d, 1)){ const dd = fnD(d); rows.push({l:DNI_PL[dd.getDay()] + ' ' + dd.getDate() + '.' + fnPad(dd.getMonth() + 1), sl:String(dd.getDate()), from:d, to:d}); }
  return {mode:'dni', rows};
}


/* ---------- rozwijane rozbicie (drzewo) ---------- */
function fnOpenLoad(){ try { const v = JSON.parse(sessionStorage.getItem('nfp_fn_open') || 'null'); if(v && v.o) return {open:new Set(v.o), seen:new Set(v.s || [])}; } catch(e){} return {open:new Set(), seen:new Set()}; }
const FNX = fnOpenLoad();
function fnOpenSave(){ try { sessionStorage.setItem('nfp_fn_open', JSON.stringify({o:[...FNX.open], s:[...FNX.seen]})); } catch(e){} }
function fnDayNodes(S, a, b){
  const out = [];
  for(let d = a; d <= b; d = fnAdd(d, 1)){ const dd = fnD(d); out.push({id:'d:' + d, l:DNI_PL[dd.getDay()] + ' ' + dd.getDate() + '.' + fnPad(dd.getMonth() + 1), from:d, to:d, kids:[]}); }
  return out;
}
const fnHasDays = (S, a, b) => { for(let d = a.slice(0, 7); d <= b.slice(0, 7); d = fnAdd(d.slice(0, 7) + '-15', 30).slice(0, 7)) if(S.dayMonths[d]) return true; return false; };
function fnWeekNodes(S, a, b){
  const out = [];
  for(let ws = fnMon(a); ws <= b; ws = fnAdd(ws, 7)){
    const x = a > ws ? a : ws, y = fnMin(fnAdd(ws, 6), b), dx = fnD(x), dy = fnD(y);
    out.push({id:'w:' + ws, l:'Tydzień ' + dx.getDate() + '.' + fnPad(dx.getMonth() + 1) + ' do ' + dy.getDate() + '.' + fnPad(dy.getMonth() + 1), from:x, to:y, kids:fnHasDays(S, x, y) ? fnDayNodes(S, x, y) : []});
  }
  return out;
}
function fnMonthNodes(S, a, b){
  const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7); const ey = +b.slice(0, 4), em = +b.slice(5, 7);
  while(y < ey || (y === ey && m <= em)){
    const mk = y + '-' + fnPad(m), x = a > mk + '-01' ? a : mk + '-01', z = fnMin(fnMEnd(y, m), b);
    out.push({id:'m:' + mk, l:MIES[m - 1] + ' ' + y, from:x, to:z, kids:S.dayMonths[mk] ? fnDayNodes(S, x, z) : []});
    m++; if(m > 12){ m = 1; y++; }
  }
  return out;
}
function fnQuarterNodes(S, a, b){
  const out = [];
  for(let y = +a.slice(0, 4); y <= +b.slice(0, 4); y++) for(let q = 0; q < 4; q++){
    const qa = fnQStart(y, q), qb = fnQEnd(y, q); if(qb < a || qa > b) continue;
    const x = a > qa ? a : qa, z = fnMin(qb, b);
    out.push({id:'q:' + y + '-' + q, l:(q + 1) + '. kwartał ' + y, from:x, to:z, kids:fnMonthNodes(S, x, z)});
  }
  return out;
}
function fnYearNodes(S, a, b){
  const out = [];
  for(let y = +a.slice(0, 4); y <= +b.slice(0, 4); y++){ const x = a > y + '-01-01' ? a : y + '-01-01', z = fnMin(y + '-12-31', b); out.push({id:'y:' + y, l:String(y), from:x, to:z, kids:fnQuarterNodes(S, x, z)}); }
  return out;
}
function fnTree(key, r, S){
  if(key === 'dzis' || key === 'wczoraj') return fnDayNodes(S, fnAdd(r.to, -6), r.to);
  if(key === 'tydz' || key === 'ptydz') return fnDayNodes(S, r.from, r.to);
  if(key === 'mies' || key === 'pmies') return fnHasDays(S, r.from, r.to) ? fnWeekNodes(S, r.from, r.to) : fnMonthNodes(S, r.from, r.to);
  if(key === 'kw' || key === 'pkw') return fnMonthNodes(S, r.from, r.to);
  if(key === 'rok' || key === 'prok') return fnQuarterNodes(S, r.from, r.to);
  return fnYearNodes(S, r.from, r.to);
}
function fnFlat(nodes, lvl, out){ nodes.forEach(n => { n.lvl = lvl; out.push(n); if(n.kids.length) fnFlat(n.kids, lvl + 1, out); }); return out; }
function fnTreeTable(key, r, S, cols, tot, firstCol){
  const top = fnTree(key, r, S);
  if(!FNX.seen.has(key)){ FNX.seen.add(key); const last = top[top.length - 1]; if(last && last.kids.length) FNX.open.add(last.id); fnOpenSave(); }
  const rows = [];
  (function walk(nodes, lvl){ nodes.forEach(n => { n.lvl = lvl; rows.push(n); if(n.kids.length && FNX.open.has(n.id)) walk(n.kids, lvl + 1); }); })(top, 0);
  const anyKids = top.some(n => n.kids.length);
  const hd = `<tr>${cols.map((c, i) => `<th>${esc(i === 0 ? firstCol : c[0])}</th>`).join('')}</tr>`;
  const body = rows.map(n => {
    const c = fnSum(S, n.from, n.to), open = FNX.open.has(n.id), has = n.kids.length > 0;
    const caret = has ? `<span class="fn-car">${open ? '▾' : '▸'}</span>` : `<span class="fn-car"></span>`;
    return `<tr class="fn-l${n.lvl}${has ? ' fn-x' : ''}" ${has ? `data-fnx="${esc(n.id)}"` : ''}>${cols.map((cl, i) => `<td>${i === 0 ? `<span style="padding-left:${n.lvl * 22}px">${caret}${esc(n.l)}</span>` : (!c.any && S.demo ? '–' : cl[1](c.s, n))}</td>`).join('')}</tr>`;
  }).join('');
  const foot = `<tr class="fn-tot">${cols.map((cl, i) => `<td>${i === 0 ? 'Suma' : cl[1](tot.s, tot)}</td>`).join('')}</tr>`;
  const btns = anyKids ? `<div style="display:flex;gap:8px;margin:0 0 10px"><button class="btn" data-fnall="open">Rozwiń wszystko</button><button class="btn" data-fnall="close">Zwiń wszystko</button></div>` : '';
  return btns + `<div style="overflow:auto"><table class="fn-tree">${hd}${body}${foot}</table></div>`;
}
function fnAllIds(key, r, S, acc){ (function w(ns){ ns.forEach(n => { if(n.kids.length){ acc.push(n.id); w(n.kids); } }); })(fnTree(key, r, S)); return acc; }

/* ---------- wyświetlanie ---------- */
const fnArrow = (a, b) => a > b ? '▲' : a < b ? '▼' : '►';
function fnDelta(cur, prev, money, key, higherGood){
  if(prev == null) return '';
  const small = (!money && Math.max(cur, prev) < 20) || (prev > 0 && Math.abs(cur - prev) / prev > 3) || (prev > 0 && (cur - prev) / prev <= -1) || cur < 0 || (money && prev > 0 && prev < 500);
  const diff = cur - prev, good = higherGood === false ? diff < 0 : diff > 0;
  const col = Math.abs(diff) < 1e-9 ? 'var(--mut)' : good ? 'var(--ok)' : 'var(--bad)';
  const fm = v => money ? zl(v) : num(v), when = FN_PREV[key] || 'poprzednio';
  let txt;
  if(Math.abs(diff) < 1e-9) txt = 'tyle samo co ' + when;
  else if(small || prev <= 0) txt = (diff > 0 ? 'więcej' : 'mniej') + ' niż ' + when + ' (było ' + fm(prev) + ')';
  else txt = 'o ' + Math.round(Math.abs(diff) / prev * 100) + '% ' + (diff > 0 ? 'więcej' : 'mniej') + ' niż ' + when + ' (było ' + fm(prev) + ')';
  return `<span class="fn-d" style="color:${col}">${fnArrow(cur, prev)} ${esc(txt)}</span>`;
}
/* skuteczność rozmów (KROK 3): nowi klienci / odbyte rozmowy, zawsze w procentach; liczebność tylko w podpowiedzi */
function fnSkCell(s){
  const c = window.NFPM && NFPM.ratio ? NFPM.ratio(s.klienci, s.rozmowy) : null;
  return !c || !c.ok ? '–' : `<span title="${esc(c.tip || c.sub)}">${esc(c.main)}</span>` + (c.small ? ' <span class="nfpm-ref">mała próba</span>' : '');
}
const fnCpl = s => s.leadyReklamy > 0 && s.reklamy > 0 ? s.reklamy / s.leadyReklamy : null;
const fnCosts = s => s.koszty; /* koszty zawierają już reklamy (jak w danych przykładowych) */
const fnZysk = s => s.zysk;

function fnNice(max){
  if(max <= 0) return {top:4, step:1};
  const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  return {top:st * 4, step:st};
}
function fnChart(vals, labels, fmt, legend, heads, extras){
  const mx = Math.max(0, ...vals), nc = fnNice(mx), H = 180;
  const ticks = [0, 1, 2, 3, 4].map(i => i * nc.step);
  const every = Math.ceil(labels.length / 16);
  return `<div class="fn-leg"><span class="fn-sw"></span>${esc(legend)}</div>
  <div class="fn-ch"><div class="fn-y" style="height:${H}px">${ticks.slice().reverse().map(t => `<span style="bottom:${t / nc.top * H}px">${esc(fmt(t))}</span>`).join('')}</div>
  <div class="fn-pl" style="height:${H}px">${ticks.map(t => `<i class="fn-g" style="bottom:${t / nc.top * H}px"></i>`).join('')}<div class="fn-bs">${vals.map((v, i) => `<div class="fn-b" ${NFPTip.attr({h: heads && heads[i] ? heads[i] : labels[i], rows: [{c: 'var(--or)', l: legend.split(' dzień po')[0].split(' miesiąc po')[0].split(' kwartał po')[0], v: fmt(v)}].concat(extras && extras[i] || [])})}><u style="height:${Math.max(v > 0 ? 2 : 0, v / nc.top * H)}px"></u></div>`).join('')}</div></div></div>
  <div class="fn-xl">${labels.map((l, i) => `<span>${i % every === 0 ? esc(l) : ''}</span>`).join('')}</div>`;
}

(function fnStyle(){
  if(document.getElementById('fnCss')) return;
  const st = document.createElement('style'); st.id = 'fnCss';
  st.textContent = `.fn-per{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;margin:var(--sp-2) 0 var(--sp-1);border-radius:var(--r-pill);background:var(--field)}
.fn-per button{height:var(--h-ctl-sm);padding:0 var(--sp-4);border:0;border-radius:var(--r-pill);background:transparent;color:var(--ink-2);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.fn-per button:hover{background:var(--hover)}
.fn-per button.on{background:var(--seg-on-bg);color:var(--seg-on-ink);font-weight:var(--fw-semi)}
.fn-scope{color:var(--mut);font-size:var(--fs-sm);margin:var(--sp-2) 2px var(--sp-3)}
.fn-big{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:var(--gap);margin-bottom:var(--gap)}
.fn-hero{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--card-pad)}
.fn-hero small{display:block;color:var(--mut);font-size:var(--kpi-label-size);font-weight:var(--fw-medium)}
.fn-hero b{display:block;font:var(--fw-semi) var(--fs-hero)/1.1 var(--font-sans);margin:var(--sp-2) 0;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
.fn-hero .fn-cap{color:var(--mut);font-size:var(--fs-sm);display:block}
.fn-d{font-size:var(--fs-sm);font-weight:var(--fw-semi);display:block;margin-top:2px}
.fn-tiles .tile{flex:1 1 180px;max-width:none;padding:var(--tile-pad)}
.fn-tiles .tile small{font-size:var(--kpi-label-size)}
.fn-tiles .tile b{font-size:var(--kpi-size)}
.fn-tiles .tile i{font-size:var(--fs-sm)}
.fn-row tr{cursor:pointer}
.fn-row tr.on td{background:var(--or2);font-weight:var(--fw-semi)}
.fn-card h3{font-size:var(--fs-md);font-weight:var(--fw-semi);margin-bottom:var(--sp-2)}
.fn-tot td{font-weight:var(--fw-semi);border-top:1px solid var(--line-strong);background:var(--surface-2)}
.fn-leg{font-size:var(--fs-sm);color:var(--mut);margin-bottom:var(--sp-3);display:flex;align-items:center;gap:var(--sp-2)}
.fn-sw{width:10px;height:10px;border-radius:3px;background:var(--or);display:inline-block}
.fn-ch{display:flex;gap:var(--sp-2)}
.fn-y{position:relative;width:74px;flex:none;font-size:var(--fs-xs);color:var(--chart-axis)}
.fn-y span{position:absolute;right:0;transform:translateY(50%);white-space:nowrap}
.fn-pl{position:relative;flex:1;border-left:1px solid var(--chart-grid)}
.fn-g{position:absolute;left:0;right:0;border-top:1px solid var(--chart-grid);display:block}
.fn-bs{position:absolute;inset:0;display:flex;align-items:flex-end;gap:5px;padding:0 4px}
.fn-b{flex:1;display:flex;align-items:flex-end;height:100%;min-width:0}
.fn-b u{display:block;width:100%;max-width:var(--chart-bar-max);margin:0 auto;background:linear-gradient(180deg,#ffa24d,var(--or));border-radius:6px 6px 2px 2px}
.fn-xl{display:flex;gap:5px;margin:var(--sp-2) 0 0 82px;padding:0 4px;font-size:var(--fs-xs);color:var(--chart-axis)}
.fn-xl span{flex:1;text-align:center;white-space:nowrap;overflow:visible;min-width:0}
.fn-tree tr.fn-x{cursor:pointer}.fn-tree tr.fn-l0 td{font-weight:var(--fw-semi)}.fn-tree tr.fn-l1 td{background:var(--surface-2)}.fn-tree tr.fn-l2 td,.fn-tree tr.fn-l3 td{color:var(--mut)}.fn-car{display:inline-block;width:20px;color:var(--accent-text);font-weight:var(--fw-semi);font-size:var(--fs-lg);line-height:1}
.fn-hist{color:var(--mut);font-size:var(--fs-sm);margin-top:var(--sp-2)}
.fn-empty{padding:var(--sp-6);font-size:var(--fs-base);color:var(--mut)}
@media(max-width:820px){.fn-y{width:60px}.fn-xl{margin-left:68px}}
`;
  document.head.appendChild(st);
})();

function fnPeriodBar(){
  return `<div class="fn-per">${FN_BTN.map(b => `<button data-fnp="${b[0]}" class="${FN.okres === b[0] ? 'on' : ''}">${b[1]}</button>`).join('')}</div>`;
}
function fnScope(key, r){
  const one = r.from === r.to;
  return `<div class="fn-scope"><b>${esc(FN_NAMES[key])}</b>: ${one ? esc(fnFmt(r.from)) : esc(fnFmt(r.from)) + ' do ' + esc(fnFmt(r.to))}${key === 'lata' || key === 'wszystko' ? '' : ' (tydzień liczony od poniedziałku, kwartał kalendarzowy)'}</div>`;
}
const fnEmpty = () => `<div class="empty fn-empty"><b>Brak danych w tym okresie</b><br>Dane pojawią się po wypełnieniu Notion. Zera nie pokazuję, bo udawałyby dane.</div>`;

/* stan „na dziś": Do wpłaty = TYLKO faktury wystawione i nieopłacone (jak wiekowanie), Po terminie = jego część,
   Niewystawione = osobna liczba „Do zafakturowania" (raty i faktury jeszcze niewystawione). Kwoty w wybranym trybie brutto/netto. */
function fnStan(S){
  if(S.demo && D.demo.stan){
    const s = D.demo.stan, nw = nn(s.niewystawione) || 0, dw = nn(s.doWplaty);
    /* w danych przykładowych „doWplaty" obejmuje też niewystawione, więc odejmuję je; kwoty w danych są brutto */
    return {doWplaty: dw == null ? null : fnVat(Math.max(0, dw - nw)), poTerminie: fnVat(nn(s.poTerminie)), niewystawione: fnVat(nw)};
  }
  const open = R('faktury').filter(r => r['Status'] !== 'Anulowana' && isOpen(r));
  if(!R('faktury').length) return {doWplaty:null, poTerminie:null, niewystawione:0};
  const planned = R('faktury').filter(r => r['Status'] === 'Do wystawienia');
  const nw = fnVat(sum(planned, r => (nn(r['Pozostało do zapłaty']) ?? kwotaBrutto(r) ?? 0) * plnRate(r)));
  return {doWplaty:sum(open, pozostalo), poTerminie:sum(overdue(), pozostalo), niewystawione:nw};
}

/* ---------- WIEKOWANIE NALEŻNOŚCI: jeden wspólny podział dla Dashboardu finansowego, Zaległych płatności i Kasy ---------- */
const FN_AGE = [
  {k: 'przed', l: 'Przed terminem', s: 'przed terminem', min: -1e9, max: 0, c: 'var(--ok)'},
  {k: 'a', l: '1 do 7 dni po terminie', s: '1-7 dni', min: 1, max: 7, c: 'var(--warn)'},
  {k: 'b', l: '8 do 30 dni po terminie', s: '8-30 dni', min: 8, max: 30, c: 'var(--or)'},
  {k: 'c', l: '31 do 60 dni po terminie', s: '31-60 dni', min: 31, max: 60, c: '#e5533d'},
  {k: 'd', l: 'Ponad 60 dni po terminie', s: 'powyżej 60 dni', min: 61, max: 1e9, c: 'var(--bad)'}
];
const fnAgeOf = d => d == null || d <= 0 ? FN_AGE[0] : FN_AGE.find(b => d >= b.min && d <= b.max) || FN_AGE[4];
const fnAgePill = d => { const k = fnAgeOf(d).k; return k === 'd' ? 'dn' : (k === 'b' || k === 'c') ? 'or' : 'wa'; }; /* pigułka wg tych samych przedziałów co paski FN_AGE */
function fnAging(inv, daysFn, valFn){
  const b = FN_AGE.map(x => ({k: x.k, l: x.l, s: x.s, c: x.c, n: 0, v: 0}));
  inv.forEach(r => { const x = b[FN_AGE.indexOf(fnAgeOf(daysFn(r)))]; x.n++; x.v += Math.max(0, valFn(r) || 0); }); /* nadpłata (kwota ujemna) nie zmniejsza paska */
  return {b, n: inv.length, total: b.reduce((a, x) => a + x.v, 0)};
}

/* ---------- KOSZTY: jedna definicja pełnego wyniku (ta sama liczba co w Dashboardzie finansowym) ---------- */
/* PROWIZJE sprzedawcy i settera z bazy Prowizje: suma kwot netto z umów podpisanych w okresie [from, to]; null, gdy baza jest pusta.
   Stawki ustawia właściciel (Stan i ustawienia: CFG.prowSprz, CFG.prowSetter), prowizja = stawka × podstawa (wartość sprzedaży netto) i przelicza się wszędzie od razu; dla danych z CRM obowiązują stawki zapisane w CRM przy transakcji (kwota z wiersza).
   Pole Rola: Sprzedawca albo Setter; wiersze bez roli traktuję jak prowizję settera. */
const fnProwRola = r => /sprzedaw/i.test(String(r['Rola'] || '')) ? 'sprz' : 'setter';
const fnStw = rola => (D && D.crm) ? 'wg CRM' : (rola === 'sprz' ? CFG.prowSprz : CFG.prowSetter) + '%'; /* stawka do opisów */
const fnStwR = r => (D && D.crm && r['Stawka']) ? r['Stawka'] : fnStw(fnProwRola(r));
function fnProwKw(r){
  if(D && D.crm) return nn(r['Kwota prowizji']) || 0;
  const b = nn(r['Podstawa']); if(b == null) return nn(r['Kwota prowizji']) || 0;
  return b * (fnProwRola(r) === 'sprz' ? CFG.prowSprz : CFG.prowSetter) / 100;
}
function fnProw(from, to){
  const rows = R('prowizje'); if(!rows || !rows.length) return null;
  const o = {sprz: 0, setter: 0, razem: 0, n: 0};
  rows.forEach(r => { const d = d10(r['Data podpisania']); if(!d || d < from || d > to) return; const v = fnProwKw(r); o[fnProwRola(r)] += v; o.n++; });
  o.razem = o.sprz + o.setter; return o;
}
function fnProwDo(){
  const rows = R('prowizje'); if(!rows || !rows.length) return null;
  const x = rows.filter(r => !/Wypłacona/i.test(String(r['Status'] || '')));
  const wn = x.some(r => r['Wypłacalna teraz'] != null); /* źródło CRM: do wypłaty tylko część proporcjonalna do wpłat klientów */
  return {kwota: sum(x, r => (wn ? nn(r['Wypłacalna teraz']) : fnProwKw(r)) || 0), n: x.length, wn};
}
/* Które wiersze bazy Koszty NIE wchodzą do kosztów łącznych: (1) faktury za reklamy w miesiącach, w których są wydatki z Mety (bez podwójnego liczenia),
   (2) wynagrodzenia i prowizje, jeśli mają własne bazy (Wynagrodzenia, Prowizje), z których je liczę. Jedna reguła dla serii, Struktury kosztów i strony Koszty firmy. */
const fnMetaMonths = () => { const s = new Set(); try { metaLeadRows().forEach(x => { if(x.wydatki > 0) s.add(String(x.d).slice(0, 7)); }); } catch(e){} return s; };
function fnKosztRowRole(r, metaMon){
  const cat = arr(r['Kategoria']).join(' '), d = d10(r['Data']);
  if(d && metaMon.has(d.slice(0, 7)) && FN_ADS_RE.test(cat)) return 'ads';
  if((/wynagr/i.test(cat) && R('wynagrodzenia').length) || (/prowiz/i.test(cat) && R('prowizje').length) || /realiz/i.test(cat)) return 'pay'; /* realizację liczę z procentu ustawionego przez właściciela */
  return null;
}
function fnCostParts(id){
  let t = null, p = null;
  try { t = NFPM.totals(id); p = NFPM.period(id); } catch(e){}
  if(!t || !t.any || t.koszty == null || !p) return null;
  const metaOn = (t.reklamy || 0) > 0;
  const inP = r => { const d = d10(r['Data']); return d && d >= p.from && d <= p.to; };
  const bazaAll = sum(R('koszty').filter(inP), nettoPLN); /* cała baza Koszty w okresie */
  const mm = fnMetaMonths(), rows = R('koszty').filter(inP);
  const adsIn = metaOn ? sum(rows.filter(r => fnKosztRowRole(r, mm) === 'ads'), nettoPLN) : 0; /* faktury za reklamy w bazie, zastępowane wydatkami z Mety */
  const payEx = sum(rows.filter(r => fnKosztRowRole(r, mm) === 'pay'), nettoPLN); /* wynagrodzenia i prowizje wpisane w Koszty, liczone z własnych baz */
  const baza = bazaAll - adsIn - payEx, rek = t.reklamy || 0, reszta = Math.max(0, t.koszty - baza - rek);
  const pw = fnProw(p.from, p.to), real = (CFG.realizacja || 0) / 100 * fnNetW(t.wplacone || 0);
  return {total: t.koszty, real, baza, bazaAll, adsIn, payEx, reklamy: rek, reszta, prow: pw ? Math.min(pw.razem, reszta) : 0, from: p.from, to: p.to, name: p.name};
}

function fnTable(rowsDef, S, cols, selKey, clickable){
  const hd = `<tr>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr>`;
  return `<div style="overflow:auto"><table class="${clickable ? 'fn-row' : ''}">${hd}${rowsDef.map(r => `<tr ${clickable ? `data-fnp="${r.key}"` : ''} class="${r.key && r.key === selKey ? 'on' : ''} ${r.tot ? 'fn-tot' : ''}">${cols.map((c, i) => `<td>${i === 0 ? esc(r.l) : r.nodata ? '–' : c[1](r.s, r)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}

function fnView(kind){
  if(!D) return '';
  const S = buildSeries(), key = FN.okres;
  const fin = kind === 'fin';
  const title = fin ? 'Kasa wg okresów' : 'Zgłoszenia wg okresów';
  const sub = fin ? 'Ile mamy kasy: dziś, w tym tygodniu, miesiącu, kwartale, roku i w kilku latach. Kliknij okres, żeby go sprawdzić.' : 'Ile mamy zgłoszeń (leadów) i co z nich wychodzi. Kliknij okres, żeby go sprawdzić.';
  const head0 = `<div class="top"><div><h1>${title}</h1><p>${sub}${S.demo ? ' <span class="pill or">tryb demo, dane przykładowe</span>' : ''}</p></div></div>`;
  const r = fnRange(key, S), cur = fnSum(S, r.from, r.to);
  const bar = fnPeriodBar() + fnScope(key, r);
  const keyF = fin ? ['wplacone','zafakturowane','zakontraktowane','koszty'] : ['leady','zapisy','rozmowy','klienci'];
  const real = S.demo ? cur.any : keyF.some(k => Math.abs(cur.s[k]) > 1e-9);
  if(S.empty || !real) return head0 + bar + fnEmpty() + (window.hmSalesBlocks && !fin ? window.hmSalesBlocks(false) : '') + (window.hmFinExtra && fin && R('faktury').length ? window.hmFinExtra() : '');
  const prev = r.pf ? fnSum(S, r.pf, r.pt) : null, ps = prev && prev.any ? prev.s : null, s = cur.s;
  const money = fmt => fmt;
  let out = head0 + bar;
  const dz = (a, b, m, hg) => ps ? fnDelta(a, b, m, key, hg) : '';
  if(fin){
    const st = fnStan(S);
    out += `<div class="fn-big">
      <div class="fn-hero"><small>Wpłacone w okresie</small><b>${zl(s.wplacone)}</b><span class="fn-cap">Tyle pieniędzy realnie wpłynęło na konto.</span>${dz(s.wplacone, ps && ps.wplacone, true)}</div>
      <div class="fn-hero"><small>Do wpłaty (stan na dziś)</small><b>${st.doWplaty == null ? '–' : zl(st.doWplaty)}</b><span class="fn-cap">Tylko faktury wystawione i jeszcze nieopłacone${st.poTerminie ? ', w tym po terminie ' + zl(st.poTerminie) : ''}.</span></div>
      ${st.niewystawione > 0 ? `<div class="fn-hero"><small>Do zafakturowania (stan na dziś)</small><b>${zl(st.niewystawione)}</b><span class="fn-cap">Raty i faktury jeszcze niewystawione. Nie wchodzą do kwoty Do wpłaty.</span></div>` : ''}</div>
    <div class="tiles fn-tiles">
      ${tile('Zakontraktowane', zl(s.zakontraktowane), 'wartość podpisanych umów', '')}
      ${tile('Zafakturowane', zl(s.zafakturowane), 'wystawione faktury', '')}
      ${tile('Koszty', zl(fnCosts(s)), 'pełny wynik, w tym reklamy ' + zl(s.reklamy), '')}
      ${(() => { const pw = fnProw(r.from, r.to); return pw ? tile('Prowizje (sprzedawca i setter)', zl(pw.razem), 'sprzedawca ' + zl(pw.sprz) + ' · setter ' + zl(pw.setter) + ', netto, wliczone w koszty', '') : tile('Prowizje (sprzedawca i setter)', '–', 'brak danych o prowizjach', ''); })()}
      ${tile('Zysk (netto)', `<span style="color:${s.zysk < 0 ? 'var(--bad)' : 'inherit'}">${zl(s.zysk)}</span>`, 'wpłacone netto ' + zl(fnNetW(s.wplacone)) + ' minus koszty ' + zl(fnCosts(s)), '')}
      ${(() => { if(!window.NFPM || !NFPM.convRange || typeof skTileC !== 'function') return ''; let cv = null; try { cv = NFPM.convRange(r.from, r.to); } catch(e){} return skTileC('Skuteczność rozmów', cv); })()}
    </div>` + (window.hmFinExtra ? window.hmFinExtra() : '');
  } else {
    const cpl = fnCpl(s);
    out += `<div class="fn-big"><div class="fn-hero"><small>Zgłoszenia (leady) w okresie</small><b>${num(s.leady)}</b><span class="fn-cap">Tyle osób zostawiło dane: z reklam i spoza reklam razem.</span>${dz(s.leady, ps && ps.leady, false)}</div></div>
    <div class="tiles fn-tiles">
      ${tile('Z reklam', num(s.leadyReklamy), 'zgłoszenia z Mety', '')}
      ${tile('Spoza reklam', num(s.leadyOrg), 'strona, polecenia, inne', '')}
      ${hasCallData() ? tile('Rozmowy umówione', num(s.zapisy), 'zapisy na rozmowę', '') : tile('Rozmowy umówione', '–', 'brak danych', '', {desc: NO_CALLS_TIP})}
      ${hasCallData() ? tile('Rozmowy odbyte', num(s.rozmowy), 'rozmowy, które się odbyły', '') : tile('Rozmowy odbyte', '–', 'brak danych', '', {desc: NO_CALLS_TIP})}
      ${(() => { if(!window.NFPM || !NFPM.convRange) return ''; let cv = null, pv = null; try { cv = NFPM.convRange(r.from, r.to); pv = r.pf ? NFPM.convRange(r.pf, r.pt) : null; } catch(e){} const dl = cv && cv.ok && pv && pv.ok ? NFPM.delta(cv.pct, pv.pct, {pp: true, when: FN_PREV[key]}).html : ''; return typeof skTileC === 'function' ? skTileC('Skuteczność rozmów', cv, '', null, dl) : ''; })()}
      ${tile('Nowi klienci', num(s.klienci), 'zakontraktowane ' + zl(s.zakontraktowane), '')}
      ${tile('Koszt zgłoszenia', cpl == null ? '–' : zl2(cpl), 'wydatki na reklamy podzielone przez zgłoszenia z reklam', '')}
    </div>` + (window.hmSalesBlocks ? window.hmSalesBlocks(true, S, r, key, cur, prev) : '');
  }
  /* tabela wszystkie okresy */
  const cols = fin
    ? [['Okres', 0], ['Wpłacone', s => zl(s.wplacone)], ['Zafakturowane', s => zl(s.zafakturowane)], ['Zakontraktowane', s => zl(s.zakontraktowane)], ['Koszty', s => zl(fnCosts(s))], ['w tym prowizje', (s, row) => { const pw = row && row.from ? fnProw(row.from, row.to) : null; return pw ? zl(pw.razem) : '–'; }], ['Zysk', s => `<span style="color:${s.zysk < 0 ? 'var(--bad)' : 'inherit'}">${zl(s.zysk)}</span>`]]
    : [['Okres', 0], ['Zgłoszenia', s => num(s.leady)], ['Z reklam', s => num(s.leadyReklamy)], ['Rozmowy umówione', s => hasCallData() ? num(s.zapisy) : '–'], ['Rozmowy odbyte', s => hasCallData() ? num(s.rozmowy) : '–'], ['Nowi klienci', s => num(s.klienci)], ['Skuteczność rozmów', s => fnSkCell(s)], ['Koszt zgłoszenia', s => { const c = fnCpl(s); return c == null ? '–' : zl2(c); }]];
  const allRows = FN_ROWS.map(p => { const rg = fnRange(p[0], S), c = fnSum(S, rg.from, rg.to); return {key:p[0], l:p[1], s:c.s, nodata:!c.any && !!S.demo, from:rg.from, to:rg.to}; });
  out += `<div class="card fn-card"><h3>Wszystkie okresy naraz</h3><div class="sub">Kliknij wiersz, żeby zobaczyć ten okres szczegółowo.</div>${fnTable(allRows, S, cols, key, true)}</div>`;
  /* rozbicie */
  const br = fnBreak(key, r), rows = br.rows.map(x => { const c = fnSum(S, x.from, x.to); return Object.assign({}, x, {s:c.s, hist:c.hist}); });
  const tot = {l:'Suma', s:cur.s, tot:true, from:r.from, to:r.to};
  const bcol = cols.slice(); bcol[0] = [br.mode === 'dni' ? 'Dzień' : br.mode === 'mies' ? 'Miesiąc' : 'Rok', 0];
  const chartKey = fin ? 'wplacone' : 'leady', fmtC = fin ? zl : num;
  let chartRows = rows, chartLabels = rows.map(x => x.sl || x.l);
  let extra = '';
  if(br.mode === 'lata'){
    const qs = [];
    for(let y = +r.from.slice(0, 4); y <= +r.to.slice(0, 4); y++) for(let q = 0; q < 4; q++){ const a = fnQStart(y, q), b = fnMin(fnQEnd(y, q), r.to); if(a > r.to) continue; const c = fnSum(S, a, b); qs.push({l:'Q' + (q + 1) + ' ' + y, s:c.s, from:a, to:b}); }
    chartRows = qs; chartLabels = qs.map(x => x.l.replace(' 20', ' '));
  }
  const hasHist = rows.some(x => x.hist) || chartRows.some(x => fnSum(S, x.from, x.to).hist);
  const legend = (fin ? 'Wpłacone (zł)' : 'Zgłoszenia (leady)') + (br.mode === 'dni' ? ' dzień po dniu' : br.mode === 'mies' ? ' miesiąc po miesiącu' : ' kwartał po kwartale');
  out += `<div class="card fn-card"><h3>Rozbicie: ${esc(FN_NAMES[key].toLowerCase())}</h3>
    <div style="margin-bottom:14px">${fnChart(chartRows.map(x => x.s[chartKey]), chartLabels, fmtC, legend, chartRows.map(x => br.mode === 'dni' ? NFPTip.day(x.from) : br.mode === 'mies' ? NFPTip.month(x.from) : br.mode === 'lata' ? NFPTip.quarter(x.from) : x.l),
      chartRows.map(x => fin ? [{l: 'Zafakturowane', v: zl(x.s.zafakturowane)}, {l: 'Koszty', v: zl(fnCosts(x.s))}, {l: 'Zysk', v: zl(x.s.zysk)}] : [{l: 'Z reklam', v: num(x.s.leadyReklamy)}, {l: 'Rozmowy umówione', v: hasCallData() ? num(x.s.zapisy) : '–'}, {l: 'Nowi klienci', v: num(x.s.klienci)}]))}</div>
    ${fnTreeTable(key, r, S, bcol, tot, bcol[0][0])}
    ${hasHist ? '<div class="fn-hist">Starsze miesiące to dane historyczne (przykład), bez podziału na dni.</div>' : ''}
    <div style="margin-top:12px"><button class="btn" data-fncsv="${kind}">Pobierz CSV tego rozbicia</button></div></div>`;
  if(!fin) out += fnSources(S, r);
  return out;
}

/* źródła zgłoszeń */
const FN_SRC = ['Facebook','Instagram','Formularz www','Polecenie','LinkedIn','Inne'];
function fnSrcOf(l){
  return srcCanon(l.zrodlo); /* wspólne rozpoznawanie w app.js */
}
function fnSources(S, r){
  const c = {}; FN_SRC.forEach(k => c[k] = 0); let ok = false;
  if(S.demo){
    const g = fnSum(S, r.from, r.to).s;
    c['Facebook'] += g.leadyFB; c['Instagram'] += g.leadyIG; if(g.leadyFB + g.leadyIG > 0) ok = true;
    leads().forEach(l => { if(l.data && l.data >= r.from && l.data <= r.to){ const k = fnSrcOf(l); if(k !== 'Facebook' && k !== 'Instagram'){ c[k]++; ok = true; } } });
  } else {
    /* NA ŻYWO: każdy lead z CRM raz, wg źródła; Mety nie dokładamy (wszystkie z reklam, CRM = źródło prawdy), żeby „Razem” zgadzało się z liczbą zgłoszeń. */
    leads().forEach(l => { if(l.data && l.data >= r.from && l.data <= r.to){ c[fnSrcOf(l)]++; ok = true; } });
  }
  const tot = FN_SRC.reduce((a, k) => a + c[k], 0);
  if(!ok || !tot) return `<div class="card fn-card"><h3>Skąd są zgłoszenia</h3><div class="note" style="font-size:13.5px">Brak podziału na źródła w tym okresie.</div></div>`;
  return `<div class="card fn-card"><h3>Skąd są zgłoszenia</h3>${fnTable(FN_SRC.map(k => ({l:k, s:{n:c[k], p:c[k] / tot * 100}})).concat([{l:'Razem', s:{n:tot, p:100}, tot:true}]), S, [['Źródło', 0], ['Zgłoszenia', s => num(s.n)], ['Udział', s => dec(s.p, 0) + '%']], null, false)}</div>`;
}

/* wspólny eksport CSV (średnik, przecinek dziesiętny, BOM dla Excela); plik trafia do folderu Pobrane, panel niczego nie zapisuje */
function fnDownloadCsv(name, head, rows){
  const q = v => v == null || v === '' ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : '"' + (/^[=+\-@\t\r]/.test(String(v)) ? "'" : '') + String(v).replace(/"/g, '""') + '"';
  const blob = new Blob(['﻿' + [head.map(q).join(';')].concat(rows.map(r => r.map(q).join(';'))).join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/* CSV rozbicia */
function fnCsv(kind){
  const S = buildSeries(), key = FN.okres, r = fnRange(key, S), br = fnBreak(key, r), fin = kind === 'fin';
  const head = fin ? ['Poziom','Okres','Wpłacone (' + VATM + ')','Zafakturowane (' + VATM + ')','Zakontraktowane (' + VATM + ')','Koszty (netto)','w tym prowizje (netto)','Zysk (netto)'] : ['Poziom','Okres','Zgłoszenia','Z reklam','Spoza reklam','Rozmowy umówione','Rozmowy odbyte','Nowi klienci','Skuteczność rozmów (%)','Koszt zgłoszenia'];
  const line = (l, s, rg) => (fin ? [l, s.wplacone, s.zafakturowane, s.zakontraktowane, fnCosts(s), (pw => pw ? pw.razem : '')(rg ? fnProw(rg.from, rg.to) : null), s.zysk] : [l, s.leady, s.leadyReklamy, s.leadyOrg, s.zapisy, s.rozmowy, s.klienci, (c => c && c.ok ? c.pct : '')(window.NFPM && NFPM.ratio ? NFPM.ratio(s.klienci, s.rozmowy) : null), fnCpl(s) == null ? '' : fnCpl(s)]).map(v => typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : '"' + String(v).replace(/"/g, '""') + '"').join(';');
  const flat = fnFlat(fnTree(key, r, S), 1, []); const rows = flat.map(n => '"' + n.lvl + '";' + line(n.l, fnSum(S, n.from, n.to).s, n)).concat(['"0";' + line('Suma', fnSum(S, r.from, r.to).s, r)]);
  const blob = new Blob(['﻿' + [head.join(';')].concat(rows).join('\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (fin ? 'finanse-' + VATM : 'sprzedaz') + '-' + key + '-' + r.from + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* kafle dla Jarvisa: dziś */
function fnDzis(){
  try {
    const S = buildSeries(), t = fnToday(), c = fnSum(S, t, t);
    return {kasa:c.s.wplacone, leady:c.s.leady, any:c.any};
  } catch(e){ return {kasa:0, leady:0, any:false}; }
}

window.pgFinanse = () => fnView('fin');
window.pgSprzedaz = () => fnView('sp');
window.fnDzis = fnDzis;

document.addEventListener('click', e => {
  const t = e.target.closest('[data-fnp],[data-fncsv],[data-fnx],[data-fnall]'); if(!t) return;
  if(t.dataset.fnx){ FNX.open.has(t.dataset.fnx) ? FNX.open.delete(t.dataset.fnx) : FNX.open.add(t.dataset.fnx); fnOpenSave(); if(S.page === 'finanse' || S.page === 'sprzedaz') render(true); return; }
  if(t.dataset.fnall){ const S2 = buildSeries(), r2 = fnRange(FN.okres, S2); if(t.dataset.fnall === 'open') fnAllIds(FN.okres, r2, S2, []).forEach(id => FNX.open.add(id)); else FNX.open.clear(); fnOpenSave(); if(S.page === 'finanse' || S.page === 'sprzedaz') render(true); return; }
  if(t.dataset.fncsv){ fnCsv(t.dataset.fncsv); return; }
  if(!FN_NAMES[t.dataset.fnp]) return;
  FN.okres = t.dataset.fnp; store.set('fn_okres', FN.okres);
  if(S.page === 'finanse' || S.page === 'sprzedaz') render(true);
});

/* =====================================================================================
   PRZEŁĄCZNIK KWOT: BRUTTO | NETTO (górny pasek) i podpisy „brutto"/„netto" przy kwotach przychodowych.
   Źródło prawdy: VATM / VAT_RATE / fnVat / fnVatNet w app.js; przełącznik zapisuje się w localStorage nfp_vat.
   Brutto: z VAT, tak jak płaci klient. Netto: bez VAT, tak jak liczy się zysk firmy. Koszty są zawsze netto.
   ===================================================================================== */
(function vatUi(){
  const TIP = {h: 'Kwoty: brutto albo netto', n: 'Brutto: z VAT, tak jak płaci klient.\nNetto: bez VAT, tak jak liczy się zysk firmy.\nKoszty są zawsze netto, więc zysk i marża mają sens dopiero w trybie netto (stawka VAT ' + Math.round(VAT_RATE * 100) + '%).'};
  const st = document.createElement('style'); st.id = 'vatCss';
  st.textContent = `html body .topbar .vatseg{order:6;flex:none;display:inline-flex;align-items:center;gap:2px;padding:3px;height:var(--h-ctl);box-sizing:border-box;border-radius:var(--r-pill);background:var(--field);border:1px solid var(--line)}
html body .topbar .vatseg button{height:calc(var(--h-ctl) - 8px);padding:0 12px;border:0;border-radius:var(--r-pill);background:transparent;color:var(--ink-2);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer;white-space:nowrap}
html body .topbar .vatseg button:hover{background:var(--hover)}
html body .topbar .vatseg button[aria-pressed="true"]{background:var(--or);color:var(--on-accent);font-weight:var(--fw-semi)}
html body .topbar .vatseg button:focus-visible{outline:2px solid var(--accent-text);outline-offset:1px}
.vat-bb{display:inline-block;margin-left:8px;font:var(--fw-regular,400) 12px/1.2 var(--font-sans);letter-spacing:0;color:var(--muted,#8a8a8a);white-space:nowrap;vertical-align:baseline}
td .vat-bb{display:block;margin-left:0;font-size:11px}
.vat-b{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:var(--r-pill);background:var(--or2);color:var(--accent-text);font:var(--fw-semi) 10px/1.5 var(--font-sans);letter-spacing:.02em;text-transform:none;vertical-align:middle;white-space:nowrap}
@media(max-width:700px){html body .topbar .vatseg{order:0}}`;
  document.head.appendChild(st);
  function build(){
    return; /* przełącznik brutto/netto wyłączony 2026-12-09: zawsze netto, brutto pod spodem */
    if(document.getElementById('bVat')) return;
    const anchor = document.getElementById('bPokaz'); if(!anchor || !anchor.parentNode) return;
    const g = document.createElement('div'); g.className = 'vatseg'; g.id = 'bVat'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Kwoty: brutto albo netto');
    g.setAttribute('data-tip', JSON.stringify(TIP));
    g.innerHTML = '<button type="button" data-vat="brutto">Brutto</button><button type="button" data-vat="netto">Netto</button>';
    anchor.parentNode.insertBefore(g, anchor);
    sync();
  }
  function sync(){ document.querySelectorAll('#bVat button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vat === VATM))); document.documentElement.dataset.vat = VATM; }
  document.addEventListener('click', e => {
    const b = e.target.closest('#bVat button'); if(!b) return;
    const m = b.dataset.vat === 'netto' ? 'netto' : 'brutto'; if(m === VATM) return;
    VATM = m; store.set('vat', m); sync();
    if(D){ try { render(true); } catch(er){ console.error(er); } }
  });

  /* podpisy: przy etykietach kwot przychodowych mała pigułka „brutto" albo „netto" */
  const REV = /^(wpłacone|wpłaty|wpłata|zafakturowane|zakontraktowane|sprzedaż|przychód|do wpłaty|po terminie|do zafakturowania|należności|zaległości|średnia wartość|wartość|kasa|lejek|zwrot z reklam|roas|pipeline|wartość szans|ostatnie wpłaty|cash|kalendarz wpływów|wiek zaległości|faktury do przypomnienia|pozostało|w terminie)/i;
  const COST = /^(koszty|zysk|marża|prowizj|wynagrodz|rozliczen)/i;
  const SEL = '.nt-l, .fn-hero small, h3, th, .fd-leg span, .st-leg span, .sd-leg span, .mk3-leg span, .hm-agel small, .fd-agl small';
  let mo = null, busy = false, raf = 0;
  function decorate(){
    raf = 0; const main = document.getElementById('main'); if(!main) return;
    busy = true; if(mo) mo.disconnect();
    try {
      const word = VATM;
      main.querySelectorAll(SEL).forEach(el => {
        if(el.closest('.kk-roas')) return; /* kafel „Zwrot z reklam” w karcie tygodniowej pokazuje brutto i netto, bez podpisu z przełącznika */
        if(el.closest('#simRoot')) return; /* symulator liczy zawsze netto, więc nie dostaje podpisu brutto/netto z przełącznika */
        const old = el.querySelector(':scope > .vat-b'), tx0 = (el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.nodeValue : el.textContent || '').trim();
        const w2 = COST.test(tx0) ? 'netto' : word; /* koszty są zawsze netto */
        if(old){ if(old.textContent !== w2) old.textContent = w2; return; }
        if(el.children.length > 2 && el.tagName !== 'TH') return;
        const t = (el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.nodeValue : el.textContent || '').trim();
        if(!t || t.length > 60 || !(REV.test(t) || COST.test(t))) return;
        if(el.tagName === 'H3' || el.tagName === 'TH'){ const box = el.tagName === 'TH' ? el.closest('table') : el.closest('.card,.mk3-card,.fd-card,.sd-card,.hm-card,.st-card'); if(box && box.textContent.indexOf('zł') < 0) return; } /* nagłówek bez kwot (np. liczby sztuk) nie dostaje podpisu */
        const s = document.createElement('span'); s.className = 'vat-b'; s.textContent = w2; s.setAttribute('aria-label', 'kwoty ' + w2);
        el.appendChild(s);
      });
      try { decorateB(main); } catch(e){ console.error(e); }
    } finally { if(mo) mo.observe(main, {childList: true, subtree: true}); busy = false; }
  }
  /* BRUTTO OBOK NETTO (Bart 2026-12-09): przy każdej kwocie przychodowej netto stoi obok mała kwota brutto.
     Koszty, zysk, marża, prowizje i wynagrodzenia zostają tylko netto (brutto nie ma tam sensu). */
  const REVB = /^(wpłacone|wpłaty|wpłata|zafakturowane|zakontraktowane|sprzedaż|przychód|do wpłaty|po terminie|do zafakturowania|do wystawienia|wystawione|należności|zaległości|przed terminem|\d+ do \d+ dni po terminie|ponad \d+ dni|w terminie|pozostało|kwota$|netto pln|średnia wartość|wartość umów|wartość sprzedaży)/i;
  const NOB = /(prowizj|wynagrodz|koszt|zysk|marża|rozliczen)/i;
  const numOf = t => { const m = String(t || '').replace(/ | /g, ' ').match(/^\s*(-?[\d ]+(?:,\d+)?)\s*zł\s*$/); return m ? parseFloat(m[1].replace(/ /g, '').replace(',', '.')) : null; };
  function addB(el){
    if(!el) return; const old = el.querySelector(':scope > .vat-bb');
    const base = old ? el.dataset.vn : null;
    const txt = old ? null : el.textContent; const n = old ? parseFloat(base) : numOf(txt);
    if(n == null || isNaN(n)) return;
    const s = old || document.createElement('span'); s.className = 'vat-bb';
    const v = zl(n * (1 + VAT_RATE)) + ' brutto'; if(s.textContent !== v) s.textContent = v;
    if(!old){ el.dataset.vn = String(n); el.appendChild(s); }
  }
  const lbl = el => ((el && el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.nodeValue : (el && el.textContent) || '')).trim();
  function decorateB(main){
    if(main.querySelector('#simRoot')) return;
    main.querySelectorAll('.nt').forEach(t => { const l = lbl(t.querySelector('.nt-l')); if(REVB.test(l) && !NOB.test(l)) addB(t.querySelector('.nt-v')); });
    main.querySelectorAll('.fn-hero, .hm-agel > div').forEach(h => { const l = lbl(h.querySelector('small')); if(REVB.test(l) && !NOB.test(l)) addB(h.querySelector(':scope > b')); });
    main.querySelectorAll('table').forEach(tb => {
      const hr = tb.querySelector('thead tr') || tb.querySelector('tr'); if(!hr) return;
      const cols = []; [...hr.children].forEach((th, i) => { const l = lbl(th); if(REVB.test(l) && !NOB.test(l)) cols.push(i); });
      if(!cols.length) return;
      tb.querySelectorAll('tr').forEach(tr => { if(tr === hr) return; cols.forEach(i => { const c = tr.children[i]; if(c && c.tagName === 'TD') addB(c); }); });
    });
  }
  function schedule(){ if(!raf) raf = requestAnimationFrame(decorate); }
  function start(){
    build(); sync();
    const main = document.getElementById('main'); if(!main) return;
    mo = new MutationObserver(() => { if(!busy) schedule(); });
    mo.observe(main, {childList: true, subtree: true}); schedule();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ---------- ROZLICZENIA: kto ile zarobił (prowizje sprzedawcy i setterów, wynagrodzenia stałe) ---------- */
const RZ_PER = [['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['tydzien', 'Ten tydzień'], ['miesiac', 'Ten miesiąc'], ['pmiesiac', 'Poprzedni miesiąc'], ['kwartal', 'Kwartał'], ['rok', 'Rok'], ['lata', 'Cały okres']];
const RZ = {okres: store.get('rz_okres', 'miesiac') === 'wszystko' ? 'lata' : store.get('rz_okres', 'miesiac')};
if(!RZ_PER.some(x => x[0] === RZ.okres)) RZ.okres = 'miesiac';
/* zakres dat wybranego okresu (wspólny dla stron Rozliczenia i Wynagrodzenia) */
function rzRange(){
  let from = '2000-01-01', to = fnToday(), label = 'cała historia danych', name = 'Cały okres';
  if(RZ.okres !== 'lata'){ const p = NFPM.period(RZ.okres); if(p){ from = p.from; to = p.to; label = p.label; name = p.name; } }
  return {from, to, label, name};
}
const rzBar = () => `<div class="st-per">${RZ_PER.map(b => `<button type="button" data-rz-okres="${b[0]}" class="${RZ.okres === b[0] ? 'on' : ''}" aria-pressed="${RZ.okres === b[0]}">${b[1]}</button>`).join('')}</div>`;
window.pgRozliczenia = function(){
  if(!D) return '';
  const P = R('prowizje'), W = R('wynagrodzenia');
  const rg = rzRange(), from = rg.from, to = rg.to, label = rg.name + ': ' + rg.label;
  const bar = rzBar();
  const intro = head('Rozliczenia: kto ile zarobił', 'Wynagrodzenie sprzedawcy i setterów to wyłącznie prowizja od wartości sprzedaży (kwoty netto): sprzedawca ' + fnStw('sprz') + ', setter ' + fnStw('setter') + '. Tu widzisz, kto ile dostał i ile jeszcze czeka na wypłatę. ' + (D.demo ? '<span class="pill or">tryb demo, dane przykładowe</span>' : ''));
  if(!P.length && !W.length) return intro + bar + '<div class="empty"><b>Brak danych o prowizjach i wynagrodzeniach</b><br>Bazy Prowizje i Wynagrodzenia w Notion są puste albo jeszcze ich nie pobrano. Zer nie pokazuję, bo udawałyby dane.</div>';
  const inR = P.filter(r => { const d = d10(r['Data podpisania']); return d && d >= from && d <= to; });
  const kw = r => fnProwKw(r), paid = r => /Wypłacona/i.test(String(r['Status'] || ''));
  const g = {};
  inR.forEach(r => { const rola = fnProwRola(r), os = r['Setter'] || '–', k = os + '|' + rola; const x = g[k] || (g[k] = {os, rola, n: 0, baza: 0, kw: 0, wyp: 0}); x.n++; x.baza += nn(r['Podstawa']) || 0; x.kw += kw(r); x.wyp += r['Wypłacono'] != null ? (nn(r['Wypłacono']) || 0) : (paid(r) ? kw(r) : 0); });
  const people = Object.values(g).sort((a, b) => b.kw - a.kw);
  const tot = people.reduce((a, x) => { a.n += x.n; a.kw += x.kw; a.wyp += x.wyp; return a; }, {n: 0, kw: 0, wyp: 0});
  const sprz = sum(people.filter(x => x.rola === 'sprz'), x => x.kw), set = sum(people.filter(x => x.rola === 'setter'), x => x.kw), hasWn = inR.some(r => r['Wypłacalna teraz'] != null), doW = hasWn ? sum(inR, r => nn(r['Wypłacalna teraz']) || 0) : tot.kw - tot.wyp;
  /* wynagrodzenia stałe: miesiące z okresu */
  const mfrom = from.slice(0, 7), mto = to.slice(0, 7);
  const wRows = W.filter(r => { const m = String(r['Miesiąc'] || '').slice(0, 7); return m && m >= mfrom && m <= mto; });
  /* kwota miesiąca liczona proporcjonalnie do dni okresu, tak samo jak w Rozliczeniu okresu i strukturze kosztów (monthFrac) */
  const wg = {}; wRows.forEach(r => { const m = String(r['Miesiąc'] || '').slice(0, 7), fr = (typeof monthFrac === 'function') ? monthFrac(m, from, to) : 1; if(!(fr > 0)) return; const k = r['Osoba'] || r['Nazwa'] || '–'; const x = wg[k] || (wg[k] = {os: k, rola: r['Rola'] || '', n: 0, kw: 0}); x.n++; x.kw += (nn(r['Kwota']) || 0) * fr; });
  const fixed = Object.values(wg).sort((a, b) => b.kw - a.kw), fixedSum = sum(fixed, x => x.kw);
  /* wiersze umów: jedna linia na umowę z podziałem na sprzedawcę i settera */
  const deals = {};
  inR.forEach(r => { const k = (Array.isArray(r['Firma']) ? r['Firma'][0] : r['Firma']) + '|' + d10(r['Data podpisania']); const x = deals[k] || (deals[k] = {d: d10(r['Data podpisania']), firma: rel(r['Firma'], firmMap()), baza: nn(r['Podstawa']) || 0, sp: 0, spOs: '', se: 0, seOs: '', wyp: true}); if(fnProwRola(r) === 'sprz'){ x.sp += kw(r); x.spOs = r['Setter'] || ''; } else { x.se += kw(r); x.seOs = r['Setter'] || ''; } if(!paid(r)) x.wyp = false; });
  const dl = Object.values(deals).sort((a, b) => b.d.localeCompare(a.d));
  const stile = (l, v, s2) => tile(l, zl(v), s2);
  const tiles = `<div class="tiles">${stile('Prowizje razem', tot.kw, num(tot.n) + ' ' + plu(tot.n, 'pozycja', 'pozycje', 'pozycji') + ', ' + num(dl.length) + ' ' + plu(dl.length, 'umowa', 'umowy', 'umów'))}${stile('Sprzedawca (' + fnStw('sprz') + ')', sprz, 'wartość sprzedaży netto × ' + fnStw('sprz'))}${stile('Setterzy (' + fnStw('setter') + ')', set, 'wartość sprzedaży netto × ' + fnStw('setter'))}${stile('Do wypłaty', doW, hasWn ? 'wypłacalne teraz (od realnych wpłat), wypłacone: ' + zl(tot.wyp) : 'wypłacone: ' + zl(tot.wyp))}${stile('Wynagrodzenia stałe', fixedSum, 'zlecenia i obsługa, bez prowizji; niepełny miesiąc liczony proporcjonalnie do dni')}</div>`;
  const lead = `<div class="card"><b>${esc(label)}:</b> prowizje wyniosły <b>${zl(tot.kw)}</b> (sprzedawca ${zl(sprz)}, setterzy ${zl(set)}), z tego wypłacone ${zl(tot.wyp)}, <b>do wypłaty ${zl(doW)}</b>${hasWn ? ' (wypłacalne teraz; reszta czeka na wpłaty klientów)' : ''}. Do tego wynagrodzenia stałe ${zl(fixedSum)}. <b>Razem na ludzi: ${zl(tot.kw + fixedSum)}</b> (kwoty netto).</div>`;
  const pTable = people.length ? table([['Osoba', r => sn(r.os)], ['Rola', r => r.razem ? '' : esc(r.rola === 'sprz' ? 'Sprzedawca' : 'Setter')], ['Umowy', r => num(r.n)], ['Podstawa (netto)', r => zl(r.baza)], ['Stawka', r => r.razem ? '' : fnStw(r.rola)], ['Prowizja', r => '<b>' + zl(r.kw) + '</b>'], ['Wypłacone', r => zl(r.wyp)], ['Do wypłaty', r => zl(r.kw - r.wyp)]], people.concat([{os: 'Razem', rola: '', n: dl.length, baza: sum(people.filter(x => x.rola === 'sprz'), x => x.baza), kw: tot.kw, wyp: tot.wyp, razem: true}])) : empty('Brak prowizji w tym okresie', 'W wybranym okresie nie podpisano umów z prowizją.');
  const dTable = dl.length ? table([['Data', r => esc(r.d)], ['Firma', r => sn(r.firma)], ['Podstawa (netto)', r => zl(r.baza)], ['Sprzedawca', r => sn(r.spOs || '–') + ' ' + zl(r.sp)], ['Setter', r => r.seOs ? sn(r.seOs) + ' ' + zl(r.se) : '<span class="note">bez settera</span>'], ['Razem prowizji', r => '<b>' + zl(r.sp + r.se) + '</b>'], ['Status', r => r.wyp ? 'wypłacona' : 'do wypłaty']], dl.slice(0, 60)) : '';
  const fTable = fixed.length ? table([['Osoba', r => sn(r.os)], ['Rola', r => esc(r.rola)], ['Miesięcy', r => num(r.n)], ['Kwota', r => zl(r.kw)]], fixed.concat([{os: 'Razem', rola: '', n: '', kw: fixedSum}])) : empty('Brak wynagrodzeń stałych', 'W tym okresie nie ma wypłat stałych.');
  window.__rzCsv = {name: 'rozliczenia-' + RZ.okres + '-' + from + '.csv', head: ['Sekcja', 'Osoba / Firma', 'Rola', 'Data', 'Umowy', 'Podstawa netto', 'Stawka', 'Kwota', 'Wypłacone', 'Do wypłaty'], rows: people.map(x => ['Prowizje wg osoby', x.os, x.rola === 'sprz' ? 'Sprzedawca' : 'Setter', '', x.n, x.baza, fnStw(x.rola), x.kw, x.wyp, x.kw - x.wyp]).concat(dl.map(x => ['Umowa po umowie', x.firma, 'Sprzedawca ' + (x.spOs || '') + (x.seOs ? ' / setter ' + x.seOs : ''), x.d, 1, x.baza, fnStw('sprz') + ' + ' + (x.seOs ? fnStw('setter') : '0%'), x.sp + x.se, x.wyp ? x.sp + x.se : 0, x.wyp ? 0 : x.sp + x.se])).concat(fixed.map(x => ['Wynagrodzenie stałe', x.os, x.rola, '', x.n, '', '', x.kw, '', '']))};
  const csvBtn = '<div style="margin:0 0 12px"><button class="btn" data-rz-csv="1">Pobierz CSV (' + esc(rg.name) + ')</button></div>';
  return intro + bar + csvBtn + tiles + lead +
    `<div class="card"><h3>Kto ile zarobił na prowizjach</h3><div class="sub">Prowizja = stawka × wartość sprzedaży netto z umów podpisanych w okresie. Sprzedawca dostaje ${fnStw('sprz')} każdej sprzedaży, setter ${fnStw('setter')} sprzedaży ze swoich zapisów.</div>${pTable}</div>` +
    `<div class="card"><h3>Umowa po umowie</h3><div class="sub">Dla każdej umowy: komu ile poszło. ${dl.length > 60 ? 'Pokazuję 60 najnowszych z ' + dl.length + '.' : ''}</div>${dTable}</div>` +
    `<div class="card"><h3>Wynagrodzenia stałe (poza prowizjami)</h3><div class="sub">Zlecenia i obsługa klienta w miesiącach z wybranego okresu.</div>${fTable}</div>`;
};
ROUTES.rozliczenia = () => window.pgRozliczenia();
document.addEventListener('click', e => { const b = e.target.closest('[data-rz-okres]'); if(!b) return; RZ.okres = b.dataset.rzOkres; store.set('rz_okres', RZ.okres); if(typeof render === 'function') render(true); });

/* ---------- WYNAGRODZENIA: wybór okresu jak na reszcie platformy; stałe wypłaty proporcjonalnie do dni, prowizje wg daty podpisania umowy ---------- */
window.pgWynagrodzenia = function(){
  if(!D) return '';
  const W = R('wynagrodzenia'), P = R('prowizje');
  const intro = head('Wynagrodzenia', 'Wypłaty stałe (zlecenia, obsługa) i prowizje sprzedawcy oraz setterów w wybranym okresie, kwoty netto. ' + (D.demo ? '<span class="pill or">tryb demo, dane przykładowe</span>' : ''));
  const bar = rzBar();
  if(!W.length && !P.length) return intro + bar + '<div class="empty"><b>Brak danych o wynagrodzeniach i prowizjach</b><br>Bazy Wynagrodzenia i Prowizje w Notion są puste albo jeszcze ich nie pobrano. Zer nie pokazuję, bo udawałyby dane.</div>';
  const rg = rzRange(), from = rg.from, to = rg.to;
  const fr = r => { const m = String(r['Miesiąc'] || '').slice(0, 7); return m && typeof monthFrac === 'function' ? monthFrac(m, from, to) : 0; };
  const wRows = W.filter(r => fr(r) > 0).map(r => ({r, fr: fr(r), kw: (nn(r['Kwota']) || 0) * fr(r)}));
  const wSum = sum(wRows, x => x.kw);
  const pRows = P.filter(r => { const d = d10(r['Data podpisania']); return d && d >= from && d <= to; });
  const pk = r => fnProwKw(r);
  const pSprz = sum(pRows.filter(r => fnProwRola(r) === 'sprz'), pk), pSet = sum(pRows.filter(r => fnProwRola(r) === 'setter'), pk), pAll = pSprz + pSet;
  const tiles = `<div class="tiles">${tile('Wynagrodzenia stałe', zl(wSum), num(wRows.length) + ' ' + plu(wRows.length, 'wypłata', 'wypłaty', 'wypłat') + ', niepełny miesiąc proporcjonalnie do dni')}${tile('Prowizje sprzedawców', zl(pSprz), fnStw('sprz') + ' wartości sprzedaży (netto)')}${tile('Prowizje setterów', zl(pSet), fnStw('setter') + ' wartości sprzedaży (netto)')}${tile('Prowizje razem', zl(pAll), num(pRows.length) + ' ' + plu(pRows.length, 'pozycja', 'pozycje', 'pozycji'))}${tile('Razem na ludzi', zl(wSum + pAll), 'stałe + prowizje (netto)')}</div>`;
  const wTable = wRows.length ? table([['Osoba', x => sn(x.r['Osoba'] || x.r['Nazwa'] || '–')], ['Rola', x => esc(x.r['Rola'] || '')], ['Typ', x => esc(x.r['Typ'] || '')], ['Miesiąc', x => esc(String(x.r['Miesiąc'] || '').slice(0, 7))], ['Kwota za miesiąc', x => x.r['Osoba'] === 'Razem' ? '' : zl(nn(x.r['Kwota']) || 0)], ['W tym okresie', x => '<b>' + zl(x.kw) + '</b>'], ['Status', x => esc(x.r['Status'] || '')]], wRows.concat([{r: {'Osoba': 'Razem'}, kw: wSum, razem: true}]).map(x => x.razem ? {r: {'Osoba': 'Razem', 'Kwota': ''}, kw: wSum} : x)) : empty('Brak wypłat stałych', 'W tym okresie nie ma wypłat stałych.');
  const pTable = pRows.length ? table([['Data podpisania', r => esc(d10(r['Data podpisania']) || '')], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Rola', r => esc(fnProwRola(r) === 'sprz' ? 'Sprzedawca' : 'Setter')], ['Osoba', r => sn(r['Setter'] || '–')], ['Podstawa (netto)', r => zl(nn(r['Podstawa']) || 0)], ['Stawka', r => esc(fnStwR(r))], ['Prowizja', r => '<b>' + zl(pk(r)) + '</b>'], ['Status', r => esc(r['Status'] || '')], ['Miesiąc wypłaty', r => esc(r['Miesiąc wypłaty'] || '')]], pRows.slice().sort((a, b) => String(d10(b['Data podpisania'])).localeCompare(String(d10(a['Data podpisania'])))).slice(0, 80)) : empty('Brak prowizji w tym okresie', 'W tym okresie nie podpisano umów z prowizją.');
  window.__rzCsv = {name: 'wynagrodzenia-' + RZ.okres + '-' + from + '.csv', head: ['Sekcja', 'Osoba', 'Rola', 'Miesiąc / data podpisania', 'Firma', 'Podstawa netto', 'Stawka', 'Kwota', 'Status'], rows: wRows.map(x => ['Wynagrodzenie stałe', x.r['Osoba'] || x.r['Nazwa'] || '', x.r['Rola'] || '', String(x.r['Miesiąc'] || '').slice(0, 7), '', '', '', x.kw, x.r['Status'] || '']).concat(pRows.map(r => ['Prowizja', r['Setter'] || '', fnProwRola(r) === 'sprz' ? 'Sprzedawca' : 'Setter', d10(r['Data podpisania']) || '', rel(r['Firma'], firmMap()) || '', nn(r['Podstawa']) || 0, fnStwR(r), pk(r), r['Status'] || '']))};
  const csvBtn = '<div style="margin:0 0 12px"><button class="btn" data-rz-csv="1">Pobierz CSV (' + esc(rg.name) + ')</button></div>';
  return intro + bar + csvBtn + `<div class="fd-scope"><b>${esc(rg.name)}</b>: ${esc(rg.label)}. Kto ile zarobił i ile czeka na wypłatę: strona <a data-p="rozliczenia" style="cursor:pointer;color:var(--accent-text)">Rozliczenia</a>.</div>` + tiles +
    `<div class="card"><h3>Wynagrodzenia stałe w okresie</h3>${wTable}</div>` +
    `<div class="card"><h3>Prowizje w okresie</h3><div class="sub">Umowy podpisane w wybranym okresie. ${pRows.length > 80 ? 'Pokazuję 80 najnowszych z ' + pRows.length + '.' : ''}</div>${pTable}</div>`;
};
document.addEventListener('click', e => { const b = e.target.closest('[data-rz-csv]'); if(!b || !window.__rzCsv) return; fnDownloadCsv(window.__rzCsv.name, window.__rzCsv.head, window.__rzCsv.rows); });
