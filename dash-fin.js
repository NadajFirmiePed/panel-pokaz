'use strict';
(function(){
/* =====================================================================================
   Dashboard finansowy (wersja 3), sektor FINANSE. Wywołuje go menu i routing przez window.pgFinDash().
   Liczby biorą się z window.NFPM (metrics.js), czyli z tych samych źródeł co „Kasa wg okresów" (#finanse)
   i Dashboard główny (#start). Dla okresu „Kilka lat" (którego NFPM nie ma) liczę sumy tym samym fnSum()
   i tą samą bramką „brak źródła = pusto, nie zero".
   Okres: localStorage nfp_findash_okres, do testów parametr adresu ?fokres=dzis|wczoraj|tydzien|miesiac|pmiesiac|kwartal|rok|lata.
   Style z prefiksem fd-, wstrzykiwane jednokrotnie.
   ZAŁOŻENIA (widoczne też na stronie):
   - Marża = zysk / wpłacone, procent tylko od progu 10 000 zł wpłaconych w okresie (nadpisanie: nfp_cfg.minMarza).
   - Prognoza wpływów: otwarte faktury i raty jeszcze niewystawione, skorygowane o skuteczność płatności z ostatnich 12 miesięcy.
   - Struktura kosztów: kategorie z Notion (Koszty) + reklamy z Mety; w trybie demo także wynagrodzenia i prowizje
     (bo w danych demo wchodzą do kosztów łącznych). Różnicę do kosztów z NFPM pokazuję jako „Pozostałe", nie ukrywam.
   ===================================================================================== */

const PER = [['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['tydzien', 'Ten tydzień'], ['miesiac', 'Ten miesiąc'], ['pmiesiac', 'Poprzedni miesiąc'], ['kwartal', 'Kwartał'], ['rok', 'Rok'], ['lata', 'Kilka lat']];
const ALIAS = {tydz: 'tydzien', mies: 'miesiac', pmies: 'pmiesiac', kw: 'kwartal'};
const normP = v => { v = ALIAS[v] || v; return PER.some(p => p[0] === v) ? v : null; };
const FD = {
  okres: (() => { let v = null; try { v = new URLSearchParams(location.search).get('fokres'); } catch(e){} return normP(v) || normP(store.get('findash_okres', 'miesiac')) || 'miesiac'; })(),
  metric: store.get('findash_metric', 'wplacone'),
  open: new Set(), seen: new Set(),
  closed: new Set(Array.isArray(store.get('findash_zwiniete', [])) ? store.get('findash_zwiniete', []) : [])
};
const METRICS = ['wplacone', 'zafakturowane', 'zakontraktowane', 'koszty', 'zysk', 'marza', 'cac', 'skut'];
if(!METRICS.includes(FD.metric)) FD.metric = 'wplacone';

/* ---------- style ---------- */
(function style(){
  if(document.getElementById('fdCss')) return;
  const el = document.createElement('style'); el.id = 'fdCss';
  el.textContent = `.fd-wrap{max-width:1240px}
.fd-say{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:14px 20px;margin:2px 0 var(--gap);font-size:var(--fs-md);line-height:1.5;box-shadow:var(--shadow)}
.fd-say b{font-weight:var(--fw-semi)}.fd-say .fd-al{display:block;margin-top:6px;font-size:var(--fs-base)}
.fd-say .fd-al b{color:var(--bad)}
.fd-say a{color:var(--accent-text);font-weight:var(--fw-semi);cursor:pointer}
.fd-per{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;margin:var(--sp-2) 0 var(--sp-1);border-radius:var(--r-pill);background:var(--field)}
.fd-per button{height:var(--h-ctl-sm);padding:0 var(--sp-4);border:0;border-radius:var(--r-pill);background:transparent;color:var(--ink-2);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.fd-per button:hover{background:var(--hover)}
.fd-per button.on{background:var(--seg-on-bg);color:var(--seg-on-ink);font-weight:var(--fw-semi)}
.fd-scope{color:var(--mut);font-size:var(--fs-sm);margin:var(--sp-2) 2px var(--sp-3)}
.fd-hint{color:var(--mut);font-size:var(--fs-sm);margin:0 2px var(--sp-2)}
.fd-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--gap);margin-bottom:var(--gap)}
.fd-t{appearance:none;font:inherit;color:var(--ink);text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);display:flex;flex-direction:column;gap:3px;min-width:0;cursor:pointer;box-shadow:var(--shadow)}
.fd-t:hover{border-color:color-mix(in srgb,var(--or) 45%,var(--line))}
.fd-t.on{border-color:var(--or);background:color-mix(in srgb,var(--or) 5%,var(--surface))}
.fd-t.st{cursor:default}
.fd-t.st:hover{border-color:var(--line)}
.fd-l{font-size:var(--kpi-label-size);font-weight:var(--fw-medium);color:var(--mut)}
.fd-v{font:var(--fw-semi) var(--kpi-size)/1.15 var(--font-sans);letter-spacing:-.02em;margin:3px 0 2px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.fd-v.neg{color:var(--bad)}
.fd-s{font-size:var(--fs-sm);color:var(--mut);line-height:1.4}
.fd-s b{color:var(--ink);font-weight:var(--fw-semi)}
.fd-dl{margin-top:auto;padding-top:var(--sp-2);font-size:var(--fs-sm);font-weight:var(--fw-semi);line-height:1.4}
.fd-dl .nfpm-d{font-size:var(--fs-sm);font-weight:var(--fw-semi)}
.fd-mut{color:var(--mut);font-weight:var(--fw-medium)}
.fd-ref{display:inline-block;margin-top:3px;font-size:var(--fs-xs);font-weight:var(--fw-semi);color:var(--ink);background:var(--or2);border-radius:var(--r-pill);padding:2px 10px}
.fd-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);margin-bottom:var(--gap);box-shadow:var(--shadow)}
.fd-sh{appearance:none;width:100%;display:flex;align-items:baseline;gap:var(--sp-3);flex-wrap:wrap;text-align:left;background:none;border:0;color:var(--ink);font:inherit;cursor:pointer;padding:14px 18px 2px}
.fd-sh h3{font-size:var(--fs-md);font-weight:var(--fw-semi);margin:0}
.fd-sh .fd-sd{color:var(--mut);font-size:var(--fs-sm);flex:1 1 240px}
.fd-sh .fd-car{color:var(--accent-text);font-weight:var(--fw-semi);font-size:var(--fs-lg);margin-left:auto}
.fd-sb{padding:var(--sp-2) 18px 16px}
.fd-card.shut .fd-sh{padding-bottom:14px}
.fd-two{display:grid;grid-template-columns:1fr 1fr;gap:var(--gap);margin-bottom:var(--gap)}
.fd-two .fd-card{margin-bottom:0}
.fd-set table{width:100%;border-collapse:collapse}.fd-set th{font:var(--fw-semi) var(--fs-xs) var(--font-sans);text-transform:uppercase;letter-spacing:.05em;color:var(--mut);text-align:left;padding:6px 8px;border-bottom:1px solid var(--line)}.fd-set td{padding:8px;border-bottom:1px solid var(--line);font-size:var(--fs-base)}.fd-set .r{text-align:right;font-variant-numeric:tabular-nums}.fd-set .m{color:var(--mut);font-size:var(--fs-sm)}.fd-set tr.sum td{font-weight:var(--fw-semi);background:var(--bg)}.fd-set tr.tot td{font-weight:var(--fw-semi);font-size:var(--fs-md);border-top:2px solid var(--or);color:var(--ok)}.fd-set tr.sum0 td:first-child{font-weight:var(--fw-semi)}
.fd-leg{display:flex;gap:var(--sp-4);flex-wrap:wrap;font-size:var(--fs-sm);color:var(--mut);margin:2px 0 var(--sp-2)}
.fd-leg span{display:inline-flex;align-items:center;gap:var(--sp-2)}
.fd-sw{width:10px;height:10px;border-radius:3px;display:inline-block}
.fd-sw.dash{background:none;border-top:1.5px dashed var(--mut);height:0;width:18px;border-radius:0}
.fd-c1{background:var(--or)}.fd-c2{background:var(--ink)}.fd-c3{background:var(--ok)}.fd-c4{background:var(--bad)}
.fd-svg{width:100%;height:auto;display:block;overflow:visible}
.fd-svg text{font:var(--fs-xs) var(--font-sans);fill:var(--chart-axis)}
.fd-svg .gl{stroke:var(--chart-grid);stroke-width:1}
.fd-svg .z0{stroke:var(--line-strong);stroke-width:1}
.fd-svg .b1{fill:url(#fdBar1)}.fd-svg .b2{fill:url(#fdBar2)}.fd-svg .b3{fill:url(#fdBar3)}
.fd-svg .l1{fill:none;stroke:var(--chart-line);stroke-width:var(--chart-stroke);stroke-linejoin:round;stroke-linecap:round;filter:var(--chart-glow,none)}
.fd-svg .l2{fill:none;stroke:var(--chart-line-2);stroke-width:var(--chart-stroke);stroke-linejoin:round;stroke-linecap:round}
.fd-svg .l3{fill:none;stroke:var(--ok);stroke-width:var(--chart-stroke);stroke-linejoin:round;stroke-linecap:round;filter:drop-shadow(0 2px 6px color-mix(in srgb,var(--ok) 35%,transparent))}
.fd-svg .lp{fill:none;stroke:var(--chart-line-3);stroke-width:1.5;stroke-dasharray:5 5;stroke-linecap:round}
.fd-svg .ar1{fill:url(#nfpArea);stroke:none}
.fd-svg .ar3{fill:url(#fdArea3);stroke:none}
.fd-svg .dot3{fill:var(--ok);stroke:var(--surface);stroke-width:1.5}.fd-svg .dot1{fill:var(--or);stroke:var(--surface);stroke-width:1.5}
.fd-svg .sel{fill:color-mix(in srgb,var(--or) 12%,transparent)}
.fd-svg .fut{fill:color-mix(in srgb,var(--mut) 7%,transparent)}
.fd-svg .hit{fill:transparent}
.fd-svg .hit:hover{fill:color-mix(in srgb,var(--or) 9%,transparent)}
.fd-svg .xs{fill:var(--ink);font-weight:var(--fw-semi)}
.fd-note{font-size:var(--fs-sm);color:var(--mut);line-height:1.45;margin-top:var(--sp-2)}
.fd-note b{color:var(--ink)}
.fd-empty{padding:var(--sp-6);font-size:var(--fs-base);color:var(--mut)}
.fd-fc{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--sp-3);margin:2px 0 var(--sp-3)}
.fd-fc div{border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);background:var(--surface-2)}
.fd-fc small{display:block;color:var(--mut);font-size:var(--fs-sm);font-weight:var(--fw-medium)}
.fd-fc b{display:block;font:var(--fw-semi) 20px/1.15 var(--font-sans);margin:3px 0;font-variant-numeric:tabular-nums}
.fd-fc em{display:block;font-style:normal;font-size:var(--fs-xs);color:var(--mut)}
.fd-cb{display:grid;grid-template-columns:minmax(120px,170px) 1fr auto;gap:var(--sp-3);align-items:center;padding:7px 0;font-size:var(--fs-base)}
.fd-cb .bar{height:8px;border-radius:var(--r-pill);background:var(--field);position:relative;overflow:hidden}
.fd-cb .bar i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or))}
.fd-cb .val{text-align:right;white-space:nowrap;font-size:var(--fs-base);font-variant-numeric:tabular-nums}
.fd-cb .val b{font-weight:var(--fw-semi)}
.fd-cb .val span{color:var(--mut);margin-left:6px}
.fd-ag{display:flex;height:14px;border-radius:var(--r-pill);overflow:hidden;background:var(--field);margin:6px 0 var(--sp-3)}
.fd-ag i{display:block;min-width:3px}
.fd-agl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--sp-3)}
.fd-agl div{font-size:var(--fs-sm)}
.fd-agl small{display:block;color:var(--mut);margin-top:2px}
.fd-agl b{display:block;font:var(--fw-semi) var(--fs-lg)/1.2 var(--font-sans);font-variant-numeric:tabular-nums}
.fd-agl em{font-style:normal;color:var(--mut);font-size:var(--fs-xs)}
.fd-rem{display:flex;flex-direction:column}
.fd-rr{display:grid;grid-template-columns:minmax(0,1.5fr) auto auto minmax(150px,auto);gap:var(--sp-3);align-items:center;padding:var(--sp-3) 0;border-top:1px solid var(--line)}
.fd-rr:first-child{border-top:0}
.fd-rr small{display:block;color:var(--mut);font-size:var(--fs-sm)}
.fd-rr .am{text-align:right;white-space:nowrap;font-weight:var(--fw-semi);font-variant-numeric:tabular-nums}
.fd-rr .ac{text-align:right;font-size:var(--fs-sm)}
.fd-rr .ac .btn{padding:0 var(--sp-3)}
.fd-tb{overflow:auto}
.fd-tb table{width:100%;border-collapse:collapse;font-size:var(--fs-base)}
.fd-tb th{text-align:right;font-weight:var(--fw-semi);color:var(--mut);font-size:var(--fs-xs);padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
.fd-tb th:first-child,.fd-tb td:first-child{text-align:left}
.fd-tb td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.fd-tb tr.x{cursor:pointer}.fd-tb tr.x:hover td{background:var(--hover)}
.fd-tb tr.l0 td{font-weight:var(--fw-semi)}.fd-tb tr.l1 td{background:var(--surface-2)}.fd-tb tr.l2 td{color:var(--mut)}
.fd-tb tr.tot td{font-weight:var(--fw-semi);border-top:1px solid var(--line-strong);background:var(--surface-2)}
.fd-tb .neg{color:var(--bad)}
.fd-tb .car{display:inline-block;width:20px;color:var(--accent-text);font-weight:var(--fw-semi);font-size:var(--fs-base)}
.fd-btns{display:flex;gap:var(--sp-2);flex-wrap:wrap;margin:0 0 var(--sp-3)}
.fd-cl{display:grid;grid-template-columns:28px minmax(0,1fr) 1.3fr auto;gap:var(--sp-3);align-items:center;padding:7px 0;font-size:var(--fs-base);border-top:1px solid var(--line)}
.fd-cl:first-of-type{border-top:0}
.fd-cl .nr{color:var(--mut);font-weight:var(--fw-semi)}
.fd-cl .bar{height:8px;border-radius:var(--r-pill);background:var(--field);position:relative;overflow:hidden}
.fd-cl .bar i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or))}
.fd-cl .val{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.fd-cl .val span{color:var(--mut);margin-left:6px}
.fd-conc{display:grid;grid-template-columns:repeat(2,1fr);gap:var(--sp-3);margin:2px 0 var(--sp-3)}
.fd-conc div{border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);background:var(--surface-2)}
.fd-conc small{display:block;color:var(--mut);font-size:var(--fs-sm);font-weight:var(--fw-medium)}
.fd-conc b{display:block;font:var(--fw-semi) 20px/1.15 var(--font-sans);margin-top:2px;font-variant-numeric:tabular-nums}
.fd-gh{display:flex;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;font-size:var(--fs-base);margin-bottom:var(--sp-2)}
.fd-gh i{font-style:normal;color:var(--mut)}
.fd-gb{position:relative;height:8px;border-radius:var(--r-pill);background:var(--field)}
.fd-gb>i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or));box-shadow:0 0 10px color-mix(in srgb,var(--or) 30%,transparent)}
.fd-gb>u{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);border-radius:var(--r-pill);text-decoration:none;opacity:.7}
.fd-up{color:var(--ok);font-weight:var(--fw-semi)}.fd-dn{color:var(--bad);font-weight:var(--fw-semi)}
.fd-goal{display:grid;gap:var(--sp-4)}
@media(max-width:1100px){.fd-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.fd-two{grid-template-columns:1fr}}
@media(max-width:640px){
  .fd-tiles{grid-template-columns:1fr}.fd-per button{flex:1 1 44%}
  .fd-fc{grid-template-columns:1fr}.fd-agl{grid-template-columns:1fr 1fr}.fd-conc{grid-template-columns:1fr}
  .fd-rr{grid-template-columns:1fr auto}.fd-rr .pl,.fd-rr .ac{grid-column:1 / -1;text-align:left}
  .fd-cb{grid-template-columns:1fr auto}.fd-cb .bar{grid-column:1 / -1;grid-row:2}
  .fd-cl{grid-template-columns:24px 1fr auto}.fd-cl .bar{grid-column:2 / -1}
  .fd-sb{padding:var(--sp-2) 14px var(--sp-4)}.fd-sh{padding:var(--sp-4) 14px 4px}.fd-say{padding:14px var(--sp-4)}
}
`;
  document.head.appendChild(el);
})();

/* ---------- pomocnicze ---------- */
const pf1 = v => v == null || isNaN(v) ? '–' : (Math.abs(v) < 10 && v % 1 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v)));
const pc = v => v == null ? '–' : pf1(v) + '%';
const DASH = '–';
function minMarza(){ let v = null; try { v = nn((store.get('cfg', {}) || {}).minMarza); } catch(e){} return v > 0 ? v : 10000; }
function kfmt(v){
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  if(a >= 1e6) return s + String(Math.round(a / 1e5) / 10).replace('.', ',') + ' mln zł';
  if(a >= 1000) return s + String(Math.round(a / 100) / 10).replace('.', ',') + ' tys. zł';
  return s + Math.round(a) + ' zł';
}
const pcfmt = v => Math.round(v) + '%';
const sum0 = (a, f) => a.reduce((x, r) => x + (f(r) || 0), 0);

/* ---------- bramka źródeł (jak w metrics.js): brak źródła w danych = null, nie zero ---------- */
let srcCache = {d: null, v: null};
function srcInfo(S){
  if(S.demo) return null;
  if(srcCache.d === D && srcCache.v) return srcCache.v;
  let v = null;
  try {
    const L = leads().length > 0, ml = metaLeadRows().length > 0;
    v = {fakt: fInv().length > 0, szanse: R('szanse').length > 0, kosz: R('koszty').length > 0 || ml, meta: ml, rozm: L, klienci: R('szanse').length > 0 || L};
  } catch(e){ v = null; }
  srcCache = {d: D, v};
  return v;
}
const NUL = () => ({any: false, wplacone: null, zafakturowane: null, zakontraktowane: null, koszty: null, reklamy: null, zysk: null, umowione: null, odbyte: null, klienci: null});
function sumG(from, to){
  const S = NFPM.series();
  if(!S || S.empty || from > to) return NUL();
  const c = fnSum(S, from, to);
  if(!c.any) return NUL();
  const s = c.s, R0 = v => v == null ? null : Math.round(v);
  const t = {any: true, wplacone: s.wplacone, zafakturowane: s.zafakturowane, zakontraktowane: s.zakontraktowane, koszty: s.koszty, reklamy: s.reklamy, zysk: s.zysk, umowione: R0(s.zapisy), odbyte: R0(s.rozmowy), klienci: R0(s.klienci)};
  const src = srcInfo(S);
  if(S.demo) return t;
  if(!src) return t;
  const cut = (k, ok) => { if(!ok) t[k] = null; };
  cut('wplacone', src.fakt); cut('zafakturowane', src.fakt); cut('zakontraktowane', src.szanse); cut('koszty', src.kosz); cut('reklamy', src.meta);
  cut('umowione', src.rozm); cut('odbyte', src.rozm); cut('klienci', src.klienci);
  if(t.wplacone == null || t.koszty == null) t.zysk = null;
  const keys = ['wplacone', 'zafakturowane', 'zakontraktowane', 'koszty', 'reklamy', 'umowione', 'odbyte', 'klienci'];
  if(!keys.some(k => t[k] != null && Math.abs(t[k]) > 1e-9)) return NUL();
  return t;
}

/* ---------- okres ---------- */
function perOf(id){
  if(id === 'lata'){
    const t = fnToday(), y = +t.slice(0, 4), from = (y - 3) + '-01-01';
    return {id, fn: 'lata', name: 'Kilka lat', from, to: t, pf: null, pt: null, prevName: null, one: false, label: fnFmt(from) + ' do ' + fnFmt(t)};
  }
  return NFPM.period(id);
}
function totalsOf(p){
  if(p.id === 'lata'){ const t = sumG(p.from, p.to); t.prev = null; return t; }
  return NFPM.totals(p.id);
}
function convOf(p, t){
  if(p.id !== 'lata') return NFPM.conv(p.id);
  if(t.klienci == null || t.odbyte == null) return null;
  const min = NFPM.minTrials(), den = t.odbyte, n = t.klienci, ok = den > 0, small = ok && den < min, pct = den > 0 ? n / den * 100 : null;
  const main = ok ? pf1(pct) + '%' : DASH;
  const sub = ok ? 'nowi klienci z odbytych rozmów' : 'brak odbytych rozmów', tip = ok ? n + ' ' + plu(n, 'klient', 'klientów', 'klientów') + ' z ' + den + ' ' + plu(den, 'rozmowy', 'rozmów', 'rozmów') : sub;
  return {pct, num: n, den, ok, small, min, main, sub, tip, ref: null, prev: null};
}
/* marża = zysk netto / wpłacone netto (obie wielkości bez VAT, niezależnie od przełącznika) */
const marzaOf = (zysk, wpl) => wpl != null && zysk != null && fnNetW(wpl) >= minMarza() ? zysk / fnNetW(wpl) * 100 : null; /* próg liczony od wpłat NETTO, żeby przełącznik nie zmieniał, czy marża jest widoczna */

/* ---------- należności ---------- */
const ref = () => fnToday();
const openInv = () => fInv().filter(isOpen);
const daysAfter = r => { const t = d10(r['Termin płatności']); return t ? dayDiff(ref(), t) : null; };
const overdueInv = () => openInv().filter(r => (daysAfter(r) || 0) > 0);
const firmOf = r => { try { return rel(r['Firma'], firmMap()) || ''; } catch(e){ return ''; } };
function aging(){
  /* wspólny podział z finanse.js (FN_AGE): przed terminem, 1-7, 8-30, 31-60, ponad 60 dni po terminie */
  return fnAging(openInv(), daysAfter, r => pozostalo(r) || 0);
}
function overdueInfo(){
  const od = overdueInv(), sm = sum0(od, r => pozostalo(r)), rat = od.length > 0 && od.every(r => r['Rata']);
  return {od, n: od.length, sm, rat, noun: (n) => rat ? plu(n, 'rata po terminie', 'raty po terminie', 'rat po terminie') : plu(n, 'faktura po terminie', 'faktury po terminie', 'faktur po terminie')};
}

/* ---------- prognoza wpływów ---------- */
function forecast(){
  const t = ref(), all = R('faktury').filter(r => r['Status'] !== 'Anulowana');
  if(!all.length) return null;
  const t1y = fnAdd(t, -365), paid = all.filter(r => r['Status'] === 'Opłacona' && d10(r['Data zapłaty']) && d10(r['Termin płatności']) >= t1y && d10(r['Termin płatności']) <= t);
  const paidAmt = sum0(paid, r => fnVat((nn(r['Kwota zapłacona']) || 0) * plnRate(r)));
  const staleAmt = sum0(all.filter(r => isOpen(r) && d10(r['Termin płatności']) >= t1y && d10(r['Termin płatności']) < t), r => pozostalo(r));
  const rate = paidAmt + staleAmt > 0 ? Math.min(1, paidAmt / (paidAmt + staleAmt)) : null;
  const lags = paid.map(r => Math.max(0, dayDiff(d10(r['Data zapłaty']), d10(r['Termin płatności']))));
  const lag = lags.length ? Math.round(lags.reduce((a, x) => a + x, 0) / lags.length) : 0;
  const rt = rate == null ? 1 : rate;
  const H = {30: {issued: 0, planned: 0}, 60: {issued: 0, planned: 0}, 90: {issued: 0, planned: 0}};
  const weeks = Array.from({length: 13}, () => 0);
  let skipped = 0, skippedN = 0, used = 0;
  all.forEach(r => {
    const st = r['Status'], planned = st === 'Do wystawienia', open = isOpen(r);
    if(!planned && !open) return;
    const due = d10(r['Termin płatności']) || t, amt = (planned ? fnVat((nn(r['Pozostało do zapłaty']) ?? kwotaBrutto(r) ?? 0) * plnRate(r)) : pozostalo(r)) || 0;
    if(amt <= 0) return;
    const late = dayDiff(t, due);
    if(late > 30){ skipped += amt; skippedN++; return; }
    let when = fnAdd(due, lag); if(when < t) when = t;
    const off = dayDiff(when, t), v = amt * rt;
    used++;
    [30, 60, 90].forEach(h => { if(off <= h) H[h][planned ? 'planned' : 'issued'] += v; });
    const w = Math.floor(off / 7); if(w >= 0 && w < 13) weeks[w] += v;
  });
  return {H, weeks, rate, lag, skipped, skippedN, used, hasHist: rate != null};
}

/* ---------- struktura kosztów ---------- */
const CATS = ['Reklamy', 'Narzędzia', 'Podwykonawcy', 'Wynagrodzenia', 'Prowizje', 'Realizacja'];
function catName(r){
  const k = arr(r['Kategoria'])[0] || '';
  return /reklam/i.test(k) ? 'Reklamy' : /narz/i.test(k) ? 'Narzędzia' : /podwyk/i.test(k) ? 'Podwykonawcy' : /realiz/i.test(k) ? 'Realizacja' : /wynagr/i.test(k) ? 'Wynagrodzenia' : /prowiz/i.test(k) ? 'Prowizje' : 'Pozostałe';
}
function monthFrac(mk, a, b){
  const ms = mk + '-01', me = fnMEnd(+mk.slice(0, 4), +mk.slice(5, 7)), x = a > ms ? a : ms, y = b < me ? b : me;
  if(x > y) return 0;
  return (Math.round((fnD(y) - fnD(x)) / 864e5) + 1) / (+me.slice(8));
}
function costCats(from, to, total, reklamyMeta){
  const S = NFPM.series(), demo = !!(S && S.demo), c = {};
  CATS.concat(['Pozostałe']).forEach(k => c[k] = 0);
  c['Reklamy'] = reklamyMeta || 0;
  const mm = fnMetaMonths();
  R('koszty').forEach(r => {
    if(fnKosztRowRole(r, mm)) return; /* reklamy z Mety i wynagrodzenia/prowizje z własnych baz liczę osobno, bez podwójnego liczenia */
    const k = catName(r), amt = nettoPLN(r) || 0, d = d10(r['Data']);
    if(!d || !amt) return;
    if(demo){
      if(k === 'Reklamy') return; /* w demo reklamy bierzemy z Mety */
      c[k] += amt * monthFrac(d.slice(0, 7), from, to);
    } else {
      if(d < from || d > to) return;
      c[k] += amt;
    }
  });
  /* koszt realizacji = procent ustawiony przez właściciela (Stan i ustawienia) × wpłacone netto w okresie, w demo i w danych prawdziwych */
  try { const w = fnSum(S, from, to); if(w && w.any) c['Realizacja'] += (CFG.realizacja || 0) / 100 * fnNetW(w.s.wplacone || 0); } catch(e){}
  /* wynagrodzenia stałe (proporcjonalnie do dni) i prowizje (wg daty podpisania) z własnych baz: wchodzą do kosztów łącznych w demo i w danych prawdziwych */
  const wyn = sum0(R('wynagrodzenia'), r => { const m = String(r['Miesiąc'] || '').slice(0, 7); return m ? (nn(r['Kwota']) || 0) * monthFrac(m, from, to) : 0; });
  const prow = sum0(R('prowizje'), r => { const d = d10(r['Data podpisania']); return d && d >= from && d <= to ? fnProwKw(r) : 0; });
  c['Wynagrodzenia'] += wyn; c['Prowizje'] += prow;
  const known = CATS.reduce((a, k) => a + c[k], 0) + c['Pozostałe'];
  let scaled = false;
  if(total != null){
    const rem = total - known;
    if(rem >= -1) c['Pozostałe'] += Math.max(0, rem); /* tolerancja 1 zł na zaokrąglenia */
    else if(known > 0){ const f = total / known; Object.keys(c).forEach(k => c[k] *= f); scaled = true; }
  }
  return {c, scaled, total: total != null ? total : known};
}

/* ---------- kroki wykresu ---------- */
function stepsOf(p){
  const t = fnToday(), out = [];
  const dl = d => { const x = fnD(d); return x.getDate() + '.' + fnPad(x.getMonth() + 1); };
  const dn = d => DNI_PL[fnD(d).getDay()] + ' ' + dl(d);
  const mk = (a, b, l, tt, pa, pb, extra) => out.push(Object.assign({from: a, to: b, l, t: tt, pa: pa && pb && pa <= pb ? pa : null, pb: pa && pb && pa <= pb ? pb : null, fut: a > t}, extra || {}));
  let kind = 'dni', prevLab = 'poprzedni okres';
  if(p.id === 'dzis' || p.id === 'wczoraj'){
    for(let i = 13; i >= 0; i--){ const d = fnAdd(p.to, -i); mk(d, d, dl(d), dn(d), fnAdd(d, -7), fnAdd(d, -7), {sel: i === 0}); }
    prevLab = 'ten sam dzień tygodnia, tydzień wcześniej';
  } else if(p.id === 'tydzien'){
    for(let i = 0; i < 7; i++){ const d = fnAdd(p.from, i), q = fnAdd(p.pf, i); mk(d, d, DNI_PL[fnD(d).getDay()].slice(0, 3) + ' ' + fnD(d).getDate(), dn(d), q, q <= p.pt ? q : null); }
    prevLab = 'poprzedni tydzień';
  } else if(p.id === 'miesiac' || p.id === 'pmiesiac'){
    for(let d = p.from, i = 0; d <= p.to; d = fnAdd(d, 1), i++){ const q = fnAdd(p.pf, i); mk(d, d, String(fnD(d).getDate()), dn(d), q, q <= p.pt ? q : null); }
    prevLab = 'poprzedni miesiąc';
  } else if(p.id === 'kwartal'){
    kind = 'tygodnie';
    for(let a = p.from, i = 0; a <= p.to; a = fnAdd(a, 7), i++){ const b = fnMin(fnAdd(a, 6), p.to), pa = fnAdd(p.pf, 7 * i); mk(a, b, dl(a), 'tydzień od ' + dl(a) + ' do ' + dl(b), pa, fnMin(fnAdd(pa, 6), p.pt)); }
    prevLab = 'poprzedni kwartał';
  } else if(p.id === 'rok'){
    kind = 'miesiące';
    const y = +p.from.slice(0, 4);
    for(let m = 1; m <= +p.to.slice(5, 7); m++){ const a = y + '-' + fnPad(m) + '-01', b = fnMin(fnMEnd(y, m), p.to), pa = (y - 1) + '-' + fnPad(m) + '-01', pb = fnMin(fnMEnd(y - 1, m), p.pt); mk(a, b, MIES3[m - 1], MIES[m - 1] + ' ' + y, pa, pb); }
    prevLab = 'rok wcześniej';
  } else {
    kind = 'kwartały';
    for(let y = +p.from.slice(0, 4); y <= +p.to.slice(0, 4); y++) for(let q = 0; q < 4; q++){ const a = fnQStart(y, q), b = fnMin(fnQEnd(y, q), p.to); if(a > p.to) continue; mk(a, b, 'Q' + (q + 1) + ' ' + String(y).slice(2), (q + 1) + '. kwartał ' + y, null, null); }
    prevLab = null;
    /* bez historii sprzed startu: obcinam puste kwartały z przodu, żeby wykres nie udawał danych zerami */
    while(out.length > 1 && !sumG(out[0].from, out[0].to).any) out.shift();
  }
  steps_meta = {kind, prevLab};
  return out;
}
let steps_meta = {kind: 'dni', prevLab: null};
/* dymek: nagłówek kroku to data kroku BIEŻĄCEGO okresu, data okresu porównawczego tylko w wierszu "poprzedni okres" */
const KCODE = {dni: 'd', tygodnie: 'w', 'miesiące': 'm', kwartały: 'q'};
const tipHead = s => NFPTip.span(KCODE[steps_meta.kind] || 'd', s.from, s.to);
const tipPrevL = (s, extra) => 'Poprzedni okres, ' + NFPTip.span(KCODE[steps_meta.kind] || 'd', s.pa, s.pb || s.pa) + (extra ? ' (' + extra + ')' : '');
const FD_COL = {wplacone: 'var(--or)', koszty: 'var(--ink)', zysk: 'var(--ok)', zafakturowane: 'var(--or)', zakontraktowane: 'var(--or)'};

/* ---------- wykres SVG ---------- */
function niceAxis(min, max){
  min = Math.min(0, min); max = Math.max(0, max);
  if(max - min <= 0) return {lo: 0, hi: 4, step: 1};
  const raw = (max - min) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  return {lo: min < 0 ? Math.floor(min / step + 1e-9) * step : 0, hi: Math.ceil(max / step - 1e-9) * step, step};
}
function chartW(){ const m = document.getElementById('main'); const w = m ? m.clientWidth : 0; return Math.max(320, Math.min(1000, (w || 900) - 56)); }
/* definicje gradientów wstawiane raz na stronę (dwa wykresy nie powtarzają tych samych id) */
const FD_DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs><linearGradient id="fdBar1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa24d"/><stop offset="1" stop-color="#ff7a00"/></linearGradient><linearGradient id="fdBar2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ink-2)"/><stop offset="1" style="stop-color:var(--ink)"/></linearGradient><linearGradient id="fdBar3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ok);stop-opacity:.75"/><stop offset="1" style="stop-color:var(--ok)"/></linearGradient><linearGradient id="fdArea3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ok);stop-opacity:.24"/><stop offset="1" style="stop-color:var(--ok);stop-opacity:0"/></linearGradient></defs></svg>';
function svgChart(cfg){
  const steps = cfg.steps, n = steps.length, W = cfg.w || chartW(), H = cfg.h || 280, L = 70, Rr = 12, T = 12, B = 30, pw = W - L - Rr, ph = H - T - B;
  const all = [];
  (cfg.bars || []).concat(cfg.lines || []).concat(cfg.prev ? [cfg.prev] : []).forEach(s => s.vals.forEach(v => { if(v != null) all.push(v); }));
  const ax = niceAxis(Math.min(0, ...all), Math.max(0, ...all)), span = ax.hi - ax.lo || 1;
  const y = v => T + ph * (ax.hi - v) / span, gw = pw / n, cx = i => L + gw * (i + 0.5);
  const ticks = []; for(let v = ax.lo; v <= ax.hi + ax.step * 0.001; v += ax.step) ticks.push(Math.round(v * 1e6) / 1e6);
  const yf = cfg.yfmt || kfmt;
  let g = ticks.map(v => `<line class="${v === 0 ? 'z0' : 'gl'}" x1="${L}" x2="${W - Rr}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${esc(yf(v))}</text>`).join('');
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 56))));
  steps.forEach((s, i) => {
    if(s.sel) g += `<rect class="sel" x="${(L + gw * i).toFixed(1)}" y="${T}" width="${gw.toFixed(1)}" height="${ph}" rx="6"/>`;
    else if(s.fut) g += `<rect class="fut" x="${(L + gw * i).toFixed(1)}" y="${T}" width="${gw.toFixed(1)}" height="${ph}"/>`;
  });
  const nb = (cfg.bars || []).length, bw = Math.max(2, Math.min(nb > 1 ? 14 : 26, gw * 0.7 / Math.max(1, nb)));
  (cfg.bars || []).forEach((s, k) => {
    steps.forEach((st, i) => {
      const v = s.vals[i]; if(v == null || v === 0) return;
      const x = cx(i) - bw * nb / 2 + bw * k, y0 = y(0), y1 = y(v), top = Math.min(y0, y1), h = Math.max(1.5, Math.abs(y1 - y0));
      g += `<rect class="${s.cls}" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, (bw - 1) / 2).toFixed(1)}"/>`;
    });
  });
  const path = vals => { let d = '', pen = false; vals.forEach((v, i) => { if(v == null){ pen = false; return; } d += (pen ? 'L' : 'M') + cx(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; }); return d; };
  if(cfg.prev && cfg.prev.vals.some(v => v != null)) g += `<path class="lp" d="${path(cfg.prev.vals)}"/>`;
  const area = vals => { let d = '', seg = []; const flush = () => { if(seg.length > 1){ d += 'M' + cx(seg[0]).toFixed(1) + ' ' + y(0).toFixed(1) + seg.map(i => 'L' + cx(i).toFixed(1) + ' ' + y(vals[i]).toFixed(1)).join('') + 'L' + cx(seg[seg.length - 1]).toFixed(1) + ' ' + y(0).toFixed(1) + 'Z'; } seg = []; }; vals.forEach((v, i) => { if(v == null) flush(); else seg.push(i); }); flush(); return d; };
  (cfg.lines || []).forEach(s => {
    const ad = s.cls === 'l1' || s.cls === 'l3' ? area(s.vals) : '';
    if(ad) g += s.cls === 'l1' ? `<path class="ar1" fill="var(--or)" fill-opacity=".28" d="${ad}"/>` : `<path class="ar3" d="${ad}"/>`;
    g += `<path class="${s.cls}" d="${path(s.vals)}"/>`;
    if(n <= 45) steps.forEach((st, i) => { if(s.vals[i] != null) g += `<circle class="dot${s.cls.slice(1)}" cx="${cx(i).toFixed(1)}" cy="${y(s.vals[i]).toFixed(1)}" r="${n > 24 ? 2.2 : 3}"/>`; });
  });
  steps.forEach((s, i) => { if(i % every === 0 || s.sel) g += `<text class="${s.sel ? 'xs' : ''}" x="${cx(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(s.l)}</text>`; });
  steps.forEach((s, i) => {
    const o = cfg.tipd(i), dd = [];
    o.rows = (o.rows || []).map(r => { if(r.dot && r.raw != null) dd.push([+y(r.raw).toFixed(1), r.c]); return {c: r.c, l: r.l, v: r.v, d: r.d, dt: r.dt, p: r.p}; });
    o.g = {x: +cx(i).toFixed(1), y1: T, y2: T + ph, d: dd};
    g += `<rect class="hit" x="${(L + gw * i).toFixed(1)}" y="${T}" width="${gw.toFixed(1)}" height="${ph}"${NFPTip.attr(o)}/>`;
  });
  return `<svg class="fd-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(cfg.aria || 'Wykres')}">${g}</svg>`;
}
const legend = items => `<div class="fd-leg">${items.map(i => `<span><i class="fd-sw ${i.cls}"></i>${esc(i.t)}</span>`).join('')}</div>`;

