'use strict';
/* Funkcje „centrum dowodzenia" (wersja 3): zdanie powitalne, cel miesiąca, wiekowanie należności, przypomnienia,
   klikalne kafle sprzedaży z wykresem, deale zagrożone, tablica leadów z przeciąganiem.
   Korzysta z helperów app.js i finanse.js (buildSeries, fnSum, fnRange, fnBreak, fnToday, zl, num, esc, R, fInv, isOpen, pozostalo, titleOf, ...).
   Wszystko liczone z D.demo / D.notion (tryb demo) albo z prawdziwych wierszy Notion i Mety. Styl z prefiksem hm-. */

const HMS = {
  metric: store.get('hm_metric', 'leady'),
  over: {},      /* url szansy -> etap nadany przeciąganiem (tylko pamięć strony, bez zapisu do Notion) */
  exp: {},       /* rozwinięte kolumny tablicy */
  sent: {},      /* url faktury -> true: przypomnienie oznaczone jako wysłane (tylko podgląd) */
  rem: null,     /* faktura w trakcie potwierdzania */
  drag: null,
  toastT: null
};
if(!['leady', 'zapisy', 'klienci', 'zakontraktowane'].includes(HMS.metric)) HMS.metric = 'leady';

/* ---------- wspólne ---------- */
let hmCache = {d: null, s: null, v: null};
function hmSeries(){ const ck = VATM + '|' + (CFG.realizacja || 0) + '|' + CFG.prowSprz + '|' + CFG.prowSetter; if(hmCache.d !== D || !hmCache.s || hmCache.v !== ck){ hmCache = {d: D, s: buildSeries(), v: ck}; } return hmCache.s; } /* klucz zawiera tryb brutto/netto, inaczej cel i wynik liczyły się w różnych trybach */
const hmRef = () => fnToday();
const hmOpenInv = () => fInv().filter(isOpen);
const hmDaysAfter = r => { const t = d10(r['Termin płatności']); return t ? dayDiff(hmRef(), t) : null; };
const hmOverdueInv = () => hmOpenInv().filter(r => (hmDaysAfter(r) || 0) > 0);
const hmFirm = r => { try { return rel(r['Firma'], firmMap()) || ''; } catch(e){ return ''; } };
const hmPct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;

/* ---------- 1. cel miesiąca ---------- */
function hmDefTxt(){ return D && D.demo ? 'Cel przykładowy dla danych demonstracyjnych (około 120% poprzedniego miesiąca).' : 'Cel domyślny: średnia z trzech poprzednich miesięcy, w górę do 10 000 zł.'; }
function hmGoals(){
  const sv = store.get('cele', null) || {};
  /* cel miesiąca wpisujesz w NETTO (decyzja Barta); przeliczam go do aktualnego trybu wyświetlania, żeby procent realizacji się zgadzał w brutto i w netto */
  const w = fnVatNet(nn(sv.wpl)), z = fnVatNet(nn(sv.zak));
  let dw = null, dz = null;
  if(D && D.demo){
    /* cel domyślny w demo: średnia trzech pełnych poprzednich miesięcy, w górę do 10 000 zł */
    const dc = D.demo.stan && D.demo.stan.cele;
    if(dc && dc.wpl > 0 && dc.zak > 0){ dw = fnVat(dc.wpl); dz = fnVat(dc.zak); } else {
    const ST = hmSeries(), t = hmRef();
    let sw = 0, sz = 0, n = 0, y = +t.slice(0, 4), m = +t.slice(5, 7);
    for(let i = 0; i < 3; i++){ m--; if(m < 1){ m = 12; y--; } const c = fnSum(ST, y + '-' + fnPad(m) + '-01', fnMEnd(y, m)); if(c.any && c.s.wplacone > 0){ sw += c.s.wplacone; sz += c.s.zakontraktowane; n++; } }
    if(n){ dw = Math.ceil(sw / n / 1e4) * 1e4; dz = Math.ceil(sz / n / 1e4) * 1e4; }
    }
  }
  return {wpl: w > 0 ? w : dw, zak: z > 0 ? z : dz, wplDef: !(w > 0) && dw != null, zakDef: !(z > 0) && dz != null};
}
function hmGoalCalc(){
  const ST = hmSeries(), t = hmRef(), from = t.slice(0, 8) + '01', c = fnSum(ST, from, t);
  const dim = +fnMEnd(+t.slice(0, 4), +t.slice(5, 7)).slice(8), el = +t.slice(8), left = dim - el;
  const g = hmGoals();
  const one = (cur, goal) => {
    const perDay = el > 0 ? cur / el : 0, forecast = perDay * dim;
    const need = goal > 0 && left > 0 ? Math.max(0, goal - cur) / left : null;
    return {cur, goal, pct: goal > 0 ? cur / goal * 100 : null, forecast, perDay, need, expected: goal > 0 ? goal * el / dim * 1 : null, done: goal > 0 && cur >= goal};
  };
  return {any: c.any, dim, el, left, month: MIES[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4), wpl: one(c.s.wplacone, g.wpl), zak: one(c.s.zakontraktowane, g.zak), g};
}
function hmTempo(o, unit){
  if(!(o.goal > 0)) return '';
  if(o.done) return 'cel osiągnięty';
  if(o.need == null) return 'to ostatni dzień miesiąca, brakuje ' + zl(o.goal - o.cur);
  const up = o.perDay >= o.need;
  return 'tempo ' + zl(o.perDay) + ' dziennie, potrzeba ' + zl(o.need) + ': <b class="' + (up ? 'hm-up' : 'hm-dn') + '">' + (up ? 'wyżej niż potrzeba' : 'niżej niż potrzeba') + '</b>';
}
function hmBar(o, label){
  const p = o.pct == null ? 0 : Math.min(100, o.pct), ex = o.expected != null && o.goal > 0 ? Math.min(100, o.expected / o.goal * 100) : null;
  return `<div class="hm-gl"><div class="hm-gh"><span>${esc(label)}</span><b>${zl(o.cur)}${o.goal > 0 ? ' <i>z ' + zl(o.goal) + ' · ' + Math.round(o.pct) + '%</i>' : ''}</b></div>
    <div class="hm-bar"><i style="width:${p}%"></i>${ex != null ? `<u style="left:${ex}%" title="Gdzie powinniśmy być dziś"></u>` : ''}</div></div>`;
}
function hmGoalBlock(big){
  const c = hmGoalCalc();
  if(!(c.g.wpl > 0) && !(c.g.zak > 0)) return `<div class="hm-goal-in"><div class="hm-gt">Cel miesiąca</div><div class="hm-note">Nie ustawiono celu. <a class="lnk" data-p="stan">Ustaw w Stan i ustawienia</a>.</div>${c.any ? `<div class="hm-note" style="margin-top:6px">Ten miesiąc: wpłacone ${zl(c.wpl.cur)}, zakontraktowane ${zl(c.zak.cur)}.</div>` : ''}</div>`;
  if(!c.any) return `<div class="hm-goal-in"><div class="hm-gt">Cel miesiąca: ${esc(c.month)}</div><div class="hm-note">Brak danych z tego miesiąca, więc postępu nie pokazuję.</div></div>`;
  const fc = c.wpl.goal > 0 ? `Prognoza końca miesiąca: <b>${zl(c.wpl.forecast)}</b> wpłaconych (${Math.round(c.wpl.forecast / c.wpl.goal * 100)}% celu)` : '';
  const fz = c.zak.goal > 0 ? `zakontraktowanych ${zl(c.zak.forecast)} (${Math.round(c.zak.forecast / c.zak.goal * 100)}%)` : '';
  return `<div class="hm-goal-in${big ? ' hm-big' : ''}"><div class="hm-gt">Cel miesiąca: ${esc(c.month)} <span class="hm-note">dzień ${c.el} z ${c.dim}</span></div>
    ${c.wpl.goal > 0 ? hmBar(c.wpl, 'Wpłacone') : ''}${c.zak.goal > 0 ? hmBar(c.zak, 'Zakontraktowane') : ''}
    <div class="hm-gf">${[fc, fz].filter(Boolean).join(', ')}${c.wpl.goal > 0 || c.zak.goal > 0 ? '.' : ''}</div>
    ${c.wpl.goal > 0 ? `<div class="hm-gf">Wpłacone: ${hmTempo(c.wpl)}.</div>` : ''}${c.zak.goal > 0 ? `<div class="hm-gf">Zakontraktowane: ${hmTempo(c.zak)}.</div>` : ''}
    ${(c.g.wplDef || c.g.zakDef) ? `<div class="hm-note" style="margin-top:6px">${hmDefTxt()} Zmienisz go w <a class="lnk" data-p="stan">Stan i ustawienia</a>.</div>` : ''}</div>`;
}
function hmSideBlock(){
  const c = hmGoalCalc();
  if(!(c.g.wpl > 0) && !(c.g.zak > 0)) return `<div class="hm-gt">Cel miesiąca</div><div class="hm-note">Nie ustawiono. <a class="lnk" data-p="stan">Ustaw cel</a></div>`;
  if(!c.any) return `<div class="hm-gt">Cel miesiąca</div><div class="hm-note">Brak danych z tego miesiąca.</div>`;
  const tp = c.wpl.goal > 0 ? c.wpl : c.zak;
  const ln = tp.done ? 'cel osiągnięty' : tp.need == null ? 'ostatni dzień miesiąca' : (tp.perDay >= tp.need ? 'tempo wyżej niż potrzeba' : 'tempo niżej niż potrzeba');
  const cls = tp.done || (tp.need != null && tp.perDay >= tp.need) ? 'hm-up' : 'hm-dn';
  return `<div class="hm-gt">Cel miesiąca <span class="hm-note">${esc(MIES[+hmRef().slice(5, 7) - 1].toLowerCase())}, dzień ${c.el}/${c.dim}</span></div>
    ${c.wpl.goal > 0 ? hmBar(c.wpl, 'Wpłacone') : ''}${c.zak.goal > 0 ? hmBar(c.zak, 'Zakontraktowane') : ''}
    <div class="hm-gf">Prognoza końca miesiąca: <b>${zl(tp.forecast)}</b> (${Math.round(tp.forecast / tp.goal * 100)}% celu). <b class="${cls}">${ln}</b>.</div>
    <a class="lnk hm-gmore" data-p="finanse">Szczegóły w Finansach</a>`;
}
function hmSide(){
  const aside = document.querySelector('aside'); if(!aside) return;
  let el = document.getElementById('hmGoal');
  if(!el){ el = document.createElement('div'); el.id = 'hmGoal'; el.className = 'hm-goal'; const nv = aside.querySelector('nav'); if(nv) aside.insertBefore(el, nv); else aside.appendChild(el); }
  el.style.display = 'none'; el.innerHTML = ''; /* widżet celu w panelu bocznym usunięty na życzenie właściciela; cel jest w Dashboardzie głównym, Finansach i Sprzedaży */
}
const hmNet = x => VATM === 'netto' ? x : x / (1 + VAT_RATE); /* g.wpl/g.zak są w aktualnym trybie; pole celu jest zawsze w NETTO, więc przykładową wartość pokazuję netto */
function hmCeleForm(){
  const sv = store.get('cele', null) || {}, g = hmGoals();
  return `<label>Cel miesiąca: wpłacone (zł netto)<input type="number" min="0" id="hmCelW" value="${sv.wpl > 0 ? sv.wpl : ''}" placeholder="${g.wpl > 0 ? 'domyślnie ' + Math.round(hmNet(g.wpl)) : 'np. 50000'}"></label>
  <label>Cel miesiąca: zakontraktowane (zł netto)<input type="number" min="0" id="hmCelZ" value="${sv.zak > 0 ? sv.zak : ''}" placeholder="${g.zak > 0 ? 'domyślnie ' + Math.round(hmNet(g.zak)) : 'np. 65000'}"></label>`;
}

