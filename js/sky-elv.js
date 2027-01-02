/* 데이터 압축지도 — ⛰ 입체 지도의 땅 높이 · 🏢 건물 높이 기록 (2027-01-02 · 형님 「서초구 시험판 만들기」 → 「3d지도를 서울전체로 확대」)
   단추를 켤 때만 sky.js 가 이 파일을 받는다. 끄면 그전 입체 지도와 똑같다. 부분 끄기 = data/sky/parts.json 의 elv(땅) · bht(건물)
   땅 = data/sky/elv/seoul.json (위성 겉높이에서 어림한 100m 칸 · tools/sky/elv-bake.py). 그림 조각을 두지 않고 숫자 한 장을 받아 이 기기에서 조각을 만든다 — 그래서 서울 전체가 압축 130KB 쯤이다. 구마다 나누지 않은 것은 경계에서 땅이 끊기지 않게 하려는 것이다
   건물 = data/sky/hgt/<조각>.json (높이 기록이 있는 건물만 · tools/sky/hgt-bake.py). 지금 보는 조각만 받는다 */
window.tgSkyElv = function (K) {
  'use strict';
  var map = K.map, KX = 88800, KY = 111000, N = 128, IX = null, D = {}, cur = null, live = false, shown = false, coat = '', TU = null, TUN = null, HI = null, HG = {}, API = {};
  /* ---------- 땅: 숫자 풀기 · 자리의 높이 ---------- */
  function open1(g, step) { var n = g.w * g.h, a = new Float32Array(n), x, y, v, r0 = 0, i = 0; for (y = 0; y < g.h; y++) { for (x = 0; x < g.w; x++, i++) { if (x) v += g.d[i]; else { r0 += g.d[i]; v = r0; } a[i] = v * step; } } return { b: g.box, w: g.w, h: g.h, a: a, ex: g.w / (g.box[2] - g.box[0]), ey: g.h / (g.box[3] - g.box[1]) }; }
  function bil(g, lo, la) { var x = Math.max(0, Math.min(g.w - 1.001, (lo - g.b[0]) * g.ex - 0.5)), y = Math.max(0, Math.min(g.h - 1.001, (g.b[3] - la) * g.ey - 0.5)), i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * g.w + i, a = g.a; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + g.w] * (1 - u) + a[k + g.w + 1] * u) * v; }
  function zAt(lo, la) { if (!cur) return 0; var f = cur.fine, e = Math.min((lo - f.b[0]) * KX, (f.b[2] - lo) * KX, (la - f.b[1]) * KY, (f.b[3] - la) * KY) / 600; if (e >= 1) return bil(f, lo, la); var w = bil(cur.wide, lo, la); return e <= 0 ? w : w * (1 - e) + bil(f, lo, la) * e; }
  function inside(c) { return IX && IX.gu.filter(function (g) { return c.lng > g.box[0] && c.lng < g.box[2] && c.lat > g.box[1] && c.lat < g.box[3]; })[0]; }
  /* ---------- 땅: 조각 그림(Terrarium)을 이 기기에서 만든다 ---------- */
  function low(lo, la, d) { var e = d * 0.79; return Math.min(zAt(lo, la), zAt(lo - d, la), zAt(lo + d, la), zAt(lo, la - e), zAt(lo, la + e)); }   /* 먼 땅은 칸이 굵으니 둘레에서 낮은 값을 쓴다: 건물과 차를 덮지 않게 */
  function px(z, x, y) { var o = new Uint8ClampedArray(N * N * 4), n = Math.pow(2, z), i, j, k = 0, la, h, lowz = z < 13 ? 360 / n / N * 0.75 : 0; for (j = 0; j < N; j++) { la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + j / N) / n))) * 180 / Math.PI; for (i = 0; i < N; i++, k += 4) { h = (lowz ? low((x + i / N) / n * 360 - 180, la, lowz) : zAt((x + i / N) / n * 360 - 180, la)) + 32768; o[k] = h >> 8; o[k + 1] = h & 255; o[k + 2] = (h * 256) & 255; o[k + 3] = 255; } } return o; }   /* 라이브러리는 조각의 첫 화소를 가장자리 값으로 읽는다(가운데가 아님) */
  function bake(z, x, y, dark) {   // 땅 색(낮음 옅은 청록 회색 → 높음 갈색. 파랑으로 두면 한강 둘레 낮은 동네가 물처럼 보인다)과 그늘을 한 장에. 화면의 색 층 대신 이것 하나만 얹는다
    var S = N * 2, o = new Uint8ClampedArray(S * S * 4), n = Math.pow(2, z), i, j, k = 0, la = [], lo = [], px1 = 40075016.7 / n / S * 0.7933, P = Math.max(1, Math.min(24, Math.round(60 / px1))), Q = S + 2 * P, H = new Float32Array(Q * Q), m = px1 * 2 * P;   /* 기울기는 앞뒤 60m 를 재서 100m 칸의 각진 자국을 죽인다 */
    for (i = -P; i < S + P; i++) { lo.push((x + (i + 0.5) / S) / n * 360 - 180); la.push(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (i + 0.5) / S) / n))) * 180 / Math.PI); }
    for (j = 0; j < Q; j++) for (i = 0; i < Q; i++) H[j * Q + i] = zAt(lo[i], la[j]);
    for (j = P; j < S + P; j++) for (i = P; i < S + P; i++, k += 4) { var q = j * Q + i, h = H[q], gx = (H[q + P] - H[q - P]) / m * 1.6, gy = (H[q + P * Q] - H[q - P * Q]) / m * 1.6, L = (0.5 * gx + 0.5 * gy + 0.7071) / Math.sqrt(1 + gx * gx + gy * gy) - 0.7071, c = tint(h), t = dark ? 0 : c[3], sh = L < 0 ? Math.min(0.5, -L * 1.5) : 0, li = L > 0 ? Math.min(dark ? 0.14 : 0.4, L * (dark ? 0.5 : 1.3)) : 0, al = 1 - (1 - t) * (1 - sh) * (1 - li), w = t * (1 - sh) * (1 - li), v = li;
      if (al < 0.004) continue; o[k] = (c[0] * w + 48 * sh * (1 - li) * (dark ? 0 : 1) + 255 * v) / al; o[k + 1] = (c[1] * w + 60 * sh * (1 - li) * (dark ? 0 : 1) + 255 * v) / al; o[k + 2] = (c[2] * w + 88 * sh * (1 - li) * (dark ? 0 : 1) + 255 * v) / al; o[k + 3] = al * 255; }
    return { d: o, s: S }; }
  var RAMP = [[0, 150, 190, 200, 0.42], [12, 184, 211, 212, 0.38], [20, 216, 227, 220, 0.38], [32, 246, 240, 220, 0.4], [50, 240, 220, 178, 0.42], [80, 226, 195, 142, 0.3], [130, 207, 168, 120, 0]];
  function tint(h) { var i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < h) i++; var a = RAMP[i - 1], b = RAMP[i], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t]; }
  function pic(d, s, raw) { var im = new ImageData(d, s, s); if (K.png) return K.png(im).then(function (b) { return { data: b }; }); return createImageBitmap(im, raw ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : { premultiplyAlpha: 'premultiply' }).then(function (b) { return { data: b }; }); }
  function proto(q) { var m = /^tgelv:\/\/(\w)\/\w+\/(\d+)\/(\d+)\/(\d+)$/.exec(q.url), t = performance.now(), r = m[1] === 'z' ? { d: px(+m[2], +m[3], +m[4]), s: N } : bake(+m[2], +m[3], +m[4], m[1] === 'n'); API.ms += performance.now() - t; API.made++; return pic(r.d, r.s, m[1] === 'z'); }
  function look() { var M = K.mode(); return M === 'heat' ? '' : M === 'day' ? 'd' : 'n'; }
  function paint() { if (!shown) return; var v = look(); if (v === coat) return; if (map.getLayer('elv_co')) map.removeLayer('elv_co'); if (map.getSource('elvc')) map.removeSource('elvc'); coat = v; if (!v) return;
    map.addSource('elvc', { type: 'raster', tiles: ['tgelv://' + v + '/' + cur.k + '/{z}/{x}/{y}'], tileSize: 256, minzoom: 9, maxzoom: 14, bounds: cur.wide.b }); map.addLayer({ id: 'elv_co', type: 'raster', source: 'elvc', paint: { 'raster-fade-duration': 0 } }, 'z_minor'); }
  function tun(f) { ['rd0', 'rd1'].forEach(function (l) { map.setFilter(l, f ? ['!=', ['get', 't'], 4] : null); }); if (f && !TU) TU = K.J(K.site + 'data/sky/elv/tunnel.json').then(function (j) { TUN = j; K.base().on.forEach(tunB); }).catch(function () { TU = null; }); K.base().on.forEach(tunB); }
  function tunB(k) { var b = K.base(), L = shown && TUN && String(TUN.bake) === String(b.bake) && TUN.tiles[k]; if (map.getLayer('m_' + k)) map.setFilter('m_' + k, L ? ['!', ['in', ['get', 'k'], ['literal', L]]] : null); }   /* 바탕 길의 터널 */
    /* 터널은 땅속이라 산 위에 그리지 않는다 */
  function show(f) { if (f === shown) return; shown = f; tun(f);
    if (f) { map.addSource('elv', { type: 'raster-dem', tiles: ['tgelv://z/' + cur.k + '/{z}/{x}/{y}'], tileSize: 256, encoding: 'terrarium', minzoom: 9, maxzoom: 13, bounds: cur.wide.b }); map.setTerrain({ source: 'elv', exaggeration: 1 });
      var T = map.terrain && map.terrain.tileManager; if (T && T.deltaZoom === 1) { T.deltaZoom = 0; T.tileSize *= 2; }   /* 땅에 입히는 그림 조각을 크게 잡아 수를 줄인다(서른 장을 넘으면 라이브러리가 매번 모두 다시 그린다). deltaZoom 을 0 으로 함께 내려야 땅이 제 배율의 높이를 쓴다 — 2 로 올리면 땅만 네 배 거칠어져 낮은 집과 차가 묻힌다(2027-01-02 남태령에서 583동이 327동으로 줄었던 까닭) */
      paint(); }
    else { map.setTerrain(null); coat = ''; if (map.getLayer('elv_co')) map.removeLayer('elv_co'); ['elvc', 'elv'].forEach(function (s) { if (map.getSource(s)) map.removeSource(s); }); }
    API.live = f; K.changed(); map.triggerRepaint(); }
  function land() {   // 켜져 있고 서울 안이면 세우고, 밖이면 눕힌다
    if (!live) { if (shown) show(false); return Promise.resolve(); }
    return (IX ? Promise.resolve() : K.J(K.site + 'data/sky/elv/index.json').then(function (j) { IX = j; })).then(function () { var g = inside(map.getCenter()); if (!g || map.getZoom() < 11.5) { show(false); return; }
      return (D[g.k] ? Promise.resolve(D[g.k]) : K.J(K.site + 'data/sky/elv/' + g.k + '.json').then(function (j) { return D[g.k] = { k: g.k, fine: open1(j.fine, j.step), wide: open1(j.wide, j.step) }; })).then(function (d) { if (!live) return; if (cur !== d) { show(false); cur = d; } show(true); }); });
  }
  if (!window.tgSkyElv.p) { window.tgSkyElv.p = 1; maplibregl.addProtocol('tgelv', function (q) { return window.tgSkyElv.f(q); }); } window.tgSkyElv.f = proto;
  /* ---------- 건물: 높이 기록 입히기 ---------- */
  function wear(k) { var t = K.bld()[k], g = HG[k]; if (!t || !t.f) return; var on = HG.on, n = 0; if (on && !(g && g.b)) return; if (!on && !t.worn) return; var m = {}; if (on) g.b.forEach(function (q) { m[q[0]] = q; });
    t.f.forEach(function (f) { var p = f.properties, q = m[p.i]; if (p.h0 === undefined) p.h0 = p.h; if (q) { p.h = q[1] || q[2] * 3; p.kn = q[2] || p.lv || Math.max(1, Math.round(p.h / 3)); p.hs = q[1] ? q[3] : 0; n++; } else { p.h = p.h0; delete p.kn; delete p.hs; } }); t.worn = on; var s = map.getSource('b_' + k); if (s) s.setData({ type: 'FeatureCollection', features: t.f }); API.worn += on ? n : 0; }
  function bld(k) { if (!HG.on) return; (HI ? Promise.resolve() : HG.p = HG.p || K.J(K.site + 'data/sky/hgt/index.json').then(function (j) { HI = j; })).then(function () { if (!HI.tiles[k]) return; if (HG[k]) return wear(k); HG[k] = {}; return K.J(K.site + 'data/sky/hgt/' + k + '.json').then(function (j) { HG[k] = j; wear(k); }).catch(function () { HG[k] = null; }); }).catch(function () { HG.p = null; }); }
  API.live = false; API.ms = 0; API.made = 0; API.worn = 0; API.pt = function (x) { if (x.ez === undefined || x.ec !== cur) { x.ez = zAt(x.p[0], x.p[1]); x.ec = cur; } var z = x.ez; return map.transform.locationToScreenPoint(maplibregl.LngLat.convert(x.p), { getElevationForLngLat: function () { return z; } }); }; /* 이름표 자리: 땅 높이를 한 번만 재어 둔다 */
  API.z = function (lo, la) { return shown ? zAt(lo, la) : 0; }; API.move = land; API.paint = paint; API.bld = bld; API.tun = tunB;
  API.set = function (elv, bht) { live = elv; var c = HG.on !== bht; HG.on = bht; if (c) { API.worn = 0; Object.keys(K.bld()).forEach(bht ? bld : wear); } return land(); };
  API.src = { 1: '국토교통부 GIS건물통합정보', 2: 'OpenStreetMap 높이 기록' };
  return API;
};