/* ---------- drzewo tabeli wyniku ---------- */
function monthNodes(a, b, S){
  const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7); const ey = +b.slice(0, 4), em = +b.slice(5, 7);
  while(y < ey || (y === ey && m <= em)){
    const mk = y + '-' + fnPad(m), x = a > mk + '-01' ? a : mk + '-01', z = fnMin(fnMEnd(y, m), b);
    out.push({id: 'm:' + mk, l: MIES[m - 1] + ' ' + y, from: x, to: z, kids: S.dayMonths[mk] ? () => weekNodes(x, z) : null});
    m++; if(m > 12){ m = 1; y++; }
  }
  return out;
}
function weekNodes(a, b){
  const out = [];
  for(let ws = fnMon(a); ws <= b; ws = fnAdd(ws, 7)){
    const x = a > ws ? a : ws, y = fnMin(fnAdd(ws, 6), b), dx = fnD(x), dy = fnD(y);
    out.push({id: 'w:' + ws, l: 'Tydzień ' + dx.getDate() + '.' + fnPad(dx.getMonth() + 1) + ' do ' + dy.getDate() + '.' + fnPad(dy.getMonth() + 1), from: x, to: y, kids: () => dayNodes(x, y)});
  }
  return out;
}
function dayNodes(a, b){
  const out = [];
  for(let d = a; d <= b; d = fnAdd(d, 1)){ const dd = fnD(d); out.push({id: 'd:' + d, l: DNI_PL[dd.getDay()] + ' ' + dd.getDate() + '.' + fnPad(dd.getMonth() + 1), from: d, to: d, kids: null}); }
  return out;
}
function quarterNodes(a, b, S){
  const out = [];
  for(let y = +a.slice(0, 4); y <= +b.slice(0, 4); y++) for(let q = 0; q < 4; q++){
    const qa = fnQStart(y, q), qb = fnQEnd(y, q); if(qb < a || qa > b) continue;
    const x = a > qa ? a : qa, z = fnMin(qb, b);
    out.push({id: 'q:' + y + '-' + q, l: (q + 1) + '. kwartał ' + y, from: x, to: z, kids: () => monthNodesSimple(x, z)});
  }
  return out;
}
function monthNodesSimple(a, b){ return monthNodes(a, b, {dayMonths: {}}); }
function yearNodes(a, b, S){
  const out = [];
  for(let y = +a.slice(0, 4); y <= +b.slice(0, 4); y++){ const x = a > y + '-01-01' ? a : y + '-01-01', z = fnMin(y + '-12-31', b); out.push({id: 'y:' + y, l: String(y), from: x, to: z, kids: () => quarterNodes(x, z, S)}); }
  return out;
}
function treeOf(p, S){
  const t = fnToday();
  if(p.id === 'lata') return {title: 'rok, kwartał, miesiąc', top: yearNodes(p.from, p.to, S), first: 'Rok'};
  if(p.id === 'kwartal' || p.id === 'rok') return {title: p.id === 'rok' ? 'miesiąc, tydzień, dzień' : 'miesiąc, tydzień, dzień', top: monthNodes(p.from, p.to, S), first: 'Miesiąc'};
  let y = +t.slice(0, 4), m = +p.to.slice(5, 7); y = +p.to.slice(0, 4);
  let sm = m - 5, sy = y; while(sm < 1){ sm += 12; sy--; }
  const a = sy + '-' + fnPad(sm) + '-01';
  return {title: 'ostatnie 6 miesięcy: miesiąc, tydzień, dzień', top: monthNodes(a, fnMin(fnMEnd(y, m), t), S), first: 'Miesiąc'};
}
function flatten(nodes, lvl, out, onlyOpen){
  nodes.forEach(n => { n.lvl = lvl; out.push(n); const kids = n.kids ? n.kids() : []; n.hasKids = kids.length > 0; if(kids.length && (!onlyOpen || FD.open.has(n.id))) flatten(kids, lvl + 1, out, onlyOpen); });
  return out;
}
function allIds(nodes, acc){ nodes.forEach(n => { const k = n.kids ? n.kids() : []; if(k.length){ acc.push(n.id); allIds(k, acc); } }); return acc; }

