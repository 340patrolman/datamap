/* 데이터 압축지도 — 🛰 입체 지도(sky.html) v5 · 2027-01-02 · 형님 「모두진행」
   건물을 층수만큼 세우고, 큰길을 실측 속도로 칠하고, 그 속도에 맞춘 모의 차를 흘린다. 차는 신호 기록으로 어림한 색에 맞춰 정지선에 서고 줄을 선다(v2.457.0). 화면 갈래: 낮(처음) · 위성 · 밤 · 야간투시 · 열화상(온도가 아니라 사람 수).
   부분마다 켜고 끄기와 이용 조건 = data/sky/parts.json (on:false 면 단추도 자료 받기도 없다). 자료는 지도가 쓰는 파일 그대로이고 새로 구운 것은 길(data/sky/roads-six.json · roads/<구>.json)과 여섯 구 밖 건물(data/sky/bld), 높이(elv · hgt)다.
   밖으로 나가는 통신은 사람이 켠 것만: 위성(브이월드) · CCTV 영상(도로 관리기관) · 이 기기에 ITS 열쇠가 있을 때 CCTV 목록. 받은 영상·사진은 저장하지 않는다.
   그리는 도구 = MapLibre GL JS(js/vendor · BSD-3). 주소: sky.html#at=위도,경도(,확대,기울기,방향)&m=day|sat|night|nvg|heat */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, D = document.documentElement;
  var LS = function (k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var HOOK = window.SKY_TEST || {};
  (function () {   // 확인코드 — 지도와 같은 울타리(guide.html 과 같은 셈)
    var gv = LS('tg_map2d_gate'), gu = LS('tg_map2d_guest_until'), ok = HOOK.open || gv === '1' || gv === 'p' || (gv === 'g' && gu >= new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));
    if (!ok) { $('wait').innerHTML = '지도에서 확인코드를 먼저 넣어 주십시오.<br><br><a href="./">지도로 가기</a>'; throw new Error('gate'); }
  })();
  var PHONE = Math.min(screen.width, screen.height) < 820 || (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(min-width: 1200px)').matches);
  var GH = /github\.io$/.test(location.hostname), SITE = HOOK.site || '', REPO = function (r) { return HOOK.repo ? HOOK.repo.replace('{repo}', r) : '/' + r + '/'; };
  function J(u, o) { return fetch(u, o).then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + u); return r.json(); }); }
  var KX = 88800, KY = 111000, NOW = function () { return HOOK.now ? HOOK.now() : performance.now(); };
  var bldLL = function (x, z) { return [(x - 2438) / KX + 127.0077, 37.4917 - (z - 1743) / KY]; }, baseLL = function (x, z) { return [x / KX + 127.01, 37.49 - z / KY]; };
  var dist = function (a, b) { return Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY); };
  var EMPTY = { type: 'FeatureCollection', features: [] };
  var PARTS = {}, TERMS = [], on = { cars: true, sgs: true, cnt: true, foc: true, cctv: true, inc: true, name: true, sig: false, acc: false, pol: false, elv: false, bht: false };
  var PLACES = [['고속터미널', 37.5046, 127.0049, 15.9, 58, 24], ['서초역', 37.49182, 127.00764, 16.2, 60, -18], ['강남역', 37.4979, 127.0276, 16.2, 62, 28], ['예술의전당', 37.4806, 127.0131, 16, 58, 200], ['반포대교', 37.5085, 126.9985, 15.4, 62, 20], ['사당역', 37.4766, 126.9816, 16.1, 60, 0], ['잠실', 37.5133, 127.1001, 15.6, 62, -40], ['여의대방로', 37.5005, 126.928, 15.6, 60, 0]].slice(0, 7).concat([['광화문', 37.5728, 126.9769, 15.5, 62, 0], ['여의도', 37.5216, 126.9243, 15.5, 60, 40], ['홍대입구', 37.5566, 126.9237, 15.8, 60, 20], ['수유', 37.638, 127.0257, 15.2, 64, -30], ['노원', 37.6552, 127.0613, 15.6, 60, 20]]);

  /* ---------- 화면 갈래 ---------- */
  var inferno = ['#1b0c41', '#4a0c6b', '#781c6d', '#a52c60', '#cf4446', '#ed6925', '#fb9b06', '#f7d13d', '#fcffa4'];
  var hgt = function (stops) { return ['interpolate', ['linear'], ['get', 'h']].concat(stops); };
  var MODES = {
    day: { n: '낮', i: '☀️', cls: '', bg: '#eef3f8', water: '#8fd0f5', green: '#c5e8b7', minor: '#ffffff', major: '#ffffff', casing: '#c3cfdf', sky: ['#8ec9ff', '#e8f4ff', '#f6fbff'], bld: hgt([0, '#fffdf8', 12, '#fff1d6', 30, '#ffd9a8', 60, '#ffb9a0', 100, '#c9b6ff', 180, '#8ec5ff']), est: '#f3f1ec', light: { anchor: 'viewport', color: '#ffffff', intensity: 0.32, position: [1.3, 210, 35] }, cars: ['#ffffff', '#2563eb', '#ef4444', '#facc15', '#111827', '#cbd5e1', '#10b981'], glow: 0, spd: ['#e11d2e', '#ff9f1c', '#19b35b'] },
    sat: { n: '위성', i: '🛰', cls: '', bg: '#d9e2ec', water: null, green: null, minor: 'rgba(255,255,255,0)', major: 'rgba(255,255,255,.15)', casing: 'rgba(0,0,0,0)', sky: ['#7fbcf5', '#dcefff', '#f4faff'], bld: hgt([0, '#fbf6ec', 30, '#f4dfc0', 80, '#e6cfe0', 180, '#b9d2f0']), est: '#ece9e2', light: { anchor: 'viewport', color: '#fff', intensity: 0.35, position: [1.3, 210, 35] }, cars: ['#ffffff', '#3b82f6', '#ef4444', '#fde047', '#111827'], glow: 0, spd: ['#ff2038', '#ffb01f', '#22d36b'] },
    night: { n: '밤', i: '🌙', cls: 'dk', bg: '#0c1426', water: '#0d2b52', green: '#10291f', minor: '#1d2b47', major: '#2a3c60', casing: '#0a1120', sky: ['#050a18', '#16264a', '#1b2f59'], bld: hgt([0, '#22304f', 12, '#2f4270', 30, '#4b5a92', 60, '#7a6fb8', 100, '#c08fc4', 180, '#ffd08a']), est: '#1b2740', light: { anchor: 'viewport', color: '#e6ecff', intensity: 0.42, position: [1.2, 200, 30] }, cars: ['#8fa0c4', '#5d6d92', '#c9d3ea', '#3e4a69'], glow: 1, spd: ['#ff4d5e', '#ffb84d', '#37e08a'] },
    nvg: { n: '야간투시', i: '🔭', cls: 'nv', bg: '#041a0d', water: '#020d06', green: '#0c3a1c', minor: '#124a27', major: '#1a6b38', casing: '#03120a', sky: ['#010a05', '#0b3a1e', '#0e4a26'], bld: hgt([0, '#1d7a40', 20, '#2fa75a', 60, '#5fdc8a', 140, '#b8ffd0']), est: '#17632f', light: { anchor: 'viewport', color: '#d8ffe4', intensity: 0.55, position: [1.2, 200, 30] }, cars: ['#f0fff4'], glow: 1, spd: ['#eaffef', '#8ff0ae', '#3fae66'] },
    heat: { n: '열화상', i: '🌡', cls: 'ht', bg: '#12062a', water: '#0a0320', green: '#190a35', minor: '#2a1249', major: '#3d1a5c', casing: '#0d0420', sky: ['#070115', '#2b0d4a', '#3a1258'], bld: '#2a1048', est: '#2a1048', light: { anchor: 'viewport', color: '#fff', intensity: 0.4, position: [1.2, 200, 30] }, cars: ['#fffbe0'], glow: 1, spd: ['#ffffff', '#fbbf5a', '#9d4b8f'] }
  };
  var MODE = 'day';

  /* ---------- 지도 ---------- */
  var h0 = /[#&]at=(-?[\d.]+),(-?[\d.]+)(?:,([\d.]+))?(?:,([\d.]+))?(?:,(-?[\d.]+))?/.exec(location.hash), hm = /[#&]m=(\w+)/.exec(location.hash);
  var start = h0 ? { c: [+h0[2], +h0[1]], z: h0[3] ? +h0[3] : 16, p: h0[4] ? +h0[4] : 58, b: h0[5] ? +h0[5] : 20 } : { c: [PLACES[0][2], PLACES[0][1]], z: 15.9, p: 58, b: 24 };
  if (!(start.c[1] > 33 && start.c[1] < 38.7 && start.c[0] > 124.5 && start.c[0] < 132)) start = { c: [127.0049, 37.5046], z: 15.9, p: 58, b: 24 };
  if (hm && MODES[hm[1]]) MODE = hm[1];
  var map;
  try {
    map = new maplibregl.Map(Object.assign({ container: 'map', style: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': MODES[MODE].bg } }] }, center: start.c, zoom: start.z, pitch: start.p, bearing: start.b, minZoom: 9, maxZoom: 19.2, maxPitch: 78, attributionControl: false, pixelRatio: Math.min(window.devicePixelRatio || 1, PHONE ? 1.5 : 2), canvasContextAttributes: { antialias: !PHONE, preserveDrawingBuffer: !!HOOK.keep }, maxBounds: [[124.3, 32.8], [132.2, 38.9]], fadeDuration: 0 }, HOOK.map || {}));
  } catch (e) { if (HOOK.manual) console.log(e && e.stack || e); $('wait').innerHTML = '이 기기에서는 입체 화면을 그릴 수 없습니다.<br><br><a href="./">지도로 돌아가기</a>'; return; }
  var ready = false, API = window.tgSky = { map: map, on: on, modes: MODES };

  /* ---------- ⛰ 땅 높이 · 🏢 건물 높이 기록(v2.461.0 서초구 → v2.462.0 서울 전체) — 켤 때만 js/sky-elv.js 와 자료를 받는다. 끄면 그전 화면 그대로 ---------- */
  var ELV = null, ELP = null, elvOn = function () { return !!(ELV && ELV.live); }, elvZ = function (x, y) { return ELV && ELV.live ? ELV.z(x, y) : 0; }, scr = function (x) { return ELV && ELV.live ? ELV.pt(x) : map.project(x.p); };
  function elvGo() { var a = !!(on.elv && PARTS.elv), b = !!(on.bht && PARTS.bht); if (!ELV && !a && !b) return; ELP = ELP || new Promise(function (ok, no) { if (window.tgSkyElv) return ok(); var t = document.createElement('script'); t.src = SITE + 'js/sky-elv.js?v=2'; t.onload = ok; t.onerror = no; document.head.appendChild(t); }).then(function () { ELV = API.elv = window.tgSkyElv({ map: map, J: J, site: SITE, png: HOOK.png, mode: function () { return MODE; }, bld: function () { return BT; }, base: function () { return { bake: TB && TB.bake, on: Object.keys(TL).filter(function (k) { return TL[k] === 2 && k.indexOf('_') > 0; }) }; }, changed: function () { marks(true); say(); } }); });
    ELP.then(function () { return ELV.set(!!(on.elv && PARTS.elv), !!(on.bht && PARTS.bht)); }).then(function () { delete WAIT.elv; say(); }).catch(function (e) { API.err = String(e); if (!ELV) ELP = null; WAIT.elv = '높이 자료를 받지 못했습니다'; say(); }); }

  /* ---------- 바탕: 물·녹지·골목(전국 조각) ---------- */
  var TB = null, TL = {}, TN = 0;
  function tileUrl(k) { return (GH || HOOK.repo ? REPO('datamap-tiles') + 't/' : 'data/base/t/') + k + '.json?b=' + TB.bake; }
  function around() { var c = map.getCenter(), r = Math.min(9000, 2600 * Math.pow(2, 15.5 - map.getZoom()) + 1400); return { c: [c.lng, c.lat], r: r }; }
  function ring(a) { var x = a[0], z = a[1], o = [baseLL(x, z)]; for (var i = 2; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(baseLL(x, z)); } return o; }
  function closeR(r) { var a = r[0], b = r[r.length - 1]; if (a[0] !== b[0] || a[1] !== b[1]) r.push(a); return r; }
  function baseLoad() {
    if (!TB || map.getZoom() < 11.5) return; var A = around(), S = TB.size, x = (A.c[0] - 127.01) * KX, z = -(A.c[1] - 37.49) * KY, need = [];
    for (var i = Math.floor((x - A.r) / S); i <= Math.floor((x + A.r) / S); i++) for (var j = Math.floor((z - A.r) / S); j <= Math.floor((z + A.r) / S); j++) { var k = i + '_' + j; if (!TL[k] && TB.has[k]) need.push(k); }
    baseDrop(x, z, A.r);
    need.slice(0, 9).forEach(function (k) { TL[k] = 1; TN++; J(tileUrl(k)).then(function (t) {
      var w = [], g = [], m = [];
      (t.water || []).forEach(function (q) { w.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: q[1].map(function (r) { return closeR(ring(r)); }) } }); });
      (t.green || []).forEach(function (q) { g.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: q[2].map(function (r) { return closeR(ring(r)); }) } }); });
      Object.keys(t.roads || {}).forEach(function (c) { if ('fvc'.indexOf(c) < 0 && 'lmptsr'.indexOf(c) < 0) return; t.roads[c].forEach(function (q, i) { m.push({ type: 'Feature', properties: { k: c + i, w: { l: 7, m: 8, p: 6, t: 5, s: 5, r: 3, v: 2, c: 1.2, f: 1 }[c] || 2 }, geometry: { type: 'LineString', coordinates: ring(q.slice(2)) } }); }); });
      add('w_' + k, w, { type: 'fill', paint: { 'fill-color': '#8fd0f5' } }, 'z_water'); add('g_' + k, g, { type: 'fill', paint: { 'fill-color': '#c5e8b7' } }, 'z_green');
      add('m_' + k, m, { type: 'line', minzoom: 13, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, ['*', ['get', 'w'], 0.12], 19, ['*', ['get', 'w'], 4.4]] } }, 'z_minor'); TL[k] = 2; paintMode(); if (ELV) ELV.tun(k);
    }).catch(function () { TL[k] = 0; }).then(function () { TN--; }); });
  }
  function add(id, feats, layer, before) { if (map.getSource(id)) return; map.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: feats }, maxzoom: 14, tolerance: 0.25 }); map.addLayer(Object.assign({ id: id, source: id }, layer), before); }

  /* ---------- 건물(여섯 구 상자 = bld6 · 그 밖의 서울과 상자 안 빠진 건물 = sky/bld) ----------
     한 칸에 둘 다 있으면 bld6 다음에 sky/bld 를 잇는다 — 높이 기록(hgt)이 이 차례를 쓴다(tools/sky/hgt-bake.py tiles 와 짝). sky/bld 는 부분 끄기 `seoul` */
  var OVER = {}, BX = {}, BXY = false, BI = null, BT = {}, BN = 0, CELLS = {}, CELLK = {}, NBLD = 0;
  function bldLoad() {
    if (!BI || map.getZoom() < 13.6) return; var A = around(), R = Math.min(PHONE ? 2600 : 3800, A.r), x = (A.c[0] - 127.0077) * KX + 2438, z = -(A.c[1] - 37.4917) * KY + 1743, need = [];
    for (var i = Math.floor((x - R) / 2000); i <= Math.floor((x + R) / 2000); i++) for (var j = Math.floor((z - R) / 2000); j <= Math.floor((z + R) / 2000); j++) { var k = i + '_' + j; if (!BT[k] && (BI[k] || BX[k])) need.push([Math.hypot((i + 0.5) * 2000 - x, (j + 0.5) * 2000 - z), k]); }
    bldDrop(x, z, R); need.sort(function (a, b) { return a[0] - b[0]; }).slice(0, Math.max(0, 6 - BN)).forEach(function (n) { var k = n[1]; BT[k] = 1; BN++;
      Promise.all([BI[k] ? J(SITE + 'data/maps/bld6/c/' + k + '.json') : { buildings: [] }, BX[k] ? J(SITE + 'data/sky/bld/' + k + '.json') : null]).then(function (a) { var t = { buildings: a[0].buildings || [] };
        if (a[1]) t.buildings = t.buildings.concat(a[1].b.map(function (q) { var x = q[2], z = q[3], p = [[x / 2, z / 2]], i; for (i = 4; i < q.length; i += 2) { x += q[i]; z += q[i + 1]; p.push([x / 2, z / 2]); } if (q[1] === 1) BXY = true; return { p: p, lv: q[0], n: q[1] === 1 ? '' : q[1], y: q[1] === 1 ? 1 : 0 }; }));
        var hd = OVER[k] || [], F = t.buildings.filter(function (b, i) { b.i = i; return b.p && b.p.length > 2 && hd.indexOf(i) < 0; }).map(function (b) { var r = b.p.map(function (q) { return bldLL(q[0], q[1]); }), s = [0, 0]; r.forEach(function (q) { s[0] += q[0]; s[1] += q[1]; }); r.push(r[0]);
          return { type: 'Feature', properties: { h: b.lv ? b.lv * 3 : 9, lv: b.lv || 0, i: b.i, n: b.n || '', y: b.y || 0, g: cellOf([s[0] / b.p.length, s[1] / b.p.length]) }, geometry: { type: 'Polygon', coordinates: [r] } }; });
        BT[k] = { f: F }; NBLD += F.length; add('b_' + k, F, { type: 'fill-extrusion', minzoom: 13.4, paint: { 'fill-extrusion-color': '#fff', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.4, 0, 14.2, ['get', 'h']], 'fill-extrusion-vertical-gradient': true } }, 'z_bld'); paintBld('b_' + k); roofs(); cellSoon(); if (ELV) ELV.bld(k);
      }).catch(function () { BT[k] = 0; }).then(function () { BN--; bldLoad(); }); });
  }

  /* 서울을 돌아다니면 지나온 칸이 쌓여 그리기가 느려진다 — 보는 범위에서 2.5km 넘게 벗어난 칸을 먼 것부터 비운다(돌아오면 브라우저가 둔 것을 다시 읽는다) */
  function bldDrop(x, z, R) { var K = Object.keys(BT).filter(function (k) { return BT[k] && BT[k].f; }), top = PHONE ? 16 : 26; if (K.length <= top) return; K.map(function (k) { var q = k.split('_'); return [Math.max(Math.abs((+q[0] + 0.5) * 2000 - x), Math.abs((+q[1] + 0.5) * 2000 - z)), k]; }).filter(function (a) { return a[0] > R + 3500; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, K.length - top).forEach(function (a) { var k = a[1]; ['r_' + k, 'b_' + k].forEach(function (l) { if (map.getLayer(l)) map.removeLayer(l); }); if (map.getSource('b_' + k)) map.removeSource('b_' + k); NBLD -= BT[k].f.length; BT[k] = 0; }); }
  function baseDrop(x, z, r) { Object.keys(TL).forEach(function (k) { if (TL[k] !== 2 || k.indexOf('_') < 0) return; var q = k.split('_'), S = TB.size; if (Math.max(Math.abs((+q[0] + 0.5) * S - x), Math.abs((+q[1] + 0.5) * S - z)) < r + S * 1.5 + 4000) return; ['w_', 'g_', 'm_'].forEach(function (p) { if (map.getLayer(p + k)) map.removeLayer(p + k); if (map.getSource(p + k)) map.removeSource(p + k); }); TL[k] = 0; }); }

  /* ---------- 사람 수(250m 칸 · 열화상) ---------- */
  var PG = {}, REG = null, MAN = {}, HOUR = new Date().getHours(), WE = [0, 6].indexOf(new Date().getDay()) >= 0, PMAX = 1;
  function gusNear(layer) {   // 보이는 자리의 시군구 가운데 그 층이 있는 곳
    if (!REG) REG = J(SITE + 'data/regions.json').then(function (r) { return r.regions; }); var A = around(), dx = A.r / KX, dy = A.r / KY, b = [A.c[0] - dx, A.c[1] - dy, A.c[0] + dx, A.c[1] + dy], hit = function (x) { return x && x[0] < b[2] && x[2] > b[0] && x[1] < b[3] && x[3] > b[1]; };
    return REG.then(function (R) { var reps = {}; R.forEach(function (r) { if (hit(r.box)) reps[r.repo] = 1; }); return Promise.all(Object.keys(reps).map(function (p) { MAN[p] = MAN[p] || J(REPO(p) + 'manifest.json'); return MAN[p].then(function (m) { return m.gus.filter(function (g) { return hit(g.box) && (g.bytes || {})[layer]; }).map(function (g) { return { gu: g.gu, repo: p }; }); }).catch(function () { MAN[p] = null; return []; }); })); }).then(function (a) { return [].concat.apply([], a); });
  }
  var ck = function (p) { return Math.round((p[1] - 37.4) * KY / 250) + ',' + Math.round((p[0] - 126.8) * KX / 250); };
  function cellOf(p) { var a = Math.round((p[1] - 37.4) * KY / 250), b = Math.round((p[0] - 126.8) * KX / 250), best = '', bd = 1e9; for (var i = -1; i < 2; i++) for (var j = -1; j < 2; j++) (CELLK[(a + i) + ',' + (b + j)] || []).forEach(function (c) { var d = Math.max(Math.abs(c.p[0] - p[0]) * KX, Math.abs(c.p[1] - p[1]) * KY); if (d < bd) { bd = d; best = c.id; } }); return bd < 190 ? best : ''; }
  function peopleLoad() {
    if (MODE !== 'heat') return; gusNear('live250').then(function (L) { return Promise.all(L.filter(function (g) { return !PG[g.gu]; }).map(function (g) { PG[g.gu] = 1; var u = REPO(g.repo) + 'r/' + g.gu + '/';
      return Promise.all([J(u + 'live250.json'), J(u + 'grid.json')]).then(function (a) { PG.src = a[0].source; a[1].cells.forEach(function (c) { var v = a[0].cells[c[0]]; if (!v || CELLS[c[0]]) return; var o = CELLS[c[0]] = { id: c[0], p: [c[2], c[1]], wd: v.wd, we: v.we }, k = ck(o.p); (CELLK[k] = CELLK[k] || []).push(o); }); PG[g.gu] = 2; }).catch(function () { PG[g.gu] = 0; }); })).then(function (r) { if (r.length) { regrid(); heatPaint(); } }); });
  }
  function regrid() { Object.keys(BT).forEach(function (k) { var t = BT[k]; if (!t || !t.f) return; t.f.forEach(function (f) { if (f.properties.g) return; var r = f.geometry.coordinates[0], s = [0, 0], n = r.length - 1; for (var i = 0; i < n; i++) { s[0] += r[i][0]; s[1] += r[i][1]; } f.properties.g = cellOf([s[0] / n, s[1] / n]); }); var S = map.getSource('b_' + k); if (S) S.setData({ type: 'FeatureCollection', features: t.f }); });
    map.getSource('cells').setData({ type: 'FeatureCollection', features: Object.keys(CELLS).map(function (k) { var c = CELLS[k], a = 125 / KX, b = 125 / KY, p = c.p; return { type: 'Feature', properties: { g: k }, geometry: { type: 'Polygon', coordinates: [[[p[0] - a, p[1] - b], [p[0] + a, p[1] - b], [p[0] + a, p[1] + b], [p[0] - a, p[1] + b], [p[0] - a, p[1] - b]]] } }; }) }); }
  var val = function (c) { return (WE ? c.we : c.wd)[HOUR] || 0; };
  function heatCol(v) { var t = Math.max(0, Math.min(1, Math.log(1 + v) / Math.log(1 + 6000))); t = Math.max(0, (t - 0.45) / 0.55); var x = t * (inferno.length - 1), i = Math.min(inferno.length - 2, Math.floor(x)), f = x - i, a = inferno[i], b = inferno[i + 1], o = '#'; for (var k = 1; k < 7; k += 2) { var p = parseInt(a.substr(k, 2), 16), q = parseInt(b.substr(k, 2), 16); o += ('0' + Math.round(p + (q - p) * f).toString(16)).slice(-2); } return o; }
  var HEX = null, cellT = 0;
  function heatPaint() { var ids = Object.keys(CELLS); if (!ids.length) { HEX = null; return; } HEX = ['match', ['get', 'g']]; ids.forEach(function (k) { HEX.push(k, heatCol(val(CELLS[k]))); }); HEX.push('#4b5066'); if (MODE === 'heat') { Object.keys(BT).forEach(function (k) { if (map.getLayer('b_' + k)) paintBld('b_' + k); }); map.setPaintProperty('cells', 'fill-color', HEX); } say(); }
  function cellSoon() { if (MODE !== 'heat') return; clearTimeout(cellT); cellT = setTimeout(regrid, 400); }

  /* ---------- 큰길과 실측 속도 ---------- */
  var RD = null, SPD = null, LK = {}, OUT = {};
  function pts(l) { var x = l[8], y = l[9], o = [[x / 1e5, y / 1e5]]; for (var i = 10; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; o.push([x / 1e5, y / 1e5]); } return o; }
  var fresh = function () { return SPD && !HOOK.stale && (HOOK.anyAge || Date.now() / 1000 - SPD.at <= 1200); };
  /* 실측이 묵었을 때(20분 넘음 — 수집기가 멈춘 동안) 화면이 비지 않게 「평소 속도」로 대신한다(형님 2026-12-29 「진행하자」 · parts `nrm`).
     평소 속도 = data/spd-normal-six(ITS 를 약 10분마다 쌓은 것의 요일 갈래 × 시 가운데값 · 공휴일은 따로 가리지 않고 요일로만 고른다). 보는 자리의 구 파일만 받는다.
     지금 실측이 아니라는 글을 화면에서 빼지 않는다. 실측이 다시 오면 바로 실측으로 돌아간다 */
  var NR = { m: null, idx: null, idxP: null, gu: {}, key: '', f: null };
  var SM = function () { return fresh() ? SPD.m : NR.m; }, HAVE = function () { return !!SM(); }, NRON = function () { return !fresh() && !!NR.m; };
  function nrEnsure() { var f = !!fresh(); if (NR.f !== null && NR.f !== f && RD) { NR.f = f; roads(); seed(true); say(); } NR.f = f; if (!SPD || f || PARTS.nrm === false || !map || NR.bad && Date.now() - NR.bad < 15000) return;   /* 받다 끊긴 구가 있으면 20초 뒤 다시 받는다 — 전에는 그 시각이 지날 때까지 다시 안 받아 길 색·차가 빈 채였다(2026-12-30) */
    var c = map.getCenter(), d = new Date(Date.now() + 324e5), w = d.getUTCDay(), key = (w === 0 ? 3 : w === 6 ? 2 : w === 5 ? 1 : 0) + '-' + d.getUTCHours();
    NR.idxP = NR.idxP || J(SITE + 'data/spd-normal-six/index.json').then(function (j) { NR.idx = j; }).catch(function () { NR.idxP = null; });
    NR.idxP.then(function () { if (!NR.idx) return; var P = [], G = [], mg = 0.02; Object.keys(NR.idx.gu || {}).forEach(function (g) { var b = NR.idx.gu[g].bbox; if (c.lng < b[0] - mg || c.lng > b[2] + mg || c.lat < b[1] - mg || c.lat > b[3] + mg) return; if (!NR.gu[g]) NR.gu[g] = J(SITE + 'data/' + NR.idx.gu[g].file).catch(function () { NR.gu[g] = null; return null; }); P.push(NR.gu[g]); G.push(g); });
      var k2 = key + '|' + G.join(); if (NR.key === k2) return; Promise.all(P).then(function (A) { if (NR.key === k2) return; var m = {}, n = 0; A.forEach(function (j) { if (!j || !j.links) return; Object.keys(j.links).forEach(function (id) { var x = j.links[id][key]; if (x && x[0] > 0) { m[id] = x[0]; n++; } }); }); var bad = A.some(function (j) { return !j; }); NR.key = bad ? '' : k2; NR.bad = bad ? Date.now() : 0; if (bad) setTimeout(nrEnsure, 20000); NR.m = n ? m : null; NR.n = n; if (RD && !fresh()) { roads(); seed(true); } say(); }); });
  }
  function grade(v, g) { return g <= 2 ? (v < 40 ? 0 : v < 70 ? 1 : 2) : (v < 15 ? 0 : v < 30 ? 1 : 2); }   // 지도의 소통 색(spdCol)과 같은 선
  function roads() {
    /* 서울 길을 한꺼번에 넘기면 받을 때마다 화면이 멈칫한다 — 보는 자리 둘레만 넘기고, 3km 넘게 옮기면 다시 넘긴다 */
    var A = around(), rr = Math.max(9000, A.r * 2.6), C = roads.c = A.c; roads.r = rr;
    var F = RD.links.filter(function (l) { return dist(LK[l[0]].p[0], C) < rr; }).map(function (l) { var S0 = SM(), v = S0 ? S0[l[0]] : null; return { type: 'Feature', properties: { id: l[0], g: l[3], w: l[4], o: LK[l[0]].sh, t: l[7], c: v == null ? 9 : grade(v, l[3]) }, geometry: { type: 'LineString', coordinates: LK[l[0]].p } }; });
    map.getSource('rd').setData({ type: 'FeatureCollection', features: F });
  }
  function speedLoad() { return J(SITE + 'data/live-spd-six.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(function (s) { if (SPD && SPD.at === s.at) { nrEnsure(); return; } SPD = s; if (RD) { roads(); seed(true); } nrEnsure(); say(); }).catch(function () {}); }
  function rdPaint() { var M = MODES[MODE], ln = MODE === 'day' ? '#ffffff' : MODE === 'sat' ? '#ffffff' : MODE === 'nvg' ? '#0d5a2c' : MODE === 'heat' ? '#6d3a86' : '#8ea3cf', wz = function (a, b) { return ['interpolate', ['exponential', 2], ['zoom'], 11, ['*', ['get', 'w'], a], 19, ['*', ['get', 'w'], b]]; };
    map.setPaintProperty('rd0', 'line-color', M.casing); map.setPaintProperty('rd1', 'line-color', ['match', ['get', 'c'], 0, M.spd[0], 1, M.spd[1], 2, M.spd[2], M.major]);
    map.setPaintProperty('rd0', 'line-width', wz(0.13, 33)); map.setPaintProperty('rd1', 'line-width', wz(0.1, 26.2)); map.setPaintProperty('rd1', 'line-opacity', FOC ? 0.4 : MODE === 'sat' ? 0.72 : MODE === 'day' ? 0.86 : 0.8);
    ['rd0', 'rd1'].forEach(function (k) { map.setPaintProperty(k, 'line-offset', wz2('o', 8.45)); }); map.setPaintProperty('ln', 'line-color', ['case', ['==', ['get', 'y'], 1], MODE === 'nvg' ? '#c9ffd8' : MODE === 'heat' ? '#fbbf5a' : '#ffd21f', ln]); map.setPaintProperty('ln', 'line-offset', wz2('o', 8.45)); map.setPaintProperty('ln', 'line-width', wz2('m', 8.45)); }
  function wz2(k, b) { return ['interpolate', ['exponential', 2], ['zoom'], 11, ['*', ['get', k], b / 256], 19, ['*', ['get', k], b]]; }   // 줌 19 에서 1m = 8.45화소(위도 37.5)
  var lnC = null;
  function lanes(force) {   // 차선 — 가까이 볼 때만, 차로 수와 3.1m 폭으로 어림해 그린다. 노란 선 = 가운데 쪽
    if (!RD || !ready) return; var z = map.getZoom(), S = map.getSource('ln'); if (z < 16.4) { if (lnC) { lnC = null; S.setData(EMPTY); } return; } var c = map.getCenter(), C = [c.lng, c.lat]; if (!force && lnC && dist(lnC, C) < 260) return; lnC = C; var F = [];
    Object.keys(LK).forEach(function (k) { var L = LK[k], R = 900; if (L.g > 6 || L.ty === 4 || Math.abs(L.p[0][1] - C[1]) * KY > R + L.len || Math.abs(L.p[0][0] - C[0]) * KX > R + L.len) return; for (var i = 0; i < L.ln; i++) { if (!i && !L.sh) continue; F.push({ type: 'Feature', properties: { o: (i - L.ln / 2) * 3.1 + L.sh + (i ? 0 : 0.15), y: i ? 0 : 1, m: i ? 0.17 : 0.26 }, geometry: { type: 'LineString', coordinates: L.p } }); } });
    S.setData({ type: 'FeatureCollection', features: F });
  }

  /* ---------- 모의 차 — 실측 속도가 있는 길에만, 그 속도로. 대수와 자리는 실제가 아니다 ---------- */
  var CAR = [], CMAX = PHONE ? 420 : 1300, CR = PHONE ? 900 : 1500, ORG = null, lastT = 0, seedC = null, FOL = null, SIM = 1;
  /* 여섯 구 밖 서울 길 — 지금 보는 자리에 걸친 구만 받아 잇는다(구 하나 압축 4~90KB). 마디 차례는 그 폴더 안에서만 같아서 앞에 s 를 붙여 여섯 구 마디와 섞이지 않게 한다 */
  var RI = null, RS = {}, NM2 = null;
  function roadMore() { if (!RD) return; var A = around(); if (roads.c && (dist(roads.c, A.c) > 3000 || A.r * 2.6 > roads.r * 1.2)) roads(); if (!RI || map.getZoom() < 12.2) return; var r = Math.min(A.r, 5200), c = A.c; RI.forEach(function (g) { var b = g.box; if (RS[g.gu] || c[0] < b[0] - r / KX || c[0] > b[2] + r / KX || c[1] < b[1] - r / KY || c[1] > b[3] + r / KY) return; RS[g.gu] = 1; namesMore();
    J(SITE + 'data/sky/roads/' + g.gu + '.json').then(function (q) { q.links.forEach(function (l) { l[1] = 's' + l[1]; l[2] = 's' + l[2]; }); prep(q); RD.links = RD.links.concat(q.links); roads(); lanes(true); seed(true); }).catch(function () { RS[g.gu] = 0; }); }); }
  function namesMore() { if (!RI) return Promise.resolve(); return NM2 = NM2 || J(SITE + 'data/sky/names-seoul.json').then(function (i) { nameAdd(i.items); if (FL) { FL = FLP = null; } marks(true); }).catch(function () { NM2 = null; }); }
  function prep(RD) { RD.links.forEach(function (l, j) { var p = pts(l), q = [0], i; for (i = 1; i < p.length; i++) q.push(q[i - 1] + dist(p[i - 1], p[i])); LK[l[0]] = { id: l[0], a: l[1], b: l[2], g: l[3], ln: l[4], lim: l[5], sh: ((RD.shift || [])[j] || 0) / 10, n: RD.names[l[6]], ty: l[7], p: p, q: q, len: q[q.length - 1] }; (OUT[l[1]] = OUT[l[1]] || []).push(l[0]); NP[l[1]] = p[0]; NP[l[2]] = p[p.length - 1]; }); }
  function at(L, s) { var q = L.q, i = 1; while (i < q.length - 1 && q[i] < s) i++; var a = L.p[i - 1], b = L.p[i], d = q[i] - q[i - 1] || 1, f = Math.max(0, Math.min(1, (s - q[i - 1]) / d)); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, h: Math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) }; }
  var vOf = function (id) { var S = SM(); return S && S[id] || 0; };
  /* 실측 속도가 없는 길(ITS 가 값을 안 주는 길 · 여섯 구 길의 약 70%)에도 차를 놓는다 — 신호 접근로 86곳 가운데 55곳이 비어 「신호대로 안 움직여 보인다」(형님 2026-12-29).
     속도는 어림이다: 가까이에 같은 이름 길의 실측이 있으면 그 평균(길이 무게), 없으면 제한속도(없으면 30 · 50 넘으면 50)의 절반. 길 색은 실측이 있는 길에만 칠한다 — 화면 글에 밝힌다 */
  var vL = function (L) { var S = SM(); return S ? S[L.id] || L.ve || 0 : 0; };
  var seedR = 0, viewR = function () { var z = map.getZoom(); return Math.max(520, Math.min(CR, 800 * Math.pow(2, 17 - z))); };
  var NEAR = [];
  function seed(force) {
    if (!RD || !PARTS.cars) return; var c = map.getCenter(), C = [c.lng, c.lat]; var VR = viewR(); if (!force && seedC && dist(seedC, C) < seedR * 0.35 && VR > seedR * 0.7 && VR < seedR * 1.45) return; seedC = C; seedR = VR; NEAR = []; EDGE = []; var W = 0, WE = 0, NM = {}, LOC = [], XR = VR * 1.5, est = PARTS.est !== false && HAVE(); nrEnsure();
    /* 차는 보이는 범위(VR · 당길수록 좁게)에만 놓는다 — 넓게 뿌리면 교차로 둘레가 성겨 신호에 서는 줄이 안 보인다 */
    Object.keys(LK).forEach(function (k) { var L = LK[k]; L.ve = 0; if (L.ty === 4 || L.len < 8 || L.g > 6 || dist(L.p[0], C) > XR && dist(L.p[L.p.length - 1], C) > XR) return; LOC.push(L); var v = vOf(k); if (v && L.n) { var o = NM[L.n] = NM[L.n] || [0, 0]; o[0] += v * L.len; o[1] += L.len; } });
    LOC.forEach(function (L) { var v = vOf(L.id), f = 1; if (!v) { if (!est) return; var o = L.n && NM[L.n]; if (o) { v = o[0] / o[1]; f = 0.8; } else { v = Math.max(10, Math.min(L.lim || 30, 50) * 0.5); f = 0.45; } L.ve = v; } var d0 = dist(L.p[0], C), d1 = dist(L.p[L.p.length - 1], C); if (d0 > VR && d1 > VR) return; var w = f * L.len * L.ln / (7 + v / 3.6 * 1.6); W += w; NEAR.push([W, L]); if (d0 > VR * 0.85 && d1 < d0) { WE += f * L.ln * v; EDGE.push([WE, L]); } });
    sgEnsure(C);
    var n = Math.min(CMAX, Math.round(W)), keep = CAR.filter(function (q) { return q === FOL || vL(q.L) && dist([q.x, q.y], C) < XR; }).slice(0, n); if (FOL && keep.indexOf(FOL) < 0) keep.unshift(FOL); CAR = keep; while (CAR.length < n) CAR.push(spawn({}));
  }
  var RND = HOOK.rnd || Math.random;
  /* 차가 화면 한가운데서 사라졌다 불쑥 나타나지 않게(형님 2026-12-29 「차량들이 계속 보여야」) — 길이 끝나거나 범위를 벗어나 없어진 차는 범위 가장자리에서 안쪽으로 들어오는 길의 들머리에 다시 놓는다. 처음 채울 때와 화면을 옮겨 모자랄 때만 아무 자리에 놓는다 */
  var EDGE = [];
  function respawn(q) { if (!EDGE.length) return spawn(q); var r = RND() * EDGE[EDGE.length - 1][0], a = 0, b = EDGE.length - 1; while (a < b) { var m = (a + b) >> 1; if (EDGE[m][0] < r) a = m + 1; else b = m; } spawn(q); q.L = EDGE[a][1]; q.s = RND() * Math.min(q.L.len * 0.3, 25); q.k = Math.floor(RND() * q.L.ln); return q; }
  function spawn(q) { var r = RND() * NEAR[NEAR.length - 1][0], a = 0, b = NEAR.length - 1; while (a < b) { var m = (a + b) >> 1; if (NEAR[m][0] < r) a = m + 1; else b = m; } q.L = NEAR[a][1]; q.s = RND() * q.L.len; q.k = Math.floor(RND() * q.L.ln); q.c = q.c == null ? Math.floor(RND() * 1e6) : q.c; q.f = 0.88 + RND() * 0.24; q.o = null; q.big = q.big == null ? RND() < 0.07 : q.big; q.N = undefined; q.v = null; q.w = 0; q.ld = null; return q; }
  function next(q) { var L = q.L, h = at(L, L.len).h, C = (OUT[L.b] || []).map(function (i) { return LK[i]; }).filter(function (N) { return vL(N) && N.ty !== 4; }).map(function (N) { var t = Math.abs(((at(N, 0.1).h - h) * 180 / Math.PI + 540) % 360 - 180); return [t, N]; }).sort(function (a, b) { return a[0] - b[0]; }); var C2 = C.filter(function (x) { return x[0] < 125; }); if (C2.length) C = C2; else C = C.slice(0, 1);
    if (!C.length) return null; var i = C.length > 1 && RND() < 0.22 ? 1 + Math.floor(RND() * (C.length - 1)) : 0; return C[i][1]; }
  /* 다음에 갈 길을 길에 들어설 때 미리 고른다 — 좌회전·직진·우회전을 알아야 어느 신호를 볼지 안다. 좌회전은 가운데 쪽 차로, 우회전은 바깥 차로로 */
  function plan(q) { var N = next(q) || null; q.N = N; q.tn = 'S'; if (!N) return; var t = ((at(N, Math.min(N.len, 12)).h - endH(q.L)) * 180 / Math.PI + 540) % 360 - 180; q.tn = t < -40 ? 'L' : t > 40 ? 'R' : 'S'; if (q.tn === 'L') q.k = 0; else if (q.tn === 'R') q.k = q.L.ln - 1; }
  /* 한 걸음 — 앞차와 6.6m(큰 차 10.5m) 띄우고, 신호가 적색이면 정지선에 서고, 다음 길 들머리에 선 차가 있으면 교차로에 들어가지 않는다(6초 넘게 막히면 들어간다 · 서로 물려 영영 서는 것 막기)
     빠르기는 「설 자리까지 남은 거리」로 줄인다(감속 3m/s² · 가속 2.4m/s²). 모두 모의이고 실제 차의 자리가 아니다 */
  function step(dt) {
    var dead = [], sg = sgOn(), now = WALL() / 1000, B = {}, TAIL = {}, i;
    CAR.forEach(function (q) { if (q.N === undefined) plan(q); var k = q.L.id + '_' + q.k; (B[k] = B[k] || []).push(q); });
    Object.keys(B).forEach(function (k) { var A = B[k].sort(function (a, b) { return b.s - a.s; }); TAIL[k] = A[A.length - 1]; for (i = 0; i < A.length; i++) A[i].ld = i ? A[i - 1] : null; });
    CAR.forEach(function (q) { var L = q.L, vm = vL(L) / 3.6; if (!vm) { dead.push(q); return; }
      var A = sg ? sgApp(L) : null, vc = (A ? sgCruise(L, A, vm) : vm) * q.f, lim = 1e9;
      if (q.ld) lim = q.ld.s - (q.ld.big ? 10.5 : 6.6);
      if (A && q.s <= A.st + 1 && A.st - q.s < 90) { var c = sgCol(A, q.tn, now), v0 = q.v || 0; if (c === 0 || (c === 1 && A.st - q.s > v0 * v0 / 7 + 2)) lim = Math.min(lim, A.st - 2.6); }
      if (q.N) { var tk = TAIL[q.N.id + '_' + Math.min(q.k, q.N.ln - 1)]; if (tk && tk !== q && tk.s < 7 && (tk.v || 0) < 1) { if (q.s > L.len - 3) q.w = (q.w || 0) + dt; if ((q.w || 0) < 6) lim = Math.min(lim, L.len - 0.5); } else q.w = 0; }
      var d = lim - q.s, va = d <= 0.2 ? 0 : Math.min(vc, Math.sqrt(6 * d)); q.v = q.v == null || va < q.v ? va : Math.min(va, q.v + 2.4 * dt); q.s += q.v * dt; var v = q.v;
      var g = 0; while (q.s > q.L.len && g++ < 6) { var N = q.N; if (N && !vL(N)) { plan(q); N = q.N; } if (!N) { dead.push(q); break; } q.s -= q.L.len; q.L = N; if (q.k >= N.ln) q.k = N.ln - 1; q.w = 0; plan(q); }
      var p = at(q.L, Math.min(q.s, q.L.len)), o = (q.k - (q.L.ln - 1) / 2) * 3.1 + q.L.sh; q.o = q.o == null ? o : q.o + (o - q.o) * Math.min(1, dt * 1.2);
      if (q.h == null) q.h = p.h; var dh = Math.atan2(Math.sin(p.h - q.h), Math.cos(p.h - q.h)); q.h += dh * Math.min(1, dt * Math.max(2.5, v * 0.45)); q.x = p.x + Math.cos(p.h) * q.o / KX; q.y = p.y - Math.sin(p.h) * q.o / KY; });
    dead.forEach(function (q) { if (q === FOL) follow(null); if (NEAR.length) { respawn(q); q.h = null; q.o = null; q.x = null; } });
  }
  /* 직접 그리는 층 — 차 한 대가 상자 둘(차체·지붕), 한 번에 그린다(WebGL2 instancing) */
  var carLayer = { id: 'cars', type: 'custom', renderingMode: '3d',
    onAdd: function (m, gl) {
      var sh = function (t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      var P = this.P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec4 p; in vec3 n; in vec4 a; in vec4 c; uniform mat4 M; uniform float U; uniform float K; out vec4 v; out float e;\nvoid main(){ float s=sin(a.z), k=cos(a.z); vec3 q=p.xyz*vec3(a.w,a.w>1.5?2.3:1.,a.w>1.5?1.9:1.)*vec3(a.w>1.5?.62:1.,1.,1.)*K; vec2 r=vec2(q.x*k+q.y*s, -q.x*s+q.y*k); vec3 w=vec3((a.x+r.x)*U, -(a.y+r.y)*U, (q.z+c.w)*U); gl_Position=M*vec4(w,1.); vec3 N=vec3(n.x*k+n.y*s,-n.x*s+n.y*k,n.z); float l=.62+.38*max(0.,dot(N,normalize(vec3(-.45,-.35,.82)))); v=vec4(c.rgb*l*(p.w>.5?.55:1.),1.); e=p.y; }'));
      gl.attachShader(P, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; in vec4 v; in float e; uniform float G; out vec4 o;\nvoid main(){ vec3 c=v.rgb; if(G>.5){ c*=1.2; if(e>2.2) c=vec3(1.,.97,.82); if(e<-2.2) c=vec3(1.,.16,.12); } o=vec4(min(c,1.),1.); }')); gl.linkProgram(P);
      var V = [], box = function (x, y0, y1, z0, z1, t) { var q = [[-x, y0, z0], [x, y0, z0], [x, y1, z0], [-x, y1, z0], [-x, y0, z1], [x, y0, z1], [x, y1, z1], [-x, y1, z1]]; [[4, 5, 6, 7, 0, 0, 1], [0, 1, 5, 4, 0, -1, 0], [2, 3, 7, 6, 0, 1, 0], [1, 2, 6, 5, 1, 0, 0], [3, 0, 4, 7, -1, 0, 0]].forEach(function (f) { [0, 1, 2, 0, 2, 3].forEach(function (i) { V.push(q[f[i]][0], q[f[i]][1], q[f[i]][2], t, f[4], f[5], f[6]); }); }); };
      box(0.95, -2.25, 2.25, 0.25, 0.95, 0); box(0.8, -1.5, 0.75, 0.95, 1.5, 1); this.nv = V.length / 7;
      this.va = gl.createVertexArray(); gl.bindVertexArray(this.va); var B = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, B); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
      var lp = gl.getAttribLocation(P, 'p'), ln = gl.getAttribLocation(P, 'n'), la = gl.getAttribLocation(P, 'a'), lc = gl.getAttribLocation(P, 'c'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(ln); gl.vertexAttribPointer(ln, 3, gl.FLOAT, false, 28, 16);
      this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(la, 1); gl.enableVertexAttribArray(lc); gl.vertexAttribPointer(lc, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(lc, 1); gl.bindVertexArray(null);
      /* 밤 불빛 — 앞은 전조등, 뒤는 미등. 길 위에 빛을 더해 그린다 */
      var Q = this.Q = gl.createProgram(); gl.attachShader(Q, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec4 p; in vec4 a; in vec4 c; uniform mat4 M; uniform float U; uniform float K; out vec3 v;\nvoid main(){ float s=sin(a.z), k=cos(a.z), b=a.w>1.5?1.35:1.; vec2 q=p.xy*vec2(1.,b)*K; vec2 r=vec2(q.x*k+q.y*s, -q.x*s+q.y*k); gl_Position=M*vec4((a.x+r.x)*U, -(a.y+r.y)*U, (p.z*K+c.w)*U, 1.); v=vec3(p.x, p.w, p.y); }'));
      gl.attachShader(Q, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; in vec3 v; uniform float G; out vec4 o;\nvoid main(){ float w=max(0.,1.-abs(v.x)/1.9), l=v.y; vec3 c=v.z>0.?vec3(1.,.93,.72)*.62:vec3(1.,.13,.1)*.95; if(G>1.5) c=vec3(.55,1.,.7)*.6; o=vec4(c*w*l*l,0.); }')); gl.linkProgram(Q);
      var L = [], qd = function (x0, y0, a0, x1, y1, a1) { [[-x0, y0, a0], [x0, y0, a0], [x1, y1, a1], [-x0, y0, a0], [x1, y1, a1], [-x1, y1, a1]].forEach(function (g) { L.push(g[0], g[1], 0.3, g[2]); }); }; qd(1.1, 2.1, 1, 1.9, 11, 0); qd(1.2, -2.2, 1, 1.7, -4.8, 0); this.nq = L.length / 4;
      this.vq = gl.createVertexArray(); gl.bindVertexArray(this.vq); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.STATIC_DRAW); var qp = gl.getAttribLocation(Q, 'p'), qa = gl.getAttribLocation(Q, 'a'), qc = gl.getAttribLocation(Q, 'c'); gl.enableVertexAttribArray(qp); gl.vertexAttribPointer(qp, 4, gl.FLOAT, false, 16, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.enableVertexAttribArray(qa); gl.vertexAttribPointer(qa, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(qa, 1); gl.enableVertexAttribArray(qc); gl.vertexAttribPointer(qc, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(qc, 1); gl.bindVertexArray(null);
      this.w = { M: gl.getUniformLocation(Q, 'M'), U: gl.getUniformLocation(Q, 'U'), K: gl.getUniformLocation(Q, 'K'), G: gl.getUniformLocation(Q, 'G') };
      this.u = { M: gl.getUniformLocation(P, 'M'), U: gl.getUniformLocation(P, 'U'), K: gl.getUniformLocation(P, 'K'), G: gl.getUniformLocation(P, 'G') }; this.buf = new Float32Array(CMAX * 8 + 80);
    },
    render: function (gl, args) {
      if (!on.cars || !CAR.length || map.getZoom() < 14) return; var c = map.getCenter(), o = maplibregl.MercatorCoordinate.fromLngLat(c, 0), U = o.meterInMercatorCoordinateUnits(), F = this.buf, M = MODES[MODE], P = M.pal || (M.pal = M.cars.map(function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); })), n = 0, up = elvOn(), kx = Math.cos(c.lat * Math.PI / 180) * 111319.49, ky = 111319.49;
      CAR.forEach(function (q) { if (q.x == null || n >= CMAX) return; var p = P[q.c % P.length], k = n * 8; F[k] = (q.x - c.lng) * kx; F[k + 1] = (q.y - c.lat) * ky; F[k + 2] = q.h; F[k + 3] = q.big ? 1.62 : 1; F[k + 4] = q === FOL ? 1 : p[0]; F[k + 5] = q === FOL ? 0.16 : p[1]; F[k + 6] = q === FOL ? 0.55 : p[2]; F[k + 7] = up ? elvZ(q.x, q.y) + 0.3 : 0; n++; });
      var m = args.defaultProjectionData ? args.defaultProjectionData.mainMatrix : args, X = new Float32Array(16), i; for (i = 0; i < 4; i++) { X[i] = m[i]; X[4 + i] = m[4 + i]; X[8 + i] = m[8 + i]; X[12 + i] = m[i] * o.x + m[4 + i] * o.y + m[12 + i]; }
      gl.useProgram(this.P); gl.bindVertexArray(this.va); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, n * 8), gl.DYNAMIC_DRAW); gl.uniformMatrix4fv(this.u.M, false, X); gl.uniform1f(this.u.U, U); var KK = Math.max(1.12, Math.min(2.6, Math.pow(2, 16.8 - map.getZoom()))); gl.uniform1f(this.u.K, KK); gl.uniform1f(this.u.G, M.glow);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.nv, n);
      if (M.glow) { gl.useProgram(this.Q); gl.bindVertexArray(this.vq); gl.uniformMatrix4fv(this.w.M, false, X); gl.uniform1f(this.w.U, U); gl.uniform1f(this.w.K, KK); gl.uniform1f(this.w.G, MODE === 'nvg' ? 2 : 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.nq, n); gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      gl.bindVertexArray(null);
    } };
  /* ---------- 🚥 신호에 맞춰 서기 (v2.457.0 · 형님 「신호값에 맞춰서 차량 통행이 움직이는 거」) ----------
     서울시 T-Data 신호 기록(data/sigdir)으로 「지금 켜진 색」을 어림한다. 실제 신호등을 실시간으로 받는 것이 아니다 — 화면에 늘 적는다.
     맞춘 곳(sync 1) = 그 요일 갈래·그 시각대에 받은 주기와 자정 기준 옵셋(pl)이 있거나, 갓 받은 닻(a · 12분 안, 두 번 대조 통과면 2시간 안)이 있는 교차로. 지도 신호 카드(map2d.js sdLive)의 첫 갈래와 같은 셈이다
     길이만(sync 0) = 녹색·적색 길이는 가장 가까운 시각대 기록(또는 교통과 현시도 계획) 그대로이고 켜지는 때는 모른다. 시각이 30분 칸을 넘으면 계획을 다시 고른다
     못 읽은 이동류는 같은 주기의 다른 기록에 있으면 옮겨 오고(녹색 시작을 함께 읽힌 이동류로 맞춤), 없으면 지어내지 않는다 — 그 접근로 차는 서지 않는다. 우회전은 세우지 않는다
     방위 이름이 실제와 다르다고 표시된 기록(dq)은 쓰지 않는다. 공휴일은 따로 가리지 않는다(요일로만) */
  var NP = {}, SG = { its: {}, pl: {}, got: {}, node: {}, plan: {}, bars: [], ver: 1, n: 0, m: 0, hr: -1, t: 0, shown: false };
  var WALL = function () { return HOOK.wall ? HOOK.wall() : Date.now(); };
  var DIRA = { nt: 0, ne: 45, et: 90, se: 135, st: 180, sw: 225, wt: 270, nw: 315 };
  var sgOn = function () { return !!(on.sgs && PARTS.sgs && PARTS.cars && on.cars); };
  var rdm = function (m) { return m[2] != null && m[5] != null && (m[1] === 'St' || m[1] === 'Lt'); };
  function endH(L) { var a = at(L, Math.max(0, L.len - 25)), b = L.p[L.p.length - 1]; return Math.atan2((b[0] - a.x) * KX, (b[1] - a.y) * KY); }
  function sgEnsure(C) {
    if (!sgOn() || !RD) return;
    Promise.all([sigLoad(), kscLoad()]).then(function () { if (!SIG || !SIG.cell) return; var S = SIG.cell, r = CR * 1.3, K = {};
      [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) { K[Math.floor((C[1] + d[1] * r / KY) / S[0] + 1e-9) + '_' + Math.floor((C[0] + d[0] * r / KX) / S[1] + 1e-9)] = 1; });
      Object.keys(K).forEach(function (k) { if (SG.got[k] || (SIG.cells && !SIG.cells[k])) return; SG.got[k] = 1; SIGC[k] = SIGC[k] || J(SITE + 'data/sigdir/c/' + k + '.json');
        SIGC[k].then(function (j) { Object.keys(j.its || {}).forEach(function (no) { SG.its[no] = j.its[no]; }); Object.keys(j.pl || {}).forEach(function (no) { SG.pl[no] = j.pl[no]; }); SG.got[k] = 2; SG.plan = {}; sgBind(); }).catch(function () { SG.got[k] = 0; SIGC[k] = null; }); });
      sgBind(); });
  }
  function sgPlan(no) {
    if (SG.plan[no] !== undefined) return SG.plan[no]; SG.plan[no] = null;
    var L = (SG.its[no] || []).filter(function (o) { return !o.dq && (o.ci || o.cyc) > 20 && (o.mv || []).some(rdm); }); if (!L.length) return SG.plan[no] = kscPlan(no);
    var ms = WALL(), d = new Date(ms + 324e5), w = d.getUTCDay(), cl = w === 0 ? 3 : w === 6 ? 2 : w === 5 ? 1 : 0, hr = d.getUTCHours(), sod = (ms + 324e5) % 864e5 / 1000;
    var cy = function (o) { return o.ci || o.cyc; }, nr = function (o) { return o.mv.filter(rdm).length; }, most = function (b, o) { return !b || nr(o) >= nr(b) ? o : b; };
    var shift = function (o, e) { if (!e[5]) return 0; var k = String(e[5]).split(':'), m = o.mv.filter(function (q) { return q[0] === k[0] && q[1] === k[1] && q[5] != null; })[0]; return m ? m[5] : null; };
    var rec = null, a = 0, ci = 0, sync = 0, e = (SG.pl[no] || []).filter(function (q) { return !q[6] && q[0] === cl && q[1] === hr && q[2] > 20; })[0];
    if (e) { var fit = L.filter(function (o) { return Math.abs(cy(o) - e[2]) < 0.6 && shift(o, e) != null; }); rec = fit.filter(function (o) { return o.cl === cl; }).reduce(most, null) || fit.reduce(most, null); if (rec) { ci = e[2]; a = ms / 1000 - ((((sod - (e[3] - shift(rec, e))) % ci) + ci) % ci); sync = 1; } }
    if (!rec) { var r = null; L.forEach(function (o) { if (o.a && (!r || o.a > r.a)) r = o; }); var age = r ? ms / 1000 - r.a : -1; if (r && !(r.x && !r.v) && age >= 0 && (age <= 720 || (r.v && age <= 7200))) { rec = r; ci = cy(r); a = r.a; sync = 1; } }
    if (!rec) { var hd = function (o) { var x = Math.abs(+String(o.from || '0').slice(0, 2) - hr); return Math.min(x, 24 - x); }; rec = L.slice().sort(function (x, y) { return (x.cl === cl ? 0 : 1) - (y.cl === cl ? 0 : 1) || hd(x) - hd(y) || nr(y) - nr(x); })[0]; ci = cy(rec); a = rec.a || 0; }
    var mv = {}, put = function (m, o5) { var D = mv[m[0]] = mv[m[0]] || {}; (D[m[1]] = D[m[1]] || []).push([m[2], m[3] || 0, o5]); }, has = function (m) { return mv[m[0]] && mv[m[0]][m[1]]; }, fill = 0;
    rec.mv.forEach(function (m) { if (rdm(m)) put(m, m[5]); });
    L.forEach(function (o) { if (o === rec || Math.abs(cy(o) - cy(rec)) >= 0.6) return; var om = o.mv.filter(rdm), nw = om.filter(function (m) { return !has(m); }); if (!nw.length) return;
      var ref = null; om.forEach(function (m) { if (ref) return; var x = rec.mv.filter(function (q) { return rdm(q) && q[0] === m[0] && q[1] === m[1] && Math.abs(q[2] - m[2]) <= 3; })[0]; if (x) ref = x[5] - m[5]; }); if (ref == null) return;
      var c0 = cy(rec), add = {}; nw.forEach(function (m) { add[m[0] + m[1]] = 1; }); nw.forEach(function (m) { put(m, (((m[5] + ref) % c0) + c0) % c0); }); fill += Object.keys(add).length; });
    return SG.plan[no] = { no: no, a: a, ci: ci, sync: sync, mv: mv, fill: fill };
  }
  /* T-Data 기록이 없는 교차로 가운데 서초경찰서 교통과 현시도(data/sig-ksc-seocho.json · 손 판독 5곳 · 서초역사거리 등)에 있는 곳 — 지금 요일·시각의 계획 줄에서 방향별 녹색 길이와 차례를 읽는다.
     켜지는 때는 계획의 옵셋으로 놓았을 뿐 실제와 맞는지 모른다(sync 0 「길이만」). 시차제(tw)·감응 운영은 반영하지 않는다 */
  var KS = null, KSP = null;
  function kscLoad() { return KSP = KSP || J(SITE + 'data/sig-ksc-seocho.json').then(function (j) { KS = {}; (j.items || []).forEach(function (x) { if (x.lat && x.lon && x.tod && x.pat && x.dir) KS[x.no] = x; }); }).catch(function () { KS = {}; }); }
  function kscPlan(no) { var x = KS && KS[no]; if (!x) return null; var ms = WALL(), d = new Date(ms + 324e5), w = d.getUTCDay(), R = x.tod[w === 0 ? 4 : w === 6 ? 3 : w === 5 ? 2 : 1], hm = ('0' + d.getUTCHours()).slice(-2) + ('0' + d.getUTCMinutes()).slice(-2), cur = null; if (!R || !R.length) return null;
    R.forEach(function (q) { if (q[0] <= hm) cur = q; }); cur = cur || R[R.length - 1]; var pt = x.pat[cur[2]], D = x.dir[cur[2]], mv = {}; if (!pt || !D || !(pt.c > 20)) return null;
    D.forEach(function (q) { if (q[3] == null || q[6] == null || (q[1] !== 'St' && q[1] !== 'Lt')) return; var o = mv[q[0]] = mv[q[0]] || {}; (o[q[1]] = o[q[1]] || []).push([q[3], q[4] || 0, q[6]]); }); if (!Object.keys(mv).length) return null;
    return { no: no, a: ms / 1000 - (((((ms + 324e5) % 864e5 / 1000 - (pt.off || 0)) % pt.c) + pt.c) % pt.c), ci: pt.c, sync: 0, mv: mv, fill: 0, src: 'k' }; }
  /* 신호 자리를 길의 마디에 붙인다 — 큰 교차로는 마디가 여럿이라 48m 안 마디를 모두 그 신호에 붙인다(마디마다 가장 가까운 신호 하나). 마디에 안 닿는 신호(길 가운데 건널목 따위)는 쓰지 않는다 */
  function sgBind() {
    SG.node = {}; SG.n = SG.m = 0; SG.ver++; var C = seedC;
    if (sgOn() && SIG && C) { var R = CR * 1.4, used = {}, G = SIG.filter(function (x) { return SG.its[x.no] && dist(x.p, C) < R && sgPlan(x.no); }); Object.keys(KS || {}).forEach(function (no) { var x = KS[no], p = [x.lon, x.lat]; if (dist(p, C) < R && !G.some(function (g) { return g.no === no; }) && sgPlan(no)) G.push({ no: no, p: p }); });
      Object.keys(NP).forEach(function (k) { if (dist(NP[k], C) > R + 60) return; var best = null, bd = 48; G.forEach(function (x) { var q = dist(NP[k], x.p); if (q < bd) { bd = q; best = x.no; } }); if (best == null) return; SG.node[k] = best; if (!used[best]) { used[best] = 1; if (sgPlan(best).sync) SG.n++; else SG.m++; } }); }
    sgBars(); focPaint(); say();
  }
  /* 이 길 끝의 신호 — 달려온 쪽 방위(북에서 왔으면 nt)와 50° 안으로 맞는 기록 방위가 있을 때만. 정지선 = 마디에서 (6m + 만나는 길 차로 수 × 3.1m) 앞 · 어림 */
  function sgApp(L) {
    if (L.sgv === SG.ver) return L.sg; L.sgv = SG.ver; L.sg = null; var no = SG.node[L.b]; if (no == null || L.len < 15 || L.ty === 4 || SG.node[L.a] === no) return null;   /* 같은 교차로 안쪽 토막에서는 다시 세우지 않는다 */ var P = sgPlan(no); if (!P) return null;
    var from = (endH(L) * 180 / Math.PI + 540) % 360, best = null, bd = 50; Object.keys(P.mv).forEach(function (k) { var x = Math.abs(((DIRA[k] - from) % 360 + 540) % 360 - 180); if (x < bd) { bd = x; best = k; } }); if (!best) return null;
    var wl = 1; (OUT[L.b] || []).forEach(function (i) { wl = Math.max(wl, LK[i].ln); });
    var ts = tlStop(L); return L.sg = { P: P, d: best, st: ts != null ? ts : Math.max(L.len * 0.5, L.len - 6 - wl * 3.1), tg: ts != null };
  }
  /* 정지선 자리 = 서울시 T-GIS 노면 자료(data/tgis-lane 의 s 선 · 500m 칸)에서 이 길의 끝 95m 안을 가로지르는 정지선 가운데 교차로에 가장 가까운 것. 차로마다 찾아 가운데값을 쓴다. 없거나 아직 못 받았으면 위의 어림 자리 */
  var TL = { idx: null, idxP: null, c: {}, t: 0 };
  function tlNeed(n) { if (TL.c[n] !== undefined) return TL.c[n]; TL.c[n] = null; TL.idxP = TL.idxP || J(SITE + 'data/tgis-lane/index.json').then(function (j) { TL.idx = j.cells || {}; }).catch(function () { TL.idx = {}; });
    TL.idxP.then(function () { if (!TL.idx[n]) { TL.c[n] = []; return; } return J(SITE + 'data/tgis-lane/' + n + '.json').then(function (j) { var o = j.o, S = []; ((j.k || {}).s || []).forEach(function (v) { var x = o[0] + v[0] / 10, z = o[1] + v[1] / 10, i; for (i = 2; i + 1 < v.length; i += 2) { var x2 = x + v[i] / 10, z2 = z + v[i + 1] / 10; S.push([x, z, x2, z2]); x = x2; z = z2; } });
      TL.c[n] = S; clearTimeout(TL.t); TL.t = setTimeout(function () { SG.ver++; sgBars(); }, 250); }); }).catch(function () { TL.c[n] = []; }); return null; }
  function tlCross(ax, az, bx, bz, g) { var rx = bx - ax, rz = bz - az, sx = g[2] - g[0], sz = g[3] - g[1], d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) return null; var u = ((g[0] - ax) * sz - (g[1] - az) * sx) / d, w = ((g[0] - ax) * rz - (g[1] - az) * rx) / d; return u >= 0 && u <= 1 && w >= 0 && w <= 1 ? u : null; }
  function tlStop(L) { var s0 = Math.max(0, L.len - 95), hits = [], ln;
    for (ln = 0; ln < L.ln; ln++) { var off = (ln - (L.ln - 1) / 2) * 3.1 + L.sh, prev = null, best = null, s;
      for (s = s0; s < L.len + 3; s += 3) { var e = Math.min(s, L.len), p = at(L, e), x = (p.x + Math.cos(p.h) * off / KX - 127.01) * KX, z = -(p.y - Math.sin(p.h) * off / KY - 37.49) * KY, S = tlNeed(Math.floor(x / 500) + '_' + Math.floor(z / 500));
        if (prev && S) S.forEach(function (g) { var u = tlCross(prev[0], prev[1], x, z, g); if (u != null) best = prev[2] + u * (e - prev[2]); });
        prev = [x, z, e]; }
      if (best != null) hits.push(best); }
    if (!hits.length) return null; hits.sort(function (a, b) { return a - b; }); return Math.max(3, hits[hits.length >> 1]); }
  /* 0 적색 · 1 황색 · 2 녹색 · null 세우지 않는다. 좌회전 신호가 따로 없으면 직진 신호를 따른다 */
  function sgCol(A, tn, t) { if (tn === 'R') return null; var M = A.P.mv[A.d], S = tn === 'L' ? M.Lt || M.St : M.St || M.Lt, P = A.P, c = 0; if (!S) return null;
    S.forEach(function (m) { var x = (((t - P.a - m[2]) % P.ci) + P.ci) % P.ci; if (x < m[0]) c = 2; else if (x < m[0] + m[1] && c < 1) c = 1; }); return c; }
  /* 남은 초 — 가르고 내비와 같은 뜻(형님 2026-12-29): 붉은 숫자 = 녹색으로 바뀔 때까지, 초록 숫자 = 녹색이 끝날 때까지(황색이면 적색까지). 차를 세우는 sgCol 과 같은 계획·같은 시각으로 센다.
     돌려주는 값 [색, 남은 초] · 세우지 않는 이동류는 null */
  function sgRem(A, tn, t) { if (tn === 'R') return null; var M = A.P.mv[A.d], S = tn === 'L' ? M.Lt || M.St : M.St || M.Lt, P = A.P, c = 0, g = 0, y = 0, r = 1e9; if (!S) return null;
    S.forEach(function (m) { var x = (((t - P.a - m[2]) % P.ci) + P.ci) % P.ci; if (x < m[0]) { c = 2; g = Math.max(g, m[0] - x); } else if (x < m[0] + m[1]) { if (c < 1) c = 1; y = Math.max(y, m[0] + m[1] - x); } r = Math.min(r, P.ci - x); });
    /* 녹색이 바로 이어지는 다음 녹색(겹침 현시)이 있으면 그 끝까지 */
    if (c === 2) { var ch = true, n = 0; while (ch && n++ < 4) { ch = false; S.forEach(function (m) { var x = (((t + g - 0.01 - P.a - m[2]) % P.ci) + P.ci) % P.ci; if (x < m[0] && m[0] - x > 0.5 && g < P.ci) { g += m[0] - x; ch = true; } }); } }
    return [c, c === 2 ? g : c === 1 ? y : r]; }
  /* 십자 남은 초 표 — 접근로마다 정지선 바로 앞(들어오는 쪽)에 직진 ↑ 과 좌회전 ← 을 따로 놓는다. 당겨 봤을 때(확대 15.6 이상)만, 화면에 드는 것만.
     켜지는 때를 모르는 교차로(길이만)는 남은 초를 적지 않고 녹색 길이만 회색으로 적는다 — 거짓 숫자를 만들지 않는다 */
  var SC = [], scOn = function () { return sgOn() && on.cnt && PARTS.cnt !== false && map.getZoom() >= 15.6 && MODE !== 'heat'; };
  function scBuild() { var B = $('sc'); if (!B) return; B.innerHTML = ''; SC = []; if (!sgOn()) return;
    SG.bars.forEach(function (b) { var e = document.createElement('i'); e.style.display = 'none'; B.appendChild(e); var P = b.A.P, M = P.mv[b.A.d], S = b.tn === 'L' ? M.Lt || M.St : M.St || M.Lt, g = 0; S.forEach(function (m) { g = Math.max(g, m[0]); });
      SC.push({ b: b, e: e, p: b.lp, ar: b.tn === 'L' ? '←' : b.both ? '↑←' : '↑', g: Math.round(g), tx: '', cl: '' }); }); }
  function scPlace() { if (!SC.length) return; var show = scOn(), W = innerWidth, H = innerHeight; SC.forEach(function (x) { if (!show) { if (x.vis) { x.vis = false; x.e.style.display = 'none'; } return; } var s = scr(x); if (s.x < -30 || s.x > W + 30 || s.y < 50 || s.y > H + 30) { if (x.vis) { x.vis = false; x.e.style.display = 'none'; } return; } if (!x.vis) { x.vis = true; x.e.style.display = ''; } x.e.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px) translate(-50%,-50%)'; }); }
  function scTick(t) { if (!SC.length || !scOn()) return; SC.forEach(function (x) { if (!x.vis) return; var tx, cl; if (!x.b.A.P.sync) { tx = x.ar + '녹' + x.g; cl = 'u'; } else { var r = sgRem(x.b.A, x.b.tn, t); if (!r) return; tx = x.ar + Math.max(0, Math.ceil(r[1] - 0.05)); cl = r[0] === 2 ? 'g' : r[0] === 1 ? 'y' : 'r'; } if (tx !== x.tx) { x.tx = tx; x.e.textContent = tx; } if (cl !== x.cl) { x.cl = cl; x.e.className = cl; } }); }
  /* 신호에서 서는 만큼 달릴 때는 빠르게 — 구간 평균이 실측 속도와 비슷해지도록(고르게 도착한다고 본 지체 = 주기 × (1 − 녹색 몫)² ÷ 2 · 어림). 제한속도(없으면 50)를 넘기지 않는다 */
  function sgCruise(L, A, vm) { var key = (SPD ? SPD.at : 0) + '_' + SG.ver + '_' + Math.round(vm * 10); if (L.vck === key) return L.vc; L.vck = key; var M = A.P.mv[A.d], S = M.St || M.Lt, g = 0; S.forEach(function (m) { g += m[0]; });
    var gr = Math.max(0.1, Math.min(1, g / A.P.ci)), dl = A.P.ci * (1 - gr) * (1 - gr) / 2, T = L.len / vm, vx = Math.max(vm, (L.lim || 50) / 3.6); return L.vc = L.len / Math.max(T - dl, L.len / vx); }
  /* 정지선 띠와 신호등 — 띠의 가운데 쪽 한 차로는 좌회전 신호(따로 있을 때), 나머지는 직진 신호 색 */
  function sgBars() {
    var S = ready && map.getSource('sgb'); if (!S) return; SG.bars = []; var F = [], C = seedC;
    if (sgOn() && C) Object.keys(LK).forEach(function (k) { var L = LK[k]; if (SG.node[L.b] == null || dist(L.p[L.p.length - 1], C) > CR * 1.4) return; var A = sgApp(L); if (!A) return;
      var c = at(L, A.st), h = endH(L), rx = Math.cos(h) / KX, ry = -Math.sin(h) / KY, fx = Math.sin(h) / KX, fy = Math.cos(h) / KY, e0 = L.sh - L.ln * 1.55, e1 = L.sh + L.ln * 1.55, M = A.P.mv[A.d], pt = function (o, f) { return [c.x + rx * o + fx * (f || 0), c.y + ry * o + fy * (f || 0)]; };
      var bar = function (a, b, tn, head) { var id = SG.bars.length, ids = [id * 3]; F.push({ type: 'Feature', id: id * 3, properties: { k: 0 }, geometry: { type: 'LineString', coordinates: [pt(a), pt(b)] } });
        if (head) { var o = e1 + 1.6, sq = function (r) { return [[pt(o - r, -r), pt(o + r, -r), pt(o + r, r), pt(o - r, r), pt(o - r, -r)]]; }; F.push({ type: 'Feature', id: id * 3 + 1, properties: { k: 1 }, geometry: { type: 'Polygon', coordinates: sq(0.75) } }); F.push({ type: 'Feature', id: id * 3 + 2, properties: { k: 2 }, geometry: { type: 'Polygon', coordinates: sq(0.16) } }); ids.push(id * 3 + 1); }
        SG.bars.push({ A: A, tn: tn, ids: ids, c: -1, lp: pt((a + b) / 2, tn === 'L' ? -15 : -7.5), both: both }); };
      var both = false; if (M.Lt && M.St && L.ln >= 2) { bar(e0, e0 + 2.9, 'L', false); bar(e0 + 3.3, e1, 'S', true); } else if (M.Lt && M.St) { bar(e0, e1, 'S', true); SG.bars.push({ A: A, tn: 'L', ids: [], c: -1, lp: pt((e0 + e1) / 2, -13.5), both: false }); } else { both = !!M.St; bar(e0, e1, M.St ? 'S' : 'L', true); } });
    S.setData({ type: 'FeatureCollection', features: F }); SG.t = 0; SG.shown = F.length > 0; scBuild(); scPlace();
  }
  function sgTick() {
    if (!SG.bars.length) return; var ms = WALL(); if (Math.abs(ms - SG.t) < 240) return; SG.t = ms; var hr = Math.floor((ms + 324e5) / 18e5); if (SG.hr !== hr) { var first = SG.hr < 0; SG.hr = hr; if (!first) { SG.plan = {}; sgBind(); return; } }
    var t = ms / 1000; scTick(t); SG.bars.forEach(function (b) { var c = sgCol(b.A, b.tn, t); if (c === b.c) return; b.c = c; b.ids.forEach(function (id) { map.setFeatureState({ source: 'sgb', id: id }, { c: c == null ? 9 : c }); }); });
  }
  API.vL = function (L) { return vL(L); }; API.nr = function () { return { on: NRON(), n: NR.n || 0, key: NR.key }; }; API.sg = { S: SG, plan: sgPlan, app: sgApp, col: sgCol, rem: sgRem, sc: function () { return SC; }, bind: sgBind, stat: function () { var tg = 0, ap = {}; SG.bars.forEach(function (b) { if (!ap[b.A.P.no + b.A.d + b.A.st]) { ap[b.A.P.no + b.A.d + b.A.st] = 1; if (b.A.tg) tg++; } }); return { n: SG.n, m: SG.m, bars: SG.bars.length, app: Object.keys(ap).length, tgis: tg, cells: Object.keys(SG.got).filter(function (k) { return SG.got[k] === 2; }).length }; } };
  function follow(q) { FOL = q; $('stop').classList.toggle('on', !!q || ORB > 0); if (q) { ORB = 0; card(null); on.cars = true; tools(); say(); } }
  var ORB = 0;
  /* 돌려 보기 단추(형님 2026-12-29 「열화상 밑에 버튼을 만들어 이리저리 돌려볼 수 있게」) — 누르면 한 걸음, 누르고 있으면 계속(좌우는 360도 끝없이). 좌우 = 방향, 위아래 = 기울기, 「위」 = 바로 위에서 수직으로, 「기본」 = 처음 각도(기울기 58 · 방향 −18)로 */
  var PAD = { b: 0, p: 0 };
  function padInit() { var P = $('pad'); if (!P) return; var up = function () { PAD.b = PAD.p = 0; }; P.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-r]'); if (!b) return; e.preventDefault(); var k = b.getAttribute('data-r'); if (FOL) follow(null); ORB = 0; $('stop').classList.remove('on'); tools(); if (k === 't') { map.easeTo({ pitch: 0, duration: 700 }); return; } if (k === 'h') { map.easeTo({ pitch: 58, bearing: -18, duration: 800 }); return; } PAD.b = k === 'l' ? -1 : k === 'r' ? 1 : 0; PAD.p = k === 'u' ? 1 : k === 'd' ? -1 : 0; map.jumpTo({ bearing: map.getBearing() + 5 * PAD.b, pitch: Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() + 4 * PAD.p)) }); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { P.addEventListener(n, up); }); addEventListener('blur', up); }
  API.pad = PAD;
  function tick() {
    var t = NOW(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    if (ready && !document.hidden) frame(dt);
    if (!HOOK.manual) requestAnimationFrame(tick);
  }
  function frame(dt) {
    var act = false;
    if (on.cars && RD && NEAR.length && map.getZoom() >= 14) { step(dt * SIM); sgTick(); act = true; }
    if (FOL && FOL.x != null) { var b = FOL.h * 180 / Math.PI, cb = map.getBearing(), db = ((b - cb + 540) % 360) - 180, f = Math.min(1, dt * 1.6), z = map.getZoom(), pi = map.getPitch(); map.jumpTo({ center: [FOL.x + Math.sin(FOL.h) * 22 / KX, FOL.y + Math.cos(FOL.h) * 22 / KY], bearing: cb + db * f, zoom: z + (18.6 - z) * Math.min(1, dt * 1.4), pitch: pi + (72 - pi) * Math.min(1, dt * 1.4) }); }
    else if (ORB) { map.jumpTo({ bearing: map.getBearing() + dt * 5 * ORB }); }
    if (PAD.b || PAD.p) { map.jumpTo({ bearing: map.getBearing() + dt * 42 * PAD.b, pitch: Math.max(0, Math.min(map.getMaxPitch(), map.getPitch() + dt * 26 * PAD.p)) }); map.triggerRepaint(); }
    if (act || ORB || FOL) map.triggerRepaint();
  }
  API.frame = frame; API.cars = function () { return CAR; }; API.follow = follow; API.links = LK; API.vOf = vOf; API.stat = function () { return { bld: NBLD, tiles: Object.keys(BT).length, cars: CAR.length, near: NEAR.length, cells: Object.keys(CELLS).length, cctv: CC.length, wait: BN + TN }; };

  /* ---------- CCTV — 목록은 짧게만 산다. 새 목록(기기 열쇠 → 집 컴퓨터가 올린 한 장)을 먼저 쓰고, 없으면 자리만 보인다 ---------- */
  var CC = [], CCG = {}, CCF = null, CCAT = '', CCP = null, PLAY = [];
  function ccFresh() {   // 살아 있는 영상 주소를 얻는다: ① data/sigdir/live-cctv.json(있고 새것이면) ② 이 기기의 ITS 열쇠
    if (CCF) return CCF;
    CCF = J(SITE + 'data/sigdir/live-cctv.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(function (j) { if (!j.items || Date.now() / 1000 - j.at > (j.life || 3600)) throw new Error('old'); CCAT = j.made; return j.items; })
      .catch(function () { var k = ''; try { k = (JSON.parse(LS('tg_map2d_keys') || '{}') || {}).its || ''; } catch (e) {} if (!k) throw new Error('nokey'); var A = around(), dx = 0.12, dy = 0.09;
        return Promise.all(['its', 'ex'].map(function (t) { return J('https://openapi.its.go.kr:9443/cctvInfo?apiKey=' + encodeURIComponent(k) + '&type=' + t + '&cctvType=4&minX=' + (A.c[0] - dx).toFixed(4) + '&maxX=' + (A.c[0] + dx).toFixed(4) + '&minY=' + (A.c[1] - dy).toFixed(4) + '&maxY=' + (A.c[1] + dy).toFixed(4) + '&getType=json').then(function (j) { return ((j.response || {}).data || []).filter(function (x) { return /^https:/.test(x.cctvurl || ''); }).map(function (x) { return [String(x.cctvname || '').trim(), +x.coordx, +x.coordy, x.cctvurl, t]; }); }).catch(function () { return []; }); })).then(function (a) { a = a[0].concat(a[1]); if (!a.length) throw new Error('empty'); CCAT = '방금'; return a; }); });
    CCF.then(function () { setTimeout(function () { CCF = null; }, 25 * 60000); }, function () { setTimeout(function () { CCF = null; }, 60000); });
    return CCF;
  }
  function ccList() { if (!PARTS.cctv || !on.cctv) return; gusNear('itscctv').then(function (L) { L.forEach(function (g) { if (CCG[g.gu]) return; CCG[g.gu] = 1; J(REPO(g.repo) + 'r/' + g.gu + '/itscctv.json').then(function (j) { j.items.forEach(function (x) { CC.push({ n: x[0], p: [x[1], x[2]], t: x[4], at: j.at }); }); poles(); }).catch(function () { CCG[g.gu] = 0; }); }); }).catch(function () {}); }
  function poles() { var F = []; if (PARTS.cctv && on.cctv) CC.forEach(function (c) { var a = 1.3 / KX, b = 1.3 / KY, p = c.p; F.push({ type: 'Feature', properties: { h: 16, b: 0 }, geometry: { type: 'Polygon', coordinates: [[[p[0] - a, p[1] - b], [p[0] + a, p[1] - b], [p[0] + a, p[1] + b], [p[0] - a, p[1] + b], [p[0] - a, p[1] - b]]] } }); }); map.getSource('pole').setData({ type: 'FeatureCollection', features: F }); marks(true); }
  function hlsLoad() { if (window.Hls) return Promise.resolve(); return CCP = CCP || new Promise(function (ok, no) { var s = document.createElement('script'); s.src = (SITE || '') + 'js/vendor/hls.light.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  function play(v, url, bad) { v.onerror = bad; if (v.canPlayType('application/vnd.apple.mpegurl') && !/Chrome/.test(navigator.userAgent)) { v.src = url; v.play().catch(function () {}); return; } hlsLoad().then(function () { if (!v.isConnected) return; if (!window.Hls || !Hls.isSupported()) return bad(); var h = new Hls({ maxBufferLength: 10 }); PLAY.push(h); h.on(Hls.Events.ERROR, function (e, d) { if (d && d.fatal) bad(); }); h.loadSource(url); h.attachMedia(v); v.play().catch(function () {}); }).catch(bad); }
  function stopPlay() { PLAY.forEach(function (h) { try { h.destroy(); } catch (e) {} }); PLAY = []; }
  var WHY = '<b>영상 주소가 오래돼 열 수 없습니다.</b> 지도의 CCTV 층에서 「🔑 ITS 키」를 넣은 기기에서는 새 주소를 받아 바로 열립니다. 자리와 이름은 그대로 볼 수 있습니다.';
  var CCSRC = '영상: 국토교통부 국가교통정보센터 CCTV 화상자료(각 도로 관리기관). 열 때만 받고 저장하지 않습니다. 몇 초 늦을 수 있고, 운전 중에는 보지 마십시오.';
  function match(L, c) { return L.filter(function (x) { return x[0] === c.n && dist([x[1], x[2]], c.p) < 400; })[0] || L.filter(function (x) { return dist([x[1], x[2]], c.p) < 60; })[0]; }
  function ccCard(c) { card('<h2>🎥 ' + esc(c.n) + '</h2><p>' + (c.t === 'ex' ? '고속도로' : '국도와 그 밖의 길') + '</p><div id="ccw"><p>영상을 여는 중입니다</p></div><small>' + CCSRC + '</small>'); var w = $('ccw');
    ccFresh().then(function (L) { var x = match(L, c); if (!$('ccw')) return; if (!x) { w.innerHTML = '<p>이 카메라는 지금 목록에 없습니다. 쉬는 중일 수 있습니다.</p>'; return; } w.innerHTML = '<video muted playsinline autoplay controls></video>'; play(w.firstChild, x[3], function () { if ($('ccw')) $('ccw').innerHTML = '<p>영상을 열지 못했습니다. 카메라가 쉬는 중일 수 있습니다.</p>'; }); }).catch(function () { if ($('ccw')) $('ccw').innerHTML = '<p>' + WHY + '</p>'; }); }
  function wall() { var W = $('wall'); if (W.classList.contains('on')) { W.classList.remove('on'); stopPlay(); W.innerHTML = ''; tools(); return; } card(null); var c = map.getCenter(), C = [c.lng, c.lat], L = CC.slice().sort(function (a, b) { return dist(a.p, C) - dist(b.p, C); }).slice(0, 4); W.classList.add('on'); tools();
    W.innerHTML = '<button class="x">닫기</button><b>가까운 CCTV ' + L.length + '대</b><div class="in">' + L.map(function (x) { return '<figure><em>여는 중</em><figcaption>' + esc(x.n) + ' · ' + (dist(x.p, C) / 1000).toFixed(1) + 'km</figcaption></figure>'; }).join('') + '</div><small style="display:block;margin-top:8px;color:var(--ink2);font-size:12px">' + (L.length ? CCSRC : '이 둘레에는 고속도로·국도 카메라가 없습니다.') + '</small>'; W.querySelector('.x').onclick = wall; var F = W.querySelectorAll('figure');
    ccFresh().then(function (G) { L.forEach(function (x, i) { var g = match(G, x), f = F[i], em = f.querySelector('em'); if (!g) { em.textContent = '지금 목록에 없음'; return; } var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; f.insertBefore(v, f.firstChild); v.onplaying = function () { em.style.display = 'none'; }; play(v, g[3], function () { em.style.display = 'flex'; em.textContent = '열리지 않음'; v.remove(); }); }); }).catch(function () { [].forEach.call(F, function (f) { f.querySelector('em').textContent = '주소가 오래됨'; }); W.lastChild.innerHTML = WHY; }); }

  /* ---------- 공사·통제, 이름표 ---------- */
  var INC = [], NAMES = [], NAMEA = [];
  function nameAdd(I) { NAMEA = NAMEA.concat(I); NAMES = NAMES.concat(I.filter(function (x) { return !/[(]|\d+$/.test(x[0]); }).map(function (x) { return { n: x[0], p: [x[2], x[1]], r: /(사거리|오거리|IC|JC|대교|고가|터미널|전당|광장|역)$/.test(x[0]) ? 0 : 1 }; })); }
  function incLoad() { if (!PARTS.inc) return; J(SITE + 'data/live-acc-seoul.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(function (j) { INC = (j.items || []).map(function (x) { return { k: x[2], p: [x[6], x[5]], s: x[7], e: x[8], t: x[9], at: j.made }; }); marks(true); }).catch(function () {}); }
  var ymd = function (t) { t = String(t || ''); return t.length < 12 ? t : +t.slice(4, 6) + '월 ' + +t.slice(6, 8) + '일 ' + t.slice(8, 10) + ':' + t.slice(10, 12); };
  var MK = [], mkC = '';
  function marks(force) {   // 화면에 드는 것만 요소로 만든다
    if (!ready) return; var c = map.getCenter(), C = [c.lng, c.lat], z = map.getZoom(), key = [C[0].toFixed(3), C[1].toFixed(3), z.toFixed(1), MODE].join(); if (!force && key === mkC) return; mkC = key; var R = around().r * 1.1, L = [];
    if (on.cctv && PARTS.cctv && z > 12) CC.forEach(function (x) { if (dist(x.p, C) < R * 1.6) L.push({ p: x.p, h: 16, b: '🎥', f: function () { ccCard(x); } }); });
    if (on.inc && PARTS.inc) INC.forEach(function (x) { L.push({ p: x.p, h: 4, b: '🚧', cl: 'inc', f: function () { card('<h2>🚧 ' + esc(x.k) + '</h2><p>' + esc(String(x.t).replace(/\s*\r\s*/g, '\n')).replace(/\n/g, '<br>') + '</p><p>' + ymd(x.s) + ' ~ ' + ymd(x.e) + '(예상)</p><small>서울 열린데이터광장 실시간 돌발 정보 · ' + esc(x.at) + ' 받음</small>'); } }); });
    if (z > 13.6) pins(L, C, R);
    if (on.name && z > 13.2) { var g = {}, n = 0, AC = L.filter(function (x) { return /^(ac|fd|me)/.test(x.cl || ''); }).map(function (x) { var q = map.project(x.p); return [q.x, q.y]; }); NAMES.map(function (x) { return [dist(x.p, C), x]; }).filter(function (x) { return x[0] < R * 1.3; }).sort(function (a, b) { return (a[1].r - b[1].r) || a[0] - b[0]; }).forEach(function (x) { var s = map.project(x[1].p), k = Math.round(s.x / 130) + '_' + Math.round(s.y / 46); if (s.x < -60 || s.x > innerWidth + 60 || s.y < 30 || s.y > innerHeight + 30 || g[k] || n > (PHONE ? 16 : 30) || AC.some(function (q) { return Math.abs(q[0] - s.x) < 78 && Math.abs(q[1] + 14 - s.y) < 24; })) return; g[k] = 1; n++; L.push({ p: x[1].p, h: 0, n: x[1].n }); }); }
    MK = L; var B = $('lb'); B.innerHTML = ''; L.forEach(function (x) { var e = document.createElement(x.b ? 'b' : 'span'); e.textContent = x.b || x.n; if (x.cl) e.className = x.cl; if (x.f) e.onclick = x.f; x.e = e; B.appendChild(e); }); place();
  }
  function place() { var W = innerWidth, H = innerHeight, mpp = 156543.03 * Math.cos(map.getCenter().lat * Math.PI / 180) / Math.pow(2, map.getZoom()) / 2, sp = Math.sin(map.getPitch() * Math.PI / 180); MK.forEach(function (x) { var s = scr(x), y = s.y - x.h / mpp * sp; if (s.x < -80 || s.x > W + 80 || y < 40 || y > H + 40) { x.e.style.display = 'none'; return; } x.e.style.display = ''; x.e.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (x.b ? '' : ' translate(-50%,-50%)'); }); }

  /* ---------- 위성(켤 때만) ---------- */
  function satOn() { var k = LS('tg_map2d_vwkey').replace(/[^A-Za-z0-9-]/g, ''); if (map.getSource('sat')) return Promise.resolve(true);
    return (k ? Promise.resolve(k) : J(SITE + 'data/relay.json').then(function (r) { return J(r.url + '/vwkey'); }).then(function (j) { return j.key; })).then(function (key) { if (!key) throw 0; map.addSource('sat', { type: 'raster', tiles: ['https://api.vworld.kr/req/wmts/1.0.0/' + key + '/Satellite/{z}/{y}/{x}.jpeg'], tileSize: 256, minzoom: 6, maxzoom: 18 }); map.addLayer({ id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.12, 'raster-contrast': 0.06 } }, 'z_minor'); return true; }).catch(function () { return false; }); }

  /* ---------- 갈래 바꾸기 ---------- */
  /* 밤 창문 — 꾸밈이다(어느 창에 불이 켜졌는지는 자료가 없다). 지붕은 얇은 판을 따로 얹어 창무늬가 안 보이게 한다 */
  function winMake() { if (map.hasImage('win0')) return; var s = 7, rn = function () { s = (s * 16807) % 2147483647; return s / 2147483647; }, wall = [[38, 52, 96], [50, 58, 122], [66, 62, 142]], lit = [[255, 214, 130], [255, 236, 190], [190, 220, 255], [255, 180, 96]], share = [0.28, 0.44, 0.52], N = 96;
    [0, 1, 2].forEach(function (k) { var d = new Uint8Array(N * N * 4), i, x, y; for (i = 0; i < N * N; i++) { d[i * 4] = wall[k][0]; d[i * 4 + 1] = wall[k][1]; d[i * 4 + 2] = wall[k][2]; d[i * 4 + 3] = 255; }
      for (y = 0; y < N; y += 8) for (x = 0; x < N; x += 6) { var on1 = rn() < share[k], c = on1 ? lit[Math.floor(rn() * 4)] : [wall[k][0] + 14, wall[k][1] + 18, wall[k][2] + 26], b = on1 ? 0.72 + rn() * 0.28 : 1; for (var a = 1; a < 5; a++) for (var e = 2; e < 6; e++) { i = ((y + e) * N + x + a) * 4; d[i] = c[0] * b; d[i + 1] = c[1] * b; d[i + 2] = c[2] * b; } }
      map.addImage('win' + k, { width: N, height: N, data: d }, { pixelRatio: 1.25 }); }); }
  function roofs() { var ngt = MODE === 'night'; Object.keys(BT).forEach(function (k) { if (!map.getLayer('b_' + k)) return; if (ngt && !map.getLayer('r_' + k)) map.addLayer({ id: 'r_' + k, type: 'fill-extrusion', source: 'b_' + k, minzoom: 14.2, paint: { 'fill-extrusion-base': ['get', 'h'], 'fill-extrusion-height': ['+', ['get', 'h'], 0.6], 'fill-extrusion-color': ['case', ['==', ['coalesce', ['get', 'kn'], ['get', 'lv']], 0], MODES.night.est, MODES.night.bld] } }, 'z_bld'); if (map.getLayer('r_' + k)) map.setLayoutProperty('r_' + k, 'visibility', ngt ? 'visible' : 'none'); }); }
  function paintBld(id) { var M = MODES[MODE]; if (MODE === 'night') winMake(); map.setPaintProperty(id, 'fill-extrusion-pattern', MODE === 'night' ? ['step', ['get', 'h'], 'win0', 16, 'win1', 48, 'win2'] : undefined); map.setPaintProperty(id, 'fill-extrusion-color', MODE === 'heat' ? (HEX || '#4b5066') : ['case', ['==', ['coalesce', ['get', 'kn'], ['get', 'lv']], 0], M.est, M.bld]); map.setPaintProperty(id, 'fill-extrusion-opacity', FOC ? 0.2 : MODE === 'sat' ? 0.92 : 1); }
  /* 신호 위주로 보기(형님 2026-12-29 「신호 위주로 표현하고 나머지는 옅게」) — 신호에 서기를 켜고 당겨 봤을 때(확대 15 이상) 건물·길 색을 옅게, 정지선 띠를 굵게. 끄면 원래대로 */
  var FOC = false, focWant = function () { return !!(ready && on.foc && sgOn() && SG.n + SG.m > 0 && map.getZoom() >= 15 && MODE !== 'heat'); };
  function focPaint(force) { var w = focWant(); if (!force && w === FOC) return; FOC = w; map.getStyle().layers.forEach(function (l) { if (l.id.slice(0, 2) === 'b_') map.setPaintProperty(l.id, 'fill-extrusion-opacity', FOC ? 0.2 : MODE === 'sat' ? 0.92 : 1); else if (l.id.slice(0, 2) === 'r_') map.setPaintProperty(l.id, 'fill-extrusion-opacity', FOC ? 0.2 : 1); });
    map.setPaintProperty('rd1', 'line-opacity', FOC ? 0.4 : MODE === 'sat' ? 0.72 : MODE === 'day' ? 0.86 : 0.8); if (map.getLayer('sgl')) map.setPaintProperty('sgl', 'line-width', ['interpolate', ['exponential', 2], ['zoom'], 14, 2, 16, FOC ? 5.5 : 3, 19, FOC ? 24 : 15]); }

  function paintMode() {
    var M = MODES[MODE]; map.setPaintProperty('bg', 'background-color', M.bg); map.setLight(M.light); try { map.setSky({ 'sky-color': M.sky[0], 'horizon-color': M.sky[1], 'fog-color': M.sky[2], 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5, 'fog-ground-blend': 0.72, 'atmosphere-blend': 0 }); } catch (e) {}
    map.getStyle().layers.forEach(function (l) { var c = l.id.slice(0, 2); if (c === 'w_') { map.setLayoutProperty(l.id, 'visibility', M.water ? 'visible' : 'none'); if (M.water) map.setPaintProperty(l.id, 'fill-color', M.water); } else if (c === 'g_') { map.setLayoutProperty(l.id, 'visibility', M.green ? 'visible' : 'none'); if (M.green) map.setPaintProperty(l.id, 'fill-color', M.green); } else if (c === 'm_') map.setPaintProperty(l.id, 'line-color', M.minor); else if (c === 'b_') paintBld(l.id); });
    if (map.getLayer('sat')) map.setLayoutProperty('sat', 'visibility', MODE === 'sat' ? 'visible' : 'none'); map.setLayoutProperty('cells', 'visibility', MODE === 'heat' ? 'visible' : 'none'); rdPaint(); roofs(); focPaint(true); if (ELV) ELV.paint(); map.setPaintProperty('pole', 'fill-extrusion-color', MODE === 'nvg' ? '#f0fff4' : '#7c3aed');
  }
  function setMode(m) {
    if (!MODES[m] || (m === 'nvg' && !PARTS.nvg) || (m === 'heat' && !PARTS.heat) || (m === 'sat' && !PARTS.sat)) m = 'day'; var go = function () { MODE = m; API.mode = m; D.className = D.className.replace(/\b(dk|nv|ht)\b/g, '').trim() + (MODES[m].cls ? ' ' + MODES[m].cls : ''); paintMode(); peopleLoad(); if (m === 'heat') heatPaint(); $('hr').classList.toggle('on', m === 'heat'); modes(); say(); marks(true); hash(); map.triggerRepaint(); };
    if (m === 'sat') satOn().then(function (ok) { if (ok) go(); else card('<h2>위성 사진을 켜지 못했습니다</h2><p>브이월드 열쇠를 받지 못했습니다. 지도의 「브이월드 배경지도」에서 열쇠를 넣거나 잠시 뒤 다시 눌러 주십시오.</p>'); }); else go();
  }
  API.setMode = setMode;
  function modes() { $('mode').innerHTML = Object.keys(MODES).filter(function (k) { return k === 'day' || k === 'night' || PARTS[k]; }).map(function (k) { return '<button data-m="' + k + '" class="' + (k === MODE ? 'on' : '') + '"><i>' + MODES[k].i + '</i>' + MODES[k].n + '</button>'; }).join(''); }
  padInit();
  $('mode').onclick = function (e) { var b = e.target.closest('[data-m]'); if (b) setMode(b.getAttribute('data-m')); };

  /* ---------- 신호 · 사고 · 관서 핀 (v2.456.0 · 형님 「3d 지도를 상단 메뉴에」) — 켤 때만 받는다. 고른 것은 이 기기에 기억(tg_sky_on) ---------- */
  var SIG = null, SIGF = null, SIGC = {}, ACC = {}, ACG = {}, POL = null, POLF = null, WAIT = {};
  var PIN = ['sig', 'acc', 'pol', 'elv', 'bht'];
  function pinSave() { try { localStorage.setItem('tg_sky_on', PIN.filter(function (k) { return on[k]; }).join(',')); } catch (e) {} }
  function sigLoad() { return SIGF = SIGF || J(SITE + 'data/sigdir/index.json').then(function (j) { SIG = Object.keys(j.pts).map(function (no) { var q = j.pts[no]; return { no: no, p: [q[1], q[0]], n: q[2] || '이름 없는 교차로' }; }); SIG.cell = j.cell; SIG.cells = j.cells; }).catch(function () { SIGF = null; WAIT.sig = '신호 자료를 받지 못했습니다'; }); }
  function polLoad() { return POLF = POLF || J(SITE + 'data/police.json').then(function (j) { POL = j.stations.map(function (x) { return { n: x[1], p: [x[3], x[2]], t: x[4], a: x[5], st: 1 }; }).concat(j.pbox.map(function (x) { return { n: x[0] + (x[1] ? '파출소' : '지구대'), p: [x[4], x[3]], a: x[5], w: x[2] + '경찰서', near: x[7] }; })); }).catch(function () { POLF = null; WAIT.pol = '관서 자료를 받지 못했습니다'; }); }
  function accLoad() { return gusNear('taas10').then(function (L) { return Promise.all(L.slice(0, 6).map(function (g) { if (ACG[g.gu]) return; ACG[g.gu] = 1; return J(REPO(g.repo) + 'r/' + g.gu + '/taas10.json').then(function (j) { if ((+j.count || 0) < 100) return;   // 수집이 덜 된 구는 지도와 같이 세지 않는다
    j.cells.forEach(function (c) { var k = c[0].toFixed(5) + ',' + c[1].toFixed(5), o = ACC[k], n = 0, i; for (i = 2; i < 12; i++) n += c[i]; if (!o) o = ACC[k] = { p: [c[1], c[0]], n: 0, dead: 0, sev: 0, walk: 0, night: 0, y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], v: '', vn: 0, t: '' }; o.n += n; o.dead += c[12]; o.sev += c[13]; o.walk += c[14]; o.night += c[18]; for (i = 0; i < 10; i++) o.y[i] += c[2 + i]; if (c[24] > o.vn) { o.vn = c[24]; o.v = ((j.dic || {}).v || {})[c[23]] || ''; o.t = ((j.dic || {}).t || {})[c[25]] || ''; } }); }).catch(function () { ACG[g.gu] = 0; }); })); }).catch(function () { WAIT.acc = '사고 자료를 받지 못했습니다'; }); }
  function pinLoad() { var P = []; if (on.sig && PARTS.sig && !SIG) P.push(sigLoad()); if (on.pol && PARTS.pol && !POL) P.push(polLoad()); if (on.acc && PARTS.acc) P.push(accLoad()); if (P.length) Promise.all(P).then(function () { marks(true); say(); }); }
  function pins(L, C, R) {
    var inV = function (x) { var s = map.project(x.p); return s.x > -20 && s.x < innerWidth + 20 && s.y > 40 && s.y < innerHeight + 20; }, near = function (A, m) { return A.filter(function (x) { return dist(x.p, C) < R * 1.4 && inV(x); }).sort(function (a, b) { return dist(a.p, C) - dist(b.p, C); }).slice(0, m); };
    if (on.acc && PARTS.acc) { var A = Object.keys(ACC).map(function (k) { return ACC[k]; }).filter(function (x) { return x.n >= 5 && dist(x.p, C) < R * 1.4 && inV(x); }).sort(function (a, b) { return b.n - a.n; }), g = {}, m = 0; A.forEach(function (x) { var s = map.project(x.p), k = Math.round(s.x / 70) + '_' + Math.round(s.y / 40); if (g[k] || m >= (PHONE ? 16 : 26)) return; g[k] = 1; m++; L.push({ p: x.p, h: 0, n: '🚗 ' + x.n + '건', cl: 'ac' + (x.dead ? ' dd' : x.n >= 60 ? ' hi' : ''), f: function () { accCard(x); } }); }); }
    if (on.sig && PARTS.sig && SIG) near(SIG, PHONE ? 26 : 45).forEach(function (x) { L.push({ p: x.p, h: 5, b: '🚦', cl: 'sg', f: function () { sigCard(x); } }); });
    if (on.pol && PARTS.pol && POL) near(POL, 30).forEach(function (x) { L.push({ p: x.p, h: 12, b: x.st ? '🚔' : '👮', cl: 'po', f: function () { polCard(x); } }); });
    if (FIND) L.push({ p: FIND.p, h: 0, n: '📍 ' + FIND.n, cl: 'fd', f: function () { FIND = null; marks(true); } }); if (ME) L.push({ p: ME.p, h: 0, n: '내 위치', cl: 'me' });
  }
  var DIRN = { nt: '북쪽', et: '동쪽', st: '남쪽', wt: '서쪽', ne: '북동쪽', nw: '북서쪽', se: '남동쪽', sw: '남서쪽' }, MVN = { St: '직진', Lt: '좌회전', Ut: '유턴', Bs: '버스' };
  function sigCard(x) { var to = './#vw=' + x.p[1].toFixed(6) + ',' + x.p[0].toFixed(6) + ',1.1&cd=sgd:' + x.no; card('<h2>🚦 ' + esc(x.n) + '</h2><div id="sgw"><p>신호 기록을 받는 중입니다</p></div><a class="do" href="' + to + '">지도에서 자세히 보기</a>');
    var S = SIG.cell, k = Math.floor(x.p[1] / S[0] + 1e-9) + '_' + Math.floor(x.p[0] / S[1] + 1e-9); SIGC[k] = SIGC[k] || J(SITE + 'data/sigdir/c/' + k + '.json'); var W = $('sgw');
    SIGC[k].then(function (j) { if (!W.isConnected) return; var now = new Date(Date.now() + 9 * 3600e3), hm = now.getUTCHours() + now.getUTCMinutes() / 60, we = !(now.getUTCDay() % 6), best = null, bd = 1e9;
      ((j.its || {})[x.no] || []).forEach(function (r) { var ok = (r.mv || []).filter(function (m) { return m[2] != null && MVN[m[1]]; }); if (!ok.length) return; var a = String(r.from || '0:0').split(':'), t = +a[0] + (+a[1] || 0) / 60, d = Math.abs(t - hm); d = Math.min(d, 24 - d) + ((r.dow >= 6) !== we ? 6 : 0); if (d < bd) { bd = d; best = { r: r, mv: ok }; } });
      if (!best) { W.innerHTML = '<p>이 교차로는 방향별 초 기록이 아직 없습니다.</p>'; return; } var r = best.r, G = {}; best.mv.forEach(function (m) { (G[m[0]] = G[m[0]] || []).push(MVN[m[1]] + ' <b>' + Math.round(m[2]) + '초</b>'); });
      W.innerHTML = '<p>한 바퀴 <b>' + Math.round(r.cyc) + '초</b></p>' + Object.keys(G).map(function (d) { return '<p>' + (DIRN[d] || esc(d)) + '에서 오는 차: ' + G[d].join(', ') + '</p>'; }).join('') + '<small>녹색 길이입니다. ' + +r.day.slice(5, 7) + '월 ' + +r.day.slice(8) + '일(' + '월화수목금토일'.charAt(r.dow - 1) + ') ' + esc(r.from) + '~' + esc(r.to) + '에 실제로 돈 값이고, 지금 켜진 신호가 아닙니다. 길에서는 실제 신호등을 보십시오. 서울시 교통빅데이터플랫폼(T-Data) V2X 신호 잔여시간</small>';
    }).catch(function () { SIGC[k] = null; if (W.isConnected) W.innerHTML = '<p>신호 기록을 받지 못했습니다.</p>'; }); }
  function accCard(x) { var mx = Math.max.apply(null, x.y) || 1; card('<h2>🚗 이 100m 칸 사고 ' + x.n + '건</h2><p>2016~2025년 10년 합 · 사망 <b>' + x.dead + '명</b> · 중상 <b>' + x.sev + '명</b></p><p>보행자 피해 ' + x.walk + '건 · 밤(20~6시) ' + x.night + '건</p>' + (x.v ? '<p>가장 많은 위반: <b>' + esc(x.v) + '</b> ' + x.vn + '건</p>' : '') + '<div class="yb">' + x.y.map(function (n, i) { return '<i title="' + (2016 + i) + '년 ' + n + '건" style="height:' + Math.max(2, Math.round(n / mx * 44)) + 'px"><u>' + n + '</u></i>'; }).join('') + '</div><p class="yl"><span>2016</span><span>해마다 건수</span><span>2025</span></p><small>도로교통공단 교통사고분석시스템(TAAS). 100m 칸 가운데에 세운 것이라 정확한 사고 자리는 아닙니다.</small><a class="do" href="./#vw=' + x.p[1].toFixed(6) + ',' + x.p[0].toFixed(6) + ',1.1&ly=acc10&cd=a10:' + x.p[1].toFixed(6) + ',' + x.p[0].toFixed(6) + '">지도에서 자세히 보기</a>'); }
  function polCard(x) { card('<h2>' + (x.st ? '🚔 ' : '👮 ') + esc(x.n) + '</h2><p>' + (x.st ? esc(x.a) : esc(x.w) + ' · ' + esc(x.a)) + '</p>' + (x.t ? '<p><a href="tel:' + esc(String(x.t).replace(/[^0-9]/g, '')) + '">☎ ' + esc(x.t) + '</a></p>' : '') + '<small>' + (x.st ? '경찰민원24(2026-09-09)' : '경찰청 전국 지구대 파출소 주소 현황(2025-12-31)' + (x.near ? ' · 자리는 이름으로 찾은 것' : ' · 자리는 주소로 찾은 것')) + '</small>'); }

  /* ---------- 찾기 · 내 위치 ---------- */
  var FIND = null, ME = null, FL = null, FLP = null;
  var flat = function (t) { return String(t).toLowerCase().replace(/[\s·.,()\-]/g, ''); };
  function findLoad() { if (FLP) return FLP; if (RI && !NM2) return namesMore().then(findLoad); var A = []; PLACES.forEach(function (p) { A.push([p[0], '둘러볼 곳', [p[2], p[1]], 0]); }); NAMEA.forEach(function (x) { A.push([x[0], '교차로', [x[2], x[1]], 2]); });
    var add = function (p) { return p.catch(function () { FLP = null; }); };
    FLP = Promise.all([add(J(SITE + 'data/r/stations.json').then(function (j) { var g = {}; j.items.forEach(function (x) { if (g[x[0]]) return; g[x[0]] = 1; A.push([/역$/.test(x[0]) ? x[0] : x[0] + '역', '지하철역', [x[2], x[3]], 1]); }); })), add(polLoad().then(function () { (POL || []).forEach(function (x) { A.push([x.n, x.st ? '경찰서' : x.w, x.p, x.st ? 1 : 3]); }); })),
      add(J(SITE + 'data/regions.json').then(function (r) { var c = map.getCenter(), P = {}; r.regions.forEach(function (x) { if (x.sido === '11' || x.sido === '41' || (x.box[0] < c.lng && x.box[2] > c.lng && x.box[1] < c.lat && x.box[3] > c.lat)) P[x.repo] = 1; }); return Promise.all(Object.keys(P).map(function (k) { MAN[k] = MAN[k] || J(REPO(k) + 'manifest.json'); return MAN[k].then(function (m) { m.gus.forEach(function (g) { A.push([g.name, '시군구', [(g.box[0] + g.box[2]) / 2, (g.box[1] + g.box[3]) / 2], 0]); (g.d || []).forEach(function (d) { A.push([d[0], g.name, [d[1], d[2]], 1]); }); }); }).catch(function () { MAN[k] = null; }); })); }))]).then(function () { FL = A.map(function (x) { return { n: x[0], k: x[1], p: x[2], r: x[3], q: flat(x[0]) }; }); return FL; }); return FLP; }
  function findRun() { var q = flat($('fq').value), U = $('fl'); if (!q) { U.innerHTML = '<p>동, 교차로, 지하철역, 경찰서와 지구대 이름으로 찾습니다.</p>'; return; } if (!FL) { U.innerHTML = '<p>이름 목록을 받는 중입니다</p>'; findLoad().then(findRun); return; }
    var c = map.getCenter(), C = [c.lng, c.lat], L = []; FL.forEach(function (x) { var i = x.q.indexOf(q); if (i < 0) return; L.push([(x.q === q ? 0 : i === 0 ? 1 : 2) * 10 + x.r, dist(x.p, C), x]); }); L.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); findRun.L = L = L.slice(0, 12).map(function (x) { return x[2]; });
    U.innerHTML = L.length ? L.map(function (x, i) { return '<button data-f="' + i + '"><b>' + esc(x.n) + '</b><span>' + esc(x.k) + ' · ' + (dist(x.p, C) / 1000).toFixed(1) + 'km</span></button>'; }).join('') : '<p>그 이름을 찾지 못했습니다. 번지 주소는 지도의 찾기에서 됩니다.</p>'; }
  function findOpen(f) { $('find').classList.toggle('on', f); $('fb').classList.toggle('on', f); if (f) { card(null); $('fq').value = ''; findRun(); findLoad().then(findRun); $('fq').focus(); } else $('fq').blur(); }
  function goTo(p, z) { follow(null); ORB = 0; $('stop').classList.remove('on'); tools(); card(null); map.flyTo({ center: p, zoom: z || 16.3, pitch: 58, bearing: map.getBearing(), duration: 2200, essential: true }); }
  function findPick(i) { var x = (findRun.L || [])[i]; if (!x) return; FIND = { p: x.p, n: x.n }; findOpen(false); goTo(x.p, x.k === '시군구' ? 14.2 : 16.3); marks(true); }
  $('fb').onclick = function () { findOpen(!$('find').classList.contains('on')); }; $('fq').oninput = findRun; $('fq').onkeydown = function (e) { if (e.key === 'Enter') findPick(0); if (e.key === 'Escape') findOpen(false); }; $('fl').onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) findPick(+b.getAttribute('data-f')); };
  $('me').onclick = function () { var bad = function (t) { $('me').classList.remove('on'); card('<h2>📍 위치를 잡지 못했습니다</h2><p>' + t + '</p>'); }; if (!navigator.geolocation) return bad('이 기기에서는 위치를 쓸 수 없습니다.'); $('me').classList.add('on');
    navigator.geolocation.getCurrentPosition(function (g) { var p = [g.coords.longitude, g.coords.latitude]; $('me').classList.remove('on'); if (!(p[1] > 33 && p[1] < 38.7 && p[0] > 124.5 && p[0] < 132)) return bad('지도 밖의 자리입니다.'); ME = { p: p }; goTo(p, 16.6); marks(true); }, function (e) { bad(e.code === 1 ? '위치 허용이 꺼져 있습니다. 브라우저의 위치 권한을 켜고 다시 눌러 주십시오.' : '잠시 뒤 하늘이 트인 곳에서 다시 눌러 주십시오.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }); };
  API.find = findPick; API.findLoad = findLoad; API.pin = function (k, v) { on[k] = v; pinLoad(); marks(true); tools(); };

  /* ---------- 아래 단추·설명 ---------- */
  var NARROW = function () { return innerWidth <= 820 || innerHeight <= 520; }, FOLD = NARROW();
  function fold(f) { FOLD = f && NARROW(); $('bot').classList.toggle('fold', FOLD); tools(); say(); }
  function tools() { var T = []; if (NARROW()) T.push(['fold', FOLD ? '☰ 보기 고르기' : '접기 ▾', FOLD]); if (PARTS.cars) { T.push(['cars', '🚙 차 흐름', on.cars]); if (PARTS.sgs) { T.push(['sgs', '🚥 신호에 서기', on.sgs && on.cars]); if (PARTS.cnt !== false) T.push(['cnt', '⏱ 남은 초', on.cnt && on.sgs && on.cars]); T.push(['foc', '🔦 신호 위주', on.foc && on.sgs && on.cars]); } T.push(['ride', '🏁 차 따라가기', !!FOL]); } T.push(['orb', '🔄 빙 둘러보기', !!ORB]); if (PARTS.cctv) { T.push(['cctv', '🎥 CCTV 자리', on.cctv]); T.push(['wall', '📺 가까운 4대', $('wall').classList.contains('on')]); } if (PARTS.sig) T.push(['sig', '🚦 신호', on.sig]); if (PARTS.acc) T.push(['acc', '🚗 사고 10년', on.acc]); if (PARTS.pol) T.push(['pol', '👮 관서', on.pol]); if (PARTS.elv) T.push(['elv', '⛰ 땅 높이', on.elv]); if (PARTS.bht) T.push(['bht', '🏢 건물 높이', on.bht]); T.push(['name', '🏷 이름', on.name]); T.push(['terms', '📄 자료와 조건', false]); $('tools').innerHTML = T.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (t[2] ? 'on' : '') + '">' + t[1] + '</button>'; }).join(''); }
  $('tools').onclick = function (e) { var b = e.target.closest('[data-t]'), k = b && b.getAttribute('data-t'); if (!k) return; if (k === 'fold') return fold(!FOLD); if (k === 'elv' || k === 'bht') { on[k] = !on[k]; WAIT = {}; pinSave(); elvGo(); tools(); say(); return; }
    if (PIN.indexOf(k) >= 0) { on[k] = !on[k]; WAIT = {}; pinSave(); pinLoad(); marks(true); if (on[k] && map.getZoom() < 14.2) map.easeTo({ zoom: 15, duration: 900 }); }
    else if (k === 'cars' || k === 'name') { on[k] = !on[k]; if (k === 'cars' && !on.cars) follow(null); if (k === 'cars') { if (on.cars && seedC) sgEnsure(seedC); sgBind(); } marks(true); map.triggerRepaint(); } else if (k === 'foc') { on.foc = !(on.foc && on.sgs && on.cars); if (on.foc && !sgOn()) { on.sgs = on.cars = true; if (seedC) sgEnsure(seedC); sgBind(); } focPaint(); map.triggerRepaint(); } else if (k === 'cnt') { on.cnt = !(on.cnt && on.sgs && on.cars); if (on.cnt && !sgOn()) { on.sgs = on.cars = true; if (seedC) sgEnsure(seedC); sgBind(); } scPlace(); SG.t = 0; say(); map.triggerRepaint(); } else if (k === 'sgs') { on.sgs = !(on.sgs && on.cars); if (on.sgs) on.cars = true; if (on.sgs && seedC) sgEnsure(seedC); sgBind(); map.triggerRepaint(); } else if (k === 'cctv') { on.cctv = !on.cctv; ccList(); poles(); } else if (k === 'wall') return wall(); else if (k === 'orb') { ORB = ORB ? 0 : 1; if (ORB) FOL = null; $('stop').classList.toggle('on', !!ORB); map.triggerRepaint(); }
    else if (k === 'ride') { if (FOL) follow(null); else { var W = innerWidth / 2, H = innerHeight / 2, best = null, bd = 1e9; CAR.forEach(function (q) { if (q.x == null || q.L.g > 4) return; var c = map.getCenter(), d = dist([q.x, q.y], [c.lng, c.lat]) - Math.min(200, vOf(q.L.id) * 4); if (d < bd) { bd = d; best = q; } }); if (best) follow(best); else card('<h2>따라갈 차가 없습니다</h2><p>지금 속도 자료가 있는 큰길로 옮긴 뒤 다시 눌러 주십시오.</p>'); } }
    else if (k === 'terms') terms(); tools(); say(); };
  $('stop').onclick = function () { ORB = 0; follow(null); tools(); map.easeTo({ zoom: Math.min(16.6, map.getZoom()), pitch: 58, duration: 900 }); };
  var z14 = function () { return map.getZoom() > 13.6; };
  function say() { var M = MODES[MODE], S = $('say'), t = SPD ? new Date(SPD.at * 1000 + 9 * 3600e3).toISOString().slice(11, 16) : '', out = [];
    if (MODE === 'heat') { out.push('<b>온도가 아니라 사람 수입니다.</b> 밝을수록 그 시각에 머문 사람이 많습니다. <i style="width:90px;background:linear-gradient(90deg,' + inferno.join(',') + ')"></i>적음에서 많음 <i style="background:#4b5066"></i>값 없음'); }
    else if (MODE === 'nvg') out.push('<b>야간투시 느낌으로 칠한 화면입니다.</b> 실제 카메라 영상이 아닙니다.');
    else if (MODE === 'night') out.push('건물 창문 불빛은 꾸민 것입니다.');
    if (map.getZoom() < 14 && MODE !== 'heat') out.push('가까이 당기면 건물과 차가 나옵니다.');
    else if (on.cars && PARTS.cars) out.push(NRON() ? '<b>지금 실측이 아닙니다.</b> 속도 자료가 ' + t + '에서 멈춰, 길 색과 차는 <b>평소 속도</b>(이 요일·이 시각에 쌓인 값의 가운데값)로 보입니다. <i style="background:' + M.spd[2] + '"></i>원활<i style="background:' + M.spd[1] + '"></i>서행<i style="background:' + M.spd[0] + '"></i>정체. <b>차는 모의입니다.</b>' + (PARTS.est !== false ? ' 색이 없는 길의 차는 어림한 속도로 달립니다.' : '') : fresh() ? '길 색은 ' + t + '에 받은 실측 속도입니다. <i style="background:' + M.spd[2] + '"></i>원활<i style="background:' + M.spd[1] + '"></i>서행<i style="background:' + M.spd[0] + '"></i>정체. <b>차는 그 속도에 맞춘 모의입니다.</b>' + (PARTS.est !== false ? ' 색이 없는 길은 실측이 없어 그 길의 차는 어림한 속도로 달립니다.' : '') : SPD ? '속도 자료가 ' + t + ' 것이라 지금 값으로 쓰지 않습니다. 그래서 길 색과 차가 나오지 않습니다.' : '속도 자료를 받는 중입니다.');
    if (FOLD && MODE !== 'heat' && z14() && on.cars && PARTS.cars && HAVE()) out = ['<b>' + (MODE === 'nvg' ? '야간투시는 색칠이고 차는 모의입니다.' : MODE === 'night' ? '창문 불빛과 차는 꾸민 것입니다.' : '차는 모의입니다.') + '</b> ' + (NRON() ? '<b>지금 실측 아님</b> · 길 색은 평소 속도' : '길 색은 ' + t + ' 실측 속도') + (PARTS.est !== false ? ' · 색 없는 길의 차는 어림 속도' : '') + (on.acc && PARTS.acc ? ' · 숫자는 10년 사고' : '') + '<br><i style="margin-left:0;background:' + M.spd[2] + '"></i>원활<i style="background:' + M.spd[1] + '"></i>서행<i style="background:' + M.spd[0] + '"></i>정체'];
    if (sgOn() && SG.n + SG.m > 0 && z14() && MODE !== 'heat' && HAVE()) { if (FOLD) out[0] += '<br><i style="margin-left:0;background:#ff2d3b"></i>정지선 띠 = 신호 기록으로 어림한 색'; else out.push('<b>차는 신호 ' + (SG.n + SG.m) + '곳에서 섭니다.</b> 정지선 띠의 색은 서울시 신호 기록으로 어림한 것이고 실제 신호등과 다를 수 있습니다. 신호 기록이 없는 교차로에서는 서지 않습니다.' + (on.cnt && PARTS.cnt !== false ? (map.getZoom() >= 15.6 ? ' 숫자는 남은 초 어림입니다 — <b style="color:#ff2d3b">붉은 숫자</b>는 녹색까지, <b style="color:#12a85c">초록 숫자</b>는 녹색이 끝날 때까지, ↑ 직진 ← 좌회전.' : ' 더 당기면 방향별 남은 초가 나옵니다.') : '') + (SG.m ? ' 그 가운데 ' + SG.m + '곳은 켜지는 때를 몰라 길이만 기록·계획대로입니다(회색 「녹 42」 = 녹색 길이 42초 · 남은 초 아님).' : '')); }
    if (on.elv && PARTS.elv && ELV) out.push(elvOn() ? (MODE === 'day' ? '땅 색은 높이입니다. <i style="width:70px;background:linear-gradient(90deg,#a9c9d0,#d8e3dc,#f6f2e2,#e6c996,#a98560)"></i>낮음에서 높음. ' : '') + '<b>땅 높이는 위성 자료로 어림한 값입니다.</b>' : '땅 높이는 서울과 그 둘레만 있습니다.');
    Object.keys(WAIT).forEach(function (k) { if (on[k] || k === 'elv') out.push('<b>' + WAIT[k] + '.</b>'); }); if (on.acc && PARTS.acc && z14() && !FOLD) out.push('사고 숫자는 100m 칸마다 10년 합입니다. 붉은 것은 사망사고가 있던 칸입니다.');
    $('cr').textContent = '© OpenStreetMap 기여자 · 국가교통정보센터 · 서울시' + (BXY ? ' · 건물 일부 Qian Shi 외(CC BY 4.0)' : '') + (on.acc && PARTS.acc ? ' · 도로교통공단' : '') + (on.pol && PARTS.pol ? ' · 경찰청' : '') + (MODE === 'sat' ? ' · 위성 사진 브이월드(국토교통부)' : '') + (elvOn() ? ' · 땅 높이 Copernicus WorldDEM-30 © DLR e.V. · © Airbus' : '');
    S.innerHTML = '<span>' + out.join('<br>') + '</span>'; S.style.display = out.length ? '' : 'none'; }
  function card(h, wide) { var C = $('card'); if (C.querySelector('video')) stopPlay(); if (!h) { C.classList.remove('on'); C.innerHTML = ''; return; } C.className = 'g on' + (wide ? ' wide' : ''); C.innerHTML = '<button class="x" aria-label="닫기">✕</button>' + h; C.scrollTop = 0; C.querySelector('.x').onclick = function () { card(null); }; }
  function terms() { var P = { yes: '출처만 적으면 됨', ask: '먼저 물어봐야 함', no: '빼야 함' }; card('<h2>자료와 이용 조건</h2><p>나중에 유료로 할 때는 부분마다 따로 끌 수 있습니다.</p><table><tr><th>자료</th><th>조건</th><th>유료로 할 때</th></tr>' + TERMS.map(function (t) { return '<tr><td><b>' + esc(t.data) + '</b><br>' + esc(t.from) + '</td><td>' + esc(t.term) + '</td><td>' + (P[t.pay] || esc(t.pay)) + '</td></tr>'; }).join('') + '</table>', true); }
  $('hri').value = HOUR; function hrs() { $('hrt').textContent = HOUR + '시'; $('hrd').textContent = WE ? '주말' : '평일'; } hrs();
  $('hri').oninput = function () { HOUR = +this.value; hrs(); clearTimeout(cellT); cellT = setTimeout(heatPaint, 60); }; $('hrd').onclick = function () { WE = !WE; hrs(); heatPaint(); }; API.hour = function (h, we) { HOUR = h; if (we != null) WE = we; $('hri').value = h; hrs(); heatPaint(); };
  $('go').innerHTML = PLACES.map(function (p, i) { return '<button data-p="' + i + '">' + p[0] + '</button>'; }).join('');
  $('go').onclick = function (e) { var b = e.target.closest('[data-p]'); if (!b) return; var p = PLACES[+b.getAttribute('data-p')]; follow(null); ORB = 0; $('stop').classList.remove('on'); tools(); card(null); map.flyTo({ center: [p[2], p[1]], zoom: p[3], pitch: p[4], bearing: p[5], duration: 2600, essential: true }); };
  function hash() { if (FOL || ORB || HOOK.manual) return; var c = map.getCenter(); try { history.replaceState(null, '', '#at=' + c.lat.toFixed(5) + ',' + c.lng.toFixed(5) + ',' + map.getZoom().toFixed(2) + ',' + Math.round(map.getPitch()) + ',' + Math.round(map.getBearing()) + (MODE === 'day' ? '' : '&m=' + MODE)); } catch (e) {} }

  /* ---------- 누르기: 건물 · 길 ---------- */
  map.on('click', function (e) { if ($('find').classList.contains('on')) { findOpen(false); return; } if (FOL || !ready) return; var ids = Object.keys(BT).map(function (k) { return 'b_' + k; }).filter(function (k) { return map.getLayer(k); }), f = map.queryRenderedFeatures(e.point, { layers: ids })[0];
    if (f) { var p = f.properties, c = CELLS[p.g], h = '<h2>🏢 ' + esc(p.n || '이름 없는 건물') + '</h2><p>' + (p.hs ? '높이 <b>' + p.h + 'm</b>(' + ELV.src[p.hs] + ')' + (p.lv ? ' · ' + p.lv + '층' : '') : p.lv ? '<b>' + p.lv + '층</b> · 높이 약 ' + p.h + 'm(층마다 3m로 어림)' : '층수 기록이 없어 <b>3층으로 어림</b>해 세웠습니다') + '</p>' + (elvOn() ? '<p>이 자리 땅 높이 <b>약 ' + Math.round(elvZ(e.lngLat.lng, e.lngLat.lat)) + 'm</b>(위성 자료로 어림)</p>' : ''); if (MODE === 'heat' && c) h += '<p>이 자리 250m 칸의 ' + (WE ? '주말' : '평일') + ' ' + HOUR + '시 <b>약 ' + val(c).toLocaleString() + '명</b></p><small>' + esc(PG.src || '') + ' · 내국인만</small>'; card(h + '<small>' + (p.y ? '건물 모양: 위성 사진에서 뽑은 윤곽(Qian Shi 외, CC BY 4.0). 실제와 다를 수 있습니다.' : '건물 모양과 층수: © OpenStreetMap 기여자(ODbL). 건축물대장과 다를 수 있습니다.') + '</small>'); return; }
    var q = [[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], r = map.queryRenderedFeatures(q, { layers: ['rd1'] })[0]; if (r) { var L = LK[r.properties.id], v = vOf(L.id); card('<h2>🛣 ' + esc(L.n || '이름 없는 길') + '</h2><p>' + (v ? '지금 <b>' + v + 'km/h</b>' : '지금 속도 값이 없습니다. 원활하다는 뜻이 아닙니다') + (L.lim ? ' · 제한 ' + L.lim + 'km/h' : '') + ' · ' + L.ln + '차로</p><small>국가교통정보센터 교통소통정보 · 표준노드링크</small>'); return; } card(null); });
  map.on('dragstart', function () { if (!FOLD && NARROW()) fold(true); if ($('find').classList.contains('on')) findOpen(false); });
  ['dragstart', 'wheel', 'touchstart'].forEach(function (k) { map.on(k, function (e) { if (ORB && k !== 'touchstart') { ORB = 0; $('stop').classList.remove('on'); tools(); } }); });

  /* ---------- 시작 ---------- */
  window.addEventListener('resize', function () { map.resize(); marks(true); var n = NARROW(); if (n !== fold.was) { fold.was = n; fold(n); } }); fold.was = NARROW();
  map.on('load', function () { map.resize();   // 처음에 칸 크기가 0 으로 재졌을 때를 대비
    ['z_green', 'z_water', 'z_minor'].forEach(function (k) { map.addLayer({ id: k, type: 'background', layout: { visibility: 'none' } }); });
    map.addSource('cells', { type: 'geojson', data: EMPTY }); map.addLayer({ id: 'cells', type: 'fill', source: 'cells', layout: { visibility: 'none' }, paint: { 'fill-color': '#1b0c41', 'fill-opacity': 0.62 } });
    map.addSource('rd', { type: 'geojson', data: EMPTY, maxzoom: 14, tolerance: 0.2 }); ['rd0', 'rd1'].forEach(function (k) { map.addLayer({ id: k, type: 'line', source: 'rd', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#fff' } }); });
    map.addSource('ln', { type: 'geojson', data: EMPTY, maxzoom: 16, tolerance: 0.2 }); map.addLayer({ id: 'ln', type: 'line', source: 'ln', minzoom: 16.2, paint: { 'line-color': '#fff' } }); map.addLayer({ id: 'z_bld', type: 'background', layout: { visibility: 'none' } }); map.addSource('pole', { type: 'geojson', data: EMPTY }); map.addLayer({ id: 'pole', type: 'fill-extrusion', source: 'pole', minzoom: 13, paint: { 'fill-extrusion-color': '#7c3aed', 'fill-extrusion-height': 16 } });
    J(SITE + 'data/sky/parts.json').then(function (p) { TERMS = p.terms; Object.keys(p.parts).forEach(function (k) { PARTS[k] = p.parts[k].on !== false; }); if (!PARTS.sky) { $('wait').innerHTML = '입체 지도는 지금 꺼 두었습니다.<br><br><a href="./">지도로 돌아가기</a>'; return Promise.reject('off'); }
      if (PARTS.cars) map.addLayer(carLayer, 'pole');
      if (PARTS.cars && PARTS.sgs) { var SGC = ['match', ['coalesce', ['feature-state', 'c'], 9], 0, '#ff2d3b', 1, '#ffc21a', 2, '#19e07a', '#8a93a6']; map.addSource('sgb', { type: 'geojson', data: EMPTY });
        map.addLayer({ id: 'sgl', type: 'line', source: 'sgb', minzoom: 14.3, filter: ['==', ['get', 'k'], 0], layout: { 'line-cap': 'butt' }, paint: { 'line-color': SGC, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 14, 2, 16, 3, 19, 15] } }, 'z_bld');
        map.addLayer({ id: 'sgp', type: 'fill-extrusion', source: 'sgb', minzoom: 15, filter: ['==', ['get', 'k'], 2], paint: { 'fill-extrusion-color': '#5b6475', 'fill-extrusion-height': 5.6 } }, 'pole');
        map.addLayer({ id: 'sgh', type: 'fill-extrusion', source: 'sgb', minzoom: 15, filter: ['==', ['get', 'k'], 1], paint: { 'fill-extrusion-color': SGC, 'fill-extrusion-base': 5.6, 'fill-extrusion-height': 7.4 } }, 'pole'); } else on.sgs = false;
      ready = true; on.cctv = PARTS.cctv; on.inc = PARTS.inc; LS('tg_sky_on').split(',').forEach(function (k) { if (PIN.indexOf(k) >= 0) on[k] = true; }); setMode(MODE); fold(true); say(); pinLoad(); elvGo(); $('wait').className = 'off';
      if (PARTS.seoul !== false) J(SITE + 'data/sky/roads/index.json').then(function (i) { RI = i.gu; roadMore(); }).catch(function () {});
      return Promise.all([J(SITE + 'data/base/index.json').then(function (i) { TB = i; TB.has = {}; i.tiles.forEach(function (t) { TB.has[t[0] + '_' + t[1]] = 1; }); baseLoad(); }), Promise.all([J(SITE + 'data/maps/bld6/index.json'), J(SITE + 'data/sky/over-road.json').catch(function () { return { hide: {} }; }), PARTS.seoul === false ? { tiles: {} } : J(SITE + 'data/sky/bld/index.json').catch(function () { return { tiles: {} }; })]).then(function (a) { OVER = a[1].hide; BI = a[0].tiles; BX = a[2].tiles; bldLoad(); }), J(SITE + 'data/sky/roads-six.json').then(function (r) { RD = r; prep(r); roads(); roadMore(); lanes(true); seed(true); return speedLoad(); }), J(SITE + 'data/sky/names-six.json').then(function (i) { nameAdd(i.items); marks(true); })].map(function (p) { return p.catch(function (e) { API.err = String(e); }); }));   // 하나가 안 와도 나머지는 그린다
    }).then(function () { incLoad(); ccList(); API.ok = true; }).catch(function (e) { if (e !== 'off' && !ready) $('wait').innerHTML = '자료를 받지 못했습니다. 통신을 확인하고 다시 열어 주십시오.<br><br><a href="./">지도로 돌아가기</a>'; API.err = String(e); });
    map.on('render', place); map.on('render', scPlace); map.on('zoomend', function () { focPaint(); }); map.on('moveend', function () { if (FOL || ORB) { if (!marks.t || Date.now() - marks.t > 700) { marks.t = Date.now(); seed(); lanes(); baseLoad(); bldLoad(); roadMore(); marks(); if (ELV) ELV.move(); } return; } baseLoad(); bldLoad(); roadMore(); peopleLoad(); seed(); lanes(); ccList(); pinLoad(); marks(); say(); hash(); if (ELV) ELV.move(); });
    if (!HOOK.manual) { setInterval(function () { if (!document.hidden) { speedLoad(); incLoad(); nrEnsure(); } }, 180000); } lastT = NOW(); tick();
  });
})();
