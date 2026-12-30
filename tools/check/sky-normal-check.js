/* 입체 지도 — 실측 속도가 묵었을 때(v2.459.0) 검사. sky.html 끝에 끼워 넣는다(사이트에는 안 올라간다). SKY_TEST.stale 로 「20분 넘게 묵음」을 흉내 낸다.
   보는 것: 평소 속도로 길 색과 차가 나온다 · 화면에 「지금 실측이 아닙니다」 글이 있다 · 차가 움직이고 신호에 선다 */
(function () {
  var C = [], t0 = Date.now();
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 200)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  var poll = setInterval(function () { var m = window.tgSky, nr = m && m.nr && m.nr();
    if (m && m.ok && nr && nr.on && m.cars().length > 50 && m.sg.stat().bars > 0) { clearInterval(poll); setTimeout(function () { try { done(m); } catch (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); send(); } }, 9000); }
    else if (Date.now() - t0 > 40000) { clearInterval(poll); ck('실측이 묵으면 평소 속도로 차가 나온다', false, JSON.stringify(nr) + ' 차 ' + (m && m.cars ? m.cars().length : '-') + ' ' + (window.__ERR || []).join(' | ')); send(); } }, 400);
  function done(m) {
    var nr = m.nr(), cars = m.cars(), say = document.getElementById('say').textContent, d = new Date(Date.now() + 324e5), w = d.getUTCDay(), key = (w === 0 ? 3 : w === 6 ? 2 : w === 5 ? 1 : 0) + '-' + d.getUTCHours();
    ck('실측이 묵으면 평소 속도를 쓴다(링크 100개 넘게)', nr.on && nr.n > 100, JSON.stringify(nr));
    ck('고른 칸이 지금 요일 갈래·시각이다', nr.key.split('|')[0] === key, nr.key + ' / ' + key);
    ck('차가 나온다', cars.length > 50, cars.length + '대');
    ck('평소 속도가 있는 길 위에 차가 있다', cars.filter(function (q) { return m.vOf(q.L.id) > 0; }).length > 20, cars.filter(function (q) { return m.vOf(q.L.id) > 0; }).length + '대');
    ck('차가 움직인다', cars.filter(function (q) { return q.v > 1; }).length > 20, cars.filter(function (q) { return q.v > 1; }).length + '대');
    ck('화면에 「지금 실측이 아닙니다」 또는 「지금 실측 아님」 글이 있다', /지금 실측이 아닙니다|지금 실측 아님/.test(say), say.slice(0, 90));
    ck('화면에 「평소 속도」 글이 있다', /평소 속도/.test(say));
    ck('「받은 실측 속도입니다」라고 적지 않는다', !/받은 실측 속도입니다/.test(say));
    ck('신호가 붙는다', m.sg.stat().bars > 0, JSON.stringify(m.sg.stat()));
    ck('화면 오류 0', !(window.__ERR || []).length, (window.__ERR || []).slice(0, 3).join(' | '));
    send();
  }
})();