/* ---------- główny widok ---------- */
let CUR = null; /* ostatnio zbudowany kontekst (do eksportu CSV i obsługi kliknięć) */

function pgFinDash(){
  if(!D) return '';
  const S = NFPM.series();
  const sub = 'Ile mamy kasy, ile wydajemy i czy firma zarabia. Kliknij okres albo kafel, żeby sprawdzić szczegóły.' + (D.demo ? ' <span class="pill or">tryb demo, dane przykładowe</span>' : '');
  const top = head('Dashboard finansowy', sub);
  const bar = `<div class="fd-per">${PER.map(b => `<button type="button" data-fd-p="${b[0]}" class="${FD.okres === b[0] ? 'on' : ''}" aria-pressed="${FD.okres === b[0]}">${b[1]}</button>`).join('')}</div>`;
  if(!S || S.empty){
    return `<div class="fd-wrap">${FD_DEFS}${top}${bar}<div class="empty fd-empty"><b>Brak danych finansowych</b><br>Dane pojawią się, gdy panel pobierze faktury i koszty z Notion. Zer nie pokazuję, bo udawałyby dane.</div>${tilesHtml(null, null, null, true)}</div>`;
  }
  const p = perOf(FD.okres); if(!p) return `<div class="fd-wrap">${FD_DEFS}${top}${bar}</div>`;
  const t = totalsOf(p), tp = t.prev && t.prev.any ? t.prev : null;
  const scope = `<div class="fd-scope"><b>${esc(p.name)}</b>: ${esc(p.label)}${p.id === 'tydzien' ? ' (tydzień liczony od poniedziałku)' : ''}. ${p.prevName ? 'Porównanie: ' + esc(p.prevName) + (['tydzien', 'miesiac', 'kwartal', 'rok'].includes(p.id) ? ' (za taki sam odcinek czasu)' : '') + '.' : 'Dla tego okresu nie ma porównania z poprzednim.'}</div>`;
  CUR = {p, t, S};
  if(!t.any){
    return `<div class="fd-wrap">${FD_DEFS}${top}${bar}${scope}<div class="empty fd-empty"><b>Brak danych z tego okresu</b><br>Wybierz inny okres. Zera nie pokazuję, bo udawałyby dane.</div>${tilesHtml(p, t, null, false)}${sectionsTail(p, t, S)}</div>`;
  }
  const conv = convOf(p, t);
  return `<div class="fd-wrap">${FD_DEFS}${top}${sayHtml(p, t, tp)}${bar}${scope}<div class="fd-hint">Kliknij kafel z trendem, a wykres niżej pokaże ten wskaźnik. Kafle „Do wpłaty" i „Po terminie" pokazują stan na dziś i prowadzą do należności.</div>${tilesHtml(p, t, conv, false)}${chartCard(p, t, S, conv)}${goalCard()}${sectionsTail(p, t, S)}</div>`;
}

