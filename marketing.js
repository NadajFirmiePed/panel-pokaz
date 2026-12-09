'use strict';
/* Centrum Marketingu (wersja 3): studio analityczne Meta Ads z analizą dowolnego dnia i zakresu dat, w nowych wizualizacjach
   (zdanie z oceną, klikalne kafle sterujące wykresem, tabele rozwijane) i ze skutecznością rozmów sprzedażowych.
   Korzysta z helperów app.js (S, D, tile, table, num, zl, esc, iso, store, post, load, render, SRC...). */
S.mk = Object.assign({tab:'przeglad', preset:'all', od:null, to:null, cmp:null, sort:'wydatki', dir:-1, lvl:'reklamy', lejek:'wszystko', minspend:100, hm:'wydatki', bd:'leady', metric:'wydatki'}, store.get('mk', {}));
if(S.mk.okres) delete S.mk.okres;
const mkSave = () => store.set('mk', {tab:S.mk.tab, preset:S.mk.preset, od:S.mk.od, to:S.mk.to, lvl:S.mk.lvl, hm:S.mk.hm, bd:S.mk.bd, minspend:S.mk.minspend, cmp:S.mk.cmp, metric:S.mk.metric});

const K = {wydatki:['Wydatki', v => zl(v)], leady:['Zgłoszenia', v => num(v)], cpl:['Koszt zgłoszenia', v => v == null ? '–' : zl2(v)], ctr:['Klikalność', v => v == null ? '–' : dec(v, 2) + '%'], cpm:['Koszt 1000 wyświetleń', v => v == null ? '–' : zl2(v)], cpc:['Koszt kliknięcia', v => v == null ? '–' : zl2(v)], wyswietlenia:['Wyświetlenia', v => num(v)], klikniecia:['Kliknięcia', v => num(v)], lpv:['Wejścia na stronę', v => num(v)], cvr:['Konwersja strona→zgłoszenie', v => v == null ? '–' : dec(v, 1) + '%'], freq:['Częstotliwość', v => v == null ? '–' : dec(v, 2)], zasieg:['Zasięg', v => num(v)]};
/* czy wiersz Mety to pomiar zgłoszeń: w demo zero zgłoszeń jest prawdziwym pomiarem (wydatek bez zgłoszeń drożyje koszt zgłoszenia); w danych prawdziwych brak zgłoszeń może znaczyć „kampania ich nie mierzyła” */
const mkMeas = r => (typeof D !== 'undefined' && D && D.demo) ? r.leady != null : !!r.leady;
const LOWGOOD = {cpl:1, cpm:1, cpc:1, freq:1};
const der = o => Object.assign({}, o, {
  cpl: o.leady ? (o.wydL != null ? o.wydL : o.wydatki) / o.leady : null,
  ctr: o.wyswietlenia ? o.klikniecia / o.wyswietlenia * 100 : null,
  cpm: o.wyswietlenia ? o.wydatki / o.wyswietlenia * 1000 : null,
  cpc: o.klikniecia ? o.wydatki / o.klikniecia : null,
  cvr: o.leady && (o.lpvL != null ? o.lpvL : o.lpv) > 0 ? o.leady / (o.lpvL != null ? o.lpvL : o.lpv) * 100 : null,
  lpvr: o.klikniecia ? o.lpv / o.klikniecia * 100 : null
});
const agg = rows => { const t = rows.reduce((a, r) => ({wydatki:a.wydatki + (r.wydatki || 0), wyswietlenia:a.wyswietlenia + (r.wyswietlenia || 0), klikniecia:a.klikniecia + (r.klikniecia || 0), leady:a.leady + (r.leady || 0), nL:a.nL + (r.leady != null ? 1 : 0), lpv:a.lpv + (r.lpv || 0), zasieg:a.zasieg + (r.zasieg || 0), wydL:a.wydL + (r.wydL != null ? r.wydL : mkMeas(r) ? r.wydatki || 0 : 0), lpvL:a.lpvL + (r.lpvL != null ? r.lpvL : mkMeas(r) ? r.lpv || 0 : 0)}), {wydatki:0, wyswietlenia:0, klikniecia:0, leady:0, nL:0, lpv:0, zasieg:0, wydL:0, lpvL:0}); if(!t.nL) t.leady = null; return der(t); };
const pc = p => { const r = Math.round(p) || 0; if(r > 300) return 'ponad +300'; return (r > 0 ? '+' : '') + dec(r, 0); };
const fm = (k, v) => (K[k] || ['', x => num(x)])[1](v);
const mname = m => MIES[+m.slice(5) - 1].toLowerCase() + ' ' + m.slice(0, 4);
const mnameG = m => MIESG[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
const mshort = m => mLabel(m) + (m.slice(2, 4) !== TODAY().slice(2, 4) ? " '" + m.slice(2, 4) : '');
const ul = k => k.length === 10 ? k.slice(8) + '.' + k.slice(5, 7) : mshort(k);
const WD = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'], WDF = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
const DAY = 864e5, toD = s => new Date(s + 'T12:00:00'), addDays = (s, n) => { const d = toD(s); d.setDate(d.getDate() + n); return iso(d); };
const dBetween = (a, b) => Math.round((toD(b) - toD(a)) / DAY), wdIdx = s => (toD(s).getDay() + 6) % 7;
const dfmt = s => s ? s.slice(8) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '';
const PLEC = {female:'kobiety', male:'mężczyźni', unknown:'nieznana'}, PLAT = {facebook:'Facebook', instagram:'Instagram', audience_network:'Audience Network', messenger:'Messenger', threads:'Threads'}, POZ = {feed:'aktualności', story:'relacje', facebook_stories:'relacje', instagram_stories:'relacje', instagram_reels:'Reels', facebook_reels:'Reels', instagram_explore:'Eksploruj', instagram_profile_feed:'profil', right_hand_column:'prawa kolumna', marketplace:'Marketplace', video_feeds:'kanał wideo', search:'wyszukiwarka', an_classic:'klasyczna', instagram_search:'wyszukiwarka IG', instagram_standard:'standard IG', instagram_explore_grid_home:'Eksploruj (siatka)', threads_feed:'kanał Threads', rewarded_video:'wideo z nagrodą', facebook_reels_overlay:'nakładka Reels', messenger_stories:'relacje Messenger', instream_video:'wideo w strumieniu', facebook_profile_feed:'profil', facebook_notification:'powiadomienia', messenger_inbox:'skrzynka Messenger'};
const cleanN = s => String(s || '').replace(/pole leady = null/gi, 'brak danych o leadach').replace(/\bnull\b/gi, 'brak danych');

/* ---------- wykresy SVG ---------- */
function lineChart(labels, series, o){
  o = o || {}; const W = 640, H = o.h || 200, pl = 46, pr = 14, pt = 16, pb = 26;
  const all = series.flatMap(s => s.vals).filter(v => v != null);
  if(!all.length) return '<div class="note">Brak danych do wykresu.</div>';
  const max = Math.max(...all) * 1.08 || 1, min = Math.min(0, ...all);
  const x = i => pl + (labels.length < 2 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (labels.length - 1));
  const y = v => pt + (1 - (v - min) / (max - min)) * (H - pt - pb);
  const ticks = [0, .25, .5, .75, 1].map(t => min + (max - min) * t);
  const step = Math.ceil(labels.length / 12);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;overflow:visible">
    ${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${o.fmt ? o.fmt(t) : num(t)}</text>`).join('')}
    ${labels.map((l, i) => i % step === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>` : '').join('')}
    ${series.map(s => { const pts = s.vals.map((v, i) => v == null ? null : [x(i), y(v)]); const d = pts.filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      return `<path class="mk3-ls" d="${d}" fill="none" stroke="${s.color}" stroke-linejoin="round"/>${pts.map((p, i) => p ? `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${s.color}" class="mk3-pt" pointer-events="none"/>` : '').join('')}`; }).join('')}
    ${labels.map((l, i) => { const cw = (W - pl - pr) / Math.max(1, labels.length - 1); return `<rect x="${(x(i) - cw / 2).toFixed(1)}" y="${pt}" width="${cw.toFixed(1)}" height="${H - pt - pb}" fill="transparent"${NFPTip.attr({h: (o.heads && o.heads[i]) || l, rows: series.map(s => ({c: s.color, l: s.name, v: s.vals[i] == null ? '–' : (s.fmt ? s.fmt(s.vals[i]) : String(s.vals[i]))})), g: {x: +x(i).toFixed(1), y1: pt, y2: H - pb, d: series.filter(s => s.vals[i] != null).map(s => [+y(s.vals[i]).toFixed(1), s.color])}})}/>`; }).join('')}
  </svg><div class="legend" style="margin:4px 0 0">${series.map(s => `<span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
}
function barC(labels, vals, o){
  o = o || {}; const n = labels.length, many = n > 14, step = Math.ceil(n / 12), max = Math.max(1, ...vals.map(v => v || 0)), col = o.color || 'var(--or)', H = o.h || 170;
  return `<div class="bars" style="height:${H}px">${vals.map((v, i) => `<div class="b"${NFPTip.attr(o.tip ? o.tip(i) : {h: (o.heads && o.heads[i]) || labels[i], rows: [{c: (o.cols && o.cols[i]) || col, l: o.name || '', v: o.fmt ? o.fmt(v) : String(v)}]})}><em>${v && !many ? esc(o.fmt ? o.fmt(v) : v) : ''}</em><i${(o.cols && o.cols[i]) || col !== 'var(--or)' ? '' : ' class="mk3-or"'} style="height:${((v || 0) / max) * (H - 40)}px;${(o.cols && o.cols[i]) || col !== 'var(--or)' ? 'background-color:' + ((o.cols && o.cols[i]) || col) + ';' : ''}width:${many ? '80%' : '70%'}"></i></div>`).join('')}</div><div class="xl">${labels.map((l, i) => `<span>${i % step === 0 ? esc(l) : ''}</span>`).join('')}</div>`;
}
function hbars(rows, o){ /* rows: [label, value, sub] */
  o = o || {}; const max = Math.max(1, ...rows.map(r => r[1] || 0));
  return rows.map(r => `<div${NFPTip.attr({h: r[0], rows: [{c: o.color || 'var(--or)', l: o.name || 'Wartość', v: o.fmt ? o.fmt(r[1]) : num(r[1])}].concat(r[2] ? [{l: o.subl || 'Udział', v: r[2]}] : [])})} style="display:flex;align-items:center;gap:10px;margin:6px 0"><div style="width:${o.lw || 190}px;font-size:var(--fs-sm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" >${esc(r[0])}</div><div style="flex:1;background:var(--field);border-radius:var(--r-pill);height:8px;overflow:hidden"><div style="width:${(r[1] || 0) / max * 100}%;height:100%;border-radius:var(--r-pill);background:${o.color || 'linear-gradient(90deg,#ffb066,var(--or))'}"></div></div><div style="min-width:120px;text-align:right;font-size:var(--fs-sm)"><b>${esc(o.fmt ? o.fmt(r[1]) : num(r[1]))}</b> <span class="note">${esc(r[2] || '')}</span></div></div>`).join('');
}
function heat(rl, cl, mat, o){
  o = o || {}; const flat = mat.flat().filter(v => v != null && !isNaN(v)); if(!flat.length) return '<div class="note">Brak danych.</div>';
  const mx = Math.max(...flat), mn = Math.min(...flat), low = o.low;
  const col = v => { if(v == null) return ''; const t = mx === mn ? .5 : (v - mn) / (mx - mn); if(low){ const g = t < .5, a = Math.round(10 + Math.abs(t - .5) * 2 * 42); return `background:color-mix(in srgb,var(${g ? '--ok' : '--bad'}) ${a}%,transparent)`; } return `background:rgba(255,122,0,${(.12 + t * .63).toFixed(3)})`; };
  return `<div style="overflow:auto"><table class="mk3-heat" style="font-size:var(--fs-sm)"><tr><th></th>${cl.map(c => `<th style="text-align:center">${esc(c)}</th>`).join('')}</tr>${rl.map((r, i) => `<tr><td style="white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis"${NFPTip.attr({h: r})}>${esc(r)}</td>${mat[i].map((v, j) => `<td${v == null ? '' : NFPTip.attr({h: r + ' · ' + ((o.chead && o.chead[j]) || cl[j]), rows: [{c: 'var(--or)', l: o.name || 'Wartość', v: o.fmt ? o.fmt(v) : num(v)}]})} style="text-align:center;${col(v)}">${v == null ? '' : esc(o.fmt ? o.fmt(v) : num(v))}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
function bubble(pts, o){
  o = o || {}; const W = 640, H = 320, pl = 56, pb = 34, pt = 14, pr = 20;
  if(!pts.length) return '<div class="note">Brak danych.</div>';
  const mx = Math.max(...pts.map(p => p.x)) * 1.1 || 1, my = Math.max(...pts.map(p => p.y)) * 1.15 || 1, mr = Math.max(...pts.map(p => p.r)) || 1;
  const X = v => pl + v / mx * (W - pl - pr), Y = v => H - pb - v / my * (H - pb - pt);
  const mdx = o.refx, mdy = o.refy;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
   <line x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}" stroke="var(--line)"/><line x1="${pl}" x2="${pl}" y1="${pt}" y2="${H - pb}" stroke="var(--line)"/>
   ${mdx != null ? `<line x1="${X(mdx)}" x2="${X(mdx)}" y1="${pt}" y2="${H - pb}" stroke="var(--mut)" stroke-dasharray="4 4"/>` : ''}${mdy != null ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(mdy)}" y2="${Y(mdy)}" stroke="var(--mut)" stroke-dasharray="4 4"/>` : ''}
   <text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mut)">${esc(o.xl)}</text><text x="12" y="${H / 2}" font-size="11" fill="var(--mut)" transform="rotate(-90 12 ${H / 2})" text-anchor="middle">${esc(o.yl)}</text>
   ${pts.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${6 + Math.sqrt(p.r / mr) * 18}" fill="${p.c || 'var(--or)'}" fill-opacity=".55" stroke="${p.c || 'var(--or)'}" tabindex="0"${NFPTip.attr({h: p.l, rows: p.rows || [{l: '', v: p.t}]})}/>`).join('')}</svg>`;
}
function funnel(steps){
  const max = Math.max(1, steps[0][1]);
  return steps.map((s, i) => { const prev = i ? (s[2] != null ? s[2] : steps[i - 1][1]) : null, r = prev && s[1] != null ? s[1] / prev * 100 : null;
    return `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:var(--fs-base)"><b>${esc(s[0])}</b><span>${num(s[1])}${r != null ? ` <span class="pill ${r > 20 ? 'up' : r > 3 ? 'wa' : 'dn'}">${dec(r, r < 10 ? 2 : 1)}% z poprzedniego</span>` : ''}</span></div><div style="background:var(--field);border-radius:var(--r-pill);height:14px"><div style="width:${Math.max(1.5, (s[1] || 0) / max * 100)}%;height:100%;border-radius:var(--r-pill);background:linear-gradient(90deg,var(--or),#ffb066)"></div></div></div>`; }).join('');
}
function csvBtn(name, head, rows){
  const id = 'csv' + Math.random().toString(36).slice(2, 7); (window.__csv = window.__csv || {})[id] = {name, head, rows};
  return `<button class="btn" data-csv="${id}" style="padding:4px 12px;font-size:var(--fs-sm)">⭳ CSV</button>`;
}
function quality(k, v, ref){ if(v == null || ref == null) return ''; const good = LOWGOOD[k] ? v <= ref : v >= ref; return good ? 'up' : 'dn'; }
/* ---------- warstwa danych dziennych i zakres dat ---------- */
let __mc = null;
function mdata(){
  const sig = [D.meta_dp && D.meta_dp.pobrano, D.meta_dc && D.meta_dc.pobrano, D.meta_da && D.meta_da.pobrano, D.meta_long && D.meta_long.pobrano, D.meta_daily.pobrano].join('|');
  if(__mc && __mc.sig === sig) return __mc;
  const expand = o => ((o && o.wiersze) || []).map(r => { const x = {}; (o.kolumny || []).forEach((c, i) => x[c] = r[i]); return x; });
  const dp = expand(D.meta_dp).map(r => Object.assign(r, {src:metaPlat(r.platforma)})), dc = expand(D.meta_dc), da = expand(D.meta_da);
  const acc = {};
  const add = (r) => { const o = acc[r.d] = acc[r.d] || {d:r.d, wydatki:0, wyswietlenia:0, klikniecia:0, leady:null, lpv:0, zasieg:0, wydL:0, lpvL:0}; o.wydatki += r.wydatki || 0; o.wyswietlenia += r.wyswietlenia || 0; o.klikniecia += r.klikniecia || 0; o.lpv += r.lpv || 0; o.zasieg += r.zasieg || 0; if(r.leady != null) o.leady = (o.leady || 0) + r.leady; if(mkMeas(r)){ o.wydL += r.wydatki || 0; o.lpvL += r.lpv || 0; } };
  const base = dp.length ? dp : (((D.meta_long || {}).dni || []).length ? D.meta_long.dni : D.meta_daily.dni);
  base.forEach(add);
  const days = Object.keys(acc).sort();
  const daFirst = da.length ? da.map(r => r.d).sort()[0] : null;
  __mc = {sig, dp, dc, da, acc, days, first:days[0] || null, last:days[days.length - 1] || null, dcN:(D.meta_dc && D.meta_dc.kampanie) || {}, daFirst, hasDaily:dp.length > 0};
  return __mc;
}
function presetRange(p){
  const M = mdata(), t = TODAY(), last = M.last || t, first = M.first || t;
  if(p === 'dzis') return [t, t];
  if(p === 'wczoraj'){ const y = addDays(t, -1); return [y, y]; }
  if(p === '7d') return [addDays(t, -6), t];
  if(p === '30d') return [addDays(t, -29), t];
  if(p === 'mies') return [t.slice(0, 8) + '01', t];
  if(p === 'pmies'){ const d = toD(t.slice(0, 8) + '01'); d.setDate(0); const e = iso(d); return [e.slice(0, 8) + '01', e]; }
  if(p === 'rok') return [t.slice(0, 4) + '-01-01', t];
  if(p === 'akt30') return [addDays(last, -29), last];
  if(p === 'ost') return [last, last];
  if(p === 'all') return [first, last];
  return [S.mk.od || first, S.mk.to || last];
}
const okDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && x >= '2000-01-01' && x <= '2100-12-31' && !isNaN(toD(x));
function rng(){ let [od, to] = presetRange(S.mk.preset); if(!okDate(od) || !okDate(to)){ const a = presetRange('all'); od = a[0]; to = a[1]; } if(od > to){ const x = od; od = to; to = x; } return {od, to, n:dBetween(od, to) + 1}; }
const accIn = (od, to) => { const M = mdata(); return M.days.filter(d => d >= od && d <= to).map(d => M.acc[d]); };
function weekKey(d){ return addDays(d, -wdIdx(d)); }
function monthRows(rows){
  const g = {}; rows.forEach(r => (g[r.d.slice(0, 7)] = g[r.d.slice(0, 7)] || []).push(r));
  return Object.keys(g).sort().map(m => Object.assign({m}, agg(g[m])));
}
function series(od, to){
  const n = dBetween(od, to) + 1, M = mdata(), out = [];
  if(n <= 62){ for(let i = 0; i < n; i++){ const d = addDays(od, i), r = M.acc[d]; out.push(Object.assign({key:d, label:ul(d)}, r ? agg([r]) : agg([]))); } return {g:'dzień', rows:out}; }
  const rows = accIn(od, to), g = {}, byWeek = n <= 400;
  rows.forEach(r => { const k = byWeek ? weekKey(r.d) : r.d.slice(0, 7); (g[k] = g[k] || []).push(r); });
  Object.keys(g).sort().forEach(k => out.push(Object.assign({key:k, label:byWeek ? ul(k) : mshort(k)}, agg(g[k]))));
  return {g:byWeek ? 'tydzień' : 'miesiąc', rows:out};
}
function filtered(){
  const R = rng(), rows = accIn(R.od, R.to), mr = monthRows(rows);
  return {R, rows, mr, ms:mr.map(r => r.m), tot:agg(rows)};
}
const campName = id => { const M = mdata(); return M.dcN[id] || ((D.meta_campaigns.kampanie.find(c => c.id === id) || {}).nazwa) || id; };
function campaignAgg(od, to){
  const M = mdata(), R = rng(); od = od || R.od; to = to || R.to;
  if(M.dc.length){ const g = {}; M.dc.forEach(r => { if(r.d >= od && r.d <= to) (g[r.kampania_id] = g[r.kampania_id] || []).push(r); });
    return Object.entries(g).map(([id, a]) => Object.assign({id, nazwa:campName(id)}, agg(a))); }
  if(!(M.first && od <= M.first && to >= M.last)) return [];
  return D.meta_campaigns.kampanie.map(c => Object.assign({id:c.id, nazwa:c.nazwa, status:c.status}, der({wydatki:c.wydatki, wyswietlenia:c.wyswietlenia, klikniecia:c.klikniecia, leady:c.leady, lpv:c.lpv, zasieg:c.zasieg})));
}
const campStatus = n => { const c = D.meta_campaigns.kampanie.find(x => x.nazwa === n); return c ? c.status : ''; };
function campSeries(){
  const M = mdata(), R = rng(), byDay = R.n <= 31, g = {}, keys = new Set();
  M.dc.forEach(r => { if(r.d < R.od || r.d > R.to) return; const k = byDay ? r.d : r.d.slice(0, 7); keys.add(k); const nm = campName(r.kampania_id); ((g[nm] = g[nm] || {})[k] = g[nm][k] || []).push(r); });
  return {keys:Array.from(keys).sort(), g};
}
function adsIn(){
  const M = mdata(), R = rng(), A = D.meta_ads.reklamy || [], full = M.first && R.od <= M.first && R.to >= M.last;
  if(full || !M.da.length) return {full:true, ads:A.map(x => Object.assign({}, x, der(x))), note:M.da.length ? '' : 'Dane dzienne reklam jeszcze się pobierają, pokazuję sumy z całej historii.'};
  const info = {}; A.forEach(a => info[a.id] = a); const g = {};
  M.da.forEach(r => { if(r.d >= R.od && r.d <= R.to) (g[r.reklama_id] = g[r.reklama_id] || []).push(r); });
  const ads = Object.entries(g).map(([id, a]) => { const i = info[id] || {}; return Object.assign({id, nazwa:i.nazwa || id, kampania:i.kampania, kampania_id:i.kampania_id, zestaw:i.zestaw, zestaw_id:i.zestaw_id, status:i.status, utm:i.utm}, agg(a)); });
  return {full:false, ads, note:M.daFirst && R.od < M.daFirst ? 'Dane dzienne reklam są dostępne od ' + dfmt(M.daFirst) + ', wcześniejsze dni zakresu nie są ujęte.' : ''};
}
function srcStats(od, to){
  const demo = mkDemo();
  const M = mdata(), s = {}; SRC_KEYS.forEach(k => s[k] = {leady:0, piksel:0, wydatki:0, wyswietlenia:0, klikniecia:0, org:0});
  /* PIKSEL Meta = OSOBNY pomiar Mety. NA ŻYWO NIE dodajemy go do „leady” — to były te same leady co w CRM, więc sumowanie dawało podwójne liczenie („37”). W demo leady FB/IG pochodzą z danych reklam, więc tam piksel zasila leady. */
  M.dp.forEach(r => { if(r.d < od || r.d > to) return; const o = s[r.src]; o.piksel += r.leady || 0; if(demo) o.leady += r.leady || 0; o.wydatki += r.wydatki || 0; o.wyswietlenia += r.wyswietlenia || 0; o.klikniecia += r.klikniecia || 0; });
  if(!M.hasDaily) accIn(od, to).forEach(r => { const o = s.Inne; o.piksel += r.leady || 0; if(demo) o.leady += r.leady || 0; o.wydatki += r.wydatki || 0; o.wyswietlenia += r.wyswietlenia || 0; o.klikniecia += r.klikniecia || 0; });
  const L = leadsNoDemoAds().filter(l => l.data && l.data >= od && l.data <= to);
  L.forEach(l => { const k = notionSrc(l); s[k].org += 1; s[k].leady += 1; });  /* CRM = źródło prawdy dla liczby zgłoszeń */
  return {s, L};
}
const leadsOn = d => leads().filter(l => l.data === d);

/* ---------- style centrum (prefiks mk3-, wstrzykiwane jednokrotnie) ---------- */
(function mkStyle(){
  if(document.getElementById('mk3Css')) return;
  const el = document.createElement('style'); el.id = 'mk3Css';
  el.textContent = `.mk3-sent{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--card-pad);margin-bottom:var(--gap);box-shadow:var(--shadow)}
.mk3-sent p{font:var(--fw-semi) var(--fs-lg)/1.45 var(--font-sans);letter-spacing:var(--ls-title);margin:0}
.mk3-sent p b{color:var(--accent-text)}
.mk3-sent .mk3-sub{margin-top:var(--sp-2);font:var(--fw-regular) var(--fs-base)/1.45 var(--font-sans);color:var(--mut)}
.mk3-al{display:flex;flex-direction:column;gap:6px;margin-top:var(--sp-3)}
.mk3-al div{font:var(--fw-semi) var(--fs-base)/1.4 var(--font-sans);padding:8px 14px;border-radius:var(--r-md)}
.mk3-al .dn{background:var(--bad-bg);color:var(--bad)}
.mk3-al .wa{background:var(--warn-bg);color:var(--warn)}
.mk3-al .ok{background:var(--ok-bg);color:var(--ok)}
.mk3-rng{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--sp-3) var(--sp-4);margin-bottom:var(--gap);box-shadow:var(--shadow)}
.mk3-pr{display:inline-flex;gap:2px;flex-wrap:wrap;padding:3px;border-radius:var(--r-pill);background:var(--field)}
.mk3-pr button{border:0;background:transparent;color:var(--ink-2);border-radius:var(--r-pill);height:var(--h-ctl-sm);padding:0 var(--sp-4);font:var(--fw-medium) var(--fs-sm)/1 var(--font-sans);cursor:pointer}
.mk3-pr button:hover{background:var(--hover)}
.mk3-pr button.on{background:var(--seg-on-bg);color:var(--seg-on-ink);font-weight:var(--fw-semi)}
.mk3-dt{display:flex;gap:var(--sp-3);flex-wrap:wrap;align-items:center;margin-top:var(--sp-3)}
.mk3-dt label{font-size:var(--fs-sm);color:var(--mut)}
.mk3-dt input[type=date]{height:var(--h-ctl-sm);padding:0 var(--sp-3);border:1px solid var(--line);border-radius:var(--r-pill);background:var(--field);color:var(--ink);font:inherit;font-size:var(--fs-sm)}
.mk3-dt .mk3-ar{border:1px solid var(--line);background:var(--btn-bg);color:var(--ink);border-radius:var(--r-pill);width:32px;height:var(--h-ctl-sm);font-size:var(--fs-lg);cursor:pointer}
.mk3-dt .mk3-ar:hover{border-color:var(--line-strong)}
.mk3-cap{font-size:var(--fs-sm);color:var(--mut)}
.mk3-cap b{color:var(--ink)}
.mk3-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap);margin:0 0 var(--gap)}
.mk3-tiles.t2{grid-template-columns:repeat(6,minmax(0,1fr))}
.mk3-tile{text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);display:flex;flex-direction:column;gap:3px;min-width:0;font-family:inherit;color:var(--ink);box-shadow:var(--shadow);cursor:pointer;transition:border-color var(--dur-fast),box-shadow var(--dur-fast),transform var(--dur-fast)}
div.mk3-tile{cursor:default}
button.mk3-tile:hover{border-color:color-mix(in srgb,var(--or) 45%,var(--line));transform:translateY(-2px)}
.mk3-tile.on{border-color:var(--or);box-shadow:var(--focus),var(--shadow)}
.mk3-l{font:var(--fw-medium) var(--kpi-label-size) var(--font-sans);color:var(--mut)}
.mk3-v{font:var(--fw-semi) var(--kpi-size)/1.15 var(--font-sans);letter-spacing:-.02em;margin:3px 0 2px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.mk3-v small{font-size:.55em;font-weight:var(--fw-medium);color:var(--mut)}
.mk3-s{font:var(--fw-regular) var(--fs-sm)/1.4 var(--font-sans);color:var(--mut)}
.mk3-s b{color:var(--ink)}
.mk3-d{margin-top:auto;padding-top:var(--sp-2);font:var(--fw-semi) var(--fs-sm)/1.4 var(--font-sans)}
.mk3-d .nfpm-d{font-size:var(--fs-sm);font-weight:var(--fw-semi)}
.mk3-mut{color:var(--mut);font-weight:var(--fw-medium)}
.mk3-ref{display:inline-block;margin-top:2px;font:var(--fw-semi) var(--fs-xs) var(--font-sans);color:var(--ink);background:var(--or2);border-radius:var(--r-pill);padding:2px 10px}
.two>*{min-width:0}@media(max-width:700px){.two{grid-template-columns:minmax(0,1fr)!important}}
.mk3-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-lg);padding:var(--card-pad);margin-bottom:var(--gap);box-shadow:var(--shadow)}
.mk3-card>h3{font-size:var(--fs-md);font-weight:var(--fw-semi);margin:0 0 2px}
.mk3-leg{display:flex;gap:var(--sp-4);flex-wrap:wrap;font-size:var(--fs-sm);color:var(--mut);margin:var(--sp-2) 0}
.mk3-leg span{display:inline-flex;align-items:center;gap:var(--sp-2)}
.mk3-sw{display:inline-block;width:20px;height:0;border-top:var(--chart-stroke) solid var(--or);border-radius:var(--r-pill)}
.mk3-sw.d{border-top:1.5px dashed var(--mut)}
.mk3-hint{font-size:var(--fs-sm);color:var(--mut);margin-top:var(--sp-2)}
.mk3-tg{border:1px solid var(--line);background:var(--btn-bg);color:var(--ink);border-radius:var(--r-sm);width:24px;height:24px;font-size:var(--fs-sm);cursor:pointer;margin-right:6px;padding:0;line-height:1}
.mk3-tg:hover{border-color:var(--line-strong)}
tr.mk3-r2 td:first-child{padding-left:38px}
tr.mk3-r3 td:first-child{padding-left:66px}
tr.mk3-r1{font-weight:var(--fw-semi)}
tr.mk3-r2,tr.mk3-r3{font-weight:var(--fw-medium)}
tr.mk3-r2 td{background:var(--surface-2)}
tr.mk3-r3 td{background:var(--surface-2);font-size:var(--fs-sm)}
tr.mk3-sum td{font-weight:var(--fw-semi);border-bottom:1px solid var(--line-strong)}
.mk3-bar{display:flex;gap:var(--sp-2);flex-wrap:wrap;align-items:center}
.mk3-sm{border:1px solid var(--line);background:var(--btn-bg);color:var(--ink);border-radius:var(--r-pill);height:var(--h-ctl-sm);padding:0 var(--sp-3);font:var(--fw-medium) var(--fs-sm) var(--font-sans);cursor:pointer}
.mk3-sm:hover{border-color:var(--line-strong)}
.mk3-fun{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--gap);margin-top:var(--sp-3)}
.mk3-fs{background:var(--surface-2);border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad)}
.mk3-fs b{display:block;font:var(--fw-semi) 20px/1.15 var(--font-sans);margin:3px 0;font-variant-numeric:tabular-nums}
.mk3-fs small{display:block;font:var(--fw-medium) var(--fs-sm) var(--font-sans);color:var(--mut)}
html body .mk3-card table{font-size:var(--fs-base)}html body .mk3-card th{padding:9px var(--sp-2);font-size:var(--fs-xs)}html body .mk3-card td{padding:10px var(--sp-2)}
/* wykresy SVG */
.mk3-card svg text{font-size:var(--fs-xs);fill:var(--chart-axis)}
.mk3-card svg line:not([stroke-dasharray]){stroke:var(--chart-grid)}
.mk3-card svg .mk3-la{stroke-width:var(--chart-stroke);stroke-linejoin:round;stroke-linecap:round;filter:var(--chart-glow,none)}
.mk3-card svg .mk3-lp{stroke-width:1.5;stroke-linecap:round}
.mk3-card svg .mk3-ls{stroke-width:var(--chart-stroke);stroke-linecap:round}
.mk3-card svg .mk3-ar{fill:url(#nfpArea);stroke:none}
.mk3-card svg .mk3-pt{stroke:var(--surface);stroke-width:1.5}
.mk3-card .bars .b i{border-radius:6px 6px 2px 2px;max-width:var(--chart-bar-max);background-image:linear-gradient(180deg,rgba(255,255,255,.3),transparent 70%)}
.mk3-card .bars .b i.mk3-or{background:linear-gradient(180deg,#ffa24d,var(--or))}
/* mapy cieple: miękkie, zaokrąglone komórki, bez obrysów */
.mk3-card table.mk3-heat{border-collapse:separate;border-spacing:3px;width:100%}
.mk3-heat th,.mk3-heat td{border:0;border-radius:var(--r-sm);font-variant-numeric:tabular-nums;color:var(--ink)}
.mk3-heat td:first-child{background:none;border-radius:0}
.mk3-heat tr:hover td{background-color:transparent}
.mk3-cal{display:grid;gap:3px;font-size:var(--fs-xs);color:var(--chart-axis)}
.mk3-cal>div.c{width:16px;height:16px;border-radius:5px;background:var(--field)}
.mk3-cal>div.c[data-mkday]{cursor:pointer}
@media(max-width:1100px){.mk3-tiles.t2{grid-template-columns:repeat(3,minmax(0,1fr))}.mk3-fun{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.mk3-tiles,.mk3-tiles.t2{grid-template-columns:repeat(2,minmax(0,1fr))!important}.mk3-pr button{flex:1 1 44%}.mk3-fun{grid-template-columns:1fr}.mk3-sent{padding:var(--sp-4)}}
`;
  document.head.appendChild(el);
})();

/* ---------- pomocnicze: stan demo, napisy, skuteczność rozmów ---------- */
const mkDemo = () => !!(D && D.demo);
function metaOstrzezenie(){
  if(mkDemo()) return '';
  const st = D.meta_status || {}, pob = D.meta_daily.pobrano;
  const godzTemu = p => { const d = p ? new Date(p) : null; return d && !isNaN(d) ? (Date.now() - d.getTime()) / 3.6e6 : null; };
  if(st.ok === false){
    return '<div class="empty" style="margin:8px 0;border-left:3px solid #c0392b;background:#fdecea;color:#7b241c"><b>⚠ Meta Ads nie zsynchronizowała się.</b> Ostatni udany sync: ' + esc(ago(st.ostatni_sukces) || 'brak') + '. Liczby Meta mogą być nieaktualne' + (st.blad ? ' (' + esc(st.blad) + ')' : '') + '. Sprawdź token Meta.</div>';
  }
  const h = godzTemu(pob);
  if(h != null && h > 6){
    return '<div class="empty" style="margin:8px 0;border-left:3px solid #e67e22;background:#fef5e7;color:#7e5109"><b>⚠ Dane Meta sprzed ' + esc(ago(pob)) + '.</b> Jeśli to więcej niż kilka godzin, synchronizacja mogła przestać działać — sprawdź token Meta.</div>';
  }
  return '';
}
const mkStamp = () => mkDemo() ? '<span class="note">dane przykładowe (tryb demo)</span>' : '<span class="note">dane: Notion ' + esc(ago((D.notion.faktury || {}).pobrano || (D.notion.leady || {}).pobrano || (D.leady || {}).pobrano)) + ' · Meta ' + esc(ago(D.meta_daily.pobrano)) + '</span>';
const pf = v => v == null ? '–' : (v < 10 && v % 1 ? dec(v, 1) : String(Math.round(v)));
const strip = h => String(h).replace(/<[^>]+>/g, '');

/* sumy z tych samych źródeł co reszta panelu (fnSum z finanse.js), z bramką pustych źródeł poza demo */
function fnR(from, to){
  const S0 = window.NFPM && NFPM.series(); if(!S0 || S0.empty || from > to) return null;
  const c = fnSum(S0, from, to); if(!c.any) return null;
  const s = c.s, t = {zak:s.zakontraktowane, wpl:s.wplacone, lz:Math.round(s.leady), umow:Math.round(s.zapisy), odb:Math.round(s.rozmowy), kl:Math.round(s.klienci)};
  if(!S0.demo){
    const L = leads().length > 0, sz = R('szanse').length > 0, fk = fInv().length > 0;
    if(!sz) t.zak = null; if(!fk) t.wpl = null; if(!L || !hasCallData()){ t.umow = null; t.odb = null; } if(!(sz || L)) t.kl = null;
  }
  return t;
}
/* skuteczność rozmów = nowi klienci / odbyte rozmowy; procent dopiero od progu prób (jak NFPM.conv) */
function convObj(kl, odb){
  if(kl == null || odb == null) return null;
  const min = NFPM.minTrials(), ok = odb > 0, small = ok && odb < min, pct = odb > 0 ? kl / odb * 100 : null;
  let main, sub, ref = null;
  if(ok){ main = pf(pct) + '%'; sub = 'nowi klienci z odbytych rozmów' + (small ? ', mała próba' : ''); }
  else { main = '–'; sub = 'brak odbytych rozmów'; }
  return {main, sub, ok, small, pct, num: kl, den: odb, ref, min};
}
/* komórka tabeli: procent, liczebność próby w podpowiedzi, szary dopisek przy małej próbie */
function convCell(k, o){
  if(k == null || o == null || o <= 0) return '<span class="mk3-mut">–</span>';
  const min = NFPM.minTrials(), tip = k + ' ' + plu(k, 'klient', 'klientów', 'klientów') + ' z ' + o + ' ' + plu(o, 'rozmowy', 'rozmów', 'rozmów');
  return `<b title="${tip}">${pf(k / o * 100)}%</b>` + (o < min ? ' <span class="note" style="font-size:var(--fs-xs);color:var(--mut)">mała próba</span>' : '');
}
const cc = (a, b) => (a == null ? '–' : num(a));

/* kohorty z Notion: zgłoszenia, rozmowy umówione/odbyte, nowi klienci, przypisane do źródła, kampanii i reklamy (UTM) */
let __co = null;
function cohort(){
  const key = [leads().length, R('szanse').length, D && D.demo ? D.demo.N : 0, (D.notion.leady || {}).pobrano, TODAY()].join('|');
  if(__co && __co.key === key) return __co;
  const L = leads(), t = TODAY(), camps = (D.meta_campaigns.kampanie || []);
  const aktywne = camps.filter(c => c.wydatki > 0);
  const solo = aktywne.length === 1 ? aktywne[0].id : (camps.length === 1 ? camps[0].id : null); /* wszystko z reklam: przy JEDNEJ kampanii lead bez UTM należy do niej */
  const srcOf = z => { const c = srcCanon(z); return c === 'Formularz www' ? 'Strona WWW' : (c === 'Facebook' || c === 'Instagram') ? c : 'Inne'; };
  const cOf = u => { if(u){ const c = camps.find(c => u === c.nazwa || (c.utm && (u === c.utm || u.indexOf(c.utm + '_') === 0)) || (c.nazwa && u.indexOf(c.nazwa) === 0)); if(c) return c.id; } return solo; }; /* dopasowanie po nazwie kampanii (kampanie Meta nie mają pola utm); bez dopasowania -> jedyna kampania */
  const ev = {u:[], o:[], k:[]}, mk = (l, d) => ({d, src:srcOf(l.zrodlo), c:cOf(l.utm), a:l.reklama || null}); /* klucz 'a' = nazwa reklamy z UTM (utm_content={{ad.name}}), żeby łączyć z nazwą reklamy z Mety */
  L.forEach(l => { if(l.rozmowa){ ev.u.push(mk(l, l.rozmowa)); if(l.rozmowa <= t && l.rozmowaOdbyta !== false) ev.o.push(mk(l, l.rozmowa)); } }); /* odbyte = rozmowa z przeszłości, która FAKTYCZNIE się odbyła (nie „nie przyszedł”) */
  const won = R('szanse').filter(r => r['Etap'] === 'Wygrana');
  if(won.length){
    const byF = {}, byK = {}; L.forEach(l => { const f = String(l.firma || '').trim(); if(f) (byF[f] = byF[f] || []).push(l); const k = _kidOf(l.url); if(k) byK[k] = l; });
    won.forEach(r => { const d = d10(r['Data zamknięcia'] || r['Data wygranej'] || r['Data następnego kroku'] || r['Utworzono']); if(!d) return;
      const f = String(r['Nazwa'] || '').split(' · ')[0].trim(), sr = srcOf(r['Źródło']), cand = byF[f] || [];
      /* 2026-12-09: najpierw ten sam kontakt z CRM (numer kontaktu), dopiero potem stare dopasowanie po nazwie firmy (CRM nie ma pola firma, więc sprzedaże nie trafiały do kampanii ani reklam) */
      const pick = byK[_kidOf(r.url)] || cand.find(l => srcOf(l.zrodlo) === sr && /Skonwertowany/.test(l.status || '')) || cand.find(l => /Skonwertowany/.test(l.status || '')) || cand[0];
      ev.k.push({d, src:sr, c:pick ? cOf(pick.utm) : null, a:pick ? pick.reklama || null : null}); });
  } else L.forEach(l => { if(/Skonwertowany/.test(l.status || '') && l.data) ev.k.push(mk(l, l.data)); });
  __co = {key, ev, hasUtm:camps.length > 0, hasLeads:L.length > 0, hasCalls:hasCallData() && L.length > 0};
  return __co;
}
/* zdarzenia w zakresie, zgrupowane po kluczu (źródło / kampania / reklama): {u, o, k} */
function evBy(od, to, field){
  const co = cohort(), out = {};
  [['u', co.ev.u], ['o', co.ev.o], ['k', co.ev.k]].forEach(([n, arr]) => arr.forEach(e => { if(e.d < od || e.d > to) return; const k = e[field]; if(k == null) return; (out[k] = out[k] || {u:0, o:0, k:0})[n] += 1; }));
  /* dane przykładowe: karty leadów mają mniej rozmów niż model dzienny, więc skaluję podział do sum modelu (jak w Dashboardzie sprzedaży), żeby Marketing i Sprzedaż pokazywały te same liczby */
  if(D && D.demo && window.NFPM){
    let tot = null; try { tot = NFPM.totalsRange(od, to); } catch(e){}
    if(tot && tot.any){
      const MAPE = {u: 'umowione', o: 'odbyte', k: 'klienci'};
      ['u', 'o', 'k'].forEach(n => {
        const all = [co.ev[n === 'u' ? 'u' : n === 'o' ? 'o' : 'k']].reduce((a, arr) => a + arr.filter(e => e.d >= od && e.d <= to).length, 0), tgt = tot[MAPE[n]];
        if(tgt == null || !all) return;
        const ks = Object.keys(out), raw = ks.map(k => ({k, v: out[k][n] * tgt / all})); raw.forEach(r => { r.f = Math.floor(r.v); });
        if(field === 'src'){ let rest = Math.round(tgt) - raw.reduce((a, r) => a + r.f, 0); raw.slice().sort((a, b) => (b.v - b.f) - (a.v - a.f)).forEach(r => { if(rest > 0){ r.f++; rest--; } }); }
        else raw.forEach(r => { r.f = Math.round(r.v); });
        raw.forEach(r => { out[r.k][n] = r.f; });
      });
    }
  }
  return out;
}

/* ---------- Dashboard reklam: lejek + ROAS „gdzie są leady" (wzór Pawła) ---------- */
/* kubełki statusu leada po etapie CRM -> kolory paska „gdzie są leady" */
const LEAD_BUCKETS = [
  ['sprzedaz', 'sprzedaż', '#1baf7a', e => e === 'wygrany'],
  ['umowione', 'umówione', '#2a78d6', e => e === 'follow_up'],
  ['setter', 'u settera', '#9aa0a6', e => e === 'zadeklarowal' || e === 'setter_kontakt'],
  ['nowe', 'nowe', '#eda100', e => e === 'nowe'],
  ['nieodeb', 'nie odebrał', '#c9bfb2', e => e === 'nie_dodzwonil'],
  ['odpadl', 'odpadł', '#d1495b', e => e === 'odpadl' || e === 'przegrany']
];
function bucketLeadow(L){ const c = {}; LEAD_BUCKETS.forEach(b => c[b[0]] = 0); L.forEach(l => { const b = LEAD_BUCKETS.find(b => b[3](l.etap)); if(b) c[b[0]]++; }); return c; }
function statusBar(c){ const seg = LEAD_BUCKETS.filter(b => c[b[0]] > 0).map(b => `<i style="flex:${c[b[0]]};background:${b[2]}" title="${b[1]}: ${c[b[0]]}"></i>`).join(''); return `<div style="display:flex;height:16px;border-radius:5px;overflow:hidden;border:1px solid var(--line);min-width:110px">${seg || '<i style="flex:1;background:var(--field)"></i>'}</div>`; }
function statusLegenda(c){ return `<div style="display:flex;flex-wrap:wrap;gap:12px;margin:8px 0 12px;font-size:12px;color:var(--mut)">${LEAD_BUCKETS.map(b => `<span style="display:flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:2px;background:${b[2]};display:inline-block"></i>${b[1]} ${c[b[0]]}</span>`).join('')}</div>`; }
/* przychód per lead po kontakt_id z url leada; revKontakt() i _kidOf() są z app.js */
function leadRev(l){ try { const r = revKontakt()[_kidOf(l.url)]; return r || null; } catch(e){ return null; } }
/* agregat per reklama (z CRM): zgłoszenia, umówione, odbyte, klienci, zakontraktowane, wpłacone */
function reklamaCrm(R0){
  const Lr = leads().filter(l => l.data && l.data >= R0.od && l.data <= R0.to), g = {};
  const eA = evBy(R0.od, R0.to, 'a');
  const G = a => g[a] || (g[a] = {zg:0, kl:0, netto:0, wpl:0});
  Lr.forEach(l => { if(l.reklama) G(l.reklama).zg++; });
  /* 2026-12-09: klient i sprzedaż liczą się w DNIU SPRZEDAŻY, wpłata w DNIU WPŁATY, niezależnie od tego, kiedy wpadł lead
     (lead z listopada, który kupił w grudniu, jest klientem grudnia swojej reklamy). Lead ↔ sprzedaż po numerze kontaktu z CRM. */
  const byK = {}; leads().forEach(l => { const k = _kidOf(l.url); if(k && l.reklama) byK[k] = l.reklama; });
  R('szanse').filter(r => r['Etap'] === 'Wygrana').forEach(r => { const d = d10(r['Data zamknięcia'] || r['Data wygranej'] || r['Utworzono']); if(!d || d < R0.od || d > R0.to) return;
    const a = byK[_kidOf(r.url)]; if(!a) return; const o = G(a); o.kl++; o.netto += fnVatSz(nn(r['Wartość PLN']) ?? nn(r['Wartość netto']) ?? 0); });
  fInv().forEach(r => { const paid = nn(r['Kwota zapłacona']), d = d10(r['Data zapłaty']); if(!paid || !d || d < R0.od || d > R0.to) return;
    const a = byK[_kidOf((r['Firma'] || [])[0])]; if(!a) return; G(a).wpl += fnVatNet(paid / (1 + VAT_RATE)); });
  Object.keys(g).forEach(a => { const e = eA[a] || {u:0, o:0, k:0}; g[a].um = e.u; g[a].od = e.o; });
  return g;
}
function dashReklam(){
  const R0 = rng(), fr = fnR(R0.od, R0.to), C = campaignAgg().filter(c => c.wydatki > 0);
  if(!fr) return '';
  const Lr = leads().filter(l => l.data && l.data >= R0.od && l.data <= R0.to);
  const wyd = sum(C, c => c.wydatki), reklamN = (D.meta_ads && D.meta_ads.reklamy ? D.meta_ads.reklamy.filter(a => a.wydatki > 0).length : 0);
  const roas = wyd ? fr.zak / wyd : null, roasW = wyd ? fr.wpl / wyd : null, cplZ = wyd && fr.lz ? wyd / fr.lz : null;
  const kafle = NFPTile.grid([
    NFPTile.html({label: 'Aktywne kampanie', val: num(C.length), sub: reklamN + ' ' + plu(reklamN, 'reklama', 'reklamy', 'reklam'), cmp: false, cmpNote: 'Kampanie z wydatkami w zakresie.'}),
    NFPTile.html({label: 'Leady', val: fr.lz == null ? '–' : num(fr.lz), sub: cplZ != null ? 'CPL ' + zl(cplZ) + ' · wybrany zakres' : 'wybrany zakres', cmp: false, cmpNote: 'Zgłoszenia z CRM w wybranym zakresie dat (jak reszta kafli).'}),
    NFPTile.html({label: 'Umówione', val: fr.umow == null ? '–' : num(fr.umow), sub: fr.umow != null && fr.lz ? pf(fr.umow / fr.lz * 100) + '% leadów' : '', cmp: false, cmpNote: 'Rozmowy umówione w zakresie.'}),
    NFPTile.html({label: 'ROAS', val: roas == null ? '–' : dec(roas, 2), sub: roas == null ? 'brak wydatków' : num(fr.kl) + ' ' + plu(fr.kl, 'sprzedaż', 'sprzedaże', 'sprzedaży') + ', ' + zl(fr.zak) + ' z ' + zl(wyd), cmp: false, cmpNote: 'Zakontraktowane / wydatki. ROAS z wpłat: ' + (roasW == null ? '–' : dec(roasW, 2)) + '.'})
  ], 'nt-4 nt-fix');
  /* karta kampanii (przy jednej kampanii wszystkie leady do niej; lejek = CRM) */
  const buck = bucketLeadow(Lr);
  const camp = C.length ? C.slice().sort((a, b) => b.wydatki - a.wydatki)[0] : null;
  const cpl = fr.lz ? wyd / fr.lz : null;
  const campCard = `<div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>${camp ? esc(camp.nazwa) : 'Kampania'}</h3><span class="pill up">aktywna</span></div>
    <div class="sub">Meta · wydatki ${zl(wyd)} · Leady ${num(fr.lz)} · umówione ${fr.umow == null ? '–' : num(fr.umow)} · odbyte ${fr.odb == null ? '–' : num(fr.odb)} · sprzedaże ${num(fr.kl)} · CPL ${cpl == null ? '–' : zl(cpl)} · ROAS ${roas == null ? '–' : dec(roas, 2)}. Kwoty ${vatNetto() ? 'netto' : 'brutto'}.</div>
    ${statusLegenda(buck)}${statusBar(buck)}
    <div class="mk3-fun" style="margin-top:14px">${[['Zgłoszenia', fr.lz, ''], ['Rozmowy umówione', fr.umow, fr.lz && fr.umow != null ? pf(fr.umow / fr.lz * 100) + '% zgłoszeń' : ''], ['Rozmowy odbyte', fr.odb, fr.umow && fr.odb != null ? pf(fr.odb / fr.umow * 100) + '% umówionych' : ''], ['Sprzedaże', fr.kl, fr.odb && fr.kl != null ? pf(fr.kl / fr.odb * 100) + '% odbytych' : ''], ['Zakontraktowane', fr.zak, 'wpłacone ' + zl(fr.wpl)]].map(s => `<div class="mk3-fs"><small>${esc(s[0])}</small><b>${s[1] == null ? '–' : (s[0] === 'Zakontraktowane' ? zl(s[1]) : num(s[1]))}</b><small>${esc(s[2])}</small></div>`).join('')}</div></div>`;
  return `${kafle}${campCard}`;
}

/* ---------- Wiek i płeć per reklama (z Meta Ads, breakdowns age×gender) ---------- */
const PLEC_PL = {male: 'Mężczyźni', female: 'Kobiety', unknown: 'Nieznana'};
/* treść rozwinięcia reklamy: lejek wg PŁCI i wg WIEKU (z CRM) + zgłoszenia wg wieku i płci (z Meta) */
const WIEK_ORD = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+', 'Nieznany'];
/* rozkłada leady CRM na przedziały wiekowe: znany wiek wprost, nieznany wg rozkładu wieku z Meta (largest remainder, sumy zgadzają się 1:1) */
function rozlozWiekowo(crmL, metaRows){
  const assign = {};
  crmL.filter(l => l.wiek).forEach(l => { (assign[l.wiek] = assign[l.wiek] || []).push(l); });
  const unknown = crmL.filter(l => !l.wiek);
  if(!unknown.length) return assign;
  const w = {}; (metaRows || []).forEach(r => { if(r.wiek) w[r.wiek] = (w[r.wiek] || 0) + (r.leady || 0); });
  const buckets = Object.keys(w).filter(k => w[k] > 0);
  if(!buckets.length){ (assign['Nieznany'] = assign['Nieznany'] || []).push(...unknown); return assign; }
  const total = buckets.reduce((s, k) => s + w[k], 0);
  const base = buckets.map(k => { const q = unknown.length * w[k] / total; return {k, n: Math.floor(q), rem: q - Math.floor(q)}; });
  let got = base.reduce((s, x) => s + x.n, 0);
  base.sort((x, y) => y.rem - x.rem);
  for(let i = 0; got < unknown.length; i++, got++){ base[i % base.length].n++; }
  let idx = 0; base.forEach(x => { for(let j = 0; j < x.n; j++){ (assign[x.k] = assign[x.k] || []).push(unknown[idx++]); } });
  return assign;
}
/* rozkłada leady CRM na komórki wiek×płeć: płeć z imienia, wiek wg rozkładu z Meta dla tej płci. Klucz 'Płeć||Wiek'. */
function rozlozWiekPlec(crmL, metaRows){
  const metaPlec = {'Mężczyźni': 'male', 'Kobiety': 'female'}, out = {};
  ['Mężczyźni', 'Kobiety'].forEach(pl => {
    const grupa = crmL.filter(l => (plecZImienia(l.nazwa) === 'Kobieta' ? 'Kobiety' : 'Mężczyźni') === pl);
    if(!grupa.length) return;
    const mrows = (metaRows || []).filter(r => r.plec === metaPlec[pl]);
    const assign = rozlozWiekowo(grupa, mrows);
    Object.keys(assign).forEach(wiek => { out[pl + '||' + wiek] = assign[wiek]; });
  });
  return out;
}
function demoTresc(a, R0){
  const dd = (D.meta_ad_demo && D.meta_ad_demo.reklamy) || {};
  const rev = (() => { try { return revKontakt(); } catch(e){ return {}; } })(), t = TODAY();
  const crmL = leads().filter(l => l.reklama === a.nazwa && l.data && l.data >= R0.od && l.data <= R0.to);
  const mk = () => ({zg: 0, um: 0, od: 0, kl: 0, netto: 0});
  // klient i kwota liczone RAZ na kontakt (ten sam kontakt bywa na kilku leadach): przypięte do pierwszego leada tego kontaktu
  const kidFirst = {}; crmL.forEach(l => { const kid = _kidOf(l.url); if(kid && !(kid in kidFirst)) kidFirst[kid] = l; });
  const dodaj = (o, l) => { o.zg++; if(l.rozmowa){ o.um++; if(l.rozmowa <= t && l.rozmowaOdbyta !== false) o.od++; } const kid = _kidOf(l.url), rv = kid ? rev[kid] : null; if(rv && rv.klient && kidFirst[kid] === l){ o.kl++; o.netto += rv.netto; } };
  const gp = {'Mężczyźni': mk(), 'Kobiety': mk()};
  crmL.forEach(l => dodaj(gp[plecZImienia(l.nazwa) === 'Kobieta' ? 'Kobiety' : 'Mężczyźni'], l));
  const tab = (tytul, firstCol, grupy, order) => {
    const keys = (order || Object.keys(grupy)).filter(k => grupy[k] && grupy[k].zg);
    if(!keys.length) return '';
    const T = mk(); keys.forEach(k => ['zg', 'um', 'od', 'kl', 'netto'].forEach(f => T[f] += grupy[k][f]));
    const row = (lab, o, tot) => `<tr${tot ? ' style="border-top:2px solid var(--ink)"' : ''}><td>${tot ? '<b>' + lab + '</b>' : esc(lab)}</td><td>${tot ? '<b>' + num(o.zg) + '</b>' : num(o.zg)}</td><td>${num(o.um)}</td><td>${num(o.od)}</td><td>${o.kl ? '<b>' + num(o.kl) + '</b>' : '<span class="mk3-mut">0</span>'}</td><td>${o.netto ? '<b>' + zl(o.netto) + '</b>' : '<span class="mk3-mut">–</span>'}</td></tr>`;
    return `<div style="font-weight:700;margin:10px 0 6px">${esc(tytul)}</div><div style="overflow:auto"><table><tr><th>${esc(firstCol)}</th><th>Zgłoszenia</th><th>Umówione</th><th>Odbyte</th><th>Klienci</th><th>Zakontraktowane</th></tr>${keys.map(k => row(k, grupy[k])).join('')}${row('Razem', T, true)}</table></div>`;
  };
  if(!crmL.length) return `<div style="padding:6px 2px 10px"><p class="note">Brak przypisanych leadów z CRM dla tej reklamy (jeszcze).</p></div>`;
  const cells = rozlozWiekPlec(crmL, (dd[a.id] || []));
  const cf = {}; Object.keys(cells).forEach(k => { cf[k] = mk(); cells[k].forEach(l => dodaj(cf[k], l)); });
  // „Lejek wg wieku" = suma komórek wiek×płeć, żeby obie tabele zgadzały się co do liczby w każdym przedziale (nie tylko w sumie)
  const gw = {}; Object.keys(cf).forEach(k => { const wiek = k.split('||')[1]; gw[wiek] = gw[wiek] || mk(); ['zg', 'um', 'od', 'kl', 'netto'].forEach(f => gw[wiek][f] += cf[k][f]); });
  const cKeys = Object.keys(cf).filter(k => cf[k].zg).sort((x, y) => {
    const [px, wx] = x.split('||'), [py, wy] = y.split('||'), wi = WIEK_ORD.indexOf(wx) - WIEK_ORD.indexOf(wy);
    return wi !== 0 ? wi : (px < py ? -1 : 1);
  });
  const Tc = mk(); cKeys.forEach(k => ['zg', 'um', 'od', 'kl', 'netto'].forEach(f => Tc[f] += cf[k][f]));
  const rowWP = (k, o, tot) => { const p = tot ? ['', ''] : k.split('||'); return `<tr${tot ? ' style="border-top:2px solid var(--ink)"' : ''}><td>${tot ? '<b>Razem</b>' : esc(p[1])}</td><td>${tot ? '' : esc(p[0])}</td><td>${tot ? '<b>' + num(o.zg) + '</b>' : num(o.zg)}</td><td>${num(o.um)}</td><td>${num(o.od)}</td><td>${o.kl ? '<b>' + num(o.kl) + '</b>' : '<span class="mk3-mut">0</span>'}</td><td>${o.netto ? '<b>' + zl(o.netto) + '</b>' : '<span class="mk3-mut">–</span>'}</td></tr>`; };
  const lejekWP = cKeys.length ? `<div style="font-weight:700;margin:10px 0 6px">Lejek wg wieku i płci</div><div style="overflow:auto"><table><tr><th>Wiek</th><th>Płeć</th><th>Zgłoszenia</th><th>Umówione</th><th>Odbyte</th><th>Klienci</th><th>Zakontraktowane</th></tr>${cKeys.map(k => rowWP(k, cf[k])).join('')}${rowWP(null, Tc, true)}</table></div>` : '';
  const brakWieku = crmL.every(l => !l.wiek);
  return `<div style="padding:6px 2px 10px">${tab('Lejek wg płci — z CRM', 'Płeć', gp, ['Mężczyźni', 'Kobiety'])}${tab('Lejek wg wieku', 'Wiek', gw, WIEK_ORD)}${lejekWP}${brakWieku ? '<p class="note">Wiek starych zgłoszeń rozłożony wg realnego rozkładu wieku z Meta Ads, osobno dla każdej płci. „Lejek wg wieku" to suma komórek wieku i płci, więc obie tabele i lejek główny zgadzają się co do liczby. Klient liczony raz na osobę. Nowe zgłoszenia wchodzą z dokładnym wiekiem z formularza.</p>' : ''}</div>`;
}

/* ---------- okresy: poprzedni, opis ---------- */
function prevR(R0){ const pT = addDays(R0.od, -1), pO = addDays(pT, -(R0.n - 1)); return {od:pO, to:pT, n:R0.n}; }
const lblR = r => r.n === 1 ? dfmt(r.od) : dfmt(r.od) + ' do ' + dfmt(r.to);
function whenTxt(){
  const p = S.mk.preset, R0 = rng();
  if(p === 'dzis') return 'Dziś'; if(p === 'wczoraj') return 'Wczoraj'; if(p === 'mies') return 'W tym miesiącu'; if(p === 'pmies') return 'W poprzednim miesiącu'; if(p === 'rok') return 'W tym roku'; if(p === '7d') return 'W ostatnich 7 dniach'; if(p === '30d') return 'W ostatnich 30 dniach'; if(p === 'all') return 'W całej historii konta';
  return R0.n === 1 ? 'Dnia ' + dfmt(R0.od) : 'W okresie ' + dfmt(R0.od) + ' do ' + dfmt(R0.to);
}

/* ---------- metryki wykresu ---------- */
const MET = {
  wydatki:{n:'Wydatki', f:zl, g:r => r.wydatki, neutral:true, money:true},
  leady:{n:'Zgłoszenia z reklam', f:num, g:r => r.leady},
  cpl:{n:'Koszt zgłoszenia', f:zl2, g:r => r.leady ? r.wydatki / r.leady : null, low:true, money:true},
  klienci:{n:'Nowi klienci', f:num, g:(r, x) => x ? x.kl : null},
  roas:{n:'Zwrot z reklam', f:v => dec(v, 2) + ' zł', g:(r, x) => x && x.zak != null && r.wydatki > 0 ? x.zak / r.wydatki : null},
  ctr:{n:'Klikalność', f:v => dec(v, 2) + '%', g:r => r.wyswietlenia ? r.klikniecia / r.wyswietlenia * 100 : null, pp:true},
  cpm:{n:'Koszt 1000 wyświetleń', f:zl2, g:r => r.wyswietlenia ? r.wydatki / r.wyswietlenia * 1000 : null, low:true, money:true},
  cpc:{n:'Koszt kliknięcia', f:zl2, g:r => r.klikniecia ? r.wydatki / r.klikniecia : null, low:true, money:true},
  zasieg:{n:'Zasięg (suma dni)', f:num, g:r => r.zasieg},
  lpv:{n:'Wejścia na stronę', f:num, g:r => r.lpv}
};
function bucketRange(row, g, R0){
  if(g === 'dzień') return [row.key, row.key];
  if(g === 'tydzień'){ const a = row.key < R0.od ? R0.od : row.key, e = addDays(row.key, 6); return [a, e > R0.to ? R0.to : e]; }
  const m = row.key, a = m + '-01', d = toD(a); d.setMonth(d.getMonth() + 1); d.setDate(0); const e = iso(d);
  return [a < R0.od ? R0.od : a, e > R0.to ? R0.to : e];
}
function metricVals(k, ser, R0, shift){
  const M0 = MET[k], needFn = k === 'klienci' || k === 'roas';
  return ser.rows.map(r => { let x = null; if(needFn){ const b = bucketRange(r, ser.g, R0); x = fnR(shift ? addDays(b[0], -shift) : b[0], shift ? addDays(b[1], -shift) : b[1]); } const v = M0.g(r, x); return v == null || !isFinite(v) ? null : v; });
}
/* nagłówek dymku dla kubełka serii: dzień, tydzień albo miesiąc (pełna data) */
const bktHead = (g, r, B) => { const b = bucketRange(r, g, B); return g === 'dzień' ? NFPTip.day(r.key) : g === 'tydzień' ? NFPTip.week(b[0], b[1]) : NFPTip.month(r.key); };
/* jeden wykres, jedna oś, linia ciągła = ten okres, przerywana = poprzedni okres */
function mkChart(labels, cur, prev, fmt, o){
  o = o || {};
  const W = 900, H = 270, pl = 62, pr = 16, pt = 14, pb = 30;
  const all = cur.concat(prev || []).filter(v => v != null && isFinite(v));
  if(!all.length) return '<div class="note">Brak danych do wykresu w tym zakresie.</div>';
  const max = Math.max(...all) * 1.1 || 1, n = labels.length, step = Math.ceil(n / 12);
  const x = i => pl + (n < 2 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), y = v => pt + (1 - v / max) * (H - pt - pb);
  const path = vals => { let d = '', pen = false; vals.forEach((v, i) => { if(v == null){ pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' '; pen = true; }); return d.trim(); };
  const ticks = [0, .25, .5, .75, 1].map(t => max * t);
  const dots = n <= 62;
  const area = (() => { const pts = cur.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean); if(pts.length < 2) return ''; return `<path d="M${pts[0][0].toFixed(1)} ${(H - pb)} ${pts.map(p => 'L' + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')} L${pts[pts.length - 1][0].toFixed(1)} ${(H - pb)} Z" class="mk3-ar" fill="var(--or)" fill-opacity=".28"/>`; })();
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;overflow:visible" role="img">
    ${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${pl - 8}" y="${y(t) + 4}" text-anchor="end">${esc(fmt(t))}</text>`).join('')}
    ${labels.map((l, i) => i % step === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>` : '').join('')}
    ${area}
    ${prev ? `<path class="mk3-lp" d="${path(prev)}" fill="none" stroke="var(--chart-line-3)" stroke-dasharray="5 5" stroke-linejoin="round" opacity=".85"/>` : ''}
    <path class="mk3-la" d="${path(cur)}" fill="none" stroke="var(--or)" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots ? cur.map((v, i) => v == null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${n > 40 ? 2 : 3}" fill="var(--or)" class="mk3-pt" pointer-events="none"/>`).join('') : ''}
    ${labels.map((l, i) => { const cw = n < 2 ? W - pl - pr : (W - pl - pr) / (n - 1), pv = prev ? prev[i] : null, dd = [], rows = [];
      rows.push({c: 'var(--or)', l: o.name || 'Wartość', v: cur[i] == null ? 'brak danych' : fmt(cur[i])}); if(cur[i] != null) dd.push([+y(cur[i]).toFixed(1), 'var(--or)']);
      if(pv != null){ rows.push(Object.assign({c: 'var(--mut)', l: 'Poprzedni okres' + (o.pheads && o.pheads[i] ? ', ' + o.pheads[i] : ''), v: fmt(pv), p: 1}, cur[i] != null ? NFPTip.diff(cur[i], pv, fmt, !o.low) : {})); dd.push([+y(pv).toFixed(1), 'var(--mut)']); }
      return `<rect x="${(x(i) - cw / 2).toFixed(1)}" y="${pt}" width="${cw.toFixed(1)}" height="${H - pt - pb}" fill="transparent"${NFPTip.attr({h: (o.heads && o.heads[i]) || l, rows, g: {x: +x(i).toFixed(1), y1: pt, y2: H - pb, d: dd}})}/>`; }).join('')}
  </svg>`;
}

/* ---------- pasek zakresu dat ---------- */
const PRESETS = [['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['7d', '7 dni'], ['30d', '30 dni'], ['mies', 'Ten miesiąc'], ['pmies', 'Poprzedni miesiąc'], ['rok', 'Ten rok'], ['akt30', 'Ostatnie 30 dni z danymi'], ['ost', 'Ostatni dzień z danymi'], ['all', 'Cała historia']];
function rangeBar(){
  const R0 = rng(), M = mdata(), tot = accIn(R0.od, R0.to), pr = S.mk.preset;
  return `<div class="mk3-rng"><div class="mk3-pr">${PRESETS.map(p => `<button class="${pr === p[0] ? 'on' : ''}" data-mkpreset="${p[0]}">${p[1]}</button>`).join('')}</div>
  <div class="mk3-dt"><button class="mk3-ar" data-mkshift="-1" title="Poprzedni okres" aria-label="Poprzedni okres">‹</button>
  <label>Od <input type="date" id="mkOd" value="${R0.od}" ${M.first ? 'min="' + M.first + '"' : ''}></label>
  <label>Do <input type="date" id="mkTo" value="${R0.to}"></label>
  <button class="mk3-ar" data-mkshift="1" title="Następny okres" aria-label="Następny okres"${R0.to >= TODAY() ? ' disabled style="opacity:.4;cursor:not-allowed"' : ''}>›</button>
  <span class="mk3-cap"><b>${R0.n === 1 ? 'Jeden dzień: ' + WD[wdIdx(R0.od)] + ' ' + dfmt(R0.od) : dfmt(R0.od) + ' do ' + dfmt(R0.to) + ' (' + R0.n + ' ' + plu(R0.n, 'dzień', 'dni', 'dni') + ')'}</b> · dni z wydatkami: ${tot.filter(r => r.wydatki > 0).length} · dane dzienne od ${M.first ? dfmt(M.first) : '–'} do ${M.last ? dfmt(M.last) : '–'}</span></div>
  <div class="mk3-hint">Ustaw to samo „Od” i „Do”, żeby analizować jeden dzień. Strzałki przesuwają zakres o jego długość.</div></div>`;
}
function emptyRange(){
  const M = mdata(), R0 = rng();
  return `<div class="empty" style="margin-bottom:12px"><b>W zakresie ${dfmt(R0.od)}${R0.n > 1 ? ' do ' + dfmt(R0.to) : ''} konto nie wydawało pieniędzy na reklamy.</b><br>Ostatni dzień z wydatkami: ${M.last ? `<a class="lnk" data-mkday="${M.last}">${dfmt(M.last)}</a>` : '–'}. Zgłoszenia organiczne ze strony WWW w tym zakresie nadal są liczone poniżej.</div>`;
}

/* ---------- panel jednego dnia ---------- */
function dayPanel(d){
  const M = mdata(), r = M.acc[d] ? agg([M.acc[d]]) : agg([]), st = srcStats(d, d), C = campaignAgg(d, d).filter(c => c.wydatki > 0).sort((a, b) => b.wydatki - a.wydatki);
  const info = {}; (D.meta_ads.reklamy || []).forEach(a => info[a.id] = a);
  const A = M.da.filter(x => x.d === d).map(x => Object.assign({nazwa:(info[x.reklama_id] || {}).nazwa || x.reklama_id, kampania:(info[x.reklama_id] || {}).kampania}, agg([x]))).sort((a, b) => b.wydatki - a.wydatki);
  const L = leadsOn(d), tl = sum(SRC_KEYS.map(k => st.s[k]), x => x.leady), fr = fnR(d, d), cv = fr ? convObj(fr.kl, fr.odb) : null;
  return `<div class="mk3-card" style="border-left:5px solid var(--or)"><h3>Dzień ${WD[wdIdx(d)]} ${dfmt(d)}</h3><div class="sub">Szczegóły jednego dnia: wydatki, źródła zgłoszeń, kampanie, reklamy i rozmowy.</div>
  <div class="tiles">${tile('Wydatki', zl(r.wydatki), '')}${tile('Zgłoszenia razem', num(tl), 'z CRM (źródło prawdy)')}${tile('Koszt zgłoszenia z reklam', fm('cpl', r.cpl), 'wg piksela Meta')}${tile('Klikalność', fm('ctr', r.ctr), num(r.klikniecia) + ' kliknięć')}${tile('Wyświetlenia', num(r.wyswietlenia), 'koszt 1000: ' + fm('cpm', r.cpm))}${tile('Wejścia na stronę', num(r.lpv), '')}${tile('Skuteczność rozmów', cv ? esc(cv.main) : '–', cv ? esc(cv.sub) : 'brak danych o rozmowach')}</div>
  <h3 style="margin-top:10px">Źródła zgłoszeń tego dnia</h3>${table([['Źródło', k => `<i class="dot" style="background:${SRC[k]}"></i>${esc(k)}`], ['Zgłoszenia', k => num(st.s[k].leady)], ['Wydatki', k => st.s[k].wydatki ? zl(st.s[k].wydatki) : '–']], SRC_KEYS)}
  <h3 style="margin-top:10px">Kampanie</h3>${table([['Kampania', c => esc(c.nazwa)], ['Wydatki', c => zl(c.wydatki)], ['Wyświetlenia', c => num(c.wyswietlenia)], ['Kliknięcia', c => num(c.klikniecia)], ['Zgłoszenia', c => num(c.leady)], ['Koszt zgłoszenia', c => fm('cpl', c.cpl)]], C, 'Brak wydatków kampanii tego dnia.')}
  ${A.length ? `<h3 style="margin-top:10px">Reklamy</h3>${table([['Reklama', a => esc(a.nazwa) + `<br><span class="note">${esc(a.kampania || '')}</span>`], ['Wydatki', a => zl(a.wydatki)], ['Wyświetlenia', a => num(a.wyswietlenia)], ['Zgłoszenia', a => num(a.leady)], ['Koszt zgłoszenia', a => fm('cpl', a.cpl)]], A.slice(0, 25))}` : ''}
  ${L.length ? `<h3 style="margin-top:10px">Zgłoszenia z Notion tego dnia</h3>${table([['Zgłoszenie', l => sn(l.nazwa)], ['Źródło', l => esc(l.zrodlo || '–')], ['Branża', l => esc(l.branza || '–')], ['Problem', l => esc(l.problem || '–')]], L.slice(0, 40))}${L.length > 40 ? `<p class="note">Pokazano 40 z ${L.length} zgłoszeń.</p>` : ''}` : ''}</div>`;
}
const dayTop = () => { const R0 = rng(); return R0.n === 1 ? dayPanel(R0.od) : ''; };

/* ---------- werdykty, ostrzeżenia, wnioski ---------- */
function verdictOf(c, refCpl){
  const st0 = c.status || campStatus(c.nazwa);
  if(!c.leady) return c.wydatki > 100 ? (st0 === 'ACTIVE' ? ['Sprawdź pomiar / wyłącz', 'dn'] : ['Brak pomiaru zgłoszeń', 'gr']) : ['Za mała próba', 'gr'];
  if(c.leady < 10) return ['Za mała próba', 'gr'];
  if(refCpl == null) return ['Brak punktu odniesienia', 'gr'];
  if(c.cpl <= refCpl * .8) return ['Zwiększ budżet', 'up'];
  if(c.cpl <= refCpl * 1.2) return ['Utrzymaj', 'bl'];
  return ['Optymalizuj', 'wa'];
}
function fatigueAds(){
  const act = adsIn().ads, spent = {}; act.forEach(a => { if(a.wydatki > 0) spent[a.id] = 1; });
  return (D.meta_ads.reklamy || []).filter(a => a.status === 'ACTIVE' && a.freq > 3 && spent[a.id]).sort((a, b) => b.freq - a.freq);
}
function mkAlerts(t, p, R0){
  const out = [], none = !(t.wydatki > 0);
  if(none){ out.push(['wa', 'W tym zakresie konto nie wydawało pieniędzy na reklamy.']); return out; }
  const fat = fatigueAds(); if(fat.length) out.push(['dn', `Uwaga: reklama „${esc(fat[0].nazwa)}” męczy odbiorców (częstotliwość ${dec(fat[0].freq, 1)}, kampania ${esc(fat[0].kampania || '')})${fat.length > 1 ? ' i jeszcze ' + (fat.length - 1) + ' ' + plu(fat.length - 1, 'inna', 'inne', 'innych') : ''}.`]);
  const unm = new Set(D.meta_campaigns.kampanie.filter(c => c.leady == null).map(c => c.nazwa));
  const zero = campaignAgg().filter(c => c.wydatki >= 100 && !c.leady && !unm.has(c.nazwa) && (c.status || campStatus(c.nazwa)) === 'ACTIVE');
  if(zero.length) out.push(['dn', `Uwaga: ${zero.length === 1 ? 'kampania „' + esc(zero[0].nazwa) + '” wydała' : zero.length + ' ' + plu(zero.length, 'kampania wydała', 'kampanie wydały', 'kampanii wydało')} ${zl(sum(zero, c => c.wydatki))} bez ani jednego zgłoszenia.`]);
  if(t.cpl != null && p.cpl != null && t.leady >= 10 && p.leady >= 10 && t.cpl > p.cpl * 1.25) out.push(['wa', `Koszt zgłoszenia wzrósł o ${Math.round((t.cpl / p.cpl - 1) * 100)}% względem poprzedniego okresu (${zl2(p.cpl)} → ${zl2(t.cpl)}).`]);
  if(!out.length) out.push(['ok', 'Bez alarmów: żadna aktywna reklama nie jest zmęczona, a kampanie z wydatkami dowożą zgłoszenia.']);
  return out.slice(0, 3);
}
function insights(){
  const out = [], f = filtered(), R0 = f.R, t = f.tot;
  const dd = f.rows.filter(r => r.leady && r.wydatki).map(r => ({d:r.d, cpl:r.wydatki / r.leady, leady:r.leady}));
  if(dd.length > 1){ const b = dd.reduce((a, c) => c.cpl < a.cpl ? c : a), w = dd.reduce((a, c) => c.cpl > a.cpl ? c : a); out.push(`Najtańszy dzień: <b>${dfmt(b.d)}</b> (${zl2(b.cpl)} za zgłoszenie, ${num(b.leady)} zgłoszeń). Najdroższy: <b>${dfmt(w.d)}</b> (${zl2(w.cpl)}), czyli ${dec(w.cpl / b.cpl, 1)}× drożej.`); }
  const top = f.rows.length ? f.rows.reduce((a, c) => c.wydatki > a.wydatki ? c : a) : null; if(top && f.rows.length > 1) out.push(`Najwyższe wydatki dnia: <b>${dfmt(top.d)}</b> (${zl(top.wydatki)}).`);
  const ca = campaignAgg().filter(c => c.wydatki > 0).sort((a, b) => b.wydatki - a.wydatki);
  if(ca.length){ const tw = sum(ca, c => c.wydatki); out.push(`Największa kampania w zakresie: <b>${esc(ca[0].nazwa)}</b>, ${dec(ca[0].wydatki / tw * 100, 0)}% wydatków (${zl(ca[0].wydatki)}).`);
    const noL = ca.filter(c => !c.leady && c.wydatki > 100); if(noL.length) out.push(`<b>${noL.length}</b> ${plu(noL.length, 'kampania wydała', 'kampanie wydały', 'kampanii wydało')} ${zl(sum(noL, c => c.wydatki))} bez zapisanego zgłoszenia (brak pomiaru albo realna strata).`);
    const eff = ca.filter(c => c.leady >= 10).sort((a, b) => a.cpl - b.cpl); if(eff.length > 1) out.push(`Najlepsza efektywność (min. 10 zgłoszeń): <b>${esc(eff[0].nazwa)}</b> po ${zl2(eff[0].cpl)} za zgłoszenie.`); }
  const ss = srcStats(R0.od, R0.to).s, tl = sum(SRC_KEYS.map(k => ss[k]), x => x.leady);
  if(tl) out.push('Źródła zgłoszeń: ' + SRC_KEYS.filter(k => ss[k].leady).map(k => `<b>${k}</b> ${num(ss[k].leady)} (${dec(ss[k].leady / tl * 100, 0)}%)`).join(', ') + '.');
  const pr = prevR(R0), p = agg(accIn(pr.od, pr.to));
  if(p.wydatki && t.wydatki){ out.push(`Względem poprzedniego okresu (${dfmt(pr.od)} do ${dfmt(pr.to)}): wydatki ${pc((t.wydatki / p.wydatki - 1) * 100)}%${t.cpl && p.cpl ? ', koszt zgłoszenia ' + pc((t.cpl / p.cpl - 1) * 100) + '%' : ''}.`); }
  const fr = fnR(R0.od, R0.to), cv = fr ? convObj(fr.kl, fr.odb) : null;
  if(cv && cv.den > 0) out.push(`Skuteczność rozmów sprzedażowych w zakresie: <b>${esc(cv.main)}</b> (${esc(cv.sub)}).`);
  return out;
}

/* ---------- zakładki ---------- */
const TABS = [['przeglad', 'Przegląd'], ['zrodla', 'Źródła leadów'], ['dni', 'Dni'], ['miesiace', 'Miesiąc po miesiącu'], ['kampanie', 'Kampanie'], ['reklamy', 'Zestawy i reklamy'], ['lejek', 'Lejek'], ['odbiorcy', 'Odbiorcy i miejsca'], ['kalendarz', 'Kalendarz i dni tygodnia'], ['porownanie', 'Porównanie okresów'], ['raportai', 'Raport AI']];

/* zdanie z oceną i ostrzeżeniami na górze */
function sentenceCard(){
  const f = filtered(), t = f.tot, R0 = f.R, pr = prevR(R0), p = agg(accIn(pr.od, pr.to)), fr = fnR(R0.od, R0.to), cv = fr ? convObj(fr.kl, fr.odb) : null;
  let s;
  if(!(t.wydatki > 0)) s = `${whenTxt()} konto <b>nie wydawało pieniędzy na reklamy</b>.`;
  else {
    s = `${whenTxt()} wydano <b>${zl(t.wydatki)}</b> na reklamy` + (t.leady ? ` i pozyskano <b>${num(t.leady)} ${plu(t.leady, 'zgłoszenie', 'zgłoszenia', 'zgłoszeń')}</b> z reklam po <b>${zl2(t.cpl)}</b>.` + (t.wydL != null && t.wydatki - t.wydL > t.wydatki * .01 ? ` <span class="note">Koszt zgłoszenia liczę z wydatków ${zl(t.wydL)} z dni, w których Meta mierzyła zgłoszenia.</span>` : '') : '. Meta nie zapisała w tym okresie zgłoszeń z reklam.');
    if(cv && cv.den > 0) s += ` Z rozmów sprzedażowych: <b>${esc(cv.main)}</b>.`;
  }
  let sub = '';
  if(t.cpl != null && p.cpl != null && t.leady >= 10 && p.leady >= 10){ const ch = (t.cpl / p.cpl - 1) * 100; sub = `Koszt zgłoszenia jest ${Math.abs(ch) < 1 ? 'taki sam jak' : (ch > 0 ? 'o ' + Math.round(ch) + '% wyższy niż' : 'o ' + Math.round(-ch) + '% niższy niż')} w poprzednim okresie (${lblR(pr)}).`; }
  else if(t.wydatki > 0) sub = p.wydatki > 0 ? `Poprzedni okres (${lblR(pr)}): wydatki ${zl(p.wydatki)}, zgłoszenia ${p.leady == null ? '–' : num(p.leady)}. Przy małej próbie pokazuję same liczby, bez procentów.` : `Przed tym okresem (${lblR(pr)}) konto nie miało wydatków na reklamy, więc nie ma z czym porównać.`;
  const al = mkAlerts(t, p, R0);
  return `<div class="mk3-sent"><p>${s}</p>${sub ? `<div class="mk3-sub">${sub}</div>` : ''}<div class="mk3-al">${al.map(a => `<div class="${a[0]}">${a[1]}</div>`).join('')}</div></div>`;
}

function kTile(k, label, val, sub, dl, key, ex){
  ex = ex || {};
  return NFPTile.html({tag: 'button', attrs: 'data-mkmetric="' + k + '" aria-pressed="' + (S.mk.metric === k) + '"', label, full: MET[k] ? MET[k].n : label, val, sub: ex.short != null ? ex.short : '', desc: sub || '',
    delta: dl || '', cmp: S.mk.hasPrev ? undefined : false, cmpNote: 'Brak okresu do porównania.', k: ex.k || (MET[k] && MET[k].money ? 'm' : 'c'), on: S.mk.metric === k, spark: ex.spark, ring: ex.ring, hero: false,
    note: 'Kliknij, żeby zobaczyć ten wskaźnik na wykresie.'});
}
function delt(k, cur, prev, ok){
  const m = MET[k], mut = x => `<span class="mk3-mut">${x}</span>`;
  if(!S.mk.hasPrev) return mut('brak okresu do porównania');
  if(!ok) return mut('za mało danych na porównanie');
  if(cur == null || prev == null || !isFinite(cur) || !isFinite(prev) || (prev === 0 && cur === 0)) return mut('brak okresu do porównania');
  return NFPM.delta(cur, prev, {higherGood:!m.low, neutral:!!m.neutral, money:!!m.money, when:'poprzedni okres', fmt:m.f}).html || mut('bez zmian');
}

function tPrzeglad(){
  const f = filtered(), t = f.tot, R0 = f.R, pr = prevR(R0), p = agg(accIn(pr.od, pr.to)), ser = series(R0.od, R0.to), lb = ser.rows.map(r => r.label);
  S.mk.hasPrev = p.wydatki > 0 && accIn(pr.od, pr.to).filter(r => r.wydatki > 0).length >= pr.n * 0.8; /* porównuję tylko, gdy poprzednie okno ma dane z co najmniej 80% dni */
  const fr = fnR(R0.od, R0.to), fp = fnR(pr.od, pr.to), none = !(t.wydatki > 0);
  const cv = fr ? convObj(fr.kl, fr.odb) : null, cvp = fp ? convObj(fp.kl, fp.odb) : null;
  const roas = fr && fr.zak != null && t.wydatki > 0 ? fr.zak / t.wydatki : null, roasP = fp && fp.zak != null && p.wydatki > 0 ? fp.zak / p.wydatki : null;
  const zakB = fr && fr.zak != null ? (VATM === 'brutto' ? fr.zak : fr.zak * (1 + VAT_RATE)) : null, zakN = fr && fr.zak != null ? (VATM === 'netto' ? fr.zak : fr.zak / (1 + VAT_RATE)) : null; /* zwrot z reklam zawsze w obu wersjach, niezależnie od przełącznika */
  const roasB = roas == null ? null : zakB / t.wydatki, roasN = roas == null ? null : zakN / t.wydatki;
  const SPK = k => { try { return metricVals(k, ser, R0, 0); } catch(e){ return null; } };
  const cplCrm = (t.wydatki > 0 && fr && fr.lz) ? t.wydatki / fr.lz : null, cplCrmP = (p.wydatki > 0 && fp && fp.lz) ? p.wydatki / fp.lz : null;
  const big = [
    kTile('wydatki', 'Wydatki na reklamy', zl(t.wydatki), f.rows.filter(r => r.wydatki > 0).length + ' dni z wydatkami', delt('wydatki', t.wydatki, p.wydatki, p.wydatki > 0), true, {short: f.rows.filter(r => r.wydatki > 0).length + ' dni z wydatkami', spark: SPK('wydatki')}),
    kTile('leady', 'Zgłoszenia z reklam', fr && fr.lz != null ? num(fr.lz) : (t.leady == null ? '–' : num(t.leady)), 'z CRM · piksel Meta ' + (t.leady == null ? '–' : num(t.leady)), delt('leady', fr ? fr.lz : null, fp ? fp.lz : null, true), true, {short: 'z CRM · piksel ' + (t.leady == null ? '–' : num(t.leady)), spark: SPK('leady')}),
    kTile('cpl', 'Koszt zgłoszenia', fm('cpl', cplCrm), 'wydatki ÷ zgłoszenia CRM · wg piksela ' + fm('cpl', t.cpl), delt('cpl', cplCrm, cplCrmP, fr && fp && fr.lz >= 10 && fp.lz >= 10), true, {short: 'wydatki ÷ zgłoszenia CRM', spark: SPK('cpl')}),
    kTile('klienci', 'Nowi klienci', fr && fr.kl != null ? num(fr.kl) : '–', fr && fr.kl != null ? plu(fr.kl, 'nowy klient', 'nowych klientów', 'nowych klientów') + (fr.zak ? ' · sprzedaż <b>' + zl(fr.zak) + '</b>' : '') : 'brak danych o klientach', fr && fp ? delt('klienci', fr.kl, fp.kl, true) : '', true, {short: fr && fr.kl != null ? (fr.zak ? 'sprzedaż ' + zl(fr.zak) : plu(fr.kl, 'nowy klient', 'nowych klientów', 'nowych klientów')) : 'brak danych', k: 'c', spark: SPK('klienci')}),
    kTile('roas', 'Zwrot z reklam', roas == null ? '–' : dec(roasB, 2) + ' zł <small>brutto</small> · ' + dec(roasN, 2) + ' zł <small>netto</small>', roas == null ? 'brak sprzedaży albo wydatków w okresie' : 'sprzedaż ' + zl(zakB) + ' brutto (' + zl(zakN) + ' netto) / wydatki ' + zl(t.wydatki), delt('roas', roas == null ? null : roas * (VATM === 'netto' ? 1 + VAT_RATE : 1), roasP == null ? null : roasP * (VATM === 'netto' ? 1 + VAT_RATE : 1), fr && fp && fr.kl >= 3 && fp.kl >= 3) /* zmiana w tych samych jednostkach co wartość (brutto) */, true, {short: 'zł na 1 zł wydatków, brutto i netto', k: 'm', spark: SPK('roas')})
  ];
  let cvDl;
  if(!S.mk.hasPrev) cvDl = '<span class="mk3-mut">brak okresu do porównania</span>';
  else if(cv && cv.ok && cvp && cvp.ok) cvDl = NFPM.delta(cv.pct, cvp.pct, {pp:true, when:'poprzedni okres'}).html;
  else cvDl = '<span class="mk3-mut">brak odbytych rozmów w jednym z okresów, nie ma z czym porównać</span>';
  big.push(NFPTile.html({label: 'Skuteczność rozmów', full: 'Skuteczność rozmów sprzedażowych', val: cv ? cv.main : '–', sub: cv && cv.ok ? (cv.small ? 'mała próba' : 'klienci / odbyte') : 'brak odbytych rozmów', desc: cv ? (cv.tip || cv.sub) + '.' + (cv.small ? ' Mała próba, wynik może mocno skakać.' : '') : 'Brak danych o rozmowach.', delta: cv ? cvDl : '', cmp: S.mk.hasPrev ? undefined : false, cmpNote: 'Brak okresu do porównania.', k: 'p', ring: cv && cv.ok ? cv.pct : null}));
  const sm = ['ctr', 'cpm', 'cpc', 'zasieg', 'lpv'].map(k => {
    const ok = k === 'zasieg' || k === 'lpv' ? true : t.wyswietlenia >= 1000 && p.wyswietlenia >= 1000;
    const g = r => MET[k].g(r), cur = g(t), prv = g(p);
    const sub = k === 'ctr' ? num(t.klikniecia) + ' kliknięć' : k === 'lpv' ? (t.klikniecia ? dec(t.lpv / t.klikniecia * 100, 0) + '% kliknięć' : '') : k === 'cpm' ? num(t.wyswietlenia) + ' wyświetleń' : k === 'cpc' ? '' : (R0.n === 1 ? '' : 'suma dni, nie unikalne osoby');
    return kTile(k, k === 'zasieg' && R0.n === 1 ? 'Zasięg' : MET[k].n, esc(MET[k].f(cur)), sub, delt(k, cur, prv, ok), false, {short: sub, spark: SPK(k)});
  });
  const m = S.mk.metric && MET[S.mk.metric] ? S.mk.metric : 'wydatki', M0 = MET[m];
  const prs = series(pr.od, pr.to), cur = metricVals(m, ser, R0, 0), prv = metricVals(m, prs, pr, 0);
  const chartCard = R0.n === 1 ? '' : `<div class="mk3-card"><h3>${esc(M0.n)} w czasie (${ser.g})</h3><div class="mk3-leg"><span><i class="mk3-sw"></i>Ten okres (${esc(lblR(R0))})</span><span><i class="mk3-sw d"></i>Poprzedni okres (${esc(lblR(pr))})</span></div>${mkChart(lb, cur, prv, M0.f, {name: M0.n, low: !!LOWGOOD[m], heads: ser.rows.map(r => bktHead(ser.g, r, R0)), pheads: prs.rows.map(r => bktHead(prs.g, r, pr))})}<div class="mk3-hint">Kliknij dowolny kafel, żeby pokazać ten wskaźnik na wykresie. Oś zaczyna się od zera, obie linie mają tę samą skalę.</div></div>`;
  /* droga zgłoszenia do klienta */
  const att = (() => { const to = R0.to >= TODAY() ? addDays(TODAY(), -1) : R0.to; if(R0.od > to) return null; const a = fnR(R0.od, to); return a && a.umow != null ? a : null; })();
  const min = NFPM.minTrials(), steps = fr ? [['Zgłoszenia razem', fr.lz, 'reklamy i strona WWW'], ['Rozmowy umówione', fr.umow, fr.lz ? null : ''], ['Rozmowy odbyte', fr.odb, att && att.umow > 0 ? 'przychodzi ' + pf(att.odb / att.umow * 100) + '% umówionych' + (att.umow < min ? ' (mała próba)' : '') : ''], ['Nowi klienci', fr.kl, cv && cv.ok ? 'skuteczność ' + cv.main + (cv.small ? ' (mała próba)' : '') : '']] : null;
  const road = steps ? `<div class="mk3-card"><h3>Droga zgłoszenia do klienta</h3><div class="sub">Zdarzenia policzone w wybranym zakresie dat (rozmowa liczy się w dniu rozmowy). Procent skuteczności to nowi klienci przez odbyte rozmowy.</div><div class="mk3-fun">${steps.map(s => `<div class="mk3-fs"><small>${esc(s[0])}</small><b>${s[1] == null ? '–' : num(s[1])}</b><small>${esc(s[2] || '')}</small></div>`).join('')}</div></div>` : '';
  const ss = srcStats(R0.od, R0.to).s, tl = sum(SRC_KEYS.map(k => ss[k]), x => x.leady);
  const srcCard = tl ? `<div class="mk3-card"><h3>Skąd są zgłoszenia</h3>${hbars(SRC_KEYS.filter(k => ss[k].leady).map(k => [k, ss[k].leady, dec(ss[k].leady / tl * 100, 0) + '%']), {lw:140, name:'Zgłoszenia'})}<div class="mk3-hint">Szczegóły i skuteczność rozmów wg źródła są w zakładce „Źródła leadów”.</div></div>` : '';
  const ins = insights();
  return dayTop() + (none ? emptyRange() : '') + (S.mk.hasPrev ? '' : '<div class="mk3-hint">Poprzedni okres nie miał wydatków na reklamy, więc kafle nie pokazują zmiany.</div>') + NFPTile.grid(big, 'nt-3 nt-fix') + NFPTile.grid(sm) + `${chartCard}${road}<div class="two">${srcCard}<div class="mk3-card"><h3>Najważniejsze wnioski z danych</h3>${ins.map(x => `<div class="chk"><i>•</i><div>${x}</div></div>`).join('') || '<span class="note">Za mało danych na wnioski w tym zakresie.</span>'}<p class="note">Wnioski liczą się automatycznie z pobranych danych, bez udziału AI.</p></div></div>`;
}

function stackC(labels, cols, o){
  o = o || {}; const n = labels.length, H = o.h || 190, step = Math.ceil(n / 14), tot = labels.map((_, i) => sum(cols, c => c.vals[i])), max = Math.max(1, ...tot);
  return `<div class="bars" style="height:${H}px">${labels.map((l, i) => `<div class="b"${NFPTip.attr({h: (o.heads && o.heads[i]) || l, rows: cols.map(c => ({c: c.color, l: c.name, v: num(c.vals[i] || 0)})).concat([{l: 'Razem', v: num(tot[i])}])})} style="justify-content:flex-end"><em>${tot[i] && n <= 20 ? tot[i] : ''}</em><div style="width:${n > 30 ? '85%' : '70%'};display:flex;flex-direction:column-reverse;height:${tot[i] / max * (H - 40)}px;border-radius:6px 6px 2px 2px;overflow:hidden">${cols.map(c => c.vals[i] ? `<i style="display:block;width:100%;background:${c.color};height:${c.vals[i] / tot[i] * 100}%"></i>` : '').join('')}</div></div>`).join('')}</div><div class="xl">${labels.map((l, i) => `<span>${i % step === 0 ? esc(l) : ''}</span>`).join('')}</div><div class="legend" style="margin:4px 0 0">${cols.map(c => `<span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')}</div>`;
}
function tZrodla(){
  const R0 = rng(), M = mdata(), ss = srcStats(R0.od, R0.to), s = ss.s, tl = sum(SRC_KEYS.map(k => s[k]), x => x.leady);
  const lab = {Facebook:'Facebook (reklamy)', Instagram:'Instagram (reklamy)', 'Strona WWW':'Strona WWW (bez UTM)', Inne:'Inne źródła'};
  const metaN = k => s[k].piksel, ev = evBy(R0.od, R0.to, 'src'), co = cohort();
  const rows = SRC_KEYS.map(k => ({k, ...s[k], meta:metaN(k), cpl:s[k].leady > 0 && s[k].wydatki ? s[k].wydatki / s[k].leady : null, ctr:s[k].wyswietlenia ? s[k].klikniecia / s[k].wyswietlenia * 100 : null, e:ev[k] || {u:0, o:0, k:0}}));
  const ser = series(R0.od, R0.to), keyOf = R0.n <= 62 ? (d => d) : R0.n <= 400 ? weekKey : (d => d.slice(0, 7));
  const idx = {}; ser.rows.forEach((r, i) => idx[r.key] = i);
  const cols = SRC_KEYS.map(k => ({name:k, color:SRC[k], vals:ser.rows.map(() => 0)}));
  if(mkDemo()) M.dp.forEach(r => { if(r.d >= R0.od && r.d <= R0.to && r.leady){ const i = idx[keyOf(r.d)]; if(i != null) cols[SRC_KEYS.indexOf(r.src)].vals[i] += r.leady; } });  /* na żywo wykres liczy z CRM (ss.L); piksel tylko w demo, żeby nie dublować */
  ss.L.forEach(l => { const i = idx[keyOf(l.data)]; if(i != null) cols[SRC_KEYS.indexOf(notionSrc(l))].vals[i] += 1; });
  const note = M.hasDaily ? '' : '<div class="empty" style="margin-bottom:12px"><b>Podział Meta na Facebook i Instagram pojawi się po odświeżeniu danych.</b><br>Do tego czasu zgłoszenia z reklam trafiają do „Inne”.</div>';
  const fr = fnR(R0.od, R0.to), cv = fr ? convObj(fr.kl, fr.odb) : null;
  return dayTop() + note + `${NFPTile.grid(rows.map(r => NFPTile.html({label: lab[r.k], val: num(r.leady), sub: tl ? dec(r.leady / tl * 100, 0) + '% wszystkich zgłoszeń' : '', cmp: false, cmpNote: 'Udział źródła w zgłoszeniach z wybranego zakresu.'})).concat([NFPTile.html({label: 'Zgłoszenia razem (CRM)', val: num(tl), sub: 'zakres ' + dfmt(R0.od) + (R0.n > 1 ? ' do ' + dfmt(R0.to) : ''), cmp: false, cmpNote: 'Suma zgłoszeń z CRM (źródło prawdy) w zakresie. Pomiar Meta z piksela jest w tabeli niżej, osobno.', hero: true})]), 'nt-3 nt-fix')}
  <div class="two"><div class="mk3-card"><h3>Zgłoszenia wg źródła w czasie (${ser.g})</h3>${tl ? stackC(ser.rows.map(r => r.label), cols, {heads: ser.rows.map(r => bktHead(ser.g, r, R0))}) : empty('Brak zgłoszeń w zakresie', 'Zmień zakres dat.')}</div><div class="mk3-card"><h3>Udział źródeł</h3>${tl ? hbars(rows.filter(r => r.leady).map(r => [lab[r.k], r.leady, dec(r.leady / tl * 100, 0) + '%']), {lw:170, color:'var(--or)', name:'Zgłoszenia'}) : empty('Brak zgłoszeń', '')}<p class="note">Wszystkie zgłoszenia liczone z CRM (źródło prawdy) i pogrupowane po źródle z UTM: Facebook i Instagram to leady z reklam Meta, „Strona WWW” to leady z formularza bez UTM, „Inne” to pozostałe miejsca (Messenger, Audience Network, polecenie, LinkedIn). Piksel Meta pokazuję osobno w tabeli niżej do podwójnej weryfikacji — nie sumuje się z CRM.</p></div></div>
  <div class="mk3-card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3>Źródła: zgłoszenia, koszty i rozmowy sprzedażowe</h3>${csvBtn('zrodla', ['Źródło', 'Zgłoszenia (CRM)', 'Pomiar Meta (piksel)', 'Wydatki', 'Koszt zgłoszenia (CRM)', 'Wyświetlenia', 'Klikalność', 'Rozmowy umówione', 'Rozmowy odbyte', 'Nowi klienci', 'Skuteczność rozmów %'], rows.map(r => [r.k, r.leady, r.meta, r.wydatki, r.cpl, r.wyswietlenia, r.ctr, r.e.u, r.e.o, r.e.k, r.e.o >= NFPM.minTrials() ? r.e.k / r.e.o * 100 : '']))}</div>
  ${table([['Źródło', r => `<i class="dot" style="background:${SRC[r.k]}"></i><b>${esc(lab[r.k])}</b>`], ['Zgłoszenia (CRM)', r => num(r.leady)], ['Pomiar Meta (piksel)', r => r.meta ? num(r.meta) : '–'], ['Wydatki', r => r.wydatki ? zl(r.wydatki) : '–'], ['Koszt zgłoszenia (CRM)', r => fm('cpl', r.cpl)], ['Wyświetlenia', r => r.wyswietlenia ? num(r.wyswietlenia) : '–'], ['Klikalność', r => fm('ctr', r.ctr)], ['Rozmowy umówione', r => co.hasCalls ? num(r.e.u) : '–'], ['Rozmowy odbyte', r => co.hasCalls ? num(r.e.o) : '–'], ['Nowi klienci', r => co.hasLeads ? num(r.e.k) : '–'], ['Skuteczność rozmów', r => co.hasCalls ? convCell(r.e.k, r.e.o) : '–']], rows)}<p class="note"><b>Zgłoszenia (CRM) to źródło prawdy</b> — tyle leadów faktycznie wpadło. <b>Pomiar Meta (piksel)</b> to osobna liczba z piksela Facebooka, do podwójnej weryfikacji; te dwie kolumny się NIE sumują (to te same leady widziane z dwóch stron). Koszt zgłoszenia = wydatki Mety ÷ zgłoszenia CRM. Rozmowy i klientów przypisuję do źródła z Notion; każde zdarzenie liczy się w swoim dniu. ${cv && !cv.ok ? 'Procent skuteczności pojawia się od ' + NFPM.minTrials() + ' odbytych rozmów w danym źródle, poniżej „n z m” (mała próba).' : ''}</p></div>
  <div class="mk3-card"><h3>Zgłoszenia z Notion w zakresie</h3>${mkDemo() ? '<div class="sub">W trybie demo zgłoszenia z reklam Facebook i Instagram są liczone z danych reklam, więc tu widać tylko pozostałe źródła z Notion.</div>' : ''}${table([['Zgłoszenie', l => sn(l.nazwa)], ['Źródło', l => pill(notionSrc(l), l.zrodlo === 'Formularz www' ? 'or' : 'gr') + ' ' + esc(l.zrodlo || '')], ['Status', l => pill(l.status || '–', 'bl')], ['Data', l => esc(dfmt(l.data))], ['Branża', l => esc(l.branza || '–')]], ss.L.slice().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 50), 'Brak zgłoszeń z Notion w tym zakresie.')}${ss.L.length > 50 ? '<p class="note">Pokazano 50 najnowszych z ' + ss.L.length + '.</p>' : ''}</div>`;
}

/* ---------- Dni: okres → tygodnie → dni ---------- */
function dniModel(){
  const R0 = rng(), M = mdata(), ss = srcStats(R0.od, R0.to), accR = accIn(R0.od, R0.to), per = {};
  M.dp.forEach(r => { if(r.d >= R0.od && r.d <= R0.to){ const o = per[r.d] = per[r.d] || emptySrc(); o[r.src] += r.leady || 0; o.total += r.leady || 0; } });
  ss.L.forEach(l => { const o = per[l.data] = per[l.data] || emptySrc(); const k = notionSrc(l); o[k] += 1; o.total += 1; });
  const dset = new Set(accR.map(r => r.d).concat(Object.keys(per)));
  const rows = Array.from(dset).sort().reverse().map(d => Object.assign({d, src:per[d] || emptySrc()}, M.acc[d] ? agg([M.acc[d]]) : agg([])));
  const wk = {}; rows.forEach(r => (wk[weekKey(r.d)] = wk[weekKey(r.d)] || []).push(r));
  return {R0, M, rows, wk, wkeys:Object.keys(wk).sort().reverse()};
}
function openWeeks(m){ if(S.mk.openW) return S.mk.openW; const o = {}; if(m.wkeys[0]) o[m.wkeys[0]] = 1; return o; }
function tDni(){
  const m = dniModel(), R0 = m.R0, ser = series(R0.od, R0.to), open = openWeeks(m), M = m.M;
  const dTip = own => i => { const r = ser.rows[i], b = bucketRange(r, ser.g, R0), x = fnR(b[0], b[1]);
    return {h: bktHead(ser.g, r, R0), rows: [{c: own === 'w' ? 'var(--or)' : '', l: 'Wydatki', v: zl(r.wydatki || 0)}, {c: own === 'l' ? 'var(--info)' : '', l: 'Zgłoszenia', v: num(r.leady || 0)}, {l: 'Koszt zgłoszenia', v: fm('cpl', r.cpl)}, {l: 'Nowi klienci', v: x && x.kl != null ? num(x.kl) : '–'}]}; };
  const agS = rs => { const a = agg(rs.map(r => M.acc[r.d]).filter(Boolean)), src = emptySrc(); rs.forEach(r => SRC_KEYS.forEach(k => { src[k] += r.src[k] || 0; src.total += r.src[k] || 0; })); return Object.assign({src}, a); };
  const cvCells = (a, b) => { const x = fnR(a, b); if(!x || x.odb == null) return '<td>–</td><td>–</td><td>–</td>'; return `<td>${num(x.odb)}</td><td>${num(x.kl)}</td><td>${a === b ? '<span class="mk3-mut">–</span>' : convCell(x.kl, x.odb)}</td>`; };
  const cells = (r, a, b) => `<td>${r.wydatki ? zl(r.wydatki) : '–'}</td><td>${num(r.wyswietlenia)}</td><td>${num(r.klikniecia)}</td><td>${fm('ctr', r.ctr)}</td>${SRC_KEYS.map(k => `<td>${r.src[k] || '–'}</td>`).join('')}<td><b>${r.src.total || '–'}</b></td><td>${fm('cpl', r.cpl)}</td>${cvCells(a, b)}`;
  const tot = agS(m.rows);
  let body = `<tr class="mk3-sum"><td>Okres razem (${lblR(R0)})</td>${cells(tot, R0.od, R0.to)}</tr>`;
  m.wkeys.forEach(k => {
    const ds = m.wk[k], w = agS(ds), isOpen = !!open[k], a = k < R0.od ? R0.od : k, e = addDays(k, 6) > R0.to ? R0.to : addDays(k, 6);
    body += `<tr class="mk3-r1" data-mkwk="${k}" style="cursor:pointer"><td><button class="mk3-tg" aria-expanded="${isOpen}" aria-label="${isOpen ? 'Zwiń' : 'Rozwiń'} tydzień">${isOpen ? '▾' : '▸'}</button>Tydzień ${dfmt(a).slice(0, 5)} do ${dfmt(e).slice(0, 5)} <span class="note">(${ds.length} ${plu(ds.length, 'dzień', 'dni', 'dni')})</span></td>${cells(w, a, e)}</tr>`;
    if(isOpen) ds.forEach(r => { body += `<tr class="mk3-r2" data-mkday="${r.d}" style="cursor:pointer" tabindex="0"><td>${WD[wdIdx(r.d)]} ${dfmt(r.d)}</td>${cells(r, r.d, r.d)}</tr>`; });
  });
  const allRows = m.rows;
  return dayTop() + `<div class="mk3-card"><h3>Wydatki i zgłoszenia dzień po dniu</h3>${R0.n > 62 ? '<div class="sub">Dla długiego zakresu wykres jest zagregowany (' + ser.g + '). Tabela poniżej jest rozwijana: okres, tygodnie, dni.</div>' : ''}<div class="two" style="grid-template-columns:1fr 1fr"><div>${barC(ser.rows.map(r => r.label), ser.rows.map(r => Math.round(r.wydatki)), {fmt:zl, tip:dTip('w')})}</div><div>${barC(ser.rows.map(r => r.label), ser.rows.map(r => r.leady || 0), {color:'var(--info)', tip:dTip('l')})}</div></div></div>
  <div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Okres, tygodnie i dni</h3><div class="mk3-bar"><button class="mk3-sm" data-mkopen="all">Rozwiń wszystko</button><button class="mk3-sm" data-mkopen="none">Zwiń wszystko</button>${csvBtn('dni', ['Dzień', 'Wydatki', 'Wyświetlenia', 'Kliknięcia', 'Facebook', 'Instagram', 'Strona WWW', 'Inne', 'Razem zgłoszeń', 'Koszt zgłoszenia reklamowego'], allRows.map(r => [r.d, r.wydatki, r.wyswietlenia, r.klikniecia, r.src.Facebook, r.src.Instagram, r.src['Strona WWW'], r.src.Inne, r.src.total, r.cpl]))}</div></div><div class="sub">Kliknij tydzień, żeby go rozwinąć, a dzień, żeby zobaczyć jego szczegóły (kampanie, reklamy, źródła, zgłoszenia). Skuteczność rozmów liczę dla okresu i tygodni (dla pojedynczego dnia prób jest za mało).</div>
  ${allRows.length ? `<div style="overflow:auto"><table><tr><th>Okres / tydzień / dzień</th><th>Wydatki</th><th>Wyświetlenia</th><th>Kliknięcia</th><th>Klikalność</th>${SRC_KEYS.map(k => `<th>${k}</th>`).join('')}<th>Razem</th><th>Koszt zgłoszenia</th><th>Rozmowy odbyte</th><th>Nowi klienci</th><th>Skuteczność rozmów</th></tr>${body}</table></div>` : empty('Brak danych w zakresie', 'Zmień zakres dat.')}</div>`;
}

function tMiesiace(){
  const f = filtered(), mr = f.mr;
  if(!mr.length) return dayTop() + empty('Brak danych w zakresie', 'Zmień zakres dat albo odśwież dane.');
  const pm = m => +m.slice(5) === 1 ? (+m.slice(0, 4) - 1) + '-12' : m.slice(0, 4) + '-' + String(+m.slice(5) - 1).padStart(2, '0');
  const R0 = f.R, rows = mr.map((r, i) => Object.assign({}, der(r), {m:r.m, prev:i && mr[i - 1].m === pm(r.m) ? der(mr[i - 1]) : null}));
  rows.forEach(r => { const first = r.m + '-01', lastD = (() => { const d = toD(first); d.setMonth(d.getMonth() + 1); d.setDate(0); return iso(d); })(); r.partial = R0.od > first || R0.to < lastD; r.fn = fnR(R0.od > first ? R0.od : first, R0.to < lastD ? R0.to : lastD); });
  const d = (cur, prev, k) => { if(!prev || cur == null || prev[k] == null || prev[k] === 0) return ''; const p = (cur / prev[k] - 1) * 100, good = LOWGOOD[k] ? p <= 0 : p >= 0; return ` <span class="pill ${good ? 'up' : 'dn'}">${pc(p)}%</span>`; };
  const ms = rows.map(r => mshort(r.m)), withL = rows.filter(r => r.cpl != null);
  const best = withL.length ? withL.reduce((a, c) => c.cpl < a.cpl ? c : a).m : null, worst = withL.length ? withL.reduce((a, c) => c.cpl > a.cpl ? c : a).m : null;
  let cum = 0; const cumV = rows.map(r => Math.round(cum += r.wydatki)), ft = fnR(R0.od, R0.to);
  const mTip = own => i => { const r = rows[i]; return {h: NFPTip.month(r.m), rows: [{c: own === 'w' ? 'var(--or)' : '', l: 'Wydatki', v: zl(r.wydatki || 0)}, {c: own === 'l' ? 'var(--info)' : '', l: 'Zgłoszenia', v: num(r.leady || 0)}, {c: own === 'c' ? 'var(--or)' : '', l: 'Koszt zgłoszenia', v: r.cpl == null ? 'brak zgłoszeń' : zl2(r.cpl)}, {l: 'Klikalność', v: fm('ctr', r.ctr)}]}; };
  return dayTop() + (rows.length < 2 ? '<div class="empty" style="margin-bottom:12px"><b>Zakres obejmuje jeden miesiąc.</b><br>Porównanie miesięcy ma sens przy szerszym zakresie, szczegóły dni są w zakładce „Dni”.</div>' : '') + `<div class="two" style="grid-template-columns:1fr"><div class="mk3-card"><h3>Wydatki</h3>${barC(ms, rows.map(r => Math.round(r.wydatki)), {fmt:zl, tip:mTip('w')})}</div><div class="mk3-card"><h3>Zgłoszenia z reklam</h3>${barC(ms, rows.map(r => r.leady || 0), {color:'var(--info)', tip:mTip('l')})}</div>
  <div class="mk3-card"><h3>Koszt zgłoszenia</h3>${barC(ms, rows.map(r => r.cpl == null ? 0 : Math.round(r.cpl)), {fmt:zl, tip:mTip('c'), cols:rows.map(r => r.m === best ? 'var(--ok)' : r.m === worst ? 'var(--bad)' : 'var(--or)')})}<p class="note">Zielony: najtańszy miesiąc, czerwony: najdroższy. Miesiące z zerowym kosztem to miesiące bez zapisanych zgłoszeń (starsze kampanie miały cel Kontakty lub Ruch i nie raportowały zgłoszeń).</p></div><div class="mk3-card"><h3>Skumulowane wydatki</h3>${lineChart(ms, [{name:'Suma wydatków', color:'#FF7A00', vals:cumV, fmt:zl}], {h:190, heads:rows.map(r => NFPTip.month(r.m))})}</div></div>
  <div class="mk3-card"><div style="display:flex;justify-content:space-between"><h3>Tabela miesięczna ze zmianą względem poprzedniego miesiąca</h3>${csvBtn('miesiace', ['Miesiąc', 'Wydatki', 'Wyświetlenia', 'Kliknięcia', 'Zgłoszenia', 'Koszt zgłoszenia', 'Klikalność', 'Koszt 1000 wyświetleń', 'Koszt kliknięcia', 'Rozmowy odbyte', 'Nowi klienci'], rows.map(r => [r.m, r.wydatki, r.wyswietlenia, r.klikniecia, r.leady, r.cpl, r.ctr, r.cpm, r.cpc, r.fn ? r.fn.odb : '', r.fn ? r.fn.kl : '']))}</div>
  <div style="overflow:auto"><table><tr><th>Miesiąc</th><th>Wydatki</th><th>Wyświetlenia</th><th>Kliknięcia</th><th>Klikalność</th><th>Koszt kliknięcia</th><th>Koszt 1000 wyśw.</th><th>Zgłoszenia</th><th>Koszt zgłoszenia</th><th>Konwersja strona→zgłoszenie</th><th>Rozmowy odbyte</th><th>Nowi klienci</th><th>Skuteczność rozmów</th></tr>
  ${rows.slice().reverse().map(r => `<tr><td>${mname(r.m)} ${r.partial ? pill('część miesiąca', 'gr') : ''} ${r.m === best ? pill('najtańszy', 'up') : r.m === worst ? pill('najdroższy', 'dn') : ''}</td><td>${zl(r.wydatki)}${d(r.wydatki, r.prev, 'wydatki')}</td><td>${num(r.wyswietlenia)}</td><td>${num(r.klikniecia)}</td><td>${fm('ctr', r.ctr)}${d(r.ctr, r.prev, 'ctr')}</td><td>${fm('cpc', r.cpc)}</td><td>${fm('cpm', r.cpm)}</td><td>${num(r.leady)}${d(r.leady, r.prev, 'leady')}</td><td>${fm('cpl', r.cpl)}${d(r.cpl, r.prev, 'cpl')}</td><td>${fm('cvr', r.cvr)}</td><td>${r.fn && r.fn.odb != null ? num(r.fn.odb) : '–'}</td><td>${r.fn && r.fn.kl != null ? num(r.fn.kl) : '–'}</td><td>${r.fn ? convCell(r.fn.kl, r.fn.odb) : '–'}</td></tr>`).join('')}
  <tr style="font-weight:700"><td>Razem</td><td>${zl(f.tot.wydatki)}</td><td>${num(f.tot.wyswietlenia)}</td><td>${num(f.tot.klikniecia)}</td><td>${fm('ctr', f.tot.ctr)}</td><td>${fm('cpc', f.tot.cpc)}</td><td>${fm('cpm', f.tot.cpm)}</td><td>${num(f.tot.leady)}</td><td>${fm('cpl', f.tot.cpl)}</td><td>${fm('cvr', f.tot.cvr)}</td><td>${ft && ft.odb != null ? num(ft.odb) : '–'}</td><td>${ft && ft.kl != null ? num(ft.kl) : '–'}</td><td>${ft ? convCell(ft.kl, ft.odb) : '–'}</td></tr></table></div></div>`;
}

/* ---------- Kampanie: kampania → zestawy → reklamy ---------- */
function campTree(){
  const AIx = adsIn(), ads = AIx.ads.filter(a => a.wydatki > 0), Z = (D.meta_adsets && D.meta_adsets.zestawy) || [], zinfo = {}; Z.forEach(z => zinfo[z.id] = z);
  const byC = {}; ads.forEach(a => { const ck = a.kampania_id || a.kampania; (byC[ck] = byC[ck] || []).push(a); });
  return {AIx, byC, zinfo};
}
function tKampanie(){
  let C = campaignAgg().filter(c => c.wydatki > 0); const f = filtered(), R0 = f.R;
  if(!C.length) return dayTop() + (mdata().dc.length ? emptyRange() : '<div class="empty"><b>Dane dzienne kampanii jeszcze się pobierają.</b><br>Dla wybranego zakresu kampanie pojawią się po zakończeniu pobierania (kilka minut). Dla całej historii działa już ranking.</div>');
  const sk = S.mk.sort, dir = S.mk.dir; C.sort((a, b) => ((a[sk] == null ? -Infinity : a[sk]) - (b[sk] == null ? -Infinity : b[sk])) * dir || (a.nazwa || '').localeCompare(b.nazwa));
  const tw = sum(C, c => c.wydatki), refCpl = f.tot.cpl, co = cohort(), eC = evBy(R0.od, R0.to, 'c'), eA = evBy(R0.od, R0.to, 'a'), tr = campTree();
  const openC = S.mk.openC || {}, hasUtm = co.hasUtm;
  const th = (k, l) => `<th data-mksort="${k}" style="cursor:pointer" tabindex="0" role="button" aria-sort="${sk === k ? (dir < 0 ? 'descending' : 'ascending') : 'none'}">${l}${sk === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`;
  const bpts = C.filter(c => c.leady).map(c => ({x:c.wydatki, y:c.cpl, r:c.leady, l:c.nazwa, t:`wydatki ${zl(c.wydatki)} · zgłoszenia ${num(c.leady)} · koszt ${zl2(c.cpl)}`, rows:[{l:'Wydatki', v:zl(c.wydatki)}, {l:'Zgłoszenia', v:num(c.leady)}, {l:'Koszt zgłoszenia', v:zl2(c.cpl)}], c:verdictOf(c, refCpl)[1] === 'up' ? 'var(--ok)' : verdictOf(c, refCpl)[1] === 'wa' ? 'var(--warn)' : verdictOf(c, refCpl)[1] === 'dn' ? 'var(--bad)' : 'var(--info)'}));
  const cs = campSeries(), names = C.map(c => c.nazwa), HM = S.mk.hm, unit = R0.n <= 31 ? 'dzień' : 'miesiąc';
  const mat = names.map(n => cs.keys.map(k => { const r = ((cs.g[n] || {})[k]) || []; if(!r.length) return null; const a = agg(r); return HM === 'cpl' ? a.cpl : HM === 'leady' ? a.leady : a.wydatki; }));
  const tg = (attr, id, o) => `<button class="mk3-tg" ${attr}="${esc(id)}" aria-expanded="${!!o}" aria-label="${o ? 'Zwiń' : 'Rozwiń'}">${o ? '▾' : '▸'}</button>`;
  const stPill = s => s === 'ACTIVE' ? pill('aktywna', 'up') : s ? pill('wstrzymana') : '';
  const cvc = e => e === 'n' ? ['–', '–', '–'] : hasUtm && co.hasCalls ? (e ? [num(e.o), num(e.k), convCell(e.k, e.o)] : ['0', '0', '–']) : ['–', '–', '–'];
  const cells = (x, e, verd) => { const v = cvc(e); return `<td>${zl(x.wydatki)}</td><td>${num(x.wyswietlenia)}</td><td>${num(x.klikniecia)}</td><td>${fm('ctr', x.ctr)}</td><td>${num(x.leady)}</td><td>${fm('cpl', x.cpl)}</td><td>${v[0]}</td><td>${v[1]}</td><td>${v[2]}</td><td>${verd || ''}</td>`; };
  let body = '';
  C.forEach(c => {
    const v = verdictOf(c, refCpl), isO = !!openC[c.id], st = c.status || campStatus(c.nazwa), sub = tr.byC[c.id] || tr.byC[c.nazwa] || [];
    body += `<tr class="mk3-r1"><td>${sub.length ? tg('data-mkcamp', c.id, isO) : '<span style="display:inline-block;width:30px"></span>'}${esc(c.nazwa)}</td><td>${stPill(st)}</td>${cells(c, eC[c.id], pill(v[0], v[1]))}</tr>`;
    if(isO && sub.length){
      const gz = {}; sub.forEach(a => (gz[a.zestaw_id || a.zestaw || '?'] = gz[a.zestaw_id || a.zestaw || '?'] || []).push(a));
      Object.entries(gz).map(([zid, arr]) => { const z = tr.zinfo[zid], x = tr.AIx.full && z ? Object.assign({}, z, der(z)) : agg(arr); return {zid, arr, x, nm:(z && z.nazwa) || arr[0].zestaw || zid, st:(z && z.status) || ''}; }).sort((a, b) => b.x.wydatki - a.x.wydatki).forEach(g => {
        const zo = !!(S.mk.openC || {})['z:' + g.zid];
        body += `<tr class="mk3-r2"><td>${tg('data-mkcamp', 'z:' + g.zid, zo)}${esc(g.nm)} <span class="note">zestaw reklam</span></td><td>${stPill(g.st)}</td>${cells(g.x, 'n', '')}</tr>`;
        if(zo) g.arr.slice().sort((a, b) => b.wydatki - a.wydatki).forEach(a => { const ax = tr.AIx.full ? a : a; body += `<tr class="mk3-r3"><td>${esc(a.nazwa)}</td><td>${stPill(a.status)}</td>${cells(ax, a.utm ? eA[a.utm] || null : null, '')}</tr>`; });
      });
    }
  });
  const unat = (() => { if(!(hasUtm && co.hasLeads)) return ''; let to = 0, tk = 0; co.ev.o.forEach(e => { if(e.d >= R0.od && e.d <= R0.to) to++; }); co.ev.k.forEach(e => { if(e.d >= R0.od && e.d <= R0.to) tk++; });
    const so = sum(C, c => (eC[c.id] || {}).o || 0), sk2 = sum(C, c => (eC[c.id] || {}).k || 0), uo = to - so, uk = tk - sk2;
    return uo > 0 || uk > 0 ? `<p class="note">Poza tabelą (zgłoszenia bez znacznika UTM albo z kampanii bez wydatków w tym zakresie): ${num(Math.max(0, uo))} ${plu(Math.max(0, uo), 'rozmowa odbyta', 'rozmowy odbyte', 'rozmów odbytych')} i ${num(Math.max(0, uk))} ${plu(Math.max(0, uk), 'nowy klient', 'nowych klientów', 'nowych klientów')}. Dlatego suma rozmów w kampaniach jest mniejsza niż w całej firmie.</p>` : ''; })();
  return dayTop() + `<div class="two"><div class="mk3-card"><h3>Udział w wydatkach</h3>${hbars(C.slice().sort((a, b) => b.wydatki - a.wydatki).slice(0, 10).map(c => [c.nazwa, c.wydatki, dec(c.wydatki / tw * 100, 0) + '%']), {fmt:zl, name:'Wydatki'})}</div>
  <div class="mk3-card"><h3>Macierz efektywności</h3><div class="sub">Oś pozioma: wydatki, pionowa: koszt zgłoszenia, wielkość: liczba zgłoszeń. Linie to średnia zakresu. Zielone: zwiększ budżet, żółte: optymalizuj.</div>${bubble(bpts, {xl:'wydatki (zł)', yl:'koszt zgłoszenia (zł)', refx:tw / C.length, refy:refCpl})}</div></div>
  <div class="mk3-card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3>Ranking kampanii (rozwijany do zestawów i reklam)</h3><div class="mk3-bar"><button class="mk3-sm" data-mkopencamp="all">Rozwiń wszystko</button><button class="mk3-sm" data-mkopencamp="none">Zwiń wszystko</button>${csvBtn('kampanie', ['Kampania', 'Wydatki', 'Wyświetlenia', 'Kliknięcia', 'Zgłoszenia', 'Koszt zgłoszenia', 'Klikalność', 'Koszt 1000 wyświetleń', 'Rozmowy odbyte', 'Nowi klienci'], C.map(c => [c.nazwa, c.wydatki, c.wyswietlenia, c.klikniecia, c.leady, c.cpl, c.ctr, c.cpm, (eC[c.id] || {}).o || 0, (eC[c.id] || {}).k || 0]))}</div></div><div class="sub">Kliknij nagłówek, żeby posortować kampanie. Strzałka rozwija zestawy reklam, a w nich reklamy. Werdykt liczony względem średniego kosztu zgłoszenia w zakresie (${zl2(refCpl)}).</div>
  ${hasUtm ? '' : '<div class="empty" style="margin-bottom:10px"><b>Rozmowy sprzedażowe wg kampanii niedostępne.</b><br>Kampanie nie mają znaczników UTM, więc nie da się przypisać do nich zgłoszeń z Notion (pole „Kampania UTM”).</div>'}
  <div style="overflow:auto"><table><tr><th>Kampania / zestaw / reklama</th><th>Status</th>${th('wydatki', 'Wydatki')}${th('wyswietlenia', 'Wyświetlenia')}${th('klikniecia', 'Kliknięcia')}${th('ctr', 'Klikalność')}${th('leady', 'Zgłoszenia')}${th('cpl', 'Koszt zgłoszenia')}<th>Rozmowy odbyte</th><th>Nowi klienci</th><th>Skuteczność rozmów</th><th>Werdykt</th></tr>${body}</table></div>${unat}${hasUtm ? `<p class="note">Rozmowy i klientów przypisuję po znaczniku UTM zgłoszenia w Notion (klient: wygrana szansa dopasowana po nazwie firmy). Procent skuteczności to nowi klienci przez odbyte rozmowy. Przy mniej niż ${NFPM.minTrials()} odbytych rozmowach stoi przy nim dopisek „mała próba”, a po najechaniu zobaczysz, ile klientów z ilu rozmów.</p>` : ''}</div>
  <div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Mapa cieplna: kampania × ${unit}</h3><div class="tabs">${[['wydatki', 'Wydatki'], ['leady', 'Zgłoszenia'], ['cpl', 'Koszt zgłoszenia']].map(t => `<button data-mkhm="${t[0]}" class="${HM === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div></div>${cs.keys.length ? heat(names, cs.keys.map(ul), mat, {fmt:v => HM === 'cpl' ? zl(v) : HM === 'wydatki' ? zl(v) : num(v), low:HM === 'cpl', name:{wydatki:'Wydatki', leady:'Zgłoszenia', cpl:'Koszt zgłoszenia'}[HM], chead:cs.keys.map(k => k.length === 10 ? NFPTip.day(k) : NFPTip.month(k))}) : empty('Brak danych kampanii w czasie', 'Dane dzienne kampanii jeszcze się pobierają albo zakres nie ma wydatków.')}</div>`;
}

/* ---------- Zestawy i reklamy (płaskie rankingi, liderzy, zmęczenie, wideo) ---------- */
function tReklamy(){
  const lvl = S.mk.lvl, AI = adsIn(), Z = (D.meta_adsets && D.meta_adsets.zestawy) || [];
  let src;
  if(lvl === 'zestawy'){
    if(AI.full) src = Z.map(x => Object.assign({}, x, der(x)));
    else { const g = {}; AI.ads.forEach(a => (g[a.zestaw_id || a.zestaw || '?'] = g[a.zestaw_id || a.zestaw || '?'] || []).push(a)); src = Object.entries(g).map(([id, a]) => { const z = Z.find(x => x.id === id) || {}; return Object.assign({id, nazwa:z.nazwa || a[0].zestaw || id, kampania:z.kampania || a[0].kampania, status:z.status}, agg(a)); }); }
  } else src = AI.ads;
  const tog = `<div class="tabs" style="margin-bottom:12px">${[['reklamy', 'Reklamy'], ['zestawy', 'Zestawy reklam']].map(t => `<button data-mklvl="${t[0]}" class="${lvl === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>${AI.note ? `<div class="empty" style="margin-bottom:12px">${esc(AI.note)}</div>` : ''}`;
  if(!src.length) return dayTop() + tog + empty('Brak danych w zakresie', 'Zmień zakres dat albo odśwież dane.');
  const ms = S.mk.minspend, act = src.filter(x => x.wydatki > 0);
  const top = act.filter(x => x.leady >= 3).sort((a, b) => a.cpl - b.cpl).slice(0, 10), unm = new Set(D.meta_campaigns.kampanie.filter(c => c.leady == null).map(c => c.nazwa)), kill = act.filter(x => x.wydatki >= ms && !x.leady && !unm.has(x.kampania)).sort((a, b) => b.wydatki - a.wydatki).slice(0, 10), fat = AI.full ? act.filter(x => x.freq > 3 && x.wydatki >= ms).sort((a, b) => b.freq - a.freq).slice(0, 10) : [];
  const vid = lvl === 'reklamy' && AI.full ? src.filter(a => a.video_play > 500).sort((a, b) => b.video_play - a.video_play).slice(0, 8) : [];
  const nm = x => esc(x.nazwa) + `<br><span class="note">${esc(x.kampania || '')}</span>`;
  const co = cohort(), R0 = rng(), eA = lvl === 'reklamy' && co.hasUtm && co.hasLeads ? evBy(R0.od, R0.to, 'a') : null;
  const rc = lvl === 'reklamy' ? reklamaCrm(R0) : {}, rb = {};
  if(lvl === 'reklamy') leads().filter(l => l.reklama && l.data && l.data >= R0.od && l.data <= R0.to).forEach(l => { (rb[l.reklama] = rb[l.reklama] || []).push(l); });
  return dayTop() + tog + (lvl === 'reklamy' ? dashReklam() : '') + `${NFPTile.grid([['Pozycji z wydatkami', num(act.length), ''], ['Wydatki', zl(sum(act, x => x.wydatki)), ''], ['Z zgłoszeniami', num(act.filter(x => x.leady).length), ''], ['Bez zgłoszeń (min. ' + zl(ms) + ')', num(kill.length), zl(sum(kill, x => x.wydatki)) + ' wydane']].map(a => NFPTile.html({label: a[0], val: a[1], sub: a[2], cmp: false, cmpNote: 'Stan z wybranego zakresu, bez porównania.'})), 'nt-4 nt-fix')}
  <div class="two"><div class="mk3-card"><h3>Liderzy: najtańsze zgłoszenie (min. 3 zgłoszenia)</h3>${table([['Pozycja', nm], ['Wydatki', x => zl(x.wydatki)], ['Zgłoszenia', x => num(x.leady)], ['Koszt zgłoszenia', x => `<b>${zl2(x.cpl)}</b>`], ['Klikalność', x => fm('ctr', x.ctr)]], top, 'Za mało zgłoszeń w zakresie, żeby zrobić ranking.')}</div>
  <div class="mk3-card"><h3>Do wyłączenia: wydatki bez zgłoszeń</h3><div class="sub">Tylko kampanie z mierzonymi zgłoszeniami. Starsze kampanie bez pomiaru pominięto, bo brak zgłoszeń to tam brak danych.</div>${table([['Pozycja', nm], ['Wydatki', x => zl(x.wydatki)], ['Kliknięcia', x => num(x.klikniecia)], ['Klikalność', x => fm('ctr', x.ctr)]], kill, 'Brak pozycji z wydatkami powyżej progu i zerem zgłoszeń.')}</div></div>
  ${AI.full ? `<div class="mk3-card"><h3>Zmęczenie kreacji: częstotliwość powyżej 3</h3>${table([['Pozycja', nm], ['Częstotliwość', x => `<b>${dec(x.freq, 2)}</b>`], ['Zasięg', x => num(x.zasieg)], ['Wydatki', x => zl(x.wydatki)], ['Koszt zgłoszenia', x => fm('cpl', x.cpl)]], fat, 'Brak pozycji z częstotliwością powyżej 3.')}</div>` : '<p class="note">Częstotliwość i utrzymanie widza w wideo są liczone dla całej historii. Wybierz „Cała historia”, żeby je zobaczyć.</p>'}
  ${vid.length ? `<div class="mk3-card"><h3>Utrzymanie widza w wideo</h3><div class="sub">Jaki odsetek odtworzeń dochodzi do 25, 50, 75 i 100% filmu.</div>${table([['Reklama', nm], ['Odtworzenia', x => num(x.video_play)], ['25%', x => x.p25 != null ? dec(x.p25 / x.video_play * 100, 0) + '%' : '–'], ['50%', x => x.p50 != null ? dec(x.p50 / x.video_play * 100, 0) + '%' : '–'], ['75%', x => x.p75 != null ? dec(x.p75 / x.video_play * 100, 0) + '%' : '–'], ['100%', x => x.p100 != null ? dec(x.p100 / x.video_play * 100, 0) + '%' : '–']], vid)}</div>` : ''}
  <div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Wszystkie pozycje</h3><div style="display:flex;gap:10px;align-items:center"><label class="note">próg wydatków <input type="number" id="mkMin" value="${ms}" style="width:80px;padding:4px 8px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg);color:var(--ink)"> zł</label>${csvBtn('reklamy', ['Pozycja', 'Kampania', 'Wydatki', 'Wyświetlenia', 'Kliknięcia', 'Zgłoszenia', 'Koszt zgłoszenia', 'Klikalność'], act.map(x => [x.nazwa, x.kampania, x.wydatki, x.wyswietlenia, x.klikniecia, x.leady, x.cpl, x.ctr]))}</div></div>
  ${lvl === 'reklamy' ? (() => {
    const COLS = ['Pozycja', 'Status', 'Wydatki', 'Zgłoszenia (piksel)', 'Koszt zgłoszenia', 'Zgłoszenia CRM', 'Umówione', 'Odbyte', 'Klienci', 'ROAS', 'Gdzie są leady'];
    const open = S.mk.openAd || {}, M = x => '<span class="mk3-mut">–</span>';
    const body = act.sort((a, b) => b.wydatki - a.wydatki).slice(0, 60).map(a => {
      const o = !!open[a.id], r = rc[a.nazwa] || {};
      const tds = [`<span style="color:var(--or);font-weight:700">${o ? '▾' : '▸'}</span> ${nm(a)}`, a.status === 'ACTIVE' ? pill('aktywna', 'up') : pill('wstrzymana'), zl(a.wydatki), num(a.leady), fm('cpl', a.cpl), r.zg != null ? num(r.zg) : M(), r.um != null ? num(r.um) : M(), r.od != null ? num(r.od) : M(), r.kl ? '<b>' + num(r.kl) + '</b>' : M(), (r.netto && a.wydatki) ? '<b>' + dec(r.netto / a.wydatki, 2) + '</b>' : M(), rb[a.nazwa] ? statusBar(bucketLeadow(rb[a.nazwa])) : '<span class="mk3-mut">brak</span>'];
      return `<tr data-mkad="${esc(String(a.id))}" style="cursor:pointer">${tds.map(c => `<td>${c}</td>`).join('')}</tr>` + (o ? `<tr><td colspan="${COLS.length}" style="background:var(--field,#f3ece0)">${demoTresc(a, R0)}</td></tr>` : '');
    }).join('');
    return `<div style="overflow:auto"><table><tr>${COLS.map(c => `<th>${c}</th>`).join('')}</tr>${body}</table></div><p class="note"><b>Kliknij reklamę, żeby ją rozwinąć</b> — pokaże, kto kupił wg płci (z CRM) i kto ją ogląda wg wieku i płci (z Meta Ads). Kolumny CRM przypisuję po UTM; leady sprzed naprawy pomiaru wypełniają się od nowych zgłoszeń.</p>`;
  })() : table([['Pozycja', nm], ['Status', x => x.status === 'ACTIVE' ? pill('aktywna', 'up') : pill('wstrzymana')], ['Wydatki', x => zl(x.wydatki)], ['Zgłoszenia (piksel)', x => num(x.leady)], ['Koszt zgłoszenia', x => fm('cpl', x.cpl)]], act.sort((a, b) => b.wydatki - a.wydatki).slice(0, 60))}</div>`;
}

/* ---------- Lejek ---------- */
function funnel2(steps){
  const max = Math.max(1, steps[0][1]);
  return steps.map((s, i) => { const prev = i ? (s[2] != null ? s[2] : steps[i - 1][1]) : null, r = prev && s[1] != null ? s[1] / prev * 100 : null;
    return `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:var(--fs-base)"><b>${esc(s[0])}</b><span>${num(s[1])}${r != null ? ` <span class="pill ${r > 20 ? 'up' : r > 3 ? 'wa' : 'dn'}">${dec(r, r < 10 ? 2 : 1)}% z poprzedniego</span>` : ''}</span></div><div style="background:var(--field);border-radius:var(--r-pill);height:14px"><div style="width:${Math.max(1.5, (s[1] || 0) / max * 100)}%;height:100%;border-radius:var(--r-pill);background:linear-gradient(90deg,var(--or),#ffb066)"></div></div></div>`; }).join('');
}
function tLejek(){
  const f = filtered(), t = f.tot, sel = S.mk.lejek, C = campaignAgg().filter(c => c.wydatki > 0), R0 = f.R, co = cohort(), eC = evBy(R0.od, R0.to, 'c');
  const base = sel === 'wszystko' ? t : (C.find(c => c.nazwa === sel) || t), cSel = sel === 'wszystko' ? null : C.find(c => c.nazwa === sel);
  const steps = [['Wyświetlenia', base.wyswietlenia], ['Kliknięcia', base.klikniecia], ['Wejścia na stronę', base.lpv], ['Zgłoszenia z reklam', base.leady, base.lpvL]];
  /* druga część lejka: od zgłoszenia do klienta */
  let tail = null, tailNote = '';
  if(!cSel){ const fr = fnR(R0.od, R0.to); if(fr && fr.lz != null) tail = {z:fr.lz, u:fr.umow, o:fr.odb, k:fr.kl}; }
  else if(co.hasUtm && co.hasLeads){ const e = eC[cSel.id] || {u:0, o:0, k:0}; tail = {z:cSel.leady, u:co.hasCalls ? e.u : null, o:co.hasCalls ? e.o : null, k:e.k}; tailNote = 'Dla kampanii rozmowy przypisuję po znaczniku UTM zgłoszenia w Notion.'; }
  else tailNote = 'Ta kampania nie ma znacznika UTM, więc nie przypiszę jej rozmów sprzedażowych.';
  const cv = tail ? convObj(tail.k, tail.o) : null, min = NFPM.minTrials();
  const tailCard = `<div class="mk3-card"><h3>Od zgłoszenia do klienta${cSel ? ': ' + esc(cSel.nazwa) : ''}</h3><div class="sub">Zgłoszenie → rozmowa umówiona → odbyta → klient. Skuteczność rozmów to nowi klienci przez odbyte rozmowy (zawsze w procentach).</div>${tail ? `<div class="mk3-fun">${[[cSel ? 'Zgłoszenia z reklam kampanii' : 'Zgłoszenia razem', tail.z, cSel ? '' : 'reklamy i strona WWW'], ['Rozmowy umówione', tail.u, tail.z && tail.u != null ? pf(tail.u / tail.z * 100) + '% zgłoszeń' : ''], ['Rozmowy odbyte', tail.o, tail.u && tail.o != null ? pf(tail.o / tail.u * 100) + '% umówionych' : ''], ['Nowi klienci', tail.k, cv && cv.ok ? 'skuteczność ' + cv.main + (cv.small ? ' (mała próba)' : '') : '']].map(s => `<div class="mk3-fs"><small>${esc(s[0])}</small><b>${s[1] == null ? '–' : num(s[1])}</b><small>${esc(s[2])}</small></div>`).join('')}</div>` : ''}${tailNote ? `<p class="note">${esc(tailNote)}</p>` : ''}${cv ? `<p class="note">Skuteczność rozmów: <b>${esc(cv.main)}</b>, ${esc(cv.sub)}.</p>` : ''}</div>`;
  return dayTop() + `<div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Lejek reklamowy</h3><select id="mkLej" style="padding:6px 10px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg);color:var(--ink);max-width:340px"><option value="wszystko">Całe konto (zakres)</option>${C.map(c => `<option value="${esc(c.nazwa)}" ${sel === c.nazwa ? 'selected' : ''}>${esc(c.nazwa)}</option>`).join('')}</select></div>
  <div class="sub">Gdzie ucieka ruch: od wyświetlenia do zgłoszenia. Plakietka pokazuje przejście z poprzedniego kroku.</div>${funnel2(steps)}
  <div class="tiles" style="margin-top:12px">${tile('Wyświetlenia → kliknięcie', fm('ctr', base.ctr), 'klikalność')}${tile('Kliknięcie → wejście', base.lpvr != null ? dec(base.lpvr, 1) + '%' : '–', 'ile kliknięć kończy się wczytaniem strony')}${tile('Wejście → zgłoszenie', fm('cvr', base.cvr), 'konwersja strony')}${tile('Koszt wejścia na stronę', base.lpv ? zl2(base.wydatki / base.lpv) : '–', '')}</div></div>
  ${tailCard}
  <div class="mk3-card"><h3>Lejek per kampania</h3>${table([['Kampania', c => esc(c.nazwa)], ['Wyświetlenia', c => num(c.wyswietlenia)], ['Klikalność', c => fm('ctr', c.ctr)], ['Wejścia', c => num(c.lpv)], ['Kliknięcie→wejście', c => c.lpvr != null ? dec(c.lpvr, 0) + '%' : '–'], ['Zgłoszenia', c => num(c.leady)], ['Wejście→zgłoszenie', c => fm('cvr', c.cvr)], ['Rozmowy odbyte', c => co.hasUtm && co.hasCalls ? num((eC[c.id] || {}).o || 0) : '–'], ['Nowi klienci', c => co.hasUtm && co.hasLeads ? num((eC[c.id] || {}).k || 0) : '–'], ['Skuteczność rozmów', c => co.hasUtm && co.hasCalls ? convCell((eC[c.id] || {}).k || 0, (eC[c.id] || {}).o || 0) : '–']], C.slice().sort((a, b) => b.wydatki - a.wydatki), 'Brak kampanii w zakresie.')}<p class="note">Duża różnica między kliknięciami a wejściami oznacza kliknięcia, które nie dochodzą do strony (wolne ładowanie, przypadkowe kliknięcia).</p></div>`;
}

/* ---------- Odbiorcy i miejsca ---------- */
/* tryb demo: podziały (wiek, płeć, miejsca, urządzenia, regiony) przeliczam lokalnie z danych przykładowych proporcjonalnie do zakresu, bez wołania Mety */
function demoBD(R0){
  const B0 = D.meta_bd || {}, M = mdata();
  if(!B0.pobrano) return B0;
  if(M.first && R0.od <= M.first && R0.to >= M.last) return B0;
  const h = agg(accIn(M.first, M.last)), c = agg(accIn(R0.od, R0.to)), fct = {};
  ['wydatki', 'wyswietlenia', 'klikniecia', 'leady', 'lpv', 'zasieg'].forEach(k => { fct[k] = h[k] ? (c[k] || 0) / h[k] : 0; });
  const sc = arr => (arr || []).map(r => { const o = Object.assign({}, r); Object.keys(fct).forEach(k => { if(typeof o[k] === 'number') o[k] = k === 'wydatki' ? Math.round(o[k] * fct[k] * 100) / 100 : Math.round(o[k] * fct[k]); }); return o; });
  return Object.assign({}, B0, {wiek_plec:sc(B0.wiek_plec), platforma:sc(B0.platforma), urzadzenie:sc(B0.urzadzenie), region:sc(B0.region), uwaga:'Dane przykładowe (tryb demo): podziały przeliczone lokalnie proporcjonalnie do wybranego zakresu, bez zapytań do Mety.'});
}
function tOdbiorcy(){
  const R0 = rng(), RB = D.meta_rbd || {}, demo = mkDemo(), match = !demo && RB.pobrano && RB.od === R0.od && RB.do === R0.to, B = demo ? demoBD(R0) : (match ? RB : (D.meta_bd || {}));
  const btn = demo
    ? `<div class="mk3-card" style="padding:var(--sp-3) var(--sp-5)"><span class="note">W trybie demo dane są przykładowe. Podziały dla wybranego zakresu (<b>${dfmt(R0.od)}${R0.n > 1 ? ' do ' + dfmt(R0.to) : ''}</b>) przeliczam lokalnie z danych demo, bez pytania Mety i bez kosztów.</span> <button class="btn" data-mkrange="1" style="margin-left:8px">Pobierz podziały dla tego zakresu</button>${S.mkRBerr ? `<div class="note" style="margin-top:6px">${esc(S.mkRBerr)}</div>` : ''}</div>`
    : `<div class="mk3-card" style="padding:var(--sp-3) var(--sp-5)"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><span class="note">${match ? 'Podziały dla zakresu <b>' + dfmt(R0.od) + (R0.n > 1 ? ' do ' + dfmt(R0.to) : '') + '</b>.' : 'Podziały wiek, płeć, miejsca i urządzenia dotyczą <b>całej historii konta</b>, bo Meta nie podaje ich dziennie. Dla wybranego zakresu pobierz je osobno.'}</span><button class="btn pri" data-mkrange="1" ${S.mkRB ? 'disabled' : ''}>${S.mkRB ? 'Pobieram z Mety...' : 'Pobierz podziały dla tego zakresu'}</button></div>${S.mkRBerr ? `<div class="note" style="color:var(--bad);margin-top:6px">${esc(S.mkRBerr)}</div>` : ''}</div>`;
  if(!B.pobrano) return dayTop() + btn + empty('Brak podziałów', 'Kliknij Odśwież u góry albo pobierz podziały dla zakresu.');
  const W = (B.wiek_plec || []).map(r => Object.assign({}, r, der(r))), P = (B.platforma || []).map(r => Object.assign({}, r, der(r))), U = (B.urzadzenie || []).map(r => Object.assign({}, r, der(r))), G = (B.region || []).map(r => Object.assign({}, r, der(r)));
  const bd = S.mk.bd, metr = bd === 'cpl' ? 'cpl' : bd === 'wydatki' ? 'wydatki' : 'leady';
  const ages = Array.from(new Set(W.map(r => r.wiek))).sort(), agesL = ages.map(a => a === 'Unknown' ? 'nieznany' : a), pl = Array.from(new Set(W.map(r => r.plec)));
  const mat = ages.map(a => pl.map(p => { const r = W.filter(x => x.wiek === a && x.plec === p); if(!r.length) return null; return agg(r)[metr]; }));
  const pr = P.map(p => [(PLAT[p.platforma] || p.platforma || '') + ' · ' + (POZ[p.pozycja] || p.pozycja || ''), p.leady || 0, p.wydatki]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 10);
  return dayTop() + btn + `<div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><h3>Wiek × płeć</h3><div class="tabs">${[['leady', 'Zgłoszenia'], ['wydatki', 'Wydatki'], ['cpl', 'Koszt zgłoszenia']].map(t => `<button data-mkbd="${t[0]}" class="${bd === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div></div>${W.length ? heat(agesL, pl.map(p => PLEC[p] || p), mat, {fmt:v => metr === 'leady' ? num(v) : zl(v), low:metr === 'cpl', name:{leady:'Zgłoszenia', wydatki:'Wydatki', cpl:'Koszt zgłoszenia'}[metr]}) : empty('Brak podziału', esc(cleanN(B.uwaga) || 'Meta nie zwróciła podziału wiek/płeć.'))}</div>
  <div class="two"><div class="mk3-card"><h3>Miejsca wyświetleń: zgłoszenia</h3>${P.length ? hbars(pr.map(r => [r[0], r[1], zl(r[2])]), {lw:220, name:'Zgłoszenia', subl:'Wydatki'}) : empty('Brak podziału', esc(cleanN(B.uwaga) || ''))}</div>
  <div class="mk3-card"><h3>Urządzenia</h3>${U.length ? table([['Urządzenie', r => esc(({android_smartphone:'Android (telefon)', iphone:'iPhone', ipad:'iPad', desktop:'Komputer', android_tablet:'Android (tablet)', other:'Inne'})[r.urzadzenie] || r.urzadzenie)], ['Wydatki', r => zl(r.wydatki)], ['Klikalność', r => fm('ctr', r.ctr)], ['Zgłoszenia', r => num(r.leady)], ['Koszt zgłoszenia', r => fm('cpl', r.cpl)]], U.sort((a, b) => b.wydatki - a.wydatki)) : empty('Brak podziału', '')}</div></div>
  <div class="mk3-card"><h3>Regiony</h3>${G.length ? table([['Region', r => esc(String(r.region || '').replace(/\s*Voivodeship$/i, ' (województwo)'))], ['Wydatki', r => zl(r.wydatki)], ['Wyświetlenia', r => num(r.wyswietlenia)], ['Zgłoszenia', r => num(r.leady)], ['Koszt zgłoszenia', r => fm('cpl', r.cpl)]], G.sort((a, b) => b.wydatki - a.wydatki).slice(0, 20)) : empty('Brak podziału na regiony', '')}</div>${B.uwaga ? `<p class="note">${esc(cleanN(B.uwaga))}</p>` : ''}`;
}

/* ---------- Kalendarz i dni tygodnia ---------- */
function tKalendarz(){
  const R0 = rng(), M0 = mdata(), L = accIn(R0.od, R0.to).filter(x => x.wydatki > 0);
  if(!L.length) return dayTop() + emptyRange();
  const dn = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
  const by = dn.map((_, k) => agg(L.filter(x => wdIdx(x.d) === k))), cnt = dn.map((_, k) => new Set(L.filter(x => wdIdx(x.d) === k).map(x => x.d)).size);
  const maxS = Math.max(1, ...L.map(x => x.wydatki)), first = L[0].d, last = L[L.length - 1].d;
  const weeks = {}; L.forEach(x => { (weeks[weekKey(x.d)] = weeks[weekKey(x.d)] || Array(7).fill(null))[wdIdx(x.d)] = x; });
  const wk = Object.keys(weeks).sort();
  /* skuteczność rozmów wg dnia tygodnia (rozmowy odbyte i klienci z dni zakresu) */
  const cvd = dn.map((_, k) => { let o = 0, c = 0, any = false; const lo = M0.first && M0.first > R0.od ? M0.first : R0.od, hi = R0.to > TODAY() ? TODAY() : R0.to; for(let d = lo; d <= hi; d = addDays(d, 1)){ if(wdIdx(d) !== k) continue; const x = fnR(d, d); if(x && x.odb != null){ any = true; o += x.odb; c += x.kl || 0; } } return any ? {o, c} : null; });
  return dayTop() + `<div class="two"><div class="mk3-card"><h3>Średnie wydatki wg dnia tygodnia (dni z wydatkami)</h3>${barC(dn, by.map((a, k) => cnt[k] ? Math.round(a.wydatki / cnt[k]) : 0), {fmt:zl, name:'Średnie wydatki', heads:WDF})}</div><div class="mk3-card"><h3>Średnio zgłoszeń wg dnia tygodnia</h3>${barC(dn, by.map((a, k) => cnt[k] ? +((a.leady || 0) / cnt[k]).toFixed(1) : 0), {color:'var(--info)', fmt:v => dec(v, 1), name:'Średnio zgłoszeń', heads:WDF})}</div>
  <div class="mk3-card"><h3>Koszt zgłoszenia wg dnia tygodnia</h3>${barC(dn, by.map(a => a.cpl == null ? 0 : Math.round(a.cpl)), {fmt:zl, color:'var(--info)', name:'Koszt zgłoszenia', heads:WDF})}</div><div class="mk3-card"><h3>Klikalność wg dnia tygodnia</h3>${barC(dn, by.map(a => a.ctr == null ? 0 : +a.ctr.toFixed(2)), {fmt:v => dec(v, 1) + '%', color:'var(--ok)', name:'Klikalność', heads:WDF})}</div></div>
  ${cvd.some(Boolean) ? `<div class="mk3-card"><h3>Skuteczność rozmów wg dnia tygodnia</h3><div class="sub">Nowi klienci przez odbyte rozmowy w dniach zakresu. Przy mniej niż ${NFPM.minTrials()} rozmowach przy wyniku stoi dopisek „mała próba”.</div>${table([['Dzień tygodnia', (r, i) => r.n], ['Rozmowy odbyte', r => r.o == null ? '–' : num(r.o)], ['Nowi klienci', r => r.c == null ? '–' : num(r.c)], ['Skuteczność rozmów', r => r.o == null ? '–' : convCell(r.c, r.o)]], dn.map((n, k) => ({n, o:cvd[k] ? cvd[k].o : null, c:cvd[k] ? cvd[k].c : null})))}</div>` : ''}
  <div class="mk3-card"><h3>Kalendarz aktywności (wydatki dzienne)</h3><div class="sub">${esc(dfmt(first))} do ${esc(dfmt(last))}. Im ciemniejszy kwadrat, tym więcej wydane danego dnia. Kliknięcie otwiera dzień.</div>
  <div style="overflow:auto"><div class="mk3-cal" style="grid-template-columns:34px repeat(${wk.length},16px)">${dn.map((d, i) => `<div style="grid-row:${i + 1};grid-column:1;line-height:16px">${d}</div>`).join('')}${wk.map((w, ci) => weeks[w].map((x, ri) => `<div class="c" ${x ? `data-mkday="${x.d}"` : ''} ${x ? NFPTip.attr({h: NFPTip.day(x.d), rows: [{c: 'var(--or)', l: 'Wydatki', v: zl(x.wydatki)}, {l: 'Zgłoszenia', v: num(x.leady || 0)}]}) : ''} style="grid-row:${ri + 1};grid-column:${ci + 2};${x ? `background:rgba(255,122,0,${(.12 + .63 * x.wydatki / maxS).toFixed(3)})` : ''}"></div>`).join('')).join('')}</div></div></div>`;
}

/* ---------- Porównanie okresów ---------- */
function cmpRanges(){
  const R0 = rng(); const cm = S.mk.cmp; if(cm && cm.A && cm.B && okDate(cm.A.od) && okDate(cm.A.to) && okDate(cm.B.od) && okDate(cm.B.to)) return cm;
  const aTo = addDays(R0.od, -1), aOd = addDays(aTo, -(R0.n - 1));
  return {A:{od:aOd, to:aTo}, B:{od:R0.od, to:R0.to}};
}
function tPorownanie(){
  const c = cmpRanges();
  const inp = (id, v) => `<input type="date" id="${id}" value="${v}" style="padding:5px 8px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--bg);color:var(--ink)">`;
  const a = agg(accIn(c.A.od, c.A.to)), b = agg(accIn(c.B.od, c.B.to));
  const ks = ['wydatki', 'wyswietlenia', 'klikniecia', 'ctr', 'cpc', 'cpm', 'lpv', 'leady', 'cpl', 'cvr'];
  const cA = campaignAgg(c.A.od, c.A.to), cB = campaignAgg(c.B.od, c.B.to), names = Array.from(new Set(cA.concat(cB).filter(x => x.wydatki > 0).map(x => x.nazwa)));
  const gA = n => cA.find(x => x.nazwa === n) || agg([]), gB = n => cB.find(x => x.nazwa === n) || agg([]);
  const sa = srcStats(c.A.od, c.A.to).s, sb = srcStats(c.B.od, c.B.to).s;
  const fa = fnR(c.A.od, c.A.to), fb = fnR(c.B.od, c.B.to), ca = fa ? convObj(fa.kl, fa.odb) : null, cb = fb ? convObj(fb.kl, fb.odb) : null;
  const lab = r => dfmt(r.od) + (r.od === r.to ? '' : ' do ' + dfmt(r.to));
  const pctRow = (nm, va, vb, low) => { const p = va != null && va !== 0 && vb != null ? (vb / va - 1) * 100 : null; return `<tr><td>${nm}</td><td>${va == null ? '–' : num(va)}</td><td>${vb == null ? '–' : num(vb)}</td><td>${p == null ? '–' : `<span class="pill gr">${pc(p)}%</span>`}</td></tr>`; };
  return `<div class="mk3-card"><h3>Porównanie dwóch zakresów dat</h3><div class="sub">Ustaw dowolne dwa zakresy (też pojedyncze dni, ustawiając to samo „Od” i „Do”).</div>
  <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center"><span><b>A:</b> ${inp('mkAod', c.A.od)} do ${inp('mkAto', c.A.to)}</span><span><b>B:</b> ${inp('mkBod', c.B.od)} do ${inp('mkBto', c.B.to)}</span></div>
  <div class="mk3-bar" style="margin-top:8px"><button class="mk3-sm" data-mkcmp="prev">A = okres tuż przed B</button><button class="mk3-sm" data-mkcmp="yoy">A = ten sam okres rok wcześniej</button><button class="mk3-sm" data-mkcmp="cur">B = bieżący zakres z paska</button></div>
  <div style="overflow:auto"><table style="margin-top:10px"><tr><th>Metryka</th><th>A: ${lab(c.A)}</th><th>B: ${lab(c.B)}</th><th>Zmiana</th></tr>${ks.map(k => { const p = a[k] != null && a[k] !== 0 && b[k] != null ? (b[k] / a[k] - 1) * 100 : null, good = p == null ? null : LOWGOOD[k] ? p <= 0 : p >= 0; return `<tr><td>${K[k][0]}</td><td>${fm(k, a[k])}</td><td>${fm(k, b[k])}</td><td>${p == null ? '–' : `<span class="pill ${k === 'wydatki' ? 'gr' : good ? 'up' : 'dn'}">${pc(p)}%</span>`}</td></tr>`; }).join('')}
  ${SRC_KEYS.map(k => `<tr><td><i class="dot" style="background:${SRC[k]}"></i>Zgłoszenia: ${k}</td><td>${num(sa[k].leady)}</td><td>${num(sb[k].leady)}</td><td>${sa[k].leady ? `<span class="pill gr">${pc((sb[k].leady / sa[k].leady - 1) * 100)}%</span>` : '–'}</td></tr>`).join('')}
  ${pctRow('Rozmowy umówione', fa && fa.umow, fb && fb.umow)}${pctRow('Rozmowy odbyte', fa && fa.odb, fb && fb.odb)}${pctRow('Nowi klienci', fa && fa.kl, fb && fb.kl)}
  <tr><td><b>Skuteczność rozmów</b></td><td>${ca ? esc(ca.main) : '–'}<br><span class="note">${ca ? esc(ca.sub) : ''}</span></td><td>${cb ? esc(cb.main) : '–'}<br><span class="note">${cb ? esc(cb.sub) : ''}</span></td><td>${ca && cb && ca.ok && cb.ok ? `<span class="pill ${cb.pct >= ca.pct ? 'up' : 'dn'}">${cb.pct >= ca.pct ? '+' : '−'}${pf(Math.abs(cb.pct - ca.pct))} p.p.</span>` : '<span class="mk3-mut">za mało rozmów na porównanie</span>'}</td></tr></table></div></div>
  <div class="mk3-card"><h3>Kampanie w obu zakresach</h3>${names.length ? table([['Kampania', n => esc(n)], ['Wydatki A', n => zl(gA(n).wydatki)], ['Wydatki B', n => zl(gB(n).wydatki)], ['Zgłoszenia A', n => num(gA(n).leady)], ['Zgłoszenia B', n => num(gB(n).leady)], ['Koszt zgłoszenia A', n => fm('cpl', gA(n).cpl)], ['Koszt zgłoszenia B', n => fm('cpl', gB(n).cpl)]], names) : empty('Brak kampanii w tych zakresach', 'Wybierz zakresy z wydatkami.')}</div>`;
}

/* ---------- Raport AI ---------- */
/* tryb demo: raport zbudowany regułami z danych (bez płatnego wywołania modelu) */
function ruleReport(){
  const f = filtered(), t = f.tot, R0 = f.R, fr = fnR(R0.od, R0.to), cv = fr ? convObj(fr.kl, fr.odb) : null;
  const C = campaignAgg().filter(c => c.wydatki > 0), ref = t.cpl;
  const up = C.filter(c => verdictOf(c, ref)[1] === 'up'), opt = C.filter(c => verdictOf(c, ref)[1] === 'wa'), zero = C.filter(c => verdictOf(c, ref)[1] === 'dn'), fat = fatigueAds();
  const rep = {
    podsumowanie:strip(`${whenTxt()} wydano ${zl(t.wydatki)} na reklamy` + (t.leady ? ` i pozyskano ${num(t.leady)} zgłoszeń z reklam po ${zl2(t.cpl)}.` : '.') + (cv && cv.den > 0 ? ` Skuteczność rozmów sprzedażowych: ${cv.main} (${cv.sub}).` : '')),
    ustalenia:insights().map(strip),
    rekomendacje:[].concat(up.length ? ['Zwiększ budżet w kampaniach: ' + up.map(c => c.nazwa + ' (' + zl2(c.cpl) + ' za zgłoszenie)').join(', ') + '.'] : [], opt.length ? ['Zoptymalizuj kreacje i grupy odbiorców w: ' + opt.map(c => c.nazwa).join(', ') + '.'] : [], zero.length ? ['Sprawdź pomiar albo wyłącz: ' + zero.map(c => c.nazwa).join(', ') + ' (wydatki bez zgłoszeń).'] : [], fat.length ? ['Odśwież kreację „' + fat[0].nazwa + '” (częstotliwość ' + dec(fat[0].freq, 1) + ').'] : [], ['Porównaj skuteczność rozmów wg źródła i kampanii w zakładkach „Źródła leadów” i „Kampanie”, zanim przesuniesz budżet.']),
    ryzyka:[].concat(cv && cv.small ? ['Skuteczność rozmów (' + cv.main + ') liczona z małej próby: ' + cv.den + ' odbytych rozmów.'] : [], ['To przykład z danych demo. Płatny raport AI (Claude czyta dane Mety i pisze analizę) uruchamia się na żądanie poza trybem demo.'])
  };
  return rep;
}
function tRaportAI(){
  const demo = mkDemo(), R0 = rng(), R2 = demo ? ruleReport() : D.mreport;
  return `<div class="mk3-card"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><div><h3>Raport marketingowy ${demo ? '(przykład)' : 'AI'}</h3><div class="sub">${demo ? 'Przykład zbudowany regułami z danych demo, bez wywołania modelu. Płatny raport AI uruchamia się na żądanie poza trybem demo.' : R2 ? 'Wygenerowany ' + esc(ago(R2.t)) + '. Oparty wyłącznie na pobranych danych Mety.' : 'Claude przeczyta dane Mety i napisze podsumowanie, ustalenia, rekomendacje i ryzyka, każda liczba ze wskazanym plikiem.'} Zakres analizy: <b>${dfmt(R0.od)}${R0.n > 1 ? ' do ' + dfmt(R0.to) : ''}</b> (z paska zakresu).</div></div>${demo ? '' : `<button class="btn pri" data-mkrep="1" ${S.mkBusy ? 'disabled' : ''}>${S.mkBusy ? 'Claude analizuje...' : 'Wygeneruj raport dla zakresu'}</button>`}</div>
  ${R2 ? `<h3 style="margin-top:14px">Podsumowanie</h3><p>${esc(R2.podsumowanie || '')}</p>${[['Ustalenia', R2.ustalenia], ['Rekomendacje (kolejność działania)', R2.rekomendacje], ['Ryzyka i luki w danych', R2.ryzyka]].map(([t, a]) => `<h3 style="margin-top:14px">${t}</h3><ul>${(a || []).map(x => '<li>' + esc(String(x).replace(/\bnull\b/gi, 'brak danych')) + '</li>').join('')}</ul>`).join('')}` : ''}</div>`;
}

const TAB_FN = {przeglad:tPrzeglad, zrodla:tZrodla, dni:tDni, miesiace:tMiesiace, kampanie:tKampanie, reklamy:tReklamy, lejek:tLejek, odbiorcy:tOdbiorcy, kalendarz:tKalendarz, porownanie:tPorownanie, raportai:tRaportAI};
function pgCentrumPro(){
  window.__csv = {};
  const run = D.job && D.job.stan === 'trwa', M = mdata();
  const miss = !M.hasDaily ? `<div class="empty" style="margin-bottom:12px"><b>${run ? 'Pobieram dane dzienne z Mety...' : 'Dane dzienne z podziałem na platformy nie są jeszcze pobrane.'}</b><br>${run ? 'Raporty uzupełnią się same po zakończeniu pobierania (kilka minut).' : 'Kliknij Odśwież u góry. Do tego czasu liczby bazują na dostępnych sumach.'}</div>` : '';
  if(!TAB_FN[S.mk.tab]) S.mk.tab = 'przeglad';
  const sym = S.mk.tab === 'symulator';
  let body; try { body = TAB_FN[S.mk.tab](); } catch(e){ body = head('Nie udało się zbudować raportu', esc(e.message)); console.error(e); }
  let sent = ''; if(!sym && S.mk.tab !== 'raportai'){ try { sent = sentenceCard(); } catch(e){ console.error(e); } }
  return head(TITLES[S.page] || 'Centrum Marketingu', 'Studio analityczne Meta Ads: konto ' + esc(D.meta_daily.nazwa) + ' (' + esc(D.meta_daily.konto) + '). Analiza dowolnego dnia lub zakresu dni. ' + mkStamp()) + (sym ? '' : metaOstrzezenie() + miss + sent + rangeBar()) +
  body; /* zakładki są teraz osobnymi pozycjami lewego menu (Marketing), pasek zakładek zniknął */
}
['przeglad','zrodla','dni','miesiace','kampanie','reklamy','lejek','odbiorcy','kalendarz','porownanie','symulator','raportai'].forEach(k => { ROUTES['mk-' + k] = () => { S.mk.tab = k; return pgCentrumPro(); }; });

/* ---------- obsługa zdarzeń ---------- */
function mkSetRange(od, to, preset){ S.mk.preset = preset || 'custom'; S.mk.od = od; S.mk.to = to; S.mk.cmp = null; S.mk.openW = undefined; }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-mktab],[data-mkpreset],[data-mkshift],[data-mkday],[data-mkcmp],[data-mkrange],[data-mksort],[data-mkhm],[data-mklvl],[data-mkbd],[data-mkrep],[data-csv],[data-mkmetric],[data-mkwk],[data-mkopen],[data-mkcamp],[data-mkopencamp],[data-mkad]'); if(!t) return;
  const d = t.dataset;
  /* wiersz dnia w tabeli „Dni” otwiera dzień, ale przycisk strzałki tygodnia tylko rozwija */
  if(d.mkpreset){ const r = presetRange(d.mkpreset); mkSetRange(r[0], r[1], d.mkpreset); }
  else if(d.mkshift){ const R0 = rng(), n = R0.n * (+d.mkshift); mkSetRange(addDays(R0.od, n), addDays(R0.to, n), 'custom'); }
  else if(d.mkday){ mkSetRange(d.mkday, d.mkday, 'custom'); if(!/^mk-/.test(S.page)){ S.page = 'mk-dni'; location.hash = S.page; } }
  else if(d.mkcmp){ const R0 = rng(), c = cmpRanges(); if(d.mkcmp === 'prev'){ const aTo = addDays(c.B.od, -1); S.mk.cmp = {A:{od:addDays(aTo, -(dBetween(c.B.od, c.B.to))), to:aTo}, B:c.B}; } else if(d.mkcmp === 'yoy'){ const sh = x => { const dt = toD(x); dt.setFullYear(dt.getFullYear() - 1); return iso(dt); }; S.mk.cmp = {A:{od:sh(c.B.od), to:sh(c.B.to)}, B:c.B}; } else S.mk.cmp = {A:c.A, B:{od:R0.od, to:R0.to}}; }
  else if(d.mkrange){ mkRangeBd(); return; }
  else if(d.mksort){ if(S.mk.sort === d.mksort) S.mk.dir *= -1; else { S.mk.sort = d.mksort; S.mk.dir = -1; } }
  else if(d.mkhm) S.mk.hm = d.mkhm; else if(d.mklvl) S.mk.lvl = d.mklvl; else if(d.mkbd) S.mk.bd = d.mkbd;
  else if(d.mkmetric) S.mk.metric = d.mkmetric;
  else if(d.mkwk){ const m = dniModel(), o = Object.assign({}, openWeeks(m)); if(o[d.mkwk]) delete o[d.mkwk]; else o[d.mkwk] = 1; S.mk.openW = o; }
  else if(d.mkopen){ const m = dniModel(), o = {}; if(d.mkopen === 'all') m.wkeys.forEach(k => o[k] = 1); S.mk.openW = o; }
  else if(d.mkcamp){ const o = Object.assign({}, S.mk.openC || {}); if(o[d.mkcamp]) delete o[d.mkcamp]; else o[d.mkcamp] = 1; S.mk.openC = o; }
  else if(d.mkad){ const o = Object.assign({}, S.mk.openAd || {}); if(o[d.mkad]) delete o[d.mkad]; else o[d.mkad] = 1; S.mk.openAd = o; }
  else if(d.mkopencamp){ const o = {}; if(d.mkopencamp === 'all'){ campaignAgg().filter(c => c.wydatki > 0).forEach(c => o[c.id] = 1); adsIn().ads.forEach(a => { o['z:' + (a.zestaw_id || a.zestaw || '?')] = 1; }); } S.mk.openC = o; }
  else if(d.mkrep){ mkReport(); return; }
  else if(d.csv){ const c = window.__csv[d.csv]; const q = v => { if(v == null || (typeof v === 'number' && !isFinite(v))) return ''; let x = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v); if(typeof v !== 'number' && /^[=+\-@\t\r]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; }; const txt = '﻿' + [c.head].concat(c.rows).map(r => r.map(q).join(';')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], {type:'text/csv;charset=utf-8'})); a.download = 'nfp-meta-' + c.name + '-' + TODAY() + '.csv'; a.click(); return; }
  mkSave(); render();
  if(d.mksort && !e.detail){ const th2 = document.querySelector('th[data-mksort="' + d.mksort + '"]'); if(th2) th2.focus(); } /* fokus po sortowaniu klawiaturą wraca na nagłówek */
});
document.addEventListener('keydown', e => { if((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('th[data-mksort],tr[data-mkday]')){ e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => {
  const id = e.target.id, v = e.target.value; let ok = true;
  const okD = okDate(v);
  if(/^(mkOd|mkTo|mk[AB](od|to))$/.test(id) && !okD){ render(); return; }
  if(id === 'mkLej') S.mk.lejek = v;
  else if(id === 'mkMin') S.mk.minspend = Math.max(0, +v || 0);
  else if((id === 'mkOd' || id === 'mkTo') && okD){ const R0 = rng(); mkSetRange(id === 'mkOd' ? v : R0.od, id === 'mkTo' ? v : R0.to, 'custom'); if(S.mk.od > S.mk.to){ const x = S.mk.od; S.mk.od = S.mk.to; S.mk.to = x; } }
  else if(/^mk[AB](od|to)$/.test(id) && okD){ const c = cmpRanges(), w = id[2], f = id.slice(3); const n = {A:Object.assign({}, c.A), B:Object.assign({}, c.B)}; n[w][f] = v; if(n[w].od > n[w].to){ const x = n[w].od; n[w].od = n[w].to; n[w].to = x; } S.mk.cmp = n; }
  else ok = false;
  if(!ok) return;
  const keep = document.activeElement === e.target;
  mkSave(); render();
  if(keep){ const n = document.getElementById(id); if(n) n.focus(); }
});
async function mkReport(){ if(mkDemo()) return; const R0 = rng(); S.mkBusy = true; render(); try { await post('/api/mreport', {od:R0.od, do:R0.to}); await load(); } catch(err){} S.mkBusy = false; render(); }
async function mkRangeBd(){
  if(mkDemo()){ S.mkRBerr = 'W trybie demo dane są przykładowe: podziały są przeliczone lokalnie dla wybranego zakresu, Meta nie jest pytana.'; render(); return; }
  const R0 = rng(); S.mkRB = true; S.mkRBerr = ''; render(); try { const r = await post('/api/mrange', {od:R0.od, do:R0.to}); if(r.blad) S.mkRBerr = r.blad; await load(); } catch(err){ S.mkRBerr = 'Błąd połączenia z serwerem panelu.'; } S.mkRB = false; render();
}

/* ---------- dopasowanie szerokich tabel: mniej ważne kolumny chowają się, gdy tabela nie mieści się na ekranie ---------- */
(function(){
  const KEEP = /^(wydatki|zgłoszenia|koszt zgłoszenia|klikalność|status|werdykt|skuteczność|klienci|nowi klienci|miesiąc|okres|dzień|źródło|pozycja|kampania)/i;
  let busy = false, all = false;
  function fit(){
    if(busy) return; busy = true;
    try {
      document.querySelectorAll('.mk3-card table').forEach(tb => { try {
        const rows = [...tb.rows]; if(!rows.length) return;
        const hd = [...rows[0].cells], n = hd.length;
        rows.forEach(r => [...r.cells].forEach(c => c.style.display = ''));
        const box = tb.parentElement; if(!box) return;
        let note = box.querySelector(':scope > .mk3-colnote'); if(note) note.remove();
        if(all) { return; }
        const fitsNow = () => tb.getBoundingClientRect().width <= box.clientWidth + 2 && tb.scrollWidth <= box.clientWidth + 2;
        if(fitsNow()) return;
        tb.classList.remove('mk3-tight');
        const hidden = [];
        for(let i = n - 1; i > 0 && !fitsNow(); i--){
          const t = (hd[i].innerText || '').trim();
          if(KEEP.test(t)) continue;
          rows.forEach(r => { if(r.cells.length === n) r.cells[i].style.display = 'none'; });
          hidden.push(t.toLowerCase());
        }
        if(!fitsNow()) tb.classList.add('mk3-tight');
        if(!fitsNow()){
          const K2 = /^(kampania|zgłoszenia|koszt zgłoszenia|skuteczność|klienci|nowi klienci|miesiąc|okres|dzień|pozycja|status|wydatki|źródło|urządzenie|werdykt)/i;
          for(let i = n - 1; i > 0 && !fitsNow(); i--){
            const t = (hd[i].innerText || '').trim();
            if(K2.test(t) || hd[i].style.display === 'none') continue;
            rows.forEach(r => { if(r.cells.length === n) r.cells[i].style.display = 'none'; });
            hidden.push(t.toLowerCase());
          }
        }
        if(hidden.length){
          const d = document.createElement('div'); d.className = 'mk3-colnote note';
          d.innerHTML = 'Ukryto kolumny, które nie mieszczą się na ekranie: ' + hidden.reverse().join(', ') + '. <a class="lnk" data-mkallcols="1">Pokaż wszystkie kolumny</a> (tabela będzie się przewijać).';
          box.insertBefore(d, tb);
        }
      } catch(e){ console.error('fit', e); } });
    } finally { busy = false; }
  }
  let t = null; const sched = () => { clearTimeout(t); t = setTimeout(() => { fit(); setTimeout(fit, 350); setTimeout(fit, 1000); }, 60); };
  document.addEventListener('click', e => { const a = e.target.closest('[data-mkallcols]'); if(a){ all = !all; fit(); } });
  window.addEventListener('resize', sched);
  new MutationObserver(m => { if(!busy && m.some(x => [...x.addedNodes].some(n => !(n.classList && n.classList.contains('mk3-colnote'))))) sched(); }).observe(document.documentElement, {childList: true, subtree: true});
})();
