/* 🧮 사고 계산 — 사고조사 도우미(sago.html)의 계산 묶음. 통신 0 · 저장 0(입력은 이 화면에만).
   식은 교통사고 재구성에서 흔히 쓰는 물리 식이고, 위드마크는 대법원 판결에 적힌 식 그대로다.
   - 위드마크 식·알코올 비중 0.7894·「피고인에게 가장 유리한 수치」 = 대법원 2023. 12. 28. 선고 2020도6417(원심 흡수율 0.9 · 상수 0.52 · 후행음주 공제)
   - 시간당 감소 약 0.008%~0.03% · 음주 후 30~90분 최고치 = 대법원 2025. 7. 18. 선고 2024도11906(T-Book 판례 원문)
   - 흡수율·상수의 다른 쪽 끝 값은 1차 출처를 확인하지 못해 넣어 두지 않는다(사용자가 넣는다).
   모든 결과는 참고값이다 — 감정·확정 수치가 아니다. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var G = 9.8, ALC = 0.7894, D2R = Math.PI / 180;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function f1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function f3(v) { return (Math.floor(v * 1000 + 1e-9) / 1000).toFixed(3); }
  function fl1(v) { return (Math.floor(v * 10 + 1e-9) / 10).toFixed(1); }
  function ok(v) { return typeof v === 'number' && isFinite(v); }

  /* ---------- 계산식(순수 함수 · 검사가 직접 부른다) ---------- */
  var F = {
    /* 음주량 → 농도(%) : (ml × 도수 × 0.7894 × 흡수율) ÷ (체중 × 상수 × 10) − 감소치 × 시간 */
    widmark: function (o) {
      var A = o.ml * (o.abv / 100) * ALC * o.a;
      var c0 = A / (o.w * o.r * 10);
      return { grams: A, c0: c0, c: ok(o.b) && ok(o.t) ? Math.max(0, c0 - o.b * o.t) : null };
    },
    /* 측정치 역추산 — 운전 시 = 측정치 + 감소치 × 경과 시간(하강기 가정) */
    back: function (o) { return { lo: o.m + 0.008 * o.t, hi: o.m + 0.03 * o.t, at: ok(o.b) ? o.m + o.b * o.t : null }; },
    /* 후행음주 공제 — 사고 시 = 측정치 − 후행음주 증가분(위드마크 c0) */
    after: function (o) { var w = F.widmark(o); return { add: w.c0, left: o.m - w.c0 }; },
    /* 마찰(견인)계수 */
    sled: function (o) { return { mu: o.f / o.wt }; },
    testskid: function (o) { var v = o.v / 3.6; return { mu: v * v / (2 * G * o.d) }; },
    grade: function (o) { return { f: o.mu + o.g / 100 }; },
    /* 스키드 → 속도 : v = √(2 g Σ d·f·n) */
    skid: function (o) { var s = 0; o.seg.forEach(function (q) { if (q.d > 0 && q.f > 0) s += q.d * q.f * (o.n || 1); }); return { v: Math.sqrt(2 * G * s) * 3.6 }; },
    /* 요마크 : R = C²/(8M) + M/2 · v = √(g R (f + e) / (1 − f e)) */
    yaw: function (o) { var R = o.c * o.c / (8 * o.m) + o.m / 2, e = (o.e || 0) / 100, den = 1 - o.f * e; return { R: R, v: den > 0 ? Math.sqrt(G * R * (o.f + e) / den) * 3.6 : NaN }; },
    /* 추락·비행 : v = √( g d² / (2 cos²θ (d tanθ + h)) ) · h = 떠난 자리가 떨어진 자리보다 높은 만큼(+) */
    fall: function (o) { var th = o.th * D2R, c = Math.cos(th), den = 2 * c * c * (o.d * Math.tan(th) + o.h); return { v: den > 0 ? Math.sqrt(G * o.d * o.d / den) * 3.6 : NaN }; },
    /* 운동량 보존(2차원) — 방향은 동 = 0°, 북 = 90° · 속도 km/h */
    mom2: function (o) {
      var r = function (d) { return d * D2R; };
      var Px = o.m1 * o.v3 * Math.cos(r(o.p3)) + o.m2 * o.v4 * Math.cos(r(o.p4));
      var Py = o.m1 * o.v3 * Math.sin(r(o.p3)) + o.m2 * o.v4 * Math.sin(r(o.p4));
      var s = Math.sin(r(o.a2 - o.a1));
      if (Math.abs(s) < Math.sin(10 * D2R)) return { flat: true };
      return { v1: (Px * Math.sin(r(o.a2)) - Py * Math.cos(r(o.a2))) / (o.m1 * s), v2: (Py * Math.cos(r(o.a1)) - Px * Math.sin(r(o.a1))) / (o.m2 * s) };
    },
    /* 운동량 보존(한 줄) — 차2 충돌 전 속도를 알 때 차1 : m1 v1 + m2 v2 = m1 v3 + m2 v4 (같은 방향 +) */
    mom1: function (o) { return { v1: (o.m1 * o.v3 + o.m2 * o.v4 - o.m2 * o.v2) / o.m1 }; },
    /* 보행자 던져진 거리 → 최저 충돌 속도(Searle 최저식) : v = √(2 μ g s / (1 + μ²)) */
    searle: function (o) { return { v: Math.sqrt(2 * o.mu * G * o.s / (1 + o.mu * o.mu)) * 3.6 }; },
    conv: function (o) { var ms = o.kmh / 3.6; return { ms: ms, d: ms * (o.t || 1) }; }
  };

  /* ---------- 화면 ---------- */
  var TABS = [
    ['wm', '🍺 위드마크'], ['mu', '🛞 마찰계수'], ['sk', '🛑 스키드 속도'], ['yw', '↪ 요마크'], ['fl', '🪂 추락·비행'], ['mo', '💥 운동량'], ['pd', '🚶 보행자 투사'], ['cv', '⏱ 속도·거리']
  ];
  function inp(id, lab, unit, v, step, ph) { return '<label>' + lab + ' <input type="number" id="' + id + '" step="' + (step || 'any') + '"' + (v != null ? ' value="' + v + '"' : '') + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' style="width:84px"> ' + (unit || '') + '</label>'; }
  function row() { return '<div class="row">' + [].slice.call(arguments).join('') + '</div>'; }
  function num(id) { var e = $(id); if (!e) return NaN; var v = parseFloat(e.value); return isFinite(v) ? v : NaN; }
  function res(h) { return '<div class="calcRes">' + h + '</div>'; }
  function need() { return '<p class="note">빈칸을 채우면 바로 셈합니다.</p>'; }
  var BODY = {
    wm: function () {
      return '<div class="chips"><button data-wm="drink" class="on">음주량 → 농도</button><button data-wm="back">측정치 → 운전 시(역추산)</button><button data-wm="after">후행음주 공제</button></div>' +
        '<div id="wmIn"></div><div id="wmOut"></div>' +
        '<p class="note">식 = (마신 양 ml × 도수 × 알코올 비중 0.7894 × 체내흡수율) ÷ (체중 kg × 위드마크 상수 × 10) — 대법원 2023. 12. 28. 선고 2020도6417 판결에 적힌 식. 판례: 전제 사실(음주량·음주 시각·체질)은 엄격한 증명이 필요하고, 불확실하면 <b>피고인에게 가장 유리한 수치</b>를 넣은 계산만 유죄 자료가 됩니다(같은 판결). 시간당 감소 약 0.008~0.03%, 음주 후 30~90분에 최고치(대법원 2025. 7. 18. 선고 2024도11906). 흡수율·상수의 범위는 소속 기준·감정 자료로 정하세요.</p>';
    },
    mu: function () {
      return '<h3>끌기 시험(드래그 슬레드)</h3>' + row(inp('mF', '끄는 힘', 'kgf'), inp('mW', '썰매 무게', 'kgf')) + '<div id="muA"></div>' +
        '<h3>시험 제동</h3>' + row(inp('mV', '시험 속도', 'km/h'), inp('mD', '미끄러진 거리', 'm')) + '<div id="muB"></div>' +
        '<h3>경사 보정</h3>' + row(inp('mMu', 'μ', '', null, '0.01'), inp('mG', '경사', '%', null, '0.1', '오르막 +')) + '<div id="muC"></div>' +
        '<p class="note">견인계수 f = μ ± 경사(오르막 +, 내리막 −). 같은 자리·같은 방향에서 여러 번 재어 가운데 값을 씁니다.</p>';
    },
    sk: function () {
      return row(inp('kD1', '구간 1', 'm'), inp('kF1', 'f', '', null, '0.01')) + row(inp('kD2', '구간 2', 'm'), inp('kF2', 'f', '', null, '0.01')) + row(inp('kD3', '구간 3', 'm'), inp('kF3', 'f', '', null, '0.01')) +
        row(inp('kN', '제동 효율', '', 1, '0.05', '네 바퀴 = 1')) + '<div id="skOut2"></div>' +
        '<p class="note">v = √(2 × 9.8 × Σ 길이 × f × 제동 효율). 노면이 바뀌면 구간을 나눠 넣습니다(좌·우 바퀴 자국을 따로 더하지 않습니다 — 한 차가 미끄러진 거리). 흔적이 끝난 뒤 부딪혀 멈췄다면 실제 속도는 이보다 빠릅니다(최저값).</p>';
    },
    yw: function () {
      return row(inp('yC', '현(chord)', 'm'), inp('yM', '중앙 종거', 'm', null, '0.01')) + row(inp('yF', 'f', '', null, '0.01'), inp('yE', '편경사', '%', 0, '0.1')) + '<div id="ywOut"></div>' +
        '<p class="note">요마크(옆으로 미끄러지며 휜 흔적)의 바깥 바퀴 자국에 현을 대고, 현 가운데에서 자국까지 수직 거리(중앙 종거)를 잽니다. R = 현² ÷ (8 × 종거) + 종거 ÷ 2 · 임계 속도 = √(9.8 × R × (f + e) ÷ (1 − f × e)).</p>';
    },
    fl: function () {
      return row(inp('fD', '수평 거리', 'm'), inp('fH', '높이 차', 'm', null, '0.01', '떨어지면 +')) + row(inp('fT', '떠난 각도', '°', 0, '0.5', '오르면 +')) + '<div id="flOut"></div>' +
        '<p class="note">v = √(9.8 × 거리² ÷ (2 × cos²θ × (거리 × tanθ + 높이 차))). 높이 차는 떠난 자리가 떨어진 자리보다 높은 만큼(+). 공기 저항은 뺍니다.</p>';
    },
    mo: function () {
      return '<div class="chips"><button data-mo="2" class="on">비스듬히 충돌(2차원)</button><button data-mo="1">한 줄(추돌·정면)</button></div><div id="moIn"></div><div id="moOut"></div>' +
        '<p class="note">충돌 직전 운동량 합 = 충돌 직후 운동량 합. 충돌 뒤 속도는 「🛑 스키드 속도」로 셈한 값(뒤 미끄러진 거리)을 넣습니다. 방향은 동쪽 = 0°, 북쪽 = 90°, 서쪽 = 180°, 남쪽 = 270°. 두 차 진행 방향이 10° 안이면 한 줄 계산을 쓰세요.</p>';
    },
    pd: function () {
      return row(inp('pS', '던져진 거리', 'm', null, '0.1', '충돌 → 멈춘 자리'), inp('pMu', '사람-노면 μ', '', null, '0.05')) + '<div id="pdOut"></div>' +
        '<p class="note">Searle 최저식 v = √(2 × μ × 9.8 × 거리 ÷ (1 + μ²)) — 던져진 각도를 모를 때의 <b>최저</b> 충돌 속도입니다. 사람-노면 μ 는 옷·노면마다 달라 재거나 문헌 값을 씁니다.</p>';
    },
    cv: function () {
      return row(inp('cK', '속도', 'km/h'), inp('cT', '시간', '초', 1, '0.1')) + '<div id="cvOut"></div>';
    }
  };
  var WM = 'drink', MO = '2';
  var WMB = {
    drink: function () { return row(inp('wMl', '마신 양', 'ml'), inp('wAbv', '도수', '%', null, '0.1')) + row(inp('wW', '체중', 'kg'), inp('wR', '위드마크 상수', '', null, '0.01')) + row(inp('wA', '체내흡수율', '', null, '0.01'), inp('wT', '음주 시작 → 그 시각', '시간', null, '0.1')) + row(inp('wB', '시간당 감소', '%', null, '0.001', '0.008~0.03')) + '<p class="note">피고인에게 유리 = 농도가 낮게 나오는 쪽(흡수율 작게 · 상수 크게 · 감소 크게).</p>'; },
    back: function () { return row(inp('bM', '측정치', '%', null, '0.001'), inp('bT', '운전 끝 → 측정', '시간', null, '0.01')) + row(inp('bL', '최종 음주 → 운전 끝', '분', null, '1')) + '<p class="note">하강기라고 볼 수 있을 때만 씁니다. 감소 0.008%(가장 낮음) 쪽이 피고인에게 유리합니다.</p>'; },
    after: function () { return row(inp('aM', '측정치', '%', null, '0.001')) + row(inp('aMl', '사고 뒤 마신 양', 'ml'), inp('aAbv', '도수', '%', null, '0.1')) + row(inp('aW', '체중', 'kg'), inp('aR', '위드마크 상수', '', null, '0.01'), inp('aA', '체내흡수율', '', null, '0.01')) +
      '<div class="row"><button data-wmpre="1">2020도6417 원심 값 넣기(흡수율 0.9 · 상수 0.52)</button></div><p class="note">후행음주 공제에서는 증가분이 크게 나와야 피고인에게 유리합니다(흡수율 크게 · 상수 작게).</p>'; }
  };
  function bac(v) { v = Math.floor(v * 1000 + 1e-9) / 1000; var t = v >= 0.08 ? 'r' : v >= 0.03 ? 'y' : 'g'; return '<span class="tag ' + t + '">' + f3(v) + '%</span>'; }
  var LINE = '<p class="note">0.03% 이상 0.08% 미만 = 면허 정지 구간(도로교통법 시행규칙 별표28 · T-Book 원문 참고).</p>';
  var CALC = {
    wm: function () {
      if (WM === 'drink') { var o = { ml: num('wMl'), abv: num('wAbv'), w: num('wW'), r: num('wR'), a: num('wA'), t: num('wT'), b: num('wB') };
        if (![o.ml, o.abv, o.w, o.r, o.a].every(ok) || o.w <= 0 || o.r <= 0) return need();
        var x = F.widmark(o); return res('알코올 ' + f1(x.grams) + 'g · 최고(감소 전) ' + bac(x.c0) + (x.c != null ? ' · ' + o.t + '시간 뒤 ' + bac(x.c) : '')) +
          (ok(o.t) && !ok(o.b) ? '<p class="note">시간당 감소를 넣어야 「그 시각」 값이 나옵니다.</p>' : '') +
          (ok(o.t) && o.t < 1.5 ? '<p class="warn">⚠ 음주 시작 뒤 ' + o.t + '시간 — 30~90분 안은 아직 오르는 중(상승기)일 수 있어 실제 값과 다를 수 있습니다(대법원 2024도11906).</p>' : '') + LINE; }
      if (WM === 'back') { var b = { m: num('bM'), t: num('bT') }, L = num('bL');
        if (![b.m, b.t].every(ok)) return need();
        var y = F.back(b); return res('운전 시 추정 ' + bac(y.lo) + ' ~ ' + bac(y.hi) + ' <span class="muted">(감소 0.008 ~ 0.03%/시간)</span>') +
          (ok(L) && L < 90 ? '<p class="warn">⚠ 최종 음주 뒤 ' + L + '분에 운전이 끝났습니다 — 30~90분 안이면 상승기일 수 있어 역추산을 쓸 수 없습니다(대법원 2024도11906).</p>' : '') + LINE; }
      var a = { m: num('aM'), ml: num('aMl'), abv: num('aAbv'), w: num('aW'), r: num('aR'), a: num('aA') };
      if (![a.m, a.ml, a.abv, a.w, a.r, a.a].every(ok) || a.w <= 0 || a.r <= 0) return need();
      var z = F.after(a); return res('후행음주 증가분 ' + z.add.toFixed(4) + '% → 사고 시 추정 ' + bac(Math.max(0, z.left))) + LINE;
    },
    mu: function () {
      var a = num('mF'), w = num('mW'), v = num('mV'), d = num('mD'), m = num('mMu'), g = num('mG');
      $('muA').innerHTML = ok(a) && ok(w) && w > 0 ? res('μ = ' + F.sled({ f: a, wt: w }).mu.toFixed(2)) : '';
      $('muB').innerHTML = ok(v) && ok(d) && d > 0 ? res('μ = ' + F.testskid({ v: v, d: d }).mu.toFixed(2)) : '';
      $('muC').innerHTML = ok(m) && ok(g) ? res('f = ' + F.grade({ mu: m, g: g }).f.toFixed(2)) : '';
      return null;
    },
    sk: function () { var seg = [1, 2, 3].map(function (i) { return { d: num('kD' + i), f: num('kF' + i) }; }).filter(function (q) { return ok(q.d) && ok(q.f); }), n = num('kN');
      if (!seg.length) { $('skOut2').innerHTML = need(); return null; }
      $('skOut2').innerHTML = res('최저 속도 약 <b class="big">' + Math.floor(F.skid({ seg: seg, n: ok(n) ? n : 1 }).v) + 'km/h</b>'); return null; },
    yw: function () { var c = num('yC'), m = num('yM'), f = num('yF'), e = num('yE');
      if (![c, m, f].every(ok) || m <= 0) { $('ywOut').innerHTML = need(); return null; }
      var r = F.yaw({ c: c, m: m, f: f, e: ok(e) ? e : 0 }); $('ywOut').innerHTML = res('반경 ' + f1(r.R) + 'm · 임계 속도 약 <b class="big">' + (ok(r.v) ? Math.floor(r.v) + 'km/h' : '셈 불가') + '</b>'); return null; },
    fl: function () { var d = num('fD'), h = num('fH'), t = num('fT');
      if (![d, h].every(ok)) { $('flOut').innerHTML = need(); return null; }
      var r = F.fall({ d: d, h: h, th: ok(t) ? t : 0 }); $('flOut').innerHTML = res(ok(r.v) ? '떠날 때 약 <b class="big">' + fl1(r.v) + 'km/h</b>' : '<span class="warn">이 값으로는 닿을 수 없습니다(높이·각도 확인)</span>'); return null; },
    mo: function () {
      if (MO === '2') { var o = { m1: num('oM1'), m2: num('oM2'), a1: num('oA1'), a2: num('oA2'), v3: num('oV3'), p3: num('oP3'), v4: num('oV4'), p4: num('oP4') };
        if (!Object.keys(o).every(function (k) { return ok(o[k]); }) || o.m1 <= 0 || o.m2 <= 0) { $('moOut').innerHTML = need(); return null; }
        var r = F.mom2(o); $('moOut').innerHTML = r.flat ? '<p class="warn">두 차가 거의 한 줄(같은 방향 또는 정면)이라 2차원 셈이 흔들립니다 — 「한 줄」을 쓰세요.</p>' : res('충돌 직전 차1 약 <b class="big">' + fl1(r.v1) + 'km/h</b> · 차2 약 <b class="big">' + fl1(r.v2) + 'km/h</b>') + (r.v1 < 0 || r.v2 < 0 ? '<p class="warn">음수 = 넣은 방향과 반대 — 각도를 다시 보세요.</p>' : ''); return null; }
      var p = { m1: num('uM1'), m2: num('uM2'), v2: num('uV2'), v3: num('uV3'), v4: num('uV4') };
      if (!Object.keys(p).every(function (k) { return ok(p[k]); }) || p.m1 <= 0) { $('moOut').innerHTML = need(); return null; }
      $('moOut').innerHTML = res('충돌 직전 차1 약 <b class="big">' + fl1(F.mom1(p).v1) + 'km/h</b>'); return null;
    },
    pd: function () { var s = num('pS'), m = num('pMu'); $('pdOut').innerHTML = ok(s) && s > 0 && ok(m) && m > 0 ? res('최저 충돌 속도 약 <b class="big">' + Math.floor(F.searle({ s: s, mu: m }).v) + 'km/h</b>') : need(); return null; },
    cv: function () { var k = num('cK'), t = num('cT'); if (!ok(k)) { $('cvOut').innerHTML = need(); return null; } var r = F.conv({ kmh: k, t: ok(t) ? t : 1 }); $('cvOut').innerHTML = res(f1(r.ms) + 'm/초 · ' + (ok(t) ? t : 1) + '초에 ' + f1(r.d) + 'm'); return null; }
  };
  var CUR = 'wm';
  function moBody() { return MO === '2' ? row(inp('oM1', '차1 무게', 'kg'), inp('oA1', '차1 진행', '°')) + row(inp('oM2', '차2 무게', 'kg'), inp('oA2', '차2 진행', '°')) + '<h3>충돌 직후</h3>' + row(inp('oV3', '차1 속도', 'km/h'), inp('oP3', '차1 방향', '°')) + row(inp('oV4', '차2 속도', 'km/h'), inp('oP4', '차2 방향', '°'))
    : row(inp('uM1', '차1 무게', 'kg'), inp('uM2', '차2 무게', 'kg')) + row(inp('uV2', '차2 충돌 전', 'km/h', null, 'any', '반대면 −')) + '<h3>충돌 직후(같은 방향 +)</h3>' + row(inp('uV3', '차1', 'km/h'), inp('uV4', '차2', 'km/h')); }
  function paintTab() {
    $('calcTabs').innerHTML = TABS.map(function (t) { return '<button data-ct="' + t[0] + '"' + (t[0] === CUR ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('');
    $('calcBody').innerHTML = BODY[CUR]();
    if (CUR === 'wm') $('wmIn').innerHTML = WMB[WM]();
    if (CUR === 'mo') $('moIn').innerHTML = moBody();
    calc();
  }
  function calc() { var h = CALC[CUR](); if (h != null) { if (CUR === 'wm') $('wmOut').innerHTML = h; } }
  $('calcTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-ct]'); if (b) { CUR = b.getAttribute('data-ct'); paintTab(); } });
  $('calcBody').addEventListener('input', calc);
  $('calcBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-wm]'); if (b) { WM = b.getAttribute('data-wm'); [].forEach.call($('calcBody').querySelectorAll('[data-wm]'), function (x) { x.className = x === b ? 'on' : ''; }); $('wmIn').innerHTML = WMB[WM](); calc(); return; }
    var m = e.target.closest('[data-mo]'); if (m) { MO = m.getAttribute('data-mo'); [].forEach.call($('calcBody').querySelectorAll('[data-mo]'), function (x) { x.className = x === m ? 'on' : ''; }); $('moIn').innerHTML = moBody(); calc(); return; }
    if (e.target.closest('[data-wmpre]')) { $('aA').value = '0.9'; $('aR').value = '0.52'; calc(); }
  });
  paintTab();
  if (/[#&]calc=1/.test(location.hash)) setTimeout(function () { var s = $('cCalc'); if (s) s.scrollIntoView(); }, 50);
  /* 점검용 — 읽기만 */
  window.tgSagoCalc = F;
})();