/* ---------- zdanie z oceną ---------- */
const PHR = {dzis: 'Dziś', wczoraj: 'Wczoraj', tydzien: 'W tym tygodniu', miesiac: 'W tym miesiącu', pmiesiac: 'W poprzednim miesiącu', kwartal: 'W tym kwartale', rok: 'W tym roku', lata: 'W ostatnich latach'};
function sayHtml(p, t, tp){
  let s;
  if(t.wplacone == null) s = PHR[p.id] + ' brak danych o wpłatach.';
  else {
    s = `${PHR[p.id]} wpłynęło <b>${zl(t.wplacone)}</b> netto (${zl(t.wplacone * (1 + VAT_RATE))} brutto)`;
    if(t.koszty != null) s += ` przy kosztach <b>${zl(t.koszty)}</b>, ${t.zysk < 0 ? 'strata' : 'zysk netto'} <b>${zl(Math.abs(t.zysk))}</b>`;
    s += '.';
    if(t.zysk != null && t.zysk < 0) s += ' Koszty są wyższe niż wpłaty.';
    else if(tp && tp.wplacone > 0 && t.wplacone != null && p.id !== 'lata'){
      const d = (t.wplacone - tp.wplacone) / tp.wplacone * 100;
      if(Math.abs(d) >= 1 && Math.max(t.wplacone, tp.wplacone) >= minMarza()) s += ` Wpłaty są o ${Math.round(Math.abs(d))}% ${d > 0 ? 'wyższe' : 'niższe'} niż ${p.prevName}.`;
    }
  }
  const o = overdueInfo(), alerts = [];
  if(o.n) alerts.push(`Uwaga: <b>${o.n} ${o.noun(o.n)} na ${zl(o.sm)}</b>. <a data-fd-go="aging">Zobacz listę</a>`);
  const g = NFPM.goal();
  if(g && g.has && g.any){ const m = g.zak || g.wpl; if(m && !m.done && m.need != null && !m.onTrack) alerts.push(`Cel miesiąca: tempo ${g.zak ? 'sprzedaży' : 'wpłat'} jest niższe niż potrzeba.`); }
  if(t.wplacone == null && !R('faktury').length) return `<div class="fd-say warn">${s} Brak danych finansowych: panel nie ma jeszcze faktur ani kosztów z Notion, więc ocenić nie ma czego.</div>`;
  const cls = (o.n || (t.zysk != null && t.zysk < 0)) ? 'bad' : alerts.length ? 'warn' : '';
  return `<div class="fd-say ${cls}">${s}${alerts.map(a => `<span class="fd-al">${a}</span>`).join('')}${alerts.length ? '' : '<span class="fd-al fd-mut">Nic pilnego do przypilnowania w finansach.</span>'}</div>`;
}

