/* gap.js — 📐 공시가격 대비 · 📈 기간 변화 · 💰 예산 거르기 · 📊 구끼리 견주기 v1 (2026-12-31 · 지도 v2.460.0)
   소유자 「호가 수집은 넣지 않는다 · 호가 대신 공시가격과 실거래의 벌어짐을 잰 값으로 칠하자 · 구별로 얼마나 변했는지 · 가용 현금으로 거르기」
   자료 = 권역 저장소 r/<구>/deals.json(국토교통부 실거래가 · 매매 24개월) · r/<구>/hp.json(국토교통부 공동주택 공시가격 · 1월 1일 공시) · data/home-gap.json(구마다 묶은 값 · tools/region/homegap-bake.py)
   셈법은 homegap-bake.py 와 같다 — 고치면 두 곳을 같이(검사 tools/check/gap-check.js)
     기간 변화 = 같은 단지·같은 전용면적(반올림 ㎡)끼리 「마지막 달부터 W 개월 가운데값 ÷ 그 앞 W 개월 가운데값 − 1」 · 단지 값 = 면적들의 가운데값
     공시 대비 = 최근 12개월 가장 최근 매매가 ÷ 같은 필지·같은 면적(±1㎡) 공시가격 가운데값 · 단지 값 = 면적들의 가운데값
   색은 잰 값의 크기일 뿐이다 — 「싸다·비싸다·저평가」를 뜻하지 않고 사고팔기를 권하지 않는다. 호가(매물)는 공공자료에 없어 쓰지 않는다. 저장·전송 없음(예산 값도 이 화면에서만) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var WINS = [3, 6, 12], MIN_N = 5, GAP_MONTHS = 12, AREA_TOL = 1.0;
  var MODE = null, WIN = 6, G = {}, SUM = null, SUMP = null, SSORT = 'chg', LGT = null;
  var KIND = ['아파트', '오피스텔', '연립·다세대'];
  /* 색 다섯 단계 — 파랑(낮음·내림) · 회색(비슷) · 빨강(높음·오름) · k = 밝은 바탕이라 글자를 어둡게 */
  var COLS = [['#1d4ed8', 0], ['#93c5fd', 1], ['#e5e7eb', 1], ['#fdba74', 1], ['#b91c1c', 0]];
  var GAP_CUT = [0.85, 0.95, 1.05, 1.15], CHG_CUT = [-0.10, -0.03, 0.03, 0.10];

  function ymI(y) { return Math.floor(y / 100) * 12 + y % 100 - 1; }
  function ymS(y) { return String(y).slice(2, 4) + '.' + String(y).slice(4, 6); }
  function med(a) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; }
  function eok(v) { if (v >= 10000) { var e = v / 10000; return (e >= 100 ? Math.round(e) : e.toFixed(e >= 10 ? 1 : 2).replace(/\.?0+$/, '')) + '억'; } return Math.round(v).toLocaleString() + '만'; }
  function pct(r, d) { var v = r * 100; return (v > 0 ? '+' : '') + v.toFixed(d == null ? 1 : d) + '%'; }
  function hpNorm(s) { return String(s || '').replace(/아파트|apt|APT|\s|\(.*?\)|[·.,\-]/g, '').toLowerCase(); }
  function pnuOf(code, jibun) { var j = String(jibun || '').trim(), san = j.charAt(0) === '산' ? '2' : '1'; j = j.replace(/^산+/, '').trim(); var m = /^(\d+)(?:-(\d+))?$/.exec(j); if (!m) return null; return code + san + ('0000' + m[1]).slice(-4) + ('0000' + (m[2] || '0')).slice(-4); }

  /* 공시가격 찾기 채비 — 법정동 이름 끝 → 코드들 · 코드마다 (다듬은 단지 이름 → 줄들) */
  function hpIndex(hp) {
    if (!hp || !hp.pnu || !hp.bjd) return null;
    var X = { hp: hp, bj: Object.keys(hp.bjd).map(function (k) { return [k, String(hp.bjd[k][0]).replace(/ /g, '')]; }), nm: {} };
    Object.keys(hp.pnu).forEach(function (p) { var e = hp.pnu[p], c = p.slice(0, 10), n = hpNorm(e[0]); if (!n) return; var m = (X.nm[c] = X.nm[c] || {}); (m[n] = m[n] || []).push(e); });
    return X;
  }
  function hpRows(X, umd, c) {
    if (!X) return null;
    var tail = String(umd || '').replace(/ /g, ''); if (!tail) return null;
    var codes = X.bj.filter(function (b) { return b[1].slice(-tail.length) === tail; }).map(function (b) { return b[0]; }), i;
    for (i = 0; i < codes.length; i++) { var p = pnuOf(codes[i], c[3]); if (p && X.hp.pnu[p]) return X.hp.pnu[p][2]; }
    var nm = hpNorm(c[1]); if (!nm) return null;
    var rows = []; codes.forEach(function (code) { var h = X.nm[code] && X.nm[code][nm]; if (h) h.forEach(function (e) { rows = rows.concat(e[2]); }); });
    return rows.length ? rows.sort(function (a, b) { return a[0] - b[0]; }) : null;
  }
  function hpMid(rows, area) { var best = null; rows.forEach(function (r) { var d = Math.abs(r[0] - area); if (d <= AREA_TOL && (!best || d < best[0])) best = [d, r[3]]; }); return best ? best[1] : null; }

  /* 한 구 셈 — homegap-bake.py calc 와 같다 */
  function calc(deals, hp) {
    var D = deals.d.filter(function (d) { return !d[4]; }); if (!D.length) return null;
    var last = Math.max.apply(null, D.map(function (d) { return ymI(d[1]); })), by = {}, X = hpIndex(hp);
    D.forEach(function (d) { (by[d[0]] = by[d[0]] || []).push(d); });
    var out = { last: last, year: hp && hp.year, hp: !!X, cx: {}, chg: {}, gap: null, gapT: {} }, pairs = {}, gaps = [[], [], []];
    WINS.forEach(function (w) { pairs[w] = []; });
    Object.keys(by).forEach(function (ci) {
      var c = deals.c[ci], rows = by[ci], one = { chg: {}, gap: null, ar: [], t: c[0], hp: false }, ar = {};
      rows.forEach(function (d) { var a = Math.floor(d[2] / 100 + 0.5); (ar[a] = ar[a] || []).push(d); });
      var aks = Object.keys(ar).map(Number);
      WINS.forEach(function (w) {
        var rs = [];
        aks.forEach(function (a) {
          var rec = [], prv = [];
          ar[a].forEach(function (d) { var m = ymI(d[1]); if (m > last - w && m <= last) rec.push(d[3]); else if (m > last - 2 * w && m <= last - w) prv.push(d[3]); });
          if (rec.length && prv.length) rs.push(med(rec) / med(prv) - 1);
        });
        if (rs.length) { one.chg[w] = [rs.length, med(rs)]; if (c[0] === 0) pairs[w] = pairs[w].concat(rs); }
      });
      var hr = hpRows(X, deals.umds[c[2]], c), gs = [];
      one.hp = !!hr;
      aks.forEach(function (a) {
        var rec = ar[a].filter(function (d) { var m = ymI(d[1]); return m > last - GAP_MONTHS && m <= last; }).sort(function (p, q) { return q[1] - p[1] || q[3] - p[3]; });
        var row = { a: a, n: ar[a].length, last: rec[0] ? [rec[0][1], rec[0][3], rec[0][2] / 100] : null, hp: null, r: null };
        if (hr && rec[0]) { var m = hpMid(hr, rec[0][2] / 100); if (m) { row.hp = m; row.r = rec[0][3] / m; gs.push(row.r); } }
        one.ar.push(row);
      });
      one.ar.sort(function (p, q) { return q.n - p.n || p.a - q.a; });
      if (gs.length) { one.gap = [gs.length, med(gs)]; gaps[c[0]].push(one.gap[1]); }
      out.cx[String(c[4])] = one;
    });
    WINS.forEach(function (w) { var n = pairs[w].length; out.chg[w] = [n, n >= MIN_N ? med(pairs[w]) : null]; });
    out.gap = [gaps[0].length, gaps[0].length >= MIN_N ? med(gaps[0]) : null];
    [0, 1, 2].forEach(function (t) { out.gapT[t] = gaps[t].length >= MIN_N ? med(gaps[t]) : null; });
    return out;
  }
  function load(gu) {
    if (G[gu]) return G[gu].p;
    var M = window.TGMap2D, o = G[gu] = { r: null };
    o.p = Promise.all([M.rget(gu, 'deals.json'), M.rget(gu, 'hp.json').catch(function () { return null; })]).then(function (a) { o.r = calc(a[0], a[1]) || { cx: {}, chg: {}, gapT: {} }; redraw(); return o.r; }).catch(function () { o.r = { cx: {}, chg: {}, gapT: {}, fail: true }; return o.r; });
    return o.p;
  }
  function redraw() { try { window.TGMap2D.draw(); } catch (e) {} lgSoon(); }
  function step(v, cut) { var i = 0; while (i < cut.length && v >= cut[i]) i++; return i; }

  /* 지도가 단지마다 묻는다 — {c 색, t 글, k 어두운 글자} · 값이 없으면 null */
  function of(x) {
    if (!MODE || !x || !x.m || !x.m.gu) return null;
    var o = G[x.m.gu]; if (!o) { load(x.m.gu); return null; } if (!o.r) return null;
    var e = o.r.cx[x.k]; if (!e) return null;
    lgSoon();
    if (MODE === 'gap') { var base = o.r.gapT[e.t]; if (!e.gap || !base) return null; var cg = COLS[step(e.gap[1] / base, GAP_CUT)]; return { c: cg[0], k: cg[1], t: e.gap[1].toFixed(2) + '배', v: e.gap[1] }; }
    var q = e.chg[WIN]; if (!q) return null; var cc = COLS[step(q[1], CHG_CUT)]; return { c: cc[0], k: cc[1], t: pct(q[1], Math.abs(q[1]) >= 0.1 ? 0 : 1), v: q[1] };
  }

  function sumGet() { if (SUMP) return SUMP; SUMP = fetch('data/home-gap.json').then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (j) { SUM = j; lgSoon(); return j; }).catch(function () { SUMP = null; return null; }); return SUMP; }
  function gusNear() { var M = window.TGMap2D, p = M && M.here ? M.here() : null, R = (M && M.ridx ? M.ridx() : []) || []; if (!p) return []; return R.filter(function (g) { var b = g.box; return b && p.lon >= b[0] && p.lon <= b[2] && p.lat >= b[1] && p.lat <= b[3]; }).sort(function (a, b) { var ca = Math.abs((a.box[0] + a.box[2]) / 2 - p.lon) + Math.abs((a.box[1] + a.box[3]) / 2 - p.lat), cb = Math.abs((b.box[0] + b.box[2]) / 2 - p.lon) + Math.abs((b.box[1] + b.box[3]) / 2 - p.lat); return ca - cb; }).slice(0, 3); }
  function winIdx(w) { return 2 + WINS.indexOf(w) * 2; }

  function css() {
    if ($('m2dGapCss')) return; var s = document.createElement('style'); s.id = 'm2dGapCss';
    s.textContent = '#m2dEst .gp{margin-top:6px;border-top:1px dashed var(--line,#ddd);padding-top:6px}#m2dEst .gp button{margin:0 4px 4px 0}#m2dEst .gp button.on{background:var(--acc,#2563eb);border-color:transparent;color:#fff;font-weight:700}#m2dEst .gp select{height:30px;border-radius:8px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:inherit;font-size:12.5px}#m2dEst .gp-lg{display:flex;flex-wrap:wrap;gap:2px 8px;font-size:11.5px;margin:4px 0}#m2dEst .gp-lg i{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:3px;border:1px solid rgba(0,0,0,.25);vertical-align:-1px}#m2dEst .gp-gu{display:block;font-size:12.5px;margin:2px 0}#m2dEst .gp small{display:block}#m2dEst .gp summary{font-size:12px;cursor:pointer;color:var(--ink2,#555);min-height:28px;line-height:28px}#m2dEst .hfm{display:inline-block;font-size:12px;border:1px solid #ca8a04;color:#a16207;border-radius:10px;padding:1px 7px;margin:0 4px}:root.dark #m2dEst .hfm{color:#fbbf24}' +
      '#m2dGapP{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:11;max-height:74vh;overflow:auto;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:10px 12px;display:none;font-size:14px;line-height:1.5}#m2dGapP.on{display:block}@media (min-width:760px){#m2dGapP{right:auto;width:440px;max-height:80vh}}#m2dGapP h3{margin:0 80px 2px 0;font-size:16px}#m2dGapP .x{position:absolute;right:10px;top:8px;height:34px;padding:0 12px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-weight:800;cursor:pointer}#m2dGapP .s{font-size:12px;color:var(--ink2,#555);margin:4px 0}#m2dGapP input{width:120px;min-height:40px;border:1px solid var(--line,#ddd);border-radius:10px;padding:0 10px;background:var(--chip,#f3f4f6);color:inherit;font-size:16px}#m2dGapP .bt{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:inherit;font-size:13.5px;cursor:pointer;margin:4px 4px 0 0}#m2dGapP .bt.go{background:var(--acc,#2563eb);border-color:transparent;color:#fff;font-weight:700}#m2dGapP .bt.on{background:var(--acc,#2563eb);border-color:transparent;color:#fff}#m2dGapP table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}#m2dGapP th{font-size:11.5px;color:var(--ink2,#555);font-weight:600;text-align:right;padding:2px}#m2dGapP th:first-child,#m2dGapP td:first-child{text-align:left}#m2dGapP td{padding:5px 2px;border-top:1px dashed var(--line,#ddd);text-align:right;white-space:nowrap}#m2dGapP tr.me td{font-weight:800}#m2dGapP tr[data-gu]{cursor:pointer}#m2dGapP .br{display:inline-block;height:9px;border-radius:2px;vertical-align:middle;margin-left:4px}' +
      '#m2dCard .gpc{border-top:1px solid var(--line,#ddd);margin-top:8px;padding-top:8px;font-size:13px}#m2dCard .gpc table{width:100%;border-collapse:collapse;font-size:12.5px;margin:6px 0}#m2dCard .gpc th{font-weight:600;font-size:11.5px;color:var(--ink2,#555);text-align:right;padding:2px}#m2dCard .gpc th:first-child,#m2dCard .gpc td:first-child{text-align:left}#m2dCard .gpc td{padding:4px 2px;border-top:1px dashed var(--line,#ddd);text-align:right;vertical-align:top;white-space:nowrap}#m2dCard .gpc td small{display:block;font-size:11px;color:var(--ink2,#555)}#m2dCard .gpc .s{font-size:12px;color:var(--ink2,#555);margin:6px 0 0}#m2dCard .gpc .row{margin:3px 0}.m2d-mapbud{display:block;width:100%;min-height:40px;margin:8px 0 2px;border-radius:10px;border:1.5px solid #ca8a04;background:transparent;color:#a16207;font-weight:700;font-size:13.5px;cursor:pointer}:root.dark .m2d-mapbud{color:#fbbf24}';
    document.head.appendChild(s);
  }

  /* 부동산 안내 띠(#m2dEst) 아래에 단추 줄과 범례 — map2d.js 가 띠를 다시 그리면 다시 붙인다 */
  function lgHtml() {
    if (!MODE) return '';
    var gap = MODE === 'gap', lab = gap ? ['구 가운데의 85% 미만', '85~95%', '비슷(±5%)', '105~115%', '115% 넘음'] : ['10% 넘게 내림', '3~10% 내림', '비슷(±3%)', '3~10% 오름', '10% 넘게 오름'];
    var h = '<div class="gp-lg">' + COLS.map(function (c, i) { return '<span><i style="background:' + c[0] + '"></i>' + lab[i] + '</span>'; }).join('') + '</div>';
    if (!gap) h += '<select data-gpwin aria-label="견줄 기간">' + WINS.map(function (w) { return '<option value="' + w + '"' + (w === WIN ? ' selected' : '') + '>최근 ' + w + '개월 ↔ 그 앞 ' + w + '개월</option>'; }).join('') + '</select>';
    h += '<span class="gp-gu" id="m2dGapGu">' + guLine() + '</span>';
    h += '<small>' + (gap ? '실거래가 공시가격의 몇 배인지 잰 값 · 색은 <b>그 구 가운데값과 견준 것</b>.' : '같은 단지·같은 면적끼리 두 기간 실거래를 견준 값.') + ' 잰 값일 뿐, <b>사고팔기를 권하는 값이 아닙니다.</b></small>';
    h += '<details><summary>셈법·주의 보기</summary><small>' + (gap ? '<b>공시가격 대비</b> = 최근 12개월 가장 최근 매매가 ÷ 같은 면적 공시가격(1월 1일 공시 · 가운데값). 색은 그 구 같은 종류 단지들의 가운데값과 견준 것입니다. 공시가격은 산정값이고 층·향·수리 여부가 섞여 있어, 배수가 낮다고 싸다는 뜻이 아닙니다.' : '<b>기간 변화</b> = 같은 단지·같은 전용면적끼리 두 기간 매매 가운데값을 견준 것. 층·동·수리 여부는 받지 않아 섞여 있고, 한두 건이 값을 정하는 단지가 많습니다.') + ' 회색 작은 점 = 견줄 거래가 없는 단지. 지금 나온 매물(호가)은 공공자료에 없어 쓰지 않았습니다.</small></details>';
    return h;
  }
  function guLine() {
    var Gs = gusNear(); if (!Gs.length) return '';
    return Gs.map(function (g) {
      var o = G[g.gu], r = o && o.r, s = SUM && SUM.gus[g.gu], t = '<b>' + esc(g.name) + '</b> 아파트 ';
      if (MODE === 'gap') { var v = r ? r.gap : s ? [s[8], s[9]] : null; return t + (v && v[1] != null ? '가운데 ' + (+v[1]).toFixed(2) + '배(' + v[0] + '단지)' : v ? '단지가 적어 값 없음' : '…'); }
      var q = r ? r.chg[WIN] : s ? [s[winIdx(WIN)], s[winIdx(WIN) + 1] == null ? null : s[winIdx(WIN) + 1] / 100] : null;
      return t + (q && q[1] != null ? pct(q[1]) + '(' + q[0] + '쌍)' : q ? '쌍이 적어 값 없음' : '…');
    }).join(' · ');
  }
  function lgSoon() { if (LGT) return; LGT = setTimeout(function () { LGT = null; var el = $('m2dGapGu'); if (el && MODE) el.innerHTML = guLine(); }, 400); }
  function estRow() {
    var est = $('m2dEst'); if (!est) return; var M = window.TGMap2D, old = est.querySelector('.gp');
    if (!M || !M.estOn || !M.estOn()) { if (old) old.remove(); return; }
    css(); var d = old || document.createElement('div'); d.className = 'gp';
    d.innerHTML = '<button data-gp="gap" class="' + (MODE === 'gap' ? 'on' : '') + '">📐 공시가격 대비</button><button data-gp="chg" class="' + (MODE === 'chg' ? 'on' : '') + '">📈 기간 변화</button><button data-gp="bud">💰 예산으로 거르기</button><button data-gp="sum">📊 구끼리 견주기</button>' + lgHtml();
    if (!old) est.appendChild(d);
  }
  function setMode(m) { MODE = MODE === m ? null : m; if (MODE) sumGet(); estRow(); redraw(); }
  function hookEst() {
    var est = $('m2dEst'); if (!est || !window.MutationObserver) { setTimeout(hookEst, 1500); return; }
    estRow();
    new MutationObserver(function () { if (!est.querySelector('.gp') || !(window.TGMap2D.estOn && window.TGMap2D.estOn())) estRow(); }).observe(est, { childList: true, attributes: true, attributeFilter: ['style'] });
    est.addEventListener('click', function (e) { var b = e.target.closest('[data-gp]'); if (!b) return; e.stopPropagation(); var a = b.getAttribute('data-gp'); if (a === 'gap' || a === 'chg') setMode(a); else if (a === 'bud') budOpen(); else if (a === 'sum') sumOpen(); });
    est.addEventListener('change', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-gpwin')) { WIN = +e.target.value; estRow(); redraw(); } });
  }

  /* 뜨는 판 하나를 예산·구끼리 견주기가 같이 쓴다 */
  function panel() {
    css(); var el = $('m2dGapP'); if (el) return el; el = document.createElement('div'); el.id = 'm2dGapP'; document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      e.stopPropagation(); var b = e.target.closest('button'), tr = e.target.closest('tr[data-gu]');
      if (b) { var a = b.getAttribute('data-a');
        if (b.classList.contains('x')) el.classList.remove('on');
        else if (a === 'ok') { var v = parseFloat(($('m2dGapV') || {}).value); if (v > 0) { budget(Math.round(v * 10000)); el.classList.remove('on'); } }
        else if (a === 'off') { budget(0); el.classList.remove('on'); }
        else if (a === 'live') { el.classList.remove('on'); if (window.tgLive) window.tgLive.open(); }
        else if (a === 'w') { WIN = +b.getAttribute('data-w'); sumPaint(); if (MODE) { estRow(); redraw(); } }
        else if (a === 'sort') { SSORT = b.getAttribute('data-s'); sumPaint(); }
        return; }
      if (tr) { var g = (window.TGMap2D.ridx() || []).filter(function (q) { return q.gu === tr.getAttribute('data-gu'); })[0]; if (g && g.box) { el.classList.remove('on'); try { var M = window.TGMap2D, q = M.LL((g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2); M.view.cx = q[0]; M.view.cy = q[1]; M.view.s = 0.13; M.draw(); lgSoon(); } catch (er) {} } }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'm2dGapV') { var ok = el.querySelector('[data-a="ok"]'); if (ok) ok.click(); } });
    return el;
  }
  function budget(man) { var M = window.TGMap2D, f = M.hf().f; M.hf({ p: f.p, a: f.a, y: f.y, m: man > 0 ? man : 0 }); }
  function budOpen() {
    var el = panel(), f = window.TGMap2D.hf().f; el.classList.add('on');
    el.innerHTML = '<button class="x">✕ 닫기</button><h3>💰 예산으로 거르기</h3><p class="s">집값 상한을 넣으면, 단지의 <b>면적마다 가장 최근 매매가</b>가 그 값 이하인 단지만 지도에 남깁니다(실거래 신고가 기준 · 지금 나온 매물 값이 아닙니다).</p>' +
      '<label>집값 상한 <input id="m2dGapV" type="number" inputmode="decimal" min="0" step="0.1" placeholder="예: 12" value="' + (f.m ? (f.m / 10000) : '') + '"> 억 원</label><div><button class="bt go" data-a="ok">지도에 적용</button>' + (f.m ? '<button class="bt" data-a="off">예산 거르기 풀기</button>' : '') + '</div>' +
      '<p class="s">이 값은 대출·세금·중개보수를 셈하지 않은 <b>집값 그 자체</b>입니다. 가진 돈과 소득으로 얼마짜리 집까지 되는지는 아래 계산에서 나오고, 결과의 「🗺 이 값 아래 단지만 지도에서 보기」를 누르면 여기로 넘어옵니다.</p><button class="bt" data-a="live">🏡 얼마까지 살 수 있나 — 문답으로 계산</button>' +
      '<p class="s">넣은 값은 이 화면에서만 쓰고 저장·전송하지 않습니다. 가격·면적·준공 거르기와 같이 걸립니다.</p>';
    var i = $('m2dGapV'); if (i) i.focus();
  }
  function sumOpen() { var el = panel(); el.classList.add('on'); el.innerHTML = '<button class="x">✕ 닫기</button><h3>📊 구끼리 견주기</h3><p class="s">자료를 받는 중…</p>'; sumGet().then(sumPaint); }
  function sumPaint() {
    var el = $('m2dGapP'); if (!el || !el.classList.contains('on')) return;
    var h = '<button class="x">✕ 닫기</button><h3>📊 구끼리 견주기 — 아파트</h3>';
    if (!SUM) { el.innerHTML = h + '<p class="s">자료를 받지 못했습니다 — 통신을 확인하고 다시 여세요.</p>'; return; }
    var near = gusNear(), me = near[0] ? near[0].gu : '11650', sd = me.slice(0, 2), wi = winIdx(WIN);
    var rows = Object.keys(SUM.gus).filter(function (k) { return k.slice(0, 2) === sd; }).map(function (k) { var g = SUM.gus[k]; return { k: k, nm: g[0], n: g[wi], c: g[wi + 1], gn: g[8], g: g[9] }; });
    var key = SSORT === 'gap' ? 'g' : 'c'; rows.sort(function (a, b) { return (b[key] == null ? -1e9 : b[key]) - (a[key] == null ? -1e9 : a[key]); });
    var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.c || 0); }).concat([1]));
    var ym = (SUM.gus[me] || [])[1];
    h += '<p class="s">화면 가운데가 든 시·도의 시군구 ' + rows.length + '곳 · 마지막 계약 달 ' + (ym ? ymS(ym) : '—') + ' · 줄을 누르면 그 구로 갑니다.</p>';
    h += '<div>' + WINS.map(function (w) { return '<button class="bt' + (w === WIN ? ' on' : '') + '" data-a="w" data-w="' + w + '">' + w + '개월 ↔ 앞 ' + w + '개월</button>'; }).join('') + '</div>';
    h += '<div><button class="bt' + (SSORT === 'chg' ? ' on' : '') + '" data-a="sort" data-s="chg">변화 큰 순</button><button class="bt' + (SSORT === 'gap' ? ' on' : '') + '" data-a="sort" data-s="gap">공시 대비 큰 순</button></div>';
    h += '<table><tr><th>시군구</th><th>실거래 변화(같은 단지·면적)</th><th>쌍</th><th>실거래÷공시</th></tr>' + rows.map(function (r) {
      var bar = r.c == null ? '' : '<span class="br" style="width:' + Math.max(2, Math.round(Math.abs(r.c) / mx * 54)) + 'px;background:' + (r.c >= 0 ? '#b91c1c' : '#1d4ed8') + '"></span>';
      return '<tr data-gu="' + r.k + '"' + (r.k === me ? ' class="me"' : '') + '><td>' + esc(r.nm) + (r.k === me ? ' ◀' : '') + '</td><td>' + (r.c == null ? '—' : (r.c > 0 ? '+' : '') + r.c.toFixed(1) + '%') + bar + '</td><td>' + r.n + '</td><td>' + (r.g == null ? '—' : r.g.toFixed(2) + '배<small> ' + r.gn + '단지</small>') + '</td></tr>'; }).join('') + '</table>';
    h += '<p class="s"><b>실거래 변화</b> = 같은 단지·같은 전용면적끼리 「최근 ' + WIN + '개월 매매 가운데값 ÷ 그 앞 ' + WIN + '개월 가운데값 − 1」을 구 안에서 모아 가운데값을 낸 것(쌍 = 두 기간에 모두 거래가 있던 단지·면적 수 · ' + MIN_N + '쌍 미만이면 값을 내지 않음). 구 전체 가운데 가격을 그대로 견주면 그 기간에 팔린 집의 구성이 달라진 것만으로 값이 움직여, 같은 집끼리만 맞댔습니다. 그래도 층·동·수리 여부는 섞여 있습니다.</p>';
    h += '<p class="s"><b>실거래÷공시</b> = 단지마다 최근 12개월 가장 최근 매매가 ÷ 같은 면적 공시가격(1월 1일 공시)의 구 가운데값. 공시 뒤의 시세 변화가 함께 들어 있습니다.</p>';
    h += '<p class="s">출처: ' + esc(SUM.source) + ' · 구운 날 ' + esc(SUM.made) + '. 해제 거래는 뺐습니다. 높고 낮음이 사고팔기의 좋고 나쁨을 뜻하지 않습니다.</p>';
    el.innerHTML = h;
  }

  /* 단지 카드에 붙는 칸 — 면적마다 최근 실거래 · 공시가격 · 배수 + 기간 변화 */
  function cardHtml(r, e, nm) {
    if (!e) return '';
    var h = '<div class="gpc"><b>📐 공시가격 대비 · 📈 기간 변화</b>';
    var rows = e.ar.filter(function (a) { return a.last; }).slice(0, 6);
    if (!r.hp) h += '<p class="s">이 구의 공동주택 공시가격 파일을 받지 못했습니다.</p>';
    else if (!e.hp) h += '<p class="s">이 단지는 공시가격 파일과 잇지 못했습니다(지번·이름이 다르거나 올해 공시에 없는 새 단지 · 오피스텔은 공동주택 공시 대상이 아닙니다).</p>';
    else if (!e.gap) h += '<p class="s">최근 12개월 매매가 없거나 같은 면적의 공시가격이 없어 견주지 못했습니다.</p>';
    else {
      h += '<table><tr><th>전용면적</th><th>최근 실거래</th><th>공시가격' + (r.year ? '(' + r.year + ')' : '') + '</th><th>실거래÷공시</th></tr>' + rows.map(function (a) { return '<tr><td>' + a.a + '㎡</td><td><b>' + eok(a.last[1]) + '</b><small>' + ymS(a.last[0]) + '</small></td><td>' + (a.hp ? eok(a.hp) : '—') + '</td><td>' + (a.r ? '<b>' + a.r.toFixed(2) + '배</b>' : '—') + '</td></tr>'; }).join('') + '</table>';
      var base = r.gapT[e.t];
      h += '<div class="row">이 단지 가운데 <b>' + e.gap[1].toFixed(2) + '배</b>' + (base ? ' · ' + esc(nm || '이 구') + ' ' + KIND[e.t] + ' 단지 가운데 ' + base.toFixed(2) + '배' : '') + '</div>';
    }
    var cs = WINS.filter(function (w) { return e.chg[w]; });
    h += '<div class="row">같은 면적끼리 실거래 변화: ' + (cs.length ? cs.map(function (w) { return '최근 ' + w + '개월 <b>' + pct(e.chg[w][1]) + '</b>(' + e.chg[w][0] + '쌍)'; }).join(' · ') : '두 기간에 모두 거래가 있던 면적이 없습니다') + '</div>';
    return h + '<p class="s">공시가격 = 국토교통부 공동주택 공시가격(1월 1일 기준 · 같은 필지·면적 호들의 가운데값). 층·향·수리 여부와 공시 뒤 시세 변화가 섞여 있어 배수의 높고 낮음이 싸다·비싸다를 뜻하지 않습니다. 변화 = 「최근 W 개월 가운데값 ÷ 그 앞 W 개월 가운데값 − 1」 — 한두 건이면 그 건이 값을 정합니다.</p></div>';
  }
  function cardPut(cd, key) {
    var a = key.split('|'); load(a[0]).then(function (r) {
      var b = cd.querySelector('[data-taxh]'); if (!b || b.getAttribute('data-taxh') !== key || cd.querySelector('.gpc')) return;
      var g = (window.TGMap2D.ridx() || []).filter(function (q) { return q.gu === a[0]; })[0], html = cardHtml(r, r.cx[a[1]], g && g.name); if (!html) return;
      css(); var d = document.createElement('div'); d.innerHTML = html; var box = b.closest('.lg-btns') || b; box.parentNode.insertBefore(d.firstChild, box);
    }).catch(function () {});
  }
  function hookCard() {
    var cd = $('m2dCard'); if (!cd || !window.MutationObserver) return; var t = null;
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { if (!cd.classList.contains('on')) return; var b = cd.querySelector('[data-taxh]'); if (!b || cd.querySelector('.gpc')) return; cardPut(cd, b.getAttribute('data-taxh')); }, 140); }).observe(cd, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  /* 🏡 문답 계산 결과의 「이 값 아래 단지만 지도에서 보기」 — live.js 가 단추만 그리고 여기서 받는다 */
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mapbud]'); if (!b) return; e.stopPropagation(); var v = +b.getAttribute('data-mapbud'); if (!(v > 0) || !window.TGMap2D) return; budget(Math.round(v)); if (window.tgLive) window.tgLive.close(); }, true);

  window.tgGap = { mode: function () { return MODE; }, of: of, calc: calc, load: load, set: function (m, w) { if (w) WIN = w; MODE = m || null; if (MODE) sumGet(); estRow(); redraw(); }, budget: budget, budOpen: budOpen, sumOpen: sumOpen, sum: function () { return SUM; }, sumGet: sumGet, state: function () { return { mode: MODE, win: WIN, g: G }; } };
  function start() { hookEst(); hookCard(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
