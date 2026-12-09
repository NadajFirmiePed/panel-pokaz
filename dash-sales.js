'use strict';
(function(){
/* Dashboard sprzedaży (panel v3, sektor SPRZEDAŻ). Zwraca window.pgSalesDash().
   Liczby: window.NFPM (metrics.js) dla okresów standardowych, to samo źródło (buildSeries/fnSum/fnRange z finanse.js) dla "Kilka lat"
   i dla wykresów, trendu i tabeli rozwijanej. Dzięki temu zgadza się z "Zgłoszenia wg okresów" (#sprzedaz) i Dashboardem głównym (#start).
   Okres: localStorage nfp_salesdash_okres (do testów adres &sokres=dzis|wczoraj|tydzien|miesiac|pmiesiac|kwartal|rok|lata).
   Kafel sterujący wykresem: nfp_salesdash_kpi (do testów &skpi=zgl|umow|odb|kli|zak|skut|przych|konw|avg|cac).
   Style z prefiksem sd-, wstrzykiwane jednokrotnie. */

const SD_PER = [['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['tydzien', 'Ten tydzień'], ['miesiac', 'Ten miesiąc'], ['pmiesiac', 'Poprzedni miesiąc'], ['kwartal', 'Kwartał'], ['rok', 'Rok'], ['lata', 'Kilka lat']];
const SD_ALIAS = {tydz: 'tydzien', mies: 'miesiac', pmies: 'pmiesiac', kw: 'kwartal'};
const SD_FN = {dzis: 'dzis', wczoraj: 'wczoraj', tydzien: 'tydz', miesiac: 'mies', pmiesiac: 'pmies', kwartal: 'kw', rok: 'rok', lata: 'lata'};
const SD_NAME = {dzis: 'Dziś', wczoraj: 'Wczoraj', tydzien: 'Ten tydzień', miesiac: 'Ten miesiąc', pmiesiac: 'Poprzedni miesiąc', kwartal: 'Ten kwartał', rok: 'Ten rok', lata: 'Kilka lat'};
const SD_WAGI = {'Nowa szansa': 10, 'Po rozmowie': 25, 'Oferta wysłana': 50, 'Negocjacje': 75};  /* waga etapu: założenie (szansa na wygraną w %) */
const SD_OPEN_ORDER = ['Nowa szansa', 'Po rozmowie', 'Oferta wysłana', 'Negocjacje'];
const SD_CLOSED = /Wygrana|Przegrana|Wstrzymana/;

const SD = {okres: 'miesiac', kpi: 'skut', sec: {}};
(function init(){
  let v = null, k = null;
  try { const q = new URLSearchParams(location.search); v = q.get('sokres'); k = q.get('skpi'); } catch(e){}
  if(!v) v = store.get('salesdash_okres', 'miesiac');
  v = SD_ALIAS[v] || v;
  SD.okres = SD_PER.some(p => p[0] === v) ? v : 'miesiac';
  if(!k) k = store.get('salesdash_kpi', 'skut');
  SD.kpi = k;
})();

/* ---------- style ---------- */
(function sdStyle(){
  if(document.getElementById('sdCss')) return;
  const el = document.createElement('style'); el.id = 'sdCss';
  el.textContent = `.sd-wrap{max-width:1180px;min-width:0}
.sd-wrap>*{min-width:0}
.sd-lead{font-size:var(--fs-md);line-height:1.5;margin:var(--sp-1) 0 var(--sp-2);max-width:900px}
.sd-lead b{font-weight:var(--fw-semi)}
.sd-alert{display:flex;width:fit-content;max-width:100%;align-items:center;gap:var(--sp-2);margin:var(--sp-1) 0 var(--sp-3);font-size:var(--fs-sm);font-weight:var(--fw-semi);border-radius:var(--r-pill);padding:5px 14px 5px 12px;background:var(--warn-bg);color:var(--warn)}
.sd-alert::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}
.sd-alert.ok{background:var(--ok-bg);color:var(--ok)}
.sd-per{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;margin:var(--sp-2) 0 var(--sp-1);border-radius:var(--r-pill);background:var(--field)}
.sd-per button{height:var(--h-ctl-sm);padding:0 var(--sp-4);border:0;border-radius:var(--r-pill);background:transparent;color:var(--ink-2);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.sd-per button:hover{background:var(--hover)}
.sd-per button.on{background:var(--seg-on-bg);color:var(--seg-on-ink);font-weight:var(--fw-semi)}
.sd-scope{color:var(--mut);font-size:var(--fs-sm);margin:var(--sp-2) 2px var(--sp-3)}
.sd-hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);margin-bottom:var(--gap)}
.sd-four{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap)}
.sd-more{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:var(--gap);margin-bottom:var(--gap)}
.sd-tile{all:unset;box-sizing:border-box;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);display:flex;flex-direction:column;gap:3px;min-width:0;cursor:pointer;color:var(--ink);box-shadow:var(--shadow)}
.sd-tile:hover{border-color:color-mix(in srgb,var(--or) 45%,var(--line))}
.sd-tile:focus-visible{box-shadow:var(--focus)}
.sd-tile.on{border-color:var(--or);box-shadow:var(--focus)}
.sd-tile.sd-big{background:linear-gradient(180deg,var(--or2),var(--surface) 70%)}
.sd-l{font-size:var(--kpi-label-size);font-weight:var(--fw-medium);color:var(--mut)}
.sd-big .sd-l{font-size:var(--fs-sm);font-weight:var(--fw-semi);letter-spacing:var(--ls-caps);color:var(--ink-2)}
.sd-v{font:var(--fw-semi) var(--kpi-size)/1.15 var(--font-sans);letter-spacing:-.02em;margin:3px 0 2px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.sd-big .sd-v{font-size:var(--fs-hero)}
.sd-v small{font-size:.55em;font-weight:var(--fw-medium);color:var(--mut)}
.sd-s{font-size:var(--fs-sm);color:var(--mut);line-height:1.4}
.sd-s b{color:var(--ink);font-weight:var(--fw-semi)}
.sd-dl{margin-top:auto;padding-top:var(--sp-2);font-size:var(--fs-sm);font-weight:var(--fw-semi);line-height:1.4}
.sd-dl .nfpm-d{font-size:var(--fs-sm);font-weight:var(--fw-semi)}
.sd-mut{color:var(--mut);font-weight:var(--fw-medium)}
.sd-ref{display:inline-block;margin-top:3px;font-size:var(--fs-xs);font-weight:var(--fw-semi);color:var(--ink);background:var(--or2);border-radius:var(--r-pill);padding:2px 10px}
.sd-hint{font-size:var(--fs-sm);color:var(--mut);margin:calc(var(--sp-2) * -1) 2px var(--sp-3)}
details.sd-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);margin-bottom:var(--gap);box-shadow:var(--shadow)}
details.sd-card>summary{cursor:pointer;list-style:none;padding:var(--card-pad);display:flex;align-items:baseline;gap:var(--sp-3);flex-wrap:wrap}
details.sd-card>summary::-webkit-details-marker{display:none}
details.sd-card>summary::before{content:"▸";color:var(--or);font-weight:var(--fw-semi);width:16px}
details.sd-card[open]>summary::before{content:"▾"}
details.sd-card>summary h3{margin:0;font-size:var(--fs-md);font-weight:var(--fw-semi)}
details.sd-card>summary span{color:var(--mut);font-size:var(--fs-sm)}
.sd-body{padding:0 20px 18px}
.sd-leg{display:flex;gap:var(--sp-5);flex-wrap:wrap;font-size:var(--fs-sm);color:var(--mut);margin:0 0 var(--sp-2)}
.sd-leg span{display:inline-flex;align-items:center;gap:var(--sp-2)}
.sd-sw{width:20px;height:0;border-top:var(--chart-stroke) solid var(--or);display:inline-block;border-radius:var(--r-pill)}
.sd-sw.p{border-top:var(--chart-stroke) dashed var(--mut)}
.sd-svgw{overflow-x:auto}
.sd-svg{width:100%;min-width:620px;height:auto;display:block}
.sd-svg text{fill:var(--chart-axis);font:var(--fs-xs) var(--font-sans)}
.sd-svg .sd-t2{font-size:var(--fs-xs)}
.sd-svg .sd-gl{stroke:var(--chart-grid);stroke-width:1}
.sd-svg .sd-la{stroke:var(--chart-line);stroke-width:var(--chart-stroke);fill:none;stroke-linejoin:round;stroke-linecap:round;filter:var(--chart-glow,none)}
.sd-svg .sd-lb{stroke:var(--chart-line-3);stroke-width:1.5;fill:none;stroke-dasharray:5 5;stroke-linecap:round;opacity:.85}
.sd-svg .sd-ar{fill:url(#nfpArea);stroke:none}
.sd-svg .sd-dpa{fill:var(--chart-line);stroke:var(--surface);stroke-width:1.5}
.sd-svg .sd-dpb{fill:var(--chart-line-3);stroke:var(--surface);stroke-width:1}
.sd-svg .sd-hit{fill:transparent}
.sd-fun{display:grid;gap:var(--sp-3)}
.sd-fr{display:grid;grid-template-columns:150px minmax(0,1fr) 170px;gap:var(--sp-4);align-items:center}
.sd-fn{font-weight:var(--fw-semi);font-size:var(--fs-base)}
.sd-fb{height:24px;background:var(--field);border-radius:var(--r-pill);overflow:hidden}
.sd-fb i{display:block;height:100%;background:linear-gradient(90deg,#ffb066,var(--or));border-radius:var(--r-pill);min-width:4px}
.sd-fv{font-size:var(--fs-base)}
.sd-fv b{font:var(--fw-semi) var(--fs-lg) var(--font-sans);margin-right:var(--sp-2);font-variant-numeric:tabular-nums}
.sd-fv span{color:var(--mut);font-size:var(--fs-sm)}
.sd-fnote{font-size:var(--fs-sm);color:var(--mut);margin-top:var(--sp-3)}
.sd-chips{display:flex;gap:var(--sp-2);flex-wrap:wrap;margin-top:var(--sp-3)}
.sd-chip{font-size:var(--fs-xs);border:1px solid var(--line);border-radius:var(--r-pill);padding:3px 10px;color:var(--mut);background:var(--surface-2)}
.sd-chip b{color:var(--ink)}
.sd-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap)}
.sd-sub{font-weight:var(--fw-semi);font-size:var(--fs-base);margin:var(--sp-4) 0 var(--sp-2)}
.sd-tb{overflow:auto}
.sd-tb table{width:100%;border-collapse:collapse}
.sd-tb td.sd-n,.sd-tb th.sd-n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.sd-tb tr.sd-tot td{font-weight:var(--fw-semi);border-top:1px solid var(--line-strong);background:var(--surface-2)}
.sd-tb tr.sd-x{cursor:pointer}
.sd-tb tr.sd-l0 td{font-weight:var(--fw-semi)}
.sd-tb tr.sd-l1 td{background:var(--surface-2)}
.sd-tb tr.sd-l2 td,.sd-tb tr.sd-l3 td{color:var(--mut)}
.sd-car{display:inline-block;width:20px;color:var(--accent-text);font-weight:var(--fw-semi);font-size:var(--fs-lg);line-height:1}
.sd-btns{display:flex;gap:var(--sp-2);flex-wrap:wrap;margin:0 0 var(--sp-3)}
.sd-btn{border:1px solid var(--line);background:var(--btn-bg);color:var(--ink);border-radius:var(--r-pill);padding:0 var(--sp-4);font:var(--fw-medium) var(--fs-sm) var(--font-sans);cursor:pointer;height:var(--h-ctl-sm)}
.sd-btn:hover{border-color:var(--line-strong)}
.sd-goal{display:grid;gap:var(--sp-3)}
.sd-small{font-size:var(--fs-xs);font-weight:var(--fw-medium);color:var(--mut)}
.sd-gh{display:flex;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;font-size:var(--fs-base);margin-bottom:var(--sp-2)}
.sd-gh i{font-style:normal;color:var(--mut)}
.sd-bar{position:relative;height:8px;border-radius:var(--r-pill);background:var(--field)}
.sd-bar>i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or))}
.sd-bar>u{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);border-radius:var(--r-pill);text-decoration:none;opacity:.7}
.sd-gf{font-size:var(--fs-sm);color:var(--mut);margin-top:var(--sp-2)}
.sd-gf b{color:var(--ink)}
.sd-up{color:var(--ok)}.sd-dn{color:var(--bad)}
.sd-rr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px var(--sp-4);padding:var(--sp-3) 0;border-top:1px solid var(--line);font-size:var(--fs-base)}
.sd-rr:first-child{border-top:0}
.sd-rr small{display:block;color:var(--mut);font-size:var(--fs-sm)}
.sd-rr .sd-why{color:var(--bad);font-weight:var(--fw-semi);font-size:var(--fs-sm)}
.sd-rr b.sd-kw{font:var(--fw-semi) var(--fs-lg) var(--font-sans);text-align:right;font-variant-numeric:tabular-nums}
.sd-pb{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr) auto;gap:var(--sp-3);align-items:center;padding:6px 0;font-size:var(--fs-base)}
.sd-pb .tr{height:8px;background:var(--field);border-radius:var(--r-pill);overflow:hidden}
.sd-pb .tr i{display:block;height:100%;background:var(--bad);opacity:.75;border-radius:var(--r-pill)}
.sd-pb span{color:var(--mut);font-size:var(--fs-sm);white-space:nowrap}
.sd-ok{color:var(--mut);font-size:var(--fs-base);padding:6px 0}
.sd-empty{padding:var(--sp-6);font-size:var(--fs-base);color:var(--mut)}
@media(max-width:1440px){.sd-two-tb{grid-template-columns:minmax(0,1fr)}}
@media(max-width:1000px){.sd-hero{grid-template-columns:minmax(0,1fr)}.sd-two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:700px){
  .sd-fr{grid-template-columns:minmax(0,1fr)}.sd-pb{grid-template-columns:minmax(0,1fr)}
  .sd-per button{flex:1 1 44%}
  details.sd-card>summary{padding:var(--sp-3) var(--sp-4)}.sd-body{padding:0 var(--sp-4) var(--sp-4)}
  .sd-four,.sd-more{grid-template-columns:1fr}
}
`;
  document.head.appendChild(el);
})();

/* ---------- pomocnicze ---------- */
const sdPct = v => v == null ? '–' : (v < 10 && v % 1 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v))) + '%';
const sdN = v => v == null ? '–' : num(v);
const sdZl = v => v == null ? '–' : zl(v);
const sdMin = () => NFPM.minTrials();
const sdDays = (a, b) => Math.round((fnD(b) - fnD(a)) / 864e5) + 1;
const R0 = v => v == null ? null : Math.round(v);
const sdSer = () => NFPM.series();

/* sumy z tych samych źródeł co NFPM.totals (z bramką pustych źródeł poza demo) */
function sdPack(from, to){
  const none = {any: false, zgloszenia: null, zgloszeniaReklamy: null, umowione: null, odbyte: null, klienci: null, zakontraktowane: null, wplacone: null, reklamy: null};
  const ser = sdSer(); if(!ser || ser.empty || from > to) return none;
  const c = fnSum(ser, from, to); if(!c.any) return none;
  const s = c.s;
  const t = {any: true, zgloszenia: R0(s.leady), zgloszeniaReklamy: R0(s.leadyReklamy), umowione: R0(s.zapisy), odbyte: R0(s.rozmowy), klienci: R0(s.klienci), zakontraktowane: s.zakontraktowane, wplacone: s.wplacone, reklamy: s.reklamy};
  if(!ser.demo){
    try {
      const L = leads().length > 0, ml = metaLeadRows().length > 0, sz = R('szanse').length > 0, fk = fInv().length > 0, rc = L && hasCallData();
      const cut = (k, ok) => { if(!ok) t[k] = null; };
      cut('wplacone', fk); cut('zakontraktowane', sz); cut('reklamy', ml); cut('zgloszenia', L || ml); cut('zgloszeniaReklamy', ml); cut('umowione', rc); cut('odbyte', rc); cut('klienci', sz || L);
      if(!['zgloszenia', 'umowione', 'odbyte', 'klienci', 'zakontraktowane', 'wplacone', 'reklamy'].some(k => t[k] != null && Math.abs(t[k]) > 1e-9)) return none;
    } catch(e){}
  }
  Object.assign(t, NFPM.dealOf(s, ser.demo, t));
  return t;
}
/* przychodzenie: odbyte / umówione z dni zakończonych (bez dzisiaj) */
function sdAtt(from, to){
  const t = NFPM.today(), e = to >= t ? fnAdd(t, -1) : to;
  if(from > e) return null;
  const x = sdPack(from, e); if(!x.any || x.umowione == null || x.odbyte == null) return null;
  const min = sdMin(), ok = x.umowione > 0, pct = x.umowione > 0 ? x.odbyte / x.umowione * 100 : null;
  return {pct, ok, small: ok && x.umowione < min, num: x.odbyte, den: x.umowione, label: ok ? sdPct(pct) : '–'};
}
function sdRatio(n, den, minDen){
  if(n == null || den == null) return null;
  const ok = den > 0, small = ok && den < (minDen == null ? sdMin() : minDen);
  return {pct: den > 0 ? n / den * 100 : null, ok, small, num: n, den, label: den <= 0 ? '–' : sdPct(n / den * 100)};
}

/* ---------- okres ---------- */
function sdPeriod(id){
  if(id === 'lata'){
    const ser = sdSer(); if(!ser) return null;
    const r = fnRange('lata', ser);
    return {id: 'lata', name: SD_NAME.lata, from: r.from, to: r.to, pf: null, pt: null, prevName: '', one: false, label: fnFmt(r.from) + ' do ' + fnFmt(r.to), std: false};
  }
  const p = NFPM.period(id); if(!p) return null;
  return Object.assign({}, p, {std: true});
}

/* ---------- wskaźniki (jeden rejestr dla kafli, wykresu i trendu) ---------- */
/* calc(from,to) -> {v, ok, num, den, label} */
const SD_M = {
  zgl:    {name: 'Zgłoszenia (leady)', short: 'zgłoszenia', ratio: false, fmt: v => num(v), calc: (a, b) => { const k = sdPack(a, b); return {v: k.zgloszenia, ok: k.zgloszenia != null}; }},
  umow:   {name: 'Rozmowy umówione', short: 'rozmowy umówione', ratio: false, fmt: v => num(v), calc: (a, b) => { const k = sdPack(a, b); return {v: k.umowione, ok: k.umowione != null}; }},
  odb:    {name: 'Rozmowy odbyte', short: 'rozmowy odbyte', ratio: false, fmt: v => num(v), calc: (a, b) => { const k = sdPack(a, b); return {v: k.odbyte, ok: k.odbyte != null}; }},
  kli:    {name: 'Nowi klienci', short: 'nowi klienci', ratio: false, fmt: v => num(v), calc: (a, b) => { const k = sdPack(a, b); return {v: k.klienci, ok: k.klienci != null}; }},
  zak:    {name: 'Zakontraktowane', short: 'zakontraktowane', ratio: false, money: true, fmt: v => zl(v), calc: (a, b) => { const k = sdPack(a, b); return {v: k.zakontraktowane, ok: k.zakontraktowane != null}; }},
  skut:   {name: 'Skuteczność rozmów sprzedażowych', short: 'skuteczność rozmów', ratio: true, pct: true, fmt: v => sdPct(v), calc: (a, b) => { const k = sdPack(a, b), r = sdRatio(k.klienci, k.odbyte); return r ? {v: r.pct, ok: r.ok, small: r.small, num: r.num, den: r.den, label: r.label} : {v: null, ok: false}; }},
  przych: {name: 'Przychodzenie na rozmowy', short: 'przychodzenie na rozmowy', ratio: true, pct: true, fmt: v => sdPct(v), calc: (a, b) => { const r = sdAtt(a, b); return r ? {v: r.pct, ok: r.ok, small: r.small, num: r.num, den: r.den, label: r.label} : {v: null, ok: false}; }},
  konw:   {name: 'Zgłoszenie zamienione na rozmowę', short: 'zgłoszenia zamienione na rozmowę', ratio: true, pct: true, fmt: v => sdPct(v), calc: (a, b) => { const k = sdPack(a, b), r = sdRatio(k.umowione, k.zgloszenia); return r ? {v: r.pct, ok: r.ok, small: r.small, num: r.num, den: r.den, label: r.label} : {v: null, ok: false}; }},
  avg:    {name: 'Średnia wartość umowy', short: 'średnia wartość umowy', ratio: true, money: true, fmt: v => zl(v), calc: (a, b) => { const k = sdPack(a, b); if(k.klienci == null || k.zakontraktowane == null) return {v: null, ok: false}; return {v: k.klienci > 0 ? k.avgDeal : null, ok: k.klienci >= 3, num: k.klienci, den: k.klienci, split: k.avgSplit}; }},
  cac:    {name: 'Koszt pozyskania klienta', short: 'koszt pozyskania klienta', ratio: true, money: true, lowGood: true, fmt: v => zl(v), calc: (a, b) => { const k = sdPack(a, b); if(k.klienci == null || k.reklamy == null) return {v: null, ok: false}; return {v: k.klienci > 0 && k.reklamy > 0 ? k.reklamy / k.klienci : null, ok: k.klienci >= 3, num: k.klienci, den: k.klienci}; }}
};
const SD_ORDER = ['skut', 'zgl', 'umow', 'odb', 'kli', 'zak', 'przych', 'konw', 'avg', 'cac'];

/* ---------- kafle ---------- */
function sdDelta(m, p, cur, prev){
  if(!p.pf) return '<span class="sd-mut">brak okresu do porównania</span>';
  const M = SD_M[m], key = p.std ? p.id : null;
  const mutedNo = '<span class="sd-mut">brak okresu do porównania</span>';
  if(M.pct){
    if(cur && prev && cur.ok && prev.ok) return NFPM.delta(cur.v, prev.v, {pp: true, key}).html || mutedNo;
        if(cur && prev && prev.ok && !cur.ok) return '<span class="sd-mut">poprzednio: ' + sdPct(prev.v) + '</span>';
    return '<span class="sd-mut">brak ' + (m === 'konw' ? 'zgłoszeń' : m === 'przych' ? 'umówionych rozmów' : 'odbytych rozmów') + ' w jednym z okresów, nie ma z czym porównać</span>';
  }
  if(!cur || cur.v == null || !prev || prev.v == null) return mutedNo;
  const small = M.ratio ? ((cur.num || 0) < 5 || (prev.num || 0) < 5) : undefined;
  return NFPM.delta(cur.v, prev.v, {key, money: !!M.money, higherGood: !M.lowGood, small}).html || mutedNo;
}
/* krótkie podpisy kafli (jedna linia), pełne zdania idą do dymku */
const SD_SHORT = {skut: 'Skuteczność rozmów', zgl: 'Zgłoszenia (leady)', umow: 'Rozmowy umówione', odb: 'Rozmowy odbyte', kli: 'Nowi klienci', zak: 'Zakontraktowane', przych: 'Przychodzenie na rozmowy', konw: 'Zgłoszenie na rozmowę', avg: 'Średnia wartość umowy', cac: 'Koszt pozyskania klienta'};
const SD_KIND = {zak: 'm', avg: 'm', cac: 'm', skut: 'p', przych: 'p', konw: 'p'};
/* trend wskaźnika: te same kubełki i wartości, które zasilają wykres główny (sdBuckets/sdBucketVal) */
function sdSpark(m, p){
  try { return sdBuckets(p).map(b => sdBucketVal(m, b.from, b.to)); } catch(e){ return null; }
}
function sdTileHtml(m, p, t, big){
  const M = SD_M[m], cur = M.calc(p.from, p.to), prev = p.pf ? M.calc(p.pf, p.pt) : null;
  const dash = '–';
  let val, sub = '', desc = '', note = 'Kliknij, żeby zobaczyć ten wskaźnik na wykresie.', rows = null;
  const smallN = cur && cur.small ? 'Mała próba, wynik może mocno skakać.' : '';
  const noCalls = t.any && t.umowione == null && ['skut', 'umow', 'odb', 'przych', 'konw'].includes(m); /* brak pomiaru rozmów (Calendly niepodpięty), to nie zero */
  if(!t.any){ val = dash; }
  else if(noCalls){ val = dash; sub = 'brak danych'; desc = NO_CALLS_TIP + '. Gdy pojawi się choć jedna umówiona rozmowa, wskaźnik zacznie się liczyć.'; }
  else if(m === 'skut'){
    val = cur.v == null ? dash : cur.label;
    if(cur.den === 0 || cur.den == null){ sub = 'brak odbytych rozmów'; desc = 'Brak odbytych rozmów w tym okresie, więc nie ma z czego policzyć skuteczności.'; }
    else { sub = cur.small ? 'mała próba' : 'klienci / odbyte'; desc = 'Nowi klienci z odbytych rozmów: ' + sdTip(cur.num, cur.den) + '. ' + smallN; }
  } else if(m === 'przych'){
    val = !cur.den ? dash : cur.label;
    sub = !cur.den ? 'brak umówionych rozmów' : (cur.small ? 'mała próba' : 'odbyte / umówione');
    desc = !cur.den ? 'Brak umówionych rozmów w zakończonych dniach.' : 'Odbyte rozmowy do umówionych: odbyło się ' + num(cur.num) + ', umówiono ' + num(cur.den) + '. ' + smallN + (p.to >= NFPM.today() ? ' Bez dzisiaj, bo dzisiejsze rozmowy jeszcze trwają.' : '');
  } else if(m === 'konw'){
    val = cur.den == null || cur.den === 0 ? dash : cur.label;
    sub = cur.den ? (cur.small ? 'mała próba' : 'z zgłoszeń') : 'brak zgłoszeń';
    desc = cur.den ? 'Zgłoszenie zamienione na rozmowę: ' + num(cur.num) + ' rozmów umówionych ze ' + num(cur.den) + ' zgłoszeń. ' + smallN : 'Brak zgłoszeń w tym okresie.';
  } else if(m === 'avg'){
    val = cur.v == null ? dash : zl(cur.v);
    sub = cur.num ? (cur.split ? 'z umów z rozmów' : 'wszystkie umowy / klienci') : 'brak nowych klientów';
    desc = cur.num ? (cur.split ? 'Wartość umów podpisanych na rozmowach sprzedażowych podzielona przez liczbę nowych klientów (' + num(cur.num) + '). Powroty dotychczasowych klientów nie wchodzą do średniej.' : 'Zakontraktowane podzielone przez liczbę nowych klientów (' + num(cur.num) + '). W prawdziwych danych nie ma podziału na umowy z rozmów i inne sprzedaże.') + (cur.ok ? '' : ' Mało umów, to tylko orientacyjnie.') : 'Brak nowych klientów w okresie.';
  } else if(m === 'cac'){
    val = cur.v == null ? dash : zl(cur.v);
    sub = cur.num ? 'reklamy / klienci' : 'brak nowych klientów';
    desc = cur.num ? 'Wydatki na reklamy podzielone przez ' + num(cur.num) + ' ' + plu(cur.num, 'klienta', 'klientów', 'klientów') + '.' + (cur.ok ? '' : ' Mało umów, to tylko orientacyjnie.') : 'Brak nowych klientów w okresie.';
  } else {
    val = cur.v == null ? dash : M.fmt(cur.v);
    const k = sdPack(p.from, p.to);
    sub = {zgl: k.zgloszeniaReklamy != null ? 'z reklam: ' + num(k.zgloszeniaReklamy) : 'osoby, które zostawiły dane',
      umow: 'zapisy', odb: 'odbyły się', kli: 'umowy', zak: 'wartość umów'}[m] || '';
    /* brutto obok kwoty dodaje dekorator w finanse.js */ /* netto główne, brutto pod spodem (prośba Barta) */
    desc = {zgl: 'Osoby, które zostawiły dane' + (k.zgloszeniaReklamy != null ? ', w tym z reklam: ' + num(k.zgloszeniaReklamy) : '') + '.', umow: 'Zapisy na rozmowę sprzedażową.',
      odb: 'Rozmowy, które się odbyły.' + (p.to >= NFPM.today() && p.id !== 'wczoraj' ? ' Część dzisiejszych jeszcze przed Tobą.' : ''), kli: 'Podpisane umowy (nowi klienci).',
      zak: 'Wartość podpisanych umów.' + (k.wplacone != null ? ' Wpłacone: ' + zl(k.wplacone) + '.' : '')}[m] || '';
  }
  const dl = t.any ? sdDelta(m, p, cur, prev) : '';
  const tile = {cmp: p.pf ? undefined : false, cmpNote: 'Dla tego zakresu nie ma okresu do porównania.', tag: 'button', label: SD_SHORT[m], full: M.name, val, sub, desc, delta: dl, note, k: SD_KIND[m] || 'c', hero: !!big, on: SD.kpi === m,
    attrs: 'data-sd-kpi="' + m + '" aria-pressed="' + (SD.kpi === m) + '"'};
  if(M.pct) tile.ring = t.any && cur && cur.ok && cur.v != null ? cur.v : null;
  else tile.spark = t.any ? sdSpark(m, p) : null;
  return NFPTile.html(tile);
}

/* ---------- zdanie z oceną ---------- */
function sdSentence(p, t){
  if(!t.any) return {lead: 'Brak danych sprzedażowych w tym okresie.', alert: '', ok: false};
  const c = SD_M.skut.calc(p.from, p.to), cp = p.pf ? SD_M.skut.calc(p.pf, p.pt) : null;
  let s = '<b>' + esc(p.name) + '</b>: ' + sdN(t.zgloszenia) + ' ' + plu(t.zgloszenia || 0, 'zgłoszenie', 'zgłoszenia', 'zgłoszeń') + ', ' + sdN(t.odbyte) + ' ' + plu(t.odbyte || 0, 'rozmowa odbyta', 'rozmowy odbyte', 'rozmów odbytych') + ', ' + sdN(t.klienci) + ' ' + plu(t.klienci || 0, 'nowy klient', 'nowych klientów', 'nowych klientów') + '. ';
  if(c.ok){
    s += 'Skuteczność rozmów sprzedażowych to <b>' + sdPct(c.v) + '</b>' + (c.small ? ' (mała próba)' : '');
    if(cp && cp.ok){ const d = c.v - cp.v; s += Math.abs(d) < 0.5 ? ', tyle samo co ' + p.prevName + '.' : ', czyli o ' + sdPct(Math.abs(d)).replace('%', '') + ' p.p. ' + (d > 0 ? 'więcej' : 'mniej') + ' niż ' + p.prevName + '.'; }
    else s += '.';
  } else s += 'Skuteczności rozmów nie da się policzyć, bo nie było odbytych rozmów.';
  let alert = '', ok = true;
  const g = NFPM.goal();
  let rk = []; try { rk = R('szanse').length && window.hmRisks ? window.hmRisks() : []; } catch(e){}
  if(g && g.has && g.any && g.zak && !g.zak.done && g.zak.need != null && !g.zak.onTrack){ alert = 'Uwaga: tempo sprzedaży jest niższe niż potrzeba do celu miesiąca.'; ok = false; }
  else if(rk.length){ alert = 'Uwaga: ' + rk.length + ' ' + plu(rk.length, 'deal zagrożony', 'deale zagrożone', 'deali zagrożonych') + ' (' + zl(rk.reduce((a, x) => a + x.val, 0)) + ') bez ruchu ponad 7 dni.'; ok = false; }
  else if(c.ok && cp && cp.ok && c.v < cp.v - 2){ alert = 'Uwaga: skuteczność rozmów spadła.'; ok = false; }
  else alert = 'Nic pilnego do przypilnowania.';
  return {lead: s, alert, ok};
}

/* ---------- wykres liniowy SVG ---------- */
function sdLine(o){
  const W = 960, H = 270, Lm = 70, Rm = 16, Tm = 14, Bm = o.two ? 50 : 32;
  const n = o.a.length, vals = o.a.concat(o.b || []).filter(v => v != null);
  if(!vals.length) return '<div class="sd-ok">Za mało danych, żeby narysować wykres.</div>';
  const mx = Math.max(0, ...vals), nc = fnNice(o.pct ? Math.max(mx, 4) : mx);
  const top = nc.top, ph = H - Tm - Bm, pw = W - Lm - Rm;
  const X = i => Lm + (n === 1 ? pw / 2 : i * pw / (n - 1)), Y = v => Tm + ph - v / top * ph;
  const ticks = [0, 1, 2, 3, 4].map(i => i * nc.step);
  const path = arr => { let d = '', pen = false; arr.forEach((v, i) => { if(v == null){ pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; }); return d; };
  const area = arr => { let d = '', seg = []; const flush = () => { if(seg.length > 1){ d += 'M' + X(seg[0]).toFixed(1) + ' ' + Y(0).toFixed(1) + seg.map(i => 'L' + X(i).toFixed(1) + ' ' + Y(arr[i]).toFixed(1)).join('') + 'L' + X(seg[seg.length - 1]).toFixed(1) + ' ' + Y(0).toFixed(1) + 'Z'; } seg = []; }; arr.forEach((v, i) => { if(v == null) flush(); else seg.push(i); }); flush(); return d; };
  const every = Math.ceil(n / 14);
  const lbl = (l, i) => { if(i % every !== 0 && i !== n - 1) return ''; const L2 = Array.isArray(l) ? l : [l]; return `<text x="${X(i).toFixed(1)}" y="${H - Bm + 18}" text-anchor="${i === n - 1 && n > 3 ? 'end' : 'middle'}">${esc(L2[0])}</text>${L2[1] ? `<text class="sd-t2" x="${X(i).toFixed(1)}" y="${H - Bm + 33}" text-anchor="${i === n - 1 && n > 3 ? 'end' : 'middle'}">${esc(L2[1])}</text>` : ''}`; };
  const dots = (arr, cls) => arr.map((v, i) => v == null ? '' : `<circle class="${cls}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${n > 40 ? 2 : 3.5}" pointer-events="none"/>`).join('');
  const cw = n === 1 ? pw : pw / (n - 1);
  const hits = o.a.map((v, i) => {
    const hd = o.heads ? o.heads[i] : (Array.isArray(o.labels[i]) ? o.labels[i].join(', ') : o.labels[i]), pv = o.b ? o.b[i] : null, name = o.name || 'Wartość', dd = [];
    const rows = [];
    if(v != null){ rows.push({c: 'var(--or)', l: name, v: o.fmt(v)}); dd.push([+Y(v).toFixed(1), 'var(--or)']); }
    else rows.push({c: 'var(--or)', l: name, v: 'brak danych'});
    if(pv != null){ rows.push(Object.assign({c: 'var(--mut)', l: 'Poprzedni okres' + (o.bHeads && o.bHeads[i] ? ', ' + o.bHeads[i] : ''), v: o.fmt(pv), p: 1}, v != null ? NFPTip.diff(v, pv, o.fmtD || o.fmt, !o.lowGood) : {})); dd.push([+Y(pv).toFixed(1), 'var(--mut)']); }
    const nt = [o.notes && o.notes[i], o.note].filter(Boolean).join('\n');
    return `<rect class="sd-hit" x="${(X(i) - cw / 2).toFixed(1)}" y="${Tm}" width="${cw.toFixed(1)}" height="${ph}" fill="transparent"${NFPTip.attr({h: hd, rows, n: nt, g: {x: +X(i).toFixed(1), y1: Tm, y2: Tm + ph, d: dd}})}/>`;
  }).join('');
  return `<div class="sd-svgw"><svg class="sd-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || 'Wykres')}">
    ${ticks.map(v => `<line class="sd-gl" x1="${Lm}" x2="${W - Rm}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${Lm - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${esc(o.fmtAxis ? o.fmtAxis(v) : o.fmt(v))}</text>`).join('')}
    ${o.b ? `<path class="sd-lb" d="${path(o.b)}"/>${dots(o.b, 'sd-dpb')}` : ''}
    ${area(o.a) ? `<path class="sd-ar" fill="var(--or)" fill-opacity=".28" d="${area(o.a)}"/>` : ''}
    <path class="sd-la" d="${path(o.a)}"/>${dots(o.a, 'sd-dpa')}
    ${o.labels.map(lbl).join('')}${hits}</svg></div>`;
}
const sdTip = (n, den) => num(n) + ' ' + plu(n, 'klient', 'klientów', 'klientów') + ' z ' + num(den) + ' ' + plu(den, 'rozmowy', 'rozmów', 'rozmów');
const sdAxis = M => M.money ? (v => v >= 1000 ? String(Math.round(v / 100) / 10).replace('.', ',') + ' tys.' : String(Math.round(v))) : M.pct ? (v => Math.round(v) + '%') : (v => num(v));

/* kubełki wykresu */
function sdBuckets(p){
  const days = (a, b) => { const o = []; for(let d = a; d <= b; d = fnAdd(d, 1)){ const dd = fnD(d); o.push({from: d, to: d, label: p.id === 'tydzien' ? [DNI_PL[dd.getDay()].slice(0, 3), String(dd.getDate())] : String(dd.getDate())}); } return o; };
  let list, off;
  if(p.id === 'dzis' || p.id === 'wczoraj'){ list = days(fnAdd(p.to, -13), p.to); off = 7; }
  else if(p.id === 'tydzien'){ list = days(p.from, fnAdd(p.from, 6)); off = 7; }
  else if(p.id === 'miesiac' || p.id === 'pmiesiac'){ list = days(p.from, p.to); off = sdDays(p.pf, p.from) - 1; }
  else if(p.id === 'kwartal'){
    list = [];
    for(let ws = fnMon(p.from); ws <= p.to; ws = fnAdd(ws, 7)){ const a = ws < p.from ? p.from : ws, b = fnMin(fnAdd(ws, 6), p.to), dd = fnD(a); list.push({from: a, to: b, label: dd.getDate() + '.' + fnPad(dd.getMonth() + 1)}); }
    off = sdDays(p.pf, p.from) - 1;
  } else if(p.id === 'rok'){
    list = []; for(let m = 1; m <= +p.to.slice(5, 7); m++){ const y = +p.from.slice(0, 4), a = y + '-' + fnPad(m) + '-01'; list.push({from: a, to: fnMin(fnMEnd(y, m), p.to), label: MIES3[m - 1]}); }
    off = sdDays(p.pf, p.from) - 1;
  } else {
    list = []; const y1 = +p.to.slice(0, 4);
    for(let y = +p.from.slice(0, 4); y <= y1; y++) for(let q = 0; q < 4; q++){ const a = fnQStart(y, q), b = fnQEnd(y, q); if(b < p.from || a > p.to) continue; list.push({from: a > p.from ? a : p.from, to: fnMin(b, p.to), label: [(q + 1) + '. kw.', String(y)]}); }
    off = null;
    /* bez historii sprzed startu: obcinam puste kwartały z przodu */
    while(list.length > 1 && !sdPack(list[0].from, list[0].to).any) list.shift();
  }
  list.forEach(b => {
    if(off == null){ b.pf = b.pt = null; return; }
    b.pf = fnAdd(b.from, -off); b.pt = fnAdd(b.to, -off);
    if(p.pt && b.pf > p.pt) b.pf = b.pt = null; else if(p.pt && b.pt > p.pt) b.pt = p.pt;
  });
  return list;
}
function sdBucketVal(m, from, to){
  const M = SD_M[m], t = NFPM.today();
  if(from > t) return null;
  if(to > t) to = t;
  if(!M.ratio){ const r = M.calc(from, to); return r.ok ? r.v : null; }
  const win = Math.max(28, sdDays(from, to)), wf = fnAdd(to, -(win - 1)), r = M.calc(wf, to);
  return r.ok ? r.v : null;
}
function sdChart(p, t){
  const M = SD_M[SD.kpi] || SD_M.skut, m = SD_M[SD.kpi] ? SD.kpi : 'skut';
  if(!t.any) return '';
  const bk = sdBuckets(p);
  const a = bk.map(b => sdBucketVal(m, b.from, b.to));
  const b = p.pf ? bk.map(x => x.pf ? sdBucketVal(m, x.pf, x.pt) : null) : null;
  const dayMode = p.id === 'dzis' || p.id === 'wczoraj';
  const unit = (p.id === 'kwartal') ? 'tydzień po tygodniu' : p.id === 'rok' ? 'miesiąc po miesiącu' : p.id === 'lata' ? 'kwartał po kwartale' : 'dzień po dniu';
  const prevL = !p.pf ? '' : dayMode ? 'ten sam dzień tydzień wcześniej' : p.id === 'tydzien' ? 'tydzień wcześniej' : p.prevName;
  const curL = dayMode ? 'ostatnie 14 dni (wybrany: ' + p.name.toLowerCase() + ')' : p.name;
  const ratioNote = M.ratio ? ' Procent liczony z ostatnich 28 dni (albo z całego odcinka, gdy jest dłuższy), punkt jest na każdy dzień z odbytymi rozmowami (przy małej próbie wynik mocno skacze).' : '';
  const kc = p.id === 'kwartal' ? 'w' : p.id === 'rok' ? 'm' : p.id === 'lata' ? 'q' : 'd';
  const svg = sdLine({labels: bk.map(x => x.label), a, b: b && b.some(v => v != null) ? b : null, fmt: M.fmt, fmtAxis: sdAxis(M), pct: !!M.pct, aria: M.name + ', ' + unit,
    name: M.name, lowGood: !!M.lowGood, fmtD: M.pct ? (v => sdPct(v).replace('%', ' p.p.')) : null,
    heads: bk.map(x => NFPTip.span(kc, x.from, x.to)), bHeads: bk.map(x => x.pf ? NFPTip.span(kc, x.pf, x.pt) : ''),
    note: M.ratio ? 'liczone z ostatnich 28 dni (albo z całego odcinka)' : ''});
  return `<details class="sd-card" data-sd-sec="wykres" ${SD.sec.wykres !== false ? 'open' : ''}><summary><h3>${esc(M.name)}: wykres</h3><span>${esc(unit)}. Zmienisz go, klikając inny kafel.</span></summary><div class="sd-body">
    <div class="sd-leg"><span><i class="sd-sw"></i>${esc(curL)}</span>${prevL ? `<span><i class="sd-sw p"></i>${esc(prevL)}</span>` : ''}</div>${svg}
    ${ratioNote ? `<div class="sd-fnote">${esc(ratioNote.trim())}${M.lowGood || m === 'avg' ? ' Tutaj punkt pojawia się od 3 umów.' : ''}</div>` : ''}</div></details>`;
}

/* ---------- lejek ---------- */
function sdFunnel(p, t){
  if(!t.any) return '';
  const steps = [['Zgłoszenia', t.zgloszenia], ['Rozmowy umówione', t.umowione], ['Rozmowy odbyte', t.odbyte], ['Nowi klienci', t.klienci]];
  const mx = Math.max(1, ...steps.map(s => s[1] || 0)), min = sdMin();
  const rows = steps.map((s, i) => {
    const prev = i ? steps[i - 1][1] : null, v = s[1];
    let note = '';
    if(i && v != null && prev != null){
      const r = sdRatio(v, prev); note = r && prev > 0 ? (r.pct > 100 ? 'więcej niż na poprzednim etapie (część z wcześniejszych terminów)' : sdPct(r.pct) + ' poprzedniego etapu') : 'brak poprzedniego etapu';
    }
    return `<div class="sd-fr"${NFPTip.attr({h: s[0], rows: [{c: 'var(--or)', l: 'Liczba', v: sdN(v)}], n: note})}><div class="sd-fn">${esc(s[0])}</div><div class="sd-fb"><i style="width:${v == null ? 0 : Math.max(1, v / mx * 100)}%"></i></div><div class="sd-fv"><b>${sdN(v)}</b><span>${esc(note)}</span></div></div>`;
  });
  const wp = t.wplacone, zk = t.zakontraktowane;
  const wnote = wp == null ? '' : zk > 0 ? (wp > zk ? 'więcej niż zakontraktowane w okresie (' + zl(zk) + '), bo wpływają też raty z wcześniejszych umów' : Math.round(wp / zk * 100) + '% zakontraktowanych (' + zl(zk) + ')') : 'wpłaty z wcześniejszych umów';
  rows.push(`<div class="sd-fr"><div class="sd-fn">Wpłacone</div><div class="sd-fb"><i style="width:${wp == null || !(zk > 0) ? 0 : Math.min(100, wp / zk * 100) * ((t.klienci || 0) / mx) + 0}%"></i></div><div class="sd-fv"><b>${sdZl(wp)}</b><span>${esc(wnote)}</span></div></div>`);
  const c = SD_M.skut.calc(p.from, p.to);
  return `<details class="sd-card" data-sd-sec="lejek" ${SD.sec.lejek !== false ? 'open' : ''}><summary><h3>Lejek sprzedaży</h3><span>od zgłoszenia do wpłaty, z procentem przejścia</span></summary><div class="sd-body"><div class="sd-fun">${rows.join('')}</div>
    <div class="sd-fnote">Skuteczność rozmów (nowi klienci z odbytych rozmów): <b>${esc(c.den ? c.label : '–')}</b>${c.small ? ' <span class="sd-small">mała próba</span>' : ''}. Długość paska ostatniego etapu to wpłacone w stosunku do zakontraktowanych.</div></div></details>`;
}

/* ---------- trend skuteczności miesiąc po miesiącu ---------- */
function sdMonths(){
  const ser = sdSer(); if(!ser || ser.empty) return [];
  const keys = {}; Object.keys(ser.months).forEach(k => keys[k] = 1); Object.keys(ser.dayMonths).forEach(k => keys[k] = 1);
  const t = NFPM.today(), all = Object.keys(keys).sort().filter(k => k + '-01' <= t);
  return all.slice(-12).map(k => {
    const y = +k.slice(0, 4), mo = +k.slice(5, 7), a = k + '-01', b = fnMin(fnMEnd(y, mo), t);
    const r = SD_M.skut.calc(a, b);
    return {k, y, mo, a, b, r};
  });
}
function sdTrend(){
  const ms = sdMonths(); if(!ms.length) return '';
  const min = sdMin(), vals = ms.map(x => x.r.ok ? x.r.v : null);
  const svg = vals.some(v => v != null) ? sdLine({labels: ms.map(x => [MIES3[x.mo - 1], (x.r.den != null ? x.r.den : 0) + ' rozm.']), a: vals, b: null, fmt: v => sdPct(v), fmtAxis: v => Math.round(v) + '%', pct: true, two: true, aria: 'Skuteczność rozmów miesiąc po miesiącu', name: 'Skuteczność rozmów',
    heads: ms.map(x => NFPTip.month(x.a)), notes: ms.map(x => x.r.den ? sdTip(x.r.num, x.r.den) + (x.r.small ? ' (mała próba)' : '') : 'brak odbytych rozmów')}) : '<div class="sd-ok">W ostatnich miesiącach nie było odbytych rozmów, więc nie ma czego narysować.</div>';
  const chips = ms.map(x => `<span class="sd-chip">${esc(MIES3[x.mo - 1] + ' ' + x.y)}: <b title="${esc(x.r.den ? sdTip(x.r.num, x.r.den) : '')}">${esc(x.r.den ? x.r.label : '–')}</b>${x.r.den ? ' (' + num(x.r.den) + ' ' + plu(x.r.den, 'rozmowa', 'rozmowy', 'rozmów') + (x.r.small ? ', mała próba' : '') + ')' : ''}</span>`).join('');
  return `<div class="sd-sub">Skuteczność rozmów miesiąc po miesiącu</div>${svg}<div class="sd-chips">${chips}</div><div class="sd-fnote">Punkt na wykresie jest dla każdego miesiąca z odbytymi rozmowami, pod miesiącem stoi liczba rozmów. Przy mniej niż ${min} rozmowach wynik jest mało miarodajny.</div>`;
}

/* ---------- skuteczność wg źródła i osoby ---------- */
function sdBreakdown(p){
  const L = (() => { try { return leads(); } catch(e){ return []; } })(), SZ = R('szanse');
  if(!L.length && !SZ.length) return `<div class="sd-ok">Brak leadów i szans w Notion, więc nie mam z czego policzyć podziału na źródła i osoby.</div>`;
  const today = NFPM.today(), min = sdMin();
  const srcOf = z => fnSrcOf({zrodlo: z});
  const person = l => { const a = arr(l.setter).filter(Boolean); return a.length ? String(a[0]) : 'Bart (bez settera)'; };
  /* mapa: firma -> setterzy (do przypisania wygranych szans do osoby, gdy szansa nie ma pola Setter) */
  const fs = {}; L.forEach(l => { const f = String(l.firma || '').trim(); if(!f) return; (fs[f] = fs[f] || new Set()).add(person(l)); });
  const mk = () => ({zg: 0, um: 0, od: 0, kl: 0});
  const bySrc = {}, byPer = {};
  const get = (o, k) => o[k] || (o[k] = mk());
  L.forEach(l => {
    const k1 = srcOf(l.zrodlo), k2 = person(l);
    if(l.data && l.data >= p.from && l.data <= p.to){ get(bySrc, k1).zg++; get(byPer, k2).zg++; } /* każdy lead z CRM raz, bez odejmowania/dodawania Mety */
    /* rozmowy liczone w dniu rozmowy (tak samo jak w kaflach): umówione na dzień z okresu, odbyte do dziś */
    if(l.rozmowa && l.rozmowa >= p.from && l.rozmowa <= p.to){ get(bySrc, k1).um++; get(byPer, k2).um++; if(l.rozmowa <= today && l.rozmowaOdbyta !== false){ get(bySrc, k1).od++; get(byPer, k2).od++; } }
  });
  SZ.filter(r => r['Etap'] === 'Wygrana').forEach(r => {
    const d = d10(r['Data zamknięcia'] || r['Data wygranej'] || r['Data następnego kroku'] || r['Utworzono']); if(!d || d < p.from || d > p.to) return;
    get(bySrc, srcOf(r['Źródło'])).kl++;
    let who = arr(r['Setter']).filter(Boolean)[0];
    if(!who){ const f = String(titleOf(r)).split(' · ')[0].trim(), st = fs[f]; who = st && st.size === 1 ? [...st][0] : 'Bart (bez settera)'; }
    get(byPer, who).kl++;
  });
  /* NA ŻYWO Mety nie dokładamy: wszystkie zgłoszenia są z reklam i mają kartę w CRM, podział sumuje się do kafla z samego CRM. */
  /* dane przykładowe: karty leadów nie odzwierciedlają modelu dziennego, więc skaluję podział do sum z kafli (proporcje źródeł i osób zostają, metoda największych reszt) */
  const k0 = sdPack(p.from, p.to), isDemo = !!(typeof D !== 'undefined' && D && D.demo);
  if(isDemo && k0.any){
    const MAP = {zg: 'zgloszenia', um: 'umowione', od: 'odbyte', kl: 'klienci'};
    [bySrc, byPer].forEach(o => Object.keys(MAP).forEach(f => {
      const tgt = k0[MAP[f]]; if(tgt == null) return;
      const ks = Object.keys(o), sum = ks.reduce((a, x) => a + o[x][f], 0);
      if(sum <= 0){ return; }
      const raw = ks.map(x => ({x, v: o[x][f] * tgt / sum})); raw.forEach(r => { r.f = Math.floor(r.v); });
      let rest = Math.round(tgt) - raw.reduce((a, r) => a + r.f, 0);
      raw.slice().sort((a, b) => (b.v - b.f) - (a.v - a.f)).forEach(r => { if(rest > 0){ r.f++; rest--; } });
      raw.forEach(r => { o[r.x][f] = r.f; });
    }));
  }
  const cell = (n, den) => { const r = sdRatio(n, den); return !den ? '–' : '<b title="' + esc(sdTip(n, den)) + '">' + sdPct(r.pct) + '</b>' + (r.small ? ' <span class="sd-small">mała próba</span>' : ''); };
  const table = (title, first, o, order) => {
    const has = x => x && (x.zg || x.um || x.od || x.kl); /* wiersz pokazuję także, gdy ma same rozmowy lub klientów bez zgłoszeń z tego dnia, żeby suma zgadzała się z kafelkami */
    const keys = order.filter(k => has(o[k])).concat(Object.keys(o).filter(k => !order.includes(k) && has(o[k])));
    if(!keys.length) return `<div><div class="sd-sub">${esc(title)}</div><div class="sd-ok">Brak zgłoszeń w tym okresie.</div></div>`;
    const tot = mk(); keys.forEach(k => { Object.keys(tot).forEach(f => tot[f] += o[k][f]); });
    const row = (k, x, cls) => `<tr class="${cls || ''}"><td>${esc(k)}</td><td class="sd-n">${num(x.zg)}</td><td class="sd-n">${num(x.um)}</td><td class="sd-n">${num(x.od)}</td><td class="sd-n">${num(x.kl)}</td><td class="sd-n">${cell(x.kl, x.od)}</td></tr>`;
    return `<div><div class="sd-sub">${esc(title)}</div><div class="sd-tb"><table><tr><th>${esc(first)}</th><th class="sd-n">Zgłoszenia</th><th class="sd-n">Umówione</th><th class="sd-n">Odbyte</th><th class="sd-n">Klienci</th><th class="sd-n">Skuteczność</th></tr>${keys.map(k => row(k, o[k])).join('')}${row('Razem', tot, 'sd-tot')}</table></div></div>`;
  };
  const k = sdPack(p.from, p.to);
  const tbl = table('Skuteczność wg źródła zgłoszeń', 'Źródło', bySrc, FN_SRC) + table('Skuteczność wg osoby prowadzącej', 'Osoba', byPer, ['Bart (bez settera)', 'Setterka Ania', 'Setter Marek']);
  const note = 'Podział liczony z kart leadów (zgłoszenia w dniu zgłoszenia, rozmowy w dniu rozmowy) i wygranych szans w Notion, dla wybranego okresu, tak aby sumy zgadzały się z kafelkami u góry. Klienta przypisuję do osoby po polu Setter na szansie, a gdy go brak, po leadach tej samej firmy (jeśli prowadziła je jedna osoba). Czasu reakcji nie pokazuję, bo w danych nie ma godziny pierwszego kontaktu.';
  return `<div class="sd-two sd-two-tb">${tbl}</div><div class="sd-fnote">${esc(note)}</div>`;
}
function sdSkutCard(p){
  return `<details class="sd-card" data-sd-sec="skut" ${SD.sec.skut !== false ? 'open' : ''}><summary><h3>Skuteczność rozmów: trend, źródła, osoby</h3><span>kto i skąd domyka rozmowy</span></summary><div class="sd-body">${sdTrend()}${sdBreakdown(p)}</div></details>`;
}

/* ---------- pipeline, cel, deale zagrożone, przegrane ---------- */
const sdVal = r => fnVatSz(nn(r['Wartość PLN']) ?? nn(r['Wartość netto']) ?? 0);
function sdGoalBar(o, label){
  const pp = Math.min(100, Math.max(0, o.pct || 0)), ex = o.expectedPct != null ? Math.min(100, o.expectedPct) : null;
  return `<div><div class="sd-gh"><span>${esc(label)}</span><b>${zl(o.cur)} <i>z ${zl(o.goal)} · ${sdPct(o.pct)}</i></b></div><div class="sd-bar"><i style="width:${pp}%"></i>${ex != null ? `<u style="left:${ex}%" title="Gdzie powinniśmy być dziś"></u>` : ''}</div></div>`;
}
function sdGoal(){
  const g = NFPM.goal();
  if(!g) return '';
  if(!g.has) return `<div class="sd-ok">Nie ustawiono celu sprzedaży. <a class="lnk" data-p="stan">Ustaw go w Stan i ustawienia</a>.</div>`;
  if(!g.any) return `<div class="sd-ok">Cel miesiąca (${esc(g.month)}): brak danych z tego miesiąca, więc postępu nie pokazuję.</div>`;
  const o = g.zak || g.wpl;
  const tempo = o.done ? '<b class="sd-up">cel osiągnięty</b>' : o.need == null ? 'to ostatni dzień miesiąca, brakuje ' + zl(o.goal - o.cur) : 'tempo ' + zl(o.perDay) + ' dziennie, potrzeba ' + zl(o.need) + ': <b class="' + (o.onTrack ? 'sd-up' : 'sd-dn') + '">' + (o.onTrack ? 'wyżej niż potrzeba' : 'niżej niż potrzeba') + '</b>';
  return `<div class="sd-sub">Cel sprzedaży: ${esc(g.month)} (dzień ${g.el} z ${g.dim})</div><div class="sd-goal">${g.zak ? sdGoalBar(g.zak, 'Sprzedaż (zakontraktowane)') : ''}${g.wpl && !g.zak ? sdGoalBar(g.wpl, 'Wpłacone') : ''}</div>
    <div class="sd-gf">Prognoza na koniec miesiąca: <b>${zl(o.forecast)}</b> (${sdPct(o.forecastPct)} celu). Tempo: ${tempo}. Kreska pokazuje, gdzie powinniśmy być dziś.${g.def ? ' ' + hmDefTxt() + ' Zmienisz go w <a class="lnk" data-p="stan">Stan i ustawienia</a>.' : ''}</div>`;
}
function sdOpenPipe(){
  const open = R('szanse').filter(r => !SD_CLOSED.test(r['Etap'] || ''));
  if(!R('szanse').length) return '<div class="sd-ok">Brak szans w Notion, więc wartości pipeline nie policzę.</div>';
  const by = {}; open.forEach(r => { const e = r['Etap'] || 'Bez etapu'; (by[e] = by[e] || {n: 0, v: 0}); by[e].n++; by[e].v += sdVal(r); });
  const keys = SD_OPEN_ORDER.filter(k => by[k]).concat(Object.keys(by).filter(k => !SD_OPEN_ORDER.includes(k)));
  if(!keys.length) return '<div class="sd-ok">Nie ma teraz otwartych szans.</div>';
  const w = k => SD_WAGI[k] != null ? SD_WAGI[k] : 10;
  const tn = keys.reduce((a, k) => a + by[k].n, 0), tv = keys.reduce((a, k) => a + by[k].v, 0), tw = keys.reduce((a, k) => a + by[k].v * w(k) / 100, 0);
  return `<div class="sd-sub">Otwarte szanse (stan na dziś)</div><div class="sd-tb"><table><tr><th>Etap</th><th class="sd-n">Szanse</th><th class="sd-n">Wartość</th><th class="sd-n">Waga etapu</th><th class="sd-n">Wartość ważona</th></tr>
    ${keys.map(k => `<tr><td>${esc(k)}</td><td class="sd-n">${num(by[k].n)}</td><td class="sd-n">${zl(by[k].v)}</td><td class="sd-n">${w(k)}%</td><td class="sd-n">${zl(by[k].v * w(k) / 100)}</td></tr>`).join('')}
    <tr class="sd-tot"><td>Razem</td><td class="sd-n">${num(tn)}</td><td class="sd-n">${zl(tv)}</td><td class="sd-n"></td><td class="sd-n">${zl(tw)}</td></tr></table></div>
    <div class="sd-fnote">Waga etapu to założenie: szansa na wygraną (nowa 10%, po rozmowie 25%, oferta wysłana 50%, negocjacje 75%). Wartość ważona to wartość razy waga, czyli realistyczna prognoza z otwartych szans.</div>`;
}
function sdRisks(){
  let rk = []; try { rk = R('szanse').length && window.hmRisks ? window.hmRisks() : []; } catch(e){}
  if(!R('szanse').length) return '';
  const lim = 6;
  return `<div class="sd-sub">Deale zagrożone (bez ruchu ponad 7 dni)</div>${rk.length ? rk.slice(0, lim).map(x => `<div class="sd-rr"><div><b>${sn(x.name)}</b><small>${esc(x.etap)}${x.r['Następny krok'] ? ' · następny krok: ' + esc(x.r['Następny krok']) : ''}</small><span class="sd-why">${esc(x.reason)}</span></div><b class="sd-kw">${zl(x.val)}</b></div>`).join('') + (rk.length > lim ? `<div class="sd-fnote">+ ${rk.length - lim} więcej, razem ${zl(rk.slice(lim).reduce((a, x) => a + x.val, 0))}. Łącznie zagrożone: ${zl(rk.reduce((a, x) => a + x.val, 0))}.</div>` : '') : '<div class="sd-ok">Żaden otwarty deal nie stoi dłużej niż 7 dni.</div>'}`;
}
function sdLost(p){
  const SZ = R('szanse'); if(!SZ.length) return '';
  const rows = SZ.filter(r => r['Etap'] === 'Przegrana').filter(r => { const d = d10(r['Data zamknięcia'] || r['Data następnego kroku'] || r['Utworzono']); return d && d >= p.from && d <= p.to; });
  const g = {}; rows.forEach(r => { const k = r['Powód odrzucenia'] || 'Bez podanego powodu'; (g[k] = g[k] || {n: 0, v: 0}); g[k].n++; g[k].v += sdVal(r); });
  const keys = Object.keys(g).sort((a, b) => g[b].n - g[a].n);
  const mx = Math.max(1, ...keys.map(k => g[k].n));
  return `<div class="sd-sub">Powody przegranych ofert (${esc(p.name.toLowerCase())})</div>${keys.length ? keys.map(k => `<div class="sd-pb"><div>${esc(k)}</div><div class="tr"><i style="width:${g[k].n / mx * 100}%"></i></div><span>${num(g[k].n)} ${plu(g[k].n, 'oferta', 'oferty', 'ofert')}, ${zl(g[k].v)}</span></div>`).join('') : '<div class="sd-ok">W tym okresie nie zamknięto żadnej przegranej oferty.</div>'}`;
}
function sdPipeCard(p){
  return `<details class="sd-card" data-sd-sec="pipe" ${SD.sec.pipe !== false ? 'open' : ''}><summary><h3>Pipeline i cel sprzedaży</h3><span>ile mamy w grze i czy zdążymy z celem</span></summary><div class="sd-body">${sdGoal()}${sdOpenPipe()}<div class="sd-two"><div>${sdRisks()}</div><div>${sdLost(p)}</div></div></div></details>`;
}

/* ---------- tabela rozwijana ---------- */
function sdOpenLoad(){ try { const v = JSON.parse(sessionStorage.getItem('nfp_sd_open') || 'null'); if(v && v.o) return {open: new Set(v.o), seen: new Set(v.s || [])}; } catch(e){} return {open: new Set(), seen: new Set()}; }
const SDX = sdOpenLoad();
function sdOpenSave(){ try { sessionStorage.setItem('nfp_sd_open', JSON.stringify({o: [...SDX.open], s: [...SDX.seen]})); } catch(e){} }
function sdTree(p, ser){
  const r = {from: p.from, to: p.to}, top = fnTree(SD_FN[p.id], r, ser);
  if(p.id === 'lata') (function prune(ns, d){ ns.forEach(n => { if(d >= 2) n.kids = []; else prune(n.kids, d + 1); }); })(top, 0);
  return top;
}
function sdTable(p, t){
  const ser = sdSer(); if(!ser || !t.any) return '';
  const top = sdTree(p, ser), key = p.id;
  if(!SDX.seen.has(key)){ SDX.seen.add(key); const last = top[top.length - 1]; if(last && last.kids.length) SDX.open.add(last.id); sdOpenSave(); }
  const rows = [];
  (function walk(ns, lvl){ ns.forEach(n => { n.lvl = lvl; rows.push(n); if(n.kids.length && SDX.open.has(n.id)) walk(n.kids, lvl + 1); }); })(top, 0);
  const anyKids = top.some(n => n.kids.length);
  const first = p.id === 'lata' ? 'Rok / kwartał / miesiąc' : p.id === 'rok' ? 'Kwartał / miesiąc / dzień' : p.id === 'kwartal' ? 'Miesiąc / dzień' : p.id === 'miesiac' || p.id === 'pmiesiac' ? 'Tydzień / dzień' : 'Dzień';
  const cells = k => {
    if(!k.any) return ['–', '–', '–', '–', '–', '–'];
    const c = sdRatio(k.klienci, k.odbyte);
    return [sdN(k.zgloszenia), sdN(k.umowione), sdN(k.odbyte), sdN(k.klienci), !c || !k.odbyte ? '–' : '<b title="' + esc(sdTip(k.klienci, k.odbyte)) + '">' + sdPct(c.pct) + '</b>' + (c.small ? ' <span class="sd-small">mała próba</span>' : ''), sdZl(k.zakontraktowane)];
  };
  const body = rows.map(n => {
    const k = sdPack(n.from, n.to), has = n.kids.length > 0, open = SDX.open.has(n.id), cs = cells(k);
    return `<tr class="sd-l${n.lvl}${has ? ' sd-x' : ''}" ${has ? `data-sdx="${esc(n.id)}" tabindex="0" role="button" aria-expanded="${open}"` : ''}><td><span style="padding-left:${n.lvl * 22}px"><span class="sd-car">${has ? (open ? '▾' : '▸') : ''}</span>${esc(n.l)}</span></td>${cs.map(c => `<td class="sd-n">${c}</td>`).join('')}</tr>`;
  }).join('');
  const tc = cells(sdPack(p.from, p.to));
  return `<details class="sd-card" data-sd-sec="tabela" ${SD.sec.tabela !== false ? 'open' : ''}><summary><h3>Zgłoszenia i wyniki: rozwijana tabela</h3><span>${esc(p.name)}, kliknij wiersz, żeby zobaczyć szczegóły</span></summary><div class="sd-body">
    <div class="sd-btns">${anyKids ? '<button type="button" class="sd-btn" data-sdall="open">Rozwiń wszystko</button><button type="button" class="sd-btn" data-sdall="close">Zwiń wszystko</button>' : ''}<button type="button" class="sd-btn" data-sdcsv="1">Pobierz CSV całości</button></div>
    <div class="sd-tb"><table><tr><th>${esc(first)}</th><th class="sd-n">Zgłoszenia</th><th class="sd-n">Umówione</th><th class="sd-n">Odbyte</th><th class="sd-n">Klienci</th><th class="sd-n">Skuteczność</th><th class="sd-n">Zakontraktowane</th></tr>${body}
    <tr class="sd-tot"><td>Suma</td>${tc.map(c => `<td class="sd-n">${c}</td>`).join('')}</tr></table></div>
    <div class="sd-fnote">Dzisiaj ${esc(fnFmt(NFPM.today()))}.${p.id === 'dzis' || p.id === 'wczoraj' ? ' Tabela pokazuje ostatnie 7 dni dla kontekstu, a wiersz Suma dotyczy wybranego dnia.' : ''} Skuteczność to nowi klienci podzieleni przez odbyte rozmowy, procent z podpowiedzią po najechaniu (ile klientów z ilu rozmów). Liczby zgadzają się z „Zgłoszenia wg okresów" i z Dashboardem głównym.</div></div></details>`;
}
function sdAllIds(p, ser){ const acc = []; (function w(ns){ ns.forEach(n => { if(n.kids.length){ acc.push(n.id); w(n.kids); } }); })(sdTree(p, ser)); return acc; }
function sdCsv(){
  const p = sdPeriod(SD.okres), ser = sdSer(); if(!p || !ser) return;
  const flat = fnFlat(sdTree(p, ser), 1, []);
  const num2 = v => v == null ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const line = (lvl, l, k) => { const c = sdRatio(k.klienci, k.odbyte); return ['"' + lvl + '"', '"' + String(l).replace(/"/g, '""') + '"', num2(k.zgloszenia), num2(k.umowione), num2(k.odbyte), num2(k.klienci), c && c.ok ? num2(c.pct) : '', num2(k.zakontraktowane)].join(';'); };
  const rows = flat.map(n => line(n.lvl, n.l, sdPack(n.from, n.to))).concat([line(0, 'Suma', sdPack(p.from, p.to))]);
  const blob = new Blob(['﻿' + ['Poziom;Okres;Zgłoszenia;Umówione;Odbyte;Nowi klienci;Skuteczność (%);Zakontraktowane (zł ' + VATM + ')'].concat(rows).join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'dashboard-sprzedazy-' + p.id + '-' + p.from + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- strona ---------- */
window.pgSalesDash = function(){
  if(!D) return '';
  const bar = `<div class="sd-per">${SD_PER.map(b => `<button type="button" data-sd-okres="${b[0]}" class="${SD.okres === b[0] ? 'on' : ''}" aria-pressed="${SD.okres === b[0]}">${b[1]}</button>`).join('')}</div>`;
  const head0 = `<div class="top"><div><h1>Dashboard sprzedaży</h1><p>Ile mamy zgłoszeń, ile z nich kończy się rozmową i umową, i jak skuteczne są nasze rozmowy sprzedażowe.${D.demo ? ' <span class="pill or">tryb demo, dane przykładowe</span>' : ''}</p></div></div>`;
  const ser = sdSer();
  const tilesAll = (t, p) => {
    const order = ['skut', 'zgl', 'umow', 'odb', 'kli', 'zak', 'przych', 'konw', 'avg', 'cac'];
    const pw = fnProw(p.from, p.to), pwp = p.pf ? fnProw(p.pf, p.pt) : null;
    const pt = (label, a, b, sub, desc) => NFPTile.html({label, val: a == null ? '–' : zl(a), sub, desc, delta: a != null && b != null ? NFPM.delta(a, b, {money: true, higherGood: false, neutral: true, key: p.id}).html : '', cmp: a != null && b != null ? undefined : false, k: 'm'});
    const prowGrid = NFPTile.grid([pt('Prowizje sprzedawcy', pw && pw.sprz, pwp && pwp.sprz, fnStw('sprz') + ' wartości sprzedaży (netto)', 'Wynagrodzenie sprzedawcy: ' + fnStw('sprz') + ' wartości sprzedaży produktu, kwoty netto.'), pt('Prowizje setterów', pw && pw.setter, pwp && pwp.setter, fnStw('setter') + ' wartości sprzedaży (netto)', 'Wynagrodzenie setterów, czyli osób umawiających rozmowy: ' + fnStw('setter') + ' wartości sprzedaży, kwoty netto.')]);
    return NFPTile.grid(order.map(m => sdTileHtml(m, p, t, m === 'skut'))) + prowGrid + '' + '<div class="sd-hint">Kliknij dowolny kafel, a wykres niżej pokaże ten wskaźnik.</div>';
  };
  if(!ser || ser.empty){
    const p0 = {id: 'miesiac', name: 'Ten miesiąc', from: '', to: '', pf: null, pt: null, std: false};
    const blank = {any: false};
    return `<div class="sd-wrap">${head0}${bar}<div class="empty sd-empty"><b>Brak danych do pokazania</b><br>Dane pojawią się, gdy panel pobierze Notion i Metę. Zer nie pokazuję, bo udawałyby dane.</div>
      ${NFPTile.grid(Object.keys(SD_SHORT).map(m => NFPTile.html({label: SD_SHORT[m], val: '–', sub: 'brak danych', delta: '', cmp: false, spark: SD_M[m].pct ? undefined : null, ring: SD_M[m].pct ? null : undefined, hero: m === 'skut', cmpNote: 'Brak danych.'})))}</div>`;
  }
  const p = sdPeriod(SD.okres);
  const t = p.std ? NFPM.totals(p.id) : Object.assign(sdPack(p.from, p.to), {prev: null});
  const scope = `<div class="sd-scope"><b>${esc(p.name)}</b>: ${esc(p.label)}${p.id === 'tydzien' ? ' (tydzień liczony od poniedziałku)' : ''}. ${p.pf ? 'Porównanie: ' + esc(p.prevName) + '.' : 'Dla tego zakresu nie ma okresu do porównania.'}</div>`;
  if(!t.any) return `<div class="sd-wrap">${head0}${bar}${scope}<div class="empty sd-empty"><b>Brak danych z tego okresu</b><br>Wybierz inny okres. Zera nie pokazuję, bo udawałyby dane.</div>${tilesAll(t, p)}</div>`;
  const sen = sdSentence(p, t);
  return `<div class="sd-wrap">${head0}<div class="sd-lead">${sen.lead}</div><div class="sd-alert${sen.ok ? ' ok' : ''}">${esc(sen.alert)}</div>${bar}${scope}${tilesAll(t, p)}${sdChart(p, t)}${sdFunnel(p, t)}${sdSkutCard(p)}${sdPipeCard(p)}${sdTable(p, t)}</div>`;
};

/* ---------- zdarzenia ---------- */
document.addEventListener('toggle', e => {
  const d = e.target; if(!d || !d.matches || !d.matches('details[data-sd-sec]')) return;
  SD.sec[d.getAttribute('data-sd-sec')] = d.open;
}, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sd-okres],[data-sd-kpi],[data-sdx],[data-sdall],[data-sdcsv]'); if(!b) return;
  if(!document.querySelector('.sd-wrap') || !b.closest('.sd-wrap')) return;
  const redo = () => { if(S.page === 'salesdash') render(true); };
  if(b.dataset.sdOkres){ if(!SD_PER.some(p => p[0] === b.dataset.sdOkres)) return; SD.okres = b.dataset.sdOkres; store.set('salesdash_okres', SD.okres); redo(); return; }
  if(b.dataset.sdKpi){ if(!SD_M[b.dataset.sdKpi]) return; SD.kpi = b.dataset.sdKpi; store.set('salesdash_kpi', SD.kpi); SD.sec.wykres = true; redo(); return; }
  if(b.dataset.sdx){ const id = b.dataset.sdx; SDX.open.has(id) ? SDX.open.delete(id) : SDX.open.add(id); sdOpenSave(); redo(); const nb = [...document.querySelectorAll('[data-sdx]')].find(x => x.dataset.sdx === id); if(nb) nb.focus(); return; }
  if(b.dataset.sdall){ const p = sdPeriod(SD.okres), ser = sdSer(); if(b.dataset.sdall === 'open' && p && ser) sdAllIds(p, ser).forEach(id => SDX.open.add(id)); else SDX.open.clear(); sdOpenSave(); redo(); return; }
  if(b.dataset.sdcsv){ sdCsv(); }
});
document.addEventListener('keydown', e => {
  if(e.key !== 'Enter' && e.key !== ' ') return;
  const r = e.target && e.target.closest && e.target.closest('tr[data-sdx]'); if(!r || !r.closest('.sd-wrap')) return;
  e.preventDefault(); r.click();
});
window.pgSalesDashDebug = {SD, SD_M, sdPack, sdPeriod};
})();