/* ---------- kafle ---------- */
function tilesHtml(p, t, conv, blank){
  const dash = DASH;
  const VATD = () => vatNetto() ? 'kwoty netto, bez VAT' : 'kwoty brutto, z VAT';
  /* pod kwotą pokazuję drugą wersję VAT: w trybie netto brutto pod spodem, w trybie brutto netto pod spodem (prośba Barta) */
  const vatSub = (v, opis) => opis || ''; /* brutto stoi teraz OBOK kwoty netto (dekorator w finanse.js), nie w podpisie */
  const SH = ['Wpłacone', 'Zafakturowane', 'Zakontraktowane', 'Koszty', 'Zysk', 'Marża', 'Do wpłaty', 'Po terminie', 'Koszt pozyskania klienta', 'Skuteczność rozmów'];
  if(blank){ return NFPTile.grid(SH.map((l, i) => NFPTile.html({label: l, val: dash, sub: 'brak danych', cmp: false, cmpNote: 'Brak danych.', spark: i >= 5 && i !== 8 ? undefined : null, ring: i === 5 || i === 9 ? null : undefined}))); }
  const key = p.id, tp = t.prev && t.prev.any ? t.prev : null;
  const dl = (cur, prev, o) => (cur != null && prev != null && p.id !== 'lata' ? NFPM.delta(cur, prev, Object.assign({key}, o || {})).html : '');
  /* trend: te same kroki i sumy, które zasilają wykres główny (stepsOf, sumG) */
  let steps = [], sv = [];
  try { steps = stepsOf(p); sv = steps.map(s => s.fut ? NUL() : sumG(s.from, s.to)); } catch(e){}
  const ser = k => sv.length ? sv.map(x => x && x.any ? x[k] : null) : null;
  /* narastająco od początku okresu: dla wskaźników ilorazowych (pojedynczy dzień byłby pusty) */
  const cum = fn => { try { return steps.map(s => s.fut ? null : fn(sumG(p.from, s.to))); } catch(e){ return null; } };
  const noCmpNote = p.id === 'lata' ? 'Dla tego zakresu nie ma okresu do porównania.' : 'Brak okresu do porównania.';
  const tile = (id, label, value, sub, desc, delta, o) => {
    o = o || {};
    const x = {cmp: o.stan ? false : (p.id === 'lata' ? false : undefined), cmpNote: o.stan ? 'Stan na dziś, bez porównania.' : noCmpNote, label, val: value, sub, desc, delta, neg: !!o.neg, k: o.k || 'c', spark: o.spark, ring: o.ring};
    if(o.go){ x.tag = 'button'; x.attrs = 'data-fd-go="aging"'; x.note = 'Kliknij, żeby zobaczyć należności.'; }
    else { x.tag = 'button'; x.attrs = 'data-fd-m="' + id + '" aria-pressed="' + (FD.metric === id) + '"'; x.on = FD.metric === id; x.note = 'Kliknij, żeby zobaczyć ten wskaźnik na wykresie.'; }
    return NFPTile.html(x);
  };
  const out = [];
  const M = 'm';
  out.push(tile('wplacone', 'Wpłacone (kasa)', t.wplacone == null ? dash : zl(t.wplacone), vatSub(t.wplacone, 'kasa na koncie'), 'Tyle realnie wpłynęło na konto (' + VATD() + ').', dl(t.wplacone, tp && tp.wplacone, {money: true}), {k: M, spark: ser('wplacone')}));
  out.push(tile('zafakturowane', 'Zafakturowane', t.zafakturowane == null ? dash : zl(t.zafakturowane), vatSub(t.zafakturowane, 'wystawione faktury'), 'Wartość wystawionych faktur (' + VATD() + ').', dl(t.zafakturowane, tp && tp.zafakturowane, {money: true}), {k: M, spark: ser('zafakturowane')}));
  out.push(tile('zakontraktowane', 'Zakontraktowane', t.zakontraktowane == null ? dash : zl(t.zakontraktowane), vatSub(t.zakontraktowane, 'podpisane umowy'), 'Wartość podpisanych umów (' + VATD() + ').', dl(t.zakontraktowane, tp && tp.zakontraktowane, {money: true}), {k: M, spark: ser('zakontraktowane')}));
  const noK = t.koszty == null || (!NFPM.series().demo && !(t.koszty > 0) && t.wplacone == null);
  out.push(tile('koszty', 'Koszty', noK ? dash : zl(t.koszty), noK || t.reklamy == null ? 'wszystkie wydatki' : 'w tym reklamy: ' + zl(t.reklamy), noK || t.reklamy == null ? 'Wszystkie wydatki firmy, pełny wynik (kwoty netto).' : 'Wszystkie wydatki firmy, pełny wynik (kwoty netto): baza Koszty, reklamy z Mety (' + zl(t.reklamy) + ') oraz w danych przykładowych wynagrodzenia, prowizje i koszt realizacji.', dl(t.koszty, tp && tp.koszty, {money: true, higherGood: false}), {k: M, spark: ser('koszty')}));
  { const pw = fnProw(p.from, p.to), pwp = tp && p.pf ? fnProw(p.pf, p.pt) : null;
    out.push(NFPTile.html({label: 'Prowizje', val: pw ? zl(pw.razem) : dash, sub: pw ? 'sprzedawca ' + zl(pw.sprz) + ' · setter ' + zl(pw.setter) : 'brak danych o prowizjach', cmp: pw && pwp && p.id !== 'lata' ? undefined : false, cmpNote: 'Brak okresu do porównania.',
      desc: 'Prowizje sprzedawcy (' + fnStw('sprz') + ') i settera (' + fnStw('setter') + ') od wartości sprzedaży, kwoty netto. Są częścią kosztów.', delta: pw && pwp && p.id !== 'lata' ? NFPM.delta(pw.razem, pwp.razem, {key, money: true, higherGood: false, neutral: true}).html : '', k: 'm'})); }
  out.push(tile('zysk', 'Zysk', t.zysk == null ? dash : zl(t.zysk), 'zysk netto (bez VAT)', 'Zysk netto: wpłacone netto (bez VAT) minus koszty netto. To prawdziwy zysk firmy, liczony tak samo w trybie brutto i netto. Rozpisanie krok po kroku jest w karcie „Rozliczenie okresu” niżej.', dl(t.zysk, tp && tp.zysk, {money: true}), {k: M, neg: t.zysk != null && t.zysk < 0, spark: ser('zysk')}));
  const mz = marzaOf(t.zysk, t.wplacone), mzp = tp ? marzaOf(tp.zysk, tp.wplacone) : null;
  const mzDelta = mz != null && mzp != null ? NFPM.delta(mz, mzp, {pp: true, key}).html : '';
  out.push(tile('marza', 'Marża', mz == null ? dash : pc(mz), mz != null ? 'zysk z wpłaty' : (t.wplacone != null && t.wplacone > 0 ? 'za mało wpłat' : 'brak wpłat'),
    mz != null ? 'Zysk z każdej wpłaconej złotówki.' : (t.wplacone != null && t.wplacone > 0 ? 'Za mało wpłat na procent (próg ' + zl(minMarza()) + ').' : 'Brak wpłat w okresie.') + (mz == null && p.id !== 'lata' && mzp != null ? ' Poprzednio: ' + pc(mzp) + '.' : ''),
    mzDelta, {k: 'p', neg: mz != null && mz < 0, ring: mz != null ? Math.max(0, mz) : null}));
  const st = fnStan(NFPM.series());
  out.push(tile('dowplaty', 'Do wpłaty (stan na dziś)', st.doWplaty == null ? dash : zl(st.doWplaty), st.doWplaty == null ? 'brak faktur w danych' : vatSub(st.doWplaty, 'wystawione, nieopłacone'), st.doWplaty == null ? 'Brak faktur w danych.' : 'Tyle klienci jeszcze mają zapłacić z faktur WYSTAWIONYCH i nieopłaconych (' + VATD() + '). Stan na dziś, zgodny z wiekowaniem należności.' + (st.niewystawione > 0 ? ' Raty i faktury jeszcze niewystawione (' + zl(st.niewystawione) + ') liczę osobno w kafelku Do zafakturowania.' : ''), '', {go: true, stan: true, k: M, spark: null}));
  if(st.doWplaty != null && st.niewystawione > 0) out.push(tile('dozafakt', 'Do zafakturowania', zl(st.niewystawione), vatSub(st.niewystawione, 'jeszcze niewystawione'), 'Raty i faktury, które trzeba jeszcze wystawić (' + VATD() + '). Nie wchodzą do kwoty Do wpłaty. Stan na dziś.', '', {go: true, stan: true, k: M, spark: null}));
  const o = overdueInfo();
  out.push(tile('poterminie', 'Po terminie', R('faktury').length ? (o.n ? zl(o.sm) : zl(0)) : dash, R('faktury').length ? (o.n ? vatSub(o.sm, o.n + ' ' + o.noun(o.n)) : 'brak zaległości') : 'brak faktur w danych', R('faktury').length ? (o.n ? 'Faktury po terminie: ' + o.n + ' ' + o.noun(o.n) + '. Stan na dziś.' : 'Żadna płatność nie jest po terminie. Stan na dziś.') : 'Brak faktur w danych.', '', {go: true, stan: true, k: M, neg: o.n > 0, spark: null}));
  const cac = t.reklamy > 0 && t.klienci > 0 ? t.reklamy / t.klienci : null, cacp = tp && tp.reklamy > 0 && tp.klienci > 0 ? tp.reklamy / tp.klienci : null;
  const smallC = (t.klienci || 0) < 5 || ((tp && tp.klienci) || 0) < 5;
  out.push(tile('cac', 'Koszt pozyskania klienta', cac == null ? dash : zl(cac), cac == null ? (t.klienci === 0 ? 'brak nowych klientów' : 'brak danych o reklamach') : 'reklamy / nowi klienci',
    cac == null ? (t.klienci === 0 ? 'Brak nowych klientów w okresie.' : 'Brak danych o reklamach.') : 'Reklamy ' + zl(t.reklamy) + ' na ' + t.klienci + ' ' + plu(t.klienci, 'nowego klienta', 'nowych klientów', 'nowych klientów') + '.',
    cac != null && cacp != null && p.id !== 'lata' ? NFPM.delta(cac, cacp, {key, money: true, higherGood: false, small: smallC}).html : '', {k: M, spark: cum(x => x.reklamy > 0 && x.klienci > 0 ? x.reklamy / x.klienci : null)}));
  /* skuteczność rozmów (pierścień) */
  let v10 = dash, s10 = 'brak danych', d10 = '', desc10 = 'Brak danych o rozmowach.', r10 = null;
  if(conv){
    v10 = conv.main; s10 = conv.ok ? (conv.small ? 'mała próba' : 'klienci / odbyte') : 'brak odbytych rozmów';
    desc10 = (conv.tip || conv.sub) + '.' + (conv.small ? ' Mała próba, wynik może mocno skakać.' : '') + (conv.ok && t.zakontraktowane != null && t.odbyte > 0 ? ' Przychód na odbytą rozmowę: ' + zl(t.zakontraktowane / t.odbyte) + '.' : '');
    if(conv.ok && conv.prev && conv.prev.ok) d10 = NFPM.delta(conv.pct, conv.prev.pct, {pp: true, key}).html;
    else if(p.id !== 'lata') d10 = '<span class="fd-mut">' + (conv.ok ? 'brak odbytych rozmów w poprzednim okresie' : 'brak odbytych rozmów') + '</span>';
    r10 = conv.ok ? conv.pct : null;
  }
  out.push(tile('skut', 'Skuteczność rozmów', v10, s10, desc10, d10, {k: 'p', ring: r10}));
  return NFPTile.grid(out);
}
/* ---------- wykres sterowany kaflem ---------- */
const MTITLE = {wplacone: 'Wpłacone, koszty i zysk', koszty: 'Wpłacone, koszty i zysk', zysk: 'Wpłacone, koszty i zysk', zafakturowane: 'Zafakturowane', zakontraktowane: 'Zakontraktowane', marza: 'Marża narastająco od początku okresu', cac: 'Koszt pozyskania klienta narastająco od początku okresu', skut: 'Skuteczność rozmów narastająco od początku okresu'};
function stepVals(steps){
  return steps.map(s => {
    const c = s.fut ? NUL() : sumG(s.from, s.to);
    const pr = s.pa ? sumG(s.pa, s.pb) : null;
    return {c, pr: pr && pr.any ? pr : null};
  });
}
function chartCard(p, t, S, conv){
  const steps = stepsOf(p), meta = steps_meta, sv = stepVals(steps), m = FD.metric;
  const get = (x, k) => x && x.any ? x[k] : null;
  const money = ['wplacone', 'zafakturowane', 'zakontraktowane', 'koszty', 'zysk'];
  let cfg, leg, note = '', title = MTITLE[m];
  const prevItem = meta.prevLab && sv.some(x => x.pr) ? [{cls: 'dash', t: 'Poprzedni okres: ' + meta.prevLab + ' (linia przerywana, ' + ({wplacone: 'wpłacone', koszty: 'koszty', zysk: 'zysk', zafakturowane: 'zafakturowane', zakontraktowane: 'zakontraktowane'}[m] || 'ten wskaźnik') + ')'}] : [];
  const nm = {wplacone: 'Wpłacone', koszty: 'Koszty', zysk: 'Zysk', zafakturowane: 'Zafakturowane', zakontraktowane: 'Zakontraktowane'};
  if(m === 'wplacone' || m === 'koszty' || m === 'zysk'){
    const w = sv.map(x => get(x.c, 'wplacone')), k = sv.map(x => get(x.c, 'koszty')), z = sv.map(x => get(x.c, 'zysk'));
    cfg = {steps, bars: [{cls: 'b1', vals: w}, {cls: 'b2', vals: k}], lines: [{cls: 'l3', vals: z}], prev: meta.prevLab && sv.some(x => x.pr) ? {vals: sv.map(x => get(x.pr, m))} : null,
      tipd: i => { const pv = get(sv[i].pr, m), st = steps[i]; if(st.fut) return {h: tipHead(st), n: 'Jeszcze przed nami.'};
        const rows = [{c: FD_COL.wplacone, l: 'Wpłacone', v: zl(w[i])}, {c: FD_COL.koszty, l: 'Koszty', v: zl(k[i])}, {c: FD_COL.zysk, l: 'Zysk', v: zl(z[i]), raw: z[i], dot: 1}];
        if(pv != null && st.pa) rows.push(Object.assign({c: 'var(--mut)', l: tipPrevL(st, nm[m].toLowerCase()), v: zl(pv), p: 1}, NFPTip.diff(get(sv[i].c, m), pv, zl, m !== 'koszty')));
        return {h: tipHead(st), rows, n: 'zysk netto = wpłacone netto (bez VAT) minus koszty'}; }};
    leg = legend([{cls: 'fd-c1', t: 'Wpłacone'}, {cls: 'fd-c2', t: 'Koszty'}, {cls: 'fd-c3', t: 'Zysk'}].concat(prevItem));
  } else if(money.includes(m)){
    const v = sv.map(x => get(x.c, m));
    cfg = {steps, bars: [{cls: 'b1', vals: v}], lines: [], prev: meta.prevLab && sv.some(x => x.pr) ? {vals: sv.map(x => get(x.pr, m))} : null,
      tipd: i => { const pv = get(sv[i].pr, m), st = steps[i]; if(st.fut) return {h: tipHead(st), n: 'Jeszcze przed nami.'};
        const rows = [{c: FD_COL[m] || 'var(--or)', l: nm[m], v: zl(v[i])}];
        if(pv != null && st.pa) rows.push(Object.assign({c: 'var(--mut)', l: tipPrevL(st), v: zl(pv), p: 1}, NFPTip.diff(v[i], pv, zl, true)));
        return {h: tipHead(st), rows}; }};
    leg = legend([{cls: 'fd-c1', t: nm[m]}].concat(prevItem));
  } else {
    /* wskaźniki liczone narastająco od początku okresu; pokazuję dopiero od momentu, gdy jest próba */
    const f = (ac) => { if(m === 'marza') return marzaOf(ac.zysk, ac.wplacone); if(m === 'cac') return ac.reklamy > 0 && ac.klienci > 0 ? ac.reklamy / ac.klienci : null; return ac.odbyte > 0 ? ac.klienci / ac.odbyte * 100 : null; };
    const cum = key => { const ac = {wplacone: 0, zysk: 0, reklamy: 0, klienci: 0, odbyte: 0}; return sv.map((x, i) => { const c = key === 'c' ? x.c : x.pr; if(!c || !c.any) return key === 'c' && !steps[i].fut ? f(ac) : null; ['wplacone', 'zysk', 'reklamy', 'klienci', 'odbyte'].forEach(q => ac[q] += c[q] || 0); return f(ac); }); };
    const cur = cum('c'), pv = meta.prevLab && sv.some(x => x.pr) ? cum('p') : null;
    cfg = {steps, bars: [], lines: [{cls: 'l1', vals: cur}], prev: pv ? {vals: pv} : null, yfmt: m === 'cac' ? kfmt : pcfmt,
      tipd: i => { const st = steps[i], f = x => m === 'cac' ? zl(x) : pc(x); if(st.fut) return {h: tipHead(st), n: 'Jeszcze przed nami.'};
        const rows = [{c: 'var(--or)', l: title.split(' narastająco')[0], v: cur[i] == null ? 'za mało danych' : f(cur[i]), raw: cur[i], dot: 1}];
        if(pv && pv[i] != null && st.pa) rows.push(Object.assign({c: 'var(--mut)', l: tipPrevL(st), v: f(pv[i]), p: 1}, NFPTip.diff(cur[i], pv[i], f, m !== 'cac')));
        return {h: tipHead(st), rows, n: 'liczone narastająco od początku okresu'}; }};

    leg = legend([{cls: 'fd-c1', t: title}].concat(pv ? [{cls: 'dash', t: 'Poprzedni okres (linia przerywana)'}] : []));
    note = m === 'marza' ? 'Procent pojawia się od ' + zl(minMarza()) + ' wpłaconych narastająco, wcześniej próba jest za mała.' : m === 'skut' ? 'Procent pojawia się od pierwszej odbytej rozmowy narastająco; na początku okresu próba jest mała, więc wartość mocno skacze.' : 'Wartość liczona narastająco: wydane reklamy podzielone przez nowych klientów od początku okresu.';
    if(!cur.some(v => v != null)) return card('wykres', title, 'jeden wykres, sterowany kaflem', `<div class="fd-note">W tym okresie za mało danych na ten wskaźnik w czasie. ${esc(note)} Wybierz dłuższy okres albo inny kafel.</div>`);
  }
  const noData = !(cfg.bars.concat(cfg.lines).some(s => s.vals.some(v => v != null && v !== 0)));
  if(noData) return card('wykres', title, 'jeden wykres, sterowany kaflem', `<div class="fd-note">W tym zakresie nie ma danych do narysowania wykresu.</div>`);
  const stepTxt = ({dni: 'dzień po dniu', tygodnie: 'tydzień po tygodniu (siedmiodniowe odcinki od początku okresu)', 'miesiące': 'miesiąc po miesiącu', kwartały: 'kwartał po kwartale'})[meta.kind];
  const sub = (p.id === 'dzis' || p.id === 'wczoraj' ? 'ostatnie 14 dni, zaznaczony wybrany dzień' : stepTxt) + ' · ' + p.name + ': ' + p.label;
  const body = `${leg}${svgChart(Object.assign({aria: title}, cfg))}${note ? `<div class="fd-note">${esc(note)}</div>` : ''}${steps.some(s => s.fut) ? '<div class="fd-note">Szare pola to dni, które jeszcze nie nadeszły.</div>' : ''}`;
  return card('wykres', title, sub, body);
}

