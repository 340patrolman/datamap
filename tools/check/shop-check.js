/* 개업 첫 화면 검사(v2.451.0) — tools/check/pagecheck.py 가 일반용(gate 'g')으로 연 지도 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 첫 화면이 「가게를 준비하세요?」다 · 종전 질문과 지도로 바로 가는 길이 남아 있다 · 동네→업종→월세로 결과까지 간다 · 결과가 손익 판을 손으로 채운 값과 같다 */
(function () {
  var C = [], t0 = Date.now(), D = document;
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 300)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  var poll = setInterval(function () { var m = window.TGMap2D;
    if (m && m.view && D.getElementById('m2dOnb') && D.getElementById('m2dOnb').classList.contains('on')) { clearInterval(poll); run(m).catch(function (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); }).then(send); }
    else if (Date.now() - t0 > 30000) { clearInterval(poll); ck('첫 화면이 열린다', false, (window.__ERR || []).join(' | ')); send(); } }, 300);
  function W(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function till(f, ms) { var t = Date.now(); return new Promise(function (r) { var k = setInterval(function () { var x = f(); if (x || Date.now() - t > ms) { clearInterval(k); r(x); } }, 200); }); }
  function snap(m) { var P = m.pnl(), o = P.calc, v = {}; Object.keys(P.v).sort().forEach(function (k) { v[k] = P.v[k]; }); return JSON.stringify([P.k, v, o.salesQ, o.q && o.q.profit, o.q && o.q.net, o.bepCust, (P.scn || []).map(function (x) { return [x.s, x.a.net]; })]); }
  async function run(m) { var O = D.getElementById('m2dOnb'), q = function (s) { return O.querySelector('[data-o="' + s + '"]'); }, t = O.innerText;
    ck('일반용 첫 화면 = 가게를 준비하세요?', /가게를 준비하세요\?/.test(t) && !!q('s:start'), t.slice(0, 60));
    ck('종전 질문 셋과 「그냥 지도 보기」가 남아 있다', ['어느 교차로 신호가 어긋나나', '이 동네는 어떤 곳인가', '상권은 어떻게 바뀌고 있나'].every(function (x) { return t.indexOf(x) >= 0; }) && !!q('skip'), '');
    var od = [...O.querySelectorAll('[data-o^="q:"]')].map(function (x) { return x.getAttribute('data-o').slice(2); }).join(); ck('신호 질문이 맨 뒤다', od === 'dong,trd,sig', od);
    q('s:start').click(); await till(function () { return O.querySelector('#spL button'); }, 15000);
    var i = D.getElementById('spQ'); i.value = '서초3동'; i.dispatchEvent(new Event('input', { bubbles: true })); await W(300); var b = O.querySelector('#spL button[data-o]'); ck('동 이름으로 찾는다', b && /서초3동/.test(b.textContent), b && b.textContent); b.click();
    await till(function () { return q('s:k|cafe'); }, 15000); ck('업종 19가지와 학원·교습소', O.querySelectorAll('[data-o^="s:k|"]').length === 19 && O.querySelectorAll('[data-o^="s:as|"]').length === 7, O.querySelectorAll('[data-o^="s:k|"]').length + ' · ' + O.querySelectorAll('[data-o^="s:as|"]').length); q('s:k|cafe').click(); await W(300);
    var r = O.querySelector('[data-sv="rent"]'); r.value = '250'; r.dispatchEvent(new Event('input', { bubbles: true })); q('s:run').click(); await till(function () { return O.querySelector('.spbig'); }, 40000);
    var h = O.innerText, a = snap(m), P0 = m.pnl(), c = P0.c.slice(); ck('결과 화면 — 남는 돈 · 어림값 · 출처 표', /한 달에 약/.test(h) && /어림/.test(h) && /이 숫자는 어디서 왔나요/.test(h) && /내 숫자/.test(h), h.slice(0, 120));
    ck('맨 위 숫자와 「보통」의 기준이 다르다고 적는다', /손님 수는 둘레 500m/.test(h) && /서초구 전체에서 잘될 때와 안될 때/.test(h) && /보는 범위가 달라/.test(h), '');
    ck('넣은 월세가 그대로 들어갔다', P0.v.rent === 250, P0.v.rent);
    q('s:pnl').click(); await W(300); var p = D.getElementById('m2dPnl'); ck('「자세한 계산 보기」로 손익 판이 열린다', p.classList.contains('on') && !O.classList.contains('on'), '');
    p.querySelector('[data-px="x"]').click(); m.pnlOpen(c); await till(function () { return p.querySelector('[data-pz="k"]'); }, 15000); var s = p.querySelector('[data-pz="k"]'); s.value = 'cafe'; s.dispatchEvent(new Event('change', { bubbles: true })); await W(6000);
    p.querySelector('[data-px="local"]').click(); await W(300); r = p.querySelector('[data-pf="rent"]'); r.value = '250'; r.dispatchEvent(new Event('input', { bubbles: true })); await W(300);
    var z = snap(m); ck('손익 판을 손으로 채운 값과 같다', a === z, a === z ? '' : a.slice(0, 140) + ' / ' + z.slice(0, 140));
    var er = window.__ERR || []; ck('화면 오류 0', !er.length, er.slice(0, 3).join(' | ')); }
})();
