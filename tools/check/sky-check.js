/* 입체 지도 신호 검사(v2.457.0) — sky.html 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 신호 기록이 길의 마디에 붙는다 · 한 주기를 1초씩 돌려 센 녹색 초가 기록의 녹색 초와 같다 · 적색인 동안 정지선을 넘는 차가 없다 · 적색 앞에 선 차가 있다 */
(function () {
  var C = [], t0 = Date.now();
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 200)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  var poll = setInterval(function () { var m = window.tgSky, st = m && m.sg && m.sg.stat();
    if (m && m.ok && st && st.bars > 0 && m.cars().length > 50) { clearInterval(poll); try { watch(m); } catch (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); send(); } }
    else if (Date.now() - t0 > 45000) { clearInterval(poll); ck('입체 지도가 열리고 신호가 붙는다', false, JSON.stringify(st) + ' 차 ' + (m && m.cars ? m.cars().length : '-') + ' ' + (m && m.err || '') + ' ' + (window.__ERR || []).join(' | ')); send(); } }, 400);
  function watch(m) {
    var G = m.sg, S = G.S, prev = new Map(), bad = 0, moved = 0, n = 0, stopMax = 0;
    var iv = setInterval(function () { var now = Date.now() / 1000, stop = 0; n++;
      m.cars().forEach(function (q) { var A = G.app(q.L), p = prev.get(q), c = A ? G.col(A, q.tn, now) : null;
        if (A && p && p.L === q.L && p.c === 0 && c === 0 && p.s < A.st - 0.5 && q.s > A.st + 1.5) bad++;
        if (p && p.L === q.L && q.s > p.s + 0.5) moved++;
        if (A && c === 0 && q.v === 0 && q.s <= A.st + 0.5 && A.st - q.s < 120) stop++;
        prev.set(q, { L: q.L, s: q.s, c: c }); });
      stopMax = Math.max(stopMax, stop);
      if (n >= 150) { clearInterval(iv); done(m, bad, moved, stopMax); } }, 200);
  }
  function done(m, bad, moved, stopMax) {
    var G = m.sg, S = G.S, st = G.stat(), nos = Object.keys(S.node).map(function (k) { return S.node[k]; });
    ck('신호 교차로가 길에 붙었다(서초역 둘레 5곳 넘게)', st.n + st.m >= 5, '맞춘 곳 ' + st.n + ' · 길이만 ' + st.m + ' · 정지선 띠 ' + st.bars);
    var P9 = nos.indexOf('4039') >= 0 ? G.plan('4039') : null;
    ck('서초역사거리(4039)는 T-Data 기록이 없어 교통과 현시도로 붙는다(길이만)', !!P9 && P9.src === 'k' && P9.sync === 0 && ['nt', 'st', 'et', 'wt'].every(function (d) { return P9.mv[d] && P9.mv[d].St; }), P9 ? '주기 ' + P9.ci + '초 · 방위 ' + Object.keys(P9.mv).join(',') : '안 붙음');
    /* 한 주기를 1초씩 돌려 센 녹색 초 = 기록의 녹색 초(어긋남 1초 안) — 붙은 접근로 모두 */
    var off = 0, tot = 0, noRed = 0;
    S.bars.forEach(function (b) { var P = b.A.P, M = P.mv[b.A.d], L = b.tn === 'L' ? M.Lt || M.St : M.St || M.Lt, want = 0, got = 0, red = 0, t; L.forEach(function (x) { want += x[0]; });
      for (t = 0; t < Math.round(P.ci); t++) { var c = G.col(b.A, b.tn, P.a + t + 0.5); if (c === 2) got++; if (c === 0) red++; } tot++; if (Math.abs(got - Math.min(want, Math.round(P.ci))) > 1.5) off++; if (!red) noRed++; });
    ck('한 주기를 돌려 센 녹색 초가 기록과 같다(정지선 띠 ' + tot + '개)', tot > 0 && off === 0, '어긋난 띠 ' + off);
    ck('늘 녹색인 띠가 절반을 넘지 않는다', noRed * 2 <= tot, noRed + '/' + tot);
    var P0 = nos.length ? G.plan(nos[0]) : null;
    ck('신호 계획에 주기와 방위가 있다', !!P0 && P0.ci > 20 && Object.keys(P0.mv).length > 0, P0 ? '교차로 ' + P0.no + ' 주기 ' + P0.ci + '초 방위 ' + Object.keys(P0.mv).join(',') : 'null');
    ck('30초 동안 적색에 정지선을 넘은 차 0대', bad === 0, bad + '대');
    ck('적색 앞에 선 차가 있다', stopMax >= 1, '한때 가장 많이 ' + stopMax + '대');
    ck('차가 움직인다', moved > 500, moved + '번');
    ck('화면에 「실제 신호등과 다를 수 있습니다」 또는 「어림」 글이 있다', /실제 신호등과 다를 수|어림/.test(document.getElementById('say').textContent), document.getElementById('say').textContent.slice(0, 80));
    ck('단추 「신호에 서기」가 있다', !!document.querySelector('#tools [data-t="sgs"]'));
    /* 끄면 띠가 사라지고 차가 서지 않는다 */
    var b = document.querySelector('#tools [data-t="sgs"]'); if (b) b.click();
    ck('끄면 정지선 띠가 0개', G.stat().bars === 0, G.stat().bars);
    ck('화면 오류 0', !(window.__ERR || []).length, (window.__ERR || []).slice(0, 3).join(' | '));
    send();
  }
})();
