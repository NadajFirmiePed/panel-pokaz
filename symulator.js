'use strict';
/* Symulator zysku (studio finansowe): pierścieniowe regulatory, licznik cyfr (odometr), lejek, wodospad rat,
   narastająca gotówka z wykresem liniowym, mapy cieplne wrażliwości. Zasady wizualne: cienkie znaczniki,
   hairline'owa siatka, legenda + etykiety bezpośrednie + widok tabeli, tooltip na hover i focus.
   Korzysta z helperów app.js i marketing.js. */
(function(){
const SIM0 = {budzet:5000, kosztZapisu:80, uUm:40, uOd:80 / (1400 * .4 * .25) * 100, closing:25, /* konwersja odbyta rozmowa → sprzedaż: bazowo 25% (decyzja Barta), nic jej nie zmienia automatycznie */ cena:7500, cenaVip:15000, udzialVip:25, jednorazowo:40, prowSprz:(typeof CFG !== 'undefined' ? CFG.prowSprz : 10), prowSetter:(typeof CFG !== 'undefined' ? CFG.prowSetter : 5), nRat:3, rata1:40, realiz:92, koszty:(typeof CFG !== 'undefined' && CFG.realizacja) || 0, lever:'zapis', view:'wykres'};
let st = Object.assign({}, SIM0, store.get('sim5', {}));
let base = Object.assign({}, SIM0, store.get('simBase5', {}));
const okSt = o => ['budzet', 'kosztZapisu', 'uUm', 'uOd', 'closing', 'cena', 'cenaVip', 'udzialVip', 'jednorazowo', 'prowSprz', 'prowSetter', 'nRat', 'rata1', 'realiz', 'koszty'].every(k => typeof o[k] === 'number' && isFinite(o[k])) && o.uUm > 0 && o.uOd > 0 && o.cena > 0 && o.cenaVip > 0 && o.udzialVip >= 0 && o.udzialVip <= 100 && isFinite(o.kosztZapisu) && o.kosztZapisu >= 5 && o.kosztZapisu <= 100 && isFinite(o.closing) && o.closing > 0 && o.closing <= 100 && isFinite(o.budzet) && o.budzet > 0;
if(!okSt(st)) st = Object.assign({}, SIM0); if(!okSt(base)) base = Object.assign({}, SIM0);
const save = () => { store.set('sim5', st); store.set('simBase5', base); };
const RG = {
  cac:{min:200, max:3000, step:10, title:'Koszt pozyskania klienta', fmt:v => zl(v), mins:'200 zł', maxs:'3 000 zł'},
  zap:{min:5, max:100, step:1, title:'Koszt zapisu na rozmowę', fmt:v => zl(v), mins:'5 zł', maxs:'100 zł'}
};
let mounted = null, firstDraw = true, lastAnimAt = 0;

/* ---------- model ---------- */
/* dwa produkty (decyzja Barta 2026-11-01): NFP system 7 500 zł netto i NFP system VIP 15 000 zł netto, VIP kupuje ok. 25% klientów */
const cenaSr = p => p.cena * (1 - p.udzialVip / 100) + p.cenaVip * p.udzialVip / 100;
function calc(p){
  const cn = cenaSr(p); /* średnia cena netto z dwóch produktów: NFP system i NFP system VIP wg udziału VIP; */ /* cena pakietu jest wpisywana netto; zysk, gotówka i zwrot wydatków liczą się ZAWSZE netto (VAT nie jest przychodem firmy), a zwrot z reklam pokazuję obok także brutto */
  const zapisy = p.budzet / p.kosztZapisu, umow = zapisy * p.uUm / 100, odb = umow * p.uOd / 100, sprz = odb * p.closing / 100;
  const cac = sprz > 0 ? p.budzet / sprz : null, nR = Math.max(1, Math.round(p.nRat)), jed = p.jednorazowo / 100;
  const sh = nR === 1 ? [1] : [p.rata1 / 100].concat(Array(nR - 1).fill((1 - p.rata1 / 100) / (nR - 1)));
  const rata = sh.map((s, i) => sprz * (1 - jed) * cn * s * (i === 0 ? 1 : p.realiz / 100));
  const jedTot = sprz * jed * cn, cohort = Array(14).fill(0); cohort[0] += jedTot; rata.forEach((v, i) => { cohort[i] += v; });
  const kontrakty = sprz * cn, zebrane = cohort.reduce((a, b) => a + b, 0), prow = kontrakty * (p.prowSprz + p.prowSetter) / 100, zysk = zebrane - p.budzet - zebrane * p.koszty / 100 - prow; /* prowizje: sprzedawca 10% i setter 5% wartości sprzedaży (netto, cena z umowy), płatne w miesiącu sprzedaży niezależnie od rat */
  const cum = [], net = []; let c = 0, be = null;
  for(let t = 0; t < 12; t++){ let cash = 0; for(let k = 0; k <= t; k++) cash += cohort[t - k] * (1 - p.koszty / 100); c += cash - prow; /* co miesiąc nowa kampania: wpływy z rat minus prowizje od nowych sprzedaży */ cum.push(c); net.push(c - p.budzet * (t + 1)); if(be == null && c >= p.budzet * (t + 1) && sprz > 0) be = t + 1; }
  return {zapisy, umow, odb, sprz, cac, kontrakty, zebrane, zysk, prow, roas:zebrane / p.budzet, roasB:zebrane * (1 + VAT_RATE) / p.budzet, jedTot, rata, cohort, cum, net, be, nR};
}
const cacOf = p => { const k = p.uUm / 100 * p.uOd / 100 * p.closing / 100; return k > 0 ? p.kosztZapisu / k : null; };
const cmp = v => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a >= 1e6 ? dec(a / 1e6, 1) + ' mln' : a >= 1e4 ? dec(a / 1e3, 0) + ' tys.' : a >= 1e3 ? dec(a / 1e3, 1) + ' tys.' : num(a)); };
const money = v => (v < 0 ? '−' : '') + zl(Math.abs(v));