/* ---------- 2. szanse: ryzyko, tablica ---------- */
const HM_CLOSED = /Wygrana|Przegrana|Wstrzymana/;
const hmStage = r => HMS.over[r.url] || r['Etap'] || 'Bez etapu';
const hmVal = r => fnVatSz(nn(r['Wartość PLN']) ?? nn(r['Wartość netto']) ?? 0);
function hmLastActs(){
  const m = {}, t = hmRef();
  R('aktywnosci').forEach(a => { if(a['Status'] !== 'Odbyta') return; const d = d10(a['Data']); if(!d || d > t) return; const f = String(a['Firma'] || ''); if(f && (!m[f] || d > m[f])) m[f] = d; });
  return m;
}
function hmRisks(){
  const t = hmRef(), acts = hmLastActs(), out = [];
  R('szanse').forEach(r => {
    const st = hmStage(r); if(HM_CLOSED.test(st)) return;
    const firm = String(titleOf(r)).split(' · ')[0];
    const cr = d10(r['Utworzono']), la = acts[firm];
    const last = [cr, la].filter(Boolean).sort().pop();
    const idle = last ? dayDiff(t, last) : null;
    const nx = d10(r['Data następnego kroku']), late = nx && nx < t ? dayDiff(t, nx) : 0;
    const alert = !!r['Alert'];
    if(!((idle != null && idle > 7) || alert)) return;
    let reason, kind;
    if(late > 0){ reason = 'zaległy następny krok (' + late + ' ' + plu(late, 'dzień', 'dni', 'dni') + ')'; kind = 'late'; }
    else if(st === 'Oferta wysłana' && idle > 14){ reason = 'oferta starsza niż 14 dni'; kind = 'offer'; }
    else if(idle != null && idle > 7){ reason = 'bez odpowiedzi od ' + idle + ' ' + plu(idle, 'dnia', 'dni', 'dni'); kind = 'idle'; }
    else { reason = 'brak ruchu ponad 7 dni (alert Notion)'; kind = 'idle'; }
    out.push({r, url: r.url, name: titleOf(r), etap: st, val: hmVal(r), reason, kind, idle, late});
  });
  return out.sort((a, b) => b.val - a.val);
}
function hmRiskCard(){
  const open = R('szanse');
  if(!open.length) return `<div class="card hm-card"><h3>Deale zagrożone</h3>${empty('Brak szans w Notion', 'Baza Szanse sprzedażowe jest pusta albo jeszcze jej nie pobrano, więc nie ma czego oceniać.')}</div>`;
  const rk = hmRisks(), tot = rk.reduce((a, x) => a + x.val, 0), nOpen = open.filter(r => !HM_CLOSED.test(hmStage(r))).length;
  if(!rk.length) return `<div class="card hm-card"><h3>Deale zagrożone</h3><div class="hm-note">Żadna z ${num(nOpen)} otwartych szans nie jest bez ruchu ponad 7 dni.</div></div>`;
  const lim = 8, rows = rk.slice(0, lim);
  return `<div class="card hm-card"><div class="hm-ch"><h3>Deale zagrożone</h3><span class="hm-note">${num(rk.length)} z ${num(nOpen)} otwartych szans bez ruchu ponad 7 dni, razem ${zl(tot)}</span></div>
  <div class="hm-risk">${rows.map(x => `<div class="hm-rr"><div class="hm-rn"><b>${sn(x.name)}</b><small>${esc(x.etap)}${x.r['Następny krok'] ? ' · następny krok: ' + esc(x.r['Następny krok']) : ''}</small></div><span class="hm-rs ${x.kind}">${esc(x.reason)}</span><b class="hm-rv">${zl(x.val)}</b>${nlink(x.url)}</div>`).join('')}</div>
  ${rk.length > lim ? `<div class="hm-note" style="margin-top:8px">+ ${rk.length - lim} więcej, niżej na liście wartości (razem ${zl(rk.slice(lim).reduce((a, x) => a + x.val, 0))}).</div>` : ''}</div>`;
}

