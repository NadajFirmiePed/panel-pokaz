/* Wspólny kafel KPI panelu (V3). Obiekt: window.NFPTile.
   Jedna anatomia we wszystkich widokach: poziomy prostokąt o stałej wysokości,
   etykieta w jednej linii, wartość, podwiersz (pigułka zmiany + krótki opis),
   na dole mały wykres (sparkline) albo pierścień postępu dla wskaźników procentowych.
   Pełne zdania (opis, porównanie) trafiają do dymku (data-tip, obsługa: tip.js).
   NFPTile.html(o)  -> kafel; o: {tag, cls, attrs, label, val, sub, desc, delta, cmp, spark, ring, tall, on, hero, k, rows, note}
   NFPTile.grid(html, cls) -> siatka kafli w kontenerze (kolumny zależą od szerokości miejsca)
   NFPTile.spark(vals) / NFPTile.ring(pct) -> SVG w postaci tekstu */
(function(){
  'use strict';
  if(window.NFPTile) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const plain = h => unesc(String(h == null ? '' : h).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
  let uid = 0;

  /* ---------- sparkline: gradientowa linia z wypełnieniem i kropką ostatniego punktu ---------- */
  function spark(vals){
    const W = 100, H = 30, n = vals ? vals.length : 0;
    const pts = [];
    (vals || []).forEach((v, i) => { if(v != null && isFinite(v)) pts.push([i, +v]); });
    if(n < 3 || pts.length < 3) return '<span class="nt-g nt-gs nt-gph"><svg class="nt-sv" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><line class="nt-ph" x1="0" x2="' + W + '" y1="' + (H / 2) + '" y2="' + (H / 2) + '"/></svg></span>';
    let mn = Math.min.apply(null, pts.map(p => p[1])), mx = Math.max.apply(null, pts.map(p => p[1]));
    const flat = mx - mn < 1e-9;
    const X = i => i * W / (n - 1), Y = v => flat ? H / 2 : 3 + (H - 8) * (1 - (v - mn) / (mx - mn));
    const id = 'nts' + (++uid);
    const line = pts.map((p, j) => (j ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const last = pts[pts.length - 1], first = pts[0];
    const area = line + 'L' + X(last[0]).toFixed(1) + ' ' + H + 'L' + X(first[0]).toFixed(1) + ' ' + H + 'Z';
    return '<span class="nt-g nt-gs"><svg class="nt-sv" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs>' +
      '<linearGradient id="' + id + 'a" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="' + H + '"><stop offset="0" stop-color="#ff7a00" stop-opacity=".30"/><stop offset="1" stop-color="#ff7a00" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="' + id + 'l" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + W + '" y2="0"><stop offset="0" stop-color="#ffb25a"/><stop offset="1" stop-color="#ff7a00"/></linearGradient></defs>' +
      '<path class="nt-ar" d="' + area + '" fill="url(#' + id + 'a)"/><path class="nt-ln" pathLength="1" d="' + line + '" stroke="url(#' + id + 'l)"/></svg>' +
      '<i class="nt-dt" style="left:' + (X(last[0]) / W * 100).toFixed(1) + '%;top:' + (Y(last[1]) / H * 100).toFixed(1) + '%"></i></span>';
  }

  /* ---------- pierścień postępu dla wskaźników procentowych ---------- */
  function ring(pct){
    const id = 'ntr' + (++uid), ok = pct != null && isFinite(pct), p = ok ? Math.max(0, Math.min(100, +pct)) : 0;
    return '<span class="nt-g nt-gr"><svg class="nt-rg" viewBox="0 0 44 44" aria-hidden="true"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb25a"/><stop offset="1" stop-color="#ff6a00"/></linearGradient></defs>' +
      '<circle class="nt-rt' + (ok ? '' : ' nt-rn') + '" cx="22" cy="22" r="17"/>' +
      (ok && p > 0 ? '<circle class="nt-rp" cx="22" cy="22" r="17" pathLength="100" style="--p:' + p.toFixed(1) + '" stroke="url(#' + id + ')"/>' : '') + '</svg></span>';
  }

  /* ---------- zmiana: z gotowego HTML (NFPM.delta, stare pigułki) robię maleńką pigułkę + pełne zdanie ---------- */
  function parseDelta(d){
    let h = d == null ? '' : (typeof d === 'object' && d.html != null ? d.html : d);
    h = String(h || '');
    if(!h.trim()) return null;
    const txt = plain(h);
    if(/nfpm-d/.test(h)){
      const arrow = (txt.match(/^[▲▼►]/) || ['►'])[0], body = txt.replace(/^[▲▼►]\s*/, '');
      const cls = /var\(--ok\)/.test(h) ? 'ok' : /var\(--bad\)/.test(h) ? 'bad' : 'fl';
      let short = '';
      let m;
      if((m = body.match(/^o ([\d,. ]+) p\.p\./))) short = m[1].trim() + ' p.p.';
      else if((m = body.match(/^o (\d+)%/))) short = m[1] + '%';
      else if(/^(tyle samo|prawie tyle samo)/.test(body)) short = 'bez zmian';
      else short = /^więcej/.test(body) ? 'więcej' : /^mniej/.test(body) ? 'mniej' : '';
      return {arrow, cls, short, full: body};
    }
    if(/class="pill/.test(h)){
      const cls = /pill up/.test(h) ? 'ok' : /pill dn/.test(h) ? 'bad' : 'fl';
      const arrow = cls === 'ok' ? '▲' : cls === 'bad' ? '▼' : '';
      return {arrow, cls, short: txt.replace(/^[+\-−]\s*/, m => m.trim()), full: txt, raw: true};
    }
    return {arrow: '', cls: 'none', short: '', full: txt, none: true};
  }

  const tipJson = o => ' data-tip="' + esc(JSON.stringify(o)) + '"';

  /* ---------- kafel ---------- */
  function html(o){
    o = o || {};
    const tag = o.tag || 'div';
    let val = o.val == null || o.val === '' ? '–' : String(o.val);
    /* podpowiedzi z wnętrza wartości (title) przenoszę do dymku całego kafla */
    const inner = [];
    val = val.replace(/\s+title="([^"]*)"/g, (m, t) => { if(t) inner.push(unesc(t)); return ''; });
    const d = o.delta !== undefined ? parseDelta(o.delta) : null;
    const hasCmp = d && !d.none;
    const label = plain(o.label);
    const sub = plain(o.sub != null ? o.sub : '');
    const cmpOff = o.cmp === false;
    let pill = '';
    if(hasCmp){
      const txt = (d.arrow ? d.arrow + ' ' : '') + (d.short || '');
      pill = '<span class="nt-p ' + d.cls + '">' + esc(txt.trim()) + '</span>';
    } else if(!cmpOff){
      pill = '<span class="nt-p nt-x" aria-label="brak porównania">–</span>';
    }
    const lines = [];
    if(o.desc) lines.push(plain(o.desc));
    inner.forEach(t => { if(lines.indexOf(t) < 0) lines.push(t); });
    if(hasCmp) lines.push('W porównaniu z poprzednim okresem: ' + d.full);
    else if(d && d.none && d.full) lines.push(d.full);
    else if(cmpOff) lines.push(o.cmpNote || 'Stan na dziś, bez porównania.');
    else lines.push(o.cmpNote || 'Brak okresu do porównania.');
    const tip = {h: o.full ? plain(o.full) : label};
    if(o.rows) tip.rows = o.rows;
    const n = lines.concat(o.note ? [o.note] : []).filter(Boolean).join('\n');
    if(n) tip.n = n;
    const tall = o.compact ? false : (o.spark !== undefined || o.tall || o.ring !== undefined);
    const graphic = o.ring !== undefined ? ring(o.ring) : o.spark !== undefined ? spark(o.spark) : '';
    const cls = 'nt ' + (tall ? 'nt-tall' : 'nt-c') + (o.ring !== undefined ? ' nt-hasr' : '') + (o.hero ? ' nt-hero' : '') + (o.on ? ' on' : '') + (tag === 'button' ? ' nt-btn' : '') + (o.cls ? ' ' + o.cls : '');
    const k = o.k || 'c';
    return '<' + tag + (tag === 'button' ? ' type="button"' : '') + ' class="' + cls + '"' + (o.attrs ? ' ' + o.attrs : '') + tipJson(tip) + '>' +
      '<span class="nt-h"><span class="nt-l">' + esc(label) + '</span><i class="nt-k nt-k-' + esc(k) + '" aria-hidden="true"></i></span>' +
      '<span class="nt-v' + (o.neg ? ' neg' : '') + (/zł|PLN/.test(plain(val)) ? ' kw' : '') + '">' + val + '</span>' +
      '<span class="nt-s">' + pill + (sub ? '<span class="nt-t">' + esc(sub) + '</span>' : '') + '</span>' +
      graphic + '</' + tag + '>';
  }

  /* siatka kafli w kontenerze: liczba kolumn zależy od szerokości miejsca (5, 3, 2, 1) */
  function grid(items, cls){
    return '<div class="nt-wrap"><div class="nt-grid' + (cls ? ' ' + cls : '') + '">' + (Array.isArray(items) ? items.join('') : items) + '</div></div>';
  }

  window.NFPTile = {html, grid, spark, ring, delta: parseDelta, plain};
})();