/* ---------- animacje i pomocnicze ---------- */
function tween(el, to, fmt, dur, delay){
  if(!el) return; const from = el._v == null ? 0 : el._v; el._v = to; cancelAnimationFrame(el._r);
  const t0 = performance.now() + (delay || 0), d = dur || 800;
  const step = now => { const t = Math.min(1, Math.max(0, (now - t0) / d)), e = 1 - Math.pow(1 - t, 3); el.textContent = fmt(from + (to - from) * e); if(t < 1) el._r = requestAnimationFrame(step); };
  el._r = requestAnimationFrame(step);
}
function odo(el, text, animate){
  if(!el) return; const chars = Array.from(text), sig = chars.map(c => /\d/.test(c) ? 'd' : c).join('');
  if(el._sig !== sig){ el._sig = sig; el.innerHTML = chars.map(c => /\d/.test(c) ? `<span class="od"><span class="od-s">${'0123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>` : `<span class="od-x">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join(''); el._cols = el.querySelectorAll('.od-s'); }
  let i = 0; chars.forEach(c => { if(/\d/.test(c)){ const s = el._cols[i], d = +c; s.style.transitionDelay = (animate ? 120 + i * 70 : 0) + 'ms'; requestAnimationFrame(() => { s.style.transform = 'translateY(' + (-d * 10) + '%)'; }); i++; } });
  el.setAttribute('aria-label', text);
}
/* dymek: wspólny NFPTip (tip.js); stary lokalny #simTip zastąpiony */
const tip = {
  show(x, y, rows, head){ const M = {'var(--scn)': 'var(--or)', 'var(--base)': 'var(--mut)', 'var(--spend)': 'var(--info)', 'var(--ink)': 'var(--ink)'}; NFPTip.show(x, y, {h: head, rows: rows.map(r => ({c: M[r[0]] || r[0], l: r[1], v: r[2]}))}); },
  hide(){ NFPTip.hide(); }};
const bindTip = (el, f) => {
  el.addEventListener('pointermove', e => { const p = f(); if(p) tip.show(e.clientX, e.clientY, p.rows, p.head); });
  el.addEventListener('focus', () => { const r = el.getBoundingClientRect(), p = f(); if(p) tip.show(r.left + r.width / 2, r.top, p.rows, p.head); });
  el.addEventListener('pointerleave', () => tip.hide()); el.addEventListener('blur', () => tip.hide());
};

function injectCss(){
  if(document.getElementById('simCss')) return;
  const s = document.createElement('style'); s.id = 'simCss';
  s.textContent = `
#simRoot{--scn:var(--or);--base:var(--chart-line-3);--spend:var(--info);--good:var(--ok);--bad2:var(--bad);--hair:var(--line);--sans:var(--font-sans)}
#simRoot .sim-big{font-weight:var(--fw-semi);letter-spacing:-.025em;font-variant-numeric:tabular-nums}
#simRoot .od-s span,#simRoot .od-x{font-variant-numeric:tabular-nums}
#simRoot .sim-ring .rv{font-weight:var(--fw-semi);font-size:var(--fs-hero)}
#simRoot .sim-t b,#simRoot .sim-mini b{font-weight:var(--fw-semi)}
#simRoot .sim-chip,#simRoot .sim-eyebrow{font-weight:var(--fw-medium)}
#simRoot .card{border-radius:var(--r-lg)}
html body #simRoot > *{margin-top:0;margin-bottom:20px} /* równy, większy odstęp między sekcjami symulatora */
.sim-in{opacity:1;transform:none;transition:opacity .8s cubic-bezier(.2,.8,.2,1),transform .8s cubic-bezier(.2,.8,.2,1)}
.sim-pre .sim-in{opacity:0;transform:translateY(22px);transition:none}
@media (prefers-reduced-motion:reduce){.sim-in,.sim-pre .sim-in{opacity:1!important;transform:none!important;transition:none!important}}
.sim-strip{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.sim-chip{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:var(--r-pill);padding:7px 15px;font:var(--fw-semi) var(--fs-sm) var(--sans);cursor:pointer;transition:all .25s}
.sim-chip:hover{border-color:var(--scn);transform:translateY(-1px)}.sim-chip.on{background:var(--scn);border-color:var(--scn);color:var(--on-accent)}
.sim-seg{margin-left:auto;display:flex;border:1px solid var(--line);border-radius:var(--r-pill);overflow:hidden}
.sim-seg button{border:0;background:transparent;color:var(--mut);padding:6px 14px;font:var(--fw-semi) var(--fs-sm) var(--sans);cursor:pointer}.sim-seg button.on{background:var(--ink);color:var(--bg)}
.sim-hero{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:0;overflow:hidden;padding:0!important}
.sim-hero>div{padding:26px 28px}.sim-hero>div+div{border-left:1px solid var(--line);background:linear-gradient(160deg,var(--or2),transparent 70%)}
.sim-eyebrow{font:var(--fw-semi) var(--fs-sm) var(--sans);letter-spacing:.07em;text-transform:uppercase;color:var(--mut)}
.sim-big{font:var(--fw-semi) var(--fs-hero)/1.1 var(--sans);letter-spacing:-.025em;margin:8px 0 8px;display:flex;align-items:baseline;flex-wrap:wrap;color:var(--ink)}
.od{display:inline-block;height:1em;overflow:hidden;vertical-align:top}.od-s{display:flex;flex-direction:column;transition:transform 1.15s cubic-bezier(.16,1,.3,1)}.od-s span{display:block;height:1em;line-height:1}.od-x{display:inline-block;line-height:1}
.sim-delta{display:inline-flex;gap:6px;align-items:center;font:var(--fw-semi) var(--fs-base) var(--sans);padding:4px 12px;border-radius:var(--r-pill);transition:background .3s,color .3s}
.sim-delta.up{background:var(--ok-bg);color:var(--ok)}.sim-delta.dn{background:var(--bad-bg);color:var(--bad)}.sim-delta.gr{background:var(--line);color:var(--mut)}
.sim-mini{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;margin-top:6px}
.sim-mini small{display:block;color:var(--mut);font:var(--fw-medium) var(--fs-sm) var(--sans)}.sim-mini b{display:block;font:var(--fw-semi) var(--fs-kpi)/1.15 var(--sans);letter-spacing:-.02em}.sim-mini i{font:var(--fw-semi) var(--fs-xs) var(--sans);font-style:normal}
.sim-rings{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px}
.sim-ring{display:flex;flex-direction:column;align-items:center}.sim-ring svg{width:100%;max-width:340px;height:auto;cursor:grab;touch-action:none;outline:none}.sim-ring svg:active{cursor:grabbing}
.sim-ring svg:focus-visible .thumb{stroke-width:6}
.sim-ring .arc{transition:stroke-dasharray .9s cubic-bezier(.16,1,.3,1),stroke-dashoffset .9s cubic-bezier(.16,1,.3,1),stroke .4s}
.sim-ring .thumbg,.sim-ring .bnotch{transform-origin:130px 130px}.sim-ring .thumbg{transition:transform .9s cubic-bezier(.34,1.3,.5,1)}.sim-ring .bnotch{transition:transform .9s cubic-bezier(.16,1,.3,1)}
.sim-ring .rl{font:var(--fw-semi) var(--fs-xs) var(--sans);fill:var(--mut)}.sim-ring .rt{font:var(--fw-semi) var(--fs-xs) var(--sans);fill:var(--mut);letter-spacing:.06em;text-transform:uppercase}.sim-ring .rv{font:var(--fw-semi) var(--fs-hero) var(--sans);fill:var(--ink);letter-spacing:-.025em}.sim-ring .rd{font:var(--fw-semi) var(--fs-sm) var(--sans)}
.sim-ctl{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:2px}
.sim-ctl button,.sim-ctl select{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:var(--r-pill);padding:5px 12px;font:var(--fw-semi) var(--fs-sm) var(--sans);cursor:pointer;transition:border-color .2s}.sim-ctl button:hover{border-color:var(--scn)}
.sim-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.sim-t{border:1px solid var(--line);border-radius:var(--r-md);padding:14px 16px;background:var(--card);transition:transform .25s,box-shadow .25s}.sim-t:hover{transform:translateY(-2px);box-shadow:var(--shadow-pop)}
.sim-t small{color:var(--mut);display:block;font:var(--fw-medium) var(--fs-sm) var(--sans)}.sim-t b{display:block;font:var(--fw-semi) var(--fs-kpi)/1.15 var(--sans);letter-spacing:-.02em;margin:3px 0}.sim-t i{font-style:normal}
.sim-row{display:grid;grid-template-columns:132px minmax(0,1fr);gap:14px;align-items:center;padding:9px 0;border-bottom:1px solid var(--hair)}.sim-row:last-of-type{border-bottom:0}
.sim-row .nm{font:var(--fw-semi) var(--fs-base) var(--sans)}.sim-row .nm small{display:block;color:var(--mut);font-weight:500;font-size:var(--fs-xs)}
.sim-bar{position:relative;height:8px;border-radius:0 var(--r-pill) var(--r-pill) 0;margin:2px 0;transition:width 1.1s cubic-bezier(.16,1,.3,1);width:0;min-width:2px}
.sim-bar.s{background:linear-gradient(90deg,#ffb066,var(--scn))}.sim-bar.b{background:var(--base);opacity:.7}
.sim-bar span{position:absolute;left:calc(100% + 8px);top:50%;transform:translateY(-50%);font:var(--fw-semi) var(--fs-sm) var(--sans);white-space:nowrap;color:var(--ink)}.sim-bar.b span{color:var(--mut);font-weight:500}
.sim-wf{position:relative;height:290px;margin:8px 0 0 46px}
.sim-wf .gl{position:absolute;left:0;right:0;height:0;border-top:1px solid var(--hair);transition:bottom 1s}.sim-wf .gl em{position:absolute;left:-46px;top:-8px;font:var(--fw-medium) var(--fs-xs) var(--sans);color:var(--mut);font-style:normal;width:40px;text-align:right}
.sim-wf .wfc{position:absolute;top:0;bottom:0}
.sim-wf .fl{position:absolute;left:50%;margin-left:-20px;width:40px;border-radius:6px 6px 2px 2px;transition:bottom 1s cubic-bezier(.16,1,.3,1),height 1s cubic-bezier(.16,1,.3,1),filter .2s;cursor:pointer;outline:none;bottom:0;height:0}.sim-wf .fl:hover,.sim-wf .fl:focus-visible{filter:brightness(1.12);box-shadow:0 0 0 3px color-mix(in srgb,var(--or) 28%,transparent)}
.sim-wf .mk{position:absolute;left:50%;margin-left:-32px;width:64px;height:0;border-top:2px solid var(--ink);opacity:.6;transition:bottom 1s cubic-bezier(.16,1,.3,1);pointer-events:none}
.sim-wf .vl{position:absolute;left:50%;font:var(--fw-semi) var(--fs-sm) var(--sans);white-space:nowrap;transform:translateX(-50%);transition:bottom 1s cubic-bezier(.16,1,.3,1);pointer-events:none;color:var(--ink)}
.sim-wxl{display:flex;margin:8px 0 0 46px}.sim-wxl div{flex:1;text-align:center;font:var(--fw-semi) var(--fs-sm) var(--sans);color:var(--mut)}
.sim-leg{display:flex;gap:16px;flex-wrap:wrap;font:var(--fw-medium) var(--fs-sm) var(--sans);color:var(--mut);margin-top:10px}.sim-leg i{display:inline-block;vertical-align:middle;margin-right:6px}
.sim-leg .sw{width:12px;height:12px;border-radius:3px}.sim-leg .ln{width:16px;height:0;border-top:2.5px solid}.sim-leg .tk{width:14px;height:0;border-top:2px solid var(--ink);opacity:.6}
.sim-f{display:grid;grid-template-columns:230px 1fr 92px;gap:14px;align-items:center;margin:9px 0;font:var(--fw-medium) var(--fs-base) var(--sans)}
.wi-grid{display:grid;grid-template-columns:minmax(320px,.85fr) 1.25fr;gap:32px;align-items:start}.wi-left{position:sticky;top:84px}
.wi-left .wi-r{grid-template-columns:1fr 54px}.wi-left .wi-r input{grid-column:1/-1;grid-row:2}.wi-left .wi-r .p{grid-row:1;grid-column:2}
.wi-right h4{margin:22px 0 4px;font:var(--fw-semi) var(--fs-base) var(--sans)}.wi-right .wi-sub{margin:0 0 6px;color:var(--mut);font:var(--fw-medium) var(--fs-sm)/1.45 var(--sans)}
.wi-line{display:grid;grid-template-columns:1fr auto auto;gap:2px 14px;align-items:baseline;padding:9px 0;border-top:1px solid var(--hair)}.wi-line span{font:var(--fw-semi) var(--fs-base) var(--sans)}.wi-line span small{display:block;color:var(--mut);font:var(--fw-medium) var(--fs-xs) var(--sans)}.wi-line b{font:var(--fw-semi) 16px var(--sans);text-align:right}.wi-line u{text-decoration:none;color:var(--or);margin:0 4px}.wi-line i{font:var(--fw-semi) var(--fs-sm) var(--sans);font-style:normal;min-width:84px;text-align:right}.wi-line i.up{color:var(--ok)}.wi-line i.dn{color:var(--bad)}.wi-line.tot{border-top:2px solid var(--or)}.wi-line.tot b{color:var(--or)}
.wi-cf{margin:6px 0 4px}.wi-leg{display:flex;gap:14px;flex-wrap:wrap;color:var(--mut);font:var(--fw-medium) var(--fs-xs) var(--sans);margin:2px 0 8px}.wi-leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}
@media(max-width:980px){.wi-grid{grid-template-columns:1fr}.wi-left{position:static}}
.wi-k{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}.wi-t{padding:12px 14px;border:1px solid var(--line);border-radius:var(--r-md);background:var(--bg)}.wi-t small{display:block;color:var(--mut);font:var(--fw-medium) var(--fs-sm) var(--sans)}.wi-t b{display:block;font:var(--fw-semi) var(--fs-kpi)/1.15 var(--sans);margin:2px 0}.wi-t b.up{color:var(--ok)}.wi-t b.dn{color:var(--bad)}.wi-t i{display:block;font:var(--fw-semi) var(--fs-base) var(--sans);font-style:normal;color:var(--mut)}.wi-t i.up{color:var(--ok)}.wi-t i.dn{color:var(--bad)}.wi-t em{display:block;font:var(--fw-medium) var(--fs-xs) var(--sans);font-style:normal;color:var(--mut);margin-top:2px}.wi-h{margin:0 0 4px;color:var(--mut);font:var(--fw-medium) var(--fs-base) var(--sans)}.wi-r{display:grid;grid-template-columns:minmax(170px,240px) 1fr 54px;gap:14px;align-items:center;padding:9px 0;border-top:1px solid var(--hair)}.wi-r .n b{display:block;font:var(--fw-semi) var(--fs-base) var(--sans)}.wi-r .n small{display:block;color:var(--mut);font:var(--fw-medium) var(--fs-xs) var(--sans)}.wi-r input{width:100%;accent-color:var(--scn)}.wi-r .p{text-align:right;font:var(--fw-semi) 15px var(--sans)}.wi-z{margin-top:10px;padding:7px 14px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg);color:var(--ink);font:var(--fw-semi) var(--fs-sm) var(--sans);cursor:pointer}@media(max-width:820px){.wi-k{grid-template-columns:1fr}.wi-r{grid-template-columns:1fr 54px}.wi-r input{grid-column:1/3}}
.sim-f .sim-d{grid-column:1/-1;margin:-4px 0 4px;color:var(--mut);font:var(--fw-medium) var(--fs-sm)/1.5 var(--sans)}.sim-f input[type=range]{width:100%;accent-color:var(--scn)}.sim-f input[type=number]{width:92px;padding:6px 8px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg);color:var(--ink);font:var(--fw-semi) var(--fs-base) var(--sans)}
#simTip{position:fixed;z-index:80;display:none;pointer-events:none;background:var(--ink);color:var(--bg);border-radius:var(--r-sm);padding:10px 13px;font:var(--fw-medium) var(--fs-sm) var(--sans);box-shadow:var(--shadow-pop);max-width:300px}
#simTip .tt-h{font-weight:700;margin-bottom:6px;opacity:.9}#simTip .tt-r{display:flex;align-items:center;gap:8px;margin:3px 0}#simTip .tt-r i{width:14px;height:0;border-top:3px solid;flex:none}#simTip .tt-r span{opacity:.75;flex:1}#simTip .tt-r b{font-weight:700}
.sim-tbl{overflow:auto}.sim-tbl table td,.sim-tbl table th{font-variant-numeric:tabular-nums}
@media(max-width:820px){.sim-hero{grid-template-columns:1fr}.sim-hero>div+div{border-left:0;border-top:1px solid var(--line)}.sim-f{grid-template-columns:1fr 1fr}.sim-f input[type=range]{grid-column:1/3}.sim-row{grid-template-columns:1fr}.sim-wf{margin-left:38px}.sim-wxl{margin-left:38px}.sim-wf .fl{width:36px;margin-left:-18px}.sim-wf .mk{width:44px;margin-left:-22px}}`;
  document.head.appendChild(s);
}

/* ---------- pierścień ---------- */
const PR = 96, pxy = deg => { const a = deg * Math.PI / 180; return [130 + PR * Math.cos(a), 130 + PR * Math.sin(a)]; };
const ARC = (() => { const s = pxy(135), e = pxy(45); return `M${s[0].toFixed(2)} ${s[1].toFixed(2)} A${PR} ${PR} 0 1 1 ${e[0].toFixed(2)} ${e[1].toFixed(2)}`; })();
const fracOf = (g, v) => Math.max(0, Math.min(1, (v - g.min) / (g.max - g.min)));
function ringHtml(id){
  const g = RG[id], s = pxy(135), e = pxy(45), c135 = Math.cos(135 * Math.PI / 180), s135 = Math.sin(135 * Math.PI / 180);
  return `<div class="sim-ring sim-in" id="r_${id}"><svg viewBox="0 0 260 252" data-r="${id}" role="slider" tabindex="0" aria-label="${g.title}" aria-valuemin="${g.min}" aria-valuemax="${g.max}">
   <defs><linearGradient id="gr_${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffb066"/><stop offset="1" stop-color="#FF7A00"/></linearGradient><filter id="gl_${id}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
   <text class="rt" x="130" y="18" text-anchor="middle">${g.title}</text>
   <path d="${ARC}" pathLength="1000" fill="none" stroke="var(--line)" stroke-width="11" stroke-linecap="round"/>
   <path class="arc sv" d="${ARC}" pathLength="1000" fill="none" stroke="var(--ok)" stroke-width="11" stroke-dasharray="0 1000" opacity=".3"/>
   <path class="arc va" d="${ARC}" pathLength="1000" fill="none" stroke="url(#gr_${id})" stroke-width="11" stroke-linecap="round" stroke-dasharray="0 1000"/>
   <g class="bnotch"><line x1="${(130 + (PR - 14) * c135).toFixed(1)}" y1="${(130 + (PR - 14) * s135).toFixed(1)}" x2="${(130 + (PR + 11) * c135).toFixed(1)}" y2="${(130 + (PR + 11) * s135).toFixed(1)}" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></g>
   <g class="thumbg"><circle cx="${s[0].toFixed(2)}" cy="${s[1].toFixed(2)}" r="17" fill="var(--or)" opacity=".18"/><circle class="thumb" cx="${s[0].toFixed(2)}" cy="${s[1].toFixed(2)}" r="10" fill="var(--surface)" stroke="var(--or)" stroke-width="4" filter="url(#gl_${id})"/></g>
   <text class="rl" x="${(s[0] - 4).toFixed(1)}" y="${(s[1] + 28).toFixed(1)}" text-anchor="middle">${g.mins}</text><text class="rl" x="${(e[0] + 4).toFixed(1)}" y="${(e[1] + 28).toFixed(1)}" text-anchor="middle">${g.maxs}</text>
   <text class="rv" id="rv_${id}" x="130" y="136" text-anchor="middle">–</text><text class="rd" id="rd_${id}" x="130" y="160" text-anchor="middle"></text><text class="rl" id="rb_${id}" x="130" y="180" text-anchor="middle"></text></svg>
   <div class="sim-ctl">${id === 'cac' ? `<button data-gd="-100">−100</button><button data-gd="-10">−10</button><button data-gd="10">+10</button><button data-gd="100">+100</button><select id="simLever" aria-label="Jak osiągam ten koszt"><option value="sprzedaz">przez skuteczność sprzedaży</option><option value="zapis">przez koszt zapisu</option></select>` : `<button data-gd="-5">−5</button><button data-gd="-1">−1</button><button data-gd="1">+1</button><button data-gd="5">+5</button><button id="simMeta" title="Wczytaj koszt zgłoszenia i budżet z danych Mety">z danych Mety</button>`}</div></div>`;
}
function ringDrag(svg, id){
  const g = RG[id];
  const set = (cx, cy) => { const r = svg.getBoundingClientRect(), x = (cx - r.left) / r.width * 260 - 130, y = (cy - r.top) / r.height * 252 - 130; const a = Math.atan2(y, x) * 180 / Math.PI; let rel = ((a - 135) % 360 + 360) % 360; if(rel > 270) rel = rel > 315 ? 0 : 270; applyRing(id, Math.round((g.min + rel / 270 * (g.max - g.min)) / g.step) * g.step); };
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); svg._d = true; svg.focus(); set(e.clientX, e.clientY); });
  svg.addEventListener('pointermove', e => { if(svg._d) set(e.clientX, e.clientY); });
  svg.addEventListener('pointerup', () => { svg._d = false; });
  svg.addEventListener('dblclick', () => { if(id === 'zap') st.kosztZapisu = base.kosztZapisu; else st.closing = base.closing; save(); update(true); });
  svg.addEventListener('keydown', e => { const d = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : 0; if(d){ e.preventDefault(); nudge(id, d * g.step * (e.shiftKey ? 10 : 1)); } });
}
function applyRing(id, v){
  const g = RG[id]; v = Math.max(g.min, Math.min(g.max, v));
  if(id === 'zap') st.kosztZapisu = v;
  else if(st.lever === 'zapis') st.kosztZapisu = Math.max(RG.zap.min, Math.min(RG.zap.max, v * st.uUm / 100 * st.uOd / 100 * st.closing / 100));
  else { const k = v * st.uUm / 100 * st.uOd / 100; st.closing = Math.max(.1, Math.min(100, st.kosztZapisu / k * 100)); }
  save(); update(true);
}
function nudge(id, d){ const cur = id === 'zap' ? st.kosztZapisu : (cacOf(st) || RG.cac.max); applyRing(id, Math.round((cur + d) / RG[id].step) * RG[id].step); }
function setRing(id, v, bv){
  const g = RG[id], r = document.getElementById('r_' + id); if(!r) return;
  const fv = fracOf(g, v == null ? g.max : v), fb = fracOf(g, bv == null ? g.max : bv);
  r.querySelector('.va').style.strokeDasharray = (fv * 1000).toFixed(1) + ' 1000';
  const sv = r.querySelector('.sv'); sv.style.strokeDasharray = (Math.abs(fv - fb) * 1000).toFixed(1) + ' 1000'; sv.style.strokeDashoffset = (-Math.min(fv, fb) * 1000).toFixed(1); sv.style.stroke = v != null && bv != null && v > bv ? 'var(--bad)' : 'var(--ok)';
  r.querySelector('.thumbg').style.transform = 'rotate(' + (fv * 270).toFixed(2) + 'deg)'; r.querySelector('.bnotch').style.transform = 'rotate(' + (fb * 270).toFixed(2) + 'deg)';
  const svg = r.querySelector('svg'); svg.setAttribute('aria-valuenow', Math.round(v == null ? g.max : v)); svg.setAttribute('aria-valuetext', v == null ? 'brak sprzedaży' : g.fmt(v));
  tween(document.getElementById('rv_' + id), v == null ? 0 : v, x => v == null ? '–' : g.fmt(x), 900, firstDraw ? 600 : 0);
  const d = document.getElementById('rd_' + id), p = v != null && bv ? (v / bv - 1) * 100 : 0;
  d.textContent = Math.abs(p) < .5 ? '● bez zmian' : (p < 0 ? '▼ ' + dec(Math.abs(p), 0) + '% taniej' : '▲ ' + dec(p, 0) + '% drożej'); d.style.fill = Math.abs(p) < .5 ? 'var(--mut)' : p < 0 ? 'var(--ok)' : 'var(--bad)';
  document.getElementById('rb_' + id).textContent = 'odniesienie: ' + (bv == null ? '–' : g.fmt(bv));
}

/* ---------- szkielet ---------- */
const FIELDS = [['budzet', 'Budżet reklamowy / mies. (zł)', 500, 100000, 500], ['uUm', 'Zapis → umówiona rozmowa (%)', 5, 100, 1], ['uOd', 'Umówiona → odbyta rozmowa (%)', 10, 100, 1], ['closing', 'Odbyta rozmowa → sprzedaż (%)', .5, 60, .1], ['cena', 'NFP system: cena netto (zł)', 1000, 50000, 500], ['cenaVip', 'NFP system VIP: cena netto (zł)', 1000, 100000, 500], ['udzialVip', 'Klienci, którzy kupują VIP (%)', 0, 100, 1], ['jednorazowo', 'Klienci płacący jednorazowo (%)', 0, 100, 1], ['nRat', 'Liczba rat u pozostałych', 1, 6, 1], ['rata1', 'Wysokość 1. raty (% ceny)', 10, 100, 1], ['realiz', 'Raty 2+ które realnie wpłyną (%)', 50, 100, 1], ['prowSprz', 'Prowizja sprzedawcy (% wartości sprzedaży)', 0, 30, .5], ['prowSetter', 'Prowizja settera (% wartości sprzedaży)', 0, 15, .5], ['koszty', 'Koszty realizacji (% przychodu)', 0, 80, 1]];
const zl = v => Math.round(v).toLocaleString('pl-PL') + ' zł', ile = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const OPIS = {
  budzet: s => `Tyle pieniędzy wydajesz co miesiąc na reklamy. To „paliwo" lejka: im więcej, tym więcej zapisów, ale tylko jeśli reszta lejka działa. Rocznie to ${zl(s.budzet * 12)}.`,
  uUm: s => `Z każdych 100 osób, które zapisują się na rozmowę, ${ile(s.uUm)} faktycznie umawia konkretny termin. Pozostałe ${ile(100 - s.uUm)} zapisało się, ale nie wybrało godziny albo nie odebrało telefonu od setterki.`,
  uOd: s => `Z każdych 100 umówionych rozmów odbywa się ${ile(s.uOd)}. Reszta (${ile(100 - s.uOd)}) to „no-show": ktoś nie przyszedł, odwołał albo zapomniał. Przypomnienia SMS i mail podnoszą ten wskaźnik.`,
  closing: s => `Z każdych 100 odbytych rozmów sprzedażą kończy się ${ile(s.closing)}. To skuteczność Twojej sprzedaży. Średnio jedna sprzedaż przypada na ${s.closing > 0 ? ile(100 / s.closing) : '–'} rozmów.`,
  cena: s => `Cena pakietu NFP system bez VAT, którą klient płaci łącznie (sumą wszystkich rat): ${zl(s.cena)} netto.`,
  cenaVip: s => `Cena pakietu NFP system VIP bez VAT: ${zl(s.cenaVip)} netto.`,
  udzialVip: s => `Z każdych 100 klientów ${ile(s.udzialVip)} kupuje VIP, a ${ile(100 - s.udzialVip)} zwykły NFP system. Średnia cena netto jednej sprzedaży wychodzi ${zl(cenaSr(s))} (przychód z każdej sprzedaży liczy się od niej).`,
  jednorazowo: s => `Z każdych 100 klientów ${ile(s.jednorazowo)} płaci całość od razu, a ${ile(100 - s.jednorazowo)} bierze raty. Płatność jednorazowa daje gotówkę od razu, raty rozkładają ją na miesiące.`,
  nRat: s => `Na ile płatności dzielisz cenę u klientów na ratach (razem z pierwszą). Przy ${Math.round(s.nRat)} ${Math.round(s.nRat) === 1 ? 'racie klient płaci wszystko od razu' : 'ratach: pierwsza wpływa od razu, ' + (Math.round(s.nRat) - 1) + ' kolejne w następnych miesiącach'}.`,
  rata1: s => { const n = Math.max(1, Math.round(s.nRat)); return n === 1 ? `Przy jednej racie to nie ma znaczenia: klient płaci całość.` : `Jaką część ceny klient płaci przy zakupie: ${zl(cenaSr(s) * s.rata1 / 100)}. Pozostałe ${zl(cenaSr(s) * (100 - s.rata1) / 100)} dzieli się po równo na ${n - 1} ${n - 1 === 1 ? 'ratę' : 'kolejne raty'} (po ${zl(cenaSr(s) * (100 - s.rata1) / 100 / (n - 1))}).`; },
  realiz: s => `Raty od drugiej wzwyż nie zawsze wpływają: ktoś się rozmyśli, zapomni, nie zapłaci. Przy ${ile(s.realiz)}% z każdych 100 zł rat do odebrania dostajesz ${ile(s.realiz)} zł. Pierwsza rata jest liczona jako pewna.`,
  prowSprz: s => `Sprzedawca dostaje ${ile(s.prowSprz)}% wartości każdej sprzedaży (od ceny netto pakietu). To jego całe wynagrodzenie, bez stałej pensji, płatne w miesiącu sprzedaży. Przy średniej sprzedaży ${zl(cenaSr(s))} netto to ${zl(cenaSr(s) * s.prowSprz / 100)} od sprzedaży.`,
  prowSetter: s => `Setter, czyli osoba umawiająca rozmowy, dostaje ${ile(s.prowSetter)}% wartości sprzedaży (stawkę ustawiasz w Stan i ustawienia). Przy średniej sprzedaży ${zl(cenaSr(s))} netto to ${zl(cenaSr(s) * s.prowSetter / 100)} od sprzedaży.`,
  koszty: s => s.koszty ? `Tyle z każdej wpłaconej złotówki zjada obsługa klienta (ludzie, narzędzia; prowizje sprzedawcy i settera są liczone osobno): ${ile(s.koszty)} gr. Zysk liczy się dopiero po ich odjęciu.` : `Na zero: zysk jest liczony przed kosztami obsługi klienta (ludzie, narzędzia, prowizje). Jeśli obsługa Cię coś kosztuje, wpisz procent, a zysk spadnie do realnego.`
};
const DL = ms => `style="transition-delay:${ms}ms"`;
function skeleton(){
  return `<div id="simRoot">
  <div class="sim-strip sim-in" ${DL(0)}><b style="font:700 15px var(--sans);margin-right:6px">Scenariusz</b>${[['base', 'Punkt odniesienia']].map(c => `<button class="sim-chip" data-sc="${c[0]}">${c[1]}</button>`).join('')}<button class="sim-chip" id="simBase">Zapisz jako odniesienie</button>
    <div class="sim-seg" role="tablist"><button data-vw="wykres" class="${st.view === 'wykres' ? 'on' : ''}">Wykresy</button><button data-vw="tabela" class="${st.view === 'tabela' ? 'on' : ''}">Tabele</button></div></div>
  <div class="card sim-hero sim-in" ${DL(120)}><div><div class="sim-eyebrow">Zysk po reklamach i prowizjach z jednej miesięcznej kampanii</div><div class="sim-big" id="simHero" aria-live="polite">–</div><div><span class="sim-delta gr" id="simHeroD">–</span></div>
    <div style="margin-top:18px"><div class="sim-eyebrow" style="margin-bottom:4px">Narastający zysk w 12 miesiącach ciągłych reklam</div><div id="simSpark"></div></div></div>
    <div><div class="sim-eyebrow">Skrót wyniku</div><div class="sim-mini" id="simMini" style="margin-top:14px"></div><p class="note" style="margin-top:18px">Kręć pierścieniami albo przeciągaj, żeby zmienić koszt. Zielony łuk to oszczędność względem punktu odniesienia, czerwony to koszt wyższy. Dwuklik przywraca odniesienie.</p></div></div>
  <div class="card sim-in" ${DL(240)}><div class="sim-rings"><div>${ringHtml('cac')}</div><div>${ringHtml('zap')}</div></div></div>
  <div class="sim-tiles sim-in" id="simKpi" ${DL(360)} style="margin-bottom:16px"></div>
  <div class="card sim-in" ${DL(720)}><h3>Gotówka narastająco przy ciągłych reklamach</h3><div class="sub">Dwanaście miesięcy. Przecięcie linii wpływów z wydatkami to moment zwrotu.</div><div id="simLine"></div></div>
  <div class="card sim-in" ${DL(960)}><h3>Co jeśli poprawię…?</h3><div class="sub">Po lewej ruszasz suwakami, po prawej od razu widzisz, jak zmienia się zysk, cash flow, lejek i wpłaty. Zawsze porównanie: teraz → po poprawie.</div><div id="simH2"></div></div>
  <div class="card sim-in" ${DL(1080)}><h3>Parametry lejka i oferty</h3><div class="sub">Skuteczność procesu sprzedaży: zapis → umówiona → odbyta → sprzedaż. To z niej wynika koszt klienta.</div><div id="simIn"></div></div></div>`;
}

/* ---------- widoki ---------- */
function deltaTxt(cur, bas, low){
  if(cur == null || bas == null || bas === 0) return ['gr', '–'];
  const p = (cur / bas - 1) * 100; if(Math.abs(p) < .5) return ['gr', '● bez zmian'];
  const good = low ? p < 0 : p > 0; return [good ? 'up' : 'dn', (p > 0 ? '▲ +' : '▼ −') + dec(Math.abs(p), 0) + '%'];
}
const dcol = d => d === 'up' ? 'var(--ok)' : d === 'dn' ? 'var(--bad)' : 'var(--mut)';
const KPI = [['zapisy', 'Zapisy na rozmowę', c => c.zapisy, v => dec(v, 0)], ['umow', 'Umówione rozmowy', c => c.umow, v => dec(v, 0)], ['odb', 'Odbyte rozmowy', c => c.odb, v => dec(v, 1)], ['prow', 'Prowizje (sprzedawca i setter)', c => c.prow, v => zl(v), true], ['skut', 'Skuteczność rozmów', c => c.odb > 0 ? c.sprz / c.odb * 100 : null, v => dec(v, 1) + '%'], ['sprz', 'Sprzedaże miesięcznie', c => c.sprz, v => dec(v, 1)], ['cac', 'Koszt pozyskania klienta', c => c.cac, v => zl(v), true], ['kontrakty', 'Wartość sprzedaży (całość)', c => c.kontrakty, v => zl(v)], ['zebrane', 'Gotówka z rat (całość)', c => c.zebrane, v => zl(v)], ['roas', 'Zwrot z reklam, netto', c => c.roas, v => dec(v, 2) + '×'], ['roasB', 'Zwrot z reklam, brutto', c => c.roasB, v => dec(v, 2) + '×']];
function sparkSvg(cur, bas, animate){
  const W = 520, H = 92, p = 6, all = cur.net.concat(bas.net), mn = Math.min(0, ...all), mx = Math.max(1, ...all), x = i => p + i * (W - 2 * p) / 11, y = v => H - p - (v - mn) / (mx - mn) * (H - 2 * p);
  const path = a => a.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' '), z = y(0), dash = animate ? 'stroke-dasharray:1;stroke-dashoffset:1' : '';
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="Narastający zysk w 12 miesiącach"><line x1="${p}" x2="${W - p}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}" stroke="var(--line)"/><path d="${path(cur.net)} L${x(11)} ${z.toFixed(1)} L${x(0)} ${z.toFixed(1)} Z" fill="var(--or)" fill-opacity=".28"/><path d="${path(bas.net)}" pathLength="1" fill="none" stroke="var(--base)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="dr" style="${dash}"/><path d="${path(cur.net)}" pathLength="1" fill="none" stroke="var(--scn)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dr" style="${dash}"/><circle cx="${x(11)}" cy="${y(cur.net[11]).toFixed(1)}" r="3.5" fill="var(--scn)" stroke="var(--surface)" stroke-width="1.5"/></svg>`;
}
function drawIn(root){ root.querySelectorAll('.dr').forEach((p, i) => { p.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.16,1,.3,1) ' + (i * 140) + 'ms'; requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = 0; })); }); }
function tbl(head, rows){ return `<div class="sim-tbl"><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => `<td>${i ? esc(c) : '<b>' + esc(c) + '</b>'}</td>`).join('')}</tr>`).join('')}</table></div>`; }

function renderLine(cur, bas, animate){
  const el = document.getElementById('simLine'), labels = cur.cum.map((_, i) => 'M' + (i + 1)), spend = cur.cum.map((_, i) => st.budzet * (i + 1));
  if(st.view === 'tabela'){ el.innerHTML = tbl(['Miesiąc', 'Wpływy (scenariusz)', 'Wpływy (odniesienie)', 'Wydatki na reklamy', 'Zysk narastająco'], labels.map((l, i) => [l, money(cur.cum[i]), money(bas.cum[i]), money(spend[i]), money(cur.net[i])])); return; }
  const W = 760, H = 300, pl = 56, pr = 78, pt = 22, pb = 30, all = cur.cum.concat(bas.cum, spend), mx = Math.max(...all) * 1.08, x = i => pl + i * (W - pl - pr) / 11, y = v => pt + (1 - v / mx) * (H - pt - pb);
  const path = a => a.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' '), be = cur.be, dash = animate ? 'stroke-dasharray:1;stroke-dashoffset:1' : '';
  const wash = path(cur.cum) + ' ' + spend.slice().reverse().map((v, i) => 'L' + x(11 - i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ') + ' Z';
  const FF = 'font-family="Inter,system-ui,sans-serif"';
  el.innerHTML = `<svg id="simLs" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;touch-action:none" role="img" aria-label="Gotówka narastająco: wpływy kontra wydatki">
   ${[0, .25, .5, .75, 1].map(t => mx * t).map(t => `<line x1="${pl}" x2="${W - pr}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="var(--line)"/><text x="${pl - 8}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--mut)" ${FF}>${cmp(t)}</text>`).join('')}
   ${labels.map((l, i) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--mut)" ${FF}>${l}</text>`).join('')}
   <path d="${wash}" fill="var(--or)" fill-opacity=".28"/>
   <path d="${path(spend)}" pathLength="1" fill="none" stroke="var(--spend)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dr" style="${dash}"/>
   <path d="${path(bas.cum)}" pathLength="1" fill="none" stroke="var(--base)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="dr" style="${dash}"/>
   <path d="${path(cur.cum)}" pathLength="1" fill="none" stroke="var(--scn)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="dr" style="${dash}"/>
   <text x="${W - pr + 8}" y="${(y(cur.cum[11]) + 4).toFixed(1)}" font-size="12" font-weight="700" fill="var(--ink)" ${FF}>${cmp(cur.cum[11])} zł</text>
   <text x="${W - pr + 8}" y="${(y(spend[11]) + 4).toFixed(1)}" font-size="12" font-weight="600" fill="var(--mut)" ${FF}>${cmp(spend[11])} zł</text>
   ${be ? `<circle cx="${x(be - 1).toFixed(1)}" cy="${y(cur.cum[be - 1]).toFixed(1)}" r="3.5" fill="var(--scn)" stroke="var(--surface)" stroke-width="1.5"/><text x="${(x(be - 1) + 12).toFixed(1)}" y="${(y(cur.cum[be - 1]) + 22).toFixed(1)}" text-anchor="start" font-size="12" font-weight="700" fill="var(--ink)" stroke="var(--surface)" stroke-width="4" paint-order="stroke" ${FF}>zwrot po ${be} mies.</text>` : ''}
   <line id="simCh" y1="${pt}" y2="${H - pb}" stroke="var(--mut)" stroke-width="1" style="display:none"/><rect x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}" fill="transparent" id="simHit" tabindex="0" aria-label="Wykres: najedź lub użyj strzałek, żeby odczytać miesiące"/></svg>
   <div class="sim-leg"><span><i class="ln" style="border-color:var(--scn)"></i>Wpływy: scenariusz</span><span><i class="ln" style="border-color:var(--base)"></i>Wpływy: punkt odniesienia</span><span><i class="ln" style="border-color:var(--spend)"></i>Wydatki na reklamy</span></div>
   <p class="note">Zysk po 12 miesiącach przy ciągłych reklamach: <b>${money(cur.net[11])}</b> (odniesienie ${money(bas.net[11])}).</p>`;
  const svg = el.querySelector('#simLs'), ch = el.querySelector('#simCh'), hit = el.querySelector('#simHit');
  const show = i => { i = Math.max(0, Math.min(11, i)); ch.setAttribute('x1', x(i)); ch.setAttribute('x2', x(i)); ch.style.display = ''; const r = svg.getBoundingClientRect(); tip.show(r.left + x(i) / W * r.width, r.top + y(cur.cum[i]) / H * r.height, [['var(--scn)', 'Wpływy: scenariusz', money(cur.cum[i])], ['var(--base)', 'Wpływy: odniesienie', money(bas.cum[i])], ['var(--spend)', 'Wydatki na reklamy', money(spend[i])], ['var(--ink)', 'Zysk narastająco', money(cur.net[i])]], 'Miesiąc ' + (i + 1)); };
  hit.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) / r.width * W - pl) / ((W - pl - pr) / 11))); });
  const off = () => { tip.hide(); ch.style.display = 'none'; }; hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off);
  let ki = 0; hit.addEventListener('keydown', e => { if(e.key === 'ArrowRight'){ ki = Math.min(11, ki + 1); show(ki); e.preventDefault(); } if(e.key === 'ArrowLeft'){ ki = Math.max(0, ki - 1); show(ki); e.preventDefault(); } });
  if(animate) drawIn(el);
}
const LEV = [
  ['budzet', 'Budżet na reklamy', v => zl(v), 500, 1e6, 1],
  ['kosztZapisu', 'Tańszy zapis na rozmowę', v => zl(v), 1, 1e4, -1],
  ['uUm', 'Zapisani, którzy umawiają termin', v => ile(v) + '%', 0, 100, 1],
  ['uOd', 'Umówieni, którzy przychodzą', v => ile(v) + '%', 0, 100, 1],
  ['closing', 'Rozmowy zakończone sprzedażą', v => ile(v) + '%', 0, 100, 1],
  ['cena', 'Cena NFP system', v => zl(v), 0, 1e6, 1]
];
let wi = (() => { try { return JSON.parse(localStorage.getItem('nfp_wi')) || {}; } catch(e){ return {}; } })();
function wiParams(){ const q = Object.assign({}, st); LEV.forEach(l => { const pc = +wi[l[0]] || 0; q[l[0]] = Math.max(l[3], Math.min(l[4], st[l[0]] * (1 + l[5] * pc / 100))); }); return q; }
const wiLine = (name, desc, a, b, f, tot) => {
  const same = Math.abs(b - a) < (f === money ? .5 : .05), d = b - a, pc = a ? Math.abs(d / a) * 100 : 0;
  const delta = same ? '<i>bez zmian</i>' : '<i class="' + (d > 0 ? 'up' : 'dn') + '">' + (d > 0 ? '▲ +' : '▼ −') + dec(pc, 0) + '%</i>';
  return `<div class="wi-line${tot ? ' tot' : ''}"><span>${name}${desc ? '<small>' + desc + '</small>' : ''}</span><b>${same ? f(b) : f(a) + '<u>→</u>' + f(b)}</b>${delta}</div>`;
};
function whatIf(){
  const e = document.getElementById('simH2'); if(!e) return;
  if(!document.getElementById('wiRoot')){
    e.innerHTML = `<div id="wiRoot" class="wi-grid"><div class="wi-left"><div class="wi-h">Przesuń suwak, żeby zmienić dane o wybrany procent:</div>` + LEV.map(l => `<div class="wi-r"><div class="n"><b>${l[1]}</b><small id="wn_${l[0]}"></small></div><input type="range" id="wr_${l[0]}" min="-50" max="100" step="5" value="${+wi[l[0]] || 0}"><div class="p" id="wp_${l[0]}"></div></div>`).join('') + `<button class="wi-z" id="wiZ">Wyzeruj</button></div>
    <div class="wi-right"><div class="wi-k" id="wiK"></div>
      <h4>Cash flow: ile zysku narasta w 12 miesiącach</h4><div class="wi-leg"><span><i style="background:var(--scn)"></i>po poprawie</span><span><i style="background:var(--base);opacity:.7"></i>teraz</span></div><div class="wi-cf" id="wiCF"></div><p class="wi-sub" id="wiCFt"></p>
      <h4>Lejek: ilu ludzi przechodzi przez kolejne kroki</h4><p class="wi-sub">W jednym miesiącu, przy Twoim budżecie na reklamy. Zapis → umówiona rozmowa → odbyta rozmowa → sprzedaż.</p><div id="wiFun"></div>
      <h4>Skąd wpływa gotówka</h4><p class="wi-sub">Ile pieniędzy wpłynie z jednego miesiąca reklam: część klientów płaci od razu, reszta w ratach.</p><div id="wiWf"></div></div></div>`;
    LEV.forEach(l => document.getElementById('wr_' + l[0]).addEventListener('input', ev => { wi[l[0]] = +ev.target.value; try { localStorage.setItem('nfp_wi', JSON.stringify(wi)); } catch(x){} whatIf(); }));
    document.getElementById('wiZ').addEventListener('click', () => { wi = {}; try { localStorage.removeItem('nfp_wi'); } catch(x){} LEV.forEach(l => { document.getElementById('wr_' + l[0]).value = 0; }); whatIf(); });
  }
  const a = calc(st), q = wiParams(), b = calc(q);
  const T = [['Zysk miesięcznie', a.zysk, b.zysk, money, 'Zysk to pieniądze od klientów (' + money(b.zebrane) + ') minus wydatki na reklamy (' + money(q.budzet) + ') minus prowizje sprzedawcy i settera (' + money(b.prow) + ')' + (q.koszty > 0 ? ' minus koszty realizacji (' + money(b.zebrane * q.koszty / 100) + ')' : '')], ['Wartość sprzedaży miesięcznie', a.kontrakty, b.kontrakty, money, 'Suma cen wszystkich sprzedanych pakietów. Od klientów wpłynie trochę mniej, bo część rat nie dojdzie'], ['Sprzedaże miesięcznie', a.sprz, b.sprz, v => dec(v, 1), 'Ilu klientów kupuje w ciągu miesiąca']];
  document.getElementById('wiK').innerHTML = T.map(t => { const d = t[2] - t[1], pc = t[1] ? d / Math.abs(t[1]) * 100 : 0, c = d > 1e-9 ? 'up' : d < -1e-9 ? 'dn' : '', sg = d > 1e-9 ? '+' : d < -1e-9 ? '−' : ''; return `<div class="wi-t"><small>${t[0]}</small><b class="${c}">${sg}${t[3](Math.abs(d)).replace('−', '')}</b><i class="${c}">${c ? (d > 0 ? '▲ +' : '▼ −') + dec(Math.abs(pc), 0) + '%' : 'bez zmian'}</i><em>Po poprawie: <strong style="color:var(--ink)">${t[3](t[2])}</strong> · teraz: ${t[3](t[1])}</em><em>${t[4]}</em></div>`; }).join('');
  LEV.forEach(l => { const pc = +wi[l[0]] || 0; document.getElementById('wp_' + l[0]).textContent = (pc > 0 ? '+' : pc < 0 ? '−' : '') + Math.abs(pc) + '%'; document.getElementById('wn_' + l[0]).textContent = pc ? 'z ' + l[2](st[l[0]]) + ' na ' + l[2](q[l[0]]) : l[2](st[l[0]]); });
  /* cash flow: narastający zysk, po poprawie (pomarańczowy) kontra teraz (szary) */
  document.getElementById('wiCF').innerHTML = sparkSvg(b, a, false);
  document.getElementById('wiCFt').innerHTML = `Po 12 miesiącach ciągłych reklam: <b>${money(b.net[11])}</b> zysku narastająco (teraz ${money(a.net[11])}). Wydatki na reklamy zwrócą się w <b>${b.be ? b.be + '. miesiącu' : 'więcej niż 12 miesięcy'}</b> (teraz ${a.be ? a.be + '. miesiącu' : 'więcej niż 12 miesięcy'}).`;
  /* lejek */
  document.getElementById('wiFun').innerHTML = [['Zapisy na rozmowę', 'ktoś zostawił dane', 'zapisy', v => dec(v, 0)], ['Umówione rozmowy', 'wybrał termin', 'umow', v => dec(v, 0)], ['Odbyte rozmowy', 'rozmowa się odbyła', 'odb', v => dec(v, 1)], ['Sprzedaże', 'klient kupił', 'sprz', v => dec(v, 1)]].map(r => wiLine(r[0], r[1], a[r[2]], b[r[2]], r[3])).join('');
  /* wpłaty: jednorazowo i raty */
  const comp = c => [['Płatność jednorazowa', 'klient płaci całość od razu', c.jedTot], ['1. rata', 'płatna przy zakupie', c.rata[0]], ['2. rata', 'miesiąc później', c.rata[1] || 0], ['3. rata', 'dwa miesiące później', c.rata[2] || 0], ['4. rata i kolejne', '', c.rata.slice(3).reduce((x, y) => x + y, 0)]];
  const A = comp(a), B = comp(b);
  document.getElementById('wiWf').innerHTML = A.map((r, i) => (r[2] < .5 && B[i][2] < .5) ? '' : wiLine(r[0], r[1], r[2], B[i][2], money)).join('') + wiLine('Razem wpłynie od klientów', 'wszystkie wpłaty z tej kampanii, jeszcze bez reklam', a.zebrane, b.zebrane, money) + wiLine('Minus wydatki na reklamy', 'budżet na reklamy w miesiącu', st.budzet, q.budzet, money) + wiLine('Minus prowizje', 'sprzedawca ' + ile(st.prowSprz) + '% i setter ' + ile(st.prowSetter) + '% wartości sprzedaży (cena z umowy)', a.prow, b.prow, money) + (st.koszty > 0 || q.koszty > 0 ? wiLine('Minus koszty realizacji', ile(st.koszty) + '% wpływów (ludzie, narzędzia)', a.zebrane * st.koszty / 100, b.zebrane * q.koszty / 100, money) : '') + wiLine('Zostaje zysku', 'wpłaty minus reklamy, prowizje i koszty realizacji, to samo co w kaflu „Zysk miesięcznie” na górze', a.zysk, b.zysk, money, true);
}
function sceneOf(cur){
  const same = (a, b) => Math.abs(a - b) < .6, b = calc(base);
  if(same(st.kosztZapisu, base.kosztZapisu) && same(cur.cac || 0, b.cac || 0)) return 'base';
  return '';
}
function scene(n){
  const b = base;
  if(n === 'base'){ st.kosztZapisu = b.kosztZapisu; st.closing = b.closing; }
  save(); update(true);
}
function update(){
  const root = document.getElementById('simRoot'); if(!root) return;
  const cur = calc(st), bas = calc(base);
  setRing('cac', cur.cac, bas.cac); setRing('zap', st.kosztZapisu, base.kosztZapisu);
  const lv = document.getElementById('simLever'); if(lv) lv.value = st.lever;
  odo(document.getElementById('simHero'), money(cur.zysk), firstDraw);
  const hd = document.getElementById('simHeroD'), dz = deltaTxt(cur.zysk, bas.zysk, false); hd.className = 'sim-delta ' + dz[0]; hd.textContent = dz[1] + (dz[0] === 'gr' ? '' : ' wobec punktu odniesienia (' + money(bas.zysk) + ')');
  const sp = document.getElementById('simSpark'); sp.innerHTML = sparkSvg(cur, bas, firstDraw); if(firstDraw) drawIn(sp);
  const dr = deltaTxt(cur.roas, bas.roas, false), drb = deltaTxt(cur.roasB, bas.roasB, false), ds = deltaTxt(cur.sprz, bas.sprz, false);
  document.getElementById('simMini').innerHTML = `<div><small>Zwrot z reklam, netto</small><b>${dec(cur.roas, 2)}×</b><i style="color:${dcol(dr[0])}">${dr[1]}</i></div><div><small>Zwrot z reklam, brutto</small><b>${dec(cur.roasB, 2)}×</b><i style="color:${dcol(drb[0])}">${drb[1]}</i></div><div><small>Sprzedaże / mies.</small><b>${dec(cur.sprz, 1)}</b><i style="color:${dcol(ds[0])}">${ds[1]}</i></div><div><small>Zwrot wydatków</small><b>${cur.be ? cur.be + ' mies.' : '–'}</b><i style="color:var(--mut)">odniesienie ${bas.be ? bas.be + ' mies.' : '–'}</i></div>`;
  const kp = document.getElementById('simKpi');
  if(!kp.children.length) kp.innerHTML = KPI.map(k => `<div class="sim-t"><small>${k[1]}</small><b data-k="${k[0]}">0</b><i data-d="${k[0]}"></i></div>`).join('');
  KPI.forEach((k, i) => { const v = k[2](cur), b = k[2](bas), el = kp.querySelector(`[data-k="${k[0]}"]`); tween(el, v == null ? 0 : v, v == null ? () => '–' : k[3], 900, firstDraw ? 500 + i * 80 : 0); const d = deltaTxt(v, b, !!k[4]), de = kp.querySelector(`[data-d="${k[0]}"]`); de.textContent = d[1]; de.style.color = dcol(d[0]); de.style.font = '600 12px Inter,system-ui,sans-serif'; });
  renderLine(cur, bas, firstDraw); whatIf();
  const sc = sceneOf(cur); root.querySelectorAll('[data-sc]').forEach(b => b.classList.toggle('on', b.dataset.sc === sc));
  FIELDS.forEach(f => { const n = document.getElementById('sf_' + f[0]), r = document.getElementById('sr_' + f[0]); if(n && document.activeElement !== n) n.value = f[0] === 'closing' ? Math.round(st[f[0]] * 10) / 10 : Math.round(st[f[0]] * 100) / 100; if(r && document.activeElement !== r) r.value = st[f[0]]; const d = document.getElementById('sd_' + f[0]); if(d) d.textContent = OPIS[f[0]](st); });
  firstDraw = false;
}
function mount(){
  const root = document.getElementById('simRoot'); if(!root || root === mounted) return; mounted = root;
  if(typeof CFG !== 'undefined'){ if(!st._pRecz){ st.prowSprz = CFG.prowSprz; st.prowSetter = CFG.prowSetter; } }
  if(!st._kRecz && typeof CFG !== 'undefined') st.koszty = CFG.realizacja || 0; /* koszty realizacji: start z Twojego ustawienia, chyba że zmienisz je tu ręcznie */
  const replay = Date.now() - lastAnimAt > 30000; lastAnimAt = Date.now(); firstDraw = replay;
  if(replay && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)){ root.classList.add('sim-pre'); setTimeout(() => root.classList.remove('sim-pre'), 60); setTimeout(() => root.classList.remove('sim-pre'), 2500); }
  document.getElementById('simIn').innerHTML = FIELDS.map(f => `<div class="sim-f"><label for="sf_${f[0]}">${f[1]}</label><input type="range" id="sr_${f[0]}" min="${f[2]}" max="${f[3]}" step="${f[4]}" value="${st[f[0]]}"><input type="number" id="sf_${f[0]}" min="${f[2]}" max="${f[3]}" step="${f[4] < 1 ? .1 : f[4]}" value="${st[f[0]]}"><div class="sim-d" id="sd_${f[0]}"></div></div>`).join('');
  FIELDS.forEach(f => { const set = v => { v = +v; if(!isFinite(v)) return; st[f[0]] = Math.max(f[2], Math.min(f[3], v)); if(f[0] === 'koszty') st._kRecz = true; if(f[0] === 'prowSprz' || f[0] === 'prowSetter') st._pRecz = true; save(); update(); }; document.getElementById('sr_' + f[0]).addEventListener('input', e => set(e.target.value)); document.getElementById('sf_' + f[0]).addEventListener('input', e => set(e.target.value)); });
  root.querySelectorAll('svg[data-r]').forEach(s => ringDrag(s, s.dataset.r));
  root.querySelectorAll('[data-gd]').forEach(b => b.addEventListener('click', () => nudge(b.closest('.sim-ring').id === 'r_cac' ? 'cac' : 'zap', +b.dataset.gd)));
  root.querySelectorAll('[data-sc]').forEach(b => b.addEventListener('click', () => scene(b.dataset.sc)));
  root.querySelectorAll('[data-vw]').forEach(b => b.addEventListener('click', () => { st.view = b.dataset.vw; save(); root.querySelectorAll('[data-vw]').forEach(x => x.classList.toggle('on', x === b)); update(); }));
  document.getElementById('simLever').addEventListener('change', e => { st.lever = e.target.value; save(); update(); });
  document.getElementById('simBase').addEventListener('click', () => { base = Object.assign({}, st); save(); update(); });
  document.getElementById('simMeta').addEventListener('click', () => { try { const M = mdata(), rows = monthRows(accIn(M.first, M.last)).filter(r => r.leady && r.wydatki).slice(-3); if(!rows.length) return; const a = agg(rows); st.kosztZapisu = Math.max(RG.zap.min, Math.min(RG.zap.max, Math.round(a.cpl))); st.budzet = Math.round(sum(rows, r => r.wydatki) / rows.length / 100) * 100 || st.budzet; save(); update(); } catch(e){} });
  update();
}
injectCss();
if(typeof TABS !== 'undefined' && !TABS.some(t => t[0] === 'symulator')) TABS.splice(TABS.length - 1, 0, ['symulator', 'Symulator zysku']);
TAB_FN.symulator = () => { setTimeout(mount, 0); return skeleton(); };
window.simReset = () => { mounted = null; };
})();