const HM_ORDER = ['Nowa szansa', 'Po rozmowie', 'Oferta wysłana', 'Negocjacje', 'Wstrzymana', 'Wygrana', 'Przegrana'];
const HM_CORE = ['Po rozmowie', 'Oferta wysłana', 'Negocjacje', 'Wygrana', 'Przegrana'];
function hmCols(rows){
  const seen = new Set(rows.map(hmStage)), cols = [];
  const extra = [...seen].filter(s => !HM_ORDER.includes(s));
  HM_ORDER.forEach(s => { if(s === 'Wygrana') extra.forEach(e => cols.push(e)); if(HM_CORE.includes(s) || seen.has(s)) cols.push(s); });
  return cols;
}
function hmCardHtml(r, rkMap){
  const nm = String(titleOf(r)).split(' · '), firm = nm[0], prod = nm.slice(1).join(' · ');
  const rk = rkMap[r.url], nx = d10(r['Data następnego kroku']);
  const moved = HMS.over[r.url] && HMS.over[r.url] !== r['Etap'];
  return `<div class="hm-k${moved ? ' hm-moved' : ''}" draggable="true" data-hm-card="${esc(r.url)}">
    <div class="hm-kt">${sn(firm)}${rk ? `<span class="hm-warn" title="${esc(rk.reason)}">⚠</span>` : ''}</div>
    ${prod ? `<div class="hm-kp">${esc(prod)}</div>` : ''}
    <div class="hm-km"><b>${zl(hmVal(r))}</b>${r['Źródło'] ? '<span>' + esc(r['Źródło']) + '</span>' : ''}${nx ? '<span>krok ' + esc(nx.slice(5).replace('-', '.')) + '</span>' : ''}</div></div>`;
}
function hmBoard(){
  const rows = R('szanse');
  const head = `<div class="hm-ch"><h3>Tablica leadów</h3><span class="hm-note">szanse sprzedażowe wg etapu</span></div>`;
  if(!rows.length) return `<div class="card hm-card" id="hmBoard">${head}${empty('Brak szans w Notion', 'Tablica pokaże się, gdy w bazie Szanse sprzedażowe pojawią się wiersze.')}</div>`;
  const cols = hmCols(rows), nMoves = Object.keys(HMS.over).filter(u => { const r = rows.find(x => x.url === u); return r && HMS.over[u] !== r['Etap']; }).length;
  const rkMap = {}; hmRisks().forEach(x => rkMap[x.url] = x);
  const lim = 6;
  const body = cols.map(c => {
    let list = rows.filter(r => hmStage(r) === c);
    const closed = HM_CLOSED.test(c);
    list = list.slice().sort(closed ? (a, b) => String(d10(b['Data zamknięcia'])).localeCompare(String(d10(a['Data zamknięcia']))) : (a, b) => hmVal(b) - hmVal(a));
    const sumV = list.reduce((a, r) => a + hmVal(r), 0), shown = HMS.exp[c] ? list : list.slice(0, lim), more = list.length - shown.length;
    return `<div class="hm-col${c === 'Wygrana' ? ' hm-won' : c === 'Przegrana' ? ' hm-lost' : ''}" data-hm-col="${esc(c)}"><div class="hm-colh"><b>${esc(c)}</b><span>${num(list.length)}</span></div><div class="hm-cols">${zl(sumV)}</div>
      <div class="hm-colb">${shown.map(r => hmCardHtml(r, rkMap)).join('') || '<div class="hm-ph">Upuść tutaj</div>'}${more > 0 ? `<button class="hm-more" data-hm-more="${esc(c)}">+ ${num(more)} więcej</button>` : (HMS.exp[c] && list.length > lim ? `<button class="hm-more" data-hm-more="${esc(c)}">Pokaż mniej</button>` : '')}</div></div>`;
  }).join('');
  return `<div class="card hm-card" id="hmBoard">${head}
    <div class="hm-note" style="margin-bottom:10px">Przeciągnij kartę do innej kolumny. Zmiana jest tylko podglądem w tym panelu, nie zapisuje się w Notion, a odświeżenie strony ją cofa.${nMoves ? ` <button class="hm-lnkbtn" data-hm-reset="1">Cofnij wszystkie zmiany (${nMoves})</button>` : ''}</div>
    <div class="hm-board">${body}</div></div>`;
}