/* ---------- karta rozwijana ---------- */
function card(id, title, sub, body, anchor){
  const shut = FD.closed.has(id);
  return `<section class="fd-card${shut ? ' shut' : ''}" ${anchor ? `id="${anchor}"` : ''}><button type="button" class="fd-sh" data-fd-sec="${id}" aria-expanded="${!shut}"><h3>${esc(title)}</h3><span class="fd-sd">${esc(sub || '')}</span><span class="fd-car">${shut ? '▸' : '▾'}</span></button>${shut ? '' : `<div class="fd-sb">${body}</div>`}</section>`;
}

/* ---------- cel ---------- */
function goalCard(){
  const g = NFPM.goal();
  if(!g) return '';
  if(!g.has) return card('cel', 'Cel miesiąca', 'realizacja celu wpłat i sprzedaży', `<div class="fd-note">Nie ustawiono celu. <a class="lnk" data-p="stan">Ustaw go w Stan i ustawienia</a>.</div>`);
  if(!g.any) return card('cel', 'Cel miesiąca: ' + g.month, 'realizacja celu wpłat i sprzedaży', `<div class="fd-note">Brak danych z tego miesiąca, więc postępu nie pokazuję.</div>`);
  const bar = (o, label) => {
    const pp = Math.min(100, Math.max(0, o.pct || 0)), ex = o.expectedPct != null ? Math.min(100, o.expectedPct) : null;
    const tempo = o.done ? '<span class="fd-up">cel osiągnięty</span>' : o.need == null ? 'to ostatni dzień miesiąca, brakuje ' + zl(o.goal - o.cur) : 'tempo ' + zl(o.perDay) + ' dziennie, potrzeba ' + zl(o.need) + ': <span class="' + (o.onTrack ? 'fd-up' : 'fd-dn') + '">' + (o.onTrack ? 'wyżej niż potrzeba' : 'niżej niż potrzeba') + '</span>';
    return `<div><div class="fd-gh"><span>${esc(label)}</span><b>${zl(o.cur)} <i>z ${zl(o.goal)} · ${pc(o.pct)}</i></b></div><div class="fd-gb"><i style="width:${pp}%"></i>${ex != null ? `<u style="left:${ex}%" title="Gdzie powinniśmy być dziś"></u>` : ''}</div>
      <div class="fd-note">Prognoza na koniec miesiąca: <b>${zl(o.forecast)}</b> (${pc(o.forecastPct)} celu). ${tempo}.</div></div>`;
  };
  return card('cel', 'Cel miesiąca: ' + g.month, 'dzień ' + g.el + ' z ' + g.dim + ', cel dotyczy bieżącego miesiąca niezależnie od wybranego okresu',
    `<div class="fd-goal">${g.wpl ? bar(g.wpl, 'Wpłacone') : ''}${g.zak ? bar(g.zak, 'Zakontraktowane (sprzedaż)') : ''}</div><div class="fd-note">Kreska pokazuje, gdzie powinniśmy być dziś.${g.def ? ' ' + hmDefTxt() + ' Zmienisz go w <a class="lnk" data-p="stan">Stan i ustawienia</a>.' : ''}</div>`);
}

