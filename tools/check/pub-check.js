/* 일반용 기기 감추기 검사(v2.450.0) — tools/check/pagecheck.py 가 일반용(gate 'g')으로 연 지도 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 경찰 전용 메뉴·도구·층이 화면에 없다 · 주소·저장된 층·카드·이용방법 등 다른 길로도 안 열린다 · UTIC 자료 파일을 받지 않는다 · 나머지 층·도구는 그대로 있다 */
(function () {
  var C = [], t0 = Date.now(), D = document;
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 300)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  var poll = setInterval(function () { var m = window.TGMap2D;
    if (m && m.view && window.tgShow) { clearInterval(poll); setTimeout(function () { try { run(m); } catch (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); send(); } }, 5000); }
    else if (Date.now() - t0 > 40000) { clearInterval(poll); ck('지도가 열린다(문법)', false, (window.__ERR || []).join(' | ')); send(); } }, 300);
  var BAN = /경찰 전용|교통근무|야간순찰|지역경찰 …|근무별 한 번에|오늘의 결정|신고 차량 예측|업무 시각표|엮임 보기|UTIC|시내 돌발|교차로 CCTV|지금 순찰할 칸|VIP|음주단속 장소|도주/;
  function hit(t) { var x = BAN.exec(t || ''); return x ? t.slice(Math.max(0, x.index - 20), x.index + 30) : ''; }
  function run(m) {
    ck('일반용으로 열렸다(감춤 켜짐)', window.TG_PUB === true && !D.documentElement.classList.contains('gated'), window.TG_PUB);
    var K = ['utc', 'lutic', 'sigu', 'pri'];
    ck('주소 #ly= 로 켠 감춘 층 넷이 안 켜졌다 · 같이 적은 층(acc)은 켜졌다', K.every(function (k) { return m.on[k] === false; }) && m.on.acc === true, K.map(function (k) { return m.on[k]; }) + ' · acc ' + m.on.acc);
    K.forEach(function (k) { m.on[k] = true; }); ck('코드로 켜도 꺼진 값 · 층 목록에 없음', K.every(function (k) { return m.on[k] === false; }) && !m.layers.some(function (l) { return K.indexOf(l[0]) >= 0; }), m.layers.length + '층');
    TGHome.open(); var hm = D.getElementById('m2dHome'), ht = hm ? hm.textContent : ''; ck('← 홈 목록에 경찰 전용·감춘 도구가 없다', !!hm && !hit(ht) && !hm.querySelector('[data-hm^="dec"]'), hit(ht)); TGHome.close();
    var tp = m.toolPaintT(); ck('🧰 도구에 오늘의 결정·신고 차량 예측·엮임 보기가 없다 · 요도와 반경 분석은 있다', !hit(tp) && /요도/.test(tp) && /반경 분석/.test(tp), hit(tp));
    var pt = ['m2dPanel', 'm2dPre', 'm2dPreC', 'm2dSit', 'm2dTop', 'm2dCats', 'm2dLy'].map(function (i) { var e = D.getElementById(i); return e ? e.textContent : ''; }).join(' '); ck('🗂 레이어 판·묶음·칩에 없다', !hit(pt) && !/👮 지역경찰|🚓 경찰업무/.test(pt), hit(pt));
    ck('오늘의 결정·엮임 보기는 아예 안 만들어진다', !window.tgDecide && !window.tgLink);
    var bad = []; [{ kind: 'prd' }, { kind: 'utc', t: ['x', 127, 37, '', ''] }, { kind: 'lutic', r: [] }, { kind: 'sigu', s: {}, c: {} }, { kind: 'rec', r: 'pri' }].forEach(function (it) { try { m.cardShow(it); if (D.getElementById('m2dCard').classList.contains('on')) bad.push(it.kind); } catch (e) { bad.push(it.kind + ' ' + e.message); } });
    ck('감춘 카드 다섯은 열리지 않는다', !bad.length, bad.join());
    var n9 = m.nodes().filter(function (n) { return n && n.real; })[0] || m.nodes()[0], seen = [], cd = D.getElementById('m2dCard'); [['교차로', { kind: 'node', n: n9, st: null }], ['동', { kind: 'dong', d: m.dongs()[0] }]].forEach(function (a) { try { m.cardShow(a[1]); var t = cd.innerText || ''; seen.push(a[0] + ' ' + t.length + '자 ' + (hit(t) ? '✗' + hit(t) : '')); } catch (e) { seen.push(a[0] + ' ✗' + e.message); } });
    ck('교차로·동 카드의 보이는 글에 감춘 도구가 없다', !/✗/.test(seen.join()), seen.join(' · '));
    var S = window.tgShow; ck('🎬 이용방법 — 감춘 장면이 없다', ['dec', 'dui', 'rally', 'rain', 'log', 'prd', 'lnk', 'watch'].every(function (k) { return S.scenes.indexOf(k) < 0; }) && S.qs.every(function (q) { return q[0] !== 'work'; }), S.scenes.length + '장면');
    S.open(); var st = D.getElementById('m2dShow').textContent; ck('🎬 이용방법 글에 없다', !hit(st), hit(st)); S.close();
    m.orcHub(); setTimeout(function () { var oh = m.orcHub(); ck('🧩 엮어서 답 찾기에 「신고 차량이 빠져나갈 곳」이 없다 · 다른 질문은 있다', /오늘 밤/.test(oh) && !/신고 차량/.test(oh), oh.length);
      try { m.orcFromHash && m.orcFromHash('chase'); } catch (e) {}
      Promise.all(['data/utic-ims.json', 'data/live-ims-seoul.json?x=1', 'data/cctv-utic-seoul.json', 'data/signal-tod-incheon.json', 'data/signal-tod-daegu.json', 'data/signal-tod-daejeon.json', 'data/onto-events.json', 'data/decide-seocho.json', 'data/decide/index.json', 'ontology-core/data/core-seocho.json', 'ontology-core/data/core-six/11680.json'].map(function (u) { return fetch(u).then(function (r) { return r.status; }); })).then(function (a) {
        ck('감춘 자료 파일 열한 장은 어느 길로 불러도 404', a.every(function (x) { return x === 404; }), a.join());
        var no = ['data/signal-tod-seoul.json', 'data/signal-tod-seocho.json', 'ontology-core/data/core-seocho-map.json', 'data/decide-x.json'].filter(window.tgPubNo); ck('서울 신호 계획·이 자리의 관계 자료는 막지 않는다', !no.length, no.join());
        var got = performance.getEntriesByType('resource').map(function (r) { return r.name; }).filter(function (n) { return window.tgPubNo(n); }); ck('이 화면이 받은 파일 가운데 감춘 자료 0', !got.length, got.join());
        var er = window.__ERR || []; ck('화면 오류 0', !er.length, er.slice(0, 3).join(' | ')); send(); }); }, 3000);
  }
})();
