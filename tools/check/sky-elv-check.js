/* 입체 지도 땅 높이·건물 높이 검사(v2.461.0) — sky.html 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 처음엔 아무 높이 자료도 안 받는다 · 켜면 서고, 아는 자리의 높낮이가 맞는 순서다 · 서초구 밖에서는 눕는다 · 끄면 그전 상태로 돌아온다 */
(function () {
  var C = [], t0 = Date.now(), GOT = [], F = window.fetch; window.fetch = function (u) { if (/sky\/(elv|hgt)\//.test(u)) GOT.push(String(u)); return F.apply(this, arguments); };
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 200)]); }
  function send() { if (window.__SEND) return window.__SEND(C); var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now()); for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  function till(f, ms) { return new Promise(function (ok) { var s = Date.now(), iv = setInterval(function () { if (f() || Date.now() - s > ms) { clearInterval(iv); ok(!!f()); } }, 150); }); }
  function press(k) { var b = document.querySelector('#tools [data-t="' + k + '"]'), f = document.querySelector('#tools [data-t="fold"]'); if (!b && f) { f.click(); b = document.querySelector('#tools [data-t="' + k + '"]'); } if (b) b.click(); return !!b; }
  var m, map, hs = function () { var o = [], B = map.getStyle().sources; Object.keys(B).forEach(function (k) { if (k.slice(0, 2) === 'b_') o.push(map.getSource(k)); }); return o.length; }, ids = function () { return map.getStyle().layers.map(function (l) { return l.id; }).join(); }, before;
  till(function () { m = window.tgSky; return m && m.ok && !m.stat().wait; }, 45000).then(function (ok) { map = m.map; ck('입체 지도가 열린다', ok, m.err); ck('처음에는 높이 자료를 하나도 받지 않는다', GOT.length === 0 && !m.elv, GOT.join()); before = ids(); ck('단추 둘(땅 높이·건물 높이)이 있다', press('elv') && !!document.querySelector('#tools [data-t="bht"]')); return till(function () { return m.elv && m.elv.live && map.areTilesLoaded(); }, 15000); })
    .then(function (ok) { ck('켜면 땅이 선다', ok && !!map.getTerrain(), m.err); var z = m.elv.z, a = z(127.0076, 37.4716), g = z(127.0276, 37.4979), y = z(127.0364, 37.5006), n = z(127.0214, 37.5111), h = z(126.9965, 37.5145);
      ck('우면산 200m 넘고 300m 아래', a > 200 && a < 300, a.toFixed(0)); ck('강남역이 역삼역·논현역보다 낮다', g < y - 8 && g < n - 3, [g, y, n].map(function (x) { return x.toFixed(0); }).join(' · ')); ck('한강 위는 10m 아래', h < 10, h.toFixed(1));
      var d = 0, N = 0, c = map.getCenter(); for (var i = -4; i <= 4; i++) for (var j = -4; j <= 4; j++) { var q = [c.lng + i * 0.0006, c.lat + j * 0.0005], e = map.queryTerrainElevation(q); if (e == null) continue; N++; d = Math.max(d, Math.abs(e - z(q[0], q[1]))); }
      ck('차를 올리는 높이와 그려진 땅이 1.5m 안', N > 50 && d <= 1.5, '자리 ' + N + ' · 가장 큰 차이 ' + d.toFixed(2)); ck('화면에 어림이라고 적는다', /어림한 값/.test(document.getElementById('say').textContent)); ck('출처를 적는다', /WorldDEM-30/.test(document.getElementById('cr').textContent));
      press('bht'); return till(function () { return m.elv.worn > 100; }, 10000); })
    .then(function (ok) { ck('건물 높이 기록이 입혀진다', ok, m.elv.worn + '동'); map.jumpTo({ center: [126.928, 37.5005] }); return till(function () { return !m.elv.live; }, 6000); })
    .then(function (ok) { ck('서초구 밖(여의대방로)에서는 눕고 그렇게 적는다', ok && !map.getTerrain() && /서초구와 그 둘레만/.test(document.getElementById('say').textContent)); map.jumpTo({ center: [127.0076, 37.4918] }); return till(function () { return m.elv.live; }, 6000); })
    .then(function (ok) { ck('돌아오면 다시 선다', ok); press('elv'); press('bht'); return till(function () { return !m.elv.live; }, 4000); })
    .then(function () { ck('끄면 땅·색·그늘 층이 모두 없어진다', !map.getTerrain() && !/elv_/.test(ids()) && !map.getFilter('rd1')); ck('화면 오류 0', !(window.__ERR || []).length && !m.err, (window.__ERR || []).slice(0, 3).join(' | ') + (m.err || '')); send(); })
    .catch(function (e) { ck('검사가 끝까지 돌았다', false, e && e.stack); send(); });
})();