/* ---------- logika przeciągania i cofania (czysta, testowalna) ---------- */
function hmMove(url, to){
  const r = R('szanse').find(x => x.url === url); if(!r || !to) return null;
  const from = hmStage(r); if(from === to) return null;
  if(to === (r['Etap'] || 'Bez etapu')) delete HMS.over[url]; else HMS.over[url] = to;
  const nm = String(titleOf(r)).split(' · ')[0];
  hmToast('Przeniesiono „' + nm + '” do „' + to + '”.', () => { if(from === (r['Etap'] || 'Bez etapu')) delete HMS.over[url]; else HMS.over[url] = from; rerender(); });
  return {url, from, to};
}
function rerender(){ if(typeof render === 'function') render(true); }
function hmToast(msg, undo){
  let t = document.getElementById('hmToast');
  if(!t){ t = document.createElement('div'); t.id = 'hmToast'; t.className = 'hm-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = '<span></span>' + (undo ? '<button type="button" class="hm-undo">Cofnij</button>' : '');
  t.firstChild.textContent = msg;
  t.classList.add('on');
  const b = t.querySelector('.hm-undo');
  if(b) b.onclick = () => { try { undo(); } finally { t.classList.remove('on'); } };
  clearTimeout(HMS.toastT); HMS.toastT = setTimeout(() => t.classList.remove('on'), 8000);
}

/* ---------- 3. finanse: wiekowanie i przypomnienia ---------- */
function hmAging(){
  /* wspólny podział wiekowania (FN_AGE w finanse.js): przed terminem, 1-7, 8-30, 31-60, ponad 60 dni po terminie */
  return fnAging(hmOpenInv(), hmDaysAfter, r => pozostalo(r) || 0);
}
function hmFinExtra(){
  const parts = [`<div class="card hm-card">${hmGoalBlock(true)}</div>`];
  const fv = R('faktury');
  if(!fv.length){ parts.push(`<div class="card hm-card"><h3>Wiekowanie należności</h3>${empty('Brak faktur w Notion', 'Baza Faktury jest pusta albo jeszcze jej nie pobrano, więc nie mam z czego policzyć należności.')}</div>`); return parts.join(''); }
  const a = hmAging(), st = fnStan(hmSeries());
  if(!a.n || !(a.total > 0)) parts.push(`<div class="card hm-card"><h3>Wiekowanie należności</h3><div class="hm-note">Brak wystawionych faktur z kwotą do zapłaty.</div></div>`);
  else {
    const diff = st.niewystawione > 0 ? ` Osobno do zafakturowania: ${zl(st.niewystawione)} (raty i faktury jeszcze niewystawione, nie wchodzą do kwoty Do wpłaty).` : '';
    parts.push(`<div class="card hm-card"><div class="hm-ch"><h3>Wiekowanie należności</h3><span class="hm-note">${num(a.n)} ${plu(a.n, 'wystawiona faktura', 'wystawione faktury', 'wystawionych faktur')}, razem ${zl(a.total)}</span></div>
      <div class="hm-age">${a.b.map(x => x.v > 0 ? `<i style="width:${x.v / a.total * 100}%;background:${x.c}" ${NFPTip.attr({h: x.l, rows: [{c: x.c, l: 'Do zapłaty', v: zl(x.v)}, {l: 'Faktur', v: num(x.n)}], n: Math.round(x.v / a.total * 100) + '% należności'})}></i>` : '').join('')}</div>
      <div class="hm-agel">${a.b.map(x => `<div><span class="hm-sw" style="background:${x.c}"></span><small>${esc(x.l)}</small><b>${zl(x.v)}</b><em>${num(x.n)} ${plu(x.n, 'faktura', 'faktury', 'faktur')}</em></div>`).join('')}</div>
      <div class="hm-note">Liczone na dziś (${esc(fnFmt(hmRef()))}) z faktur wystawionych i nieopłaconych.${esc(diff)}</div></div>`);
  }
  const od = hmOverdueInv().sort((x, y) => (hmDaysAfter(y) || 0) - (hmDaysAfter(x) || 0));
  if(!od.length) parts.push(`<div class="card hm-card"><h3>Do przypomnienia</h3><div class="hm-note">Żadna rata nie jest po terminie.</div></div>`);
  else {
    const rows = od.slice(0, 6);
    parts.push(`<div class="card hm-card"><div class="hm-ch"><h3>Do przypomnienia</h3><span class="hm-note">${num(od.length)} ${plu(od.length, 'rata po terminie', 'raty po terminie', 'rat po terminie')}, najstarsze na górze</span></div>
      <div class="hm-rem">${rows.map(r => {
        const d = hmDaysAfter(r), cl = hmFirm(r) || '–', sent = HMS.sent[r.url], conf = HMS.rem === r.url;
        const act = sent ? `<span class="pill up">Przypomnienie wysłane</span>` : conf ? `<span class="hm-conf">Wysłać do ${sn(cl)}? <button class="btn pri" data-hm-remok="${esc(r.url)}">Tak, wyślij</button> <button class="btn" data-hm-remno="1">Anuluj</button></span>` : `<button class="btn" data-hm-rem="${esc(r.url)}">Wyślij przypomnienie</button>`;
        return `<div class="hm-rrow"><div class="hm-rn"><b>${sn(cl)}</b><small>${esc(titleOf(r))}${r['Rata'] ? ' · rata ' + esc(r['Rata']) : ''}</small></div><b class="hm-rv">${zl(pozostalo(r))}</b><span class="pill ${fnAgePill(d)}">${d} ${plu(d, 'dzień', 'dni', 'dni')} po terminie</span><div class="hm-ra">${act}</div></div>`;
      }).join('')}</div>
      <div class="hm-note" style="margin-top:8px">${od.length > 6 ? '+ ' + (od.length - 6) + ' więcej w widoku Zaległe płatności. ' : ''}To na razie podgląd: przycisk oznacza przypomnienie jako wysłane w panelu, nic nie jest wysyłane do klienta.</div></div>`);
  }
  return parts.join('');
}

/* ---------- 4. sprzedaż: kafle, wykres ---------- */
const HM_KPI = [['leady', 'Zgłoszenia', false], ['zapisy', 'Rozmowy umówione', false], ['klienci', 'Nowi klienci', false], ['zakontraktowane', 'Zakontraktowane', true]];
function hmShift(row, key, r, i, mode){
  /* odpowiednik wiersza w poprzednim okresie; null gdy brak */
  if(!r.pf) return null;
  if(mode === 'lata') return null;
  if(mode === 'dni'){
    const off = (key === 'dzis' || key === 'wczoraj') ? -7 : null;
    const a = off != null ? fnAdd(row.from, off) : fnAdd(r.pf, i);
    if(off == null && a > r.pt) return null;
    return {from: a, to: a};
  }
  /* miesiące */
  const y0 = +r.pf.slice(0, 4), m0 = +r.pf.slice(5, 7) + i, y = y0 + Math.floor((m0 - 1) / 12), m = ((m0 - 1) % 12) + 1;
  const a = y + '-' + fnPad(m) + '-01', len = Math.round((fnD(row.to) - fnD(row.from)) / 864e5);
  return {from: a, to: fnMin(fnMEnd(y, m), fnAdd(a, len))};
}
function hmChart(pts, prev, fmt, name){
  const W = 900, H = 250, L = 64, Rr = 14, T = 14, B = 30, pw = W - L - Rr, ph = H - T - B;
  const vals = pts.map(p => p.v).concat((prev || []).map(p => p && p.v).filter(v => v != null));
  const mx = Math.max(0, ...vals); let nc = fnNice(mx), ticks = [0, 1, 2, 3, 4].map(i => i * nc.step); const n = pts.length;
  if(fmt === num && nc.step < 1){ const top = Math.max(2, Math.ceil(mx)); nc = {top, step: 1}; ticks = Array.from({length: top + 1}, (_, i) => i); }
  const x = i => L + (n <= 1 ? pw / 2 : i / (n - 1) * pw), y = v => T + ph - v / nc.top * ph;
  const path = (arr) => { let d = '', pen = false; arr.forEach((p, i) => { if(!p || p.v == null){ pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); pen = true; }); return d; };
  const harea = arr => { let d = '', seg = []; const flush = () => { if(seg.length > 1){ d += 'M' + x(seg[0]).toFixed(1) + ' ' + y(0).toFixed(1) + seg.map(i => 'L' + x(i).toFixed(1) + ' ' + y(arr[i].v).toFixed(1)).join('') + 'L' + x(seg[seg.length - 1]).toFixed(1) + ' ' + y(0).toFixed(1) + 'Z'; } seg = []; }; arr.forEach((p, i) => { if(!p || p.v == null) flush(); else seg.push(i); }); flush(); return d ? `<path class="hm-area" fill="var(--or)" fill-opacity=".28" d="${d}"/>` : ''; };
  const every = Math.ceil(n / 14);
  const grid = ticks.map(v => { const yy = y(v); return `<line x1="${L}" x2="${W - Rr}" y1="${yy}" y2="${yy}" class="hm-gridl"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end" class="hm-ax">${esc(fmt(v))}</text>`; }).join('');
  const xl = pts.map((p, i) => i % every === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="hm-ax">${esc(p.l)}</text>` : '').join('');
  return `<svg class="hm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wykres w czasie">${grid}${xl}
    ${harea(pts)}${prev ? `<path d="${path(prev)}" class="hm-lprev"/>` : ''}<path d="${path(pts)}" class="hm-lcur"/>
    ${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${n > 45 ? 0 : 2.6}" class="hm-dot" pointer-events="none"/>`).join('')}
    ${pts.map((p, i) => { const cw = n <= 1 ? pw : pw / (n - 1), pv = prev && prev[i] && prev[i].v != null ? prev[i] : null, rows = [{c: 'var(--or)', l: name || 'Wartość', v: fmt(p.v)}], dd = [[+y(p.v).toFixed(1), 'var(--or)']];
      if(pv){ rows.push(Object.assign({c: 'var(--mut)', l: 'Poprzedni okres' + (pv.h ? ', ' + pv.h : ''), v: fmt(pv.v), p: 1}, NFPTip.diff(p.v, pv.v, fmt, true))); dd.push([+y(pv.v).toFixed(1), 'var(--mut)']); }
      return `<rect x="${(x(i) - cw / 2).toFixed(1)}" y="${T}" width="${cw.toFixed(1)}" height="${ph}" fill="transparent"${NFPTip.attr({h: p.h || p.t, rows, g: {x: +x(i).toFixed(1), y1: T, y2: T + ph, d: dd}})}/>`; }).join('')}</svg>`;
}
function hmSalesKpi(ST, r, key, cur, prev){
  const s = cur.s, ps = prev && prev.any ? prev.s : null, mk = HMS.metric, kdef = HM_KPI.find(k => k[0] === mk) || HM_KPI[0], fmt = kdef[2] ? zl : num;
  /* punkty wykresu */
  const br = fnBreak(key, r);
  let rows = br.rows, mode = br.mode;
  if(mode === 'lata'){ rows = []; for(let y = +r.from.slice(0, 4); y <= +r.to.slice(0, 4); y++) for(let q = 0; q < 4; q++){ const a = fnQStart(y, q), b = fnMin(fnQEnd(y, q), r.to); if(a > r.to) continue; rows.push({l: 'Q' + (q + 1) + ' ' + String(y).slice(2), sl: 'Q' + (q + 1) + ' ' + String(y).slice(2), from: a, to: b}); } }
  const hh = d => mode === 'dni' ? NFPTip.day(d) : mode === 'mies' ? NFPTip.month(d) : NFPTip.quarter(d);
  const pts = rows.map(x => ({l: x.sl || x.l, t: x.l, h: hh(x.from), v: fnFmtNum(fnSum(ST, x.from, x.to).s[mk])}));
  let prevPts = null;
  if(r.pf && mode !== 'lata'){
    prevPts = rows.map((x, i) => { const sh = hmShift(x, key, r, i, mode); if(!sh) return null; const c = fnSum(ST, sh.from, sh.to); return c.any ? {v: fnFmtNum(c.s[mk]), h: hh(sh.from)} : null; });
    if(!prevPts.some(p => p)) prevPts = null;
  }
  const tiles = HM_KPI.map(k => {
    const v = s[k[0]], pv = ps ? ps[k[0]] : null, f = k[2] ? zl : num;
    if(k[0] === 'zapisy' && !hasCallData()) return NFPTile.html({tag: 'button', attrs: 'data-hm-m="zapisy" aria-pressed="' + (mk === 'zapisy') + '"', label: k[1], val: '–', sub: 'brak danych', desc: NO_CALLS_TIP, delta: '', cmp: false, cmpNote: NO_CALLS_TIP, k: 'c', on: mk === 'zapisy', note: 'Kliknij, żeby zmienić wykres.'});
    let dl = '';
    if(pv != null){
      if(pv > 0 && Math.abs(v - pv) / pv > 3) dl = `<span class="pill gr">było ${num(pv)}</span>`;
      else if(pv > 0) dl = `<span class="pill ${v >= pv ? 'up' : 'dn'}">${v >= pv ? '+' : ''}${Math.round((v - pv) / pv * 100)}%</span>`;
      else if(v > 0) dl = `<span class="pill up">nowe</span>`;
    }
    let sp = null; try { sp = rows.map(x => fnFmtNum(fnSum(ST, x.from, x.to).s[k[0]])); } catch(e){}
    return NFPTile.html({tag: 'button', attrs: 'data-hm-m="' + k[0] + '" aria-pressed="' + (mk === k[0]) + '"', label: k[1], val: f(v), sub: pv != null ? 'poprzednio ' + f(pv) : '', desc: pv != null ? 'Poprzedni okres: ' + f(pv) + '.' : '', delta: dl, cmp: r.pf ? undefined : false, cmpNote: 'Brak okresu do porównania.',
      k: k[2] ? 'm' : 'c', on: mk === k[0], spark: sp, note: 'Kliknij, żeby zmienić wykres.'});
  });
  const leg = `<div class="hm-leg"><span><i class="hm-sw hm-s1"></i>Ten okres: ${esc(FN_NAMES[key])}</span>${prevPts ? `<span><i class="hm-sw hm-s2"></i>Poprzedni okres</span>` : '<span class="hm-note">Brak danych z poprzedniego okresu do porównania.</span>'}</div>`;
  return `<div class="card hm-card"><div class="hm-ch"><h3>Wskaźniki w czasie</h3><span class="hm-note">Kliknij kafel, żeby zmienić wykres</span></div>
    ${NFPTile.grid(tiles)}
    <div class="hm-chart"><div class="hm-ctitle">${esc(kdef[1])}${br.mode === 'dni' ? ' dzień po dniu' : br.mode === 'mies' ? ' miesiąc po miesiącu' : ' kwartał po kwartale'}</div>${leg}${hmChart(pts, prevPts, fmt, kdef[1])}</div></div>`;
}
const fnFmtNum = v => Math.round((v || 0) * 100) / 100;
function hmSalesBlocks(withKpi, ST, r, key, cur, prev){
  return (withKpi ? hmSalesKpi(ST, r, key, cur, prev) : '') + hmRiskCard() + hmBoard();
}

/* ---------- 5. zdanie powitalne ---------- */
function hmHello(){
  const h = new Date().getHours(), gr = h >= 5 && h < 11 ? 'Dzień dobry' : h >= 11 && h < 18 ? 'Cześć' : 'Dobry wieczór';
  const d = typeof fnDzis === 'function' ? fnDzis() : {any: false};
  const ST = hmSeries(), t = hmRef(), day = ST.days[t], zap = day ? day.zapisy : 0;
  let s;
  if(d.any) s = 'Dziś wpłynęło ' + zl(d.kasa) + ' i ' + (!hasCallData() ? 'dane o rozmowach nie są jeszcze podpięte' : zap > 0 ? 'umówiono ' + num(zap) + ' ' + plu(zap, 'rozmowę', 'rozmowy', 'rozmów') : 'nie umówiono jeszcze rozmów') + '.';
  else s = 'Za dziś nie ma jeszcze danych o wpłatach i rozmowach.';
  /* alert: najpierw raty po terminie, potem zagrożone deale, potem leady do kwalifikacji */
  const od = hmOverdueInv(), rk = R('szanse').length ? hmRisks() : [], nowi = leads().filter(l => l.status === 'Nowy').length;
  let al = '';
  if(od.length){ const rat = od.every(r => r['Rata']); const sm = od.reduce((a, r) => a + (pozostalo(r) || 0), 0); al = `<a class="hm-alert" data-p="zalegle"><b>${od.length} ${plu(od.length, 'rata po terminie', 'raty po terminie', 'rat po terminie')} (${zl(sm)})</b></a>`; }
  else if(rk.length){ al = `<a class="hm-alert" data-p="sprzedaz"><b>${rk.length} ${plu(rk.length, 'deal zagrożony', 'deale zagrożone', 'deali zagrożonych')} (${zl(rk.reduce((a, x) => a + x.val, 0))}) bez ruchu ponad 7 dni</b></a>`; }
  else if(nowi){ al = `<a class="hm-alert" data-p="zatwierdzenia"><b>${nowi} ${plu(nowi, 'lead czeka', 'leady czekają', 'leadów czeka')} na kwalifikację</b></a>`; }
  return `<div class="hello">${gr}, Bart.</div><p class="hm-lead">${esc(s)} ${al ? 'Uwaga: ' + al + '.' : 'Nic pilnego do przypilnowania.'}</p>`;
}

/* ---------- eksport do app.js i finanse.js ---------- */
window.hmHello = hmHello;
window.hmAfter = hmSide;
window.hmCeleForm = hmCeleForm;
window.hmFinExtra = hmFinExtra;
window.hmSalesBlocks = hmSalesBlocks;
window.hmMove = hmMove;
window.hmRisks = hmRisks;
window.hmGoalCalc = hmGoalCalc;
window.hmAging = hmAging;
window.HMS = HMS;

/* ---------- zdarzenia ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-hm-m],[data-hm-rem],[data-hm-remok],[data-hm-remno],[data-hm-more],[data-hm-reset]'); if(!t) return;
  const D1 = t.dataset;
  if(D1.hmM){ HMS.metric = D1.hmM; store.set('hm_metric', HMS.metric); rerender(); }
  else if(D1.hmRem){ HMS.rem = D1.hmRem; rerender(); }
  else if(D1.hmRemno){ HMS.rem = null; rerender(); }
  else if(D1.hmRemok){
    const u = D1.hmRemok, r = R('faktury').find(x => x.url === u); HMS.rem = null; HMS.sent[u] = true;
    hmToast('Przypomnienie dla ' + (r ? (hmFirm(r) || titleOf(r)) : 'klienta') + (r ? ' (' + zl(pozostalo(r)) + ')' : '') + ' oznaczone jako wysłane.', () => { delete HMS.sent[u]; rerender(); });
    rerender();
  }
  else if(D1.hmMore){ HMS.exp[D1.hmMore] = !HMS.exp[D1.hmMore]; rerender(); }
  else if(D1.hmReset){ const n = Object.keys(HMS.over).length, snap = Object.assign({}, HMS.over); HMS.over = {}; hmToast('Cofnięto wszystkie zmiany na tablicy (' + n + ').', () => { HMS.over = snap; rerender(); }); rerender(); }
});
document.addEventListener('change', e => {
  const id = e.target.id; if(id !== 'hmCelW' && id !== 'hmCelZ') return;
  const sv = store.get('cele', null) || {}; const v = Math.max(0, +e.target.value || 0);
  if(id === 'hmCelW') sv.wpl = v; else sv.zak = v;
  store.set('cele', sv); rerender();
});
document.addEventListener('dragstart', e => {
  const c = e.target.closest && e.target.closest('[data-hm-card]'); if(!c) return;
  HMS.drag = c.dataset.hmCard;
  try { e.dataTransfer.setData('text/plain', HMS.drag); e.dataTransfer.effectAllowed = 'move'; } catch(x){}
  c.classList.add('hm-lift');
  requestAnimationFrame(() => c.classList.add('hm-src'));
});
document.addEventListener('dragover', e => {
  const col = e.target.closest && e.target.closest('[data-hm-col]'); if(!col || !HMS.drag) return;
  e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch(x){}
  document.querySelectorAll('.hm-col.hm-over').forEach(x => { if(x !== col) x.classList.remove('hm-over'); });
  col.classList.add('hm-over');
});
document.addEventListener('dragleave', e => {
  const col = e.target.closest && e.target.closest('[data-hm-col]'); if(!col) return;
  if(!e.relatedTarget || !col.contains(e.relatedTarget)) col.classList.remove('hm-over');
});
document.addEventListener('drop', e => {
  const col = e.target.closest && e.target.closest('[data-hm-col]'); if(!col) return;
  e.preventDefault();
  let url = HMS.drag; try { url = e.dataTransfer.getData('text/plain') || url; } catch(x){}
  document.querySelectorAll('.hm-over').forEach(x => x.classList.remove('hm-over'));
  HMS.drag = null;
  if(url && hmMove(url, col.dataset.hmCol)) rerender();
});
document.addEventListener('dragend', () => {
  HMS.drag = null;
  document.querySelectorAll('.hm-over').forEach(x => x.classList.remove('hm-over'));
  document.querySelectorAll('.hm-lift,.hm-src').forEach(x => x.classList.remove('hm-lift', 'hm-src'));
});

/* ---------- styl ---------- */
(function hmStyle(){
  if(document.getElementById('hmCss')) return;
  const st = document.createElement('style'); st.id = 'hmCss';
  st.textContent = `.hm-lead{font-size:var(--fs-md);line-height:1.5;margin:var(--sp-1) 0 var(--sp-3);max-width:900px}
.hm-alert{color:var(--accent-text);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.hm-alert b{font-weight:var(--fw-semi)}
.hm-card h3{margin:0}.hm-ch{display:flex;justify-content:space-between;align-items:baseline;gap:var(--sp-3);flex-wrap:wrap;margin-bottom:var(--sp-3)}
.hm-note{font-size:var(--fs-sm);color:var(--mut)}
.hm-up{color:var(--ok)}.hm-dn{color:var(--bad)}
.hm-goal{margin:var(--sp-4) 0 0;padding:var(--sp-3);border:1px solid var(--line);border-radius:var(--r-md);background:var(--surface-2);color:var(--ink)}.hm-gmore{display:inline-block;margin-top:6px;font-size:var(--fs-sm)}
.hm-goal-in .hm-gt{font-weight:var(--fw-semi);font-size:var(--fs-base);margin-bottom:var(--sp-2)}
.hm-gl{margin-bottom:var(--sp-2)}.hm-gh{display:flex;justify-content:space-between;gap:var(--sp-2);font-size:var(--fs-sm);color:var(--mut)}.hm-gh b{color:var(--ink);font-weight:var(--fw-semi);text-align:right}.hm-gh i{font-style:normal;font-weight:var(--fw-medium);color:var(--mut)}
.hm-bar{position:relative;height:8px;border-radius:var(--r-pill);background:var(--field);margin-top:4px;overflow:visible}
.hm-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:var(--r-pill);background:linear-gradient(90deg,#ffb066,var(--or))}
.hm-bar u{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--ink);opacity:.55;text-decoration:none;border-radius:var(--r-pill)}
.hm-gf{font-size:var(--fs-sm);color:var(--mut);margin-top:6px;line-height:1.4}.hm-gf b{color:var(--ink)}
.hm-big .hm-gt{font-size:var(--fs-md)}.hm-big .hm-gh{font-size:var(--fs-base)}.hm-big .hm-bar{height:8px}.hm-big .hm-gf{font-size:var(--fs-base)}
.hm-age{display:flex;height:14px;border-radius:var(--r-pill);overflow:hidden;background:var(--field);margin:4px 0 var(--sp-4)}.hm-age i{display:block;height:100%}
.hm-agel{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:var(--sp-3);margin-bottom:var(--sp-3)}
.hm-agel div{display:grid;grid-template-columns:auto 1fr;column-gap:var(--sp-2);align-items:center}.hm-agel small{color:var(--mut)}.hm-agel b{grid-column:2;font-size:var(--fs-lg);font-weight:var(--fw-semi);font-variant-numeric:tabular-nums}.hm-agel em{grid-column:2;font-style:normal;color:var(--mut);font-size:var(--fs-xs)}
.hm-sw{display:inline-block;width:10px;height:10px;border-radius:3px}.hm-s1{background:var(--or)}.hm-s2{background:transparent;border-top:1.5px dashed var(--mut);height:0;width:18px;border-radius:0;vertical-align:middle}
.hm-rem,.hm-risk{display:flex;flex-direction:column}
.hm-rrow,.hm-rr{display:grid;gap:var(--sp-3);align-items:center;padding:var(--sp-3) 0;border-bottom:1px solid var(--line)}
.hm-rrow{grid-template-columns:minmax(0,1.6fr) auto auto minmax(160px,auto)}
.hm-rr{grid-template-columns:minmax(0,1.6fr) minmax(140px,auto) auto auto}
.hm-rn{min-width:0}.hm-rn b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hm-rn small{color:var(--mut);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-rv{text-align:right;white-space:nowrap}.hm-ra{text-align:right}.hm-conf{font-size:var(--fs-sm)}.hm-conf .btn{padding:0 var(--sp-3);margin-left:4px}
.hm-rs{display:inline-block;padding:2px 10px;border-radius:var(--r-pill);font-size:var(--fs-xs);font-weight:var(--fw-semi);background:var(--warn-bg);color:var(--warn);white-space:nowrap}
.hm-rs.late{background:var(--bad-bg);color:var(--bad)}.hm-rs.offer{background:var(--or2);color:var(--accent-text)}
.hm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:var(--gap);margin-bottom:var(--gap)}
.hm-kpi{text-align:left;border:1px solid var(--line);border-radius:var(--r-md);padding:var(--tile-pad);background:var(--surface);color:var(--ink);cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:4px;transition:border-color var(--dur-fast),box-shadow var(--dur-fast)}
.hm-kpi:hover{border-color:color-mix(in srgb,var(--or) 45%,var(--line))}.hm-kpi small{color:var(--mut);font-weight:var(--fw-medium)}.hm-kpi b{font:var(--fw-semi) var(--kpi-size)/1.15 var(--font-sans);font-variant-numeric:tabular-nums}
.hm-kpi em{font-style:normal;color:var(--mut);font-size:var(--fs-sm)}
.hm-kpi.on{border-color:var(--or);box-shadow:var(--focus);background:color-mix(in srgb,var(--or) 5%,var(--surface))}
.hm-ctitle{font-weight:var(--fw-semi);margin-bottom:4px}.hm-leg{display:flex;gap:var(--sp-4);flex-wrap:wrap;font-size:var(--fs-sm);color:var(--mut);margin-bottom:6px;align-items:center}.hm-leg span{display:flex;align-items:center;gap:var(--sp-2)}
.hm-svg{width:100%;height:auto;display:block}
.hm-gridl{stroke:var(--chart-grid);stroke-width:1}.hm-ax{fill:var(--chart-axis);font-size:var(--fs-xs);font-family:var(--font-sans)}
.hm-lcur{fill:none;stroke:var(--chart-line);stroke-width:var(--chart-stroke);stroke-linejoin:round;stroke-linecap:round;filter:var(--chart-glow,none)}
.hm-lprev{fill:none;stroke:var(--chart-line-3);stroke-width:1.5;stroke-dasharray:5 5;stroke-linecap:round;opacity:.85}
.hm-area{fill:url(#nfpArea);stroke:none}
.hm-dot{fill:var(--surface);stroke:var(--or);stroke-width:1.5}
.hm-board{display:flex;gap:var(--sp-3);overflow-x:auto;padding-bottom:6px;align-items:flex-start}
.hm-col{flex:1 0 210px;min-width:210px;border:1px solid transparent;border-radius:var(--r-md);background:var(--surface-2);padding:var(--sp-3);transition:border-color var(--dur-fast)}
.hm-col.hm-over{border:1px dashed var(--or);background:var(--or2)}
.hm-colh{display:flex;justify-content:space-between;align-items:center;font-size:var(--fs-base)}.hm-colh span{background:var(--field);border-radius:var(--r-pill);padding:0 8px;font-size:var(--fs-xs);font-weight:var(--fw-semi)}
.hm-cols{color:var(--mut);font-size:var(--fs-sm);margin:2px 0 var(--sp-3)}
.hm-won .hm-colh b{color:var(--ok)}.hm-lost .hm-colh b{color:var(--bad)}
.hm-colb{display:flex;flex-direction:column;gap:var(--sp-2);min-height:60px}
.hm-k{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-sm);padding:var(--sp-3);cursor:grab;transition:transform var(--dur-fast),box-shadow var(--dur-fast),opacity var(--dur-fast)}
.hm-k:hover{border-color:color-mix(in srgb,var(--or) 45%,var(--line))}
.hm-k.hm-lift{transform:rotate(2.5deg) scale(1.03);box-shadow:var(--shadow-pop);cursor:grabbing}
.hm-k.hm-src{opacity:.45}
.hm-k.hm-moved{border-color:color-mix(in srgb,var(--or) 55%,var(--line))}
.hm-kt{display:flex;justify-content:space-between;gap:6px;font-weight:var(--fw-semi);font-size:var(--fs-base)}.hm-warn{color:var(--bad);flex:none}
.hm-kp{color:var(--mut);font-size:var(--fs-sm);margin:2px 0 6px}
.hm-km{display:flex;gap:var(--sp-2);flex-wrap:wrap;align-items:baseline;font-size:var(--fs-sm);color:var(--mut)}.hm-km b{color:var(--ink);font-size:var(--fs-base)}
.hm-ph{border:1px dashed var(--line-strong);border-radius:var(--r-sm);padding:var(--sp-4);text-align:center;color:var(--mut);font-size:var(--fs-sm)}
.hm-more{border:0;background:transparent;color:var(--accent-text);font:var(--fw-semi) var(--fs-sm) var(--font-sans);cursor:pointer;padding:4px;text-align:left}
.hm-lnkbtn{border:0;background:transparent;color:var(--accent-text);font:var(--fw-semi) var(--fs-sm) var(--font-sans);cursor:pointer;text-decoration:underline;margin-left:6px}
.hm-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,24px);opacity:0;pointer-events:none;background:var(--ink);color:var(--bg);border-radius:var(--r-md);padding:var(--sp-3) var(--sp-4);display:flex;gap:var(--sp-4);align-items:center;z-index:60;box-shadow:var(--shadow-pop);transition:opacity var(--dur-fast),transform var(--dur-fast);max-width:min(560px,92vw);font-size:var(--fs-base)}
.hm-toast.on{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.hm-undo{border:0;background:var(--or);color:var(--on-accent);font:var(--fw-semi) var(--fs-sm) var(--font-sans);border-radius:var(--r-pill);padding:6px 14px;cursor:pointer;flex:none}
@media(max-width:820px){.hm-rrow,.hm-rr{grid-template-columns:1fr auto}.hm-rs,.hm-ra{grid-column:1 / -1;text-align:left}.hm-kpis{grid-template-columns:1fr 1fr}}
`;
  document.head.appendChild(st);
})();

/* ---------- KARTA WYNIKÓW TYGODNIOWA ----------
   Jedna strona: wskaźniki z ostatnich 7 dni, zmiana względem poprzednich 7 dni, wynik miesiąca do dziś, cel i status liczony regułą.
   Dane: NFPM.totalsRange (te same sumy co w dashboardach, z bramkowaniem braku danych). Cele: wpłacone i zakontraktowane jak w celu miesiąca
   (hmGoals), pozostałe w store 'cele2'. W trybie demo cele są przykładowe, bez demo puste (poza skutecznością 25% i kosztem klienta 1400 zł). */
const KK_GOALS_DEMO = {zgl: 550, umow: 170, odb: 105, kli: 24, rekl: 20000};
const KK_GOALS_BASE = {skut: 25, cac: 1400};
const kkGoals = () => Object.assign({}, KK_GOALS_BASE, (D && D.demo) ? KK_GOALS_DEMO : {}, store.get('cele2', null) || {});
const kkMetric = (t, k) => t && t.any ? t[k] : null;
function kkWeeks(to, n){ const out = []; for(let i = n - 1; i >= 0; i--){ const b = fnAdd(to, -7 * i), a = fnAdd(b, -6); out.push(NFPM.totalsRange(a, b)); } return out; }
function kkStatus(kind, cur, goal, tempo){
  if(!(goal >= 0) || goal === null || cur == null) return null;
  if(kind === 'sum'){ if(!(goal > 0)) return null; const r = (cur / goal) / tempo; return r >= .95 ? 'g' : r >= .8 ? 'y' : 'r'; }
  if(kind === 'limit'){ if(!(goal > 0)) return null; const r = (cur / goal) / tempo; return r <= 1.05 ? 'g' : r <= 1.2 ? 'y' : 'r'; }
  if(kind === 'rate'){ if(!(goal > 0)) return null; const r = cur / goal; return r >= .95 ? 'g' : r >= .8 ? 'y' : 'r'; }
  if(kind === 'max'){ if(!(goal > 0)) return cur > 0 ? 'r' : 'g'; return cur <= goal ? 'g' : cur <= goal * 1.2 ? 'y' : 'r'; }
  return null;
}
const KK_ST = {g: 'na dobrej drodze', y: 'uwaga', r: 'poza planem'}, KK_ST_S = {g: 'ok', y: 'uwaga', r: 'poza planem'};
window.pgKarta = function(){
  if(!D) return '';
  const S = NFPM.series();
  if(!S || S.empty) return head('Karta wyników tygodniowa', 'Dane pojawią się, gdy panel pobierze Notion i Metę.') + '<div class="empty"><b>Brak danych do pokazania</b><br>Zer nie pokazuję, bo udawałyby dane.</div>';
  const today = fnToday(), wFrom = fnAdd(today, -6), pTo = fnAdd(today, -7), pFrom = fnAdd(today, -13), mFrom = today.slice(0, 8) + '01';
  const dim = +fnMEnd(+today.slice(0, 4), +today.slice(5, 7)).slice(8), day = +today.slice(8), tempo = day / dim;
  const W = NFPM.totalsRange(wFrom, today), P = NFPM.totalsRange(pFrom, pTo), M = NFPM.totalsRange(mFrom, today), SP = kkWeeks(today, 8);
  const goals = kkGoals(), hg = hmGoals();
  const ratio = (a, b) => (a != null && b != null && b > 0) ? a / b : null;
  const zakB = x => x == null ? null : (VATM === 'brutto' ? x : x * (1 + VAT_RATE)), zakN = x => x == null ? null : (VATM === 'netto' ? x : x / (1 + VAT_RATE));
  const num1 = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const specs = [
    ['Marketing', [
      {k: 'zgl', l: 'Zgłoszenia', f: t => kkMetric(t, 'zgloszenia'), kind: 'sum', fmt: v => num(Math.round(v)), g: goals.zgl, kk: 'zgl'},
      {k: 'rekl', l: 'Wydatki na reklamy', f: t => kkMetric(t, 'reklamy'), kind: 'limit', fmt: zl, g: goals.rekl, kk: 'rekl', money: true, neutral: true, hgood: false, glabel: 'limit'},
      {k: 'roas', l: 'Zwrot z reklam', roas: true}
    ]],
    ['Sprzedaż', [
      {k: 'umow', l: 'Umówione rozmowy', f: t => kkMetric(t, 'umowione'), kind: 'sum', fmt: v => num(Math.round(v)), g: goals.umow, kk: 'umow'},
      {k: 'odb', l: 'Odbyte rozmowy', f: t => kkMetric(t, 'odbyte'), kind: 'sum', fmt: v => num(Math.round(v)), g: goals.odb, kk: 'odb'},
      {k: 'skut', l: 'Skuteczność rozmów', f: t => { const o = kkMetric(t, 'odbyte'), c = kkMetric(t, 'klienci'); return ratio(c, o) == null ? null : ratio(c, o) * 100; }, kind: 'rate', fmt: v => num1(v) + '%', g: goals.skut, kk: 'skut', pp: true, ring: true},
      {k: 'kli', l: 'Nowi klienci', f: t => kkMetric(t, 'klienci'), kind: 'sum', fmt: v => num(Math.round(v)), g: goals.kli, kk: 'kli'},
      {k: 'cac', l: 'Koszt pozyskania klienta', f: t => { const r = kkMetric(t, 'reklamy'), c = kkMetric(t, 'klienci'); return ratio(r, c); }, kind: 'max', fmt: zl, g: goals.cac, kk: 'cac', money: true, hgood: false, glabel: 'limit', noTempo: true}
    ]],
    ['Pieniądze', [
      {k: 'zak', l: 'Zakontraktowane', f: t => kkMetric(t, 'zakontraktowane'), kind: 'sum', fmt: zl, g: hg.zak, money: true},
      {k: 'wpl', l: 'Wpłacone', f: t => kkMetric(t, 'wplacone'), kind: 'sum', fmt: zl, g: hg.wpl, money: true},
      {k: 'prow', l: 'Prowizje', prow: true},
      {k: 'po', l: 'Należności po terminie', over: true}
    ]]
  ];
  const cnt = {g: 0, y: 0, r: 0}, weak = [], tiles = [];
  const html = specs.map(([gname, items]) => {
    const cells = items.map(it => {
      if(it.over){
        let sum = 0, n = 0; try { hmOverdueInv().forEach(r => { sum += pozostalo(r) || 0; n++; }); } catch(e){ sum = null; }
        const has = fInv().length > 0, st = has ? kkStatus('max', sum, 0) : null;
        if(st){ cnt[st]++; if(st !== 'g') weak.push(it.l + ' (' + zl(sum) + ')'); }
        return NFPTile.html({label: it.l, val: has ? zl(sum) : '–', sub: has ? (n ? n + ' ' + plu(n, 'rata', 'raty', 'rat') + ' po terminie · cel 0 zł' : 'brak zaległości · cel 0 zł') : 'brak danych o fakturach', cmp: false, k: 'm', cls: st ? 'kk-' + st : '', desc: 'Faktury i raty po terminie płatności na dziś. Cel to zero.', neutral: true});
      }
      if(it.prow){
        const pw = fnProw(wFrom, today), pp = fnProw(pFrom, pTo), pm = fnProw(mFrom, today);
        const spk = []; for(let i = 7; i >= 0; i--){ const b = fnAdd(today, -7 * i), a = fnAdd(b, -6), x = fnProw(a, b); spk.push(x ? x.razem : null); }
        return NFPTile.html({label: it.l, val: pw ? zl(pw.razem) : '–', sub: pw ? 'sprzedawca ' + zl(pw.sprz) + ' · setter ' + zl(pw.setter) : 'brak danych o prowizjach', delta: pw && pp ? NFPM.delta(pw.razem, pp.razem, {money: true, higherGood: false, neutral: true, when: 'poprzedni tydzień', fmt: zl}).html : '', cmp: pw && pp ? undefined : false, k: 'm', spark: spk, desc: 'Prowizje sprzedawcy (' + fnStw('sprz') + ') i settera (' + fnStw('setter') + ') od wartości sprzedaży, kwoty netto, z umów podpisanych w ostatnich 7 dniach.' + (pm ? ' Miesiąc do dziś: ' + zl(pm.razem) + '.' : '')});
      }
      if(it.roas){
        const zk = kkMetric(M, 'zakontraktowane'), rk = kkMetric(M, 'reklamy'), wz = kkMetric(W, 'zakontraktowane'), wr = kkMetric(W, 'reklamy'), pz = kkMetric(P, 'zakontraktowane'), pr = kkMetric(P, 'reklamy');
        const roasW = ratio(wz, wr), roasP = ratio(pz, pr), roasM = ratio(zk, rk);
        const dec2 = v => String(Math.round(v * 10) / 10).replace('.', ',');
        const val = roasW == null ? '–' : dec2(zakB(roasW * 1)) + ' zł brutto';
        const sub = roasW == null ? 'brak danych' : dec2(zakN(roasW)) + ' zł netto' + (roasM != null ? ' · miesiąc ' + dec2(zakB(roasM)) + ' brutto' : '');
        return NFPTile.html({cls: 'kk-roas', label: it.l, val, sub, delta: roasW != null && roasP != null ? NFPM.delta(zakB(roasW), zakB(roasP), {when: 'poprzedni tydzień', fmt: v => dec2(v) + ' zł'}).html : '', cmp: roasW != null && roasP != null ? undefined : false, k: 'm', spark: SP.map(t => ratio(kkMetric(t, 'zakontraktowane'), kkMetric(t, 'reklamy'))), desc: 'Sprzedaż (zakontraktowane) na 1 zł wydatków na reklamy, brutto i netto. Cel do ustalenia.'});
      }
      const cw = it.f(W), cp = it.f(P), cm = it.f(M), gl = it.g;
      const st = it.kind === 'sum' || it.kind === 'limit' ? kkStatus(it.kind, cm, gl, tempo) : kkStatus(it.kind, cm, gl, tempo);
      if(st){ cnt[st]++; if(st !== 'g') weak.push(it.l); }
      let sub;
      if(cw == null) sub = 'brak danych';
      else if(!(gl > 0)) sub = 'ustaw cel miesiąca';
      else if(it.kind === 'sum') sub = Math.round(cm / gl * 100) + '% z ' + it.fmt(gl) + ' · ' + KK_ST_S[st];
      else if(it.kind === 'limit') sub = Math.round(cm / gl * 100) + '% limitu ' + it.fmt(gl) + ' · ' + KK_ST_S[st];
      else if(it.kind === 'rate') sub = it.fmt(cm) + ' z ' + it.fmt(gl) + ' · ' + KK_ST_S[st];
      else sub = it.fmt(cm) + ' z ' + it.fmt(gl) + ' · ' + KK_ST_S[st];
      const dl = cw != null && cp != null ? NFPM.delta(cw, cp, {pp: !!it.pp, money: !!it.money, higherGood: it.hgood === false ? false : true, neutral: !!it.neutral, when: 'poprzedni tydzień', fmt: it.fmt}).html : '';
      const tile = {label: it.l, val: cw == null ? '–' : it.fmt(cw), sub, delta: dl, cmp: cw != null && cp != null ? undefined : false, k: it.money ? 'm' : 'c', cls: st ? 'kk-' + st : '', desc: 'Wynik ostatnich 7 dni (' + fnFmt(wFrom) + ' do ' + fnFmt(today) + ') i porównanie z poprzednimi 7 dniami. Miesiąc do dziś: ' + (cm == null ? '–' : it.fmt(cm)) + (gl > 0 ? ', cel miesiąca: ' + it.fmt(gl) : '') + (st ? ', status: ' + KK_ST[st] : '') + '.'};
      if(it.ring) tile.ring = cw;
      else tile.spark = SP.map(t => it.f(t));
      return NFPTile.html(tile);
    }).join('');
    return '<h2 class="kk-h">' + esc(gname) + '</h2>' + NFPTile.grid(cells);
  }).join('');
  const total = cnt.g + cnt.y + cnt.r;
  const sum = total ? `<div class="card kk-sum"><b>Podsumowanie tygodnia:</b> ${cnt.g} ${plu(cnt.g, 'wskaźnik', 'wskaźniki', 'wskaźników')} na dobrej drodze, ${cnt.y} z uwagą, ${cnt.r} poza planem.${weak.length ? ' Do sprawdzenia: ' + esc(weak.join(', ')) + '.' : ' Wszystko w normie.'} Status liczy się sam z realizacji celu miesiąca i tempa kalendarza.</div>` : `<div class="card kk-sum">Ustaw cele miesiąca poniżej, a karta policzy statusy sama.</div>`;
  const gi = (key, label) => `<label>${label}<input type="number" min="0" id="kkG_${key}" value="${(store.get('cele2', null) || {})[key] > 0 ? (store.get('cele2', null) || {})[key] : ''}" placeholder="${goals[key] > 0 ? 'domyślnie ' + goals[key] : ''}"></label>`;
  const form = `<details class="card kk-form"><summary>Cele miesiąca${(D && D.demo) ? ' (w trybie demo przykładowe)' : ''}</summary><div class="form">${hmCeleForm()}${gi('zgl', 'Zgłoszenia')}${gi('umow', 'Umówione rozmowy')}${gi('odb', 'Odbyte rozmowy')}${gi('skut', 'Skuteczność rozmów (%)')}${gi('kli', 'Nowi klienci')}${gi('rekl', 'Limit wydatków na reklamy (zł)')}${gi('cac', 'Maks. koszt pozyskania klienta (zł)')}</div><p class="note">Cele wpisujesz Ty, program ich nie dobiera. Zapis w tej przeglądarce.</p></details>`;
  return head('Karta wyników tygodniowa', 'Ostatnie 7 dni (' + esc(fnFmt(wFrom)) + ' do ' + esc(fnFmt(today)) + ') · dziś dzień ' + day + ' z ' + dim + ', czyli ' + Math.round(tempo * 100) + '% miesiąca · kwoty ' + esc(VATM) + '. Kafel: wynik tygodnia, zmiana względem poprzedniego tygodnia, wykres 8 tygodni i postęp do celu miesiąca.') + sum + html + form;
};
ROUTES.karta = () => window.pgKarta();
document.addEventListener('change', e => {
  const id = e.target && e.target.id; if(!id || id.indexOf('kkG_') !== 0) return;
  const sv = store.get('cele2', null) || {}, v = +e.target.value;
  if(e.target.value === '' || !(v >= 0)) delete sv[id.slice(4)]; else sv[id.slice(4)] = v;
  store.set('cele2', sv); rerender();
});
(function kkStyle(){
  if(document.getElementById('kkCss')) return;
  const st = document.createElement('style'); st.id = 'kkCss';
  st.textContent = `.kk-h{margin:22px 0 10px;font:var(--fw-semi) var(--fs-sm) var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--or)}
.kk-sum{margin-bottom:6px}.kk-form{margin-top:22px}.kk-form summary{cursor:pointer;font-weight:600}.kk-form .form{margin-top:12px}
.nt.kk-g .nt-t{color:var(--ok);font-weight:600}.nt.kk-y .nt-t{color:var(--warn);font-weight:600}.nt.kk-r .nt-t{color:var(--bad);font-weight:600}`;
  document.head.appendChild(st);
})();

/* gdyby dane wczytały się przed tym skryptem, narysuj widok jeszcze raz */
if(typeof D !== 'undefined' && D && typeof render === 'function') render(true);
