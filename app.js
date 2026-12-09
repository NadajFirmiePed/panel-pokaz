'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MIES = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień'];
const MIES3 = ['sty','lut','mar','kwi','maj','cze','lip','sie','wrz','paź','lis','gru'];
const DNI = ['PON','WT','ŚR','CZW','PT','SOB','ND'];
const DNI_PL = ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
const SRC = {'Facebook':'#3b6cf4', 'Instagram':'#d6479b', 'Strona WWW':'#FF7A00', 'Inne':'#9a948a'};
const SRC_KEYS = Object.keys(SRC);
const SRC_SHORT = {'Facebook':'FB', 'Instagram':'IG', 'Strona WWW':'WWW', 'Inne':'?'};
const emptySrc = () => ({'Facebook':0, 'Instagram':0, 'Strona WWW':0, 'Inne':0, total:0});
const NOTKA_PODZIAL = 'Podział Meta na Facebook i Instagram pojawi się po odświeżeniu danych.';

let D = null;
let S = {page:'start', sk:'mies', cal:null, sel:null, osz:null, mon:null, tasks:[], ping:null, chatBusy:false, repBusy:false};
const store = {
  get(k, d){ try { const v = localStorage.getItem('nfp_' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('nfp_' + k, JSON.stringify(v)); } catch(e){} }
};
const CFG = Object.assign({celCPL:50, auto:0, realizacja:0, prowSprz:10, prowSetter:5, osz:{}}, store.get('cfg', {})); /* realizacja = koszt realizacji usług w % wpłat netto, ustawia właściciel (domyślnie 0, bez założeń) */
const saveCfg = () => store.set('cfg', CFG);

/* ---------- formatowanie ---------- */
const arr = v => Array.isArray(v) ? v : v ? [v] : [];
const yes = v => v === true || v === '__YES__' || v === 'Yes' || v === 'true';
const plu = (n, a, b, c) => n === 1 ? a : (n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14)) ? b : c;
const nn = v => (v == null || v === '' || isNaN(+v)) ? null : +v;
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const MIESG = ['stycznia','lutego','marca','kwietnia','maja','czerwca','lipca','sierpnia','września','października','listopada','grudnia'];
const zl = n => (n == null || isNaN(n)) ? '–' : grp(Math.round(n)) + ' zł';
const zl2 = n => (n == null || isNaN(n)) ? '–' : grp(Math.trunc(Math.abs(n))).replace(/^/, n < 0 ? '-' : '') + ',' + Math.abs(n).toFixed(2).split('.')[1] + ' zł';
const num = n => (n == null || isNaN(n)) ? '–' : grp(Math.round(n));
const dec = (n, d=1) => (n == null || isNaN(n)) ? '–' : n.toLocaleString('pl-PL', {minimumFractionDigits:d, maximumFractionDigits:d});
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const d10 = s => (typeof s === 'string' ? s : s && s.start ? s.start : '').slice(0, 10);
const TODAY = () => (typeof D !== 'undefined' && D && D.demo && D.demo.dzis) ? D.demo.dzis : iso(new Date()); /* w trybie demo "dziś" = ostatni dzień danych przykładowych */
const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5);
const ago = s => { if(!s) return 'nigdy'; const m = Math.round((Date.now() - new Date(s).getTime())/60000); if(isNaN(m)) return 'nigdy'; return m < 1 ? 'przed chwilą' : m < 60 ? m + ' min temu' : m < 1440 ? Math.round(m/60) + ' godz. temu' : (d => d === 1 ? 'wczoraj' : d + ' dni temu')(Math.round(m/1440)); };
const sn = v => `<span class="sens">${esc(v)}</span>`;
const count = (arr, f) => { const o = {}; arr.forEach(x => { const k = f(x) || 'brak'; o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a,b) => b[1]-a[1]); };
const sum = (arr, f) => arr.reduce((a, x) => a + (nn(f(x)) || 0), 0);
const monthKey = s => (s || '').slice(0, 7);
const lastMonths = n => { const out = [], t = new Date(TODAY() + 'T12:00:00'); for(let i = n-1; i >= 0; i--){ const d = new Date(t.getFullYear(), t.getMonth() - i, 1); out.push(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0')); } return out; };
const mLabel = k => MIES3[+k.slice(5)-1];

/* TRYB DEMO: nakładka danych przykładowych (przełącznik w górnym pasku, adres ?demo=3|6|12). Bez niego panel działa jak dotąd. */
let DEMO = (() => { const q = new URLSearchParams(location.search).get('demo'); const v = q != null ? +q : store.get('demo', 0); return [3, 6, 12].includes(v) ? v : 12; })(); /* wersja pokazowa: zawsze dane testowe */
/* ŹRÓDŁO CRM: dane z bazy CRM Nadaj Firmie Pęd (tylko odczyt). DOMYŚLNIE na żywo (CRM); demo wybiera się w pasku (?demo=3|6|12) i zostaje zapamiętane. ?zrodlo=pliki = stare pliki Notiona. */
let CRMSRC = false; /* wersja pokazowa: bez CRM */ const __CRMSRC_STARE = (() => { const u = new URLSearchParams(location.search); if(u.get('demo') != null) return false; const z = u.get('zrodlo'); if(z === 'crm') return true; if(z === 'pliki') return false; if([3, 6, 12].includes(DEMO)) return false; return true; })();
if(CRMSRC) DEMO = 0;
function demoUI(){
  const s = $('#bDemo'), t = $('#demoTag');
  if(s) s.value = CRMSRC ? 'crm' : String(DEMO);
  if(t){ if(D && D.crm_blad){ t.textContent = 'CRM niedostępny: ' + D.crm_blad; t.hidden = false; } else { t.textContent = D && D.crm ? 'CRM NA ŻYWO: ' + D.crm.leady + ' zgłoszeń, ' + D.crm.klienci + ' klientów' : 'TRYB DEMO: przykładowe liczby'; t.hidden = !(D && (D.demo || D.crm)); } }
  document.body.classList.toggle('demo', !!(D && D.demo));
}
async function load(){
  try { const r = await fetch('dane/demo-' + DEMO + '.json?b=' + (window.__BUDOWA || ''), {cache:'no-store'}); D = await r.json(); /* wersja pokazowa: dane z pliku */ }
  catch(e){ D = null; }
  demoUI();
}
async function loadTasks(){ /* wersja pokazowa: zadania są przykładowe */ }
async function loadPing(){ S.ping = {agent: {ok: true, kod: 200, ms: 140}, strona: {ok: true, kod: 200, ms: 110}}; /* wersja pokazowa: przykładowe statusy (bez nich strony Platforma i Stan przerysowywałyby się w nieskończoność) */ }

/* ---------- dane znormalizowane ---------- */
const R = k => (D && D.notion && D.notion[k] && D.notion[k].wiersze) || [];
const titleOf = r => r['Nazwa'] || r['Numer faktury'] || r['Nazwa firmy'] || r['Tytuł'] || r['Imię i nazwisko'] || Object.values(r).find(v => typeof v === 'string' && !/^https?:/.test(v)) || '–';
function firmMap(){ const m = {}; R('firmy').forEach(f => m[f.url] = titleOf(f)); return m; }
const rel = (v, map) => arr(v).map(u => map[u] || '').filter(Boolean).join(', ');
function leads(){
  const rows = R('leady');
  if(rows.length) return rows.map(r => ({nazwa:r['Nazwa'] || r['Imię i nazwisko'], status:r['Status'], zrodlo:r['Źródło'], branza:r['Branża'], problem:r['Największy problem'], reklamy:r['Reklamy Meta'], wydatki:r['Wydatki na marketing/mies.'], utm:r['Kampania UTM'], reklama:r['Reklama'], zestaw:r['Zestaw'], platforma:r['Platforma'], etap:r['Etap'], wiek:r['Wiek'], data:d10(r['Data zgłoszenia'] || r['Utworzono']), setter:r['Setter'], opiekun:r['Opiekun'], telefon:r['Telefon'], email:r['E-mail'], firma:r['Nazwa firmy'], rozmowa:d10(r['Rozmowa z handlowcem']), rozmowaOdbyta:r['Rozmowa odbyta'], nastepny:d10(r['Następny kontakt']), powod:r['Powód odrzucenia'], url:r.url}));
  return ((D.leady && D.leady.leady) || []).map(l => Object.assign({}, l));
}
const kwotaBrutto = r => nn(r['Kwota brutto']) ?? (nn(r['Kwota netto']) != null ? r['Kwota netto'] * (1 + (parseFloat(r['Stawka VAT']) || 0) / 100) : null);
const plnRate = r => (r['Waluta'] === 'EUR' ? (nn(r['Kurs']) || 1) : 1);
const nettoPLN = r => nn(r['Kwota netto PLN']) ?? (nn(r['Kwota netto']) != null ? r['Kwota netto'] * plnRate(r) : 0);
const fInv = () => R('faktury').filter(r => r['Status'] !== 'Anulowana');
const isOpen = r => r['Status'] === 'Wystawiona' || r['Status'] === 'Częściowo opłacona';
/* ---------- BRUTTO / NETTO: jedno miejsce prawdy. Kwoty przychodowe w danych są BRUTTO (z VAT), koszty NETTO. ---------- */
const VAT_RATE = 0.23; /* domyślna stawka VAT; zmiana tylko tutaj */
let VATM = 'netto'; store.set('vat', 'netto'); /* ZAWSZE NETTO (Bart 2026-12-09: wszystko w netto, brutto tylko pod spodem). Przełącznik usunięty, zapamiętany wybór „brutto” z przeglądarki ignorowany. */
const vatNetto = () => VATM === 'netto';
const fnVat = x => (x == null || isNaN(x)) ? x : (VATM === 'netto' ? x / (1 + VAT_RATE) : x); /* kwota BRUTTO z danych -> kwota w wybranym trybie */
const fnVatNet = x => (x == null || isNaN(x)) ? x : (VATM === 'netto' ? x : x * (1 + VAT_RATE)); /* kwota NETTO z danych (np. szanse) -> kwota w wybranym trybie */
const fnVatSz = x => (D && D.demo) ? fnVat(x) : fnVatNet(x); /* wartość szansy: w danych prawdziwych netto, w demo przyjęta jako brutto (jak dotąd) */
const vatWord = () => VATM;
const pozostalo = r => fnVat((nn(r['Pozostało do zapłaty']) ?? ((kwotaBrutto(r) || 0) - (nn(r['Kwota zapłacona']) || 0))) * plnRate(r));
const dniPo = r => { const t = d10(r['Termin płatności']); return t ? dayDiff(TODAY(), t) : null; };
const overdue = () => fInv().filter(r => isOpen(r) && (dniPo(r) || 0) > 0);

/* Jedno źródło prawdy dla leadów z Mety: wiersze {d, src, leady, wydatki}.
   Gdy jest podział na platformy (D.meta_dp), bierzemy go. Gdy nie ma, dzienne leady Mety idą do 'Inne'. */
const metaPlat = p => { p = String(p == null ? '' : p).toLowerCase(); return p === 'facebook' ? 'Facebook' : p === 'instagram' ? 'Instagram' : 'Inne'; };
function metaSplit(){ const dp = D && D.meta_dp; return !!(dp && Array.isArray(dp.wiersze) && dp.wiersze.length); }
/* demo: leady z reklam i wydatki z modelu (dzień po dniu), zamiast migawek Mety; leady Facebook/Instagram z Notion nie liczą się drugi raz */
/* Jedno rozpoznawanie źródła zgłoszenia (odporne na warianty zapisu): używają go app.js, finanse.js i metrics.js */
const SRC_META_RE = /facebook|\bfb\b|instagram|\big\b|\bmeta\b/i;
const isMetaSrc = z => SRC_META_RE.test(String(z == null ? '' : z));
function srcCanon(z){
  z = String(z == null ? '' : z);
  if(/facebook|\bfb\b/i.test(z)) return 'Facebook';
  if(/instagram|\big\b/i.test(z)) return 'Instagram';
  if(/formularz|www|strona/i.test(z)) return 'Formularz www';
  if(/polecen/i.test(z)) return 'Polecenie';
  if(/linkedin/i.test(z)) return 'LinkedIn';
  return 'Inne';
}
/* dni, w których Meta ma zgłoszenia (liczone raz na wczytanie danych) */
let _mdCache = {d: null, m: null};
function metaLeadDays(){
  if(_mdCache.d !== D || !_mdCache.m){ const m = {}; try { metaLeadRows().forEach(x => { if(x.leady > 0) m[x.d] = (m[x.d] || 0) + x.leady; }); } catch(e){} _mdCache = {d: D, m}; }
  return _mdCache.m;
}
/* Lead z Notion o źródle Facebook/Instagram, gdy Meta ma zgłoszenia z tego dnia: ta osoba jest już policzona w zgłoszeniach z Mety (w demo zawsze). Zostaje na liście leadów, ale nie wchodzi do sum. */
const leadInMeta = l => !!(l && isMetaSrc(l.zrodlo) && (D && D.demo ? true : metaLeadDays()[l.data] > 0));
/* czy w danych jest choć jedna umówiona rozmowa (bez tego umówione/odbyte/przychodzenie to brak pomiaru, nie zero) */
let _rcCache = {d: null, v: false};
function hasCallData(){
  if(D && D.demo) return true;
  if(_rcCache.d !== D){ let v = false; try { v = leads().some(l => l.rozmowa); } catch(e){} _rcCache = {d: D, v}; }
  return _rcCache.v;
}
const NO_CALLS_TIP = 'Brak danych o umówionych rozmowach: Calendly nie jest podpięty';
/* NA ŻYWO liczymy wszystkie leady z CRM (piksel Meta pokazujemy osobno, nie sumujemy — więc nic nie dubluje). W DEMO leady FB/IG pochodzą z danych reklam, więc je wykluczamy, żeby nie liczyć dwa razy. */
const leadsNoDemoAds = () => (D && D.demo) ? leads().filter(l => !leadInMeta(l)) : leads();
function metaLeadRows(){
  if(D && D.demo){
    const o = [];
    (D.demo.dni || []).forEach(x => { o.push({d:x.d, src:'Facebook', leady:x.leadyFB || 0, wydatki:x.wydatkiFB || 0}); o.push({d:x.d, src:'Instagram', leady:x.leadyIG || 0, wydatki:x.wydatkiIG || 0}); });
    return o;
  }
  if(metaSplit()){
    const dp = D.meta_dp, kol = Array.isArray(dp.kolumny) && dp.kolumny.length ? dp.kolumny : ['d','platforma','wydatki','wyswietlenia','klikniecia','leady','lpv','zasieg'];
    const ix = n => kol.indexOf(n);
    return dp.wiersze.filter(w => Array.isArray(w) && w[ix('d')]).map(w => ({d:String(w[ix('d')]).slice(0, 10), src:metaPlat(w[ix('platforma')]), leady:nn(w[ix('leady')]) || 0, wydatki:nn(w[ix('wydatki')]) || 0}));
  }
  return ((D && D.meta_daily && D.meta_daily.dni) || []).filter(x => x && x.d).map(x => ({d:String(x.d).slice(0, 10), src:'Inne', leady:nn(x.leady) || 0, wydatki:nn(x.wydatki) || 0}));
}
const notionSrc = l => { const c = srcCanon(l.zrodlo); return c === 'Facebook' ? 'Facebook' : c === 'Instagram' ? 'Instagram' : c === 'Formularz www' ? 'Strona WWW' : 'Inne'; };
function leadsByDay(){
  const m = {};
  const add = (d, src, n) => { if(!d) return; (m[d] = m[d] || emptySrc()); m[d][src] += n; m[d].total += n; };
  if(D && D.demo){
    leadsNoDemoAds().forEach(l => add(l.data, notionSrc(l), 1));
    metaLeadRows().forEach(x => add(x.d, x.src, x.leady));
  } else {
    /* na żywo: WSZYSTKIE leady z CRM (wszystkie z reklam), platforma z UTM; bez UTM → „Strona WWW” (platforma nieznana).
       Mety NIE dokładamy, żeby nie liczyć leadów dwa razy — zgodne z leadMonths, finanse.js i Dashboardem sprzedaży. */
    leads().forEach(l => { const c = srcCanon(l.zrodlo); add(l.data, (c === 'Facebook' || c === 'Instagram') ? c : 'Strona WWW', 1); });
  }
  return m;
}
/* miesiące: liczby leadów wg 4 źródeł, leady reklamowe (tylko Meta) i wydatki Mety */
function leadMonths(){
  const m = {};
  const row = k => (m[k] = m[k] || {'Facebook':0, 'Instagram':0, 'Strona WWW':0, 'Inne':0, total:0, ads:0, wyd:0});
  if(D && D.demo){
    leadsNoDemoAds().forEach(l => { const k = l.data ? String(l.data).slice(0, 7) : null; if(!k) return; const r = row(k), s2 = notionSrc(l); r[s2] += 1; r.total += 1; });
    metaLeadRows().forEach(x => { const r = row(x.d.slice(0, 7)); r[x.src] += x.leady; r.total += x.leady; r.ads += x.leady; r.wyd += x.wydatki; });
  } else {
    /* na żywo: liczba leadów z CRM, WSZYSTKIE z reklam; bez UTM trafia do „Strona WWW” (platforma nieznana). Meta daje tylko wydatki. */
    leads().forEach(l => { const k = l.data ? String(l.data).slice(0, 7) : null; if(!k) return; const r = row(k), c = srcCanon(l.zrodlo); r[(c === 'Facebook' || c === 'Instagram') ? c : 'Strona WWW'] += 1; r.total += 1; r.ads += 1; });
    metaLeadRows().forEach(x => { const r = row(x.d.slice(0, 7)); r.wyd += x.wydatki; });
  }
  return m;
}

/* ---------- komponenty ---------- */
const tile = (t, v, s, extra, o) => window.NFPTile
  ? NFPTile.html(Object.assign({compact: true, label: t, val: v, sub: s || '', desc: s || '', delta: extra || '', cmp: extra ? undefined : false, cmpNote: 'Bez porównania z poprzednim okresem.'}, o || {}))
  : `<div class="tile"><small>${esc(t)}</small><b>${v}</b><i>${s || ''}</i>${extra ? '<div>' + extra + '</div>' : ''}</div>`;
const empty = (t, s) => `<div class="empty"><b>${esc(t)}</b><br>${s}</div>`;
const pill = (t, c) => `<span class="pill ${c || 'gr'}">${esc(t)}</span>`;
const head = (t, s) => `<div class="top"><div><h1>${esc(t)}</h1><p>${s || ''}</p></div></div>`;
const stamp = () => D.crm ? `<span class="note">dane: CRM na żywo (odczyt ${esc(D.crm.odczyt)}) · Meta ${esc(ago(D.meta_daily.pobrano))}</span>` : D.demo ? `<span class="note">dane przykładowe (tryb demo) · Meta prawdziwa</span>` : `<span class="note">dane: Notion ${esc(ago((D.notion.faktury || {}).pobrano || (D.notion.leady || {}).pobrano || (D.leady || {}).pobrano))} · Meta ${esc(ago(D.meta_daily.pobrano))}</span>`;
const dlt = (a, b) => b && (Math.abs(a - b) / b > 3 || b < 10 || (a - b) / b <= -1) ? `<span class="pill gr">było ${num(b)}</span>` : b ? `<span class="pill ${a >= b ? 'up' : 'dn'}">${a >= b ? '+' : ''}${Math.round((a-b)/b*100)}%</span>` : '';
const nlink = u => u ? ` <a class="lnk" href="${esc(u)}" target="_blank" rel="noopener">Notion</a>` : '';
function bars(vals, labels, o){
  o = o || {};
  const max = Math.max(1, ...vals);
  const avgV = o.avg ? vals.reduce((a,b) => a+b, 0) / (vals.length || 1) : null;
  return `<div class="bars">${avgV != null ? `<div class="avg" style="bottom:${(avgV/max)*130}px">średnia ${dec(avgV, 0)}</div>` : ''}${
    vals.map((v,i) => `<div class="b"${NFPTip.attr({h: o.heads && o.heads[i] || labels[i], rows: [{c: 'var(--or)', l: o.name || '', v: o.fmt ? o.fmt(v) : String(v)}]})}><em>${v ? esc(o.fmt ? o.fmt(v) : v) : ''}</em><i style="height:${(v/max)*130}px"></i></div>`).join('')}</div>
  <div class="xl">${labels.map((l, i) => `<span>${i % Math.ceil(labels.length / 16) === 0 ? esc(l) : ''}</span>`).join('')}</div>`;
}
function table(cols, rows, note){
  if(!rows.length) return empty('Brak danych', note || 'Odśwież dane albo uzupełnij bazę w Notion.');
  return `<div style="overflow:auto"><table><tr>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
function genericTable(rows, max){
  if(!rows.length) return empty('Brak wierszy', 'Baza w Notion jest pusta albo jeszcze jej nie pobrano. Kliknij Odśwież.');
  const keys = []; rows.forEach(r => Object.keys(r).forEach(k => { if(k !== 'url' && !keys.includes(k) && rows.some(x => x[k] != null && x[k] !== '')) keys.push(k); }));
  const ks = keys.slice(0, max || 8);
  return table(ks.map(k => [k, r => { const v = r[k]; return v == null ? '–' : Array.isArray(v) ? v.length + ' pow.' : typeof v === 'boolean' ? (v ? 'tak' : 'nie') : typeof v === 'object' ? sn(d10(v) || '–') : sn(typeof v === 'number' ? num(v) : v); }]).concat([['', r => nlink(r.url)]]), rows);
}
const toNotion = (t, u) => `<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
const NURL = {faktury:'https://app.notion.com/p/d2976b0346794705971b783717367b4d', koszty:'https://app.notion.com/p/4ba835d644504c25ad437fb953d85072', szanse:'https://app.notion.com/p/99ec17b34b9349bbbba0a84925ffdf68', leady:'https://app.notion.com/p/3e9802c3bc4e4ee59690efa477f05565', wynagrodzenia:'https://app.notion.com/p/82181ffaa3794ebc9c8dbad2d09f042a', prowizje:'https://app.notion.com/p/95390aace749409e8b057fc24ab9a5c9'};

/* ---------- KROK 3: skuteczność rozmów sprzedażowych (jedno źródło liczb: NFPM z metrics.js) ----------
   Skuteczność = nowi klienci / ODBYTE rozmowy w tym samym okresie, ZAWSZE w procentach; liczebność tylko w podpowiedzi (title). */
const SK_BTN = [['dzis','Dziś'],['tydz','Ten tydzień'],['mies','Ten miesiąc'],['pmies','Poprzedni miesiąc'],['kw','Ten kwartał'],['rok','Ten rok'],['wszystko','Wszystko']];
const SK_NAMES = {dzis:'Dziś', tydz:'Ten tydzień', mies:'Ten miesiąc', pmies:'Poprzedni miesiąc', kw:'Ten kwartał', rok:'Ten rok', wszystko:'Wszystko'};
const skOn = () => !!(window.NFPM && NFPM.breakdown);
const skSmall = c => c && c.small ? ' <span class="nfpm-ref">mała próba</span>' : '';
function skCell(c){ return (!c || !c.ok) ? '–' : `<b title="${esc(c.tip || c.sub)}">${esc(c.main)}</b>` + skSmall(c); }
function skTileC(label, c, pre, id, dlx){
  if(!c) return tile(label, '–', 'brak danych w tym okresie');
  const dl = dlx || (id && c.ok && c.prev && c.prev.ok ? NFPM.delta(c.pct, c.prev.pct, {pp: true, key: id}).html : '');
  return tile(label, `<span title="${esc(c.tip || c.sub)}">${esc(c.main)}</span>`, (pre ? esc(pre) + ': ' : '') + esc(c.sub) + skSmall(c), dl, {ring: c.ok ? c.pct : null, k: 'p', full: 'Skuteczność rozmów sprzedażowych: ' + label});
}
function skTile(label, id, pre){ let c = null; try { c = NFPM.conv(id); } catch(e){} return skTileC(label, c, pre, id); }
function skAttTile(label, id, pre){
  let a = null; try { a = NFPM.attendance(id); } catch(e){}
  if(!a) return tile(label, '–', 'brak danych w tym okresie');
  return tile(label, `<span title="${esc(a.tip)}">${esc(a.label)}</span>`, (pre ? esc(pre) + ': ' : '') + 'odbyte do umówionych rozmów' + (a.small ? ' <span class="nfpm-ref">mała próba</span>' : ''), '', {ring: a.ok ? a.pct : null, k: 'p'});
}
function skBar(){
  const r = skOn() ? NFPM.rangeOf(S.sk) : null;
  return `<div class="fn-per">${SK_BTN.map(b => `<button data-skp="${b[0]}" class="${S.sk === b[0] ? 'on' : ''}">${b[1]}</button>`).join('')}</div>` +
    (r ? `<div class="fn-scope"><b>${esc(SK_NAMES[S.sk])}</b>: ${r.from === r.to ? esc(fnFmt(r.from)) : esc(fnFmt(r.from)) + ' do ' + esc(fnFmt(r.to))}</div>` : '');
}
function skTable(sp, b){
  const none = `<div><div class="sd-sub" style="font-weight:700;margin:14px 0 6px">${esc(sp.title)}</div>${empty('Brak danych w tym okresie', 'Nie ma zgłoszeń ani rozmów, z których dałoby się policzyć skuteczność. Zera nie pokazuję, bo udawałyby dane.')}</div>`;
  if(!b || !b.rows.length) return none;
  const rows = b.rows.slice();
  if(sp.rank){
    const rk = rows.filter(r => r.c && r.c.ok).sort((x, y) => y.c.pct - x.c.pct || y.od - x.od);
    rows.forEach(r => { r.rk = rk.indexOf(r) + 1; });
    rows.sort((x, y) => (x.rk || 999) - (y.rk || 999));
  }
  const lim = sp.limit || 10;
  const row = r => `<tr><td>${sp.rank && r.rk ? '<b>' + r.rk + '.</b> ' : ''}${esc(r.k)}</td>${sp.zg ? `<td>${num(r.zg)}</td>` : ''}<td>${num(r.um)}</td><td>${num(r.od)}</td><td>${num(r.kl)}</td><td>${skCell(r.c)}</td></tr>`;
  const tot = `<tr class="fn-tot"><td>Razem</td>${sp.zg ? `<td>${num(b.tot.zg)}</td>` : ''}<td>${num(b.tot.um)}</td><td>${num(b.tot.od)}</td><td>${num(b.tot.kl)}</td><td>${skCell(b.tot.c)}</td></tr>`;
  const hd = `<tr><th>${esc(sp.first)}</th>${sp.zg ? '<th>Zgłoszenia</th>' : ''}<th>Umówione rozmowy</th><th>Odbyte rozmowy</th><th>Nowi klienci</th><th>Skuteczność</th></tr>`;
  const head1 = rows.slice(0, lim), rest = rows.slice(lim);
  const main = `<div style="overflow:auto"><table>${hd}${rest.length ? tot : ''}${head1.map(row).join('')}${rest.length ? '' : tot}</table></div>`;
  const more = rest.length ? `<details style="margin-top:8px"><summary style="cursor:pointer;color:var(--or);font-weight:600">Pokaż pozostałe ${rest.length} ${plu(rest.length, 'pozycję', 'pozycje', 'pozycji')}</summary><div style="overflow:auto"><table>${hd}${rest.map(row).join('')}</table></div></details>` : '';
  return `<div><div class="sd-sub" style="font-weight:700;margin:14px 0 6px">${esc(sp.title)}</div>${main}${more}</div>`;
}
function skHero(r){
  let cv = null; try { cv = NFPM.convRange(r.from, r.to); } catch(e){}
  if(!cv) return `<div class="tiles">${tile('Rozmowy umówione', '–', 'brak danych w tym okresie')}${tile('Rozmowy odbyte', '–', 'brak danych w tym okresie')}${tile('Przychodzenie na rozmowy', '–', 'brak danych w tym okresie')}${tile('Skuteczność rozmów', '–', 'brak danych w tym okresie')}</div>`;
  const a = cv.att, t = cv.t;
  return `<div class="tiles">${tile('Rozmowy umówione', t.umowione == null ? '–' : num(t.umowione), 'zapisy na rozmowę w okresie')}${tile('Rozmowy odbyte', t.odbyte == null ? '–' : num(t.odbyte), 'rozmowy, które się odbyły')}${tile('Przychodzenie na rozmowy', a ? `<span title="${esc(a.tip)}">${esc(a.label)}</span>` : '–', a ? 'odbyte do umówionych rozmów (dni zakończone)' + (a.small ? ' <span class="nfpm-ref">mała próba</span>' : '') : (t.umowione == null ? 'brak danych' : 'brak zakończonych dni w okresie'), '', Object.assign({ring: a && a.ok ? a.pct : null, k: 'p'}, t.umowione == null ? {desc: NO_CALLS_TIP} : {}))}${skTileC('Skuteczność rozmów', cv)}</div>`;
}
function skCard(title, sub, specs, o){
  o = o || {};
  if(!skOn()) return '';
  const r = NFPM.rangeOf(S.sk); if(!r) return '';
  const extraNote = o.note || '';
  let att = null, body = o.hero ? skHero(r) : '';
  if(!specs.length){ try { att = NFPM.attRange(r.from, r.to); } catch(e){} }
  specs.forEach(sp => { const b = NFPM.breakdown(r.from, r.to, sp.dim); if(b && !att) att = b.att; body += skTable(sp, b); });
  const min = NFPM.minTrials();
  const note = 'Skuteczność to nowi klienci podzieleni przez odbyte rozmowy w tym samym okresie. Najedź na procent, żeby zobaczyć liczby. „Mała próba” znaczy mniej niż ' + min + ' odbytych rozmów.' +
    (att && att.ok ? ' Przychodzenie na rozmowy w całym okresie: ' + att.label + ' (' + att.tip + '). Przychodzenia nie dzielę na osoby i źródła, bo karta leada nie zapisuje, czy umówiona rozmowa się odbyła.' : '') + (extraNote ? ' ' + extraNote : '');
  return `<div class="card"><h3>${esc(title)}</h3><div class="sub">${sub}</div>${skBar()}${body}<p class="note" style="margin-top:12px">${esc(note)}</p></div>`;
}
document.addEventListener('click', e => { const t = e.target.closest('[data-skp]'); if(!t || !SK_NAMES[t.dataset.skp]) return; S.sk = t.dataset.skp; render(true); });
/* tabela z ograniczoną liczbą widocznych wierszy; reszta w rozwijanej sekcji */
function tableMore(cols, rows, n, note){
  if(rows.length <= n) return table(cols, rows, note);
  return table(cols, rows.slice(0, n), note) + `<details style="margin-top:8px"><summary style="cursor:pointer;color:var(--or);font-weight:600">Pokaż pozostałe ${num(rows.length - n)} ${plu(rows.length - n, 'pozycję', 'pozycje', 'pozycji')} (razem ${num(rows.length)})</summary>${table(cols, rows.slice(n), note)}</details>`;
}

function skSentence(){
  if(!skOn()) return '';
  let c = null, a = null; try { c = NFPM.conv('miesiac'); a = NFPM.attendance('miesiac'); } catch(e){}
  let t;
  if(!c) return 'Skuteczności rozmów sprzedażowych w tym miesiącu nie da się policzyć, bo brakuje danych o rozmowach.';
  if(!c.ok) t = 'Skuteczności rozmów sprzedażowych w tym miesiącu nie da się policzyć, bo nie było jeszcze odbytych rozmów.';
  else {
    t = 'Skuteczność rozmów sprzedażowych w tym miesiącu wynosi ' + c.main + (c.small ? ' (mała próba)' : '');
    if(c.prev && c.prev.ok){ const d = NFPM.delta(c.pct, c.prev.pct, {pp: true, key: 'miesiac'}); t += ', ' + d.text; }
    t += '.';
  }
  if(a && a.ok) t += ' Na umówione rozmowy przychodzi ' + a.label + ' osób.';
  return t;
}
document.addEventListener('click', e => { const t = e.target.closest('[data-skcopy]'); if(!t) return; const txt = skSentence(); try { navigator.clipboard.writeText(txt); t.textContent = 'Skopiowano'; setTimeout(() => { t.textContent = 'Skopiuj wskaźniki'; }, 2000); } catch(er){ t.textContent = 'Nie udało się skopiować'; } });

/* ---------- menu ---------- */
const NAV = [
  ['FIRMA OGÓLNIE', [['start','Dashboard główny'],['karta','Karta wyników tygodniowa'],['mojdzien','Mój dzień'],['zatwierdzenia','Do zatwierdzenia'],['jarvis','Jarvis, asystent']]],
  ['FINANSE', [['findash','Dashboard finansowy'],['finanse','Kasa wg okresów'],['wplaty','Wpłaty (gotówka)'],['koszty','Koszty firmy'],['wynagrodzenia','Wynagrodzenia'],['rozliczenia','Rozliczenia: kto ile zarobił'],['oszczednosci','Oszczędności'],['wystawianie','Wystawianie faktur'],['przypomnienia','Przypomnienia klientom'],['zalegle','Zaległe płatności'],['notionfaktur','Notion a Fakturownia']]],
  ['SPRZEDAŻ', [['salesdash','Dashboard sprzedaży'],['sprzedaz','Zgłoszenia wg okresów'],['leady','Leady'],['calendly','Calendly'],['statusy','Statusy spotkań'],['raport','Raport dla dyrektora'],['setterzy','Setterzy'],['analityka','Analityka klientów'],['karty','Karty klientów'],['braki','Braki w CRM']]],
  ['MARKETING', [['mk-przeglad','Przegląd'],['mk-zrodla','Źródła leadów'],['mk-dni','Dni'],['mk-miesiace','Miesiąc po miesiącu'],['mk-kampanie','Kampanie'],['mk-reklamy','Zestawy i reklamy'],['mk-lejek','Lejek'],['mk-odbiorcy','Odbiorcy i miejsca'],['mk-kalendarz','Kalendarz i dni tygodnia'],['mk-porownanie','Porównanie okresów'],['mk-symulator','Symulator zysku'],['mk-raportai','Raport AI']]], /* każda zakładka dawnego Centrum Marketingu to osobna pozycja menu */
  ['SYSTEM', [['platforma','Platforma mentoringowa'],['studio','Studio Claude'],['historia','Historia działań'],['stan','Stan i ustawienia']]]
];
const SEKTOR = {}; NAV.forEach(g => g[1].forEach(p => SEKTOR[p[0]] = g[0]));
const TITLES = {}; NAV.forEach(g => g[1].forEach(p => TITLES[p[0]] = p[1]));

const BADGE_TIP = {zatwierdzenia:'Pozycje czekające na Twoją decyzję', przypomnienia:'Raty po terminie plus leady do ponownego kontaktu', statusy:'Nowe leady do kwalifikacji', braki:'Rekordy z brakującymi polami w CRM', 'mk-kampanie':'Aktywne kampanie (to nie zadania)'};
function badges(){
  const L = leads(), b = {};
  b.zatwierdzenia = approvals().length;
  b.przypomnienia = reminders().length + followups().length;
  b.statusy = L.filter(l => l.status === 'Nowy').length;
  b.braki = gaps().length;
  b['mk-kampanie'] = ((D.meta_campaigns || {}).kampanie || []).filter(c => c.status === 'ACTIVE').length;
  return b;
}
function renderNav(){
  const b = D ? badges() : {};
  const fa = document.activeElement, fsel = fa && fa.dataset && fa.dataset.p && fa.closest('#nav') ? '#nav a[data-p="' + fa.dataset.p + '"]' : null; /* odświeżenie menu nie może gubić fokusu klawiatury */
  $('#nav').innerHTML = NAV.map((g, gi) => { const act = g[1].some(p => p[0] === S.page); return `<section class="sec${act ? ' act' : ''}" data-sec="${gi}"><div class="grp" role="button" tabindex="0" aria-expanded="${act}"><i class="sd"></i>${g[0]}${(!act && g[1].reduce((n, p) => n + (b[p[0]] || 0), 0)) ? `<span class="bd gsum" title="Suma plakietek w tym sektorze">${g[1].reduce((n, p) => n + (b[p[0]] || 0), 0)}</span>` : ''}</div>` + g[1].map(p => `<a data-p="${p[0]}" href="#${p[0]}" class="${S.page === p[0] ? 'on' : ''}"${S.page === p[0] ? ' aria-current="page"' : ''}>${p[1]}${b[p[0]] ? `<span class="bd"${BADGE_TIP[p[0]] ? ' title="' + BADGE_TIP[p[0]] + '"' : ''}>${b[p[0]]}</span>` : ''}</a>`).join('') + `</section>`; }).join('');
  { const on = $('#nav .on'); if(on && on.scrollIntoView) on.scrollIntoView({block:'nearest'}); }
  if(fsel){ const nf = $(fsel); if(nf) nf.focus({preventScroll:true}); }
  $('#crumb').textContent = D ? 'NFP · ' + (TITLES[S.page] || '') + ' · ' + (D.job.stan === 'trwa' ? 'odświeżam dane...' : D.crm ? 'dane z CRM na żywo' : D.demo ? 'dane przykładowe (demo ' + D.demo.N + ' mies.)' : 'dane ' + ago((D.notion.faktury || {}).pobrano || D.meta_daily.pobrano)) : '';
  $('#bRefresh').disabled = !!(D && D.job.stan === 'trwa');
  $('#bRefresh').textContent = D && D.job.stan === 'trwa' ? '↻ Odświeżam...' : '↻ Odśwież';
}

/* ---------- logika wspólna ---------- */
function approvals(){
  const a = [];
  leads().filter(l => l.status === 'Nowy').forEach(l => a.push({typ:'Lead do kwalifikacji', t:l.nazwa, d:l.data, u:l.url, p:'leady'}));
  R('faktury').filter(r => r['Status'] === 'Do wystawienia' && (!d10(r['Termin płatności']) || d10(r['Termin płatności']) <= TODAY())).forEach(r => a.push({typ:'Rata do wystawienia', t:titleOf(r), d:d10(r['Termin płatności']), u:r.url, p:'wystawianie'}));
  R('koszty').filter(r => r['Status'] === 'Do zapłaty').forEach(r => a.push({typ:'Koszt do zapłaty', t:titleOf(r) + ' · ' + zl(nettoPLN(r)), d:d10(r['Termin płatności']), u:r.url, p:'koszty'}));
  R('prowizje').filter(r => /do (zatwierdz|wypłat)/i.test(String(r['Status'] || ''))).forEach(r => a.push({typ:'Prowizja', t:titleOf(r), d:'', u:r.url, p:'wynagrodzenia'}));
  R('szanse').filter(r => r['Alert']).forEach(r => a.push({typ:'Szansa wymaga uwagi', t:titleOf(r) + ' · ' + r['Alert'], d:d10(r['Data następnego kroku']), u:r.url, p:'statusy'}));
  return a;
}
function followups(){ return leads().filter(l => l.nastepny && l.nastepny <= TODAY() && !/Skonwertowany|Niezakwalifikowany/.test(l.status || '')); }
function reminders(){
  const a = overdue().map(r => ({typ:'Rata po terminie', t:titleOf(r), kw:pozostalo(r), dni:dniPo(r), etap:r['Etap windykacji'], firma:rel(r['Firma'], firmMap()), u:r.url}));
  return a;
}
function gaps(){
  const g = [];
  const hasL = R('leady').length > 0; leads().forEach(l => { const m = []; if(hasL && !l.telefon) m.push('telefon'); if(hasL && !l.email) m.push('e-mail'); if(!l.branza) m.push('branża'); if(m.length) g.push({typ:'Lead', t:l.nazwa, brak:m.join(', '), u:l.url}); });
  R('szanse').forEach(r => { const m = []; if(!nn(r['Wartość netto'])) m.push('wartość'); if(!r['Opiekun']) m.push('opiekun'); if(!d10(r['Data następnego kroku']) && !/Wygrana|Przegrana|Wstrzymana/.test(r['Etap'] || '')) m.push('data następnego kroku'); if(m.length) g.push({typ:'Szansa', t:titleOf(r), brak:m.join(', '), u:r.url}); });
  R('firmy').forEach(r => { const m = []; ['NIP','Strona www','Branża','Opiekun'].forEach(k => { if(k in r && !r[k]) m.push(k.toLowerCase()); }); if(m.length) g.push({typ:'Firma', t:titleOf(r), brak:m.join(', '), u:r.url}); });
  R('faktury').forEach(r => { if(!r['Link w programie fakturowym'] && r['Status'] !== 'Do wystawienia' && r['Status'] !== 'Anulowana') g.push({typ:'Faktura', t:titleOf(r), brak:'odnośnik do Fakturowni', u:r.url}); });
  return g;
}

/* ---------- strony ---------- */
function pgJarvis(){
  const L = leads(), ap = approvals(), od = overdue();
  const open = R('szanse').filter(r => !/Wygrana|Przegrana|Wstrzymana/.test(r['Etap'] || ''));
  const pipe = sum(open, r => fnVatSz(nn(r['Wartość PLN']) ?? r['Wartość netto']));
  const m = lastMonths(1)[0];
  const koszM = sum(R('koszty').filter(r => monthKey(d10(r['Data'])) === m), r => nettoPLN(r));
  const wplM = sum(R('faktury').filter(r => monthKey(d10(r['Data zapłaty'])) === m), r => fnVat(nn(r['Kwota zapłacona']) * plnRate(r)));
  const h = new Date().getHours();
  return `${window.hmHello ? window.hmHello() : '<div class="hello">' + (h < 11 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór') + ', Bart</div>'}<p class="sub">Jarvis patrzy na leady, finanse i reklamy NFP. ${stamp()}</p>
  <div class="tiles">
    ${(d => tile('Kasa dziś', d.any ? zl(d.kasa) : '–', 'wpłacone dziś') + tile('Zgłoszenia dziś', d.any ? num(d.leady) : '–', 'leady z reklam i spoza'))(window.fnDzis ? window.fnDzis() : {any:false})}
    ${skOn() ? skTile('Skuteczność rozmów', 'miesiac', 'ten miesiąc') : ''}
    ${tile('Do zatwierdzenia', num(ap.length), 'leady, raty, koszty, szanse')}
    ${tile('Wpłaty w tym miesiącu', zl(wplM), 'z faktur opłaconych')}
    ${(kp => kp ? tile('Koszty w tym miesiącu', zl(kp.total), 'pełny wynik, netto', '', {desc: 'Pełny wynik, kwoty netto: baza Koszty ' + zl(kp.baza) + ', reklamy z Mety ' + zl(kp.reklamy) + (kp.reszta > 0.5 ? ', wynagrodzenia, prowizje i koszt realizacji ' + zl(kp.reszta) : '') + '. Ta sama liczba co w Dashboardzie finansowym.'}) : tile('Koszty w tym miesiącu', zl(koszM), 'netto, tylko baza Koszty'))(window.fnCostParts ? fnCostParts('miesiac') : null)}
    ${tile('Należności po terminie', zl(sum(od, pozostalo)), num(od.length) + ' ' + plu(od.length, 'rata', 'raty', 'rat'))}
    ${tile('Lejek sprzedaży', zl(pipe), num(open.length) + ' ' + plu(open.length, 'otwarta szansa', 'otwarte szanse', 'otwartych szans'))}
    ${tile('Leady w Notion', num(L.length), 'nowych: ' + L.filter(l => l.status === 'Nowy').length)}
  </div>
  <div class="two"><div class="card"><h3>Porozmawiaj z Jarvisem</h3><div class="sub">Czyta Notion, Metę i Slacka. Wiadomości zostają w panelu.</div>${chatBox()}</div>
  <div class="card"><h3>Na co zwrócić uwagę</h3>${alerts().map(a => `<div class="chk"><i>•</i><div>${a}</div></div>`).join('') || '<span class="note">Nic pilnego.</span>'}</div></div>`;
}
function alerts(){
  const a = [], od = overdue();
  if(od.length) a.push('<b>' + od.length + ' ' + plu(od.length, 'rata po terminie', 'raty po terminie', 'rat po terminie') + '</b> na ' + zl(sum(od, pozostalo)) + '. <a class="lnk" data-p="zalegle">Zobacz</a>');
  const ap = approvals(); if(ap.length) a.push('<b>' + ap.length + ' ' + plu(ap.length, 'pozycja czeka', 'pozycje czekają', 'pozycji czeka') + ' na Twoją decyzję.</b> <a class="lnk" data-p="zatwierdzenia">Otwórz</a>');
  if(!D.demo && !D.meta_daily.dni.some(x => x.d >= iso(new Date(Date.now() - 30*864e5)))) a.push('Meta: brak wydatków w ostatnich 30 dniach, żadna kampania nie jest teraz opłacana.');
  if(D.notion_limit && D.notion_limit * 1000 > Date.now()) a.push('Notion: limit zapytań na Twoim planie został wyczerpany, odnowi się około ' + new Date(D.notion_limit * 1000).toLocaleTimeString('pl-PL', {hour:'2-digit', minute:'2-digit'}) + '. Do tego czasu panel pokazuje ostatnie migawki, Meta i Slack odświeżają się normalnie.');
  if(!R('szanse').length) a.push('Notion: baza Szanse sprzedażowe jest pusta, więc sprzedaż i lejek pokażą dane po pierwszych szansach.');
  if(!(D.slack.kanaly || []).length) a.push('Slack: brak kanału do podpięcia.');
  return a;
}
function chatBox(){
  const ms = D.chat || [];
  return `<div class="chatbox"><div id="msgs">${ms.length ? ms.map(m => `<div class="m ${esc(m.rola)}">${esc(m.tekst)}</div>`).join('') : '<div class="note">Zapytaj o leady, faktury, kampanie, koszty albo poproś o podpięcie kanału Slacka.</div>'}${S.chatBusy ? '<div class="m asystent">Claude pisze...</div>' : ''}</div>
  <div class="sugs">${['Podsumuj stan firmy','Jak idzie skuteczność rozmów?','Kto zalega z płatnością?','Co poprawić w kampaniach?','Jakie szanse są najbliżej zamknięcia?'].map(t => `<button data-sug="${esc(t)}">${esc(t)}</button>`).join('')}</div>
  <form id="chatF" style="display:flex;gap:8px;padding:12px;border-top:1px solid var(--line)"><textarea id="chatT" placeholder="Zapytaj Jarvisa..." style="flex:1;resize:none;height:44px;padding:9px 11px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:14px Inter"></textarea><button class="btn pri" ${S.chatBusy ? 'disabled' : ''}>Wyślij</button></form></div>`;
}

/* Zadania: w trybie demo wymyślone, realistyczne (bez żadnych danych Barta); bez demo prawdziwa lista z to_do.md */
function demoTasks(){
  const t = TODAY(), fd = d => { const x = new Date(d + 'T12:00:00'); return x.getDate() + ' ' + MIESG[x.getMonth()]; }, add = n => { const x = new Date(t + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const Z = (sekcja, tekst) => ({sekcja, gotowe: false, tekst});
  return [
    Z('🔴 Zaległe', 'Oddzwonić do leada, który prosił o kontakt w ' + fd(add(-2)) + ' (priorytet wysoki)'),
    Z('🔴 Zaległe', 'Zrobić follow-up po rozmowie sprzedażowej z ' + fd(add(-3)) + ' (priorytet wysoki)'),
    Z('🟡 Dzisiaj', 'Wystawić fakturę za pierwszą ratę 3 200 zł, termin do ' + fd(t) + ' (priorytet wysoki)'),
    Z('🟡 Dzisiaj', 'Zatwierdzić nową kreację reklamy w kampanii lead-gen (priorytet średni, do 15:00)'),
    Z('🟡 Dzisiaj', 'Przejrzeć raport tygodniowy i zapisać trzy wnioski (priorytet średni)'),
    Z('🟡 Dzisiaj', 'Przypomnieć klientowi o zaległej racie 1 800 zł (priorytet wysoki)'),
    Z('🟢 Jutro', 'Przygotować spotkanie z nowym klientem na ' + fd(add(1)) + ' (priorytet średni)'),
    Z('🟢 Jutro', 'Zaplanować posty na kolejny tydzień (priorytet niski)')
  ];
}
const taskList = () => D && D.demo ? demoTasks() : S.tasks;
function pgMojDzien(){
  const t = TODAY(), L = leads(), TL = taskList(), tsn = h => D && D.demo ? h : '<span class="sens">' + h + '</span>';
  const tasks = TL.filter(x => !x.gotowe && /Zaległe|Dzisiaj/.test(x.sekcja));
  const tom = TL.filter(x => !x.gotowe && /Jutro/.test(x.sekcja));
  const calls = L.filter(l => l.rozmowa === t || l.nastepny === t);
  const dueInv = fInv().filter(r => isOpen(r) && d10(r['Termin płatności']) && dayDiff(d10(r['Termin płatności']), t) >= 0 && dayDiff(d10(r['Termin płatności']), t) <= 7);
  const steps = R('szanse').filter(r => d10(r['Data następnego kroku']) && d10(r['Data następnego kroku']) <= t && !/Wygrana|Przegrana|Wstrzymana/.test(r['Etap'] || ''));
  const clean = x => esc(x.tekst.replace(/\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, '$1').replace(/\*\*|`/g, '').replace(/ [\u2014\u2013] /g, ': '));
  const sk = (() => { if(!skOn()) return ''; let d = null; try { d = NFPM.totals('dzis'); } catch(e){} 
    return `<div class="tiles">${tile('Rozmowy dziś', d && d.any && d.umowione != null ? num(d.umowione) : '–', d && d.any && d.odbyte != null ? 'umówione na dziś, odbytych ' + num(d.odbyte) : 'brak danych o rozmowach')}${skTile('Skuteczność rozmów w tym tygodniu', 'tydzien')}${skTile('Skuteczność rozmów w tym miesiącu', 'miesiac')}</div>`; })();
  return `<div class="top"><div><h1>Mój dzień</h1><p>${(d => DNI_PL[d.getDay()] + ', ' + d.getDate() + ' ' + MIESG[d.getMonth()])(new Date(t + 'T12:00:00'))}. Zadania z listy w vaulcie plus to, co wynika z Notion.</p></div></div>${sk}
  <div class="two"><div class="card"><h3>Zadania na dziś i zaległe</h3>${tasks.length ? tasks.map(x => `<div class="chk"><i>☐</i><div>${tsn(clean(x))} <span class="note">· ${esc(x.sekcja.replace(/^\S+\s/, ''))}</span></div></div>`).join('') : '<span class="note">Brak zadań na dziś w to_do.md.</span>'}${tom.length ? '<h3 style="margin-top:14px">Jutro</h3>' + tom.map(x => `<div class="chk"><i>☐</i><div>${tsn(clean(x))}</div></div>`).join('') : ''}</div>
  <div class="card"><h3>Dziś z Notion</h3>
    <b>Rozmowy i kontakty dziś</b> ${calls.length ? calls.map(l => `<div class="chk"><i>☎</i><div>${sn(l.nazwa)} ${l.rozmowa === t ? pill('rozmowa', 'bl') : pill('kontakt', 'wa')}</div></div>`).join('') : '<div class="note">Brak.</div>'}
    <b style="display:block;margin-top:10px">Kroki szans na dziś lub zaległe</b> ${steps.length ? steps.map(r => `<div class="chk"><i>→</i><div>${sn(titleOf(r))} · ${esc(r['Następny krok'] || '')}${nlink(r.url)}</div></div>`).join('') : '<div class="note">Brak.</div>'}
    <b style="display:block;margin-top:10px">Faktury z terminem w 7 dni</b> ${dueInv.length ? dueInv.map(r => `<div class="chk"><i>$</i><div>${sn(titleOf(r))} · ${zl(pozostalo(r))} · ${esc(d10(r['Termin płatności']))}</div></div>`).join('') : '<div class="note">Brak.</div>'}</div></div>`;
}

function pgZatwierdzenia(){
  const a = approvals();
  return head('Do zatwierdzenia', 'Wszystko, co czeka na Twoją decyzję w Notion. Raty do wystawienia pojawiają się tu w dniu terminu płatności, wcześniejsze nie wchodzą na listę. ' + stamp()) + `<div class="card">${table([['Typ', r => pill(r.typ, 'or')], ['Pozycja', r => sn(r.t)], ['Data', r => esc(r.d || '–')], ['', r => `<a class="lnk" data-p="${r.p}">Moduł</a>${nlink(r.u)}`]], a, 'Nic nie czeka na zatwierdzenie.')}</div>`;
}

function pgWplaty(){
  const inv = fInv(), paid = inv.filter(r => nn(r['Kwota zapłacona']) && d10(r['Data zapłaty']));
  const ms = lastMonths(6), cur = ms[ms.length-1], prv = ms[ms.length-2];
  const val = r => fnVat(nn(r['Kwota zapłacona']) * plnRate(r));
  const by = k => sum(paid.filter(r => monthKey(d10(r['Data zapłaty'])) === k), val);
  const dn = +TODAY().slice(8), byP = k => sum(paid.filter(r => monthKey(d10(r['Data zapłaty'])) === k && +d10(r['Data zapłaty']).slice(8) <= dn), val); /* poprzedni miesiąc za te same dni (równy odcinek czasu) */
  const open = inv.filter(isOpen);
  const upcoming = open.filter(r => d10(r['Termin płatności']) && dayDiff(d10(r['Termin płatności']), TODAY()) >= 0 && dayDiff(d10(r['Termin płatności']), TODAY()) <= 30);
  return head('Wpłaty (gotówka)', 'Pieniądze, które realnie wpłynęły (faktury opłacone). ' + stamp()) +
  `<div class="tiles">${(pd => pd ? tile('Prowizje do wypłaty', zl(pd.kwota), num(pd.n) + ' ' + plu(pd.n, 'pozycja', 'pozycje', 'pozycji') + (pd.wn ? ' wypłacalne teraz, proporcjonalnie do wpłat klientów (netto)' : ' sprzedawcy i setterów (netto)')) : tile('Prowizje do wypłaty', '–', 'brak danych o prowizjach'))(window.fnProwDo ? fnProwDo() : null)}${tile('Wpłaty w tym miesiącu', zl(by(cur)), 'poprzednio ' + zl(byP(prv)) + ' (do ' + dn + '. dnia miesiąca)', dlt(by(cur), byP(prv)))}${tile('Wpłaty, ostatnie 6 miesięcy', zl(sum(ms.map(by), x => x)), 'średnio ' + zl(sum(ms.map(by), x => x) / 6) + ' mies.')}${tile('Do wpłaty (wystawione, nieopłacone)', zl(sum(open, pozostalo)), num(open.length) + ' ' + plu(open.length, 'faktura', 'faktury', 'faktur'))}${(st => st && st.niewystawione > 0 ? tile('Do zafakturowania', zl(st.niewystawione), 'jeszcze niewystawione, osobno od Do wpłaty') : '')(window.fnStan && window.buildSeries ? fnStan(buildSeries()) : null)}${tile('W terminie 30 dni', zl(sum(upcoming, pozostalo)), num(upcoming.length) + ' ' + plu(upcoming.length, 'faktura', 'faktury', 'faktur'))}${skOn() ? skTile('Skuteczność rozmów', 'miesiac', 'ten miesiąc') : ''}</div>
  <div class="card"><h3>Cash miesiąc po miesiącu</h3>${paid.length ? bars(ms.map(by).map(Math.round), ms.map(mLabel), {fmt:zl, avg:true, name:'Wpłacone', heads:ms.map(k => NFPTip.month(k))}) : empty('Brak opłaconych faktur', 'Wpłaty pojawią się, gdy faktury w Notion dostaną datę zapłaty i kwotę zapłaconą.')}</div>
  <div class="card"><h3>Ostatnie wpłaty</h3>${table([['Faktura', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Data zapłaty', r => esc(d10(r['Data zapłaty']))], ['Kwota', r => sn(zl(val(r)))]], paid.sort((a,b) => d10(b['Data zapłaty']).localeCompare(d10(a['Data zapłaty']))).slice(0, 15))}</div>
  <div class="card"><h3>Kalendarz wpływów: najbliższe 30 dni</h3>${table([['Faktura', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Termin', r => esc(d10(r['Termin płatności']))], ['Pozostało', r => sn(zl(pozostalo(r)))]], upcoming.sort((a,b) => d10(a['Termin płatności']).localeCompare(d10(b['Termin płatności']))), 'Brak faktur z terminem w najbliższych 30 dniach.')}</div>`;
}

function pgKoszty(){
  const K = R('koszty'), ms = lastMonths(6);
  const by = k => sum(K.filter(r => monthKey(d10(r['Data'])) === k), nettoPLN);
  const catOf = r => arr(r['Kategoria']).join(', ') || 'brak';
  const cat = count(K, catOf).map(([c]) => [c, sum(K.filter(r => catOf(r) === c), nettoPLN)]).sort((a,b) => b[1] - a[1]);
  const cyc = K.filter(r => yes(r['Cykliczny'])), pay = K.filter(r => r['Status'] === 'Do zapłaty');
  const kp = window.fnCostParts ? fnCostParts('miesiac') : null;
  const kpTile = kp ? tile('Koszty łącznie (pełny wynik)', zl(kp.total), 'ten miesiąc, netto, jak w Dashboardzie finansowym', '', {desc: 'Pełny wynik firmy w tym miesiącu (kwoty netto): baza Koszty + reklamy z Mety' + (kp.reszta > 0.5 ? ' + wynagrodzenia, prowizje i koszt realizacji' : '') + '. Ta sama liczba co w Dashboardzie finansowym i na Jarvisie.'}) : '';
  const kpReal = kp ? (kp.real || 0) : 0, kpWyn = kp ? sum(R('wynagrodzenia'), r => (nn(r['Kwota']) || 0) * (window.monthFrac ? monthFrac(String(r['Miesiąc'] || '').slice(0, 7), kp.from, kp.to) : 0)) : 0, kpKor = kp ? kp.reszta - (kp.prow || 0) - kpWyn - kpReal : 0; /* wynagrodzenia z bazy proporcjonalnie do dni, reszta to korekta niepełnego miesiąca */
  const kpCard = kp ? `<div class="card"><h3>Z czego składa się pełny wynik kosztów (ten miesiąc, netto)</h3>${table([['Składnik', r => esc(r[0])], ['Kwota netto', r => zl(r[1])], ['Skąd', r => esc(r[2])]], [['Baza Koszty (kafel obok)', kp.bazaAll, 'wszystkie pozycje z Notion w tym miesiącu']].concat(kp.adsIn > 0.5 ? [['Bez faktur za reklamy z bazy Koszty', -kp.adsIn, 'reklamy liczę z Mety, żeby nie liczyć ich dwa razy']] : []).concat(kp.payEx > 0.5 ? [['Bez wynagrodzeń, prowizji i realizacji wpisanych w Koszty', -kp.payEx, 'liczę je osobno (bazy Wynagrodzenia i Prowizje, procent realizacji z ustawień), żeby nie liczyć ich dwa razy']] : []).concat([['Reklamy z Mety', kp.reklamy, 'wydatki reklamowe z Mety']]).concat(kp.reszta > 0.5 ? [['Wynagrodzenia stałe', kpWyn, 'z bazy Wynagrodzenia, proporcjonalnie do dni okresu']].concat(kpReal > 0.5 ? [['Koszty realizacji usług', kpReal, CFG.realizacja + '% wpłat netto (Twoje ustawienie w Stan i ustawienia)']] : []).concat(kp.prow > 0.5 ? [['Prowizje sprzedawcy i settera', kp.prow, 'sprzedawca ' + fnStw('sprz') + ' i setter ' + fnStw('setter') + ' wartości sprzedaży, netto']] : []).concat(Math.abs(kpKor) > 0.5 ? [['Korekta niepełnego miesiąca', kpKor, 'koszty miesięczne z bazy Koszty liczone do dziś, a nie za cały miesiąc']] : []) : []).concat([['Koszty łącznie (pełny wynik)', kp.total, 'tyle samo co kafel u góry, Jarvis i Dashboard finansowy']]))}</div>` : '';
  return head('Koszty firmy', 'Strona o bazie Koszty w Notion: kategorie i pozycje, kwoty netto w PLN. Kafel „Koszty łącznie (pełny wynik)” pokazuje koszty firmy tak samo jak Dashboard finansowy (baza Koszty + reklamy z Mety + wynagrodzenia i prowizje). ' + stamp()) +
  `<div class="tiles">${kpTile}${tile('Baza Koszty w tym miesiącu', zl(by(ms[5])), 'netto, tylko baza Koszty; poprzednio ' + zl(by(ms[4])), dlt(by(ms[5]), by(ms[4])))}${tile('Koszty cykliczne', zl(sum(cyc, nettoPLN)), num(cyc.length) + ' pozycji')}${tile('Do zapłaty', zl(sum(pay, nettoPLN)), num(pay.length) + ' pozycji')}${tile('Pozycje w bazie', num(K.length), 'wszystkie okresy')}${(() => { if(!skOn()) return ''; let t = null; try { t = NFPM.totals('miesiac'); } catch(e){} const cac = t && t.any && t.reklamy > 0 && t.klienci > 0 ? t.reklamy / t.klienci : null; return tile('Koszt pozyskania klienta', cac == null ? '–' : zl(cac), cac == null ? (t && t.any && t.klienci === 0 ? 'brak nowych klientów w tym miesiącu' : 'brak danych o reklamach') : 'ten miesiąc: reklamy ' + zl(t.reklamy) + ' na ' + num(t.klienci) + ' ' + plu(t.klienci, 'nowego klienta', 'nowych klientów', 'nowych klientów')); })()}</div>
  ${kpCard}
  <div class="card"><h3>Baza Koszty miesiąc po miesiącu (netto)</h3>${K.length ? bars(ms.map(by).map(Math.round), ms.map(mLabel), {fmt:zl, avg:true, name:'Koszty', heads:ms.map(k => NFPTip.month(k))}) : empty('Brak kosztów', 'Baza Koszty w Notion jest pusta.')}</div>
  <div class="two"><div class="card"><h3>Według kategorii (wszystkie okresy)</h3>${cat.length ? table([['Kategoria', r => esc(r[0])], ['Suma netto', r => zl(r[1])], ['Udział', r => dec(r[1] / sum(cat, x => x[1]) * 100, 0) + '%']], cat) : empty('Brak', 'Brak kosztów do pogrupowania.')}</div>
  <div class="card"><h3>Do zapłaty</h3>${table([['Koszt', r => sn(titleOf(r))], ['Dostawca', r => sn(r['Dostawca'] || '–')], ['Termin', r => esc(d10(r['Termin płatności']) || '–')], ['Netto', r => sn(zl(nettoPLN(r)))]], pay, 'Nic do zapłaty.')}</div></div>`;
}

const ROLE0 = [['Twórca kursów online',120],['Montażysta wideo',100],['Copywriter',110],['Grafik',90],['Specjalista Meta Ads',130],['Analityk danych',140]];
function pgOszczednosci(){
  const ms = lastMonths(6); if(!S.osz) S.osz = ms[5];
  const O = CFG.osz[S.osz] || (D && D.demo && D.demo.oszczednosci && D.demo.oszczednosci[S.osz]) || {koszt:0, role:{}}; /* demo: godziny i stawki z danych przykładowych, gdy nic nie wpisano ręcznie */
  const rows = ROLE0.map(r => { const o = O.role[r[0]] || {}; return {n:r[0], st:o.st ?? r[1], h:o.h || 0}; });
  const h = sum(rows, r => r.h), val = sum(rows, r => r.h * r.st), net = val - (O.koszt || 0);
  const ets = h / 168;
  return head('Oszczędności', 'Ile kosztowałaby praca, którą zrobiło AI, po stawkach rynkowych, miesiąc po miesiącu.') +
  `<div class="tabs" style="margin-bottom:12px">${ms.map(k => `<button data-osz="${k}" class="${S.osz === k ? 'on' : ''}">${MIES[+k.slice(5)-1].toLowerCase()} ${k.slice(0,4)}</button>`).join('')}</div>
  <div class="card" style="background:linear-gradient(135deg,var(--or2),var(--card))"><div class="sub">Oszczędności dzięki AI · ${MIES[+S.osz.slice(5)-1].toLowerCase()} ${S.osz.slice(0,4)}</div><div style="font:800 40px 'Bricolage Grotesque'">${zl(net)}</div>
  <p class="note">Tyle kosztowałaby ta praca u ludzi po stawkach rynkowych (${zl(val)}), po odjęciu kosztu narzędzi AI (${zl(O.koszt || 0)}). To ${dec(h, 1)} godz. pracy, czyli około ${dec(ets, 1)} etatu. Wpisz godziny poniżej, nic tu nie jest wymyślone.</p></div>
  <div class="tiles">${tile('Wartość pracy AI', zl(val), 'po stawkach rynkowych')}${tile('Koszt AI', zl(O.koszt || 0), 'abonamenty w miesiącu')}${tile('Godzin pracy', dec(h, 1), dec(ets, 1) + ' etatu (168 h)')}${tile('Zwrot z AI', O.koszt ? dec(val / O.koszt) + '×' : '–', 'wartość pracy / koszt AI')}${tile('1 godz. u człowieka', zl(h ? val / h : null), 'średnio po stawkach')}</div>
  <div class="card"><h3>Kogo nie musisz zatrudniać</h3><div class="sub">Godziny w miesiącu, które wykonało AI zamiast człowieka. Zapisuje się osobno dla każdego miesiąca.</div>
  ${rows.map(r => `<div class="hr"><div style="flex:1;font-weight:600">${esc(r.n)}</div><label class="note">stawka zł/h <input type="number" min="0" data-st="${esc(r.n)}" value="${r.st}"></label><label class="note">godzin <input type="number" min="0" data-h="${esc(r.n)}" value="${r.h}"></label><b style="min-width:90px;text-align:right">${zl(r.h * r.st)}</b></div>`).join('')}
  <div class="hr"><div style="flex:1;font-weight:600">Koszt narzędzi AI w miesiącu (zł)</div><input type="number" min="0" data-koszt="1" value="${O.koszt || 0}"></div></div>`;
}

function pgWystawianie(){
  const T = R('faktury').filter(r => r['Status'] === 'Do wystawienia');
  const iss = fInv().filter(r => r['Status'] !== 'Do wystawienia'), m = lastMonths(1)[0];
  return head('Wystawianie faktur', 'Faktury ze statusem „Do wystawienia” w bazie Faktury. ' + stamp()) +
  `<div class="tiles">${tile('Do wystawienia', num(T.length), zl(sum(T, nettoPLN)) + ' netto')}${tile('Wystawione w tym miesiącu', num(iss.filter(r => monthKey(d10(r['Data wystawienia'])) === m).length), zl(sum(iss.filter(r => monthKey(d10(r['Data wystawienia'])) === m), nettoPLN)) + ' netto')}</div>
  <div class="card"><h3>Kolejka do wystawienia</h3>${table([['Pozycja', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Netto', r => sn(zl(nettoPLN(r)))], ['', r => nlink(r.url)]], T, 'Nic nie czeka na wystawienie.')}</div>
  <div class="card"><h3>Ostatnio wystawione</h3>${table([['Numer', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Data', r => esc(d10(r['Data wystawienia']))], ['Netto PLN', r => sn(zl(nettoPLN(r)))], ['Status', r => pill(r['Status'] || '–', r['Status'] === 'Opłacona' ? 'up' : 'bl')]], iss.sort((a,b) => d10(b['Data wystawienia']).localeCompare(d10(a['Data wystawienia']))).slice(0, 12))}</div>`;
}

function pgPrzypomnienia(){
  const a = reminders(), fu = followups();
  return head('Przypomnienia klientom', 'Raty po terminie z etapem windykacji oraz leady, do których czas wrócić. ' + stamp()) +
  `<div class="card"><h3>Raty do przypomnienia</h3>${table([['Rata', r => sn(r.t)], ['Firma', r => sn(r.firma || '–')], ['Do zapłaty', r => sn(zl(r.kw))], ['Dni po terminie', r => num(r.dni)], ['Etap', r => pill(r.etap || '–', 'wa')], ['', r => nlink(r.u)]], a.sort((x, y) => y.dni - x.dni), 'Nikt nie zalega, nie trzeba przypominać.')}</div>
  <div class="card"><h3>Leady do ponownego kontaktu</h3>${table([['Lead', r => sn(r.nazwa)], ['Status', r => pill(r.status || '–', 'bl')], ['Następny kontakt', r => esc(r.nastepny)], ['', r => nlink(r.url)]], fu, 'Brak leadów z zaległym następnym kontaktem.')}</div>`;
}

function pgZalegle(){
  const o = overdue(), b = FN_AGE.slice(1).map(x => [x.s, x.min, x.max]); /* wspólny podział wiekowania (finanse.js) */
  const bv = b.map(x => sum(o.filter(r => dniPo(r) >= x[1] && dniPo(r) <= x[2]), pozostalo));
  return head('Zaległe płatności', 'Raty opłacone częściowo lub wcale, po terminie. ' + stamp()) +
  `<div class="tiles">${tile('Zaległości łącznie', zl(sum(o, pozostalo)), num(o.length) + ' ' + plu(o.length, 'rata', 'raty', 'rat'))}${b.map((x, i) => tile('Po terminie ' + x[0], zl(bv[i]), (c => num(c) + ' ' + plu(c, 'rata', 'raty', 'rat'))(o.filter(r => dniPo(r) >= x[1] && dniPo(r) <= x[2]).length))).join('')}</div>
  <div class="card"><h3>Zaległości wg wieku</h3>${o.length ? bars(bv.map(Math.round), b.map(x => x[0]), {fmt:zl, name:'Zaległości'}) : empty('Brak zaległości', 'Żadna otwarta rata nie jest po terminie.')}</div>
  <div class="card"><h3>Lista</h3>${table([['Rata', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Termin', r => esc(d10(r['Termin płatności']))], ['Dni po terminie', r => num(dniPo(r))], ['Pozostało', r => sn(zl(pozostalo(r)))], ['Etap windykacji', r => pill(r['Etap windykacji'] || '–', 'wa')], ['', r => nlink(r.url)]], o.sort((a, b) => dniPo(b) - dniPo(a)), 'Brak zaległych płatności.')}</div>`;
}

function pgNotionFaktur(){
  const F = R('faktury'), ms = lastMonths(6);
  const noLink = F.filter(r => !r['Link w programie fakturowym'] && r['Status'] !== 'Do wystawienia' && r['Status'] !== 'Anulowana');
  const by = k => F.filter(r => monthKey(d10(r['Data wystawienia'])) === k && r['Status'] !== 'Anulowana');
  return head('Notion a Fakturownia', 'Czy faktury w Notion mają odnośnik do programu fakturowego. Bezpośredniego połączenia z Fakturownią jeszcze nie ma, więc sprawdzam spójność po stronie Notion.') +
  `<div class="tiles">${tile('Faktury w Notion', num(F.length), 'wszystkie statusy')}${tile('Bez odnośnika do programu', num(noLink.length), 'nie da się ich zestawić')}${tile('Opłacone', num(F.filter(r => r['Status'] === 'Opłacona').length), '')}${tile('Anulowane', num(F.filter(r => r['Status'] === 'Anulowana').length), '')}</div>
  <div class="card"><h3>Faktury wg miesiąca wystawienia (netto PLN)</h3>${F.length ? bars(ms.map(k => Math.round(sum(by(k), nettoPLN))), ms.map(mLabel), {fmt:zl, name:'Faktury netto', heads:ms.map(k => NFPTip.month(k))}) : empty('Brak faktur w Notion', 'Baza Faktury jest pusta. Gdy Fakturownia zostanie podpięta (Zapier lub API), zestawię liczby po obu stronach.')}</div>
  <div class="card"><h3>Faktury bez odnośnika do Fakturowni</h3>${table([['Numer', r => sn(titleOf(r))], ['Firma', r => sn(rel(r['Firma'], firmMap()))], ['Status', r => pill(r['Status'] || '–')], ['', r => nlink(r.url)]], noLink, 'Wszystkie faktury mają odnośnik.')}</div>`;
}

/* --- Leady --- */
function calCard(){
  const byDay = leadsByDay(), tp = TODAY().split('-'), now = new Date(+tp[0], +tp[1] - 1, +tp[2]); /* "dziś" z TODAY(): w demo ostatni dzień danych */
  if(!S.cal) S.cal = {y:now.getFullYear(), m:now.getMonth()};
  const {y, m} = S.cal, first = new Date(y, m, 1), dim = new Date(y, m+1, 0).getDate();
  const isCur = y === now.getFullYear() && m === now.getMonth(), elapsed = isCur ? now.getDate() : dim;
  const sm = (yy, mm, lim) => { let t = 0, w = 0, wd = 0, best = {n:-1, d:''}; const src = emptySrc(); delete src.total;
    for(let d = 1; d <= lim; d++){ const dt = new Date(yy, mm, d), r = byDay[iso(dt)] || emptySrc(); t += r.total; const wk = dt.getDay() % 6 !== 0; if(wk){ w += r.total; wd++; } if(r.total > best.n) best = {n:r.total, d:dt}; Object.keys(src).forEach(k => src[k] += r[k]); }
    return {t, w, wd, best, src}; };
  const cur = sm(y, m, elapsed), py = m === 0 ? y-1 : y, pm = m === 0 ? 11 : m-1, pdim = new Date(py, pm+1, 0).getDate(), prv = sm(py, pm, pdim);
  const avg = cur.t / elapsed, pavg = prv.t / pdim, avgW = cur.wd ? cur.w / cur.wd : 0, pavgW = prv.wd ? prv.w / prv.wd : 0;
  const max = Math.max(1, ...Array.from({length:dim}, (_, i) => (byDay[iso(new Date(y, m, i+1))] || {total:0}).total));
  const off = (first.getDay() + 6) % 7;
  let cells = DNI.map(d => `<div class="h">${d}</div>`).join('') + '<div></div>'.repeat(off);
  for(let d = 1; d <= dim; d++){
    const dt = new Date(y, m, d), k = iso(dt), r = byDay[k] || emptySrc(), future = dt > now, a = r.total ? .12 + .55 * (r.total / max) : 0;
    const parts = SRC_KEYS.filter(s => r[s]).map(s => `${SRC_SHORT[s]} ${r[s]}`).join(' ');
    cells += `<div class="cell ${r.total ? '' : 'z'} ${future ? 'off' : ''} ${k === iso(now) ? 'today' : ''} ${S.sel === k ? 'sel' : ''}" ${future ? '' : `data-day="${k}"`} style="${r.total ? `background:rgba(255,122,0,${a})` : ''}"><small>${d}</small>${future ? '' : `<b>${r.total}</b><span class="src">${esc(parts)}</span>${r.total ? `<div class="seg">${SRC_KEYS.map(s => r[s] ? `<span style="flex:${r[s]};background:${SRC[s]}"></span>` : '').join('')}</div>` : ''}`}</div>`;
  }
  let det = '';
  if(S.sel){ const r = byDay[S.sel] || emptySrc(), ls = leads().filter(l => l.data === S.sel);
    det = `<div class="card" style="margin-top:14px;background:var(--bg)"><h3>${esc(S.sel)}: ${r.total} leadów</h3><div class="sub">${SRC_KEYS.map(k => k + ' ' + r[k]).join(', ')}</div>${ls.length ? table([['Lead', l => sn(l.nazwa)], ['Źródło', l => esc(l.zrodlo || '–')], ['Branża', l => esc(l.branza || '–')], ['Problem', l => esc(l.problem || '–')]], ls) : '<span class="note">Brak leadów z Notion tego dnia.</span>'}</div>`; }
  const rows = []; for(let d = 1; d <= elapsed; d++){ const k = iso(new Date(y, m, d)), r = byDay[k]; if(r) rows.push(`<tr><td>${k}</td>${SRC_KEYS.map(s => `<td>${r[s]}</td>`).join('')}<td><b>${r.total}</b></td></tr>`); }
  return `<div class="card"><h3>Kalendarz leadów</h3>
    <div style="display:flex;gap:10px;justify-content:center;align-items:center;margin:6px 0 10px"><button class="btn" data-cal="-1">‹</button><b style="font:800 18px 'Bricolage Grotesque';min-width:170px;text-align:center">${MIES[m]} ${y}</b><button class="btn" data-cal="1">›</button></div>
    <div class="tiles">${tile('Średnio dziennie', dec(avg), 'poprzednio ' + dec(pavg), dlt(avg, pavg))}${tile('Średnio w dzień roboczy', dec(avgW), 'poprzednio ' + dec(pavgW), dlt(avgW, pavgW))}${tile('Razem w miesiącu', num(cur.t), SRC_KEYS.map(k => SRC_SHORT[k] + ' ' + cur.src[k]).join(', '))}${tile('Najlepszy dzień', cur.best.n > 0 ? num(cur.best.n) : '–', cur.best.n > 0 ? esc(iso(cur.best.d)) : 'brak leadów')}${(() => { if(!skOn()) return ''; const f = iso(first), e = iso(new Date(y, m + 1, 0)), tt = NFPM.today(), to = e < tt ? e : tt; let cv = null; if(f <= to){ try { cv = NFPM.convRange(f, to); } catch(er){} } return tile('Rozmowy odbyte w miesiącu', cv && cv.t.odbyte != null ? num(cv.t.odbyte) : '–', cv ? 'z kalendarza rozmów, ten sam miesiąc' : 'brak danych') + skTileC('Skuteczność rozmów w miesiącu', cv); })()}</div>
    <div class="cal">${cells}</div>
    <div class="legend">${SRC_KEYS.map(k => `<span><i class="dot" style="background:${SRC[k]}"></i>${k} ${cur.src[k]}</span>`).join('')}</div>${metaSplit() ? '' : `<p class="note">${NOTKA_PODZIAL}</p>`}${det}
    <details style="margin-top:8px"><summary style="cursor:pointer;color:var(--or);font-weight:600">Tabela dzień po dniu według źródła</summary>${rows.length ? `<table><tr><th>Dzień</th>${SRC_KEYS.map(k => `<th>${k}</th>`).join('')}<th>Razem</th></tr>${rows.join('')}</table>` : '<p class="note">Brak leadów w tym miesiącu.</p>'}</details>
    <p class="note">Liczba leadów według daty zgłoszenia. Średnia dzienna to leady podzielone przez dni od 1. do dziś. Im ciemniejszy dzień, tym więcej leadów. Kliknij dzień, żeby zobaczyć, skąd przyszły. Skróty: FB Facebook, IG Instagram, WWW strona, ? inne.</p></div>`;
}
function platformTable(){
  /* PORÓWNANIE dwóch źródeł obok siebie (bez sumowania): CRM = realne zgłoszenia z formularza (platforma z UTM),
     Meta = zdarzenia piksela „Lead". Różnią się, bo Meta liczy kliknięcia piksela, a CRM wypełnione formularze. */
  const L = leads();
  const scls = l => { const c = srcCanon(l.zrodlo); return (c === 'Facebook' || c === 'Instagram') ? c : c === 'Formularz www' ? 'Strona WWW' : 'Inne'; };
  const crm = {'Facebook':0, 'Instagram':0, 'Strona WWW':0, 'Inne':0};
  L.forEach(l => { const s2 = scls(l); crm[s2] = (crm[s2] || 0) + 1; });
  const M = metaLeadRows(), meta = k => { const a = M.filter(x => x.src === k); return {n:sum(a, x => x.leady), w:sum(a, x => x.wydatki)}; };
  const fb = meta('Facebook'), ig = meta('Instagram'), inn = meta('Inne');
  const rows = [
    {k:'Facebook', crm:crm.Facebook, mn:fb.n, w:fb.w},
    {k:'Instagram', crm:crm.Instagram, mn:ig.n, w:ig.w},
    {k:'Z reklam, bez UTM (platforma nieznana)', crm:crm['Strona WWW'] + crm.Inne, mn:inn.n || null, w:inn.w}
  ].filter(r => r.crm > 0 || r.mn || r.w);
  const tc = sum(rows, r => r.crm), tm = sum(rows, r => r.mn || 0), tw = sum(rows, r => r.w);
  rows.push({k:'Razem', crm:tc, mn:tm, w:tw, razem:true});
  return table([
    ['Źródło', r => r.razem ? `<b>Razem</b>` : `<b>${esc(r.k)}</b>`],
    ['Leady z CRM', r => num(r.crm)],
    ['Leady z Mety (piksel)', r => r.mn == null ? '–' : num(r.mn)],
    ['Wydatki Meta', r => r.w ? zl(r.w) : '–'],
    ['Koszt leada (Meta)', r => r.w && r.mn ? zl(r.w / r.mn) : '–']
  ], rows) +
    `<p class="note"><b>Wszystkie leady są z reklam</b> (brak innego pozyskiwania). Dwie kolumny do porównania, nie sumujemy ich. „Leady z CRM" to realne zgłoszenia z formularza; gdzie formularz doniósł UTM, znamy platformę (Facebook/Instagram), a gdzie nie, lead i tak jest z reklamy, tylko platforma nieznana. „Leady z Mety" to zdarzenia piksela „Lead". Różnica (CRM ${tc} vs Meta ${tm}) jest normalna: Meta liczy kliknięcia piksela, CRM wypełnione formularze. Koszt leada liczony z leadów Mety.</p>`;
}
function wonCycle(){
  const w = R('szanse').filter(r => r['Etap'] === 'Wygrana');
  /* od zgłoszenia do dnia „Kupił” (Data domknięcia); Data zamknięcia to od 2026-12-01 dzień rozmowy głównej */
  return w.map(r => ({d:nn(r['Długość cyklu (dni)']) ?? (d10(r['Data domknięcia'] || r['Data zamknięcia']) && d10(r['Utworzono']) ? dayDiff(d10(r['Data domknięcia'] || r['Data zamknięcia']), d10(r['Utworzono'])) : null), v:fnVatSz(nn(r['Wartość PLN']) ?? nn(r['Wartość netto'])), r})).filter(x => x.d != null);
}
/* ---------- Skąd pochodzi pieniądz: atrybucja klientów i kasy do każdego wymiaru ---------- */
const _kidOf = u => { const m = /:(\d+)\b/.exec(String(u == null ? '' : u)); return m ? m[1] : null; };
function plecZImienia(nazwa){
  const im = String(nazwa == null ? '' : nazwa).trim().split(/\s+/)[0].toLowerCase();
  if(!im) return 'nieznana';
  const MESKIE = ['kuba','barnaba','bonawentura','dyzma','kosma','jarema','sawa','nikita','luca','aleksa','kociołek','mustafa','nikola'];
  const ZENSKIE = ['noemi','karmen','carmen','ingrid','abigail','dagny','ines','inez','miriam','rut','ruth','ester','esther','nour','jennifer','doris','beatrycze','ingeborg'];
  if(MESKIE.includes(im)) return 'Mężczyzna';
  if(ZENSKIE.includes(im)) return 'Kobieta';
  return /a$/.test(im) ? 'Kobieta' : 'Mężczyzna';
}
let _revCache = {d: null, m: null};
function revKontakt(){
  if(_revCache.d === D && _revCache.m) return _revCache.m;
  const rev = {}, put = id => rev[id] || (rev[id] = {netto: 0, wpl: 0, klient: false});
  R('szanse').filter(r => r['Etap'] === 'Wygrana').forEach(r => { const id = _kidOf(r.url); if(!id) return; const o = put(id); o.klient = true; o.netto += fnVatSz(nn(r['Wartość PLN']) ?? nn(r['Wartość netto']) ?? 0); });
  fInv().forEach(r => { const paid = nn(r['Kwota zapłacona']); if(!paid) return; const id = _kidOf((r['Firma'] || [])[0]); if(!id) return; put(id).wpl += fnVatNet(paid / (1 + VAT_RATE)); }); /* rata jest brutto; netto = /1.23, potem tryb */
  _revCache = {d: D, m: rev};
  return rev;
}
function kasaWg(L, dimFn){
  const rev = revKontakt(), g = {};
  L.forEach(l => { const k = dimFn(l) || '—', o = g[k] || (g[k] = {k, leady: 0, klienci: 0, netto: 0, wpl: 0}); o.leady++; const rv = rev[_kidOf(l.url)]; if(rv && rv.klient){ o.klienci++; o.netto += rv.netto; o.wpl += rv.wpl; } });
  return Object.values(g).sort((a, b) => b.netto - a.netto || b.leady - a.leady);
}
function kasaTabela(L, dimFn, nazwa, uwaga){
  const rows = kasaWg(L, dimFn);
  if(!rows.length) return '';
  const T = rows.reduce((a, r) => ({leady: a.leady + r.leady, klienci: a.klienci + r.klienci, netto: a.netto + r.netto, wpl: a.wpl + r.wpl}), {leady: 0, klienci: 0, netto: 0, wpl: 0});
  const konw = r => r.leady ? Math.round(r.klienci / r.leady * 100) + '%' : '–';
  const tr = r => `<tr><td>${esc(r.k)}</td><td>${num(r.leady)}</td><td>${num(r.klienci)}</td><td>${r.klienci ? konw(r) : '<span class="note">0%</span>'}</td><td>${r.netto ? '<b>' + zl(r.netto) + '</b>' : '<span class="note">–</span>'}</td><td>${r.wpl ? zl(r.wpl) : '<span class="note">–</span>'}</td></tr>`;
  const tot = `<tr style="border-top:2px solid var(--ink)"><td><b>Razem</b></td><td><b>${num(T.leady)}</b></td><td><b>${num(T.klienci)}</b></td><td><b>${konw(T)}</b></td><td><b>${zl(T.netto)}</b></td><td><b>${zl(T.wpl)}</b></td></tr>`;
  return `<div style="margin-top:16px"><div style="font-weight:700;margin-bottom:6px;font-size:14px">${esc(nazwa)}</div><div style="overflow:auto"><table><tr><th>${esc(nazwa)}</th><th>Leady</th><th>Klienci</th><th>Konwersja</th><th>Zakontraktowane</th><th>Wpłacone</th></tr>${rows.map(tr).join('')}${tot}</table></div>${uwaga ? '<p class="note">' + uwaga + '</p>' : ''}</div>`;
}
function pieniadzCard(L){
  const pr = kasaWg(L, l => l.problem || 'brak');
  const kasaTop = pr.filter(r => r.netto > 0)[0];
  const konwTop = pr.filter(r => r.klienci > 0).slice().sort((a, b) => (b.klienci / b.leady) - (a.klienci / a.leady))[0];
  const burn = pr.filter(r => r.klienci === 0 && r.leady > 0).slice().sort((a, b) => b.leady - a.leady)[0];
  const kafle = `<div class="tiles">${tile('Najwięcej kasy', kasaTop ? zl(kasaTop.netto) : '–', kasaTop ? esc(kasaTop.k) : 'brak sprzedaży')}${tile('Najlepsza konwersja', konwTop ? Math.round(konwTop.klienci / konwTop.leady * 100) + '%' : '–', konwTop ? esc(konwTop.k) + ' (' + konwTop.klienci + '/' + konwTop.leady + ')' : 'brak')}${tile('Przepalona uwaga', burn ? num(burn.leady) + ' leadów → 0 sprzedaży' : '–', burn ? esc(burn.k) : 'wszystko konwertuje')}</div>`;
  const utm = 'Dopasowanie klienta po znaczniku UTM zgłoszenia. Leady, które nie doniosły UTM, trafiają do „bez UTM”.';
  return `<div class="card"><h3>Skąd pochodzi pieniądz</h3><div class="sub">Dla każdej odpowiedzi i źródła: ile leadów, ilu kupiło i ile kasy zostawili. Posortowane od najwięcej pieniądza. Kwoty ${vatNetto() ? 'netto' : 'brutto'}.</div>${kafle}
  ${kasaTabela(L, l => l.problem || 'brak', 'Największy problem')}
  ${kasaTabela(L, l => l.branza || 'brak', 'Branża')}
  ${kasaTabela(L, l => plecZImienia(l.nazwa), 'Płeć (po imieniu)', 'Płeć wyprowadzam z imienia zgłaszającego: polskie imiona na „-a” to kobieta, reszta mężczyzna (z wyjątkami). To przybliżenie, nie deklaracja klienta.')}
  ${kasaTabela(L, l => { const c = srcCanon(l.zrodlo); return c === 'Facebook' || c === 'Instagram' ? c : 'platforma nieznana'; }, 'Platforma')}
  ${kasaTabela(L, l => l.utm || 'bez UTM', 'Kampania (UTM)', utm)}
  ${kasaTabela(L, l => l.reklama || 'bez UTM', 'Reklama (UTM)', utm)}
  ${kasaTabela(L, l => l.wydatki || 'brak', 'Wydatki na podwykonawców')}
  </div>`;
}
function pgLeady(){
  const L = leads(), lm = leadMonths(), keys = lastMonths(6), z0 = {'Facebook':0, 'Instagram':0, 'Strona WWW':0, 'Inne':0, total:0, ads:0, wyd:0};
  const won = R('szanse').filter(r => r['Etap'] === 'Wygrana'), wonBy = k => won.filter(r => monthKey(d10(r['Data zamknięcia'])) === k);
  const MC = {}; keys.forEach(k => { MC[k] = null; if(!skOn()) return; const from = k + '-01', end = fnMEnd(+k.slice(0, 4), +k.slice(5, 7)), tt = NFPM.today(), to = end < tt ? end : tt; if(from > to) return; try { MC[k] = NFPM.convRange(from, to); } catch(e){} });
  const saleN = k => MC[k] && MC[k].t.klienci != null ? MC[k].t.klienci : wonBy(k).length, saleV = k => MC[k] && MC[k].t.zakontraktowane != null ? MC[k].t.zakontraktowane : sum(wonBy(k), r => fnVatSz(nn(r['Wartość PLN']) ?? r['Wartość netto']));
  const rows = keys.map(k => { const a = lm[k] || z0, cpl = a.ads ? a.wyd / a.ads : null, sale = saleN(k), val = saleV(k);
    const badge = cpl == null ? '–' : cpl <= CFG.celCPL ? pill(zl(cpl) + ' · w celu', 'up') : cpl <= CFG.celCPL * 1.5 ? pill(zl(cpl) + ' · ponad cel', 'wa') : pill(zl(cpl) + ' · daleko od celu', 'dn');
    return `<tr><td>${MIES[+k.slice(5)-1].toLowerCase()} ${k.slice(0,4)}</td>${SRC_KEYS.map(s => `<td>${num(a[s])}</td>`).join('')}<td><b>${num(a.total)}</b></td><td>${sale}</td><td>${sale ? zl(val) : '–'}</td><td>${MC[k] && MC[k].t.odbyte != null ? num(MC[k].t.odbyte) : '–'}</td><td>${MC[k] ? skCell(MC[k]) : '–'}</td><td>${zl(a.wyd)}</td><td>${badge}</td></tr>`; });
  const wc = wonCycle(), bk = [['0', 0, 0], ['1', 1, 1], ['2-3', 2, 3], ['4-7', 4, 7], ['8-14', 8, 14], ['15-21', 15, 21], ['22-30', 22, 30], ['31-45', 31, 45], ['46-60', 46, 60], ['60+', 61, 9999]];
  const bv = bk.map(b => wc.filter(x => x.d >= b[1] && x.d <= b[2]).length);
  const med = a => { if(!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const pct = p => { if(!wc.length) return null; const s = wc.map(x => x.d).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
  const withSet = L.filter(l => arr(l.setter).length), noSet = L.filter(l => !arr(l.setter).length);
  const qual = a => a.filter(l => /Zakwalifikowany|Skonwertowany/.test(l.status || '')).length;
  const ads = (D.meta_ads && D.meta_ads.reklamy) || [], C = D.meta_campaigns.kampanie.slice().sort((a, b) => b.wydatki - a.wydatki);
  const mk = (t, f) => { const c = count(L, f); return `<div><b>${t}</b>${c.length ? '<table>' + c.map(x => `<tr><td>${esc(x[0])}</td><td>${x[1]}</td></tr>`).join('') + '</table>' : '<p class="note">brak</p>'}</div>`; };
  const ks = keys.map(mLabel);
  return head('Leady', 'Kalendarz, miesiąc po miesiącu, platformy, czas do zakupu, kampanie. ' + stamp()) +
  `<div class="card"><h3>Leady wg platformy</h3><div class="sub">Źródło zapisane w Notion. Od ${esc(L.map(l => l.data).filter(Boolean).sort()[0] || '–')} do dziś, według daty zgłoszenia.</div>${platformTable()}</div>` + skCard('Skuteczność rozmów wg źródła i kampanii', 'Ile rozmów się odbyło i ilu klientów z nich przyszło, osobno dla każdego źródła zgłoszenia i każdej kampanii (znacznik UTM).', [{title: 'Skuteczność wg źródła zgłoszenia', dim: 'src', first: 'Źródło', zg: true}, {title: 'Skuteczność wg kampanii', dim: 'kampania', first: 'Kampania (UTM)'}], {note: 'Podział liczony z kart leadów w Notion (zgłoszenia w dniu zgłoszenia, rozmowy w dniu rozmowy, klienci z wygranych szans), tak aby sumy zgadzały się z Dashboardem sprzedaży.'}) + calCard() +
  `<div class="card"><h3>TikTok: leady, umówienia i jakość</h3><div class="tiles">${tile('Leady z TikToka', num(L.filter(l => /tiktok/i.test(l.zrodlo || '')).length), 'według pola Źródło')}${tile('Wydatki TikTok Ads', '–', 'konto TikTok nie jest podpięte')}${tile('Koszt leada', '–', '')}${tile('Koszt sprzedaży', '–', 'cel ' + zl(CFG.celCPL * 20))}</div>${empty('TikTok nie jest podpięty', 'Gdy w Notion pojawią się leady ze źródłem TikTok albo podepniemy TikTok Ads, ten blok policzy leady, umówienia, jakość i koszty.')}</div>
  <div class="card"><h3>Leady a sprzedaż, miesiąc po miesiącu</h3><div class="sub">Liczba leadów z CRM (wszystkie z reklam), sprzedaże z szans o etapie „Wygrana”. Koszt leada to wydatki Mety podzielone przez liczbę leadów z CRM. Cel: ${CFG.celCPL} zł (Stan i ustawienia).</div>
    <div class="three"><div><b>Leady z reklam (wszystkie)</b>${bars(keys.map(k => (lm[k] || z0).ads), ks, {avg:true, name:'Leady z reklam', heads:keys.map(k => NFPTip.month(k))})}</div><div><b>Z reklam bez UTM (platforma nieznana)</b>${bars(keys.map(k => (lm[k] || z0)['Strona WWW']), ks, {avg:true, name:'Bez UTM', heads:keys.map(k => NFPTip.month(k))})}</div><div><b>Sprzedaże (nowi klienci)</b>${bars(keys.map(k => saleN(k)), ks, {avg:true, name:'Sprzedaże', heads:keys.map(k => NFPTip.month(k))})}</div></div>
    <table class="lm-tbl" style="margin-top:14px"><tr><th>Miesiąc</th>${SRC_KEYS.map(k => `<th>${k}</th>`).join('')}<th>Razem</th><th>Nowi klienci</th><th>Wartość</th><th>Odbyte rozmowy</th><th>Skuteczność</th><th>Wydatki Meta</th><th>Koszt leada</th></tr>${rows.join('')}</table><p class="note">Sprzedaże, wartość, odbyte rozmowy i skuteczność liczą się z tego samego źródła co Dashboard główny i Dashboard sprzedaży, więc są z nimi zgodne. Skuteczność to nowi klienci podzieleni przez odbyte rozmowy w tym miesiącu (najedź na procent po liczby).</p></div>
  <div class="card"><h3>Po ilu dniach leady kupują</h3>${wc.length ? `<div class="tiles">${tile('Połowa kupuje do', num(med(wc.map(x => x.d))) + ' dni', 'mediana od zgłoszenia do wygranej')}${tile('75% kupuje do', num(pct(.75)) + ' dni', 'od zgłoszenia')}${tile('90% kupuje do', num(pct(.9)) + ' dni', 'od zgłoszenia')}${tile('Próba', num(wc.length), 'wygranych szans')}</div><div class="sub">Ile sprzedaży w danym przedziale dni od zgłoszenia</div>${bars(bv, bk.map(b => b[0]), {})}` : empty('Za mało danych', 'Histogram i mediany policzę, gdy w bazie Szanse pojawią się wygrane z datą zamknięcia. Wygranych z datą zamknięcia: ' + won.length + '.')}</div>
  ${(() => { const W = R('szanse').filter(r => r['Etap'] === 'Wygrana' && d10(r['Data domknięcia']) && d10(r['Data zamknięcia'])).map(r => ({r, d: Math.max(0, dayDiff(d10(r['Data domknięcia']), d10(r['Data zamknięcia'])))})).sort((a, b) => b.d - a.d);
    if(!W.length) return '';
    const sr = W.reduce((s, x) => s + x.d, 0) / W.length, odr = W.filter(x => x.d === 0).length;
    return `<div class="card"><h3>Czas do domknięcia: ile klient się zastanawia po rozmowie</h3><div class="sub">Od rozmowy głównej (data sprzedaży, od niej liczy się miesiąc) do dnia, w którym sprzedawca kliknął „Kupił”.</div><div class="tiles">${tile('Średnio', (Math.round(sr * 10) / 10).toLocaleString('pl-PL') + ' dni', 'od rozmowy do „Kupił”')}${tile('Połowa domyka do', num(med(W.map(x => x.d))) + ' dni', 'mediana')}${tile('Kupili na rozmowie', num(odr) + ' z ' + num(W.length), 'zero dni namysłu')}</div>${table([['Klient', x => esc(x.r['Nazwa'])], ['Rozmowa główna', x => esc(d10(x.r['Data zamknięcia']))], ['Domknięcie', x => esc(d10(x.r['Data domknięcia']))], ['Namysł', x => x.d ? num(x.d) + (x.d === 1 ? ' dzień' : ' dni') : 'na rozmowie']], W)}</div>`; })()}
  <div class="card"><h3>Kto umówił: klient sam czy setter</h3><div class="tiles">${tile('Leady z setterem', num(withSet.length), 'pole Setter wypełnione')}${tile('Leady bez settera', num(noSet.length), 'klient sam')}${tile('Zakwalifikowane', num(qual(withSet)) + ' / ' + num(qual(noSet)), 'setter / sam')}${tile('Niezakwalifikowane', num(withSet.filter(l => l.status === 'Niezakwalifikowany').length) + ' / ' + num(noSet.filter(l => l.status === 'Niezakwalifikowany').length), 'setter / sam')}</div><p class="note">„Setter” w Notion to osoba, która kwalifikuje leada. Gdy nie ma wpisu, lead zgłosił się sam. Konwersję na sprzedaż doliczę, gdy szanse będą powiązane z leadami.</p></div>
  <div class="card"><h3>Koszt sprzedaży per kampania</h3><div class="sub">Konto ${esc(D.meta_daily.nazwa)}, cała historia kampanii.</div>${table([['Kampania', c => esc(c.nazwa)], ['Wydatki', c => zl(c.wydatki)], ['Leady', c => num(c.leady)], ['Koszt leada', c => c.leady ? zl(c.wydatki / c.leady) : '–'], ['Status', c => c.status === 'ACTIVE' ? pill('aktywna', 'up') : pill('wstrzymana')]], C)}</div>
  <div class="card"><h3>Reklamy</h3>${ads.length ? table([['Reklama', a => `${esc(a.nazwa)}<br><span class="note">${esc(a.kampania || '')}</span>`], ['Wydatki', a => zl(a.wydatki)], ['Leady', a => num(a.leady)], ['Koszt leada', a => a.leady ? zl(a.wydatki / a.leady) : '–']], ads.slice().sort((a, b) => b.wydatki - a.wydatki).slice(0, 30)) : empty('Brak reklam', 'Kliknij Odśwież, żeby pobrać reklamy z Mety.')}</div>` +
  pieniadzCard(L) +
  `<div class="card"><h3>Kim są zgłaszający się (same liczby)</h3><div class="three">${mk('Branża', l => l.branza)}${mk('Największy problem', l => l.problem)}${mk('Reklamy Meta', l => l.reklamy)}${mk('Wydatki na podwykonawców', l => l.wydatki)}</div></div>`;
}

function pgCalendly(){
  const L = leads().filter(l => l.rozmowa), t = TODAY(), up = L.filter(l => l.rozmowa >= t).sort((a,b) => a.rozmowa.localeCompare(b.rozmowa)), past = L.filter(l => l.rozmowa < t).sort((a,b) => b.rozmowa.localeCompare(a.rozmowa));
  const akt = R('aktywnosci');
  const sk = skCard('Rozmowy w wybranym okresie', 'Ile rozmów umówiono, ile się odbyło, ile osób przyszło i ilu klientów z tego mamy.', [], {hero: true});
  return head('Calendly', 'Umówione rozmowy z handlowcem. Calendly nie jest podpięty bezpośrednio, więc pokazuję rozmowy zapisane w Notion (pole „Rozmowa z handlowcem”) i aktywności. ' + stamp()) +
  `<div class="tiles">${tile('Nadchodzące rozmowy', num(up.length), 'od dziś')}${tile('Aktywności w Notion', num(akt.length), 'baza Aktywności')}</div>${sk}
  <div class="card"><h3>Nadchodzące</h3>${table([['Lead', l => sn(l.nazwa)], ['Rozmowa', l => esc(l.rozmowa)], ['Setter', l => sn(arr(l.setter).join(', ') || '–')], ['Opiekun', l => sn(arr(l.opiekun).join(', ') || '–')]], up, 'Brak umówionych rozmów.')}</div>
  <div class="card"><h3>Minione</h3>${table([['Lead', l => sn(l.nazwa)], ['Rozmowa', l => esc(l.rozmowa)], ['Status', l => pill(l.status || '–', 'bl')]], past.slice(0, 20), 'Brak.')}</div>
  <div class="card"><h3>Aktywności</h3>${genericTable(akt.slice(0, 20), 6)}</div>`;
}

function pgStatusy(){
  const L = leads(), st = count(L, l => l.status), S2 = R('szanse'), et = count(S2, r => r['Etap']);
  const val = e => sum(S2.filter(r => (r['Etap'] || 'brak') === e), r => fnVatSz(nn(r['Wartość PLN']) ?? r['Wartość netto']));
  return head('Statusy spotkań', 'Gdzie jest każdy lead i każda szansa. ' + stamp()) +
  `<div class="tiles">${st.map(([k, n]) => tile(k, num(n), 'leady')).join('') || tile('Leady', '0', '')}</div>` +
  skCard('Skuteczność rozmów i przychodzenie', 'Lejek w skrócie: ile rozmów się odbyło, ile osób przyszło i ilu klientów z nich mamy.', [{title: 'Skuteczność wg źródła zgłoszenia', dim: 'src', first: 'Źródło', zg: true}], {hero: true}) + `
  <div class="card"><h3>Leady wg statusu</h3>${tableMore([['Lead', l => sn(l.nazwa)], ['Status', l => pill(l.status || '–', l.status === 'Nowy' ? 'bl' : l.status === 'Zakwalifikowany' ? 'up' : 'gr')], ['Źródło', l => esc(l.zrodlo || '–')], ['Data', l => esc(l.data || '–')], ['Powód odrzucenia', l => esc(l.powod || '–')]], L.sort((a,b) => (b.data || '').localeCompare(a.data || '')), 30)}</div>
  <div class="card"><h3>Lejek szans sprzedażowych</h3>${et.length ? table([['Etap', r => `<b>${esc(r[0])}</b>`], ['Szans', r => num(r[1])], ['Wartość PLN', r => zl(val(r[0]))]], et) : empty('Brak szans sprzedażowych', 'Baza Szanse w Notion jest pusta. Lead konwertujesz na szansę przyciskiem „Konwertuj na szansę” w Notion.')}</div>`;
}

/* karta „Prowizje wg osoby”: sprzedawca 10% i setter 5% wartości sprzedaży (netto), z bazy Prowizje */
function pgProwCard(){
  const P = R('prowizje');
  if(!P.length) return `<div class="card"><h3>Prowizje wg osoby</h3>${empty('Brak danych o prowizjach', 'Baza Prowizje jest pusta albo jeszcze jej nie pobrano.')}</div>`;
  const g = {};
  P.forEach(r => { const k = (r['Setter'] || '–') + '|' + fnProwRola(r); const x = g[k] || (g[k] = {os: r['Setter'] || '–', rola: fnProwRola(r) === 'sprz' ? 'Sprzedawca (' + fnStw('sprz') + ')' : 'Setter (' + fnStw('setter') + ')', n: 0, kw: 0}); x.n++; x.kw += fnProwKw(r); });
  const rows = Object.values(g).sort((a, b) => b.kw - a.kw);
  return `<div class="card"><h3>Prowizje wg osoby</h3><div class="sub">Wynagrodzenie sprzedawcy i setterów to wyłącznie prowizja od wartości sprzedaży (kwoty netto), wszystkie miesiące razem.</div>${table([['Osoba', r => sn(r.os)], ['Rola', r => esc(r.rola)], ['Umowy', r => num(r.n)], ['Prowizja (netto)', r => zl(r.kw)]], rows.concat([{os: 'Razem', rola: '', n: sum(rows, r => r.n), kw: sum(rows, r => r.kw)}]))}</div>`;
}
function pgSetterzy(){ return pgSetterzy0() + pgProwCard(); }
function pgSetterzy0(){
  const L = leads(), g = {};
  L.forEach(l => { arr(l.setter).forEach(s => { if(s){ (g[s] = g[s] || []).push(l); } }); });
  const rows = Object.entries(g).map(([k, a]) => ({k, n:a.length, kw:a.filter(l => /Zakwalifikowany|Skonwertowany/.test(l.status)).length, nz:a.filter(l => l.status === 'Niezakwalifikowany').length, now:a.filter(l => l.status === 'Nowy' || l.status === 'W kontakcie').length}));
  return head('Setterzy', 'Efekty osób kwalifikujących leady (pole Setter w bazie Leady). ' + stamp()) +
  skCard('Ranking skuteczności osób', 'Kto domyka najwięcej rozmów: nowi klienci podzieleni przez odbyte rozmowy danej osoby, od najlepszej.', [{title: 'Skuteczność wg osoby prowadzącej', dim: 'person', first: 'Osoba', zg: true, rank: true}], {note: 'Czasu reakcji nie pokazuję, bo w danych nie ma godziny pierwszego kontaktu z leadem. Klienta przypisuję do osoby po polu Setter na szansie, a gdy go brak, po leadach tej samej firmy.'}) +
  `<div class="card">${rows.length ? table([['Setter', r => sn(r.k)], ['Leady', r => num(r.n)], ['W toku', r => num(r.now)], ['Zakwalifikowane', r => num(r.kw) + ' (' + dec(r.kw / r.n * 100, 0) + '%)'], ['Niezakwalifikowane', r => num(r.nz)]], rows) : empty('Brak setterów w danych', 'Pole „Setter” w leadach jest puste. Gdy ktoś zacznie kwalifikować leady, pojawi się tu jego skuteczność.')}</div>`;
}

function pgAnalityka(){
  const L = leads(), mk = (t, f) => { const c = count(L, f); return `<div class="card"><h3>${t}</h3>${c.length ? table([['', r => esc(r[0])], ['Leady', r => num(r[1])], ['Udział', r => dec(r[1] / L.length * 100, 0) + '%']], c) : '<span class="note">brak</span>'}</div>`; };
  const S2 = R('szanse'), won = S2.filter(r => r['Etap'] === 'Wygrana');
  return head('Analityka klientów', 'Kim są zgłaszający się i jak przechodzą przez lejek. ' + stamp()) +
  `<div class="tiles">${tile('Leady', num(L.length), '')}${tile('Szanse', num(S2.length), 'w bazie, otwartych ' + num(S2.filter(r => !/Wygrana|Przegrana|Wstrzymana/.test(r['Etap'] || '')).length))}${tile('Wygrane', num(won.length), zl(sum(won, r => fnVatSz(nn(r['Wartość PLN']) ?? r['Wartość netto']))))}${tile('Konwersja lead → wygrana', L.length ? dec(won.length / L.length * 100, 1) + '%' : '–', 'wygrane szanse do wszystkich leadów')}${skOn() ? skTile('Skuteczność rozmów', 'miesiac', 'ten miesiąc') : ''}</div>` +
  skCard('Skuteczność rozmów wg źródła, branży i problemu', 'Które grupy klientów najczęściej podpisują umowę po rozmowie.', [{title: 'Skuteczność wg źródła zgłoszenia', dim: 'src', first: 'Źródło', zg: true}, {title: 'Skuteczność wg branży', dim: 'branza', first: 'Branża'}, {title: 'Skuteczność wg największego problemu', dim: 'problem', first: 'Największy problem'}], {note: 'Branżę i problem klienta biorę z karty leada tej samej firmy.'}) + `
  <div class="two">${mk('Branża', l => l.branza)}${mk('Największy problem', l => l.problem)}${mk('Reklamy Meta', l => l.reklamy)}${mk('Wydatki na podwykonawców', l => l.wydatki)}</div>`;
}

function pgKarty(){
  const F = R('firmy'), K = R('kontakty'), S2 = R('szanse');
  const rows = F.map(f => ({f, nm:titleOf(f), s:S2.filter(r => arr(r['Firma']).includes(f.url)), k:K.filter(r => arr(r['Firma']).includes(f.url))}));
  const tt = TODAY(), calls = {}; leads().forEach(l => { const f = String(l.firma || '').trim(); if(f && l.rozmowa && l.rozmowa <= tt) calls[f] = (calls[f] || 0) + 1; });
  rows.forEach(r => { r.rz = calls[String(r.nm).trim()] || 0; r.cl = r.s.some(x => x['Etap'] === 'Wygrana'); });
  const clients = rows.filter(r => r.cl && r.rz > 0), avgRz = clients.length ? clients.reduce((a, r) => a + r.rz, 0) / clients.length : null;
  return head('Karty klientów', 'Firmy z Notion z kontaktami i szansami. ' + stamp()) +
  `<div class="tiles">${tile('Firmy', num(F.length), '')}${tile('Kontakty', num(K.length), '')}${tile('Szanse', num(S2.length), '')}${tile('Rozmów do podpisania', avgRz == null ? '–' : dec(avgRz, 1), avgRz == null ? 'brak klientów z odbytymi rozmowami' : 'średnio na klienta, wśród ' + num(clients.length) + ' ' + plu(clients.length, 'klienta', 'klientów', 'klientów'))}</div>
  <div class="card">${F.length ? tableMore([['Firma', r => sn(r.nm)], ['Kontakty', r => num(r.k.length)], ['Szanse', r => num(r.s.length)], ['Wartość szans', r => sn(zl(sum(r.s, x => fnVatSz(nn(x['Wartość PLN']) ?? x['Wartość netto']))))], ['Odbyte rozmowy', r => r.rz ? num(r.rz) + (r.cl ? ' ' + pill('klient', 'up') : '') : '–'], ['', r => nlink(r.f.url)]], rows, 40) : empty('Brak firm w Notion', 'Firma powstaje po zakwalifikowaniu leada (przycisk „Konwertuj na szansę”).')}</div><div class="card"><h3>Kontakty</h3>${genericTable(K.slice(0, 30), 6)}</div>`;
}

function pgBraki(){
  const g = gaps();
  return head('Braki w CRM', 'Pola, których brakuje w leadach, szansach, firmach i fakturach. ' + stamp()) + `<div class="tiles">${count(g, x => x.typ).map(([k, n]) => tile(k, num(n), 'rekordów z brakami')).join('') || tile('Braki', '0', '')}</div><div class="card">${table([['Typ', r => pill(r.typ, 'or')], ['Rekord', r => sn(r.t)], ['Brakuje', r => esc(r.brak)], ['', r => nlink(r.u)]], g, 'CRM jest kompletny.')}</div>`;
}

function pgPlatforma(){
  const p = S.ping || {}, st = k => p[k] ? (p[k].ok ? pill('działa · ' + p[k].ms + ' ms', 'up') : pill('błąd ' + (p[k].kod || ''), 'dn')) : pill('sprawdzam...', 'gr');
  return head('Platforma mentoringowa', 'Panel klientów Bartek Agent (multi-tenant) i narzędzia dostarczane klientom NFP.') +
  `<div class="conn"><div class="cn"><i class="d ${p.agent && p.agent.ok ? '' : 'r'}"></i><div><b>Bartek Agent</b><small>agent.nadajfirmieped.pl</small><br>${st('agent')}<br><a class="lnk" href="https://agent.nadajfirmieped.pl" target="_blank" rel="noopener">Otwórz panel</a></div></div>
  <div class="cn"><i class="d ${p.agent && p.agent.ok ? '' : 'r'}"></i><div><b>ReelScope</b><small>analiza rolek w panelu</small><br><a class="lnk" href="https://agent.nadajfirmieped.pl/reelscope" target="_blank" rel="noopener">Otwórz</a></div></div>
  <div class="cn"><i class="d ${p.strona && p.strona.ok ? '' : 'r'}"></i><div><b>Strona audytu</b><small>nadajfirmieped.pl</small><br>${st('strona')}<br><a class="lnk" href="https://nadajfirmieped.pl" target="_blank" rel="noopener">Otwórz</a></div></div></div>
  <div class="card" style="margin-top:16px"><h3>Co dostaje klient</h3><ul><li>Agent AI z kontekstem wiedzy, własny klucz Claude i izolacja danych per klient.</li><li>Moduł karuzel i postów, ReelScope (analiza rolek), Montażownia AI.</li><li>Role i rejestracja z akceptacją. Liczby kont i użycia są w panelu administratora Bartek Agent.</li></ul></div>`;
}

function pgRaport(){
  const Rp = (D.demo && D.demo.raport) || D.report, ags =Rp && Rp.agenci ? Rp.agenci : [];
  return `<div class="top"><div><h1>Raport dla dyrektora</h1><p>${Rp ? 'Wygenerowany ' + esc(ago(Rp.t)) + ' na podstawie migawek danych.' : 'Czterech agentów patrzy na dane, a „adwokat diabła” szuka tego, co wszyscy przeoczyli.'}</p></div><div class="btns"><button class="btn pri" data-act="report" ${S.repBusy ? 'disabled' : ''}>${S.repBusy ? 'Claude analizuje dane...' : 'Wygeneruj raport'}</button></div></div>` +
  (skOn() ? `<div class="card"><h3>Wskaźniki sprzedaży</h3><div class="tiles">${skTile('Skuteczność rozmów', 'miesiac', 'ten miesiąc')}${skTile('Skuteczność rozmów w poprzednim miesiącu', 'pmiesiac')}${skAttTile('Przychodzenie na rozmowy', 'miesiac', 'ten miesiąc')}</div><p style="margin:8px 0 10px">${esc(skSentence())}</p><button class="btn" data-skcopy>Skopiuj wskaźniki</button></div>` : '') +
  (Rp ? `<div class="card"><h3>Co mówi każdy agent</h3><p class="note" style="margin:0 0 8px">Kwoty w tekście raportu zostały zapisane w chwili jego wygenerowania (przychody brutto, koszty netto). Przełącznik brutto/netto ich nie zmienia.</p>${ags.map(a => `<details class="acc"><summary>${esc(a.nazwa)}<span>${(a.wnioski || []).length} ${plu((a.wnioski || []).length, 'wniosek', 'wnioski', 'wniosków')}, ${(a.rekomendacje || []).length} ${plu((a.rekomendacje || []).length, 'rekomendacja', 'rekomendacje', 'rekomendacji')}</span></summary><div><b>Wnioski</b><ul>${(a.wnioski || []).map(x => '<li>' + esc(String(x).replace(/\bnull\b/gi, 'brak danych')) + '</li>').join('')}</ul><b>Rekomendacje</b><ul>${(a.rekomendacje || []).map(x => '<li>' + esc(String(x).replace(/\bnull\b/gi, 'brak danych')) + '</li>').join('')}</ul></div></details>`).join('')}
    <details class="acc" open><summary>Adwokat diabła: co wszyscy przeoczyli<span>${(Rp.adwokat || []).length}</span></summary><div><ul>${(Rp.adwokat || []).map(x => '<li>' + esc(String(x).replace(/\bnull\b/gi, 'brak danych')) + '</li>').join('')}</ul></div></details></div>` : empty('Brak raportu', 'Kliknij „Wygeneruj raport”. Claude przeczyta migawki z Notion i Mety i zapisze wnioski, każda liczba ze wskazanym źródłem.'));
}

function pgStudio(){
  const P = ['Podsumuj tydzień: leady, finanse, reklamy', 'Zrób listę 5 działań na jutro wg priorytetu', 'Przeanalizuj wszystkie kampanie Meta i wskaż co wyłączyć', 'Sprawdź, które faktury wymagają przypomnienia i napisz treść maila', 'Gdzie tracę pieniądze? Wskaż 3 największe wycieki'];
  return head('Studio Claude', 'Gotowe zlecenia dla Claude na danych panelu. Odpowiedzi trafiają do rozmowy poniżej i do Historii działań.') + `<div class="card"><h3>Szybkie zlecenia</h3><div class="sugs" style="padding:0">${P.map(t => `<button data-sug="${esc(t)}">${esc(t)}</button>`).join('')}</div><button class="btn pri" data-act="report" style="margin-top:10px">Wygeneruj raport dyrektora</button></div><div class="card">${chatBox()}</div>`;
}
function pgHistoria(){
  const H = (D.historia || []).slice().reverse();
  return head('Historia działań', 'Co robił panel i Claude: odświeżenia, raporty, rozmowy.') + `<div class="card">${table([['Kiedy', r => esc(r.t.replace('T', ' '))], ['Typ', r => pill(r.typ, 'or')], ['Opis', r => esc(r.tekst)]], H, 'Brak historii.')}</div>`;
}
function pgStan(){
  const j = D.job, L = leads(), last = L.map(l => l.data).filter(Boolean).sort().slice(-1)[0];
  const c = (n, s, st) => `<div class="cn"><i class="d ${st || ''}"></i><div><b>${esc(n)}</b><small>${s}</small></div></div>`;
  const stale = x => !x || Date.now() - new Date(x).getTime() > 7 * 864e5, p = S.ping || {};
  const nz = k => (D.notion[k] || {}).wiersze ? D.notion[k].wiersze.length : 0;
  return head('Stan i ustawienia', 'Połączenia, zadania automatyczne i konfiguracja.') +
  `<div class="card"><h3>Połączenia</h3><div class="conn">
    ${c('Notion', 'leady ' + L.length + ', faktury ' + nz('faktury') + ', koszty ' + nz('koszty') + ', szanse ' + nz('szanse') + ', firmy ' + nz('firmy') + '. Migawka ' + esc(ago((D.notion.faktury || {}).pobrano || D.leady.pobrano)), stale((D.notion.faktury || {}).pobrano || D.leady.pobrano) ? 'y' : '')}
    ${c('Meta Ads', 'konto ' + esc(D.meta_daily.konto) + ', ' + D.meta_campaigns.kampanie.length + ' kampanii. Migawka ' + esc(ago(D.meta_daily.pobrano)), stale(D.meta_daily.pobrano) ? 'y' : '')}
    ${c('Slack', (D.slack.kanaly || []).length ? D.slack.kanaly.map(k => '#' + esc(k.nazwa)).join(', ') : 'połączony, brak wskazanego kanału', (D.slack.kanaly || []).length ? '' : 'y')}
    ${c('Claude (Jarvis, odświeżanie, raporty)', j.stan === 'blad' ? 'błąd: ' + esc(j.blad) : j.stan === 'trwa' ? 'odświeżanie trwa' : 'gotowy', j.stan === 'blad' ? 'r' : '')}
    ${c('Panel klientów (Bartek Agent)', p.agent ? (p.agent.ok ? 'działa, ' + p.agent.ms + ' ms' : 'nie odpowiada') : 'sprawdzam', p.agent && !p.agent.ok ? 'r' : '')}
    ${c('Strona nadajfirmieped.pl', p.strona ? (p.strona.ok ? 'działa, ' + p.strona.ms + ' ms' : 'nie odpowiada') : 'sprawdzam', p.strona && !p.strona.ok ? 'r' : '')}
    ${c('Piksel Meta NFP', 'ID 2406645996449739')}
    ${c('Formularz → Zapier → Notion', last ? 'ostatni lead ' + esc(last) : 'brak leadów', last ? '' : 'y')}
    ${c('Fakturownia', 'brak bezpośredniego połączenia, faktury trafiają do Notion', 'y')}
    ${c('Calendly / TikTok Ads', 'niepodpięte', 'y')}</div></div>
  <div class="card"><h3>Zadania automatyczne</h3><table><tr><th>Zadanie</th><th>Stan</th><th>Ostatnio</th></tr>
    <tr><td>Odświeżenie danych (4 równoległe pobrania przez Claude)</td><td>${pill(j.stan, j.stan === 'blad' ? 'dn' : j.stan === 'trwa' ? 'wa' : 'up')}</td><td>${j.koniec ? esc(ago(new Date(j.koniec * 1000).toISOString())) : '–'}</td></tr>
    ${Object.entries(j.czesci || {}).map(([k, v]) => `<tr><td style="padding-left:28px">↳ ${esc(k)}</td><td>${pill(v, /błąd/.test(v) ? 'dn' : v === 'trwa' ? 'wa' : 'up')}</td><td></td></tr>`).join('')}
    <tr><td>Automatyczne odświeżanie w tle</td><td>${pill(CFG.auto ? 'co ' + CFG.auto + ' min' : 'wyłączone', CFG.auto ? 'up' : 'gr')}</td><td>–</td></tr></table></div>
  <div class="card"><h3>Dziennik ostatniego odświeżenia</h3><pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,monospace;margin:0">${esc(j.log || 'brak wpisów')}${j.blad ? '\nBŁĄD: ' + esc(j.blad) : ''}</pre></div>
  <div class="card"><h3>Ustawienia</h3><div class="form"><label>Cel kosztu leada (zł)<input type="number" id="cfgC" value="${CFG.celCPL}"></label><label>Automatyczne odświeżanie (minuty, 0 = wyłączone)<input type="number" min="0" id="cfgA" value="${CFG.auto}"></label><label>Koszty realizacji usług (% wpłat netto), liczone w kosztach i zysku we wszystkich dashboardach<input type="number" min="0" max="100" step="0.5" id="cfgR" value="${CFG.realizacja}"></label><label>Prowizja sprzedawcy (% wartości sprzedaży netto)<input type="number" min="0" max="100" step="0.5" id="cfgPS" value="${CFG.prowSprz}"></label><label>Prowizja settera (% wartości sprzedaży netto)<input type="number" min="0" max="100" step="0.5" id="cfgPT" value="${CFG.prowSetter}"></label>${D && D.crm ? '<p class="note">Dane z CRM: prowizje liczą się wg stawek zapisanych w CRM przy każdej transakcji, te dwa pola dotyczą danych testowych.</p>' : ''}${window.hmCeleForm ? window.hmCeleForm() : ''}</div>
    <p class="note">Odświeżanie uruchamia Claude (tylko odczyt Notion, Mety, Slacka) i zużywa limity Twojego konta Claude. Zostaw 0 i odświeżaj przyciskiem, gdy potrzebujesz.</p></div>`;
}

const budowa = (t) => () => head(t, '') + empty('Ten dashboard jest w budowie', 'Wkrótce pojawi się tutaj. Na razie korzystaj z pozostałych pozycji menu.');
const ROUTES = {start:() => window.pgStart ? window.pgStart() : budowa('Dashboard główny')(), findash:() => window.pgFinDash ? window.pgFinDash() : budowa('Dashboard finansowy')(), salesdash:() => window.pgSalesDash ? window.pgSalesDash() : budowa('Dashboard sprzedaży')(), finanse:() => window.pgFinanse(), sprzedaz:() => window.pgSprzedaz(), jarvis:pgJarvis, mojdzien:pgMojDzien, zatwierdzenia:pgZatwierdzenia, wplaty:pgWplaty, wynagrodzenia:() => window.pgWynagrodzenia ? window.pgWynagrodzenia() : '', koszty:pgKoszty, oszczednosci:pgOszczednosci, wystawianie:pgWystawianie, przypomnienia:pgPrzypomnienia, zalegle:pgZalegle, notionfaktur:pgNotionFaktur, leady:pgLeady, calendly:pgCalendly, statusy:pgStatusy, raport:pgRaport, setterzy:pgSetterzy, analityka:pgAnalityka, karty:pgKarty, braki:pgBraki, platforma:pgPlatforma, studio:pgStudio, historia:pgHistoria, stan:pgStan};

/* dostępność: linki wewnętrzne bez href (data-p, data-go) dostają fokus klawiaturą i działają po Enter i spacji */
function kbLinks(){ document.querySelectorAll('a[data-p]:not([href]),[data-go]').forEach(el => { if(!el.hasAttribute('tabindex')){ el.setAttribute('tabindex', '0'); if(el.tagName === 'A') el.setAttribute('role', 'link'); } }); }
document.addEventListener('keydown', e => { if((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('a[data-p]:not([href]),[data-go]')){ e.preventDefault(); e.target.click(); } });

/* ---------- render ---------- */
function render(nofocus){
  if(!D){ $('#main').innerHTML = head('Brak połączenia z serwerem', 'Uruchom: <code>/usr/bin/python3 server.py</code> w folderze panelu.'); return; }
  renderNav();
  const st = window.scrollY, keepTxt = ($('#chatT') || {}).value, ae = document.activeElement, fk = ae && $('#main').contains && $('#main').contains(ae) ? (ae.id ? '#' + ae.id : ae.dataset && (ae.dataset.st != null ? '[data-st="' + ae.dataset.st + '"]' : ae.dataset.h != null ? '[data-h="' + ae.dataset.h + '"]' : ae.dataset.koszt ? '[data-koszt]' : '')) : '', sel = fk && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
  try { $('#main').innerHTML = (`<div class="crumbs"><b>${esc(SEKTOR[S.page] || '')}</b><span>›</span>${esc(TITLES[S.page] || '')}</div>` + (ROUTES[S.page] || ROUTES.start)()); } catch(e){ $('#main').innerHTML = head('Błąd widoku', esc(e.message)); console.error(e); }
  if(keepTxt && $('#chatT')) $('#chatT').value = keepTxt;
  if(fk && !nofocus){ try { const nf = $(fk); if(nf){ nf.focus(); if(sel && nf.setSelectionRange && /^(text|search|number|textarea)?$/.test(nf.type || '')) { try { nf.setSelectionRange(sel[0], sel[1]); } catch(e){} } } } catch(e){} }
  window.scrollTo(0, st);
  if(window.hmAfter){ try { window.hmAfter(); } catch(e){ console.error(e); } }
  kbLinks();
  const el = $('#msgs'); if(el) el.scrollTop = el.scrollHeight;
  if(S.page === 'platforma' && !S.ping) loadPing().then(() => S.page === 'platforma' && render());
  if(S.page === 'stan' && !S.ping) loadPing().then(() => S.page === 'stan' && render());
}

/* ---------- akcje ---------- */
async function post(u, b){ return {blad: 'Ta funkcja działa w pełnej wersji panelu (to jest wersja pokazowa na danych testowych).'}; }
let pt = null;
function poll(){ clearInterval(pt); pt = setInterval(async () => { await load(); if(!D || D.job.stan !== 'trwa'){ clearInterval(pt); } render(); }, 4000); }
async function doRefresh(){ if(D && D.crm){ await load(); render(); return; } if(D && D.demo){ const b = $('#bRefresh'); if(b){ b.textContent = 'W trybie demo dane są przykładowe'; setTimeout(() => { if(b.textContent.startsWith('W trybie demo')) b.textContent = '↻ Odśwież'; }, 3500); } return; } if(D && D.job.stan === 'trwa') return; await post('/api/refresh'); await load(); render(); poll(); }
async function sendChat(txt){
  if(!txt.trim() || S.chatBusy) return;
  if(S.page !== 'jarvis' && S.page !== 'studio'){ S.page = 'jarvis'; location.hash = 'jarvis'; }
  S.chatBusy = true; D.chat.push({rola:'user', tekst:txt}); render();
  D.chat.push({rola:'asystent', tekst:'To jest wersja pokazowa panelu na danych testowych. Asystent AI, który odpowiada na Twoje dane, działa w pełnej wersji.'});
  S.chatBusy = false; render();
}
async function doReport(){ S.repBusy = true; render(); try { await post('/api/report'); await load(); } catch(e){} S.repBusy = false; render(); }

function runSearch(q){
  q = q.trim().toLowerCase(); const out = [];
  if(q.length < 2) return '<div class="note" style="padding:10px">Wpisz co najmniej 2 znaki.</div>';
  const add = (typ, t, p, extra) => { if((t + ' ' + (extra || '')).toLowerCase().includes(q)) out.push({typ, t, p, sc: typ === 'Widok' ? 0 : String(t).toLowerCase().includes(q) ? 1 : 2}); };
  leads().forEach(l => add('Lead', l.nazwa || '', 'leady', [l.firma, l.email, l.branza, l.problem].join(' ')));
  ['firmy','kontakty','faktury','koszty','szanse','aktywnosci','zadania','wynagrodzenia','prowizje'].forEach(k => R(k).forEach(r => add(k[0].toUpperCase() + k.slice(1), titleOf(r), {firmy:'karty', kontakty:'karty', faktury:'zalegle', koszty:'koszty', szanse:'statusy', aktywnosci:'calendly', zadania:'mojdzien', wynagrodzenia:'wynagrodzenia', prowizje:'wynagrodzenia'}[k], Object.values(r).filter(v => typeof v === 'string').join(' '))));
  Object.entries(TITLES).forEach(([k, t]) => add('Widok', t, k));
  D.meta_campaigns.kampanie.forEach(c => add('Kampania', c.nazwa, 'mk-kampanie'));
  taskList().forEach(t => add('Zadanie', t.tekst.replace(/\*\*|`|\[\[|\]\]/g, '').replace(/ [\u2014\u2013] /g, ': ').slice(0, 90), 'mojdzien'));
  out.sort((x, y) => x.sc - y.sc); /* najpierw widoki, potem trafienia w nazwie, na końcu trafienia w polach pobocznych (sort jest stabilny) */
  return out.slice(0, 30).map(r => `<div class="it" role="option" data-go="${r.p}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0">${esc(r.t)}</span><span style="white-space:nowrap">${pill(r.typ, 'or')}</span></div>`).join('') || '<div class="note" style="padding:10px">Brak wyników.</div>';
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-p],[data-act],[data-cal],[data-day],[data-osz],[data-sug],[data-go],#bMenu,#bSzukaj,#bMow,#bTheme,#bPokaz,#bRefresh');
  if(e.target.classList.contains('ov')) $('#srch').classList.remove('open');
  if(!t) return;
  if(t.id === 'bMenu'){ document.body.classList.toggle('menu'); return; }
  if(t.dataset.p){ document.body.classList.remove('menu'); S.page = t.dataset.p; location.hash = S.page; render(); window.scrollTo(0, 0); }
  else if(t.dataset.go){ $('#srch').classList.remove('open'); const pr = t.dataset.go.split(':'); S.page = pr[0]; if(pr[1] && S.mk) S.mk.tab = pr[1]; location.hash = S.page; render(); window.scrollTo(0, 0); }
  else if(t.dataset.act === 'report') doReport();
  else if(t.dataset.cal){ const c = S.cal, n = c.m + (+t.dataset.cal); S.cal = {y:c.y + Math.floor(n / 12), m:((n % 12) + 12) % 12}; S.sel = null; render(); }
  else if(t.dataset.day){ S.sel = S.sel === t.dataset.day ? null : t.dataset.day; render(); }
  else if(t.dataset.osz){ S.osz = t.dataset.osz; render(); }
  else if(t.dataset.sug) sendChat(t.dataset.sug);
  else if(t.id === 'bRefresh') doRefresh();
  else if(t.id === 'bSzukaj'){ $('#srch').classList.add('open'); $('#srchI').value = ''; $('#srchR').innerHTML = ''; setTimeout(() => $('#srchI').focus(), 30); }
  else if(t.id === 'bPokaz'){ document.body.classList.toggle('pokaz'); t.classList.toggle('on'); t.setAttribute('aria-pressed', String(document.body.classList.contains('pokaz'))); store.set('pokaz', document.body.classList.contains('pokaz')); }
  else if(t.id === 'bTheme') toggleTheme(t);
  else if(t.id === 'bMow') voice();
});
document.addEventListener('change', async e => {
  if(e.target.id === 'bDemo'){ CRMSRC = e.target.value === 'crm'; DEMO = CRMSRC ? 0 : (+e.target.value || 0); store.set('demo', DEMO); store.set('zrodlo', CRMSRC ? 'crm' : ''); try { const u = new URL(location.href); u.searchParams.delete('zrodlo'); if(DEMO) u.searchParams.set('demo', DEMO); else u.searchParams.delete('demo'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch(er){} await load(); render(); return; }
  const x = e.target, id = x.id;
  if(id === 'cfgC'){ CFG.celCPL = Math.max(0, +x.value || 0); saveCfg(); render(true); }
  else if(id === 'cfgPS'){ CFG.prowSprz = Math.min(100, Math.max(0, +x.value || 0)); saveCfg(); render(true); }
  else if(id === 'cfgPT'){ CFG.prowSetter = Math.min(100, Math.max(0, +x.value || 0)); saveCfg(); render(true); }
  else if(id === 'cfgR'){ CFG.realizacja = Math.min(100, Math.max(0, +x.value || 0)); saveCfg(); render(true); }
  else if(id === 'cfgA'){ CFG.auto = Math.max(0, +x.value || 0); saveCfg(); setAuto(); render(true); }
  else if(x.dataset.st != null || x.dataset.h != null || x.dataset.koszt){
    const O = CFG.osz[S.osz] = CFG.osz[S.osz] || (D && D.demo && D.demo.oszczednosci && D.demo.oszczednosci[S.osz] ? JSON.parse(JSON.stringify(D.demo.oszczednosci[S.osz])) : {koszt:0, role:{}});
    if(x.dataset.koszt) O.koszt = Math.max(0, +x.value || 0);
    else { const n = x.dataset.st != null ? x.dataset.st : x.dataset.h; O.role[n] = O.role[n] || {}; O.role[n][x.dataset.st != null ? 'st' : 'h'] = Math.max(0, +x.value || 0); }
    saveCfg(); render(true);
  }
});
document.addEventListener('submit', e => { if(e.target.id === 'chatF'){ e.preventDefault(); const t = $('#chatT'); const v = t.value; t.value = ''; sendChat(v); } });
document.addEventListener('keydown', e => {
  if(e.key === 'Enter' && !e.shiftKey && e.target.id === 'chatT'){ e.preventDefault(); $('#chatF').requestSubmit(); }
  const so = $('#srch').classList.contains('open');
  if(e.key === 'Escape' && so){ $('#srch').classList.remove('open'); const bs = $('#bSzukaj'); if(bs) bs.focus(); }
  if((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'k'){ e.preventDefault(); $('#bSzukaj').click(); }
  /* wyszukiwarka z klawiatury: strzałki wybierają wynik, Enter otwiera */
  if(so && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')){
    const its = [].slice.call(document.querySelectorAll('#srchR .it')); if(!its.length) return;
    let i = its.findIndex(x => x.classList.contains('sel'));
    if(e.key === 'Enter'){ e.preventDefault(); its[Math.max(i, 0)].click(); return; }
    e.preventDefault(); i = e.key === 'ArrowDown' ? (i + 1) % its.length : (i <= 0 ? its.length - 1 : i - 1);
    its.forEach((x, j) => { x.classList.toggle('sel', j === i); x.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    its[i].scrollIntoView({block:'nearest'});
  }
});
document.addEventListener('input', e => { if(e.target.id === 'srchI'){ $('#srchR').innerHTML = runSearch(e.target.value); const f = $('#srchR .it'); if(f){ f.classList.add('sel'); f.setAttribute('aria-selected', 'true'); } } });

function voice(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if(!SR){ alert('Ta przeglądarka nie obsługuje rozpoznawania mowy. Użyj Chrome.'); return; }
  const r = new SR(); r.lang = 'pl-PL'; r.interimResults = false;
  $('#bMow').classList.add('on'); $('#bMow').textContent = '🎙 Słucham...';
  r.onresult = ev => { const t = ev.results[0][0].transcript; sendChat(t); };
  r.onend = () => { $('#bMow').classList.remove('on'); $('#bMow').textContent = '🎙 Mów'; };
  r.onerror = () => {};
  r.start();
}

let at = null;
function setAuto(){ clearInterval(at); if(CFG.auto > 0) at = setInterval(doRefresh, CFG.auto * 60000); }
function tick(){ const n = new Date(); $('#clk').textContent = n.toLocaleTimeString('pl-PL', {hour:'2-digit', minute:'2-digit'}); $('#dt').textContent = DNI_PL[n.getDay()] + ', ' + n.getDate() + ' ' + MIESG[n.getMonth()]; }

(async function init(){
  const th = store.get('theme', 'light'); document.documentElement.dataset.theme = th; if(th === 'dark') $('#bTheme').textContent = '☀ Jasny';
  if(store.get('pokaz', false)){ document.body.classList.add('pokaz'); $('#bPokaz').classList.add('on'); $('#bPokaz').setAttribute('aria-pressed', 'true'); }
  demoUI(); tick(); setInterval(tick, 20000);
  await Promise.all([load(), loadTasks()]);
  const h = location.hash.slice(1); if(h === 'symulator' || h === 'centrum'){ S.page = h === 'symulator' ? 'mk-symulator' : 'mk-przeglad'; location.hash = S.page; } else if(ROUTES[h]) S.page = h; else if(h){ try { history.replaceState(null, '', location.pathname + location.search + '#start'); } catch(er){} }
  render(); setAuto();
  if(D && D.job.stan === 'trwa') poll();
  setInterval(async () => { if(document.visibilityState === 'visible' && !S.chatBusy && !(D && D.job.stan === 'trwa')){ const a = D && D.chat.length; await load(); if(D && D.chat.length !== a) render(); } }, 20000);
})();
/* przełączanie motywu: koło rozchodzące się od przycisku (View Transitions API) */
function toggleTheme(btn){
  const r = document.documentElement, next = r.dataset.theme === 'dark' ? 'light' : 'dark';
  const apply = () => { r.dataset.theme = next; store.set('theme', next); btn.textContent = next === 'dark' ? '☀ Jasny' : '☾ Ciemny'; };
  if(!document.startViewTransition || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)){ apply(); return; }
  const b = btn.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(() => { r.animate({clipPath:['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)']}, {duration:750, easing:'cubic-bezier(.22,.8,.2,1)', pseudoElement:'::view-transition-new(root)'}); }).catch(() => {});
}

window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if(!D) return; if(h === 'symulator' || h === 'centrum'){ S.page = h === 'symulator' ? 'mk-symulator' : 'mk-przeglad'; location.hash = S.page; render(); window.scrollTo(0, 0); } else if(ROUTES[h] && h !== S.page){ S.page = h; render(); window.scrollTo(0, 0); } else if(!ROUTES[h]){ /* pusty albo nieistniejący hasz: pusty (wstecz do pierwszego wejścia) = Dashboard główny, nieznany = zostajemy i poprawiamy adres */ if(!h && S.page !== 'start'){ S.page = 'start'; render(); window.scrollTo(0, 0); } else if(h){ try { history.replaceState(null, '', location.pathname + location.search + '#' + S.page); } catch(e){} } } });
