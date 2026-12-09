/* 🚓 사고 약도 — 도로·노면표시·금지표지·현시만 깔고 사고 대상을 올리는 화면.
   지도(map2d.js)와 따로 도는 한 쪽이다. 통신은 같은 사이트의 자료 파일뿐이고,
   그린 것은 이 탭(sessionStorage 'tg_yakdo_tmp')과 사용자가 내려받는 파일에만 남는다.
   크기는 보통 크기(설계값)이며 실측 도면이 아니다. */
(function () {
  'use strict';
  var LON0 = 127.01, LAT0 = 37.49, KX = 88800, KY = 111000;
  var PI = Math.PI, TAU = Math.PI * 2, D2R = Math.PI / 180;
  var DPR = Math.min(3, window.devicePixelRatio || 1);
  var SMIN = 1.5, SMAX = 240, TMPKEY = 'tg_yakdo_tmp';
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');

  function P(lon, lat) { return [(lon - LON0) * KX, -(lat - LAT0) * KY]; }
  function LL(q) { return [LAT0 - q[1] / KY, LON0 + q[0] / KX]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function pad(n) { return ('0' + n).slice(-2); }

  /* 대상 — [키, 이름, 길이 m, 너비 m] 보통 크기(설계값) */
  var KIND = [
    ['ped', '보행자', 0.5, 0.6], ['down', '쓰러진 사람', 1.7, 0.7], ['bike', '자전거', 1.8, 0.6], ['pm', '킥보드(PM)', 1.2, 0.55],
    ['moto', '이륜차', 2.1, 0.8], ['car', '승용차', 4.8, 1.85], ['van', '승합차', 5.2, 1.95], ['bus', '버스', 11.0, 2.5],
    ['truck', '화물차(1톤)', 5.1, 1.75], ['truck2', '대형 화물차', 9.5, 2.5], ['trailer', '트레일러', 16.0, 2.5], ['dump', '덤프트럭', 8.0, 2.5],
    ['mixer', '레미콘', 8.6, 2.5], ['excav', '굴착기', 7.0, 2.6], ['fork', '지게차', 3.8, 1.4], ['crane', '기중기', 11.0, 2.75]
  ];
  var KM = {}; KIND.forEach(function (k) { KM[k[0]] = { nm: k[1], L: k[2], W: k[3] }; });
  var SMALL = { ped: 15, down: 24, bike: 24, pm: 20, moto: 26 };
  var NCOL = ['#2563eb', '#15803d', '#7e22ce', '#c2410c', '#0e7490', '#be185d', '#4d7c0f', '#334155'];

  /* 신호등 */
  var SIG = [['r', '적색', 'R'], ['y', '황색', 'Y'], ['g', '녹색', 'G'], ['l', '녹색 화살표(좌)', 'A'], ['gl', '녹색 + 좌회전', 'AG'], ['rl', '적색 + 좌회전', 'RA'], ['fy', '황색 점멸', 'Y'], ['fr', '적색 점멸', 'R'], ['off', '꺼짐', ''], ['u', '모름', '']];
  var PSIG = [['r', '보행 적색'], ['g', '보행 녹색'], ['fg', '보행 녹색 점멸'], ['u', '보행 신호 모름']];
  /* 표지 — 번호는 도로교통법 시행규칙 별표6 규제표지(지도 자료와 같은 번호) · 번호 없는 것은 글 팻말 */
  var BAN = { '201': '통행', '202': '차', '203': '화물', '204': '승합', '205': '이륜', '205-2': 'PM', '206': '차·이륜', '206-2': '이륜·PM', '207': '경운', '210': '자전거', '217': '앞지르기', '230': '보행', '231': '위험물' };
  var SIGNS = [['212', '직진 금지'], ['213', '우회전 금지'], ['214', '좌회전 금지'], ['216', '유턴 금지'], ['211', '진입 금지'], ['218', '정차·주차 금지'], ['219', '주차 금지'], ['217', '앞지르기 금지'], ['230', '보행자 통행 금지'], ['205', '이륜차 통행 금지'], ['205-2', 'PM 통행 금지'], ['210', '자전거 통행 금지'], ['203', '화물차 통행 금지'], ['204', '승합차 통행 금지'], ['v30', '제한 30'], ['v50', '제한 50'], ['v60', '제한 60'], ['stop', '일시정지'], ['yield', '양보'], ['child', '어린이 보호구역']];
  var SIGNNM = {}; SIGNS.forEach(function (s) { SIGNNM[s[0]] = s[1]; });

  /* 이동류 번호(위 = 북) — [들어오는 쪽, 직진 S|좌회전 L, 말] */
  var MV = window.TGPlan.MV;
  var PEDS = { N: '북쪽 건널목', S: '남쪽 건널목', E: '동쪽 건널목', W: '서쪽 건널목' };

  var DEF_LY = { arrow: 1, text: 1, ban: 1, zone: 1, park: 1, guide: 1 };
  var DEF_TPL = { type: 'cross', ang: 0, n1: 3, n2: 2, w: 3.25, cw: 1 };

  function blank(center) {
    var now = new Date();
    return {
      app: 'tg-yakdo', v: 1,
      c: center,
      info: { when: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()), place: '', note: '', by: '', harm: '', act: '' },
      base: { mode: 'tgis', tpl: JSON.parse(JSON.stringify(DEF_TPL)), ly: JSON.parse(JSON.stringify(DEF_LY)) },
      objs: [],
      phase: { list: [], at: -1, ref: null },
      view: { cx: 0, cz: 0, s: 0, rot: 0 },
      nid: 1
    };
  }

  var DOC = null, SEL = null, PLACE = null, HIST = [], SHEET = '';
  var V = { cx: 0, cz: 0, s: 8, rot: 0, w: 300, h: 400, dpr: DPR, ox: 0, oy: 0, u: 1 };

  /* ---------- 좌표 ---------- */
  function T(v, q) {
    var dx = (q[0] - v.cx) * v.s, dz = (q[1] - v.cz) * v.s, c = Math.cos(v.rot), n = Math.sin(v.rot);
    return [v.ox + v.w / 2 + dx * c - dz * n, v.oy + v.h / 2 + dx * n + dz * c];
  }
  function U(v, x, y) {
    var dx = x - v.ox - v.w / 2, dy = y - v.oy - v.h / 2, c = Math.cos(v.rot), n = Math.sin(v.rot);
    return [v.cx + (dx * c + dy * n) / v.s, v.cz + (-dx * n + dy * c) / v.s];
  }
  function worldT(g, v) {
    var c = Math.cos(v.rot), n = Math.sin(v.rot), s = v.s;
    g.setTransform(v.dpr * s * c, v.dpr * s * n, -v.dpr * s * n, v.dpr * s * c, v.dpr * (v.ox + v.w / 2 - s * (c * v.cx - n * v.cz)), v.dpr * (v.oy + v.h / 2 - s * (n * v.cx + c * v.cz)));
  }
  function screenT(g, v) { g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); }
  /* 지금 화면에 보이는 세계 범위(돌려 있어도 넉넉히) */
  function bounds(v) {
    var r = Math.hypot(v.w, v.h) / 2 / v.s + 5;
    return [v.cx - r, v.cz - r, v.cx + r, v.cz + r];
  }

  /* ---------- 도로 바탕 ---------- */
  var IDX = null, IDXP = null, CELLS = {}, BASE = null, BASEKEY = '', AIDX = null, HITPICK = null;
  function origin() { return P(DOC.c[1], DOC.c[0]); }

  function loadIndex() {
    if (IDXP) return IDXP;
    IDXP = fetch('data/tgis-lane/index.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      if (j.schema !== 'tg-tgis-lane/1') throw new Error('schema ' + j.schema);
      IDX = j;
      return fetch('data/lane-approx/index.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (a) { AIDX = a && a.schema === 'tg-lane-approx/1' ? a : null; return j; }, function () { return j; });
    }).catch(function (e) { IDXP = null; throw e; });
    return IDXP;
  }
  function cellNames(b, X) {
    var o = origin(), c = IDX.cell, out = [];
    X = X || IDX;
    for (var i = Math.floor((o[0] + b[0]) / c); i <= Math.floor((o[0] + b[2]) / c); i++) {
      for (var j = Math.floor((o[1] + b[1]) / c); j <= Math.floor((o[1] + b[3]) / c); j++) if (X.cells[i + '_' + j]) out.push(i + '_' + j);
    }
    return out.length > 16 ? out.slice(0, 16) : out;
  }
  function needCells() {
    if (!DOC || DOC.base.mode !== 'tgis') return;
    if (!IDX) { loadIndex().then(function () { needCells(); draw(); }).catch(function () { hint('도로 자료를 받지 못했습니다. 「🛣 도로」에서 틀 도로를 쓸 수 있습니다.'); }); return; }
    var b = bounds(V), near = [-220, -220, 220, 220];
    var names = cellNames(near).concat(cellNames(b));
    names.forEach(function (n) {
      if (CELLS[n]) return;
      CELLS[n] = { wait: 1 };
      fetch('data/tgis-lane/' + n + '.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { CELLS[n] = { j: j }; BASEKEY = ''; draw(); }).catch(function () { delete CELLS[n]; });
    });
    if (AIDX) cellNames(near, AIDX).concat(cellNames(b, AIDX)).forEach(function (n) {
      var key = 'a' + n;
      if (CELLS[key]) return;
      CELLS[key] = { wait: 1 };
      fetch('data/lane-approx/' + n + '.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { CELLS[key] = { j: j }; BASEKEY = ''; draw(); }).catch(function () { delete CELLS[key]; });
    });
  }
  function covered() {
    if (!IDX) return true;
    return cellNames([-60, -60, 60, 60]).length > 0 || !!(AIDX && cellNames([-60, -60, 60, 60], AIDX).length);
  }

  function emptyBase() {
    return { lines: { m: [], v: [], l: [], e: [], s: [], b: [], n: [], p: [], q: [], g: [], x: [], A: [], E: [] }, face: [], fill: [], cw: [], zones: [], arrows: [], texts: [], signs: [], tpl: false };
  }
  /* 횡단보도 테두리 → [시작, 끝, 폭] (긴 변 방향으로 굵은 점선 = 줄무늬) — 지도와 같은 셈 */
  function bar(Q) {
    if (Q.length < 3) return null;
    var best = 0, u = [1, 0], cx = 0, cz = 0, l0 = 0, l1 = 0, w0 = 0, w1 = 0;
    Q.forEach(function (a, i) { var b = Q[(i + 1) % Q.length], d = dist(a, b); if (d > best) { best = d; u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; } cx += a[0] / Q.length; cz += a[1] / Q.length; });
    Q.forEach(function (q) { var l = (q[0] - cx) * u[0] + (q[1] - cz) * u[1], w = -(q[0] - cx) * u[1] + (q[1] - cz) * u[0]; l0 = Math.min(l0, l); l1 = Math.max(l1, l); w0 = Math.min(w0, w); w1 = Math.max(w1, w); });
    var W = w1 - w0, mid = (w0 + w1) / 2;
    if (!(l1 - l0 > 1) || !(W > 0.8) || W > 14) return null;
    return [[cx + u[0] * l0 - u[1] * mid, cz + u[1] * l0 + u[0] * mid], [cx + u[0] * l1 - u[1] * mid, cz + u[1] * l1 + u[0] * mid], W];
  }
  function addCell(B, j) {
    var o = origin(), co = [j.o[0] - o[0], j.o[1] - o[1]], k = j.k || {};
    var pts = function (a) { var out = [], x = 0, z = 0; for (var i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; out.push([co[0] + x / 10, co[1] + z / 10]); } return out; };
    Object.keys(B.lines).forEach(function (t) { (k[t] || []).forEach(function (a) { B.lines[t].push(pts(a)); }); });
    (k.c || []).forEach(function (a) { var Q = pts(a); B.fill.push(Q); var br = bar(Q); if (br) B.cw.push(br); });
    ['z', 'w'].forEach(function (t) { (k[t] || []).forEach(function (a) { B.zones.push([t, pts(a)]); }); });
    (k.a || []).forEach(function (a) { B.arrows.push([co[0] + a[0] / 10, co[1] + a[1] / 10, a[2], a[3]]); });
    (k.t || []).forEach(function (a) { B.texts.push([co[0] + a[0] / 10, co[1] + a[1] / 10, a[2], a[3]]); });
    (k.r || []).forEach(function (a) { B.signs.push([co[0] + a[0] / 10, co[1] + a[1] / 10, a[2]]); });
  }

  /* 틀 도로 — 자료가 없는 자리용. 가운데가 교차점, 우측통행 */
  function tplBase(t) {
    var B = emptyBase(); B.tpl = true;
    var w = clamp(+t.w || 3.25, 2.5, 4), n1 = clamp(t.n1 | 0 || 1, 1, 6), n2 = clamp(t.n2 | 0 || 1, 1, 6);
    var h1 = n1 * w + 0.5, h2 = n2 * w + 0.5, far = 80;
    var base = (+t.ang || 0) * D2R;
    /* 팔 = [바깥 방향 각, 차로 수, 반폭, 맞은편 길 반폭] · 각 0 = 동, 90° = 남 */
    var arms = [];
    if (t.type === 'straight') arms = [[-PI / 2, n1, h1, 0], [PI / 2, n1, h1, 0]];
    else if (t.type === 'tee') arms = [[-PI / 2, n1, h1, h2], [PI / 2, n1, h1, h2], [0, n2, h2, h1]];
    else arms = [[-PI / 2, n1, h1, h2], [PI / 2, n1, h1, h2], [0, n2, h2, h1], [PI, n2, h2, h1]];
    arms.forEach(function (A) {
      var th = A[0] + base, u = [Math.cos(th), Math.sin(th)], rg = [-u[1], u[0]];
      var n = A[1], hw = A[2], cross = A[3];
      var at = function (f, r) { return [u[0] * f + rg[0] * r, u[1] * f + rg[1] * r]; };
      var line = function (key, f0, f1, r) { B.lines[key].push([at(f0, r), at(f1, r)]); };
      B.face.push([at(0, -hw), at(far, -hw), at(far, hw), at(0, hw)]);
      var edge = cross || 0;
      var cwOn = t.cw && cross > 0, stop = cross > 0 ? edge + (cwOn ? 6.5 : 1.5) : 0;
      line('e', edge, far, -hw); line('e', edge, far, hw);
      line('m', stop, far, 0.15); line('m', stop, far, -0.15);
      for (var i = 1; i < n; i++) {
        line('l', stop, far, i * w + 0.15); line('l', stop, far, -(i * w + 0.15));
      }
      if (cross > 0) {
        /* 들어오는 차(-u)의 오른쪽 = -rg 쪽 */
        B.lines.s.push([at(stop, -0.15), at(stop, -hw)]);
        if (cwOn) {
          var a = at(edge + 3, -hw + 0.3), b = at(edge + 3, hw - 0.3);
          B.cw.push([a, b, 4]);
        }
      }
    });
    if (t.type !== 'straight') {
      var u0 = [Math.cos(base), Math.sin(base)], v0 = [-u0[1], u0[0]];
      var q = function (a, b) { return [u0[0] * a + v0[0] * b, u0[1] * a + v0[1] * b]; };
      B.face.push([q(-h1, -h2), q(h1, -h2), q(h1, h2), q(-h1, h2)]);
      if (t.type === 'tee') B.lines.e.push([q(-h1, -h2), q(-h1, h2)]);
    }
    return B;
  }

  function base() {
    if (DOC.base.mode === 'tpl') {
      var k = 'tpl' + JSON.stringify(DOC.base.tpl);
      if (BASEKEY !== k) { BASE = tplBase(DOC.base.tpl); BASEKEY = k; paths(BASE); }
      return BASE;
    }
    if (BASEKEY !== 'tgis') {
      BASE = emptyBase();
      Object.keys(CELLS).forEach(function (n) { if (CELLS[n].j) addCell(BASE, CELLS[n].j); });
      BASEKEY = 'tgis'; paths(BASE);
    }
    return BASE;
  }
  function path(list, close) {
    var A = new Path2D();
    list.forEach(function (Q) { Q.forEach(function (q, i) { if (i) A.lineTo(q[0], q[1]); else A.moveTo(q[0], q[1]); }); if (close) A.closePath(); });
    return A;
  }
  function paths(B) {
    B.P = {};
    Object.keys(B.lines).forEach(function (t) { B.P[t] = path(B.lines[t]); });
    B.P.face = path(B.face, 1); B.P.fill = path(B.fill, 1);
  }

  function drawBase(g, v) {
    var B = base(), ly = DOC.base.ly, s = v.s, u = v.u;
    var w = function (m, px) { return Math.max(m, px * u / s); };
    worldT(g, v); g.setLineDash([]); g.lineJoin = 'round'; g.lineCap = 'round';
    var FACE = '#e3e6eb';
    if (B.tpl) { g.fillStyle = FACE; B.face.forEach(function (Q) { g.fill(path([Q], 1)); }); }
    else {
      g.strokeStyle = FACE; g.lineWidth = 4.8;
      ['e', 'l', 'm', 'b', 'n', 'v', 's', 'A', 'E'].forEach(function (t) { g.stroke(B.P[t]); });
      g.fillStyle = FACE; g.fill(B.P.fill);
    }
    var stroke = function (t, col, m, px, dash) { g.strokeStyle = col; g.lineWidth = w(m, px); g.setLineDash(dash || []); g.stroke(B.P[t]); g.setLineDash([]); };
    if (ly.zone) {
      B.zones.forEach(function (Z) {
        var Q = Z[1], A = path([Q], 1), x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        Q.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); });
        var col = Z[0] === 'z' ? '#d97706' : '#6b7280';
        g.save(); g.clip(A); g.strokeStyle = col; g.lineWidth = w(0.25, 0.7); g.beginPath();
        var span = (x1 - x0) + (z1 - z0);
        for (var t = 0; t <= span; t += 1.6) { g.moveTo(x0 + t, z0); g.lineTo(x0 + t - (z1 - z0), z1); }
        g.stroke(); g.restore(); g.strokeStyle = col; g.lineWidth = w(0.18, 0.8); g.stroke(A);
      });
    }
    if (ly.park) { stroke('q', '#ca8a04', 0.13, 0.7); stroke('p', '#ca8a04', 0.13, 0.7, [1.6, 1.2]); stroke('x', '#ca8a04', 0.13, 0.7); }
    if (ly.guide) stroke('g', '#db2777', 0.15, 0.7, [1.2, 1.2]);
    stroke('e', '#374151', 0.15, 0.9); stroke('n', '#374151', 0.15, 0.9);
    stroke('l', '#6b7280', 0.14, 0.8, [3, 4]);
    stroke('m', '#d97706', 0.16, 1); stroke('v', '#d97706', 0.16, 1, [2, 2]);
    stroke('b', '#1d4ed8', 0.18, 1);
    stroke('E', '#7c3aed', 0.15, 0.9); stroke('A', '#7c3aed', 0.14, 0.8, [3, 4]);
    g.lineCap = 'butt';
    stroke('s', '#111827', 0.45, 1.6);
    g.strokeStyle = '#8b93a1'; g.setLineDash([0.5, 0.5]);
    B.cw.forEach(function (c) { g.lineWidth = c[2]; g.beginPath(); g.moveTo(c[0][0], c[0][1]); g.lineTo(c[1][0], c[1][1]); g.stroke(); });
    g.setLineDash([]); g.lineCap = 'round';
    var bb = bounds(v), seen = function (a) { return a[0] > bb[0] && a[0] < bb[2] && a[1] > bb[1] && a[1] < bb[3]; };
    if (ly.arrow && s > 2.5) { g.strokeStyle = '#1f2937'; g.lineWidth = w(0.2, 1); B.arrows.forEach(function (a) { if (seen(a)) laneArrow(g, a); }); }
    screenT(g, v);
    if (ly.text && s > 3.5) {
      var fs = clamp(s * 1.3, 7 * u, s * 1.8);
      g.font = '800 ' + fs.toFixed(1) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#4b5563';
      B.texts.forEach(function (a) { if (!seen(a)) return; var q = T(v, a); g.save(); g.translate(q[0], q[1]); g.rotate((90 - a[2]) * D2R + v.rot); g.fillText(a[3], 0, 0, s * 2.8); g.restore(); });
    }
    if (ly.ban && s > 2) {
      var R = clamp(s * 0.8, 7 * u, 15 * u);
      B.signs.forEach(function (a) { if (!seen(a)) return; var q = T(v, a); drawSign(g, q[0], q[1], a[2], R); });
    }
  }
  /* 노면 화살표(세계 좌표) — ang 동 0°·반시계 · S 직진 L 좌 R 우 U 유턴 */
  function laneArrow(g, a) {
    var th = a[2] * D2R, fx = Math.cos(th), fz = -Math.sin(th), rx = -fz, rz = fx, un = 1.7, k = a[3];
    var pt = function (f, r) { return [a[0] + fx * f * un + rx * r * un, a[1] + fz * f * un + rz * r * un]; };
    var seg = function (f0, r0, f1, r1) { var p0 = pt(f0, r0), p1 = pt(f1, r1); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); };
    g.beginPath(); seg(-1.1, 0, k.indexOf('S') >= 0 ? 1.1 : 0.2, 0);
    if (k.indexOf('S') >= 0) { seg(1.1, 0, 0.55, -0.35); seg(1.1, 0, 0.55, 0.35); }
    if (k.indexOf('L') >= 0) { seg(0.2, 0, 0.2, -0.65); seg(0.2, -0.65, -0.12, -0.33); seg(0.2, -0.65, 0.52, -0.33); }
    if (k.indexOf('R') >= 0) { seg(0.2, 0, 0.2, 0.65); seg(0.2, 0.65, -0.12, 0.33); seg(0.2, 0.65, 0.52, 0.33); }
    if (k.indexOf('U') >= 0) { seg(0.2, 0, -0.05, -0.5); seg(-0.05, -0.5, -0.7, -0.5); seg(-0.7, -0.5, -0.42, -0.78); seg(-0.7, -0.5, -0.42, -0.22); }
    g.stroke();
  }

  /* 금지·제한 표지(화면 좌표 · 똑바로) */
  function drawSign(g, x, y, k, R) {
    g.save(); g.setLineDash([]); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round'; g.lineJoin = 'round';
    if (k === 'stop' || k === 'yield' || k === 'child') {
      var t = k === 'stop' ? '일시정지' : k === 'yield' ? '양보' : '보호구역', fs = R * 0.95;
      g.font = '800 ' + fs.toFixed(1) + 'px system-ui, sans-serif';
      var tw = g.measureText(t).width + R * 0.7;
      g.fillStyle = k === 'child' ? '#fde047' : '#ffffff'; g.strokeStyle = k === 'child' ? '#a16207' : '#dc2626'; g.lineWidth = Math.max(1.4, R * 0.2);
      g.fillRect(x - tw / 2, y - R * 0.8, tw, R * 1.6); g.strokeRect(x - tw / 2, y - R * 0.8, tw, R * 1.6);
      g.fillStyle = '#111827'; g.fillText(t, x, y + fs * 0.05); g.restore(); return;
    }
    var blue = k === '218' || k === '219', lw = Math.max(1.2, R * 0.24), r = R - lw / 2;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = k === '211' ? '#dc2626' : blue ? '#1d4ed8' : '#ffffff'; g.fill(); g.lineWidth = lw; g.strokeStyle = k === '211' ? '#ffffff' : '#dc2626'; g.stroke();
    if (k === '211') { g.fillStyle = '#ffffff'; g.fillRect(x - R * 0.62, y - R * 0.17, R * 1.24, R * 0.34); g.restore(); return; }
    var slash = function () { g.strokeStyle = '#dc2626'; g.lineWidth = lw * 0.9; g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.stroke(); };
    if (/^v\d+$/.test(k)) { g.fillStyle = '#111827'; g.font = '800 ' + (R * 1.05).toFixed(1) + 'px system-ui, sans-serif'; g.fillText(k.slice(1), x, y + R * 0.06); g.restore(); return; }
    if (blue) { slash(); if (k === '218') { g.beginPath(); g.moveTo(x + r * 0.7, y - r * 0.7); g.lineTo(x - r * 0.7, y + r * 0.7); g.stroke(); } g.restore(); return; }
    var a = r * 0.62; g.strokeStyle = '#111827'; g.lineWidth = Math.max(1, R * 0.2);
    if (k === '212' || k === '213' || k === '214') {
      var d = k === '213' ? 1 : k === '214' ? -1 : 0; g.beginPath(); g.moveTo(x, y + a);
      if (!d) { g.lineTo(x, y - a); g.moveTo(x - a * 0.45, y - a * 0.5); g.lineTo(x, y - a); g.lineTo(x + a * 0.45, y - a * 0.5); }
      else { g.lineTo(x, y - a * 0.15); g.lineTo(x + d * a, y - a * 0.15); g.moveTo(x + d * a * 0.55, y - a * 0.6); g.lineTo(x + d * a, y - a * 0.15); g.lineTo(x + d * a * 0.55, y + a * 0.3); }
      g.stroke(); slash(); g.restore(); return;
    }
    if (k === '216') { g.beginPath(); g.moveTo(x + a * 0.45, y + a); g.lineTo(x + a * 0.45, y - a * 0.2); g.arc(x, y - a * 0.2, a * 0.45, 0, PI, true); g.lineTo(x - a * 0.45, y + a * 0.4); g.moveTo(x - a * 0.85, y + a * 0.05); g.lineTo(x - a * 0.45, y + a * 0.5); g.lineTo(x - a * 0.05, y + a * 0.05); g.stroke(); slash(); g.restore(); return; }
    var tx = BAN[k] || k, f2 = r * (tx.length > 3 ? 0.6 : tx.length > 2 ? 0.72 : 0.92);
    g.font = '800 ' + f2.toFixed(1) + 'px system-ui, sans-serif'; g.fillStyle = '#111827'; g.fillText(tx, x, y + f2 * 0.05); slash(); g.restore();
  }

  /* ---------- 대상 그림(지역 좌표: x 앞 · y 오른쪽 · 미터) ---------- */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function box(g, x, y, w, h, r, fill) { rr(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); g.stroke(); }
  function ln(g, x0, y0, x1, y1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function dot(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); g.stroke(); }
  function poly(g, Q, fill) { g.beginPath(); Q.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } g.stroke(); }

  function shape(g, k, L, W, col, lw) {
    var F = '#ffffff', G = '#cbd5e1', h = L / 2, w = W / 2;
    g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round';
    var chevron = function () { poly(g, [[h + L * 0.02, -w * 0.45], [h + Math.min(0.7, L * 0.2), 0], [h + L * 0.02, w * 0.45]], col); };
    if (k === 'ped') {
      g.beginPath(); g.ellipse(0, 0, L * 0.34, w, 0, 0, TAU); g.fillStyle = F; g.fill(); g.stroke();
      dot(g, 0, 0, L * 0.3, col); poly(g, [[L * 0.45, -w * 0.3], [L * 0.85, 0], [L * 0.45, w * 0.3]], col); return;
    }
    if (k === 'down') {
      dot(g, h - 0.18, 0, 0.18, col); g.lineWidth = Math.max(lw * 2, 0.14); ln(g, h - 0.36, 0, -0.15, 0); ln(g, h - 0.5, 0, 0.1, -w); ln(g, h - 0.5, 0, 0.1, w * 0.8); ln(g, -0.15, 0, -h, -w * 0.65); ln(g, -0.15, 0, -h, w * 0.7); return;
    }
    if (k === 'bike' || k === 'pm' || k === 'moto') {
      var wr = k === 'pm' ? L * 0.12 : L * 0.18, wt = k === 'moto' ? W * 0.26 : W * 0.14;
      box(g, h - wr * 2, -wt / 2, wr * 2, wt, wt / 2, '#475569'); box(g, -h, -wt / 2, wr * 2, wt, wt / 2, '#475569');
      if (k === 'moto') { g.beginPath(); g.ellipse(-L * 0.02, 0, L * 0.3, W * 0.26, 0, 0, TAU); g.fillStyle = F; g.fill(); g.stroke(); }
      else if (k === 'pm') box(g, -h + wr, -W * 0.14, L - wr * 2.4, W * 0.28, W * 0.1, F);
      else ln(g, -h + wr, 0, h - wr, 0);
      var hx = k === 'pm' ? h - wr * 1.3 : L * 0.2; ln(g, hx, -w, hx, w);
      g.beginPath(); g.ellipse(k === 'pm' ? -L * 0.05 : -L * 0.1, 0, L * 0.09, W * 0.34, 0, 0, TAU); g.fillStyle = F; g.fill(); g.stroke();
      dot(g, k === 'pm' ? -L * 0.02 : -L * 0.06, 0, Math.min(W * 0.2, 0.15), col); chevron(); return;
    }
    if (k === 'car') {
      box(g, -h, -w, L, W, 0.5, F);
      poly(g, [[L * 0.2, -w * 0.82], [L * 0.06, -w * 0.72], [L * 0.06, w * 0.72], [L * 0.2, w * 0.82]], G);
      poly(g, [[-L * 0.3, -w * 0.76], [-L * 0.21, -w * 0.7], [-L * 0.21, w * 0.7], [-L * 0.3, w * 0.76]], G);
      ln(g, L * 0.06, -w * 0.72, -L * 0.21, -w * 0.7); ln(g, L * 0.06, w * 0.72, -L * 0.21, w * 0.7);
    } else if (k === 'van') {
      box(g, -h, -w, L, W, 0.35, F);
      poly(g, [[L * 0.4, -w * 0.84], [L * 0.28, -w * 0.78], [L * 0.28, w * 0.78], [L * 0.4, w * 0.84]], G);
      ln(g, L * 0.28, -w * 0.78, -L * 0.45, -w * 0.78); ln(g, L * 0.28, w * 0.78, -L * 0.45, w * 0.78); ln(g, -L * 0.45, -w * 0.78, -L * 0.45, w * 0.78); ln(g, -L * 0.05, -w * 0.78, -L * 0.05, w * 0.78);
    } else if (k === 'bus') {
      box(g, -h, -w, L, W, 0.3, F);
      box(g, h - 0.75, -w + 0.15, 0.55, W - 0.3, 0.12, G);
      for (var i = 0; i < 6; i++) { var x = -h + 0.5 + i * (L - 1.9) / 6; box(g, x, -w + 0.06, (L - 1.9) / 6 - 0.2, 0.26, 0.05, G); box(g, x, w - 0.32, (L - 1.9) / 6 - 0.2, 0.26, 0.05, G); }
      box(g, -L * 0.22, -w * 0.45, L * 0.28, W * 0.45, 0.2, F);
    } else if (k === 'truck' || k === 'truck2' || k === 'dump' || k === 'mixer' || k === 'crane') {
      var cab = k === 'truck' ? 1.7 : 2.3;
      box(g, -h, -w, L - cab - 0.18, W, 0.1, F);
      box(g, h - cab, -w, cab, W, 0.35, F); box(g, h - 0.62, -w + 0.16, 0.38, W - 0.32, 0.1, G);
      var bl = L - cab - 0.18;
      if (k === 'truck') box(g, -h + 0.14, -w + 0.14, bl - 0.28, W - 0.28, 0.05, '#f1f5f9');
      if (k === 'truck2') { for (var j = 1; j < 4; j++) ln(g, -h + bl * j / 4, -w, -h + bl * j / 4, w); }
      if (k === 'dump') { poly(g, [[-h + 0.18, -w + 0.18], [-h + bl - 0.18, -w + 0.32], [-h + bl - 0.18, w - 0.32], [-h + 0.18, w - 0.18]], '#e2e8f0'); ln(g, -h + 0.18, -w + 0.18, -h + bl - 0.18, w - 0.32); ln(g, -h + 0.18, w - 0.18, -h + bl - 0.18, -w + 0.32); }
      if (k === 'mixer') { g.beginPath(); g.ellipse(-h + bl / 2, 0, bl * 0.46, w * 0.92, 0, 0, TAU); g.fillStyle = '#e2e8f0'; g.fill(); g.stroke(); ln(g, -h + bl * 0.3, -w * 0.8, -h + bl * 0.45, w * 0.86); ln(g, -h + bl * 0.55, -w * 0.88, -h + bl * 0.7, w * 0.78); }
      if (k === 'crane') { box(g, -h + 0.5, -w * 0.62, 2, W * 0.62, 0.2, '#e2e8f0'); box(g, -h + 1.6, -0.28, L - 1.9, 0.56, 0.08, '#fde68a'); for (var m = -h + 2.6; m < h - 0.6; m += 1.1) ln(g, m, -0.28, m + 0.55, 0.28); }
    } else if (k === 'trailer') {
      var tc = 2.3, tl = L - tc - 1.1;
      box(g, h - tc, -w, tc, W, 0.35, F); box(g, h - 0.62, -w + 0.16, 0.38, W - 0.32, 0.1, G);
      box(g, h - tc - 1.5, -w * 0.4, 1.5, W * 0.4, 0.05, '#e2e8f0');
      box(g, -h, -w, tl, W, 0.1, F); for (var n = 1; n < 5; n++) ln(g, -h + tl * n / 5, -w, -h + tl * n / 5, w);
    } else if (k === 'excav') {
      box(g, -h, -w, L * 0.58, W * 0.24, 0.25, '#94a3b8'); box(g, -h, w - W * 0.24, L * 0.58, W * 0.24, 0.25, '#94a3b8');
      box(g, -h + 0.35, -w * 0.62, L * 0.46, W * 0.62, 0.45, F); box(g, -h + 1.9, -w * 0.52, 1.2, W * 0.24, 0.1, G);
      box(g, -h + 1.9, -0.1, L - 2.9, 0.42, 0.1, '#fde68a'); box(g, h - 1.05, -0.45, 1.05, 1.1, 0.2, '#e2e8f0');
    } else if (k === 'fork') {
      var bd = L * 0.64;
      box(g, -h, -w, bd, W, 0.35, F); ln(g, -h + bd, -w, -h + bd, w); box(g, -h + bd * 0.3, -w * 0.55, bd * 0.45, W * 0.55, 0.1, G);
      box(g, -h + bd, -w * 0.62, L - bd, 0.17, 0.03, '#475569'); box(g, -h + bd, w * 0.62 - 0.17, L - bd, 0.17, 0.03, '#475569');
    } else box(g, -h, -w, L, W, 0.2, F);
    chevron();
  }

  /* 작은 대상은 보이게 크게 그린다(배율) */
  function grow(v, o) { var min = SMALL[o.k]; return min ? Math.max(1, min * v.u / (o.L * v.s)) : 1; }

  function drawVeh(g, v, o) {
    var f = grow(v, o), col = NCOL[((o.n || 1) - 1) % NCOL.length];
    g.save(); worldT(g, v); g.translate(o.x, o.z); g.rotate(o.a); g.scale(f, f);
    if (o.ghost) { g.globalAlpha = 0.45; g.setLineDash([0.35 / f, 0.25 / f]); }
    shape(g, o.k, o.L, o.W, col, Math.max(0.08, 1.5 * v.u / v.s) / f);
    if (o.hit) drawHit(g, v, o, f);
    g.restore(); screenT(g, v);
    var q = T(v, [o.x, o.z]), half = Math.max(o.L, o.W) * f * v.s / 2, br = 9.5 * v.u, tag = o.unk ? '불상' : '#' + (o.n || '');
    /* v7 실무 약도처럼 차 몸 안에 「#1」(불상 차량은 「불상」) — 차가 작게 보일 때만 예전 동그라미 */
    if (Math.min(o.L, o.W) * f * v.s >= 15 * v.u && Math.max(o.L, o.W) * f * v.s >= 30 * v.u) {
      var fs9 = Math.min(13 * v.u, Math.min(o.L, o.W) * f * v.s * 0.62);
      g.save(); g.globalAlpha = o.ghost ? 0.7 : 1; g.font = '800 ' + fs9.toFixed(1) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      var tw9 = g.measureText(tag).width + 5 * v.u; g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, q[0] - tw9 / 2, q[1] - fs9 * 0.7, tw9, fs9 * 1.4, 3 * v.u); g.fill();
      g.fillStyle = o.unk ? '#111827' : col; g.fillText(tag, q[0], q[1] + 0.5 * v.u); g.restore();
      if (o.memo) label(g, v, q[0], q[1] + Math.max(br + 4 * v.u, o.W * f * v.s / 2 + 11 * v.u), o.memo, col);
      return;
    }
    var bx = q[0], by = q[1];
    if (half < 26 * v.u) { bx = q[0] + half * 0.6 + br; by = q[1] - half * 0.6 - br * 0.5; }
    g.save(); g.globalAlpha = o.ghost ? 0.6 : 1; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fillStyle = o.ghost ? '#ffffff' : col; g.fill(); g.lineWidth = 1.5 * v.u; g.strokeStyle = o.ghost ? col : '#ffffff'; g.stroke();
    g.fillStyle = o.ghost ? col : '#ffffff'; g.font = '800 ' + (11.5 * v.u) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + ((o.unk ? 8.5 : 11.5) * v.u) + 'px system-ui, sans-serif'; g.fillText(o.unk ? '불상' : String(o.n || ''), bx, by + 0.5 * v.u);
    g.restore();
    if (o.memo) label(g, v, q[0], q[1] + Math.max(br + 4 * v.u, o.W * f * v.s / 2 + 11 * v.u), o.memo, col);
  }
  /* v6 최초 접촉 부위(소유자 2026-12-08 「차로 변경 중 사고는 걸쳐 있는 부분 최초 접촉면을 잘 표현」) — 차 몸체 기준 자리(o.hit = 앞 +x · 오른쪽 +y · m)라 차를 옮기고 돌려도 따라간다 */
  function hitSnap(o, lx, ly) {
    var hl = o.L / 2, hw = o.W / 2, x = clamp(lx, -hl, hl), y = clamp(ly, -hw, hw);
    var d = [hl - x, x + hl, hw - y, y + hw], m = Math.min.apply(null, d);
    if (m === d[0]) x = hl; else if (m === d[1]) x = -hl; else if (m === d[2]) y = hw; else y = -hw;
    return { x: +x.toFixed(2), y: +y.toFixed(2) };
  }
  function hitName(o) {
    var h = o.hit, hl = o.L / 2, hw = o.W / 2, fr = Math.abs(h.x - hl) < 0.01, bk = Math.abs(h.x + hl) < 0.01;
    if (o.k === 'ped' || o.k === 'down') return fr ? '앞쪽' : bk ? '뒤쪽' : h.y > 0 ? '오른쪽' : '왼쪽';
    var cn = 0.35;
    if (fr || bk) {
      var s1 = h.y < -hw + cn ? '왼쪽 모서리' : h.y > hw - cn ? '오른쪽 모서리' : h.y < -hw / 3 ? '왼쪽' : h.y > hw / 3 ? '오른쪽' : '가운데';
      return (fr ? '앞 범퍼 ' : '뒤 범퍼 ') + s1;
    }
    var s2 = h.x > hl - cn ? '앞 모서리' : h.x < -hl + cn ? '뒤 모서리' : h.x > hl / 3 ? '앞쪽' : h.x < -hl / 3 ? '뒤쪽' : '가운데';
    return (h.y > 0 ? '오른쪽 옆면 ' : '왼쪽 옆면 ') + s2;
  }
  function drawHit(g, v, o, f) {
    var h = o.hit, hl = o.L / 2, hw = o.W / 2, side = Math.abs(Math.abs(h.y) - hw) < 0.01 && Math.abs(Math.abs(h.x) - hl) > 0.01;
    var r = Math.min(side ? o.L : o.W, Math.max(0.5, (side ? o.L : o.W) * 0.18)) / 2, px = 1 / (v.s * f);
    g.save(); g.setLineDash([]); g.lineCap = 'round'; g.strokeStyle = '#dc2626'; g.lineWidth = Math.max(0.22, 5 * v.u * px);
    g.beginPath();
    if (side) { g.moveTo(clamp(h.x - r, -hl, hl), h.y); g.lineTo(clamp(h.x + r, -hl, hl), h.y); }
    else { g.moveTo(h.x, clamp(h.y - r, -hw, hw)); g.lineTo(h.x, clamp(h.y + r, -hw, hw)); }
    g.stroke();
    var nx = side ? 0 : (h.x > 0 ? 1 : -1), ny = side ? (h.y > 0 ? 1 : -1) : 0, R = Math.max(0.35, 9 * v.u * px), cx = h.x + nx * R, cy = h.y + ny * R;
    g.fillStyle = '#dc2626'; g.beginPath();
    for (var i = 0; i < 16; i++) { var t = i * PI / 8, rr2 = i % 2 ? R * 0.45 : R; g.lineTo(cx + Math.cos(t) * rr2, cy + Math.sin(t) * rr2); }
    g.closePath(); g.fill(); g.restore();
  }
  function label(g, v, x, y, text, col, size) {
    var fs = (size || 11.5) * v.u;
    g.save(); g.setLineDash([]); g.font = '700 ' + fs + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var tw = g.measureText(text).width + 8 * v.u;
    g.fillStyle = 'rgba(255,255,255,.9)'; rr(g, x - tw / 2, y - fs * 0.75, tw, fs * 1.5, 4 * v.u); g.fill();
    g.fillStyle = col || '#111827'; g.fillText(text, x, y + 0.5 * v.u); g.restore();
  }
  function seeded(id) { var s = (id * 9301 + 49297) % 233280; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function arrowHead(g, a, b, size) {
    var th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - size * Math.cos(th - 0.45), b[1] - size * Math.sin(th - 0.45)); g.lineTo(b[0] - size * Math.cos(th + 0.45), b[1] - size * Math.sin(th + 0.45)); g.closePath(); g.fill();
  }
  function lengthOf(pts) { var s = 0; for (var i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
  /* 거리 글 — 직접 적은 실측값이 있으면 그 값, 없으면 약도에서 잰 어림 */
  function lenText(o) { return o.val ? o.val + 'm' : '약 ' + lengthOf(o.pts).toFixed(1) + 'm'; }

  function drawMark(g, v, o) {
    var u = v.u, s = v.s;
    if (o.t === 'path') {
      var Q = o.pts.map(function (p) { return T(v, p); });
      g.save(); g.strokeStyle = '#dc2626'; g.fillStyle = '#dc2626'; g.lineWidth = 2.2 * u; g.setLineDash([9 * u, 5 * u]); g.lineJoin = 'round';
      g.beginPath(); Q.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); g.setLineDash([]);
      if (Q.length > 1) arrowHead(g, Q[Q.length - 2], Q[Q.length - 1], 13 * u);
      g.restore();
      if (o.memo && Q.length > 1) { var i = Math.floor((Q.length - 1) / 2); label(g, v, (Q[i][0] + Q[i + 1][0]) / 2, (Q[i][1] + Q[i + 1][1]) / 2, o.memo); }
      return;
    }
    if (o.t === 'skid') {
      worldT(g, v); g.save(); g.strokeStyle = '#111827'; g.lineWidth = Math.max(0.2, 1.6 * u / s); g.lineCap = 'butt';
      for (var k = 1; k < o.pts.length; k++) {
        var a = o.pts[k - 1], b = o.pts[k], d = dist(a, b) || 1, nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d, off = (o.gap == null ? 1.5 : o.gap) / 2;
        (off ? [-off, off] : [0]).forEach(function (e) { ln(g, a[0] + nx * e, a[1] + nz * e, b[0] + nx * e, b[1] + nz * e); });
      }
      g.restore(); screenT(g, v);
      var m = T(v, [(o.pts[0][0] + o.pts[o.pts.length - 1][0]) / 2, (o.pts[0][1] + o.pts[o.pts.length - 1][1]) / 2]);
      label(g, v, m[0], m[1], (o.memo || '노면 흔적') + ' ' + lenText(o));
      return;
    }
    if (o.t === 'dim') {
      var A = T(v, o.pts[0]), B = T(v, o.pts[1]);
      g.save(); g.strokeStyle = '#b91c1c'; g.fillStyle = '#b91c1c'; g.lineWidth = 1.4 * u;
      ln(g, A[0], A[1], B[0], B[1]); arrowHead(g, A, B, 9 * u); arrowHead(g, B, A, 9 * u);
      var th = Math.atan2(B[1] - A[1], B[0] - A[0]) + PI / 2, tx = Math.cos(th) * 7 * u, ty = Math.sin(th) * 7 * u;
      ln(g, A[0] - tx, A[1] - ty, A[0] + tx, A[1] + ty); ln(g, B[0] - tx, B[1] - ty, B[0] + tx, B[1] + ty);
      g.restore(); label(g, v, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (o.memo ? o.memo + ' ' : '') + lenText(o), '#b91c1c');
      return;
    }
    if (o.t === 'note') {
      /* v7 설명 상자(실무 약도의 노란 글 상자 + 끌어온 선) — pts[0] 가리키는 자리 · pts[1] 상자 */
      var A9 = T(v, o.pts[0]), B9 = T(v, o.pts[1]), lines = wrapLines(g, o.memo || '설명', 13 * u, 190 * u).slice(0, 5), lh = 17 * u, bw = 0;
      g.save(); g.font = '700 ' + (13 * u) + 'px system-ui, sans-serif'; lines.forEach(function (t) { bw = Math.max(bw, g.measureText(t).width); }); bw += 14 * u;
      var bh = lines.length * lh + 10 * u, bx9 = B9[0] - bw / 2, by9 = B9[1] - bh / 2, ex = clamp(A9[0], bx9, bx9 + bw), ey = clamp(A9[1], by9, by9 + bh);
      g.strokeStyle = '#374151'; g.lineWidth = 1.2 * u; ln(g, A9[0], A9[1], ex, ey); g.fillStyle = '#374151'; g.beginPath(); g.arc(A9[0], A9[1], 2.6 * u, 0, TAU); g.fill();
      g.fillStyle = '#fef9c3'; g.fillRect(bx9, by9, bw, bh); g.strokeStyle = '#6b7280'; g.strokeRect(bx9, by9, bw, bh);
      g.fillStyle = '#111827'; g.textAlign = 'left'; g.textBaseline = 'middle'; lines.forEach(function (t, i) { g.fillText(t, bx9 + 7 * u, by9 + 5 * u + lh * (i + 0.5)); }); g.restore();
      return;
    }
    var q = T(v, [o.x, o.z]);
    if (o.t === 'place') {
      /* v7 건물·장소 이름표(실무 약도의 아파트·성당 + 이름·주소 상자) — 글은 「이름 / 주소」로 두 줄 */
      var pl = String(o.memo || '건물·장소').split('/').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 3), pw = 0, ph = 16 * u;
      g.save(); g.fillStyle = '#e5e7eb'; g.strokeStyle = '#4b5563'; g.lineWidth = 1.2 * u;
      g.fillRect(q[0] - 9 * u, q[1] - 24 * u, 18 * u, 22 * u); g.strokeRect(q[0] - 9 * u, q[1] - 24 * u, 18 * u, 22 * u);
      g.fillStyle = '#4b5563'; for (var r9 = 0; r9 < 3; r9++) for (var c9 = 0; c9 < 2; c9++) g.fillRect(q[0] - 6 * u + c9 * 7 * u, q[1] - 21 * u + r9 * 6 * u, 4 * u, 3.5 * u);
      g.font = '700 ' + (12 * u) + 'px system-ui, sans-serif'; pl.forEach(function (t) { pw = Math.max(pw, g.measureText(t).width); }); pw += 12 * u;
      var py = q[1] + 2 * u; g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(q[0] - pw / 2, py, pw, pl.length * ph + 6 * u); g.strokeStyle = '#374151'; g.strokeRect(q[0] - pw / 2, py, pw, pl.length * ph + 6 * u);
      g.fillStyle = '#111827'; g.textAlign = 'center'; g.textBaseline = 'middle'; pl.forEach(function (t, i) { g.fillText(t, q[0], py + 3 * u + ph * (i + 0.5)); }); g.restore();
      return;
    }
    if (o.t === 'dir') {
      /* v7 방면 표시(실무 약도의 「과천방면」 + 굵은 화살표) — 화살표는 돌리고 글은 똑바로 */
      var a9 = o.a != null ? o.a + v.rot : PI / 2, cx = Math.cos(a9), cy = Math.sin(a9), L9 = 16 * u;
      g.save(); g.fillStyle = '#4b5563'; g.beginPath();
      var P9 = function (f, r) { return [q[0] + cx * f * L9 - cy * r * L9, q[1] + cy * f * L9 + cx * r * L9]; };
      [[1, 0], [-0.2, -0.9], [0.1, 0], [-0.2, 0.9]].forEach(function (k, i) { var pp = P9(k[0], k[1]); if (i) g.lineTo(pp[0], pp[1]); else g.moveTo(pp[0], pp[1]); });
      g.closePath(); g.fill(); g.restore();
      label(g, v, q[0] - cx * 22 * u, q[1] - cy * 22 * u, o.memo || '○○방면', '#111827', 13);
      return;
    }
    if (o.t === 'debris') {
      var rnd = seeded(o.id), R = Math.max(o.r * s, 12 * u);
      g.save(); g.fillStyle = '#334155'; g.strokeStyle = '#334155'; g.setLineDash([3 * u, 4 * u]); g.lineWidth = u; g.beginPath(); g.arc(q[0], q[1], R, 0, TAU); g.stroke(); g.setLineDash([]);
      for (var n = 0; n < 16; n++) { var an = rnd() * TAU, ra = Math.sqrt(rnd()) * R * 0.85, x = q[0] + Math.cos(an) * ra, y = q[1] + Math.sin(an) * ra, z = (2.5 + rnd() * 3) * u, t = rnd() * TAU; g.beginPath(); g.moveTo(x + Math.cos(t) * z, y + Math.sin(t) * z); g.lineTo(x + Math.cos(t + 2.2) * z, y + Math.sin(t + 2.2) * z); g.lineTo(x + Math.cos(t + 4) * z * 0.7, y + Math.sin(t + 4) * z * 0.7); g.closePath(); g.fill(); }
      g.restore(); label(g, v, q[0], q[1] + R + 9 * u, o.memo || '파편'); return;
    }
    if (o.t === 'liquid') {
      var r2 = seeded(o.id), R2 = Math.max(o.r * s, 11 * u), blood = o.kind === 'blood';
      g.save(); g.beginPath();
      for (var i2 = 0; i2 <= 14; i2++) { var an2 = i2 / 14 * TAU, rad = R2 * (0.65 + (i2 % 14 === 0 ? 0.2 : r2() * 0.45)), x2 = q[0] + Math.cos(an2) * rad, y2 = q[1] + Math.sin(an2) * rad * 0.8; if (i2) g.lineTo(x2, y2); else g.moveTo(x2, y2); }
      g.closePath(); g.fillStyle = blood ? 'rgba(185,28,28,.4)' : 'rgba(30,64,175,.35)'; g.fill(); g.strokeStyle = blood ? '#991b1b' : '#1e3a8a'; g.lineWidth = u; g.stroke(); g.restore();
      label(g, v, q[0], q[1] + R2 + 8 * u, o.memo || (blood ? '혈흔' : '액체 흔적(오일·냉각수)')); return;
    }
    if (o.t === 'imp') {
      var R3 = 15 * u;
      g.save(); g.beginPath();
      for (var j = 0; j < 16; j++) { var an3 = j / 16 * TAU, rr3 = j % 2 ? R3 * 0.52 : R3, x3 = q[0] + Math.cos(an3) * rr3, y3 = q[1] + Math.sin(an3) * rr3; if (j) g.lineTo(x3, y3); else g.moveTo(x3, y3); }
      g.closePath(); g.fillStyle = 'rgba(250,204,21,.92)'; g.fill(); g.strokeStyle = '#b91c1c'; g.lineWidth = 1.6 * u; g.stroke();
      g.lineWidth = 3 * u; g.lineCap = 'round'; ln(g, q[0] - 5.5 * u, q[1] - 5.5 * u, q[0] + 5.5 * u, q[1] + 5.5 * u); ln(g, q[0] + 5.5 * u, q[1] - 5.5 * u, q[0] - 5.5 * u, q[1] + 5.5 * u);
      g.restore(); label(g, v, q[0], q[1] + R3 + 9 * u, '충격' + o.n + (o.memo ? ' ' + o.memo : ''), '#b91c1c'); return;
    }
    if (o.t === 'ref') {
      g.save(); g.strokeStyle = '#111827'; g.fillStyle = '#ffffff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(q[0], q[1], 7 * u, 0, TAU); g.fill(); g.stroke(); ln(g, q[0] - 11 * u, q[1], q[0] + 11 * u, q[1]); ln(g, q[0], q[1] - 11 * u, q[0], q[1] + 11 * u); g.restore();
      label(g, v, q[0], q[1] + 19 * u, '기준점 ' + String.fromCharCode(64 + o.n) + (o.memo ? ' ' + o.memo : '')); return;
    }
    if (ROTX[o.t] && o.a != null) { g.save(); g.translate(q[0], q[1]); g.rotate(o.a + v.rot); drawMk(g, v, o, [0, 0], u); g.restore(); return; }
    drawMk(g, v, o, q, u);
  }
  /* 글·표지·신호등 — o.a(세계 각도)가 있으면 그 각도로 돌려 그린다 · 없으면 예전처럼 화면에 똑바로(옛 약도 그대로) */
  function drawMk(g, v, o, q, u) {
    if (o.t === 'text') { label(g, v, q[0], q[1], o.memo || '글', '#111827', 13); return; }
    if (o.t === 'sign') { drawSign(g, q[0], q[1], o.k, 12 * u); if (o.memo) label(g, v, q[0], q[1] + 22 * u, o.memo); return; }
    if (o.t === 'sig') { drawLamp(g, q[0], q[1], o.st, u); label(g, v, q[0], q[1] + 18 * u, (o.memo ? o.memo + ' ' : '') + nameOf(SIG, o.st)); return; }
    if (o.t === 'psig') { drawPed(g, q[0], q[1], o.st, u); label(g, v, q[0], q[1] + 24 * u, (o.memo ? o.memo + ' ' : '') + nameOf(PSIG, o.st)); }
  }
  function wrapLines(g, t, fs, max) {
    g.save(); g.font = '700 ' + fs + 'px system-ui, sans-serif'; var out = [], cur = '';
    String(t).split('').forEach(function (ch) { if (ch === '\n') { out.push(cur); cur = ''; return; } if (g.measureText(cur + ch).width > max && cur) { out.push(cur); cur = ch.trim() ? ch : ''; } else cur += ch; });
    if (cur) out.push(cur); g.restore(); return out.length ? out : [''];
  }
  function nameOf(list, k) { var f = list.filter(function (a) { return a[0] === k; })[0]; return f ? f[1] : k; }
  function drawLamp(g, x, y, st, u) {
    var lit = (SIG.filter(function (a) { return a[0] === st; })[0] || SIG[9])[2];
    g.save(); g.fillStyle = '#111827'; rr(g, x - 24 * u, y - 8 * u, 48 * u, 16 * u, 6 * u); g.fill();
    ['R', 'Y', 'A', 'G'].forEach(function (c, i) {
      var cx = x - 17.4 * u + i * 11.6 * u, on = lit.indexOf(c) >= 0, col = c === 'R' ? '#ef4444' : c === 'Y' ? '#facc15' : '#22c55e';
      g.beginPath(); g.arc(cx, y, 4.8 * u, 0, TAU); g.fillStyle = on ? col : '#374151'; g.fill();
      if (c === 'A') { g.strokeStyle = on ? '#052e16' : '#9ca3af'; g.lineWidth = 1.3 * u; ln(g, cx + 3 * u, y, cx - 3 * u, y); ln(g, cx - 3 * u, y, cx - 0.5 * u, y - 2.5 * u); ln(g, cx - 3 * u, y, cx - 0.5 * u, y + 2.5 * u); }
      if (on && (st === 'fy' || st === 'fr')) { g.strokeStyle = col; g.lineWidth = u; g.setLineDash([2 * u, 2 * u]); g.beginPath(); g.arc(cx, y, 9.5 * u, 0, TAU); g.stroke(); g.setLineDash([]); }
    });
    if (st === 'u') { g.fillStyle = '#ffffff'; g.font = '800 ' + 12 * u + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y + 0.5 * u); }
    g.restore();
  }
  function drawPed(g, x, y, st, u) {
    g.save(); g.fillStyle = '#111827'; rr(g, x - 9 * u, y - 15 * u, 18 * u, 30 * u, 4 * u); g.fill();
    [[-7, '#ef4444', st === 'r'], [7, '#22c55e', st === 'g' || st === 'fg']].forEach(function (a) {
      var cy = y + a[0] * u, col = a[2] ? a[1] : '#4b5563';
      g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.6 * u; g.lineCap = 'round';
      g.beginPath(); g.arc(x, cy - 4 * u, 1.7 * u, 0, TAU); g.fill(); ln(g, x, cy - 2 * u, x, cy + 1.5 * u);
      if (a[0] < 0) { ln(g, x, cy + 1.5 * u, x - 1.6 * u, cy + 5 * u); ln(g, x, cy + 1.5 * u, x + 1.6 * u, cy + 5 * u); ln(g, x - 3 * u, cy, x + 3 * u, cy); }
      else { ln(g, x, cy + 1.5 * u, x - 3.2 * u, cy + 4.5 * u); ln(g, x, cy + 1.5 * u, x + 2.8 * u, cy + 4.8 * u); ln(g, x - 3 * u, cy + 1 * u, x + 3 * u, cy - 1.5 * u); }
    });
    if (st === 'fg') { g.strokeStyle = '#22c55e'; g.lineWidth = u; g.setLineDash([2 * u, 2 * u]); g.beginPath(); g.arc(x, y + 7 * u, 10 * u, 0, TAU); g.stroke(); }
    if (st === 'u') { g.fillStyle = '#ffffff'; g.font = '800 ' + 14 * u + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y); }
    g.restore();
  }

  /* 겹침 차례: 흔적 → 대상 → 표지·신호 → 충격·치수·글 */
  var ORDER = { liquid: 0, skid: 1, debris: 2, path: 3, veh: 4, sign: 5, sig: 5, psig: 5, dir: 5, place: 5, ref: 6, dim: 7, imp: 8, text: 9, note: 9 };
  function ordered() { return DOC.objs.slice().sort(function (a, b) { return (a.t === 'veh' && a.ghost ? 3.5 : ORDER[a.t]) - (b.t === 'veh' && b.ghost ? 3.5 : ORDER[b.t]); }); }
  function drawObjs(g, v) { ordered().forEach(function (o) { screenT(g, v); if (o.t === 'veh') drawVeh(g, v, o); else drawMark(g, v, o); }); screenT(g, v); }

  /* 북쪽 표시 + 축척 */
  function drawCompass(g, v, x, y) {
    var u = v.u;
    g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 17 * u, 0, TAU); g.fillStyle = 'rgba(255,255,255,.92)'; g.fill(); g.strokeStyle = '#6b7280'; g.lineWidth = u; g.stroke();
    g.rotate(v.rot);
    g.beginPath(); g.moveTo(0, -13 * u); g.lineTo(5 * u, 2 * u); g.lineTo(-5 * u, 2 * u); g.closePath(); g.fillStyle = '#dc2626'; g.fill();
    g.fillStyle = '#111827'; g.font = '800 ' + 10 * u + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 9 * u);
    g.restore();
  }
  function drawScale(g, v, x, y) {
    var u = v.u, steps = [0.5, 1, 2, 5, 10, 20, 50, 100], m = steps[0];
    steps.forEach(function (st) { if (st * v.s <= 110 * u) m = st; });
    var w = m * v.s;
    g.save(); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x - 6 * u, y - 20 * u, Math.max(w, 70 * u) + 12 * u, 27 * u);
    g.strokeStyle = '#111827'; g.lineWidth = 2 * u; ln(g, x, y, x + w, y); ln(g, x, y - 5 * u, x, y + 2 * u); ln(g, x + w, y - 5 * u, x + w, y + 2 * u);
    g.fillStyle = '#111827'; g.font = '700 ' + 11 * u + 'px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(m + ' m (약도)', x, y - 6 * u);
    g.restore();
  }

  /* ---------- 화면 ---------- */
  var drawQ = false;
  function draw() { if (drawQ) return; drawQ = true; requestAnimationFrame(function () { drawQ = false; paint(); }); }
  function resize() {
    var r = cv.getBoundingClientRect(), w = Math.max(50, Math.round(r.width)), h = Math.max(50, Math.round(r.height));
    V.w = w; V.h = h;
    cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
    paint();
  }
  function paint() {
    if (!DOC) return;
    needCells();
    screenT(ctx, V); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, V.w, V.h);
    drawBase(ctx, V);
    drawObjs(ctx, V);
    drawSel(ctx, V);
    screenT(ctx, V);
    drawCompass(ctx, V, 28, V.h - 28);
    drawScale(ctx, V, 56, V.h - 14);
    if (approxSeen(V)) { ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; var t9 = APXT, w9 = ctx.measureText(t9).width; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(6, V.h - 68, w9 + 10, 18); ctx.fillStyle = '#6d28d9'; ctx.fillText(t9, 11, V.h - 53); }
  }
  /* v6 근사 차선(data/lane-approx · 소유자 2026-12-08 「올림픽대로·경부 서울 구간 차로 표시가 제대로 안 되어 있다」) — 실제 차선이 없는 고속·도시고속 본선만 · 보라색 · 화면과 출력에 「근사」를 밝힌다 */
  var APXT = '보라 선 = 근사 차선(노드링크 차로 수 × 3.5m · 실측 아님)';
  function approxSeen(v) {
    if (!BASE || BASE.tpl || !(BASE.lines.A.length + BASE.lines.E.length)) return false;
    var bb = bounds(v), hit = false;
    ['A', 'E'].forEach(function (t) { if (!hit) BASE.lines[t].forEach(function (Q) { if (!hit) Q.forEach(function (q) { if (q[0] > bb[0] && q[0] < bb[2] && q[1] > bb[1] && q[1] < bb[3]) hit = true; }); }); });
    return hit;
  }
  /* v4 현장 표현 자유롭게(소유자 2026-12-08 「차량·사람의 방향은 차로대로 항상 같을 수 없다 — 적당히 회전」) — 글·표지·신호등도 돌린다 · 놓을 때 자동 맞춤은 켬/끔(tg_yakdo_snap · 이 기기에만) · 차량·사람은 차로와 몇 도인지 글로 */
  var ROTX = { text: 1, sign: 1, sig: 1, psig: 1, dir: 1 }, SNAPK = 'tg_yakdo_snap';
  function snapOn() { try { return localStorage.getItem(SNAPK) !== '0'; } catch (e) { return true; } }
  function rotBtns(o) { var b = function (a, t) { return '<button data-a="' + a + '">' + t + '</button>'; }; return b('ccw', '⟲ 15°') + b('cw', '⟳ 15°') + (o.a != null ? b('flat', '↺ 가로로') : ''); }
  function angTxt(o) { var f = [Math.cos(o.a), Math.sin(o.a)], s9 = nearSeg([o.x, o.z], ['m', 'l', 'e', 'b', 'n', 'v', 'A', 'E'], 7);
    if (s9) { var d = s9.dir, g9 = Math.abs(Math.atan2(f[0] * d[1] - f[1] * d[0], f[0] * d[0] + f[1] * d[1])) / D2R; if (g9 > 90) g9 = 180 - g9; return '· 차로와 ' + Math.round(g9) + '°'; }
    return '· 북쪽 기준 ' + Math.round((Math.atan2(f[0], -f[1]) / D2R + 360) % 360) + '°'; }
  function handles(o) {
    if (!o) return [];
    if (o.pts) return o.pts.map(function (p, i) { return { i: i, q: T(V, p) }; });
    if (o.t === 'veh') { var f = grow(V, o), d = o.L * f / 2 + 30 / V.s; return [{ i: 'rot', q: T(V, [o.x + Math.cos(o.a) * d, o.z + Math.sin(o.a) * d]) }]; }
    if (ROTX[o.t]) { var a9 = o.a != null ? o.a : -V.rot, d9 = 38 / V.s; return [{ i: 'rot', q: T(V, [o.x + Math.cos(a9) * d9, o.z + Math.sin(a9) * d9]) }]; }
    return [];
  }
  function drawSel(g, v) {
    var o = obj(SEL);
    screenT(g, v);
    if (PLACE && PLACE.pts) {
      g.save(); g.fillStyle = '#2563eb'; g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath();
      PLACE.pts.forEach(function (p, i) { var q = T(v, p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke();
      PLACE.pts.forEach(function (p) { var q = T(v, p); g.beginPath(); g.arc(q[0], q[1], 5, 0, TAU); g.fill(); });
      g.restore();
    }
    if (!o) return;
    g.save(); g.strokeStyle = '#2563eb'; g.lineWidth = 2; g.setLineDash([5, 4]);
    if (o.t === 'veh') {
      var f = grow(v, o), q = T(v, [o.x, o.z]), w = o.L * f * v.s, h = o.W * f * v.s;
      g.translate(q[0], q[1]); g.rotate(o.a + v.rot); g.strokeRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10);
      g.beginPath(); g.moveTo(w / 2 + 5, 0); g.lineTo(w / 2 + 30, 0); g.stroke();
    } else if (!o.pts) { var p = T(v, [o.x, o.z]); g.beginPath(); g.arc(p[0], p[1], 24, 0, TAU); g.stroke(); }
    g.restore();
    handles(o).forEach(function (hd) {
      g.save(); g.beginPath(); g.arc(hd.q[0], hd.q[1], 10, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#2563eb'; g.stroke();
      if (hd.i === 'rot') { g.fillStyle = '#2563eb'; g.font = '800 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('↻', hd.q[0], hd.q[1] + 1); }
      g.restore();
    });
  }

  /* ---------- 고르기·찾기 ---------- */
  function obj(id) { return id == null ? null : DOC.objs.filter(function (o) { return o.id === id; })[0] || null; }
  function segDist(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l, 0, 1) : 0;
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  }
  function hit(x, y) {
    var list = ordered().reverse(), w = U(V, x, y);
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.t === 'veh') {
        var f = grow(V, o), dx = w[0] - o.x, dz = w[1] - o.z, c = Math.cos(o.a), n = Math.sin(o.a), tol = 9 / V.s;
        if (Math.abs(dx * c + dz * n) <= o.L * f / 2 + tol && Math.abs(-dx * n + dz * c) <= o.W * f / 2 + tol) return o;
      } else if (o.pts) {
        var Q = o.pts.map(function (p) { return T(V, p); });
        for (var j = 1; j < Q.length; j++) if (segDist([x, y], Q[j - 1], Q[j]) < 16) return o;
      } else {
        var q = T(V, [o.x, o.z]), r = o.t === 'debris' || o.t === 'liquid' ? Math.max(16, o.r * V.s) : o.t === 'text' || o.t === 'place' ? 30 : 22;
        if (Math.hypot(x - q[0], y - q[1]) < r) return o;
      }
    }
    return null;
  }

  /* ---------- 도로 방향 맞추기 ---------- */
  function nearSeg(p, keys, max) {
    var B = base(), best = null;
    keys.forEach(function (t) {
      (B.lines[t] || []).forEach(function (Q) {
        for (var i = 1; i < Q.length; i++) {
          var a = Q[i - 1], b = Q[i], L = dist(a, b);
          if (L < 0.8) continue;
          var d = segDist(p, a, b);
          if (d < (best ? best.dist : max)) best = { dist: d, dir: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t: t };
        }
      });
    });
    return best;
  }
  /* 점에서 옆으로 쏘아 같은 방향의 선까지 거리(오른쪽 +, 왼쪽 −) */
  function lateral(p, d) {
    var B = base(), nx = -d[1], nz = d[0], pos = null, neg = null;
    ['m', 'l', 'e', 'b', 'n', 'v', 'A', 'E'].forEach(function (t) {
      B.lines[t].forEach(function (Q) {
        for (var i = 1; i < Q.length; i++) {
          var a = Q[i - 1], b = Q[i], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
          if (L < 0.3 || Math.abs((ex * d[0] + ez * d[1]) / L) < 0.9) continue;
          var den = nx * ez - nz * ex;
          if (Math.abs(den) < 1e-6) continue;
          var tt = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den, s = ((a[0] - p[0]) * nz - (a[1] - p[1]) * nx) / den;
          if (s < -0.05 || s > 1.05 || Math.abs(tt) > 6) continue;
          if (tt >= 0 && (pos == null || tt < pos)) pos = tt;
          if (tt < 0 && (neg == null || tt > neg)) neg = tt;
        }
      });
    });
    return [neg, pos];
  }
  /* 진행 방향 부호: ① 같은 차로의 노면 화살표 ② 중앙선이 왼쪽(우측통행) ③ 지금 방향에 가까운 쪽 */
  function senseOf(p, d, now) {
    var B = base(), best = null;
    B.arrows.forEach(function (a) {
      if (a[3].indexOf('S') < 0) return;
      var dx = a[0] - p[0], dz = a[1] - p[1], along = Math.abs(dx * d[0] + dz * d[1]), side = Math.abs(-dx * d[1] + dz * d[0]);
      if (along > 45 || side > 1.7) return;
      var f = [Math.cos(a[2] * D2R), -Math.sin(a[2] * D2R)], dp = f[0] * d[0] + f[1] * d[1];
      if (Math.abs(dp) < 0.85) return;
      var sc = along + side * 10;
      if (!best || sc < best.sc) best = { sc: sc, s: dp > 0 ? 1 : -1 };
    });
    if (best) return { s: best.s, how: '노면 화살표' };
    var cl = null;
    B.lines.m.forEach(function (Q) {
      for (var i = 1; i < Q.length; i++) {
        var a = Q[i - 1], b = Q[i], L = dist(a, b);
        if (L < 0.8 || Math.abs(((b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]) / L) < 0.9) continue;
        var t = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L), 0, 1), c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        var dd = dist(p, c), side = -(c[0] - p[0]) * d[1] + (c[1] - p[1]) * d[0];
        if (dd < 22 && Math.abs(side) > 0.35 && (!cl || dd < cl.d)) cl = { d: dd, s: side < 0 ? 1 : -1 };
      }
    });
    if (cl) return { s: cl.s, how: '중앙선(우측통행)' };
    return { s: Math.cos(now) * d[0] + Math.sin(now) * d[1] >= 0 ? 1 : -1, how: '' };
  }
  function snap(o, keepPos) {   /* keepPos = 놓을 때 — 방향만 맞추고 자리는 누른 그대로(차로 걸침·인도) · 🧲 단추는 차로 가운데로도 */
    var p = [o.x, o.z];
    if (o.k === 'ped' || o.k === 'down') {
      var best = null;
      base().cw.forEach(function (c) { var d = segDist(p, c[0], c[1]); if (d < c[2] / 2 + 1.5 && (!best || d < best.d)) best = { d: d, c: c }; });
      if (!best) return '';
      var th = Math.atan2(best.c[1][1] - best.c[0][1], best.c[1][0] - best.c[0][0]);
      o.a = Math.cos(o.a - th) >= 0 ? th : th + PI;
      return '횡단보도 방향에 맞췄습니다 — 반대면 ↔';
    }
    var s = nearSeg(p, ['m', 'l', 'e', 'b', 'n', 'v', 'A', 'E'], 7);
    if (!s) return '가까운 차선이 없어 방향을 맞추지 못했습니다';
    var d = s.dir, sn = senseOf(p, d, o.a), f = [d[0] * sn.s, d[1] * sn.s];
    o.a = Math.atan2(f[1], f[0]);
    var lat = lateral(p, d);
    if (lat[0] != null && lat[1] != null) {
      var wd = lat[1] - lat[0];
      if (!keepPos && wd > 2.2 && wd < 5.2) { var mid = (lat[0] + lat[1]) / 2; o.x += -d[1] * mid; o.z += d[0] * mid; }
    }
    return sn.how ? '차로 방향에 맞췄습니다(' + sn.how + ' 기준) — 반대면 ↔' : '차선 방향에 맞췄습니다 — 진행 방향은 ↔ 로 확인';
  }
  function standUp() {
    var s = nearSeg([V.cx, V.cz], ['m', 'l', 'e', 'b', 'n', 's', 'A', 'E'], 40);
    if (!s) { hint('가까운 도로선이 없습니다', 2000); return; }
    var d = s.t === 's' ? [-s.dir[1], s.dir[0]] : s.dir;
    var a = -PI / 2 - Math.atan2(d[1], d[0]), b = a + PI;
    var diff = function (x) { var y = (x - V.rot) % TAU; if (y > PI) y -= TAU; if (y < -PI) y += TAU; return Math.abs(y); };
    V.rot = diff(a) <= diff(b) ? a : b;
    commitView(); draw();
  }

  /* ---------- 저장·되돌리기 ---------- */
  function mark() { HIST.push(JSON.stringify({ o: DOC.objs, p: DOC.phase, n: DOC.nid })); if (HIST.length > 60) HIST.shift(); $('bUndo').disabled = false; }
  function undo() {
    var s = HIST.pop(); if (!s) return;
    var j = JSON.parse(s); DOC.objs = j.o; DOC.phase = j.p; DOC.nid = j.n;
    if (!obj(SEL)) SEL = null;
    $('bUndo').disabled = !HIST.length; save(); selbar(); if (SHEET === 'phase') sheetPhase(); draw();
  }
  var saveT = null;
  function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 300); }
  function saveNow() { if (!DOC) return; DOC.view = { cx: V.cx, cz: V.cz, s: V.s, rot: V.rot }; try { sessionStorage.setItem(TMPKEY, JSON.stringify(DOC)); } catch (e) {} }
  function commitView() { save(); }

  var hintT = null;
  function hint(t, ms) { clearTimeout(hintT); $('hint').textContent = t || ''; if (t && ms) hintT = setTimeout(function () { $('hint').textContent = PLACE ? PLACE.msg : ''; }, ms); }

  /* ---------- 놓기 ---------- */
  function nextNo(t) { var m = 0; DOC.objs.forEach(function (o) { if (o.t === t && o.n > m) m = o.n; }); return m + 1; }
  function startPlace(p) { PLACE = p; SEL = null; closeSheet(); hint(p.msg); selbar(); draw(); }
  function endPlace() { PLACE = null; hint(''); selbar(); draw(); }
  function add(o) { o.id = DOC.nid++; DOC.objs.push(o); return o; }
  function placeAt(w) {
    var p = PLACE;
    if (p.t === 'veh') {
      mark();
      var o = add({ t: 'veh', k: p.k, x: w[0], z: w[1], a: -PI / 2 - V.rot, L: KM[p.k].L, W: KM[p.k].W, n: nextNo('veh') });
      var msg = snapOn() ? snap(o, 1) : '놓은 자리·방향 그대로(자동 맞춤 꺼짐) — ↻ 손잡이·⟲⟳ 로 돌립니다'; PLACE = null; SEL = o.id; hint(msg || '끌어서 옮기고 ↻ 손잡이로 돌립니다', 3500);
    } else if (p.t === 'path' || p.t === 'skid' || p.t === 'dim' || p.t === 'note') {
      p.pts.push([w[0], w[1]]);
      if (p.t !== 'path' && p.pts.length >= 2) { finishLine(); return; }
      hint(p.t === 'path' ? '지나간 자리를 차례로 누르고 「✔ 완료」' : p.t === 'note' ? '글 상자를 놓을 자리를 누르세요' : '끝점을 누르세요'); selbar(); draw(); return;
    } else {
      mark();
      var m = { t: p.t, x: w[0], z: w[1] };
      if (p.t === 'imp' || p.t === 'ref') m.n = nextNo(p.t);
      if (p.t === 'debris') m.r = 1.5;
      if (p.t === 'liquid') { m.r = 0.9; m.kind = p.kind || 'oil'; }
      if (p.t === 'sig') m.st = 'u';
      if (p.t === 'psig') m.st = 'u';
      if (p.t === 'sign') m.k = p.k;
      if (p.t === 'text' || p.t === 'place' || p.t === 'dir') m.memo = '';
      if (p.t === 'dir') m.a = PI / 2 - V.rot;
      var n = add(m); PLACE = null; SEL = n.id; hint('');
      if (p.t === 'text' || p.t === 'place' || p.t === 'dir') { save(); selbar(); sheetMemo(n); draw(); return; }
      if (p.t === 'sig' || p.t === 'psig') hint('아래에서 신호 색을 고릅니다', 2500);
    }
    save(); selbar(); draw();
  }
  function finishLine() {
    var p = PLACE; if (!p || !p.pts) return;
    if (p.pts.length < 2) { endPlace(); return; }
    mark();
    var o = add({ t: p.t, pts: p.pts });
    PLACE = null; SEL = o.id;
    if (p.t === 'note') { o.memo = ''; hint(''); save(); selbar(); sheetMemo(o); draw(); return; }
    hint(p.t === 'path' ? '' : '실측값이 있으면 「📏 실측값」에 적으세요', 3000); save(); selbar(); draw();
  }

  /* ---------- 고른 것 막대 ---------- */
  function selbar() {
    var el = $('selbar'), o = obj(SEL), h = '';
    var b = function (a, t) { return '<button data-a="' + a + '">' + t + '</button>'; };
    if (PLACE) {
      h = '<b>' + esc(PLACE.name) + '</b>' + (PLACE.t === 'path' ? b('done', '✔ 완료') : '') + (PLACE.t === 'veh' ? b('asnap', snapOn() ? '🧲 놓을 때 차로 방향 맞춤: 켬' : '🧲 놓을 때 차로 방향 맞춤: 끔') : '') + b('cancel', '✕ 그만');
    } else if (o) {
      if (o.t === 'veh') h = '<b>#' + o.n + ' ' + KM[o.k].nm + ' <small style="font-weight:600;color:#475569">' + angTxt(o) + '</small></b>' + b('ccw', '⟲ 15°') + b('cw', '⟳ 15°') + b('ccw3', '⟲ 3°') + b('cw3', '⟳ 3°') + b('flip', '↔ 반대로') + b('snap', '🧲 차로 맞춤') + b('hit', HITPICK === o.id ? '💥 접촉 부위를 누르세요' : o.hit ? '💥 접촉: ' + hitName(o) : '💥 최초 접촉 부위') + (o.hit ? b('unhit', '✕ 접촉 지움') : '') + b('unk', o.unk ? '#번호로' : '❓ 불상') + b('ghost', o.ghost ? '◼ 실선' : '👻 진행 전(점선)') + b('copy', '⧉ 같은 번호 복사') + b('memo', '✏️ 글') + b('size', '📏 크기·번호') + b('del', '🗑');
      else if (o.t === 'sig' || o.t === 'psig') h = '<b>' + (o.t === 'sig' ? '차량 신호' : '보행 신호') + '</b>' + (o.t === 'sig' ? SIG : PSIG).map(function (s) { return '<button data-st="' + s[0] + '"' + (o.st === s[0] ? ' class="on"' : '') + '>' + s[1].replace('보행 ', '') + '</button>'; }).join('') + rotBtns(o) + b('memo', '✏️ 글') + b('del', '🗑');
      else {
        var nm = { imp: '충격지점', path: '진행 방향', skid: '노면 흔적', dim: '치수선', debris: '파편', liquid: '액체 흔적', ref: '기준점', text: '글', note: '설명 상자', place: '건물·장소', dir: '방면 표시', sign: SIGNNM[o.k] }[o.t];
        h = '<b>' + esc(nm) + '</b>';
        if (o.t === 'skid' || o.t === 'dim') h += b('val', '📏 실측값');
        if (o.t === 'skid') h += b('gap', o.gap === 0 ? '두 줄로' : '한 줄로');
        if (o.t === 'debris' || o.t === 'liquid') h += b('bigger', '＋ 크게') + b('smaller', '－ 작게');
        if (o.t === 'liquid') h += b('kind', o.kind === 'blood' ? '오일·냉각수로' : '혈흔으로');
        if (ROTX[o.t]) h += rotBtns(o);
        h += b('memo', '✏️ 글') + b('del', '🗑');
      }
    }
    var was = el.className === 'on';
    el.innerHTML = h; el.className = h ? 'on' : '';
    if (was !== !!h) { var a0 = U(V, 0, 0); resize(); var a1 = U(V, 0, 0); V.cx += a0[0] - a1[0]; V.cz += a0[1] - a1[1]; draw(); }
  }
  $('selbar').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var a = t.getAttribute('data-a'), st = t.getAttribute('data-st'), o = obj(SEL);
    if (a === 'cancel') { endPlace(); return; }
    if (a === 'asnap') { try { localStorage.setItem(SNAPK, snapOn() ? '0' : '1'); } catch (e2) {} hint(snapOn() ? '톡 누르면 차로 방향에 맞춥니다(자리는 누른 그대로)' : '톡 누르면 방향도 그대로 둡니다 — 필요하면 🧲 차로 맞춤 단추', 2500); selbar(); return; }
    if (a === 'done') { finishLine(); return; }
    if (!o) return;
    if (st) { mark(); o.st = st; }
    else if (a === 'ccw' || a === 'cw' || a === 'ccw3' || a === 'cw3') { mark(); o.a = (o.a != null ? o.a : -V.rot) + (a.charAt(0) === 'c' && a.charAt(1) === 'w' ? 1 : -1) * (a.slice(-1) === '3' ? 3 : 15) * D2R; }
    else if (a === 'flat') { mark(); delete o.a; }
    else if (a === 'flip') { mark(); o.a += PI; }
    else if (a === 'hit') { HITPICK = HITPICK === o.id ? null : o.id; if (HITPICK) hint('차 테두리에서 처음 닿은 자리를 누르세요 — 가장 가까운 면에 붙습니다(차로 걸친 부분도)', 4000); selbar(); draw(); return; }
    else if (a === 'unhit') { mark(); delete o.hit; HITPICK = null; }
    else if (a === 'snap') { mark(); hint(snap(o), 3000); }
    else if (a === 'ghost') { mark(); o.ghost = !o.ghost; }
    else if (a === 'unk') { mark(); if (o.unk) delete o.unk; else o.unk = 1; }
    else if (a === 'copy') { mark(); var c = JSON.parse(JSON.stringify(o)); c.x -= Math.cos(o.a) * (o.L + 1.5); c.z -= Math.sin(o.a) * (o.L + 1.5); c.ghost = !o.ghost; c.memo = ''; SEL = add(c).id; hint('같은 번호를 하나 더 놓았습니다 — 진행 전 위치로 옮기세요', 3000); }
    else if (a === 'memo') { sheetMemo(o); return; }
    else if (a === 'val') { sheetVal(o); return; }
    else if (a === 'size') { sheetSize(o); return; }
    else if (a === 'gap') { mark(); o.gap = o.gap === 0 ? 1.5 : 0; }
    else if (a === 'bigger' || a === 'smaller') { mark(); o.r = clamp(o.r * (a === 'bigger' ? 1.35 : 0.74), 0.3, 12); }
    else if (a === 'kind') { mark(); o.kind = o.kind === 'blood' ? 'oil' : 'blood'; }
    else if (a === 'del') { mark(); DOC.objs = DOC.objs.filter(function (x) { return x.id !== o.id; }); SEL = null; }
    save(); selbar(); draw();
  });

  /* ---------- 손가락·마우스 ---------- */
  var PT = {}, G = null;
  function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function zoom(ns, x, y) {
    var w = U(V, x, y); V.s = clamp(ns, SMIN, SMAX);
    var now = U(V, x, y); V.cx += w[0] - now[0]; V.cz += w[1] - now[1];
    commitView(); draw();
  }
  cv.addEventListener('pointerdown', function (e) {
    if (SHEET === 'old') return;
    if (SHEET) closeSheet();
    cv.setPointerCapture(e.pointerId);
    var p = pos(e); PT[e.pointerId] = p;
    var ids = Object.keys(PT);
    if (ids.length === 2) { var a = PT[ids[0]], b = PT[ids[1]]; G = { mode: 'pinch', d: dist(a, b), s: V.s, w: U(V, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; return; }
    if (ids.length > 2) return;
    G = { mode: 'pan', p: p, last: p, moved: false };
    if (PLACE) { if (PLACE.t === 'veh') { G.mode = 'aim'; G.w0 = U(V, p[0], p[1]); } return; }
    if (HITPICK) { var ho = obj(HITPICK); G.mode = 'done'; HITPICK = null; if (ho && ho.t === 'veh') { var w9 = U(V, p[0], p[1]), dx = w9[0] - ho.x, dz = w9[1] - ho.z, ca = Math.cos(ho.a), sa = Math.sin(ho.a), f9 = grow(V, ho); mark(); ho.hit = hitSnap(ho, (dx * ca + dz * sa) / f9, (-dx * sa + dz * ca) / f9); save(); hint('최초 접촉: #' + ho.n + ' ' + hitName(ho), 3000); } selbar(); draw(); return; }   /* v5 놓는 중 = 누른 자리에 놓고 끈 쪽이 앞(지도 옮기기는 두 손가락) */
    var o = obj(SEL), hd = handles(o).filter(function (h) { return dist(h.q, p) < 22; })[0];
    if (hd) { G.mode = hd.i === 'rot' ? 'rot' : 'point'; G.i = hd.i; G.o = o; return; }
    var h = hit(p[0], p[1]);
    if (h) { G.mode = 'move'; G.o = h; }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!PT[e.pointerId] || !G) return;
    var p = pos(e); PT[e.pointerId] = p;
    if (G.mode === 'pinch') {
      var ids = Object.keys(PT); if (ids.length < 2) return;
      var a = PT[ids[0]], b = PT[ids[1]], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      V.s = clamp(G.s * dist(a, b) / (G.d || 1), SMIN, SMAX);
      var now = U(V, mx, my); V.cx += G.w[0] - now[0]; V.cz += G.w[1] - now[1];
      draw(); return;
    }
    if (G.mode === 'done') return;
    if (!G.moved && dist(p, G.p) < 6) return;
    if (G.mode === 'aim') { var w9 = U(V, p[0], p[1]); if (!G.o) { G.moved = true; mark(); G.o = add({ t: 'veh', k: PLACE.k, x: G.w0[0], z: G.w0[1], a: -PI / 2 - V.rot, L: KM[PLACE.k].L, W: KM[PLACE.k].W, n: nextNo('veh') }); SEL = G.o.id; PLACE = null; }
      if (dist(w9, G.w0) > 0.05) G.o.a = Math.atan2(w9[1] - G.w0[1], w9[0] - G.w0[0]); G.last = p; draw(); return; }
    var w = U(V, p[0], p[1]), l = U(V, G.last[0], G.last[1]), dx = w[0] - l[0], dz = w[1] - l[1];
    if (!G.moved) {
      G.moved = true;
      if (G.mode !== 'pan') { mark(); if (SEL !== G.o.id) { SEL = G.o.id; selbar(); } var s0 = U(V, G.p[0], G.p[1]); dx = w[0] - s0[0]; dz = w[1] - s0[1]; }
    }
    if (G.mode === 'pan') { V.cx -= dx; V.cz -= dz; }
    else if (G.mode === 'move') { if (G.o.pts) G.o.pts = G.o.pts.map(function (q) { return [q[0] + dx, q[1] + dz]; }); else { G.o.x += dx; G.o.z += dz; } }
    else if (G.mode === 'rot') G.o.a = Math.atan2(w[1] - G.o.z, w[0] - G.o.x);
    else if (G.mode === 'point') G.o.pts[G.i] = [w[0], w[1]];
    G.last = p; draw();
  });
  function up(e) {
    if (!PT[e.pointerId]) return;
    var p = pos(e); delete PT[e.pointerId];
    if (!G) return;
    if (G.mode === 'pinch') { G = { mode: 'done' }; if (!Object.keys(PT).length) G = null; save(); return; }
    if (G.mode !== 'done' && !G.moved && e.type === 'pointerup') {
      if (PLACE) placeAt(U(V, p[0], p[1]));
      else { var h = hit(p[0], p[1]); SEL = h ? h.id : null; selbar(); draw(); }
    } else if (G.moved) { save(); if (G.mode === 'rot' || G.mode === 'aim') selbar(); if (G.mode === 'aim') hint('누른 자리 그대로 · 끈 쪽이 앞 — 더 돌리려면 ↻ 손잡이 · 옮기려면 끌기', 3000); }
    if (!Object.keys(PT).length) G = null;
  }
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', function (e) { e.preventDefault(); var p = pos(e); zoom(V.s * Math.pow(1.0016, -e.deltaY), p[0], p[1]); }, { passive: false });
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
    else if (e.key === 'Delete' && obj(SEL)) { mark(); DOC.objs = DOC.objs.filter(function (x) { return x.id !== SEL; }); SEL = null; save(); selbar(); draw(); }
    else if (e.key === 'Escape') { if (SHEET) closeSheet(); else if (PLACE) endPlace(); else { SEL = null; selbar(); draw(); } }
  });

  /* ---------- 아래 판 ---------- */
  function openSheet(key, title, html) {
    SHEET = key;
    var el = $('sheet');
    el.innerHTML = '<h2><span>' + title + '</span><button data-x="1">✕ 닫기</button></h2>' + html;
    el.className = 'on';
  }
  function closeSheet() { SHEET = ''; $('sheet').className = ''; $('sheet').innerHTML = ''; }
  $('sheet').addEventListener('click', function (e) { if (e.target.closest('[data-x]')) closeSheet(); });

  function sheetCar() {
    openSheet('car', '🚗 차·사람 — 고르고 놓을 자리를 누르세요(누른 채 끌면 앞 방향)', '<div class="grid">' + KIND.map(function (k) { return '<button data-veh="' + k[0] + '"><canvas width="144" height="48" data-ic="' + k[0] + '"></canvas>' + k[1] + '</button>'; }).join('') + '</div><p class="note">놓으면 가까운 차선의 방향에 맞춥니다. 크기는 보통 크기(설계값)이고 「📏 크기·번호」에서 고칠 수 있습니다. 번호(#1·#2)는 놓은 차례이며 가해·피해를 뜻하지 않습니다.</p>');
    Array.prototype.forEach.call($('sheet').querySelectorAll('canvas[data-ic]'), function (c) {
      var g = c.getContext('2d'), k = c.getAttribute('data-ic'), m = KM[k], sc = Math.min(112 / (m.L + 0.8), 38 / (m.W + 0.2));
      g.translate(68, 24); g.scale(sc, sc); shape(g, k, m.L, m.W, '#1e3a8a', 2.2 / sc);
    });
  }
  function sheetMark() {
    openSheet('mark', '💥 충격지점·흔적', '<div class="grid">' + [['imp', '💥 충격지점'], ['path', '➡ 진행 방향'], ['skid', '〓 스키드·노면 흔적'], ['debris', '🔺 파편'], ['liquid', '💧 액체 흔적'], ['liquid:blood', '🩸 혈흔'], ['dim', '↔ 치수선'], ['ref', '◎ 기준점'], ['text', '🔤 글'], ['note', '🗨 설명 상자(끌어온 선)'], ['place', '🏢 건물·장소 이름표'], ['dir', '⬇ ○○방면']].map(function (a) { return '<button data-mk="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div><p class="note">치수·흔적 길이는 실측값을 적으면 그 값이 나오고, 적지 않으면 「약 ○m」(약도에서 잰 어림)로 나옵니다.</p>');
  }
  function sheetSig() {
    openSheet('sig', '🚦 신호등·표지', '<div class="grid"><button data-mk="sig">🚥 차량 신호등</button><button data-mk="psig">🚶 보행 신호등</button></div><h3>표지</h3><div class="grid">' + SIGNS.map(function (s) { return '<button data-sg="' + s[0] + '"><canvas width="144" height="48" data-sc="' + s[0] + '"></canvas>' + s[1] + '</button>'; }).join('') + '</div><p class="note">서초 등 자료가 있는 곳의 금지표지는 이미 도로 위에 나옵니다(공개 자료 — 현장과 다를 수 있음). 여기서는 현장에서 본 것을 더 놓습니다. 신호 색은 작성자가 확인한 것만 고르세요.</p>');
    Array.prototype.forEach.call($('sheet').querySelectorAll('canvas[data-sc]'), function (c) { var g = c.getContext('2d'); drawSign(g, 72, 24, c.getAttribute('data-sc'), 21); });
  }
  function sheetMemo(o) {
    openSheet('memo', '✏️ 글 적기', '<div class="row"><input class="wide" id="inMemo" maxlength="' + (o.t === 'note' || o.t === 'place' ? 90 : 40) + '" value="' + esc(o.memo || '') + '" placeholder="' + (o.t === 'veh' ? '예: 검정 승용 · 1차로 직진' : o.t === 'place' ? '예: ○○아파트 / ○○구 ○○로 12 (줄 나눔은 /)' : o.t === 'dir' ? '예: 과천방면' : o.t === 'note' ? '예: #1 차량이 신호대기 중인 #2를 추돌' : '짧게 적기') + '"><button class="on" id="okMemo">확인</button></div><p class="note">이 화면은 적은 글을 어디에도 보내지 않습니다.</p>');
    var done = function () { mark(); o.memo = $('inMemo').value.trim(); closeSheet(); save(); draw(); };
    $('okMemo').onclick = done; $('inMemo').onkeydown = function (e) { if (e.key === 'Enter') done(); };
    $('inMemo').focus();
  }
  function sheetVal(o) {
    openSheet('val', '📏 실측값(m)', '<div class="row"><input class="num" id="inVal" inputmode="decimal" value="' + esc(o.val || '') + '" placeholder="12.4"> m <button class="on" id="okVal">확인</button></div><p class="note">비우면 약도에서 잰 어림(약 ' + lengthOf(o.pts).toFixed(1) + 'm)으로 나옵니다. 어림은 실측이 아닙니다.</p>');
    var done = function () { var s = $('inVal').value.trim().replace(',', '.'); if (s && !(+s > 0 && +s < 100000)) { hint('숫자로 적어 주세요', 2000); return; } mark(); o.val = s; closeSheet(); save(); draw(); };
    $('okVal').onclick = done; $('inVal').onkeydown = function (e) { if (e.key === 'Enter') done(); };
    $('inVal').focus();
  }
  function sheetSize(o) {
    openSheet('size', '📏 ' + KM[o.k].nm + ' 크기·번호', '<div class="row"><label>번호 <input class="num" id="inN" inputmode="numeric" value="' + o.n + '"></label><label>길이 m <input class="num" id="inL" inputmode="decimal" value="' + o.L + '"></label><label>너비 m <input class="num" id="inW" inputmode="decimal" value="' + o.W + '"></label><button class="on" id="okSize">확인</button></div><div class="row"><label>종류 <select id="inK">' + KIND.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === o.k ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></label></div>');
    $('inK').onchange = function () { var k = $('inK').value; $('inL').value = KM[k].L; $('inW').value = KM[k].W; };
    $('okSize').onclick = function () { mark(); o.k = $('inK').value; o.n = clamp(parseInt($('inN').value, 10) || o.n, 1, 99); o.L = clamp(+$('inL').value || o.L, 0.2, 30); o.W = clamp(+$('inW').value || o.W, 0.2, 6); closeSheet(); save(); selbar(); draw(); };
  }

  /* 도로 판 */
  function sheetBase() {
    var b = DOC.base, t = b.tpl, ly = b.ly;
    var ck = function (k, n) { return '<button data-ly="' + k + '"' + (ly[k] ? ' class="on"' : '') + '>' + n + '</button>'; };
    var sel = function (id, list, v) { return '<select id="' + id + '">' + list.map(function (a) { return '<option value="' + a[0] + '"' + (String(a[0]) === String(v) ? ' selected' : '') + '>' + a[1] + '</option>'; }).join('') + '</select>'; };
    var nums = [1, 2, 3, 4, 5, 6].map(function (n) { return [n, n + '차로']; });
    var h = '<div class="row"><button data-md="tgis"' + (b.mode === 'tgis' ? ' class="on"' : '') + '>실제 도로 자료</button><button data-md="tpl"' + (b.mode === 'tpl' ? ' class="on"' : '') + '>틀 도로 직접 만들기</button></div>';
    if (b.mode === 'tgis') h += '<h3>보일 것</h3><div class="row">' + ck('arrow', '노면 화살표') + ck('text', '노면 글자') + ck('ban', '금지표지') + ck('zone', '안전지대') + ck('park', '주정차 금지선') + ck('guide', '유도선') + '</div><p class="note">' + (covered() ? '서울특별시 교통안전시설물 공개 자료입니다(7개 구 · 차선 2021년 · 안전지대·표지 2024년까지 기록). 그 뒤 바뀐 것은 현장에 맞춰 보세요.' : '<b>이 자리에는 도로 자료가 없습니다</b>(자료는 서초·강남·동작·관악·송파·용산·영등포). 틀 도로를 쓰세요.') + '</p>';
    else h += '<div class="row"><label>모양 ' + sel('tType', [['cross', '사거리'], ['tee', '삼거리'], ['straight', '곧은 길']], t.type) + '</label><label>세로 길(한쪽) ' + sel('t1', nums, t.n1) + '</label><label>가로 길(한쪽) ' + sel('t2', nums, t.n2) + '</label></div><div class="row"><label>차로 폭 ' + sel('tW', [[3, '3.0m'], [3.25, '3.25m'], [3.5, '3.5m']], t.w) + '</label><button data-tcw="1"' + (t.cw ? ' class="on"' : '') + '>횡단보도</button><button data-ta="-5">⟲ 길 5°</button><button data-ta="5">⟳ 길 5°</button></div><p class="note">틀 도로는 모양만 맞춘 그림입니다(차로 폭 등은 고른 값).</p>';
    h += '<h3>자리</h3><p class="note">가운데 ' + DOC.c[0].toFixed(5) + ', ' + DOC.c[1].toFixed(5) + ' — 다른 자리는 지도에서 길게 눌러 「🚓 여기 사고 약도」.</p>';
    openSheet('base', '🛣 도로', h);
    ['tType', 't1', 't2', 'tW'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.onchange = function () { t.type = $('tType').value; t.n1 = +$('t1').value; t.n2 = +$('t2').value; t.w = +$('tW').value; save(); draw(); };
    });
  }

  /* ---------- 현시 ---------- */
  function phaseCanvas(c, ph, rot) {
    var g = c.getContext('2d'), W = c.width, h = W / 2, k = W / 192;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, W);
    g.save(); g.translate(h, h); g.rotate(rot); g.scale(k * 0.82, k * 0.82);
    g.fillStyle = '#e3e6eb'; g.fillRect(-40, -96, 80, 192); g.fillRect(-96, -40, 192, 80);
    g.strokeStyle = '#d97706'; g.lineWidth = 2; ln(g, 0, -96, 0, -48); ln(g, 0, 48, 0, 96); ln(g, -96, 0, -48, 0); ln(g, 48, 0, 96, 0);
    var A = { W: 0, N: PI / 2, E: PI, S: -PI / 2 };
    (ph.ped || []).forEach(function (side) {
      g.save(); g.rotate(A[side]); g.strokeStyle = '#16a34a'; g.lineWidth = 9; g.setLineDash([5, 4]); ln(g, -54, -38, -54, 38); g.setLineDash([]); g.restore();
    });
    (ph.mv || []).forEach(function (m) {
      var d = MV[m]; if (!d) return;
      g.save(); g.rotate(A[d[0]]); g.strokeStyle = '#111827'; g.fillStyle = '#111827'; g.lineWidth = 6; g.lineCap = 'round';
      if (d[1] === 'S') { ln(g, -86, 24, 70, 24); arrowHead(g, [0, 24], [86, 24], 18); }
      else { g.beginPath(); g.moveTo(-86, 10); g.lineTo(-40, 10); g.quadraticCurveTo(10, 10, 10, -40); g.lineTo(10, -68); g.stroke(); arrowHead(g, [10, 0], [10, -84], 18); }
      g.restore();
    });
    g.restore();
    g.save(); g.translate(14 * k, 14 * k); g.rotate(rot); g.fillStyle = '#dc2626'; g.font = '800 ' + 18 * k + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 0); g.restore();
  }
  function phaseWords(ph) {
    var a = (ph.mv || []).map(function (m) { return MV[m] ? MV[m][2] : ''; }).filter(Boolean);
    (ph.ped || []).forEach(function (s) { a.push(PEDS[s] + ' 보행'); });
    return a.join(' · ') || '(비어 있음)';
  }
  var RINGNOTE = '초가 두 값이면 앞 = A링 · 뒤 = B링의 초입니다(두 흐름이 따로 넘어갑니다).';
  function twoRing(F) { return F.list.some(function (p) { return String(p.sec || '').indexOf('·') >= 0; }); }
  function sheetPhase(keep) {
    var F = DOC.phase, el = $('sheet'), top = keep ? el.scrollTop : 0;
    var h = '<div class="row"><button data-pa="add">＋ 현시 더하기</button><button data-pa="plan" class="on">📥 이 시각 계획값 불러오기</button>' + (F.list.length ? '<button data-pa="clear">비우기</button>' : '') + '</div><div id="planMsg"></div>';
    if (F.ref) h += '<p class="note"><b>' + esc(F.ref.title) + '</b><br>' + esc(F.ref.line) + '<br><span style="color:#fca5a5">계획값(참고)입니다. 감응·수동·점멸·고장 등으로 사고 당시 실제 신호와 다를 수 있고, 어느 현시였는지는 이 자료로 알 수 없습니다. 영상·신호 운영 기록·교통과 확인이 필요합니다.</span></p>' + ((F.ref.warn || []).length ? '<details open><summary style="cursor:pointer;padding:4px 0">⚠ 이 교차로의 주의 ' + F.ref.warn.length + '</summary>' + F.ref.warn.map(function (t) { return '<p class="note">· ' + esc(t) + '</p>'; }).join('') + '</details>' : '');
    h += F.list.map(function (p, i) {
      var tg = Object.keys(MV).map(function (m) { return '<button data-pm="' + i + ':' + m + '"' + (p.mv.indexOf(+m) >= 0 ? ' class="on"' : '') + '>' + MV[m][2] + '</button>'; }).join('');
      var pg = Object.keys(PEDS).map(function (s) { return '<button data-pp="' + i + ':' + s + '"' + (p.ped.indexOf(s) >= 0 ? ' class="on"' : '') + '>🚶 ' + PEDS[s] + '</button>'; }).join('');
      return '<div class="ph' + (F.at === i ? ' now' : '') + '"><div class="top"><canvas width="192" height="192" data-pc="' + i + '"></canvas><div style="flex:1;min-width:0"><div class="row"><b>' + (i + 1) + '현시</b><label>초 <input class="num" inputmode="numeric" data-ps="' + i + '" value="' + esc(p.sec || '') + '"></label></div><p class="note">' + esc(phaseWords(p)) + '</p>' + (p.tx ? '<p class="note">현시도 글: ' + esc(p.tx) + '</p>' : '') + '<div class="row"><button data-pa="at:' + i + '"' + (F.at === i ? ' class="on"' : '') + '>★ 사고 당시로 표시</button><button data-pa="del:' + i + '">🗑</button></div></div></div><details><summary style="cursor:pointer;padding:6px 0">방향 고치기</summary><div class="row mv">' + tg + '</div><div class="row mv">' + pg + '</div></details></div>';
    }).join('');
    if (twoRing(F)) h += '<p class="note">' + RINGNOTE + '</p>';
    if (!F.list.length) h += '<p class="note">현시를 직접 만들거나, 서울시 T-GIS 신호현시도 계획값을 불러옵니다. 위 = 북쪽 기준이고 그림은 약도를 돌린 만큼 같이 돕니다.</p>';
    else h += '<p class="note">「★ 사고 당시」는 작성자가 확인해서 고르는 표시입니다. 약도 그림에 함께 인쇄됩니다.</p>';
    openSheet('phase', '🔄 신호 현시', h);
    Array.prototype.forEach.call(el.querySelectorAll('canvas[data-pc]'), function (c) { phaseCanvas(c, F.list[+c.getAttribute('data-pc')], V.rot); });
    Array.prototype.forEach.call(el.querySelectorAll('input[data-ps]'), function (n) { n.onchange = function () { mark(); F.list[+n.getAttribute('data-ps')].sec = n.value.trim(); save(); }; });
    el.scrollTop = top;
  }
  function phaseAct(a) {
    var F = DOC.phase, p = a.split(':');
    if (p[0] === 'plan') { loadPlan(); return; }
    mark();
    if (p[0] === 'add') { F.list.push({ mv: [], ped: [], sec: '' }); }
    else if (p[0] === 'clear') { F.list = []; F.at = -1; F.ref = null; }
    else if (p[0] === 'at') { F.at = F.at === +p[1] ? -1 : +p[1]; }
    else if (p[0] === 'del') { F.list.splice(+p[1], 1); if (F.at === +p[1]) F.at = -1; else if (F.at > +p[1]) F.at--; if (!F.list.length) F.ref = null; }
    save(); sheetPhase(true);
  }

  /* 계획값 셈은 js/sigplan.js(사고조사와 같이 씀) */
  var TP = window.TGPlan, planData = TP.load, sites = TP.sites, kscPhases = TP.ksc, planPhases = TP.plan;

  function loadPlan() {
    var msg = function (t) { var m = $('planMsg'); if (m) m.innerHTML = '<p class="note">' + t + '</p>'; };
    msg('계획값을 받는 중…');
    planData().then(function () {
      var o = origin();
      var near = sites().map(function (a) { var p = P(a.x.lon, a.x.lat); a.d = Math.hypot(p[0] - o[0] - V.cx, p[1] - o[1] - V.cz); return a; }).filter(function (a) { return a.d < 200; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 4);
      if (!near.length) { msg('화면 가운데에서 200m 안에 읽어 둔 신호현시도가 없습니다. 현시를 직접 만들어 주세요.'); return; }
      msg('교차로를 고르세요 — 사건 일시 ' + esc(DOC.info.when.replace('T', ' ')) + ' 기준<br>' + near.map(function (a) { return '<button data-pn="' + esc(a.id) + '" style="margin:4px 4px 0 0">' + esc(a.x.nm) + ' · ' + Math.round(a.d) + 'm' + (a.ksc ? ' · 교통과' : '') + '</button>'; }).join(''));
    }).catch(function () { msg('계획값을 받지 못했습니다.'); });
  }
  function usePlan(no) {
    var site = sites().filter(function (a) { return a.id === no; })[0]; if (!site) return;
    var x = site.x;
    var w = DOC.info.when, dt = new Date(w.slice(0, 10) + 'T00:00:00'), t = w.slice(11, 13) + w.slice(14, 16);
    if (isNaN(dt.getTime()) || t.length !== 4) { $('planMsg').innerHTML = '<p class="note">「📝 사건」에서 일시를 먼저 적어 주세요.</p>'; return; }
    var r = site.ksc ? kscPhases(x, dt, t) : planPhases(x, dt, t);
    if (r.why) { $('planMsg').innerHTML = '<p class="note"><b>' + esc(x.nm) + '</b> — ' + esc(r.why) + '</p>'; return; }
    mark();
    var filed = site.ksc ? String(x.day || '').replace(/-/g, '') : String(x.filed || '');
    var fd = filed.slice(0, 4) + '-' + filed.slice(4, 6) + '-' + filed.slice(6, 8);
    var old = filed && w.slice(0, 10).replace(/-/g, '') < filed ? ' · ⚠ 사건 날짜가 이 현시도보다 앞섭니다(그때 계획은 달랐을 수 있음)' : '';
    DOC.phase = { list: r.list, at: -1, ref: { title: x.nm + (site.ksc ? ' · 교통과 현시도(' + (x.dayk || '날짜') + ' ' + fd + ')' : ' · T-GIS 신호현시도 ' + fd), line: w.replace('T', ' ') + ' 기준 — ' + r.line + old, warn: r.warn || [], src: site.ksc ? '교통과 신호 출력물 판독' : '서울특별시 T-GIS 신호현시도' } };
    save(); sheetPhase();
  }

  $('sheet').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var d = function (n) { return t.getAttribute(n); };
    if (d('data-veh')) { startPlace({ t: 'veh', k: d('data-veh'), name: KM[d('data-veh')].nm, msg: KM[d('data-veh')].nm + ' — 누르면 그 자리 · 누른 채 끌면 끈 쪽이 앞(인도·차로 걸침도 그대로) · 지도 옮기기는 두 손가락' }); return; }
    if (d('data-mk')) {
      var p = d('data-mk').split(':'), k = p[0];
      var nm = { imp: '충격지점', path: '진행 방향', skid: '노면 흔적', debris: '파편', liquid: p[1] ? '혈흔' : '액체 흔적', dim: '치수선', ref: '기준점', text: '글', sig: '차량 신호등', psig: '보행 신호등', note: '설명 상자', place: '건물·장소 이름표', dir: '방면 표시' }[k];
      var line = k === 'path' || k === 'skid' || k === 'dim' || k === 'note';
      startPlace({ t: k, kind: p[1], name: nm, pts: line ? [] : null, msg: line ? (k === 'path' ? '지나간 자리를 차례로 누르고 「✔ 완료」' : k === 'note' ? '설명할 자리(선이 닿을 곳)를 누르세요' : '시작점을 누르세요') : nm + ' 놓을 자리를 누르세요' }); return;
    }
    if (d('data-sg')) { startPlace({ t: 'sign', k: d('data-sg'), name: SIGNNM[d('data-sg')], msg: SIGNNM[d('data-sg')] + ' 표지 자리를 누르세요' }); return; }
    if (d('data-md')) { DOC.base.mode = d('data-md'); BASEKEY = ''; save(); sheetBase(); draw(); return; }
    if (d('data-ly')) { DOC.base.ly[d('data-ly')] = DOC.base.ly[d('data-ly')] ? 0 : 1; save(); sheetBase(); draw(); return; }
    if (d('data-tcw')) { DOC.base.tpl.cw = DOC.base.tpl.cw ? 0 : 1; save(); sheetBase(); draw(); return; }
    if (d('data-ta')) { DOC.base.tpl.ang = (+DOC.base.tpl.ang + +d('data-ta') + 360) % 360; save(); draw(); return; }
    if (d('data-pa')) { phaseAct(d('data-pa')); return; }
    if (d('data-pn')) { usePlan(d('data-pn')); return; }
    if (d('data-pm') || d('data-pp')) {
      var isP = !!d('data-pp'), a = (d('data-pm') || d('data-pp')).split(':'), ph = DOC.phase.list[+a[0]], key = isP ? 'ped' : 'mv', val = isP ? a[1] : +a[1], i = ph[key].indexOf(val);
      mark(); if (i >= 0) ph[key].splice(i, 1); else ph[key].push(val);
      t.classList.toggle('on');
      var c = $('sheet').querySelector('canvas[data-pc="' + a[0] + '"]'); if (c) phaseCanvas(c, ph, V.rot);
      var nt = t.closest('.ph').querySelector('.top p.note'); if (nt) nt.textContent = phaseWords(ph);
      save(); return;
    }
    if (d('data-ex')) { var ex = d('data-ex'); if (/^r(share|copy|png)$/.test(ex)) reportAct(ex); else exportAct(ex); }
  });

  /* ---------- 사건 정보·저장 ---------- */
  function sheetInfo() {
    var i = DOC.info;
    openSheet('info', '📝 사건', '<div class="row"><label>일시 <input type="datetime-local" id="iW" value="' + esc(i.when) + '"></label></div><div class="row"><input class="wide" id="iP" maxlength="80" placeholder="장소 (예: ○○사거리 남쪽 1차로)" value="' + esc(i.place) + '"></div><div class="row"><textarea id="iN" maxlength="400" placeholder="개요">' + esc(i.note) + '</textarea></div><div class="row"><input class="wide" id="iB" maxlength="40" placeholder="작성 (인쇄에 나옵니다 · 비워도 됨)" value="' + esc(i.by) + '"></div><p class="note">적은 내용은 이 기기의 이 탭에만 있습니다(탭을 닫으면 지워짐). 어디에도 보내지 않습니다. 남기려면 「💾 저장」에서 파일로 내려받으세요.</p>');
    [['iW', 'when'], ['iP', 'place'], ['iN', 'note'], ['iB', 'by']].forEach(function (a) { $(a[0]).oninput = function () { i[a[1]] = $(a[0]).value; save(); }; });
  }
  function sheetSave() {
    openSheet('save', '💾 저장', '<div class="row"><button class="on" data-ex="png">🖼 그림(PNG)으로 저장</button><button data-ex="print">🖨 인쇄(A4)</button></div><div class="row"><button data-ex="json">📄 작업 파일 저장</button><button data-ex="open">📂 작업 파일 열기</button><button data-ex="new">🗑 새로 그리기</button></div><p class="note">그림과 인쇄에는 지금 화면에 보이는 범위·방향이 그대로 들어갑니다. 파일에는 적은 글이 함께 들어가니 보관에 주의하세요.</p><div id="out"></div>');
  }
  /* v8 최초 보고(소유자 2026-12-09 「이걸 최초 보고로 써야겠다」) — 폰 한 장 그림 + 보고 글 · 글에 섞인 전화·주민번호·차 번호 뒷자리는 가린다(이름은 못 가리니 적지 말 것) */
  function mask(t) {
    return String(t || '').replace(/\d{6}\s?-?\s?[1-8]\d{6}/g, '******-*******').replace(/(01[016789])[-. ]?\d{3,4}[-. ]?\d{4}/g, '$1-****-****').replace(/(\d{2,3})\s?([가-힣])\s?\d{4}/g, '$1$2****');
  }
  function whenText() {
    var w = DOC.info.when, d = new Date(w.slice(0, 10) + 'T00:00:00');
    if (!w || isNaN(d)) return w || '';
    return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.(' + '일월화수목금토'.charAt(d.getDay()) + ') ' + w.slice(11, 16) + '경';
  }
  function reportText() {
    var i = DOC.info, L = [], vs = [], hit = [], imp = [];
    legendLines().forEach(function (t) { if (t.indexOf('💥') === 0) hit.push(t.replace(/^💥 /, '').replace(' 최초 접촉 — ', ' ')); else if (/^충격\d/.test(t)) imp.push(t.replace(' 충격지점', '')); else if (/^(#\d|불상)/.test(t)) vs.push(t); });
    L.push('[교통사고 최초 보고]');
    L.push('○ 일시 : ' + whenText());
    L.push('○ 장소 : ' + (i.place || '(장소)'));
    if (i.note) L.push('○ 개요 : ' + i.note);
    if (vs.length) L.push('○ 관련 : ' + vs.join(' / '));
    if (hit.length) L.push('○ 최초 접촉 : ' + hit.join(' / '));
    if (imp.length) L.push('○ 충격지점 : ' + imp.join(' / '));
    L.push('○ 피해 : ' + (i.harm || '확인 중'));
    L.push('○ 조치 : ' + (i.act || '확인 중'));
    if (i.by) L.push('○ 보고 : ' + i.by);
    L.push('※ 약도 첨부 — 개략도(실측 아님) · 번호(#)는 구분용이며 가해·피해가 아님');
    return mask(L.join('\n'));
  }
  function reportCanvas() {
    var W = 1080, M = 36, i = DOC.info, boxW = W - 2 * M, boxH = Math.round(clamp(boxW * V.h / V.w, 640, 1240));
    var leg = legendLines().slice(0, 14).map(mask), tmp = document.createElement('canvas').getContext('2d');
    tmp.font = '600 30px system-ui, sans-serif';
    var head = [['일시', whenText()], ['장소', mask(i.place)]].concat(i.note ? [['개요', mask(i.note)]] : []).concat([['피해', mask(i.harm || '확인 중')], ['조치', mask(i.act || '확인 중')]]);
    var hn = head.map(function (r) { return Math.max(1, Math.min(3, wrap(tmp, r[1], 0, -999, boxW - 120, 40, 3))); });
    var headH = hn.reduce(function (a, n) { return a + n * 40 + 14; }, 0), legH = leg.length * 40 + (leg.length ? 20 : 0);
    var H = M + 70 + headH + 16 + boxH + 16 + legH + 110;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#b91c1c'; g.fillRect(0, 0, W, M + 62);
    g.fillStyle = '#ffffff'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = '800 44px system-ui, sans-serif'; g.fillText('교통사고 최초 보고', M, M + 34);
    g.textAlign = 'right'; g.font = '600 26px system-ui, sans-serif'; g.fillText('약도(개략도)', W - M, M + 32); g.textAlign = 'left';
    var y = M + 70;
    head.forEach(function (r, n) {
      g.fillStyle = '#6b7280'; g.font = '700 28px system-ui, sans-serif'; g.fillText(r[0], M, y + 34);
      g.fillStyle = '#111827'; g.font = '600 30px system-ui, sans-serif'; wrap(g, r[1], M + 100, y + 34, boxW - 120, 40, 3);
      y += hn[n] * 40 + 14;
    });
    var boxY = y + 8, k = Math.min(boxW / V.w, boxH / V.h);
    var v = { cx: V.cx, cz: V.cz, s: V.s * k, rot: V.rot, w: boxW, h: boxH, dpr: 1, ox: M, oy: boxY, u: Math.max(1.5, k) };
    g.save(); g.beginPath(); g.rect(M, boxY, boxW, boxH); g.clip();
    drawBase(g, v); drawObjs(g, v); screenT(g, v);
    drawCompass(g, v, M + boxW - 26 * v.u, boxY + 26 * v.u);
    drawScale(g, v, M + 16 * v.u, boxY + boxH - 12 * v.u);
    g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0); g.setLineDash([]); g.strokeStyle = '#111827'; g.lineWidth = 3; g.strokeRect(M, boxY, boxW, boxH);
    y = boxY + boxH + 16;
    g.fillStyle = '#111827'; g.textAlign = 'left'; g.font = '600 28px system-ui, sans-serif';
    leg.forEach(function (t, n) { g.save(); g.beginPath(); g.rect(M, y, boxW, 40 * (n + 1) + 10); g.clip(); g.fillText(t, M + 4, y + 32 + n * 40); g.restore(); });
    y += legH;
    g.fillStyle = '#4b5563'; g.font = '500 21px system-ui, sans-serif';
    g.fillText('개략도 — 실측 도면이 아닙니다. 번호(#)는 구분용이며 가해·피해를 뜻하지 않습니다.', M, y + 30);
    g.fillText(DOC.base.mode === 'tpl' ? '도로: 작성자가 고른 틀 도로(모양만 맞춘 그림)' : '도로·노면표시: 서울시 교통안전시설물 공개 자료 — 현장과 다를 수 있음' + (approxSeen(V) ? ' · 보라 = 근사 차선' : ''), M, y + 60);
    if (i.by) { g.textAlign = 'right'; g.font = '700 24px system-ui, sans-serif'; g.fillText('보고 ' + mask(i.by), W - M, y + 94); }
    return c;
  }
  function sheetReport() {
    var i = DOC.info;
    openSheet('report', '📤 최초 보고', '<div class="row"><input class="wide" id="rH" maxlength="80" placeholder="피해 (예: 경상 2 · 물피 / 비우면 「확인 중」)" value="' + esc(i.harm) + '"></div><div class="row"><input class="wide" id="rA" maxlength="80" placeholder="조치 (예: 현장 통제 · 견인 요청 / 비우면 「확인 중」)" value="' + esc(i.act) + '"></div><div class="row"><textarea id="rT" rows="9" style="min-height:180px">' + esc(reportText()) + '</textarea></div><div class="row"><button class="on" data-ex="rshare">📤 보내기(그림+글)</button><button data-ex="rcopy">📋 글 복사</button><button data-ex="rpng">🖼 그림 저장</button></div><p class="note">그림은 지금 화면에 보이는 범위 그대로입니다 — 차가 작으면 확대한 뒤 보내세요. 일시·장소·개요는 「📝 사건」, 관련 차·최초 접촉·충격지점은 그린 약도에서 저절로 옵니다. 위 글은 고쳐서 보낼 수 있습니다(피해·조치 칸을 다시 고치면 새로 만들어짐). 전화·주민번호·차 번호 뒷자리는 가려서 나갑니다 — <b>이름은 가리지 못하니 적지 마세요.</b> 이 화면은 어디에도 스스로 보내지 않습니다.</p><div id="out"></div>');
    [['rH', 'harm'], ['rA', 'act']].forEach(function (a) { $(a[0]).oninput = function () { i[a[1]] = $(a[0]).value; save(); $('rT').value = reportText(); }; });
  }
  function copyText(t) {
    try { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return copyOld(t); }); } catch (e) { }
    return Promise.resolve(copyOld(t));
  }
  function copyOld(t) { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } a.remove(); return ok; }
  function dataBlob(u) { var p = u.split(','), b = atob(p[1]), a = new Uint8Array(b.length); for (var n = 0; n < b.length; n++) a[n] = b.charCodeAt(n); return new Blob([a], { type: 'image/png' }); }
  function reportAct(a) {
    var o = $('out'), t = ($('rT') ? $('rT').value : reportText()), name = '최초보고_' + DOC.info.when.replace(/[^0-9]/g, '').slice(0, 12) + '.png';
    var show = function (msgT, c) { if (!o) return; o.innerHTML = '<p class="note">' + msgT + '</p>'; if (c) { var im = new Image(); im.src = c.toDataURL('image/png'); im.alt = '최초 보고 약도'; im.style.maxWidth = '100%'; o.appendChild(im); } };
    if (a === 'rcopy') { copyText(t).then(function (ok) { show(ok ? '글을 복사했습니다. 메신저에 붙여 넣으세요.' : '복사가 막혔습니다. 위 글을 길게 눌러 복사하세요.'); }); return; }
    var c = reportCanvas(), blob = dataBlob(c.toDataURL('image/png'));
    if (a === 'rpng') { download(blob, name); show('그림을 저장했습니다. 내려받기가 안 되면 아래 그림을 길게 눌러 저장하세요.', c); return; }
    var f = null; try { f = new File([blob], name, { type: 'image/png' }); } catch (e) { }
    copyText(t);
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], text: t, title: '교통사고 최초 보고' }).then(function () { show('보냈습니다. 받는 앱이 글을 빼먹었으면 붙여 넣기 하세요(글은 복사해 두었습니다).'); }, function (e) { show(e && e.name === 'AbortError' ? '보내기를 그만두었습니다. 글은 복사해 두었습니다.' : '보내기가 막혀 그림을 아래에 띄웠습니다 — 길게 눌러 저장하거나 공유하세요. 글은 복사해 두었습니다.', e && e.name === 'AbortError' ? null : c); });
    } else { download(blob, name); show('이 기기는 바로 보내기가 안 됩니다 — 그림을 저장하고 글을 복사했습니다. 메신저에서 그림을 붙이고 글을 붙여 넣으세요.', c); }
  }
  function wrap(g, text, x, y, w, lh, max) {
    var out = [], line = '';
    String(text).split('').forEach(function (ch) { if (ch === '\n' || g.measureText(line + ch).width > w) { out.push(line); line = ch === '\n' ? '' : ch; } else line += ch; });
    if (line) out.push(line);
    if (out.length > max) { out = out.slice(0, max); out[max - 1] += '…'; }
    out.forEach(function (l, i) { g.fillText(l, x, y + i * lh); });
    return out.length;
  }
  function legendLines() {
    var a = [], seen = {};
    DOC.objs.filter(function (o) { return o.t === 'veh'; }).sort(function (x, y) { return x.n - y.n || (x.ghost ? 1 : -1); }).forEach(function (o) {
      var k = o.n + o.k;
      if (seen[k] != null) { if (o.memo) a[seen[k]] += ' / ' + (o.ghost ? '(점선) ' : '') + o.memo; return; }
      seen[k] = a.length; a.push((o.unk ? '불상(#' + o.n + ') ' : '#' + o.n + ' ') + KM[o.k].nm + (o.memo ? ' — ' + o.memo : ''));
    });
    DOC.objs.filter(function (o) { return o.t === 'veh' && o.hit && !o.ghost; }).sort(function (x, y) { return x.n - y.n; }).forEach(function (o) { a.push('💥 #' + o.n + ' 최초 접촉 — ' + hitName(o)); });
    DOC.objs.filter(function (o) { return o.t === 'imp'; }).sort(function (x, y) { return x.n - y.n; }).forEach(function (o) { a.push('충격' + o.n + ' 충격지점' + (o.memo ? ' — ' + o.memo : '')); });
    DOC.objs.filter(function (o) { return o.t === 'skid'; }).forEach(function (o) { a.push((o.memo || '노면 흔적') + ' ' + lenText(o)); });
    DOC.objs.filter(function (o) { return o.t === 'dim'; }).forEach(function (o) { a.push((o.memo || '거리') + ' ' + lenText(o)); });
    if (approxSeen(V)) a.push(APXT);
    return a;
  }
  function sheetCanvas() {
    var W = 1654, H = 2339, M = 70;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#111827'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = '800 54px system-ui, sans-serif'; g.fillText('교통사고 현장 약도 (개략도)', W / 2, M + 40);
    g.textAlign = 'left';
    var i = DOC.info, y = M + 80, top = y;
    var row = function (k, v, max) { g.font = '700 28px system-ui, sans-serif'; g.fillText(k, M + 16, y + 38); g.font = '500 28px system-ui, sans-serif'; var n = wrap(g, v || '', M + 130, y + 38, W - 2 * M - 150, 36, max); y += Math.max(1, n) * 36 + 20; g.strokeStyle = '#9ca3af'; g.lineWidth = 1.5; ln(g, M, y, W - M, y); };
    row('일시', i.when.replace('T', ' '), 1); row('장소', i.place, 2); row('개요', i.note, 5);
    g.strokeStyle = '#374151'; g.lineWidth = 2; g.strokeRect(M, top, W - 2 * M, y - top);
    var leg = legendLines(), legRows = Math.min(12, Math.ceil(leg.length / 2));
    var F = DOC.phase, ph = F.list.slice(0, 8);
    var warnT = ph.length && F.ref && (F.ref.warn || []).length ? '⚠ ' + F.ref.warn.join(' · ') : '', warnN = 0;
    if (warnT) { g.font = '500 20px system-ui, sans-serif'; warnN = wrap(g, warnT, 0, -999, W - 2 * M, 26, 5); }
    var phH = ph.length ? 300 + (F.ref ? 70 : 0) + (warnN ? warnN * 26 + 16 : 0) : 0, legH = legRows ? legRows * 36 + 30 : 0, footH = 172;
    var boxY = y + 24, boxH = H - M - footH - phH - legH - boxY - 16, boxW = W - 2 * M;
    var k = Math.min(boxW / V.w, boxH / V.h);
    var v = { cx: V.cx, cz: V.cz, s: V.s * k, rot: V.rot, w: boxW, h: boxH, dpr: 1, ox: M, oy: boxY, u: Math.max(1.5, k) };
    g.save(); g.beginPath(); g.rect(M, boxY, boxW, boxH); g.clip();
    drawBase(g, v); drawObjs(g, v); screenT(g, v);
    drawCompass(g, v, M + boxW - 26 * v.u, boxY + 26 * v.u);
    drawScale(g, v, M + 16 * v.u, boxY + boxH - 12 * v.u);
    g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0); g.setLineDash([]); g.strokeStyle = '#111827'; g.lineWidth = 3; g.strokeRect(M, boxY, boxW, boxH);
    var yy = boxY + boxH + 16;
    g.fillStyle = '#111827'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '600 26px system-ui, sans-serif';
    leg.slice(0, 24).forEach(function (t, n) { var col = n % 2, r = Math.floor(n / 2); g.save(); g.beginPath(); g.rect(M + col * boxW / 2, yy, boxW / 2 - 14, legH); g.clip(); g.fillText(t, M + col * boxW / 2 + 4, yy + 34 + r * 36); g.restore(); });
    if (leg.length > 24) g.fillText('… 외 ' + (leg.length - 24) + '건', M + boxW / 2 + 4, yy + 34 + legRows * 36);
    yy += legH;
    if (ph.length) {
      g.font = '700 26px system-ui, sans-serif'; g.fillText('신호 현시' + (F.ref ? ' — 계획값(참고)' : ' — 작성자가 정리') + (F.list.length > 8 ? ' (앞 8개만 · 모두 ' + F.list.length + '개)' : ''), M, yy + 34);
      if (F.ref) { g.font = '500 21px system-ui, sans-serif'; wrap(g, F.ref.title + ' · ' + F.ref.line + ' · 사고 당시 실제 신호를 확인한 것이 아닙니다.', M, yy + 66, boxW, 28, 2); yy += 70; }
      if (warnT) { g.font = '500 20px system-ui, sans-serif'; g.fillStyle = '#b91c1c'; wrap(g, warnT, M, yy + 58, boxW, 26, 5); g.fillStyle = '#111827'; yy += warnN * 26 + 16; }
      var cw = Math.min(184, (boxW - (ph.length - 1) * 12) / ph.length);
      ph.forEach(function (p, n) {
        var x = M + n * (cw + 12), pc = document.createElement('canvas'); pc.width = 192; pc.height = 192; phaseCanvas(pc, p, V.rot);
        g.drawImage(pc, x, yy + 50, cw, cw);
        g.strokeStyle = F.at === n ? '#dc2626' : '#9ca3af'; g.lineWidth = F.at === n ? 6 : 1.5; g.strokeRect(x, yy + 50, cw, cw);
        g.fillStyle = F.at === n ? '#dc2626' : '#111827'; g.font = '700 21px system-ui, sans-serif'; g.textAlign = 'center';
        g.fillText((n + 1) + '현시' + (p.sec ? ' ' + p.sec + '초' : ''), x + cw / 2, yy + 50 + cw + 28);
        if (F.at === n) g.fillText('★ 사고 당시(작성자)', x + cw / 2, yy + 50 + cw + 56);
        g.textAlign = 'left'; g.fillStyle = '#111827';
      });
    }
    var fy = H - M - footH + 20;
    g.strokeStyle = '#9ca3af'; g.lineWidth = 1.5; ln(g, M, fy - 10, W - M, fy - 10);
    g.fillStyle = '#374151'; g.font = '500 21px system-ui, sans-serif';
    g.fillText('개략도 — 실측 도면이 아닙니다. 대상 크기·위치와 「약」 거리는 약도 값이며, 작은 대상은 보이도록 크게 그렸습니다.', M, fy + 22);
    g.fillText(DOC.base.mode === 'tpl' ? '도로: 작성자가 고른 틀 도로(모양만 맞춘 그림)' : '도로·노면표시·표지: 서울특별시 교통안전시설물 공개 자료(차선 2021년·안전지대·표지 2024년까지 기록) — 현장과 다를 수 있습니다.', M, fy + 52);
    g.fillText('번호(#)는 구분용이며 가해·피해를 뜻하지 않습니다.' + (F.ref ? ' 신호: ' + (F.ref.src || '신호현시도 계획값') + '.' : ''), M, fy + 82);
    if (ph.length && twoRing(F)) g.fillText(RINGNOTE, M, fy + 112);
    g.textAlign = 'right'; g.font = '700 26px system-ui, sans-serif'; g.fillText('작성 ' + (i.by || '                    ') + '  (서명)', W - M, fy + 144);
    return c;
  }
  function fileName(ext) { return '사고약도_' + DOC.info.when.replace(/[^0-9]/g, '').slice(0, 12) + '.' + ext; }
  function download(blob, name) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }
  function exportAct(a) {
    if (a === 'png' || a === 'print') {
      var c = sheetCanvas();
      if (a === 'png') {
        c.toBlob(function (b) { download(b, fileName('png')); }, 'image/png');
        var o = $('out'); if (o) { o.innerHTML = '<p class="note">저장했습니다. 내려받기가 안 되면 아래 그림을 길게 눌러 저장하세요.</p>'; var im = new Image(); im.src = c.toDataURL('image/png'); im.alt = '사고 약도'; o.appendChild(im); }
      } else {
        var p = $('printimg'); p.onload = function () { setTimeout(function () { window.print(); }, 50); }; p.src = c.toDataURL('image/png');
      }
    } else if (a === 'json') { saveNow(); download(new Blob([JSON.stringify(DOC)], { type: 'application/json' }), fileName('json')); }
    else if (a === 'open') { $('fIn').value = ''; $('fIn').click(); }
    else if (a === 'new') {
      $('out').innerHTML = '<p class="note">지금 그린 것을 지우고 같은 자리에서 새로 시작합니다.</p><div class="row"><button class="on" data-ex="new2">지우고 새로</button></div>';
    } else if (a === 'new2') { var keep = DOC.base; DOC = blank(DOC.c); DOC.base = keep; HIST = []; SEL = null; $('bUndo').disabled = true; closeSheet(); selbar(); save(); draw(); }
  }
  function valid(j) {
    return !!j && j.app === 'tg-yakdo' && j.v === 1 && Array.isArray(j.c) && isFinite(j.c[0]) && isFinite(j.c[1]) && Array.isArray(j.objs) && j.objs.every(function (o) {
      if (!o || ORDER[o.t] == null) return false;
      if (o.t === 'path' || o.t === 'skid' || o.t === 'dim' || o.t === 'note') return Array.isArray(o.pts) && o.pts.length > 1 && o.pts.every(function (p) { return isFinite(p[0]) && isFinite(p[1]); });
      return isFinite(o.x) && isFinite(o.z) && (o.t !== 'veh' || (!!KM[o.k] && o.L > 0 && o.W > 0 && isFinite(o.a)));
    });
  }
  /* 파일·임시 저장에서 읽은 것은 글 칸을 글로, 숫자 칸을 숫자로 맞춰 쓴다 */
  function adopt(j) {
    var d = blank([Number(j.c[0]), Number(j.c[1])]);
    ['info', 'base', 'view', 'phase'].forEach(function (k) { if (j[k] && typeof j[k] === 'object') d[k] = Object.assign(d[k], j[k]); });
    d.base.ly = Object.assign({}, DEF_LY, d.base.ly || {}); d.base.tpl = Object.assign({}, DEF_TPL, d.base.tpl || {});
    ['when', 'place', 'note', 'by', 'harm', 'act'].forEach(function (k) { d.info[k] = String(d.info[k] || ''); });
    d.phase.list = (Array.isArray(d.phase.list) ? d.phase.list : []).map(function (p) { return { mv: (p.mv || []).map(Number).filter(function (m) { return MV[m]; }), ped: (p.ped || []).filter(function (s) { return PEDS[s]; }), sec: String(p.sec || ''), tx: String(p.tx || '') }; });
    d.objs = j.objs.map(function (o) { var c = Object.assign({}, o); c.id = Number(c.id) || 0; if (c.n != null) c.n = Number(c.n) || 1; if (c.memo != null) c.memo = String(c.memo); if (c.val != null) c.val = String(c.val); if ((c.t === 'sig' || c.t === 'psig') && !c.st) c.st = 'u'; if ((c.t === 'debris' || c.t === 'liquid') && !(c.r > 0)) c.r = 1; return c; });
    d.phase.at = Number.isInteger(d.phase.at) ? d.phase.at : -1;
    var rf = d.phase.ref;
    d.phase.ref = rf && typeof rf === 'object' ? { title: String(rf.title || ''), line: String(rf.line || ''), src: String(rf.src || ''), warn: Array.isArray(rf.warn) ? rf.warn.map(String) : [] } : null;
    d.nid = d.objs.reduce(function (m, o) { return Math.max(m, o.id); }, 0) + 1;
    return d;
  }
  $('fIn').addEventListener('change', function () {
    var f = $('fIn').files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var j = null; try { j = JSON.parse(r.result); } catch (e) {}
      if (!valid(j)) { hint('사고 약도 작업 파일이 아닙니다', 3000); return; }
      use(adopt(j)); closeSheet(); hint('불러왔습니다', 2000);
    };
    r.readAsText(f);
  });

  /* ---------- 시작 ---------- */
  function use(d) {
    DOC = d; HIST = []; SEL = null; PLACE = null; $('bUndo').disabled = true;
    CELLS = {}; BASEKEY = '';
    resize();
    var v = d.view || {};
    V.cx = +v.cx || 0; V.cz = +v.cz || 0; V.rot = +v.rot || 0; V.s = clamp(+v.s || V.w / 55, SMIN, SMAX);
    selbar(); save(); draw();
    if (d.base.mode === 'tgis') loadIndex().then(function () {
      if (DOC === d && d.base.mode === 'tgis' && !covered()) { d.base.mode = 'tpl'; BASEKEY = ''; hint('이 자리는 도로 자료가 없어 틀 도로를 깔았습니다 — 「🛣 도로」에서 모양을 맞추세요', 6000); if (SHEET !== 'old') save(); draw(); }
    }).catch(function () {});
  }
  function hashPoint() {
    var m = {}; location.hash.slice(1).split('&').forEach(function (p) { var a = p.split('='); m[a[0]] = a[1]; });
    var lat = parseFloat(m.lat), lon = parseFloat(m.lon);
    return lat > 32 && lat < 40 && lon > 123 && lon < 133 ? [lat, lon] : null;
  }
  /* 사고조사(sago.html)에서 넘긴 일시 — 새 약도에만 쓴다 */
  function hashWhen() { var m = /[#&]when=(\d{4}-\d\d-\d\dT\d\d:\d\d)/.exec(location.hash); return m ? m[1] : ''; }
  function start() {
    var at = hashPoint(), old = null;
    try { var j = JSON.parse(sessionStorage.getItem(TMPKEY) || 'null'); if (valid(j)) old = adopt(j); } catch (e) {}
    var near = old && at && dist(P(old.c[1], old.c[0]), P(at[1], at[0])) < 30;
    if (old && (!at || near || !old.objs.length && !old.phase.list.length)) { if (at && !near) old = null; }
    else if (old) {
      var nb0 = blank(at), hw0 = hashWhen(); if (hw0) nb0.info.when = hw0;
      use(nb0);
      openSheet('old', '이전에 그리던 약도가 있습니다', '<p class="note">' + esc(old.info.place || old.c[0].toFixed(5) + ', ' + old.c[1].toFixed(5)) + ' · 대상 ' + old.objs.length + '개</p><div class="row"><button class="on" id="oKeep">이어서 그리기</button><button id="oNew">여기서 새로</button></div>');
      $('oKeep').onclick = function () { use(old); closeSheet(); };
      $('oNew').onclick = function () { closeSheet(); save(); };
      clearTimeout(saveT);
      return;
    }
    if (old) { use(old); return; }
    var nb = blank(at || LL([0, 0])), hw = hashWhen(); if (hw) nb.info.when = hw;
    use(nb);
    if (!at) hint('자리를 정하려면 지도에서 길게 눌러 「🚓 여기 사고 약도」를 누르세요', 6000);
    else hint('「🚗 차·사람」에서 고르고 도로를 누르세요', 4000);
  }

  $('nCar').onclick = function () { if (SHEET === 'car') closeSheet(); else sheetCar(); };
  $('nMark').onclick = function () { if (SHEET === 'mark') closeSheet(); else sheetMark(); };
  $('nSig').onclick = function () { if (SHEET === 'sig') closeSheet(); else sheetSig(); };
  $('nPhase').onclick = function () { if (SHEET === 'phase') closeSheet(); else sheetPhase(); };
  $('nBase').onclick = function () { if (SHEET === 'base') closeSheet(); else sheetBase(); };
  $('bInfo').onclick = function () { if (SHEET === 'info') closeSheet(); else sheetInfo(); };
  $('bRep').onclick = function () { if (SHEET === 'report') closeSheet(); else sheetReport(); };
  $('bSave').onclick = function () { if (SHEET === 'save') closeSheet(); else sheetSave(); };
  $('bUndo').onclick = undo; $('bUndo').disabled = true;
  $('vIn').onclick = function () { zoom(V.s * 1.45, V.w / 2, V.h / 2); };
  $('vOut').onclick = function () { zoom(V.s / 1.45, V.w / 2, V.h / 2); };
  $('vL').onclick = function () { V.rot -= 15 * D2R; commitView(); draw(); };
  $('vR').onclick = function () { V.rot += 15 * D2R; commitView(); draw(); };
  $('vUp').onclick = standUp;
  $('vN').onclick = function () { V.rot = 0; commitView(); draw(); };
  window.addEventListener('resize', function () { if (DOC) resize(); });
  window.addEventListener('pagehide', function () { if (SHEET !== 'old') saveNow(); });

  /* 지도에서 왔으면 「←」는 보던 지도로 돌아간다 */
  $('back').addEventListener('click', function (e) { if (history.length > 1 && document.referrer.indexOf(location.origin + location.pathname.replace(/[^/]*$/, '')) === 0) { e.preventDefault(); saveNow(); history.back(); } });
  /* 「🔎 조사」 — 이 약도의 자리·일시로 사고조사 쪽을 연다 */
  $('toSago').addEventListener('click', function () { if (DOC) { saveNow(); this.href = 'sago.html#lat=' + DOC.c[0].toFixed(6) + '&lon=' + DOC.c[1].toFixed(6) + '&when=' + DOC.info.when; } });
  /* 점검용 — 읽기만 */
  window.tgYakdo = {
    doc: function () { return DOC; }, view: function () { return V; }, base: function () { return base(); }, legend: function () { return legendLines(); },
    screen: function (q) { return T(V, q); }, sheet: function () { return sheetCanvas(); }, report: function () { return reportText(); }, reportImg: function () { return reportCanvas(); },
    plans: function (ids, when) { return planData().then(function () { var by = {}; sites().forEach(function (a) { by[a.id] = a; }); var dt = new Date(when.slice(0, 10) + 'T00:00:00'), t = when.slice(11, 13) + when.slice(14, 16); return ids.map(function (id) { var a = by[id]; return a.ksc ? kscPhases(a.x, dt, t) : planPhases(a.x, dt, t); }); }); },
    plan: function (no, when) { return planData().then(function () { var a = sites().filter(function (q) { return q.no === String(no); })[0]; var dt = new Date(when.slice(0, 10) + 'T00:00:00'), t = when.slice(11, 13) + when.slice(14, 16); return a.ksc ? kscPhases(a.x, dt, t) : planPhases(a.x, dt, t); }); }
  };
  start();
})();