/* ---------- sekcje 5 do 9 ---------- */
/* ---------- ROZLICZENIE OKRESU: od wpłat do zysku netto, krok po kroku (ta sama liczba co kafel Zysk) ---------- */
function settleCard(p, t){
  if(t.wplacone == null || t.koszty == null) return card('rozliczenie', 'Rozliczenie okresu', 'od wpłat do zysku netto', '<div class="fd-note">Brak danych o wpłatach albo kosztach, więc rozliczenia nie pokażę.</div>');
  const cc = costCats(p.from, p.to, t.koszty, t.reklamy).c, pw = fnProw(p.from, p.to);
  const wplN = fnNetW(t.wplacone), wplB = vatNetto() ? t.wplacone * (1 + VAT_RATE) : t.wplacone, vat = wplB - wplN;
  const prS = pw ? pw.sprz : 0, prT = pw ? pw.setter : 0, prRest = (cc['Prowizje'] || 0) - prS - prT;
  const lines = [
    ['Reklamy', cc['Reklamy'], 'wydatki z Mety'],
    ['Narzędzia', cc['Narzędzia'], 'abonamenty i serwery'],
    ['Podwykonawcy', cc['Podwykonawcy'], 'montaż, grafika, nagrania'],
    ['Realizacja usług klientów', cc['Realizacja'], 'koszt wykonania usług: ' + (CFG.realizacja || 0) + '% wpłat netto (Twoje ustawienie)'],
    ['Wynagrodzenia stałe', cc['Wynagrodzenia'], 'zlecenia i obsługa klienta (bez prowizji)'],
    ['Prowizje sprzedawcy', prS, fnStw('sprz') + ' wartości sprzedaży (netto)'],
    ['Prowizje setterów', prT, fnStw('setter') + ' wartości sprzedaży (netto)'],
    ['Pozostałe', (cc['Pozostałe'] || 0) + (prRest > 0.5 ? prRest : 0), 'koszty bez podziału na kategorie']
  ].filter(x => x[1] > 0.5);
  const kosztyRazem = lines.reduce((a, x) => a + x[1], 0), zysk = wplN - kosztyRazem, diff = zysk - (t.zysk != null ? t.zysk : zysk);
  const row = (l, v, d, cls) => `<tr class="${cls || ''}"><td>${esc(l)}</td><td class="r">${cls === 'minus' ? '− ' : ''}${zl(v)}</td><td class="m">${esc(d || '')}</td><td class="r m">${wplN > 0 && cls !== 'sum0' ? pc(Math.abs(v) / wplN * 100) : ''}</td></tr>`;
  const body = `<div class="fd-set"><table>
    <tr><th>Pozycja</th><th class="r">Kwota</th><th>Skąd</th><th class="r">% wpłat netto</th></tr>
    ${row('Wpłacone (z VAT)', wplB, 'pieniądze, które weszły na konto', 'sum0')}
    ${row('VAT', vat, 'nie jest przychodem firmy', 'minus')}
    ${row('Wpłacone netto', wplN, 'podstawa zysku', 'sum')}
    ${lines.map(x => row(x[0], x[1], x[2], 'minus')).join('')}
    ${row('Koszty razem', kosztyRazem, 'tyle samo co kafel „Koszty”', 'sum')}
    ${row('ZYSK NETTO', zysk, 'wpłacone netto minus koszty razem', 'tot')}
  </table>${Math.abs(diff) > 1 ? `<div class="fd-note">Uwaga: różnica do kafla Zysk wynosi ${zl(diff)}.</div>` : ''}<div class="fd-note">Prowizje sprzedawcy i setterów liczę od wartości netto sprzedaży z umów podpisanych w okresie. Kto ile z tego dostał: strona <a data-p="rozliczenia" style="cursor:pointer">Rozliczenia</a>.</div></div>`;
  return card('rozliczenie', 'Rozliczenie okresu', 'od wpłat do zysku netto, krok po kroku', body);
}

function sectionsTail(p, t, S){
  return [cashCard(p, t, S), settleCard(p, t), costCard(p, t), agingCard(), tableCard(p, S), clientsCard(p, t)].join('');
}

function cashCard(p, t, S){
  const steps = stepsOf(p), meta = steps_meta, sv = stepVals(steps);
  let a = 0, b = 0;
  const cur = sv.map((x, i) => { if(steps[i].fut) return null; a += (x.c.any ? fnNetW(x.c.wplacone || 0) - (x.c.koszty || 0) : 0); return a; });
  const pv = meta.prevLab && sv.some(x => x.pr) ? sv.map(x => { if(x.pr) b += fnNetW(x.pr.wplacone || 0) - (x.pr.koszty || 0); return x.pr ? b : null; }) : null;
  let chart;
  if(!t.any || t.wplacone == null || t.koszty == null) chart = '<div class="fd-note">Brak danych o wpłatach i kosztach, więc przepływu nie rysuję.</div>';
  else chart = legend([{cls: 'fd-c3', t: 'Narastający wynik netto: wpłacone netto minus koszty'}].concat(pv ? [{cls: 'dash', t: 'Poprzedni okres (linia przerywana)'}] : [])) + svgChart({steps, bars: [], lines: [{cls: 'l3', vals: cur}], prev: pv ? {vals: pv} : null, h: 240, w: Math.max(320, Math.round((chartW() - 24) / 2)), aria: 'Przepływ gotówki',
    tipd: i => { const st = steps[i]; if(cur[i] == null) return {h: tipHead(st), n: 'Jeszcze przed nami.'};
      const rows = [{c: 'var(--ok)', l: 'Narastający wynik', v: zl(cur[i]), raw: cur[i], dot: 1}];
      if(pv && pv[i] != null && st.pa) rows.push(Object.assign({c: 'var(--mut)', l: tipPrevL(st), v: zl(pv[i]), p: 1}, NFPTip.diff(cur[i], pv[i], zl, true)));
      return {h: tipHead(st), rows, n: 'wpłacone netto minus koszty, liczone od początku okresu'}; }}) + '<div class="fd-note">'+(p.one ? 'Liczone od początku widocznego zakresu (14 dni).' : 'Liczone od początku wybranego okresu.')+' Linia rośnie, gdy wpłaty są większe niż koszty.</div>';
  const f = forecast();
  let fc;
  if(!f) fc = '<div class="fd-note">Brak faktur w danych, więc prognozy wpływów nie liczę.</div>';
  else {
    const row = h => { const x = f.H[h], tot = x.issued + x.planned; return `<div><small>Najbliższe ${h} dni</small><b>${zl(tot)}</b><em>${zl(x.issued)} z wystawionych faktur, ${zl(x.planned)} z rat jeszcze niewystawionych</em></div>`; };
    const wm = Math.max(1, ...f.weeks);
    const wk = f.weeks.map((v, i) => `<i${NFPTip.attr({h: 'Tydzień ' + (i + 1) + ' prognozy', rows: [{c: 'var(--or)', l: 'Spodziewane wpływy', v: zl(v)}]})} style="flex:1;display:block;height:${Math.max(2, v / wm * 100)}%;background:linear-gradient(180deg,#ffa24d,var(--or));border-radius:6px 6px 2px 2px;opacity:${v > 0 ? 1 : .2}"></i>`).join('');
    fc = `<div class="fd-fc">${row(30)}${row(60)}${row(90)}</div>
      <div style="display:flex;align-items:flex-end;gap:4px;height:64px;margin:6px 0 2px">${wk}</div><div class="fd-note" style="margin-top:2px">Wpływy tydzień po tygodniu przez najbliższe 13 tygodni.</div>
      <div class="fd-note"><b>Założenie:</b> ${f.hasHist ? 'wpłynie ' + pc(f.rate * 100) + ' należności (tyle z faktur z ostatnich 12 miesięcy zostało opłaconych), średnio ' + f.lag + ' ' + plu(f.lag, 'dzień', 'dni', 'dni') + ' po terminie' : 'brak historii płatności, więc nie koryguję prognozy o skuteczność płatności'}. Raty po terminie liczę, że wpłyną w ciągu miesiąca.${f.skippedN ? ' Pominąłem ' + f.skippedN + ' ' + plu(f.skippedN, 'płatność', 'płatności', 'płatności') + ' ponad 30 dni po terminie (' + zl(f.skipped) + '), bo nie wiadomo, czy wpłyną.' : ''}</div>`;
  }
  return card('przeplyw', 'Cash flow i prognoza wpływów', 'skąd wzięła się gotówka i ile wpłynie w najbliższych 30, 60 i 90 dniach', `<div class="fd-two" style="margin-bottom:0"><div>${chart}</div><div>${fc}</div></div>`);
}

function costCard(p, t){
  if(t.koszty == null) return card('koszty', 'Struktura kosztów', 'na co idą pieniądze', '<div class="fd-note">Brak danych o kosztach w tym okresie.</div>');
  const cc = costCats(p.from, p.to, t.koszty, t.reklamy), tp = t.prev && t.prev.any && t.prev.koszty != null ? t.prev : null;
  const pc2 = tp ? costCats(p.pf, p.pt, tp.koszty, tp.reklamy) : null;
  const keys = CATS.concat(['Pozostałe']).filter(k => cc.c[k] > 0.5 || (pc2 && pc2.c[k] > 0.5)).sort((x, y) => cc.c[y] - cc.c[x]);
  if(!keys.length || cc.total <= 0) return card('koszty', 'Struktura kosztów', 'na co idą pieniądze', '<div class="fd-note">W tym okresie nie ma kosztów.</div>');
  const mx = Math.max(...keys.map(k => cc.c[k]));
  const chg = k => {
    if(!pc2 || p.id === 'lata') return '';
    const a = cc.c[k], b = pc2.c[k];
    if(b <= 0.5) return a > 0.5 ? '<span class="fd-dn">nowe</span>' : '';
    if(Math.max(a, b) < 500) return '';
    const d = (a - b) / b * 100; if(Math.abs(d) < 1) return '<span class="fd-mut">bez zmian</span>';
    return `<span class="${d > 0 ? 'fd-dn' : 'fd-up'}">${d > 0 ? '▲' : '▼'} ${Math.round(Math.abs(d))}%</span>`;
  };
  const rows = keys.map(k => `<div class="fd-cb"${NFPTip.attr({h: k === 'Pozostałe' ? 'Pozostałe (bez podziału)' : k, rows: [{c: 'var(--or)', l: 'Koszty', v: zl(cc.c[k])}, {l: 'Udział w kosztach', v: pc(cc.c[k] / cc.total * 100)}].concat(pc2 && p.id !== 'lata' ? [Object.assign({c: 'var(--mut)', l: 'Poprzedni okres, ' + (p.prevName || ''), v: zl(pc2.c[k]), p: 1}, NFPTip.diff(cc.c[k], pc2.c[k], zl, false))] : [])})}><span>${esc(k === 'Pozostałe' ? 'Pozostałe (bez podziału)' : k)}</span><div class="bar"><i style="width:${cc.c[k] / mx * 100}%"></i></div><span class="val"><b>${zl(cc.c[k])}</b><span>${pc(cc.c[k] / cc.total * 100)}</span> ${chg(k)}</span></div>`).join('');
  const out = '';
  return card('koszty', 'Struktura kosztów', 'na co idą pieniądze, udział w kosztach i zmiana względem poprzedniego okresu', `${rows}<div class="fd-note">Razem <b>${zl(cc.total)}</b>, tyle samo co kafel „Koszty". Strzałka przy kosztach: w górę na czerwono (wydajemy więcej), w dół na zielono.${cc.scaled ? ' Kategorie z Notion przekraczały sumę kosztów, więc przeskalowałem je proporcjonalnie do sumy.' : ''}</div>${out}`);
}

