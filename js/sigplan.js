/* 신호 계획값 셈 — 사고 약도(yakdo.js)와 사고조사(sago.js)가 같이 쓴다. 지도(map2d.js tgis*)와 같은 셈이며
   tools/check/yakdo.py 가 지도 값과 맞댄다. 셈을 고치면 지도 쪽도 같이(MAP2D.md 사고 약도 대목). */
(function () {
  'use strict';
  function pad(n) { return ('0' + n).slice(-2); }
  /* 이동류 번호(위 = 북) — [들어오는 쪽, 직진 S|좌회전 L, 말] */
  var MV = { 1: ['E', 'L', '동→남 좌'], 2: ['W', 'S', '서→동 직'], 3: ['S', 'L', '남→서 좌'], 4: ['N', 'S', '북→남 직'], 5: ['W', 'L', '서→북 좌'], 6: ['E', 'S', '동→서 직'], 7: ['N', 'L', '북→동 좌'], 8: ['S', 'S', '남→북 직'] };
  /* 계획값 고르기 — 지도(map2d.js tgis*)와 같은 셈 */
  var PLAN = null, KSCD = null, SPDAY = null;
  function getJson(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  function planData() {
    if (PLAN) return Promise.resolve();
    return Promise.all([getJson('data/sig-tgis-plan.json'), getJson('data/sig-special.json'), getJson('data/sig-ksc-seocho.json')]).then(function (a) {
      if (a[0].schema !== 'tg-sig-tgis/2' || a[2].schema !== 'tg-sig-ksc/2') throw new Error('schema');
      SPDAY = a[1].days || {}; KSCD = a[2]; PLAN = a[0];
    });
  }
  /* 교차로 목록 — 교통과 현시도가 있는 곳은 그것을 먼저(같은 번호의 T-GIS 판독은 뺀다) */
  function sites() {
    var k = (KSCD.items || []).map(function (x) { return { x: x, ksc: 1, no: String(x.no), id: 'k' + x.no }; });
    var has = {}; k.forEach(function (a) { has[a.no] = 1; });
    return k.concat((PLAN.items || []).filter(function (x) { return !has[String(x.no)]; }).map(function (x) { return { x: x, ksc: 0, no: String(x.no), id: 't' + x.c }; }));
  }
  /* 교통과 현시도 — 요일 갈래 1 월~목 · 2 금 · 3 토 · 4 일·특수일 */
  function kscType(dt) { var w = dt.getDay(); return SPDAY[ymd(dt)] || w === 0 ? '4' : w === 6 ? '3' : w === 5 ? '2' : '1'; }
  function kscPhases(x, dt, t) {
    var ty = kscType(dt), cur = null, prev = false;
    ((x.tod || {})[ty] || []).forEach(function (r) { if (r[0] <= t) cur = r; });
    if (!cur) { ty = kscType(new Date(dt.getTime() - 864e5)); var L = (x.tod || {})[ty] || []; cur = L[L.length - 1] || null; prev = true; }
    if (!cur) return { why: '이 시각의 계획 줄이 없습니다.' };
    var q = x.pat[String(cur[2])];
    if (!q || q.c !== cur[1]) return { why: '이 시각의 현시값을 읽지 못했습니다.' };
    var list = [];
    (x.ph || []).forEach(function (h, i) {
      var a = q.a[i] || 0, b = q.b[i] || 0; if (!a && !b) return;
      list.push({ mv: (h.mv || []).filter(function (m) { return MV[m]; }), ped: [], sec: a === b ? String(a) : a + '·' + b, tx: String(h.t || '') });
    });
    var tw = (x.tw || []).filter(function (w) { return (w.tod || []).indexOf(ty) >= 0 && t >= w.from && t < w.to; });
    var nm = { 1: '월~목', 2: '금', 3: '토', 4: '일·특수일' }[ty];
    var warn = tw.map(function (w) { var m = MV[w.m]; return '시차제 시간대(' + hm(w.from) + '~' + hm(w.to) + ') — ' + (m ? m[2] + (m[1] === 'S' ? '진' : '회전') : '일부 방향') + '은 표의 현시보다 먼저 적색이 됩니다'; });
    Object.keys(x.warn || {}).forEach(function (k) { warn.push(plain(x.warn[k])); });
    (x.pnote || []).forEach(function (n) { warn.push('출력물 참고: ' + plain(n)); });
    return { list: list, warn: warn, line: nm + ' 계획 ' + hm(cur[0]) + '부터' + (prev ? '(전날부터 이어짐)' : '') + ' · 패턴 ' + cur[2] + ' · 주기 ' + cur[1] + '초(초는 황색 포함)' };
  }
  function plain(t) { return String(t).replace(/\s*\([^()]*소유자[^()]*\)/g, ''); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hm(t) { return t.slice(0, 2) + ':' + t.slice(2); }
  function planFor(x, dt) {
    var a = SPDAY[ymd(dt)] ? (x.plans || []).filter(function (p) { return p.hol; })[0] : null;
    return a || (x.plans || []).filter(function (p) { return p.wd.indexOf(dt.getDay()) >= 0; })[0] || null;
  }
  function planNow(x, dt, t) {
    var pl = planFor(x, dt), cur = null, prev = 0;
    if (pl) pl.rows.forEach(function (r) { if (r[0] <= t) cur = r; });
    if (!cur) { var p2 = planFor(x, new Date(dt.getTime() - 864e5)); if (p2 && p2.rows.length) { pl = p2; cur = p2.rows[p2.rows.length - 1]; prev = 1; } }
    return cur ? { pl: pl, row: cur, prev: prev } : null;
  }
  function inWin(w, t) { return w[0] <= w[1] ? t >= w[0] && t < w[1] : t >= w[0] || t < w[1]; }
  function special(x, dt, t) {
    var L = x.sp || [];
    for (var i = 0; i < L.length; i++) {
      var w = L[i], over = w.from > w.to, d = dt;
      if (over) { if (t < w.to) d = new Date(dt.getTime() - 864e5); else if (t < w.from) continue; }
      else if (t < w.from || t >= w.to) continue;
      if (w.md && w.md !== pad(d.getMonth() + 1) + pad(d.getDate())) continue;
      var h = !!SPDAY[ymd(d)], s = h && w.wd.indexOf(7) >= 0;
      if (!s && w.wd.indexOf(d.getDay()) < 0) continue;
      if (!s && w.wd.length < 7 && h) continue;
      return w;
    }
    return null;
  }
  function altWin(x, N, t) {
    var W = x.alt && x.alt.win[String(N.pl.k)]; if (!W) return null;
    var L = typeof W[0] === 'string' ? [W] : W;
    return L.filter(function (w) { return w[0] < w[1] ? !N.prev && t >= w[0] && t < w[1] : N.prev ? t < w[1] : t >= w[0] || t < w[1]; })[0] || null;
  }
  function split(g, q) {
    var cut = g.cut || [], nc = g.g[0].length - cut.reduce(function (t, c) { return t + (Array.isArray(c[1]) ? 2 : 1); }, 0), v = [q.a, q.b], sp = [];
    var sum = function (a) { return a.reduce(function (t, z) { return t + z; }, 0); };
    for (var i = 0; i < 2; i++) {
      if (!v[i] || v[i].slice(nc).some(Boolean)) return null;
      sp[i] = []; for (var k = 0; k < nc; k++) sp[i].push(v[i][k] || 0);
      if (sum(sp[i]) !== q.c) return null;
      var org = sp[i].slice();
      for (var j = cut.length - 1; j >= 0; j--) {
        var at = cut[j][0], d = cut[j][1], w = sp[i][at], pc;
        if (typeof d === 'number') { if (w && w <= d) return null; pc = w ? [d, w - d] : [0, 0]; }
        else if (Array.isArray(d)) { if (w && w <= d[0] + d[1]) return null; pc = w ? [d[0], d[1], w - d[0] - d[1]] : [0, 0, 0]; }
        else if (d.t != null) { if (w && w <= d.t) return null; pc = w ? [w - d.t, d.t] : [0, 0]; }
        else { var fr = d.c - org[(at + nc - 1) % nc]; if (w && w <= fr) return null; pc = !w ? [0, 0] : fr > 0 ? [fr, w - fr] : [0, w]; }
        sp[i].splice.apply(sp[i], [at, 1].concat(pc));
      }
    }
    return sp;
  }
  /* 지도 교차로 카드가 같이 적는 주의 — 약도에도 빠뜨리지 않는다 */
  function planWarn(x, N, t, mv, fx, sp9) {
    var a = [];
    if (x.nowhy) a.push(plain(x.nowhy));
    if (mv && mv.act) a.push('감응·건너뛰기 운영 표기 — 실제 현시 길이·차례가 다를 수 있습니다');
    if (x.ped) a.push('보행자 작동 신호기 표기가 있습니다');
    if (x.sicha && !sp9) a.push('시차 운영 표기가 있습니다(시차 값은 읽지 않았습니다)');
    var W = N.prev && x.alt && x.alt.win[String(N.pl.k)];
    if (W && (typeof W[0] === 'string' ? [W] : W).some(function (w) { return w[0] < w[1] && t >= w[0] && t < w[1]; })) a.push('전날부터 이어진 시각이라 시차 운영 시간대인지 확정하지 못했습니다');
    if (fx) a.push('출력물의 계획 주기와 패턴 주기가 달라 패턴 값으로 옮겼습니다' + (fx[1] ? '(' + plain(fx[1]) + ')' : ''));
    if (x.blink) a.push('점멸 운영 표기가 있는 교차로입니다(적용 시간은 지도 교차로 카드에서 확인)');
    if (x.td && x.td[1] >= 10 && x.td[0] < 0.8 * x.td[1]) a.push('서울시 실시간(T-Data) 주기와 다른 시간대가 있는 교차로입니다(' + x.td[0] + '/' + x.td[1] + ' 일치)');
    a.push('판독: ' + (x.how === 'hand' ? '두 번 손 판독 일치' : x.how === 'check' ? '손 판독 한 번 · 글자 인식과 대조' : '글자 인식 여러 번 일치(손 대조 전)'));
    return a;
  }
  /* 한 교차로·한 시각 → {list, line, warn} 또는 {why} */
  function planPhases(x, dt, t) {
    var N = planNow(x, dt, t); if (!N) return { why: '이 시각의 계획 줄이 없습니다.' };
    var fx = x.mmfix && x.mmfix[N.row.join('/')];
    if (fx) N = { pl: N.pl, row: [N.row[0], fx[0], N.row[2]], prev: N.prev };
    var b = x.blink;
    if (b && (b.all || !(b.wins || []).length || b.wins.some(function (w) { return inWin(w, t); }))) return { why: '점멸 운영 표기가 있는 시간(또는 시간을 확정할 수 없음)이라 계획값을 보이지 않습니다.' };
    var sp9 = special(x, dt, t), q, c, head, mv = x.mv;
    if (sp9) { q = sp9; c = sp9.c; head = N.pl.label + ' ' + hm(sp9.from) + '부터 특수 시간대'; }
    else {
      var P9 = x.pat[String(N.row[2])];
      if (P9 && P9.c !== N.row[1]) return { why: '출력물 안에서 계획 주기와 패턴 주기가 서로 달라 현시값을 보이지 않습니다.' };
      var w9 = altWin(x, N, t), al = !!(w9 && x.alt.pat[String(N.row[2])]);
      q = al ? x.alt.pat[String(N.row[2])] : P9; c = N.row[1];
      head = N.pl.label + ' ' + hm(N.row[0]) + '부터' + (N.prev ? '(전날부터 이어짐)' : '') + (al ? ' · ' + x.alt.name + ' 시간대' : '') + ' · 패턴 ' + N.row[2];
      if (al) mv = x.alt.mv || null;
    }
    if (!q || q.c !== c) return { why: '이 시각의 현시값을 읽지 못했습니다(주기 ' + c + '초).' };
    var list = [], note = '';
    var sp = mv ? split(mv, q) : null;
    if (sp) {
      sp[0].forEach(function (w, k) {
        var wb = sp[1][k]; if (!w && !wb) return;
        var mm = [];
        [0, 1].forEach(function (r) { if (!sp[r][k]) return; mv.g[r][k].forEach(function (m) { if (MV[m] && mm.indexOf(m) < 0) mm.push(m); }); });
        list.push({ mv: mm, ped: [], sec: w === wb ? String(w) : w + '·' + wb });
      });
    } else {
      note = ' · 방향별 이동류는 읽지 못해 초만 옮겼습니다';
      (q.a || []).forEach(function (w, k) { var wb = (q.b || [])[k] || 0; if (w || wb) list.push({ mv: [], ped: [], sec: w === wb ? String(w) : w + '·' + wb }); });
    }
    return { list: list, warn: planWarn(x, N, t, mv, fx, sp9), line: head + ' · 주기 ' + c + '초(초는 황색 포함)' + note };
  }
  window.TGPlan = { MV: MV, load: planData, sites: sites, ksc: kscPhases, plan: planPhases, ymd: ymd,
    /* 한 곳·한 시각(when = YYYY-MM-DDTHH:MM) → {list, line, warn} 또는 {why} */
    at: function (a, when) { var dt = new Date(when.slice(0, 10) + 'T00:00:00'), t = when.slice(11, 13) + when.slice(14, 16); return a.ksc ? kscPhases(a.x, dt, t) : planPhases(a.x, dt, t); } };
})();
