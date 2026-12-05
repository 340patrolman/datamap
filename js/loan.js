/* loan.js — 🏦 주택 구입 융자 모의계산 v1 (2026-12-05 · 소유자 「부동산 옆에 융자 단추 — 지금 나이·조건·소득·청약통장·생애최초를 다 넣어 보여 달라」)
   규칙 = 2026-12-05 에 1차 출처(금융위 fsc.go.kr · 국토부 · 주택도시기금 nhuf.molit.go.kr · 공무원연금공단 geps.or.kr)로 정리한 값(지식베이스/부동산_융자조건_20261205.md)
   계산은 이 기기 안에서만 · 넣은 값은 이 기기(localStorage tgLoan1)에만 · 밖으로 보내지 않음 · 결과는 참고 계산이고 실제 한도·승인은 은행·기금 심사가 정한다
   상품을 권하지 않는다 — 조건이 맞는지와 계산상 한도만 보인다 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var KEY = 'tgLoan1', BASE = '2026-12-05';
  var DEF = { birth: '', marry: 'single', head: 1, solo: 0, dep: 0, kids: 0, baby: 0, inc: 5000, inc2: 0, asset: 30000, other: 0, credit1e: 0, dsrIn: 'self',
    region: 'seoul', price: 80000, area: 84, apt: 1, own: 'none', first: 0, dream: 0, dreamAge: '', dreamOk: 0, gov: 0, govNo2: 0, govFirst: 1, score: 850, rate: 4.0, term: 30 };
  var RG = [['seoul', '서울(25개 구 전체 · 규제지역)'], ['gg15', '경기 규제지역 15곳(과천·광명·성남 분당·수정·중원·수원 영통·장안·팔달·안양 동안·용인 수지·기흥·의왕·하남·화성 동탄·구리)'], ['metro', '수도권 비규제(위 15곳 밖 경기·인천)'], ['local', '지방(비규제)']];
  var OWN = [['none', '무주택'], ['one_sell', '1주택 — 6개월 안에 팔기로(처분조건)'], ['one', '1주택 — 팔지 않음'], ['multi', '2주택 이상']];
  var MAR = [['single', '미혼'], ['newly', '신혼(혼인 7년 이내)'], ['married', '기혼(7년 넘음)']];

  function man(v) { if (v == null || !isFinite(v)) return '—'; v = Math.round(v); if (Math.abs(v) >= 10000) { var e = v / 10000; return (Math.abs(e) >= 100 ? Math.round(e) : e.toFixed(2).replace(/\.?0+$/, '')) + '억'; } return v.toLocaleString() + '만'; }
  function ageAt(b, d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b || ''); if (!m) return null; var t = d || new Date(), a = t.getFullYear() - +m[1]; if (t.getMonth() + 1 < +m[2] || (t.getMonth() + 1 === +m[2] && t.getDate() < +m[3])) a--; return a; }
  /* 매달 같은 원리금(원리금균등)으로 갚을 때 빌릴 수 있는 원금 — pay: 연 상환 가능액(만 원) */
  function pv(payYear, ratePct, years) { if (!(payYear > 0) || !(years > 0)) return 0; var p = payYear / 12, r = ratePct / 100 / 12, n = years * 12; return r ? p * (1 - Math.pow(1 + r, -n)) / r : p * n; }
  function n(x, d) { x = +x; return isFinite(x) ? x : d; }

  function calc(v0, today) {
    var v = {}, k; for (k in DEF) v[k] = !v0 || v0[k] == null ? DEF[k] : v0[k] !== '' ? v0[k] : k === 'birth' || k === 'dreamAge' ? '' : k === 'rate' || k === 'term' ? DEF[k] : 0;
    var age = ageAt(v.birth, today), wed = v.marry !== 'single', inc = n(v.inc, 0), inc2 = wed ? n(v.inc2, 0) : 0, couple = inc + inc2,
      price = n(v.price, 0), area = n(v.area, 0), asset = n(v.asset, 0), other = n(v.other, 0), rate = n(v.rate, 4), term = Math.max(1, n(v.term, 30)),
      reg = v.region === 'seoul' || v.region === 'gg15', metro = reg || v.region === 'metro', none = v.own === 'none', first = !!+v.first && none,
      kids = n(v.kids, 0), newly = v.marry === 'newly', solo = !!+v.solo && !wed, rows = [], notes = [];
    var dsrInc = v.dsrIn === 'couple' ? couple : inc, cr1 = !!+v.credit1e;

    /* ① 은행 주택담보대출 */
    (function () {
      var r = { k: 'bank', name: '🏦 은행 주택담보대출', why: [], note: [], rate: '가정 연 ' + rate + '% (실제 금리 아님)' };
      if (v.own === 'multi') { if (metro) { r.ok = false; r.why.push('2주택 이상이 수도권 주택을 사면 LTV 0% (규제지역 여부와 관계없이)'); } else { r.ok = null; r.why.push('지방 다주택 추가 구입은 은행마다 다름(미확인)'); } rows.push(r); return; }
      if (v.own === 'one') { r.ok = null; r.why.push(reg ? '규제지역에서 처분조건 없는 1주택 추가 구입은 사실상 안 되는 것으로 보임(금융위 원문에 따로 적힌 표는 못 찾음 · 미확인)' : '처분조건 없는 1주택 추가 구입은 은행마다 다름(미확인)'); rows.push(r); return; }
      if (cr1 && reg) { r.ok = false; r.why.push('1억 넘는 신용대출을 받은 뒤 1년 동안 규제지역 주택을 살 수 없음'); rows.push(r); return; }
      var seomin = reg && none && !!+v.head && couple <= 9000 && price <= 80000, ltv, cap = null, capNm = '';
      if (reg) ltv = first ? 70 : seomin ? 60 : 40; else if (metro) ltv = 70; else ltv = first ? 80 : 70;
      if (metro) { cap = price <= 150000 ? 60000 : price <= 250000 ? 40000 : 20000; capNm = '수도권·규제 금액 상한(시가 ' + (price <= 150000 ? '15억 이하 6억' : price <= 250000 ? '15억 넘고 25억 이하 4억' : '25억 넘음 2억') + ')'; }
      var tm = metro ? Math.min(term, 30) : term, st = metro ? 3.0 : 0.75, dsr = pv(dsrInc * 0.4 - other, rate + st, tm);
      var C = [['LTV ' + ltv + '%' + (first ? '(생애최초)' : seomin ? '(서민·실수요자)' : ''), price * ltv / 100]]; if (cap != null) C.push([capNm, cap]);
      C.push(['DSR 40% (' + (v.dsrIn === 'couple' ? '부부 소득' : '본인 소득') + ' · 계산용 금리 ' + (rate + st).toFixed(2) + '% = 가정 ' + rate + '% + 스트레스 ' + st + '%' + (metro ? '' : ' 가정') + ' · ' + tm + '년)', dsr]);
      var b = C.reduce(function (a, c) { return c[1] < a[1] ? c : a; });
      r.ok = b[1] > 0; r.amt = Math.max(0, b[1]); r.bind = b[0]; r.parts = C;
      if (!r.ok) r.why.push(!(price > 0) ? '집값을 넣어 주세요' : !(dsrInc > 0) ? '소득을 넣어 주세요' : '기존 대출 상환액이 소득의 40%를 넘어 DSR 여유가 없음');
      r.note.push('스트레스 금리는 변동금리 기준(혼합형·주기형은 덜 붙어 한도가 조금 큼)');
      if (metro) r.note.push('만기 30년 이내 · 6개월 안에 전입');
      if (!metro) r.note.push('지방 스트레스 금리는 산출값의 50%(2026-12-31까지) — 0.75%는 3단계 발표 때 값으로 넣은 가정(지금 값 미확인)');
      if (metro && !reg) r.note.push('수도권 비규제에 가격별 4억·2억 상한이 걸리는지는 금융위 문구로 읽은 추론');
      r.note.push('DSR 은 대출이 모두 1억 넘을 때 적용 · 2금융권은 50%');
      rows.push(r);
    })();

    /* 정책대출 공통 — 상품 자체 한도 · LTV · DTI 60%(부부 합산 소득으로 계산) */
    var pltv = first && !metro ? 80 : 70;
    function pol(r, lim, maxRate, tmMax, dtiPct, ltvPct, incD, incNm) {
      if (cr1 && reg) r.why.push('1억 넘는 신용대출을 받은 뒤 1년 동안 규제지역 주택을 살 수 없음');
      if (r.why.length) { r.ok = false; rows.push(r); return; }
      if (incD == null) { incD = couple; incNm = '부부 소득'; }
      var tm = Math.min(term, tmMax), C = [['상품 한도', lim], ['LTV ' + ltvPct + '%', price * ltvPct / 100], ['DTI ' + dtiPct + '% (' + incNm + ' · 금리 ' + maxRate + '% 위쪽 끝으로 · ' + tm + '년)', pv(incD * dtiPct / 100 - other, maxRate, tm)]];
      var b = C.reduce(function (a, c) { return c[1] < a[1] ? c : a; }); r.ok = b[1] > 0; r.amt = Math.max(0, b[1]); r.bind = b[0]; r.parts = C;
      if (!r.ok) r.why.push(!(price > 0) ? '집값을 넣어 주세요' : !(incD > 0) ? '소득을 넣어 주세요' : 'DTI 여유가 없음');
      if (other > 0) r.note.push('DTI 에 지금 대출 원리금을 통째로 넣어 셈(보통은 이자만 — 실제보다 적게 나올 수 있음)');
      if (r.ok && r.qs && r.qs.length) { r.ok = null; r.why = r.why.concat(r.qs); }
      rows.push(r);
    }
    function common(r) {
      if (age == null) r.why.push('생년월일을 넣어 주세요'); else if (age < 19) r.why.push('만 19세(성년) 미만');
      if (!none) r.why.push('무주택이어야 함'); if (!+v.head) r.why.push('세대주여야 함'); if (asset > 51100) r.why.push('순자산 5.11억 넘음(' + man(asset) + ')');
    }

    /* ② 디딤돌 */
    (function () {
      var r = { k: 'didim', name: '🏠 내집마련 디딤돌(주택도시기금)', why: [], note: ['대출 1개월 안 전입 · 2년 이상 실거주 · 중도상환수수료 면제는 2026-12-31 상환분까지'], rate: '연 2.85~4.15% (지방 -0.2%p)' };
      common(r);
      if (age != null && age < 30 && solo && !+v.dep) r.why.push('만 30세 미만 단독세대주는 안 됨(부양 요건 있으면 예외)');
      var big = newly || kids >= 2, lim = n(newly ? 8500 : (first || kids >= 2) ? 7000 : 6000, 0);
      if (couple > lim) r.why.push('부부 소득 ' + man(couple) + ' > 기준 ' + man(lim) + (newly ? '(신혼)' : (first || kids >= 2) ? '(생애최초·2자녀 이상)' : '(일반)'));
      var cap;
      if (solo && age != null && age >= 30 && !wed) { if (area > 60) r.why.push('미혼 단독세대주는 전용 60㎡ 이하'); if (price > 30000) r.why.push('미혼 단독세대주는 3억 이하 주택'); cap = first ? 20000 : 15000; r.note.push('만 30세 이상 미혼 단독세대주 기준'); }
      else { if (area > 85) r.why.push('전용 85㎡ 넘음(수도권 밖 읍·면은 100㎡)'); var pl = big ? 60000 : 50000; if (price > pl) r.why.push('주택 평가액 ' + man(pl) + ' 넘음'); cap = big ? 32000 : first ? 24000 : 20000; }
      pol(r, cap, 4.15, 30, 60, pltv);
    })();

    /* ③ 신생아 특례 디딤돌 */
    (function () {
      var r = { k: 'baby', name: '👶 신생아 특례 디딤돌', why: [], note: ['특례 금리는 기본 5년 + 추가 출산 1명당 5년(최장 20년)'], rate: '특례 연 1.8~4.5%' };
      if (!+v.baby) r.why.push('대출 접수일 기준 2년 안에 출산·입양(2023-01-01 이후 출생아)이 있어야 함');
      common(r);
      var both = inc > 0 && inc2 > 0; if (both ? couple > 20000 || inc > 13000 || inc2 > 13000 : couple > 13000) r.why.push('부부 소득 ' + man(couple) + (both ? ' — 맞벌이는 합계 2억 이하이고 각자 1.3억 이하' : ' > 1.3억'));
      if (area > 85) r.why.push('전용 85㎡ 넘음'); if (price > 90000) r.why.push('주택 평가액 9억 넘음');
      pol(r, 40000, 4.5, 30, 60, pltv);
    })();

    /* ④ 청년 주택드림 디딤돌 */
    (function () {
      var r = { k: 'dream', name: '🎟 청년 주택드림 디딤돌(청약통장)', why: [], note: [], rate: '연 2.4~4.15%' };
      var da = v.dreamAge === '' || v.dreamAge == null ? age : n(v.dreamAge, age);
      if (!+v.dream) r.why.push('청년주택드림 청약통장으로 청약 당첨이 있어야 함');
      else { if (da == null || da > 39) r.why.push('당첨 당시 만 39세 이하여야 함'); if (!+v.dreamOk) r.why.push('통장 1년 이상 · 1천만 원 이상 납입이어야 함'); }
      common(r);
      var lim = wed ? 10000 : 7000; if (couple > lim && !(wed && inc <= 7000)) r.why.push('소득 ' + man(couple) + ' > ' + (wed ? '1억(신혼 · 신청인 7천 이하면 넘어도 됨)' : '7천(미혼)'));
      if (v.marry === 'married') r.note.push('기혼(7년 넘음)에 신혼 기준을 쓰는지는 미확인');
      if (area > 85) r.why.push('전용 85㎡ 넘음'); if (price > 60000) r.why.push('주택 평가액 6억 넘음');
      if (couple <= 4000) r.note.push('연소득 4천 이하는 만기 40년까지');
      pol(r, wed ? 40000 : 30000, 4.15, couple <= 4000 ? 40 : 30, 60, pltv);
    })();

    /* ⑤ 보금자리론 */
    (function () {
      var r = { k: 'bogum', name: '🏛 보금자리론(한국주택금융공사)', why: [], note: ['시가 6억 이하 조건은 원문 미열람(미확인) · 금리 미확인(가정 금리로 계산)'], rate: '미확인 — 가정 ' + rate + '%' };
      if (age == null) r.why.push('생년월일을 넣어 주세요');
      if (!(none || v.own === 'one_sell')) r.why.push('무주택 또는 1주택 처분조건이어야 함');
      var one7 = [inc, inc2].filter(function (x) { return x > 0 && x <= 7000; }), solo7 = newly && couple > 8500 && one7.length ? Math.max.apply(null, one7) : null;
      var ok = couple <= 7000 || (newly && couple <= 8500) || solo7 != null;
      if (!ok) r.why.push('소득 ' + man(couple) + ' > 7천(신혼 8.5천 · 2026-10-19부터 신혼은 부부 중 1명이 7천 이하면 그 사람이 차주로 가능)');
      else if (solo7 != null) r.note.push('신혼 · 부부 중 연소득 7천 이하인 사람(' + man(solo7) + ')이 차주(2026-10-19~) — DTI 도 그 사람 소득으로 셈(근거 미확인)');
      r.qs = []; if (price > 60000) r.qs.push('시가 6억 넘음 — 「6억 이하」 조건이 있다는 안내가 있으나 원문 미확인');
      if (term > 30) r.note.push('40·50년 만기의 나이 조건과 수도권 30년 제한이 걸리는지 미확인 — ' + (metro ? '수도권이라 30년으로 셈' : '그대로 셈'));
      var lt = reg ? (+v.apt ? 60 : 55) : (+v.apt ? 70 : 65);
      pol(r, first ? 42000 : 36000, rate, metro ? 30 : 50, reg ? 50 : 60, lt, solo7 != null ? solo7 : null, '차주 소득');
    })();

    /* ⑥ 공무원 주택구입대부(공무원연금공단 · 은행 대출과 별개) */
    (function () {
      var r = { k: 'gov', name: '👮 공무원 주택구입대부(공무원연금공단)', why: [], note: ['은행 대출과 별개 · 예상퇴직급여의 1/2 안(넘으면 보증보험) · DSR 에 드는지 미확인 · 잔금일이 신청월 앞뒤 3개월 안'], rate: '분기마다 바뀜(2026년 2분기 연 4.50% · 4분기 미확인)' };
      if (!+v.gov) { r.ok = false; r.why.push('공무원만'); rows.push(r); return; }
      if (!none) r.why.push('지금 무주택이어야 함'); if (!+v.govNo2) r.why.push('신청일부터 거슬러 2년 이상 계속 무주택(배우자 포함)이어야 함');
      if (!+v.govFirst) r.why.push('재직 중 1회(2021-07 이후 신청분) — 이미 받았으면 2025-12-31까지 다 갚은 사람만');
      if (area > 85) r.why.push('전용 85㎡ 넘음');
      var sc = n(v.score, 0), lim = sc >= 805 ? 6000 : sc >= 665 ? 5000 : sc >= 515 ? 3000 : 0;
      if (r.why.length) { r.ok = false; rows.push(r); return; }
      if (!lim) { r.ok = null; r.why.push('신용점수 515점 미만 — 한도표 밖(미확인)'); rows.push(r); return; }
      r.ok = true; r.amt = Math.min(lim, price); r.bind = '신용점수 ' + sc + '점 한도'; r.parts = [['신용점수별 한도', lim]]; rows.push(r);
    })();

    if (reg && +v.apt) notes.push('🔒 토지거래허가구역(아파트 · 아파트가 1동 이상 든 연립·다세대) — 허가 받고 실거주해야 해서 전세 끼고 사기는 막혀 있음(서울 25개 구·경기 12곳은 2026-12-31까지 · 동탄·기흥·구리는 2027-12-31까지 계획 · 연장 여부 12월 발표 확인)');
    if (v.own === 'one_sell') notes.push('🏷 처분조건 — 대출 실행일부터 6개월 안에 기존 집 명의이전까지. 어기면 즉시 회수 + 3년간 주택 관련 대출 제한');
    if (!none && +v.first) notes.push('생애최초는 세대원 모두 집을 가진 적이 없어야 해서 지금 집이 있으면 빠짐');
    notes.push('⏰ 2026-12-31 끝나는 것: 서울·경기 토지거래허가 · 지방 스트레스 DSR 완화 · 디딤돌 중도상환수수료 면제 — 연장 여부 미확인');
    notes.push('📅 2027-01 예정: 청년미래보금자리론(월세 사는 청년 구입 지원) · DSR 소득 산정 변경 — 세부 조건 미확인');
    var best = rows.filter(function (r) { return r.ok && r.k !== 'gov'; }).sort(function (a, b) { return b.amt - a.amt; })[0];
    return { age: age, couple: couple, rows: rows, notes: notes, best: best || null, price: price };
  }

  var V = (function () { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch (e) {} }

  function css() { if ($('m2dLoanCss')) return; var s = document.createElement('style'); s.id = 'm2dLoanCss';
    s.textContent = '#m2dLoan{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));top:calc(8px + env(safe-area-inset-top));z-index:12;overflow:auto;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.2);padding:10px 12px;display:none;font-size:14px;line-height:1.5}#m2dLoan.on{display:block}@media (min-width:760px){#m2dLoan{right:auto;width:520px}}' +
      '#m2dLoan h3{margin:0 90px 2px 0;font-size:16px}#m2dLoan .x{position:absolute;right:10px;top:8px;height:34px;padding:0 12px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-weight:800;cursor:pointer}#m2dLoan .s{font-size:12px;color:var(--ink2,#555)}' +
      '#m2dLoan details{border:1px solid var(--line,#ddd);border-radius:10px;margin:6px 0;padding:2px 8px}#m2dLoan summary{cursor:pointer;font-weight:700;min-height:34px;line-height:34px}#m2dLoan .g{display:grid;grid-template-columns:1fr 1fr;gap:6px 8px;padding:4px 0 8px}#m2dLoan label{display:flex;flex-direction:column;font-size:12px;color:var(--ink2,#555)}#m2dLoan label.c{flex-direction:row;align-items:center;gap:6px;font-size:13px;color:inherit;min-height:36px}#m2dLoan label.w{grid-column:1/-1}' +
      '#m2dLoan input[type=number],#m2dLoan input[type=date],#m2dLoan select{height:38px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:var(--ink,#111);font-size:15px;padding:0 8px;width:100%;box-sizing:border-box}#m2dLoan input[type=checkbox]{width:20px;height:20px}#m2dLoan label i{font-style:normal;font-size:11.5px;color:var(--acc,#2563eb)}' +
      '#m2dLoan .top{background:var(--chip,#f3f4f6);border-radius:10px;padding:8px 10px;margin:8px 0}#m2dLoan .top b{font-size:18px}#m2dLoan .r{border-top:1px dashed var(--line,#ddd);padding:7px 0}#m2dLoan .r .h{display:flex;justify-content:space-between;gap:8px;font-weight:700}#m2dLoan .r .h span{white-space:nowrap}#m2dLoan .ok{color:#15803d}#m2dLoan .no{color:#b91c1c}#m2dLoan .q{color:#b45309}:root.dark #m2dLoan .ok{color:#4ade80}:root.dark #m2dLoan .no{color:#f87171}:root.dark #m2dLoan .q{color:#fbbf24}' +
      '#m2dLoan ul{margin:2px 0 0;padding-left:18px;font-size:12.5px}#m2dLoan .pt{font-size:12px;color:var(--ink2,#555)}#m2dLoan .pt b{color:var(--ink,#111)}#m2dLoan .nt{font-size:12.5px;margin:4px 0}#m2dLoan .stk{position:sticky;top:-10px;z-index:2;margin:6px -12px;padding:7px 12px;background:var(--panel,#fff);border-bottom:1px solid var(--line,#ddd);font-size:13.5px;cursor:pointer}#m2dLoan .stk b{font-size:16px}';
    document.head.appendChild(s); }

  function inp(k, lab, o) { o = o || {}; var val = V[k] == null ? '' : V[k];
    if (o.sel) return '<label' + (o.w ? ' class="w"' : '') + '>' + lab + '<select data-k="' + k + '">' + o.sel.map(function (q) { return '<option value="' + q[0] + '"' + (String(val) === q[0] ? ' selected' : '') + '>' + esc(q[1]) + '</option>'; }).join('') + '</select></label>';
    if (o.chk) return '<label class="c' + (o.w ? ' w' : '') + '"><input type="checkbox" data-k="' + k + '"' + (+val ? ' checked' : '') + '>' + lab + '</label>';
    return '<label' + (o.w ? ' class="w"' : '') + '>' + lab + (o.man ? ' <i data-man="' + k + '">' + (val !== '' ? '= ' + man(+val) : '') + '</i>' : '') + '<input type="' + (o.date ? 'date' : 'number') + '" inputmode="decimal" data-k="' + k + '" value="' + esc(val) + '"' + (o.step ? ' step="' + o.step + '"' : '') + '></label>'; }

  function form() {
    return '<details open><summary>① 나 · 가족</summary><div class="g">' + inp('birth', '생년월일', { date: 1 }) + '<label>지금 만 나이<b id="m2dLoanAge" style="font-size:18px;line-height:38px">—</b></label>' +
      inp('marry', '혼인', { sel: MAR }) + inp('kids', '자녀 수', {}) + inp('head', '세대주', { chk: 1 }) + inp('solo', '혼자 사는 단독세대주', { chk: 1 }) + inp('dep', '부양 요건 있음(미성년 형제·직계 부양 6개월↑)', { chk: 1, w: 1 }) + inp('baby', '2년 안에 출산·입양(2023년 이후 출생)', { chk: 1, w: 1 }) + '</div></details>' +
      '<details open><summary>② 소득 · 자산 · 빚 (만 원)</summary><div class="g">' + inp('inc', '본인 연소득', { man: 1 }) + inp('inc2', '배우자 연소득', { man: 1 }) + inp('asset', '부부 순자산', { man: 1 }) + inp('other', '지금 대출 1년 원리금', { man: 1 }) +
      inp('dsrIn', 'DSR 소득', { sel: [['self', '본인 소득만'], ['couple', '부부 합산(공동 차주)']] }) + inp('credit1e', '1억 넘는 신용대출을 1년 안에 받음', { chk: 1 }) + '</div></details>' +
      '<details open><summary>③ 살 집</summary><div class="g">' + inp('region', '지역', { sel: RG, w: 1 }) + inp('price', '집값(시가)', { man: 1 }) + inp('area', '전용면적(㎡)', {}) + inp('apt', '아파트', { chk: 1 }) + '</div></details>' +
      '<details open><summary>④ 주택 이력 · 청약통장</summary><div class="g">' + inp('own', '지금 집', { sel: OWN, w: 1 }) + inp('first', '생애최초(세대원 모두 집 가진 적 없음)', { chk: 1, w: 1 }) +
      inp('dream', '청년주택드림 통장으로 청약 당첨', { chk: 1, w: 1 }) + inp('dreamAge', '당첨 당시 만 나이(비우면 지금 나이)', {}) + inp('dreamOk', '통장 1년↑·1천만 원↑ 납입', { chk: 1 }) + '</div></details>' +
      '<details><summary>⑤ 공무원 · 계산 가정</summary><div class="g">' + inp('gov', '공무원', { chk: 1 }) + inp('govNo2', '2년 이상 계속 무주택(배우자 포함)', { chk: 1 }) + inp('govFirst', '주택구입대부 처음(또는 2025년까지 다 갚음)', { chk: 1 }) + inp('score', '신용점수', {}) +
      inp('rate', '가정 금리(연 % · 비우면 4)', { step: '0.05' }) + inp('term', '만기(년 · 비우면 30)', {}) + '</div></details>'; }

  function out() {
    var R = calc(V), el = $('m2dLoanOut'); if (!el) return; var ag = $('m2dLoanAge'); if (ag) ag.textContent = R.age == null ? '—' : '만 ' + R.age + '세';
    var h = '<div class="top">' + (R.best ? '계산상 가장 큰 한도 <b>' + man(R.best.amt) + '</b> · ' + esc(R.best.name.replace(/^\S+\s/, '')) + '<div class="s">집값 ' + man(R.price) + ' − 대출 = 내 돈 <b>' + man(Math.max(0, R.price - R.best.amt)) + '</b> (취득세·중개보수 따로)</div>' : '<b>조건이 맞는 대출이 없습니다</b><div class="s">아래 ❌ 이유를 보세요</div>') + '</div>';
    h += R.rows.map(function (r) { var st = r.ok === true ? '<span class="ok">✅ ' + man(r.amt) + '</span>' : r.ok === false ? '<span class="no">❌ 안 됨</span>' : '<span class="q">⚠ 확인 필요' + (r.amt > 0 ? ' ' + man(r.amt) : '') + '</span>';
      return '<div class="r"><div class="h"><span style="white-space:normal">' + esc(r.name) + '</span>' + st + '</div>' +
        (r.amt > 0 ? '<div class="pt">한도를 정한 것: <b>' + esc(r.bind) + '</b>' + (r.parts && r.parts.length > 1 ? ' · ' + r.parts.map(function (p) { return esc(p[0].replace(/ \(.*$/, '')) + ' ' + man(p[1]); }).join(' · ') : '') + '</div>' : '') +
        (r.why.length ? '<ul>' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="pt">금리: ' + esc(r.rate) + '</div>' + (r.note.length ? '<ul class="pt">' + r.note.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</div>'; }).join('');
    h += '<h4 style="margin:10px 0 2px">알아 둘 것</h4>' + R.notes.map(function (w) { return '<div class="nt">' + esc(w) + '</div>'; }).join('');
    h += '<p class="s">규칙 기준일 ' + BASE + ' · 출처 금융위원회 · 국토교통부 · 주택도시기금 · 공무원연금공단 원문 · 은행 대출은 같은 금리로 원리금균등 · 정책대출은 금리 범위 위쪽 끝으로 셈(넉넉히 잡지 않으려고). <b>참고 계산입니다 — 실제 한도·금리·승인은 은행·기금 심사가 정합니다.</b> 넣은 값은 이 기기에만 남고 밖으로 나가지 않습니다.</p>';
    el.innerHTML = h; var tp = $('m2dLoanTop'); if (tp) tp.innerHTML = (R.age == null ? '생년월일부터 넣어 주세요' : R.best ? '가장 큰 한도 <b>' + man(R.best.amt) + '</b> · ' + esc(R.best.name.replace(/^\S+\s/, '').replace(/\(.*$/, '')) + ' · 된다 ' + R.rows.filter(function (r) { return r.ok === true; }).length + '/' + R.rows.length : '조건이 맞는 대출 없음') + ' <span class="s">결과 ↓</span>'; }

  function box() { var el = $('m2dLoan'); if (el) return el; css(); el = document.createElement('div'); el.id = 'm2dLoan'; el.setAttribute('aria-label', '융자 모의계산'); document.body.appendChild(el);
    el.innerHTML = '<button class="x">✕ 닫기</button><h3>🏦 주택 구입 융자 모의계산</h3><div class="s">내 조건을 넣으면 은행 주택담보대출 · 디딤돌 · 신생아 특례 · 청년 주택드림 · 보금자리론 · 공무원 대부를 한꺼번에 따집니다</div>' + '<div class="stk" id="m2dLoanTop"></div>' + form() + '<div id="m2dLoanOut"></div><button class="x" style="position:static;width:100%;margin-top:8px">✕ 닫기</button>';
    el.addEventListener('click', function (e) { e.stopPropagation(); if (e.target.closest('.x')) el.classList.remove('on'); else if (e.target.closest('#m2dLoanTop')) $('m2dLoanOut').scrollIntoView({ behavior: 'smooth' }); });
    function upd(e) { var t = e.target, k = t.getAttribute && t.getAttribute('data-k'); if (!k) return; V[k] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value; var m = el.querySelector('[data-man="' + k + '"]'); if (m) m.textContent = t.value !== '' ? '= ' + man(+t.value) : ''; save(); out(); }
    el.addEventListener('input', upd); el.addEventListener('change', upd);
    return el; }
  function open(o) { var el = box(); if (o && o.price) { V.price = Math.round(o.price); var pi = el.querySelector('[data-k="price"]'); if (pi) { pi.value = V.price; pi.dispatchEvent(new Event('input', { bubbles: true })); } } el.classList.add('on'); out(); }
  window.TGLoan = { open: open, calc: calc, pv: pv };
})();
