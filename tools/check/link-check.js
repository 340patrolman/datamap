/* T-Book 이 여는 주소 검사(v2.456.1) — #lat·lon·ly=tgis,sig,acc,cam,bus 로 연 지도 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 안전시설(tgis)과 신호 계획(sig-tgis-plan)이 둘 다 온다 · 교차로 카드가 뜬다 · 카드를 끝없이 다시 그리지 않는다
   고리에 빠지면 화면이 멈춰 결과가 안 돌아온다 — 그때는 pagecheck 가 「결과가 돌아오지 않았다」로 실패시킨다 */
(function () {
  var C = [], t0 = Date.now();
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 200)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  var poll = setInterval(function () { var m = window.TGMap2D;
    if (m && m.view) { clearInterval(poll); setTimeout(function () { var a = m.boot().nshow; setTimeout(function () { try { run(m, a); } catch (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); } send(); }, 4000); }, 8000); }
    else if (Date.now() - t0 > 40000) { clearInterval(poll); ck('지도가 열린다(문법)', false, (window.__ERR || []).join(' | ')); send(); } }, 300);
  function run(m, a) {
    var b = m.boot().nshow, c = document.getElementById('m2dCard'), t = c ? c.textContent : '', T = m.tgp();
    ck('층 다섯이 켜졌다', ['tgis', 'sig', 'acc', 'cam', 'bus'].every(function (k) { return m.on[k]; }));
    ck('신호 계획 자료가 왔다(안전시설과 따로 받는다)', !!T && T.items.length > 3000, T ? T.items.length : String(T));
    ck('교차로 카드가 떠 있다', !!c && c.classList.contains('on') && t.length > 100, t.slice(0, 40));
    ck('카드를 끝없이 다시 그리지 않는다(8초 뒤 4초 동안)', b - a < 15 && b < 120, a + ' → ' + b + '번');
    ck('화면 오류 0', !(window.__ERR || []).length, (window.__ERR || []).slice(0, 3).join(' | '));
  }
})();
