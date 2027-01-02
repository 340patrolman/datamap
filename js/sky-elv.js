/* 데이터 압축지도 — ⛰ 입체 지도의 땅 높이 · 🏢 건물 높이 기록 (시험판 · 서초구 · 2027-01-02 · 형님 「서초구 시험판 만들기」)
   단추를 켤 때만 sky.js 가 이 파일을 받는다. 끄면 그전 입체 지도와 똑같다. 부분 끄기 = data/sky/parts.json 의 elv(땅) · bht(건물)
   땅 = data/sky/elv/<구>.json (위성 겉높이에서 어림한 100m 칸 · tools/sky/elv-bake.py). 그림 조각을 두지 않고 숫자 한 장을 받아 이 기기에서 조각을 만든다 — 그래서 구 하나가 압축 20KB 쯤이다
   건물 = data/sky/hgt/<조각>.json (높이 기록이 있는 건물만 · tools/sky/hgt-bake.py). 지금 보는 조각만 받는다 */
window.tgSkyElv = function (K) {
  'use strict';
  var map = K.map, KX = 88800, KY = 111000, N = 128, IX = null, D = {}, cur = null, live = false, shown = false, HI = null, HG = {}, API = {};
  /* ---------- 땅: 숫자 풀기 · 자리의 높이 ---------- */
  function open1(g, step) { var n = g.w * g.h, a = new Float32Array(n), x, y, v, r0 = 0, i = 0; for (y = 0; y < g.h; y++) { for (x = 0; x < g.w; x++, i++) { if (x) v += g.d[i]; else { r0 += g.d[i]; v = r0; } a[i] = v * step; } } return { b: g.box, w: g.w, h: g.h, a: a, ex: g.w / (g.box[2] - g.box[0]), ey: g.h / (g.box[3] - g.box[1]) }; }
  function bil(g, lo, la) { var x = Math.max(0, Math.min(g.w - 1.001, (lo - g.b[0]) * g.ex - 0.5)), y = Math.max(0, Math.min(g.h - 1.001, (g.b[3] - la) * g.ey - 0.5)), i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * g.w + i, a = g.a; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + g.w] * (1 - u) + a[k + g.w + 1] * u) * v; }
  function zAt(lo, la) { if (!cur) return 0; var f = cur.fine, e = Math.min((lo - f.b[0]) * KX, (f.b[2] - lo) * KX, (la - f.b[1]) * KY, (f.b[3] - la) * KY) / 600; if (e >= 1) return bil(f, lo, la); var w = bil(cur.wide, lo, la); return e <= 0 ? w : w * (1 - e) + bil(f, lo, la) * e; }
  function inside(c) { return IX && IX.gu.filter(function (g) { return c.lng > g.box[0] && c.lng < g.box[2] && c.lat > g.box[1] && c.lat < g.box[3]; })[0]; }
  /* ---------- 땅: 조각 그림(Terrarium)을 이 기기에서 만든다 ---------- */
  function px(z, x, y) { var o = new Uint8ClampedArray(N * N * 4), n = Math.pow(2, z), i, j, k = 0, la, h; for (j = 0; j < N; j++) { la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + (j + 0.5) / N) / n))) * 180 / Math.PI; for (i = 0; i < N; i++, k += 4) { h = zAt((x + (i + 0.5) / N) / n * 360 - 180, la) + 32768; o[k] = h >> 8; o[k + 1] = h & 255; o[k + 2] = (h * 256) & 255; o[k + 3] = 255; } } return o; }
  function proto(q) { var m = /(\d+)\/(\d+)\/(\d+)$/.exec(q.url), t = performance.now(), im = new ImageData(px(+m[1], +m[2], +m[3]), N, N); API.ms += performance.now() - t; API.made++;
    if (K.png) return K.png(im).then(function (b) { return { data: b }; });
    return createImageBitmap(im, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).then(function (b) { return { data: b }; }); }
  var TINT = ['interpolate', ['linear'], ['elevation'], 0, '#6db3ea', 12, '#9fd0ef', 20, '#d6e9ee', 32, '#f6f2e2', 50, '#f3e2bd', 80, '#e6c996', 140, '#cfa878', 300, '#a98560'];
  function paint() { if (!shown) return; var M = K.mode(), dark = M !== 'day' && M !== 'sat'; if (map.getLayer('elv_cr')) map.setLayoutProperty('elv_cr', 'visibility', M === 'day' ? 'visible' : 'none'); map.setLayoutProperty('elv_hs', 'visibility', M === 'heat' ? 'none' : 'visible');
    map.setPaintProperty('elv_hs', 'hillshade-exaggeration', M === 'sat' ? 0.25 : 0.5); map.setPaintProperty('elv_hs', 'hillshade-shadow-color', dark ? '#000000' : '#5b6b86'); map.setPaintProperty('elv_hs', 'hillshade-highlight-color', dark ? 'rgba(150,175,220,0.35)' : '#ffffff'); map.setPaintProperty('elv_hs', 'hillshade-accent-color', dark ? '#0a1020' : '#8a97ad'); }
  function tun(f) { ['rd0', 'rd1'].forEach(function (l) { map.setFilter(l, f ? ['!=', ['get', 't'], 4] : null); }); }   /* 터널은 땅속이라 산 위에 그리지 않는다 */
  function show(f) { if (f === shown) return; shown = f; tun(f);
    if (f) { ['elv', 'elv2'].forEach(function (s) { if (!map.getSource(s)) map.addSource(s, { type: 'raster-dem', tiles: ['tgelv://' + cur.k + '/{z}/{x}/{y}'], tileSize: 256, encoding: 'terrarium', minzoom: 9, maxzoom: 13, bounds: cur.wide.b }); });
      if (map.getCanvas().getContext('webgl2')) map.addLayer({ id: 'elv_cr', type: 'color-relief', source: 'elv2', paint: { 'color-relief-color': TINT, 'color-relief-opacity': 0.6 } }, 'z_elv'); map.addLayer({ id: 'elv_hs', type: 'hillshade', source: 'elv2', paint: { 'hillshade-exaggeration': 0.5, 'hillshade-illumination-direction': 315 } }, 'z_minor'); map.setTerrain({ source: 'elv', exaggeration: 1 }); paint(); }
    else { map.setTerrain(null); ['elv_cr', 'elv_hs'].forEach(function (l) { if (map.getLayer(l)) map.removeLayer(l); }); ['elv', 'elv2'].forEach(function (s) { if (map.getSource(s)) map.removeSource(s); }); }
    API.live = f; K.changed(); map.triggerRepaint(); }
  function land() {   // 켜져 있고 서초구 안이면 세우고, 밖이면 눕힌다
    if (!live) { if (shown) show(false); return Promise.resolve(); }
    return (IX ? Promise.resolve() : K.J(K.site + 'data/sky/elv/index.json').then(function (j) { IX = j; })).then(function () { var g = inside(map.getCenter()); if (!g || map.getZoom() < 11.5) { show(false); return; }
      return (D[g.k] ? Promise.resolve(D[g.k]) : K.J(K.site + 'data/sky/elv/' + g.k + '.json').then(function (j) { return D[g.k] = { k: g.k, fine: open1(j.fine, j.step), wide: open1(j.wide, j.step) }; })).then(function (d) { if (!live) return; if (cur !== d) { show(false); cur = d; } show(true); }); });
  }
  if (!window.tgSkyElv.p) { window.tgSkyElv.p = 1; maplibregl.addProtocol('tgelv', function (q) { return window.tgSkyElv.f(q); }); } window.tgSkyElv.f = proto;
  /* ---------- 건물: 높이 기록 입히기 ---------- */
  function wear(k) { var t = K.bld()[k], g = HG[k]; if (!t || !t.f) return; var on = HG.on, n = 0; if (on && !(g && g.b)) return; if (!on && !t.worn) return; var m = {}; if (on) g.b.forEach(function (q) { m[q[0]] = q; });
    t.f.forEach(function (f) { var p = f.properties, q = m[p.i]; if (p.h0 === undefined) p.h0 = p.h; if (q) { p.h = q[1] || q[2] * 3; p.kn = q[2] || p.lv || Math.max(1, Math.round(p.h / 3)); p.hs = q[1] ? q[3] : 0; n++; } else { p.h = p.h0; delete p.kn; delete p.hs; } }); t.worn = on; var s = map.getSource('b_' + k); if (s) s.setData({ type: 'FeatureCollection', features: t.f }); API.worn += on ? n : 0; }
  function bld(k) { if (!HG.on) return; (HI ? Promise.resolve() : HG.p = HG.p || K.J(K.site + 'data/sky/hgt/index.json').then(function (j) { HI = j; })).then(function () { if (!HI.tiles[k]) return; if (HG[k]) return wear(k); HG[k] = {}; return K.J(K.site + 'data/sky/hgt/' + k + '.json').then(function (j) { HG[k] = j; wear(k); }).catch(function () { HG[k] = null; }); }).catch(function () { HG.p = null; }); }
  API.live = false; API.ms = 0; API.made = 0; API.worn = 0; API.z = function (lo, la) { return shown ? zAt(lo, la) : 0; }; API.move = land; API.paint = paint; API.bld = bld;
  API.set = function (elv, bht) { live = elv; var c = HG.on !== bht; HG.on = bht; if (c) { API.worn = 0; Object.keys(K.bld()).forEach(bht ? bld : wear); } return land(); };
  API.src = { 1: '국토교통부 GIS건물통합정보', 2: 'OpenStreetMap 높이 기록' };
  return API;
};