function agingCard(){
  const fv = R('faktury');
  if(!fv.length) return card('naleznosci', 'Wiekowanie należności i przypomnienia', 'kto jeszcze nie zapłacił', '<div class="fd-note">Brak faktur w Notion albo jeszcze ich nie pobrano, więc należności nie liczę.</div>', 'fdAging');
  const a = aging(), o = overdueInfo();
  let body = '';
  if(!a.n) body += '<div class="fd-note">Brak wystawionych i nieopłaconych faktur.</div>';
  else body += `<div class="fd-ag">${a.b.map(x => x.v > 0 ? `<i style="width:${x.v / a.total * 100}%;background:${x.c}" ${NFPTip.attr({h: x.l, rows: [{c: x.c, l: 'Do zapłaty', v: zl(x.v)}, {l: 'Faktur', v: num(x.n)}], n: Math.round(x.v / a.total * 100) + '% należności'})}></i>` : '').join('')}</div>
    <div class="fd-agl">${a.b.map(x => `<div><span class="fd-sw" style="background:${x.c}"></span><small>${esc(x.l)}</small><b>${zl(x.v)}</b><em>${num(x.n)} ${plu(x.n, 'faktura', 'faktury', 'faktur')}</em></div>`).join('')}</div>
    <div class="fd-note">Liczone na dziś (${esc(fnFmt(ref()))}) z faktur wystawionych i nieopłaconych, razem ${zl(a.total)}.</div>`;
  const list = o.od.slice().sort((x, y) => (daysAfter(y) || 0) - (daysAfter(x) || 0));
  body += '<h4 style="margin:var(--sp-5) 0 var(--sp-1);font-size:var(--fs-md);font-weight:var(--fw-semi)">Do przypomnienia</h4>';
  if(!list.length) body += '<div class="fd-note">Żadna faktura nie jest po terminie.</div>';
  else {
    body += `<div class="fd-rem">${list.slice(0, 6).map(r => {
      const d = daysAfter(r), cl = firmOf(r) || DASH, sent = window.HMS && HMS.sent[r.url], conf = window.HMS && HMS.rem === r.url;
      const act = sent ? '<span class="pill up">Przypomnienie wysłane</span>' : conf ? `<span>Wysłać do ${sn(cl)}? <button type="button" class="btn pri" data-hm-remok="${esc(r.url)}">Tak, wyślij</button> <button type="button" class="btn" data-hm-remno="1">Anuluj</button></span>` : `<button type="button" class="btn" data-hm-rem="${esc(r.url)}">Wyślij przypomnienie</button>`;
      return `<div class="fd-rr"><div><b>${sn(cl)}</b><small>${esc(titleOf(r))}${r['Rata'] ? ' · rata ' + esc(r['Rata']) : ''}</small></div><span class="am">${zl(pozostalo(r))}</span><span class="pl pill ${fnAgePill(d)}">${d} ${plu(d, 'dzień', 'dni', 'dni')} po terminie</span><div class="ac">${act}</div></div>`;
    }).join('')}</div>
    <div class="fd-note">${list.length > 6 ? '+ ' + (list.length - 6) + ' więcej w widoku <a class="lnk" data-p="zalegle">Zaległe płatności</a>. ' : ''}To na razie podgląd: przycisk oznacza przypomnienie jako wysłane w panelu, nic nie jest wysyłane do klienta. Możesz to cofnąć.</div>`;
  }
  return card('naleznosci', 'Wiekowanie należności i przypomnienia', a.n ? num(a.n) + ' ' + plu(a.n, 'otwarta faktura', 'otwarte faktury', 'otwartych faktur') + ', ' + (o.n ? o.n + ' ' + o.noun(o.n) : 'nic po terminie') : 'kto jeszcze nie zapłacił', body, 'fdAging');
}

/* ---------- tabela wyniku ---------- */
function rowCells(n){
  const c = sumG(n.from, n.to);
  if(!c.any) return {any: false};
  return {any: true, w: c.wplacone, f: c.zafakturowane, z: c.zakontraktowane, k: c.koszty, y: c.zysk, m: marzaOf(c.zysk, c.wplacone)};
}
function tableCard(p, S){
  const tr = treeOf(p, S), key = p.id;
  if(!FD.seen.has(key)){ FD.seen.add(key); FD.open.clear(); const last = tr.top[tr.top.length - 1]; if(last && last.kids && last.kids().length) FD.open.add(last.id); }
  const rows = flatten(tr.top, 0, [], true);
  const fmt = v => v == null ? DASH : zl(v);
  const ys = v => v == null ? DASH : `<span class="${v < 0 ? 'neg' : ''}">${zl(v)}</span>`;
  const hd = '<tr>' + [tr.first, 'Wpłacone', 'Zafakturowane', 'Zakontraktowane', 'Koszty', 'Zysk', 'Marża'].map(x => `<th>${esc(x)}</th>`).join('') + '</tr>';
  const body = rows.map(n => {
    const c = rowCells(n), open = FD.open.has(n.id), caret = n.hasKids ? `<span class="car">${open ? '▾' : '▸'}</span>` : '<span class="car"></span>';
    const lab = `<span style="padding-left:${n.lvl * 22}px">${caret}${esc(n.l)}</span>`;
    if(!c.any) return `<tr class="l${Math.min(n.lvl, 2)}${n.hasKids ? ' x' : ''}" ${n.hasKids ? `data-fd-x="${esc(n.id)}"` : ''}><td>${lab}</td>${('<td>' + DASH + '</td>').repeat(6)}</tr>`;
    return `<tr class="l${Math.min(n.lvl, 2)}${n.hasKids ? ' x' : ''}" ${n.hasKids ? `data-fd-x="${esc(n.id)}"` : ''}><td>${lab}</td><td>${fmt(c.w)}</td><td>${fmt(c.f)}</td><td>${fmt(c.z)}</td><td>${fmt(c.k)}</td><td>${ys(c.y)}</td><td>${c.m == null ? DASH : `<span class="${c.m < 0 ? 'neg' : ''}">${pc(c.m)}</span>`}</td></tr>`;
  }).join('');
  const tt = rowCells({from: tr.top.length ? tr.top[0].from : p.from, to: tr.top.length ? tr.top[tr.top.length - 1].to : p.to});
  const foot = `<tr class="tot"><td>Suma</td>${tt.any ? `<td>${fmt(tt.w)}</td><td>${fmt(tt.f)}</td><td>${fmt(tt.z)}</td><td>${fmt(tt.k)}</td><td>${ys(tt.y)}</td><td>${tt.m == null ? DASH : pc(tt.m)}</td>` : ('<td>' + DASH + '</td>').repeat(6)}</tr>`;
  const anyK = tr.top.some(n => n.kids && n.kids().length);
  const btns = `<div class="fd-btns">${anyK ? '<button type="button" class="btn" data-fd-all="open">Rozwiń wszystko</button><button type="button" class="btn" data-fd-all="close">Zwiń wszystko</button>' : ''}<button type="button" class="btn" data-fd-csv="1">Pobierz CSV całości</button></div>`;
  const hist = S.demo && tr.top.some(n => { const r = n.from.slice(0, 7); return S.months[r] && S.months[r].hist && !S.dayMonths[r]; });
  return card('tabela', p.id === 'lata' ? 'Wynik rok po roku' : 'Wynik miesiąc po miesiącu', tr.title + '. Kliknij wiersz, żeby rozwinąć', `${btns}<div class="fd-tb"><table>${hd}${body}${foot}</table></div><div class="fd-note">Marża pojawia się od ${zl(minMarza())} wpłaconych w wierszu. Domyślnie rozwinięty jest tylko najnowszy okres. Tydzień przecięty granicą miesiąca pokazuje tylko swoją część, więc wpłata za fakturę z końca poprzedniego miesiąca może być w nim większa od zafakturowanego.${hist ? ' Starsze miesiące to dane historyczne (przykład), bez podziału na tygodnie i dni.' : ''}</div>`);
}

function csvAll(){
  if(!CUR) return;
  const {p, S} = CUR, tr = treeOf(p, S);
  const all = []; (function walk(ns, l){ ns.forEach(n => { n.lvl = l; all.push(n); if(n.kids) walk(n.kids(), l + 1); }); })(tr.top, 0);
  const q = v => typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const line = (lvl, n, c) => [q(lvl), q(n), q(c.any ? c.w : ''), q(c.any ? c.f : ''), q(c.any ? c.z : ''), q(c.any ? c.k : ''), q(c.any ? c.y : ''), q(c.any && c.m != null ? c.m : '')].join(';');
  const head = ['Poziom', tr.first, 'Wpłacone (' + VATM + ')', 'Zafakturowane (' + VATM + ')', 'Zakontraktowane (' + VATM + ')', 'Koszty (netto)', 'Zysk (' + VATM + ')', 'Marża (%)'].map(q).join(';');
  const rows = all.map(n => line(n.lvl + 1, n.l, rowCells(n)));
  rows.push(line(0, 'Suma', rowCells({from: tr.top.length ? tr.top[0].from : p.from, to: tr.top.length ? tr.top[tr.top.length - 1].to : p.to})));
  const blob = new Blob(['﻿' + [head].concat(rows).join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'dashboard-finansowy-' + VATM + '-' + p.id + '-' + p.from + '.csv'; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- najwięksi klienci ---------- */
function clientsCard(p, t){
  const sub = 'wg wpłat w wybranym okresie i zależność od największych';
  if(t.wplacone == null || !(t.wplacone > 0)) return card('klienci', 'Najwięksi klienci', sub, '<div class="fd-note">Brak wpłat w tym okresie.</div>');
  const m = {}; let attr = 0;
  fInv().forEach(r => {
    const d = d10(r['Data zapłaty']), amt = fnVat((nn(r['Kwota zapłacona']) || 0) * plnRate(r));
    if(!d || d < p.from || d > p.to || amt <= 0) return;
    const nm = firmOf(r) || 'Bez przypisanego klienta';
    m[nm] = (m[nm] || 0) + amt; attr += amt;
  });
  if(!attr) return card('klienci', 'Najwięksi klienci', sub, '<div class="fd-note">W tym okresie wpłaty nie mają przypisanych klientów w fakturach.</div>');
  const list = Object.entries(m).sort((a, b) => b[1] - a[1]);
  const top1 = list[0][1] / attr * 100, top3 = list.slice(0, 3).reduce((a, x) => a + x[1], 0) / attr * 100;
  const shown = list.slice(0, 7), mx = shown[0][1], rest = list.slice(7).reduce((a, x) => a + x[1], 0);
  const cov = t.wplacone > 0 ? attr / t.wplacone * 100 : null;
  const risk = list.length > 1 && top1 >= 40 ? ' <span class="pill dn">duża zależność od jednego klienta</span>' : '';
  return card('klienci', 'Najwięksi klienci', sub, `<div class="fd-conc"><div><small>Największy klient</small><b>${pc(top1)}</b><span class="fd-note">wpłat${risk}</span></div><div><small>Trzech największych</small><b>${pc(list.length >= 3 ? top3 : 100)}</b><span class="fd-note">wpłat${list.length < 3 ? ' (klientów jest mniej niż trzech)' : ''}</span></div></div>
    ${shown.map((x, i) => `<div class="fd-cl"><span class="nr">${i + 1}</span><span>${x[0] === 'Bez przypisanego klienta' ? esc(x[0]) : sn(x[0])}</span><div class="bar"><i style="width:${x[1] / mx * 100}%"></i></div><span class="val"><b>${zl(x[1])}</b><span>${pc(x[1] / attr * 100)}</span></span></div>`).join('')}
    ${rest > 0 ? `<div class="fd-note">+ ${list.length - 7} ${plu(list.length - 7, 'klient', 'klientów', 'klientów')} razem ${zl(rest)} (${pc(rest / attr * 100)}).</div>` : ''}
    <div class="fd-note">Udziały liczone z wpłat przypisanych do klientów w fakturach (${zl(attr)}${cov != null && Math.abs(cov - 100) > 0.5 ? ', czyli ' + pc(cov) + ' wpłaconych w okresie' : ''}). Duża zależność: gdy największy klient daje co najmniej 40% wpłat.</div>`);
}

/* ---------- zdarzenia ---------- */
document.addEventListener('click', e => {
  if(S.page !== 'findash') return;
  const t = e.target.closest('[data-fd-p],[data-fd-m],[data-fd-sec],[data-fd-x],[data-fd-all],[data-fd-csv],[data-fd-go]'); if(!t) return;
  const d = t.dataset;
  if(d.fdP){ if(!normP(d.fdP)) return; FD.okres = d.fdP; store.set('findash_okres', FD.okres); render(true); }
  else if(d.fdM){ if(!METRICS.includes(d.fdM)) return; FD.metric = d.fdM; store.set('findash_metric', FD.metric); render(true); }
  else if(d.fdSec){ FD.closed.has(d.fdSec) ? FD.closed.delete(d.fdSec) : FD.closed.add(d.fdSec); store.set('findash_zwiniete', [...FD.closed]); render(true); }
  else if(d.fdX){ FD.open.has(d.fdX) ? FD.open.delete(d.fdX) : FD.open.add(d.fdX); render(true); }
  else if(d.fdAll){
    if(d.fdAll === 'open' && CUR){ allIds(treeOf(CUR.p, CUR.S).top, []).forEach(id => FD.open.add(id)); } else FD.open.clear();
    render(true);
  }
  else if(d.fdCsv){ csvAll(); }
  else if(d.fdGo){
    FD.closed.delete('naleznosci'); store.set('findash_zwiniete', [...FD.closed]); render(true);
    const el = document.getElementById('fdAging'); if(el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
});

window.pgFinDash = pgFinDash;
window.monthFrac = monthFrac; /* ta sama proporcja dni miesiąca w Rozliczeniach */
})();
