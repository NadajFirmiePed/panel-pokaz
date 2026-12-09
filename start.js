'use strict';
(function(){
/* Dashboard główny (strona powitalna panelu v3).
   Liczby pochodzą z window.NFPM (metrics.js), zdanie powitalne z hmHello (home.js), cel miesiąca z NFPM.goal.
   Okres: Dziś / Wczoraj / Ten tydzień / Poprzedni tydzień / Ten miesiąc / Poprzedni miesiąc oraz zakres własny
   (daty od–do), zapamiętany w localStorage (nfp_start_okres, zakres własny w nfp_start_custom).
   Do testów: adres ?okres=dzis|wczoraj|tydzien|ptydzien|miesiac|pmiesiac. Style z prefiksem st-. */

const ST_PER = [['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['tydzien', 'Ten tydzień'], ['ptydzien', 'Poprzedni tydzień'], ['miesiac', 'Ten miesiąc'], ['pmiesiac', 'Poprzedni miesiąc']];
const ST_ALIAS = {tydz: 'tydzien', mies: 'miesiac', ptydz: 'ptydzien', pmies: 'pmiesiac'};
const ST_KEYS = ST_PER.map(p => p[0]).concat('custom');
const ST = {
  okres: (() => {
    let v = null;
    try { v = new URLSearchParams(location.search).get('okres'); } catch(e){}
    if(!v) v = store.get('start_okres', 'miesiac');
    v = ST_ALIAS[v] || v;
    return ST_KEYS.includes(v) ? v : 'miesiac';
  })(),
  custom: (() => { let c = null; try { c = store.get('start_custom', null); } catch(e){} return c && c.from && c.to && c.from <= c.to ? c : null; })()
};
/* wybór okresu: dla zakresu własnego ('custom') ustawia daty w NFPM i waliduje, inaczej zwraca klucz presetu */
function stResolveKey(){
  if(ST.okres === 'custom'){
    if(ST.custom && NFPM.setCustom(ST.custom.from, ST.custom.to) && NFPM.period('custom')) return 'custom';
    return 'miesiac';
  }
  return ST.okres;
}
function stBarHtml(){
  const btns = ST_PER.map(b => `<button type="button" data-st-okres="${b[0]}" class="${ST.okres === b[0] ? 'on' : ''}" aria-pressed="${ST.okres === b[0]}">${b[1]}</button>`).join('');
  const cf = ST.custom ? ST.custom.from : '', ct = ST.custom ? ST.custom.to : '';
  const on = ST.okres === 'custom';
  const cust = `<div class="st-cust${on ? ' on' : ''}"><span class="st-cl">Zakres własny:</span><input type="date" id="stFrom" value="${esc(cf)}" aria-label="Data od"><span class="st-cd">–</span><input type="date" id="stTo" value="${esc(ct)}" aria-label="Data do"><button type="button" id="stCustGo" class="st-cg">Pokaż</button></div>`;
  return `<div class="st-per">${btns}</div>${cust}`;
}

(function stStyle(){
  if(document.getElementById('stCss')) return;
  const el = document.createElement('style'); el.id = 'stCss';
  el.textContent = `.st-wrap{max-width:1180px}
.st-per{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;margin:var(--sp-2) 0 var(--sp-1);border-radius:var(--r-pill);background:var(--field)}
.st-per button{height:var(--h-ctl-sm);padding:0 var(--sp-4);border:0;border-radius:var(--r-pill);background:transparent;color:var(--ink-2);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.st-per button:hover{background:var(--hover)}
.st-per button.on{background:var(--seg-on-bg);color:var(--seg-on-ink);font-weight:var(--fw-semi)}
.st-cust{display:inline-flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);margin:var(--sp-1) 0 0;font-size:var(--fs-sm);color:var(--mut)}
.st-cust .st-cl{font-weight:var(--fw-medium)}
.st-cust .st-cd{color:var(--mut)}
.st-cust input[type=date]{height:var(--h-ctl-sm);padding:0 var(--sp-3);border:1px solid var(--line);border-radius:var(--r-pill);background:var(--surface);color:var(--ink);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans)}
.st-cust.on input[type=date]{border-color:var(--or)}
.st-cust .st-cg{height:var(--h-ctl-sm);padding:0 var(--sp-4);border:0;border-radius:var(--r-pill);background:var(--seg-on-bg);color:var(--seg-on-ink);font:var(--fw-semi) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.st-cust .st-cg:hover{filter:brightness(.97)}
.st-cust.on .st-cg{background:var(--or);color:#fff}
.st-scope{color:var(--mut);font-size:var(--fs-sm);margin:var(--sp-2) 2px var(--sp-3)}
.st-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap);margin-bottom:var(--gap)}
.st-tile{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);display:flex;flex-direction:column;gap:3px;min-width:0;box-shadow:var(--shadow)}
.st-l{font-size:var(--kpi-label-size);font-weight:var(--fw-medium);color:var(--mut)}
.st-v{font:var(--fw-semi) var(--kpi-size)/1.15 var(--font-sans);letter-spacing:-.02em;margin:3px 0 2px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.st-v small{font-size:.55em;font-weight:var(--fw-medium);color:var(--mut);letter-spacing:0}
.st-s{font-size:var(--fs-sm);color:var(--mut)}
.st-s b{color:var(--ink);font-weight:var(--fw-semi)}
.st-dl{margin-top:auto;padding-top:var(--sp-2);font-size:var(--fs-sm);font-weight:var(--fw-semi);line-height:1.4}
.st-dl .nfpm-d{font-size:var(--fs-sm);font-weight:var(--fw-semi)}
.st-dl .st-mut{color:var(--mut);font-weight:var(--fw-medium)}
.st-ref{display:inline-block;margin-top:2px;font-size:var(--fs-xs);font-weight:var(--fw-semi);color:var(--ink);background:var(--or2);border-radius:var(--r-pill);padding:2px 10px}
.st-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--card-pad);margin-bottom:var(--gap);box-shadow:var(--shadow)}
.st-card h3{font-size:var(--fs-md);font-weight:var(--fw-semi);margin:0 0 2px}
.st-card .st-sub{color:var(--mut);font-size:var(--fs-sm);margin:0 0 var(--sp-3)}
.st-goal{display:grid;gap:var(--sp-4)}
.st-gh{display:flex;justify-content:space-between;gap:var(--sp-3);flex-wrap:wrap;font-size:var(--fs-base);margin-bottom:var(--sp-2)}
.st-gh b{font-weight:var(--fw-semi)}
.st-gh i{font-style:normal;color:var(--mut)}
.st-bar{position:relative;height:8px;border-radius:var(--r-pill);background:var(--field);overflow:visible}
.st-bar>i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or));box-shadow:0 0 10px color-mix(in srgb,var(--or) 30%,transparent)}
.st-bar>u{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);border-radius:var(--r-pill);text-decoration:none;opacity:.7}
.st-gf{font-size:var(--fs-sm);color:var(--mut);margin-top:var(--sp-2)}
.st-gf b{color:var(--ink)}
.st-up{color:var(--ok)}.st-dn{color:var(--bad)}
.st-leg{display:flex;gap:var(--sp-5);flex-wrap:wrap;font-size:var(--fs-sm);color:var(--mut);margin:0 0 var(--sp-3)}
.st-leg span{display:inline-flex;align-items:center;gap:var(--sp-2)}
.st-sw{width:10px;height:10px;border-radius:3px;display:inline-block}
.st-ch{display:flex;gap:var(--sp-2)}
.st-y{position:relative;width:84px;flex:none;font-size:var(--fs-xs);color:var(--chart-axis)}
.st-y span{position:absolute;right:0;transform:translateY(50%);white-space:nowrap}
.st-pl{position:relative;flex:1;min-width:0;border-left:1px solid var(--chart-grid)}
.st-gl{position:absolute;left:0;right:0;border-top:1px solid var(--chart-grid);display:block}
.st-bs{position:absolute;inset:0;display:flex;align-items:flex-end;gap:4px;padding:0 4px}
.st-g{flex:1;min-width:0;height:100%;display:flex;align-items:flex-end;justify-content:center;gap:2px;border-radius:var(--r-sm)}
.st-g.sel{background:color-mix(in srgb,var(--or) 12%,transparent)}
.st-g u{display:block;flex:1;max-width:var(--chart-bar-max);border-radius:6px 6px 2px 2px;text-decoration:none}
.st-b1{background:linear-gradient(180deg,#ffa24d,var(--or))}.st-b2{background:linear-gradient(180deg,color-mix(in srgb,var(--ink) 70%,transparent),var(--ink))}
.st-xl{display:flex;gap:4px;margin:var(--sp-2) 0 0 92px;padding:0 4px;font-size:var(--fs-xs);color:var(--chart-axis)}
.st-xl span{flex:1;min-width:0;text-align:center;white-space:nowrap;overflow:visible}
.st-xl span.sel{color:var(--ink);font-weight:var(--fw-semi)}
.st-two{display:grid;grid-template-columns:1fr 1fr;gap:var(--gap)}
.st-it{display:flex;gap:var(--sp-3);align-items:flex-start;padding:var(--sp-3) 0;border-top:1px solid var(--line)}
.st-it:first-of-type{border-top:0}
.st-it>b{font:var(--fw-semi) 20px/1.15 var(--font-sans);min-width:34px;text-align:center;font-variant-numeric:tabular-nums}
.st-it div{font-size:var(--fs-base);min-width:0}
.st-it small{display:block;color:var(--mut);font-size:var(--fs-sm)}
.st-it a{color:var(--accent-text);font-weight:var(--fw-semi);cursor:pointer;text-decoration:none;white-space:nowrap}
.st-ok{color:var(--mut);font-size:var(--fs-base);padding:var(--sp-2) 0}
.st-empty{padding:var(--sp-6);font-size:var(--fs-base);color:var(--mut)}
@media(max-width:1000px){.st-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:640px){
  .st-tiles{grid-template-columns:1fr}.st-two{grid-template-columns:1fr}
  .st-per button{flex:1 1 44%}
  .st-y{width:66px}.st-xl{margin-left:74px}.st-card{padding:var(--sp-4)}
  .st-xl span{white-space:normal;line-height:1.2}
}
`;
  document.head.appendChild(el);
})();

/* ---------- pomocnicze ---------- */
const stDash = () => '–';
function stFmtK(v){
  if(v === 0) return '0';
  if(v >= 1e6) return String(Math.round(v / 1e5) / 10).replace('.', ',') + ' mln zł';
  if(v >= 1000) return String(Math.round(v / 100) / 10).replace('.', ',') + ' tys. zł';
  return Math.round(v) + ' zł';
}
const stPct = v => v == null ? '–' : (v < 10 && v % 1 ? String(Math.round(v * 10) / 10).replace('.', ',') : String(Math.round(v))) + '%';

function stTile(label, value, sub, dl, key, o){
  o = o || {};
  const x = Object.assign({label, val: value, sub: o.short != null ? o.short : '', desc: sub || '', delta: dl || '', k: o.k || 'c', cmp: o.cmp, cmpNote: o.cmpNote}, {spark: o.spark, ring: o.ring});
  return NFPTile.html(x);
}

/* ---------- kafle ---------- */
function stTiles(p, t){
  const key = p.id, tp = t.prev, dash = stDash();
  const dl = (cur, prev, o) => (cur != null && prev != null ? NFPM.delta(cur, prev, Object.assign({key}, o || {})).html : '');
  /* trend dzień po dniu z tych samych sum, które zasilają wykres niżej (fnSum) */
  let days = [];
  const tod = NFPM.today();
  if(p.id === 'dzis' || p.id === 'wczoraj'){ for(let d = fnAdd(p.to, -13); d <= p.to; d = fnAdd(d, 1)) days.push(d); }
  else if(p.id === 'tydzien'){ for(let d = p.from; d <= fnAdd(p.from, 6); d = fnAdd(d, 1)) days.push(d); }
  else { for(let d = p.from; d <= p.to; d = fnAdd(d, 1)) days.push(d); }
  let sums = null;
  try { const S = NFPM.series(); if(S && !S.empty) sums = days.map(d => { if(d > tod) return null; const c = fnSum(S, d, d); return c.any ? c.s : null; }); } catch(e){}
  const ser = k => sums ? sums.map(x => x && x[k] != null ? x[k] : null) : null;
  const out = [];
  /* 1. Sprzedaż */
  out.push(stTile('Sprzedaż', t.zakontraktowane == null ? dash : zl(t.zakontraktowane),
    'Wartość podpisanych umów' + (t.wplacone == null ? '' : '. Wpłacone: ' + zl(t.wplacone)), dl(t.zakontraktowane, tp && tp.zakontraktowane, {money: true}), true,
    {k: 'm', short: t.wplacone == null ? 'zakontraktowane' : 'wpłacone: ' + zl(t.wplacone), spark: ser('zakontraktowane')}));
  { const pw = fnProw(p.from, p.to), pwp = tp && p.pf ? fnProw(p.pf, p.pt) : null;
    out.push(stTile('Prowizje', pw ? zl(pw.razem) : dash, 'Prowizje sprzedawcy (' + fnStw('sprz') + ') i settera (' + fnStw('setter') + ') od wartości sprzedaży, kwoty netto.', pw && pwp ? dl(pw.razem, pwp.razem, {money: true, higherGood: false, neutral: true}) : '', true,
      {k: 'm', short: pw ? 'sprzedawca ' + zl(pw.sprz) + ' · setter ' + zl(pw.setter) : 'brak danych'})); }
  /* 2. Wydany budżet */
  const cpl = t.reklamy > 0 && t.zgloszeniaReklamy > 0 ? t.reklamy / t.zgloszeniaReklamy : null;
  out.push(stTile('Wydany budżet', t.reklamy == null ? dash : zl(t.reklamy),
    cpl == null ? 'Reklamy w Mecie.' : 'Reklamy w Mecie. Koszt zgłoszenia z reklam: ' + zl(cpl) + '.', dl(t.reklamy, tp && tp.reklamy, {money: true, higherGood: false}), true,
    {k: 'm', short: cpl == null ? 'reklamy w Mecie' : 'zgłoszenie: ' + zl(cpl), spark: ser('reklamy')}));
  /* 3. Rozmowy */
  const att = NFPM.conv(key) && NFPM.conv(key).att;
  let rs = t.umowione == null ? '' : 'Z ' + num(t.umowione) + ' ' + plu(t.umowione, 'umówionej', 'umówionych', 'umówionych') + '.';
  if(att && att.ok) rs += ' Przychodzi na rozmowy: ' + stPct(att.pct) + ' (' + att.tip + ').';
  if(key === 'dzis' && t.umowione != null && t.odbyte != null && t.umowione > t.odbyte) rs += ' Część rozmów dziś jeszcze przed Tobą.';
  out.push(stTile('Rozmowy odbyte', t.odbyte == null ? dash : num(t.odbyte), rs, dl(t.odbyte, tp && tp.odbyte), true,
    {k: 'c', short: t.umowione == null ? 'rozmowy' : 'z ' + num(t.umowione) + ' umówionych', spark: ser('rozmowy')}));
  /* 4. Procent sprzedaży (realizacja celu miesiąca) */
  const gs = NFPM.goalShare(key), g = NFPM.goal();
  if(gs){
    const sub = gs.monthly ? 'Zakontraktowane ' + zl(gs.value) + ' z celu ' + zl(gs.goal) + '.'
      : 'Tyle celu miesiąca (' + zl(gs.goal) + ') to wynik tego okresu: ' + zl(gs.value) + '.';
    out.push(stTile('Procent sprzedaży', stPct(gs.pct), sub, gs.prevPct != null ? NFPM.delta(gs.pct, gs.prevPct, {pp: true, key}).html : '', true,
      {k: 'p', short: 'z celu miesiąca', ring: gs.pct}));
  } else {
    out.push(stTile('Procent sprzedaży', dash, g && g.has ? 'Brak danych z tego okresu.' : 'Nie ustawiono celu miesiąca. Ustaw go w zakładce Stan i ustawienia.', '', true,
      {k: 'p', short: g && g.has ? 'brak danych' : 'brak celu miesiąca', ring: null}));
  }
  /* 5. Liczba klientów */
  out.push(stTile('Liczba klientów', t.klienci == null ? dash : num(t.klienci), t.klienci == null ? '' : plu(t.klienci, 'nowy klient', 'nowych klientów', 'nowych klientów') + ' w okresie.',
    dl(t.klienci, tp && tp.klienci), true, {k: 'c', short: 'nowi klienci', spark: ser('klienci')}));
  /* 6. Skuteczność rozmów */
  const c = NFPM.conv(key);
  let dl6 = '';
  if(c && c.ok && c.prev && c.prev.ok) dl6 = NFPM.delta(c.pct, c.prev.pct, {pp: true, key}).html;
  out.push(stTile('Skuteczność rozmów', c ? c.main : dash, c ? (c.tip || c.sub) + '.' + (c.small ? ' Mała próba, wynik może mocno skakać.' : '') : 'Brak danych o rozmowach.', dl6, true,
    {k: 'p', short: c && c.ok ? (c.small ? 'mała próba' : 'klienci / odbyte') : 'brak odbytych rozmów', ring: c && c.ok ? c.pct : null}));
  return NFPTile.grid(out, 'nt-3 nt-fix');
}

/* ---------- cel miesiąca ---------- */
function stBar(o, label){
  const p = Math.min(100, Math.max(0, o.pct || 0)), ex = o.expectedPct != null ? Math.min(100, o.expectedPct) : null;
  return `<div><div class="st-gh"><span>${esc(label)}</span><b>${zl(o.cur)} <i>z ${zl(o.goal)} · ${stPct(o.pct)}</i></b></div>
    <div class="st-bar"><i style="width:${p}%"></i>${ex != null ? `<u style="left:${ex}%" title="Gdzie powinniśmy być dziś"></u>` : ''}</div></div>`;
}
function stGoal(){
  const g = NFPM.goal();
  if(!g) return '';
  if(!g.has) return `<div class="st-card"><h3>Cel miesiąca</h3><p class="st-ok">Nie ustawiono celu. <a class="lnk" data-p="stan">Ustaw go w Stan i ustawienia</a>.</p></div>`;
  if(!g.any) return `<div class="st-card"><h3>Cel miesiąca: ${esc(g.month)}</h3><p class="st-ok">Brak danych z tego miesiąca, więc postępu nie pokazuję.</p></div>`;
  const tempo = o => o.done ? '<b class="st-up">cel osiągnięty</b>'
    : o.need == null ? 'to ostatni dzień miesiąca, brakuje ' + zl(o.goal - o.cur)
    : 'tempo ' + zl(o.perDay) + ' dziennie, potrzeba ' + zl(o.need) + ': <b class="' + (o.onTrack ? 'st-up' : 'st-dn') + '">' + (o.onTrack ? 'wyżej niż potrzeba' : 'niżej niż potrzeba') + '</b>';
  const main = g.zak || g.wpl;
  return `<div class="st-card"><h3>Cel miesiąca: ${esc(g.month)}</h3><div class="st-sub">Dzień ${g.el} z ${g.dim}. Kreska pokazuje, gdzie powinniśmy być dziś.</div>
    <div class="st-goal">${g.zak ? stBar(g.zak, 'Sprzedaż (zakontraktowane)') : ''}${g.wpl ? stBar(g.wpl, 'Wpłacone') : ''}</div>
    <div class="st-gf">Prognoza na koniec miesiąca: ${g.zak ? '<b>' + zl(g.zak.forecast) + '</b> sprzedaży (' + stPct(g.zak.forecastPct) + ' celu)' : ''}${g.zak && g.wpl ? ', ' : ''}${g.wpl ? '<b>' + zl(g.wpl.forecast) + '</b> wpłaconych (' + stPct(g.wpl.forecastPct) + ' celu)' : ''}.</div>
    <div class="st-gf">${g.zak ? 'Sprzedaż: ' + tempo(g.zak) + '.' : 'Wpłacone: ' + tempo(main) + '.'}</div>
    ${g.def ? `<div class="st-gf">${hmDefTxt()} Zmienisz go w <a class="lnk" data-p="stan">Stan i ustawienia</a>.</div>` : ''}</div>`;
}

/* ---------- wykres: wpłacone i zakontraktowane dzień po dniu ---------- */
function stChart(p){
  const S = NFPM.series(), t = NFPM.today();
  let days = [], selected = null;
  if(p.id === 'dzis' || p.id === 'wczoraj'){ for(let d = fnAdd(p.to, -13); d <= p.to; d = fnAdd(d, 1)) days.push(d); selected = p.to; }
  else if(p.id === 'tydzien'){ for(let d = p.from; d <= fnAdd(p.from, 6); d = fnAdd(d, 1)) days.push(d); }
  else { for(let d = p.from; d <= p.to; d = fnAdd(d, 1)) days.push(d); }
  /* zakres własny bywa długi; powyżej ~70 dni grupujemy słupki w tygodnie, żeby wykres nie wyszedł poza kartę (stałe odstępy 4px * 365 dni rozlałyby się poza kontener) */
  const weekly = days.length > 70;
  let pts;
  if(weekly){
    pts = [];
    for(let i = 0; i < days.length; i += 7){
      const from = days[i], to = days[Math.min(i + 6, days.length - 1)], fut = from > t;
      const c = fut ? {any: false} : fnSum(S, from, fnMin(to, t));
      pts.push({d: from, to, fut, week: true, w: c.any ? c.s.wplacone : 0, z: c.any ? c.s.zakontraktowane : 0});
    }
  } else {
    pts = days.map(d => { const fut = d > t, c = fut ? {any: false} : fnSum(S, d, d); return {d, to: d, fut, week: false, w: c.any ? c.s.wplacone : 0, z: c.any ? c.s.zakontraktowane : 0}; });
  }
  const mx = Math.max(0, ...pts.map(x => Math.max(x.w, x.z))), nc = fnNice(mx), H = 200;
  const ticks = [0, 1, 2, 3, 4].map(i => i * nc.step);
  const every = pts.length > 16 ? Math.ceil(pts.length / 15) : 1;
  const lab = x => { const dd = fnD(x.d); if(x.week) return dd.getDate() + '.' + fnPad(dd.getMonth() + 1); return days.length <= 7 ? DNI_PL[dd.getDay()].slice(0, 3) + ' ' + dd.getDate() : String(dd.getDate()); };
  const head = x => x.week ? NFPTip.week(x.d, x.to) : NFPTip.day(x.d);
  const noData = !pts.some(x => x.w > 0 || x.z > 0);
  if(noData) return `<div class="st-card"><h3>Wpłacone i zakontraktowane w czasie</h3><p class="st-ok">W tym zakresie nie ma wpłat ani umów, więc wykresu nie rysuję.</p></div>`;
  return `<div class="st-card"><h3>Wpłacone i zakontraktowane w czasie</h3>
    <div class="st-sub">${p.id === 'dzis' || p.id === 'wczoraj' ? 'Ostatnie 14 dni, zaznaczony: ' + esc(p.name.toLowerCase()) + '.' : esc(p.name) + (weekly ? ', tydzień po tygodniu.' : ', dzień po dniu.')}</div>
    <div class="st-leg"><span><i class="st-sw st-b1"></i>Wpłacone</span><span><i class="st-sw st-b2"></i>Zakontraktowane</span></div>
    <div class="st-ch"><div class="st-y" style="height:${H}px">${ticks.slice().reverse().map(v => `<span style="bottom:${v / nc.top * H}px">${esc(stFmtK(v))}</span>`).join('')}</div>
    <div class="st-pl" style="height:${H}px">${ticks.map(v => `<i class="st-gl" style="bottom:${v / nc.top * H}px"></i>`).join('')}
      <div class="st-bs">${pts.map(x => `<div class="st-g${x.d === selected ? ' sel' : ''}" ${NFPTip.attr(x.fut ? {h: head(x), n: 'Jeszcze przed nami.'} : {h: head(x), rows: [{c: 'var(--or)', l: 'Wpłacone', v: zl(x.w)}, {c: 'var(--ink)', l: 'Zakontraktowane', v: zl(x.z)}]})}><u class="st-b1" style="height:${x.w > 0 ? Math.max(2, x.w / nc.top * H) : 0}px"></u><u class="st-b2" style="height:${x.z > 0 ? Math.max(2, x.z / nc.top * H) : 0}px"></u></div>`).join('')}</div></div></div>
    <div class="st-xl">${pts.map((x, i) => `<span class="${x.d === selected ? 'sel' : ''}">${i % every === 0 || x.d === selected ? esc(lab(x)) : ''}</span>`).join('')}</div>
</div>`;
}

/* ---------- listy ---------- */
function stAttention(){
  const rows = [];
  let od = []; try { od = overdue(); } catch(e){}
  if(od.length){
    const rat = od.every(r => r['Rata']), sm = od.reduce((a, r) => a + (pozostalo(r) || 0), 0);
    rows.push({n: od.length, t: plu(od.length, 'rata po terminie', 'raty po terminie', 'rat po terminie'), s: 'razem ' + zl(sm), p: 'zalegle'});
  }
  let rk = []; try { rk = R('szanse').length && window.hmRisks ? window.hmRisks() : []; } catch(e){}
  if(rk.length) rows.push({n: rk.length, t: plu(rk.length, 'deal zagrożony', 'deale zagrożone', 'deali zagrożonych'), s: 'razem ' + zl(rk.reduce((a, x) => a + x.val, 0)) + ', bez ruchu ponad 7 dni', p: 'sprzedaz'});
  let nowi = 0; try { nowi = leads().filter(l => l.status === 'Nowy').length; } catch(e){}
  if(nowi) rows.push({n: nowi, t: plu(nowi, 'lead bez kontaktu', 'leady bez kontaktu', 'leadów bez kontaktu'), s: 'czekają na kwalifikację', p: 'zatwierdzenia'});
  return `<div class="st-card"><h3>Wymaga uwagi</h3>${rows.length ? rows.map(r => `<div class="st-it"><b>${num(r.n)}</b><div>${esc(r.t)}<small>${esc(r.s)}</small></div><a data-p="${r.p}" style="margin-left:auto">Zobacz</a></div>`).join('') : '<div class="st-ok">Nic pilnego do przypilnowania.</div>'}</div>`;
}
function stCalendar(){
  const t = NFPM.today();
  let list = []; try { list = leads().filter(l => l.rozmowa === t); } catch(e){}
  const tt = (() => { try { return NFPM.totals('dzis'); } catch(e){ return null; } })();
  const lim = 6;
  let body;
  if(list.length) body = list.slice(0, lim).map(l => `<div class="st-it"><b>☎</b><div>${sn(l.nazwa || '–')}<small>${esc([l.firma, l.zrodlo, l.status].filter(Boolean).join(' · ') || 'rozmowa sprzedażowa')}</small></div></div>`).join('')
    + (list.length > lim ? `<div class="st-ok">+ ${list.length - lim} więcej. <a class="lnk" data-p="mojdzien">Cały dzień</a></div>` : '')
    + (tt && tt.any && tt.umowione > list.length ? `<div class="st-ok">Razem na dziś umówiono <b>${num(tt.umowione)}</b> ${plu(tt.umowione, 'rozmowę', 'rozmowy', 'rozmów')}. Na liście są rozmowy z kart leadów (${num(list.length)}), pozostałe to rozmowy domykające bez nazwisk w danych.</div>` : '');
  else if(tt && tt.any && tt.umowione > 0) body = `<div class="st-ok">Na dziś umówiono <b>${num(tt.umowione)}</b> ${plu(tt.umowione, 'rozmowę', 'rozmowy', 'rozmów')}, bez listy nazwisk w danych.</div>`;
  else body = '<div class="st-ok">Brak rozmów zaplanowanych na dziś.</div>';
  return `<div class="st-card"><h3>Dziś w kalendarzu</h3><div class="st-sub">Rozmowy sprzedażowe zaplanowane na ${esc(fnFmt(t))}</div>${body}</div>`;
}

/* ---------- strona ---------- */
window.pgStart = function(){
  if(!D) return '';
  const hello = window.hmHello ? window.hmHello() : '<div class="hello">Cześć, Bart.</div>';
  const S = NFPM.series();
  const bar = stBarHtml();
  if(!S || S.empty){
    return `<div class="st-wrap">${hello}${bar}<div class="empty st-empty"><b>Brak danych do pokazania</b><br>Dane pojawią się, gdy panel pobierze Notion i Metę. Zer nie pokazuję, bo udawałyby dane.</div>
      ${NFPTile.grid(['Sprzedaż', 'Wydany budżet', 'Rozmowy odbyte', 'Procent sprzedaży', 'Liczba klientów', 'Skuteczność rozmów'].map((l, i) => stTile(l, '–', 'Brak danych.', '', true, {short: 'brak danych', cmp: false, spark: i === 3 || i === 5 ? undefined : null, ring: i === 3 || i === 5 ? null : undefined})), 'nt-3 nt-fix')}</div>`;
  }
  const key = stResolveKey();
  const p = NFPM.period(key), t = NFPM.totals(key);
  const scope = `<div class="st-scope"><b>${esc(p.name)}</b>: ${esc(p.label)}${p.id === 'tydzien' || p.id === 'ptydzien' ? ' (tydzień liczony od poniedziałku)' : ''}. Porównanie: ${esc(p.prevName)}.</div>`;
  if(!t.any) return `<div class="st-wrap">${hello}${bar}${scope}<div class="empty st-empty"><b>Brak danych z tego okresu</b><br>Wybierz inny okres. Zera nie pokazuję, bo udawałyby dane.</div>${stTiles(p, t)}${stGoal()}${stAttention()}${stCalendar()}</div>`;
  return `<div class="st-wrap">${hello}${bar}${scope}${stTiles(p, t)}${stGoal()}${stChart(p)}<div class="st-two">${stAttention()}${stCalendar()}</div></div>`;
};

document.addEventListener('click', e => {
  const cg = e.target.closest('#stCustGo');
  if(cg){
    let from = ((document.getElementById('stFrom') || {}).value) || '', to = ((document.getElementById('stTo') || {}).value) || '';
    if(!from || !to) return;
    if(from > to){ const x = from; from = to; to = x; }
    ST.custom = {from, to}; ST.okres = 'custom';
    store.set('start_custom', ST.custom); store.set('start_okres', 'custom');
    if(S.page === 'start') render(true);
    return;
  }
  const b = e.target.closest('[data-st-okres]'); if(!b) return;
  const v = b.dataset.stOkres;
  if(!ST_PER.some(p => p[0] === v)) return;
  ST.okres = v; store.set('start_okres', v);
  if(S.page === 'start') render(true);
});
})();
