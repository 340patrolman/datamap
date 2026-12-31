/* 📐 공시가격 대비 · 📈 기간 변화 · 💰 예산 거르기 · 📊 구끼리 견주기 검사(v2.460.0) — #lat·lon·ly=home 으로 연 지도 끝에 끼워 넣는다(사이트에는 안 올라간다).
   보는 것: 화면 셈(js/gap.js calc)과 구운 값(data/home-gap.json · homegap-bake.py)이 서초에서 같다 · 색이 칠해진다 · 예산을 걸면 단지가 줄어든다 · 단지 카드에 칸이 붙는다 · 권유가 아니라는 글이 있다
   「셈이 같다」가 틀리면 = 권역 자료(실거래·공시가격)를 다시 구웠는데 home-gap.json 을 안 구웠거나, 두 곳의 셈법이 갈라진 것 */
(function () {
  var C = [], t0 = Date.now();
  function ck(n, ok, got) { C.push([n, !!ok, got == null ? '' : String(got).slice(0, 200)]); }
  function send() { var s = btoa(unescape(encodeURIComponent(JSON.stringify({ checks: C })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), n = Math.ceil(s.length / 1500), id = String(Date.now());
    for (var i = 0; i < n; i++) (new Image()).src = '/__r?p=' + window.__PAGE + '&k=' + id + '&i=' + i + '&n=' + n + '&d=' + s.substr(i * 1500, 1500); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function until(f, ms) { var t = Date.now(); return new Promise(function (res) { (function go() { var v = null; try { v = f(); } catch (e) {} if (v || Date.now() - t > ms) res(v); else setTimeout(go, 300); })(); }); }
  var poll = setInterval(function () { var m = window.TGMap2D;
    if (m && m.view && window.tgGap) { clearInterval(poll); run(m).catch(function (e) { ck('검사 스크립트가 끝까지 돌았다', false, e && e.message); }).then(send); }
    else if (Date.now() - t0 > 40000) { clearInterval(poll); ck('지도와 gap.js 가 열린다(문법)', false, (window.__ERR || []).join(' | ')); send(); } }, 300);
  async function run(m) {
    var g = window.tgGap, GU = '11650';
    m.view.s = 0.2; m.draw();
    var n0 = await until(function () { return m.hcx().filter(function (x) { return x.m.gu === GU; }).length > 500 ? m.hcx().length : 0; }, 30000);
    ck('실거래 단지가 왔다(서초)', n0 > 500, n0);
    var est = document.getElementById('m2dEst');
    await until(function () { return est && est.querySelectorAll('.gp [data-gp]').length === 4; }, 6000);
    ck('부동산 안내 띠에 단추 넷(공시가격 대비·기간 변화·예산·구끼리)', est && est.querySelectorAll('.gp [data-gp]').length === 4, est ? est.textContent.slice(0, 60) : '띠 없음');
    var r = await g.load(GU), S = await g.sumGet(), s = S && S.gus[GU];
    ck('구운 값 파일이 왔다(256개 구)', S && Object.keys(S.gus).length === 256, S ? Object.keys(S.gus).length : '없음');
    ck('서초 셈이 돌았다(단지 1,000곳 넘게)', r && Object.keys(r.cx).length > 1000, r ? Object.keys(r.cx).length : '');
    if (r && s) {
      [3, 6, 12].forEach(function (w, i) { var q = r.chg[w], b = [s[2 + i * 2], s[3 + i * 2]];
        ck('화면 셈 = 구운 값 · 기간 변화 ' + w + '개월(쌍 수·%)', q[0] === b[0] && (q[1] == null ? b[1] == null : Math.abs(Math.round(q[1] * 1000) / 10 - b[1]) < 0.11), q[0] + '쌍 ' + (q[1] * 100).toFixed(2) + '% ↔ ' + b[0] + '쌍 ' + b[1] + '%'); });
      ck('화면 셈 = 구운 값 · 공시 대비(단지 수·배수)', r.gap[0] === s[8] && Math.abs(r.gap[1] - s[9]) < 0.006, r.gap[0] + '단지 ' + r.gap[1].toFixed(3) + ' ↔ ' + s[8] + '단지 ' + s[9]);
      ck('공시 대비 배수가 말이 되는 범위(1~3배)', r.gap[1] > 1 && r.gap[1] < 3, r.gap[1]);
    }
    /* 색 — 켜면 서초 단지 100곳 넘게 값이 나오고 다섯 색이 다 쓰인다 */
    g.set('gap'); await wait(600);
    var X = m.hcx().filter(function (x) { return x.m.gu === GU; }), got = X.map(function (x) { return g.of(x); }).filter(Boolean), cols = {};
    got.forEach(function (o) { cols[o.c] = 1; });
    ck('공시가격 대비 · 값이 나온 단지 100곳 넘음 · 다섯 색', got.length > 100 && Object.keys(cols).length === 5, got.length + '곳 · 색 ' + Object.keys(cols).length);
    ck('공시가격 대비 · 표지 글은 「○.○○배」', got.every(function (o) { return /^\d+\.\d\d배$/.test(o.t); }), got[0] && got[0].t);
    ck('범례에 「사고팔기를 권하는 값이 아닙니다」 · 「호가」는 쓰지 않았다는 글', /사고팔기를 권하는 값이 아닙니다/.test(est.textContent) && /호가\)은 공공자료에 없어 쓰지 않았습니다/.test(est.textContent), est.textContent.slice(-80));
    ck('화면 글에 「저평가」·「추천」·「유망」 낱말 없음', !/저평가|추천|유망/.test(est.textContent), '');
    g.set('chg', 6); await wait(400);
    var gc = X.map(function (x) { return g.of(x); }).filter(Boolean);
    ck('기간 변화 · 값이 나온 단지 50곳 넘음 · 글은 ±%', gc.length > 50 && gc.every(function (o) { return /^[+\-]?\d+(\.\d)?%$/.test(o.t); }), gc.length + '곳 ' + (gc[0] && gc[0].t));
    g.set(null);
    /* 예산 — 10억 이하를 걸면 화면 안 단지 수가 줄고 0 은 아니다 · 풀면 돌아온다 */
    m.draw(); await wait(300); var a0 = m.hf().n;
    g.budget(100000); await until(function () { m.draw(); return m.hf().n > 0 && m.hf().n < m.hcx().length; }, 8000); await wait(1500); m.draw(); var a1 = m.hf().n, f1 = m.hf().f.m;
    ck('예산 10억 이하 · 거르기에 걸렸다(m = 100000)', f1 === 100000, f1);
    ck('예산 10억 이하 · 화면 안 조건 맞는 단지가 0 은 아니다', a1 > 0, a1);
    ck('예산 띠 표시 「💰 10억 이하」', /💰 10억 이하/.test(est.textContent), '');
    var over = m.hcx().filter(function (x) { return x.m.gu === GU && x.hf && x.hf[1] > 100000; }).length;
    ck('예산 10억 이하 · 남은 단지의 표지 값이 10억을 안 넘는다', over === 0, over + '곳 넘음');
    g.budget(0); m.draw(); ck('예산 풀기 · m = 0', m.hf().f.m === 0, m.hf().f.m);
    /* 단지 카드 — 값이 있는 단지를 하나 열어 칸이 붙는지 */
    var pick = X.filter(function (x) { var e = r.cx[x.k]; return e && e.gap && e.chg[12] && x.p; })[0];
    if (pick) { m.cardShow({ kind: 'hmc', x: pick }); var cd = document.getElementById('m2dCard');
      var ok = await until(function () { return cd.querySelector('.gpc'); }, 6000), tx = ok ? ok.textContent : '';
      ck('단지 카드에 「공시가격 대비 · 기간 변화」 칸', !!ok && /실거래÷공시/.test(tx) && /배/.test(tx) && /같은 면적끼리 실거래 변화/.test(tx), tx.slice(0, 80));
      ck('단지 카드 칸이 하나뿐(겹쳐 붙지 않는다)', cd.querySelectorAll('.gpc').length === 1, cd.querySelectorAll('.gpc').length); }
    else ck('값이 있는 단지를 골랐다', false, '없음');
    /* 문답 계산 결과의 단추 — live.js 가 단추를 그리고(코드에 그 줄이 있다) gap.js 가 받아 예산으로 건다 */
    var lj = await fetch('js/live.js').then(function (q) { return q.text(); });
    ck('문답 계산 결과(매매)에 「이 값 아래 단지만 지도에서 보기」 단추 줄이 있다', lj.split('data-mapbud=').length === 2 && /Math\.round\(s\.house\.price \/ 10000\)/.test(lj), '');
    var tb = document.createElement('button'); tb.setAttribute('data-mapbud', '120000'); document.body.appendChild(tb); tb.click(); tb.remove();
    ck('그 단추를 누르면 예산 12억이 걸린다', m.hf().f.m === 120000, m.hf().f.m); g.budget(0);
    /* 구끼리 견주기 — 서울 25개 구 */
    g.sumOpen(); var P = document.getElementById('m2dGapP');
    await until(function () { return P && P.querySelectorAll('tr[data-gu]').length; }, 5000);
    ck('구끼리 견주기 · 서울 25개 구 줄 · 서초에 ◀', P && P.querySelectorAll('tr[data-gu]').length === 25 && /서초구 ◀/.test(P.textContent), P ? P.querySelectorAll('tr[data-gu]').length : '');
    ck('구끼리 견주기 · 셈법과 「좋고 나쁨을 뜻하지 않습니다」 글', P && /같은 집끼리만 맞댔습니다/.test(P.textContent) && /좋고 나쁨을 뜻하지 않습니다/.test(P.textContent), '');
    ck('화면 오류 0', !(window.__ERR || []).length, (window.__ERR || []).slice(0, 3).join(' | '));
  }
})();
