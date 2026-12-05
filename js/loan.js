/* loan.js — 🏦 주택 구입 융자 모의계산 v1 (2026-12-05 · 소유자 「부동산 옆에 융자 단추 — 지금 나이·조건·소득·청약통장·생애최초를 다 넣어 보여 달라」)
   규칙 = 2026-12-05 에 1차 출처(금융위 fsc.go.kr · 국토부 · 주택도시기금 nhuf.molit.go.kr · 공무원연금공단 geps.or.kr)로 정리한 값(지식베이스/부동산_융자조건_20261205.md)
   계산은 이 기기 안에서만 · 넣은 값은 이 기기(localStorage tgLoan1)에만 · 밖으로 보내지 않음 · 결과는 참고 계산이고 실제 한도·승인은 은행·기금 심사가 정한다
   상품을 권하지 않는다 — 조건이 맞는지와 계산상 한도만 보인다
   v2 (2026-12-05 소유자 「신축 분양하는 곳에도 · 가능성 있는 조건 모두」) 분양 모드 = 지식베이스/부동산_분양융자조건_20261205.md(금융위·국토부·HUG·주택도시기금·청약홈·주택공급에 관한 규칙·주택법 원문)
   계약금 → 중도금대출(지역 LTV · 6/4/2억 상한·DSR 없음 · HUG 건당 60%·세대당 건수) → 잔금대출 전환(일반 주담대 규칙) · 경과규정 = 입주자모집공고일 · 전매·재당첨·실거주 의무 · 1순위·예치금 · 특별공급 소득·자산 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var KEY = 'tgLoan1', BASE = '2026-12-05';
  var DEF = { birth: '', marry: 'single', head: 1, solo: 0, dep: 0, kids: 0, baby: 0, inc: 5000, inc2: 0, asset: 30000, other: 0, credit1e: 0, dsrIn: 'self',
    region: 'seoul', price: 80000, area: 84, apt: 1, own: 'none', first: 0, dream: 0, dreamAge: '', dreamOk: 0, gov: 0, govNo2: 0, govFirst: 1, score: 850, rate: 4.0, term: 30,
    mode: 'buy', mv: '', pub: '', resale: 0, cPct: 10, mPct: 60, jIn: 'post', months: 30, hugNew: 1, gcnt: 0, sang: 0, gong: 0, r80: 0, gwa: 1, metroCity: 0,
    acc: 24, yechi: 300, live: 'sp', win5: 0, hh: '3', realty: 0, elder: 0 };
  /* 청약홈 「2025년도 도시근로자 가구원수별 월평균소득 기준」(원 · 민영) — 3인 이하 · 4인 · 5인 */
  var URB = { 100: [7533763, 8802202, 9326985], 120: [9040516, 10562642, 11192382], 130: [9793892, 11442863, 12125081], 140: [10547268, 12323083, 13057779], 160: [12054021, 14083523, 14923176] }, REALTY = 33100;
  /* 주택공급에 관한 규칙 별표 2 예치기준금액(만 원) — 85 · 102 · 135㎡ 이하 · 모든 면적 */
  var YECHI = { sp: [300, 600, 1000, 1500], gy: [250, 400, 700, 1000], etc: [200, 300, 400, 500] };
  var RG = [['seoul', '서울(25개 구 전체 · 규제지역)'], ['gg15', '경기 규제지역 15곳(과천·광명·성남 분당·수정·중원·수원 영통·장안·팔달·안양 동안·용인 수지·기흥·의왕·하남·화성 동탄·구리)'], ['metro', '수도권 비규제(위 15곳 밖 경기·인천)'], ['local', '지방(비규제)']];
  var OWN = [['none', '무주택'], ['one_sell', '1주택 — 6개월 안에 팔기로(처분조건)'], ['one', '1주택 — 팔지 않음'], ['multi', '2주택 이상']];
  var MAR = [['single', '미혼'], ['newly', '신혼(혼인 7년 이내)'], ['married', '기혼(7년 넘음)']];

  function man(v) { if (v == null || !isFinite(v)) return '—'; v = Math.round(v); if (Math.abs(v) >= 10000) { var e = v / 10000; return (Math.abs(e) >= 100 ? Math.round(e) : e.toFixed(2).replace(/\.?0+$/, '')) + '억'; } return v.toLocaleString() + '만'; }
  function ageAt(b, d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b || ''); if (!m) return null; var t = d || new Date(), a = t.getFullYear() - +m[1]; if (t.getMonth() + 1 < +m[2] || (t.getMonth() + 1 === +m[2] && t.getDate() < +m[3])) a--; return a; }
  /* 매달 같은 원리금(원리금균등)으로 갚을 때 빌릴 수 있는 원금 — pay: 연 상환 가능액(만 원) */
  function pv(payYear, ratePct, years) { if (!(payYear > 0) || !(years > 0)) return 0; var p = payYear / 12, r = ratePct / 100 / 12, n = years * 12; return r ? p * (1 - Math.pow(1 + r, -n)) / r : p * n; }
  function n(x, d) { x = +x; return isFinite(x) ? x : d; }

  function calc(v0, today) {
    var v = {}, k; for (k in DEF) v[k] = !v0 || v0[k] == null ? DEF[k] : v0[k] !== '' ? v0[k] : k === 'birth' || k === 'dreamAge' || k === 'pub' || k === 'mv' ? '' : k === 'rate' || k === 'term' || k === 'cPct' || k === 'mPct' || k === 'months' ? DEF[k] : 0;
    var age = ageAt(v.birth, today), wed = v.marry !== 'single', inc = n(v.inc, 0), inc2 = wed ? n(v.inc2, 0) : 0, couple = inc + inc2,
      price = n(v.price, 0), area = n(v.area, 0), asset = n(v.asset, 0), other = n(v.other, 0), rate = n(v.rate, 4), term = Math.max(1, n(v.term, 30)),
      reg = v.region === 'seoul' || v.region === 'gg15', metro = reg || v.region === 'metro', none = v.own === 'none', first = !!+v.first && none,
      kids = n(v.kids, 0), newly = v.marry === 'newly', solo = !!+v.solo && !wed, rows = [], notes = [];
    var dsrInc = v.dsrIn === 'couple' ? couple : inc, cr1 = !!+v.credit1e, sale = v.mode === 'sale', mv = n(v.mv, 0), pc = sale && mv > 0 ? mv : price;

    /* ① 은행 주택담보대출 */
    (function () {
      var r = { k: 'bank', name: sale ? '🏦 잔금대출(입주 때 은행 주담대로 전환)' : '🏦 은행 주택담보대출', why: [], note: sale ? ['분양 잔금: 6/4/2억 상한은 잔금대출에서 걸림 · DSR·스트레스 금리도 이때 걸리는 것으로 봄(추론) · LTV 분모가 분양가인지 감정가·KB시세인지는 미확인(분양가로 셈) · 증액 없이 중도금을 잔금으로 바꾸면 중도금 받을 때 LTV 를 쓸 수 있음'] : [], rate: '가정 연 ' + rate + '% (실제 금리 아님)' };
      if (v.own === 'multi') { if (metro) { r.ok = false; r.why.push('2주택 이상이 수도권 주택을 사면 LTV 0% (규제지역 여부와 관계없이)'); } else { r.ok = null; r.why.push('지방 다주택 추가 구입은 은행마다 다름(미확인)'); } rows.push(r); return; }
      if (v.own === 'one') { r.ok = null; r.why.push(reg ? '규제지역에서 처분조건 없는 1주택 추가 구입은 사실상 안 되는 것으로 보임(금융위 원문에 따로 적힌 표는 못 찾음 · 미확인)' : '처분조건 없는 1주택 추가 구입은 은행마다 다름(미확인)'); rows.push(r); return; }
      if (cr1 && reg) { r.ok = false; r.why.push('1억 넘는 신용대출을 받은 뒤 1년 동안 규제지역 주택을 살 수 없음'); rows.push(r); return; }
      var seomin = reg && none && !!+v.head && couple <= 9000 && pc <= 80000, ltv, cap = null, capNm = '';
      if (reg) ltv = first ? 70 : seomin ? 60 : 40; else if (metro) ltv = 70; else ltv = first ? 80 : 70;
      if (reg) { cap = pc <= 150000 ? 60000 : pc <= 250000 ? 40000 : 20000; capNm = '규제지역 금액 상한(' + (sale ? '입주 때 시가 ' : '시가 ') + (pc <= 150000 ? '15억 이하 6억' : pc <= 250000 ? '15억 넘고 25억 이하 4억' : '25억 넘음 2억') + ')'; } else if (metro) { cap = 60000; capNm = '수도권 금액 상한 6억'; }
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
      if (solo && age != null && age >= 30 && !wed) { if (area > 60) r.why.push('미혼 단독세대주는 전용 60㎡ 이하'); if (pc > 30000) r.why.push('미혼 단독세대주는 3억 이하 주택'); cap = first ? 20000 : 15000; r.note.push('만 30세 이상 미혼 단독세대주 기준'); }
      else { if (area > 85) r.why.push('전용 85㎡ 넘음(수도권 밖 읍·면은 100㎡)'); var pl = big ? 60000 : 50000; if (pc > pl) r.why.push('주택 평가액 ' + man(pl) + ' 넘음'); cap = big ? 32000 : first ? 24000 : 20000; }
      pol(r, cap, 4.15, 30, 60, pltv);
    })();

    /* ③ 신생아 특례 디딤돌 */
    (function () {
      var r = { k: 'baby', name: '👶 신생아 특례 디딤돌', why: [], note: ['특례 금리는 기본 5년 + 추가 출산 1명당 5년(최장 20년)'], rate: '특례 연 1.8~4.5%' };
      if (!+v.baby) r.why.push('대출 접수일 기준 2년 안에 출산·입양(2023-01-01 이후 출생아)이 있어야 함');
      common(r);
      var both = inc > 0 && inc2 > 0; if (both ? couple > 20000 || inc > 13000 || inc2 > 13000 : couple > 13000) r.why.push('부부 소득 ' + man(couple) + (both ? ' — 맞벌이는 합계 2억 이하이고 각자 1.3억 이하' : ' > 1.3억'));
      if (area > 85) r.why.push('전용 85㎡ 넘음'); if (pc > 90000) r.why.push('주택 평가액 9억 넘음');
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
      r.qs = sale ? ['분양 잔금에 쓰는 조건은 원문 미열람(미확인)'] : []; if (price > 60000) r.qs.push('시가 6억 넘음 — 「6억 이하」 조건이 있다는 안내가 있으나 원문 미확인');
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

    if (reg && +v.apt) notes.push('🔒 토지거래허가구역(아파트 · 아파트가 1동 이상 든 연립·다세대) — 허가 받고 취득일부터 2년 실거주해야 해서 전세 끼고 사기는 막혀 있음(10·15 안건 · 서울 25개 구·경기 12곳은 2026-12-31까지 · 동탄·기흥·구리는 2027-12-31까지 계획 · 연장 여부 12월 발표 확인)');
    if (v.own === 'one_sell') notes.push('🏷 처분조건 — 대출 실행일부터 6개월 안에 기존 집 명의이전까지. 어기면 즉시 회수 + 3년간 주택 관련 대출 제한');
    if (!none && +v.first) notes.push('생애최초는 세대원 모두 집을 가진 적이 없어야 해서 지금 집이 있으면 빠짐');
    notes.push('⏰ 2026-12-31 끝나는 것: 서울·경기 토지거래허가 · 지방 스트레스 DSR 완화 · 디딤돌 중도상환수수료 면제 — 연장 여부 미확인');
    notes.push('📅 2027-01 예정: 청년미래보금자리론(월세 사는 청년 구입 지원) · DSR 소득 산정 변경 — 세부 조건 미확인');
    var best = rows.filter(function (r) { return r.ok && r.k !== 'gov'; }).sort(function (a, b) { return b.amt - a.amt; })[0];
    var S = sale ? saleCalc(v, { age: age, inc: inc, inc2: inc2, couple: couple, price: price, area: area, reg: reg, metro: metro, none: none, first: first, newly: newly, wed: wed, kids: kids, rate: rate, best: best || null, notes: notes }) : null;
    return { age: age, couple: couple, rows: rows, notes: notes, best: best || null, price: price, sale: S };
  }

  /* 신축 분양 — 단계별 돈 · 중도금대출 · 청약 자격 */
  function saleCalc(v, c) {
    var P = c.price, cp = Math.min(100, Math.max(0, n(v.cPct, 10))), mp = Math.min(100 - cp, Math.max(0, n(v.mPct, 60))), rp = 100 - cp - mp, out = { warn: [], notes: [], elig: [] };
    if (cp > 20) out.warn.push('계약금 ' + cp + '% — 법정 상한 20%(주택공급에 관한 규칙 제60조)를 넘음 · 공고문 확인');
    if (mp > (cp <= 10 ? 70 : 60)) out.warn.push('중도금 ' + mp + '% — 법정 상한 ' + (cp <= 10 ? '70%(계약금 10% 이내일 때)' : '60%') + '를 넘음 · 공고문 확인');
    var pub = /^\d{4}-\d{2}-\d{2}$/.test(v.pub || '') ? v.pub : '', rs = !!+v.resale;
    /* 중도금 LTV — 규제 무주택·처분조건 40(생애최초 70 은 추론) · 유주택 0 · 수도권 비규제 70 · 지방 무주택 70(생애최초 80 추론) / 유주택 60 */
    var lt, ltq = '';
    if (v.own === 'multi') lt = c.metro ? 0 : 60; else if (v.own === 'one') { if (c.reg) lt = 0; else if (c.metro) { lt = null; ltq = '수도권 비규제 1주택(처분조건 없음) 중도금 LTV 는 미확인'; } else lt = 60; }
    else if (c.reg) { lt = c.first ? 70 : 40; if (c.first) ltq = '생애최초 70% 를 중도금에 그대로 쓰는지는 추론'; }
    else if (c.metro) lt = 70; else { lt = c.first ? 80 : 70; if (c.first) ltq = '생애최초 80% 를 중도금에 그대로 쓰는지는 추론'; }
    var gc = n(v.gcnt, 0), J = 0, jwhy = [], jq = [], C = [];
    /* 보증 1건·계약금 10% 는 지정일 뒤 공고분부터 — 서울 21구·경기 12곳 2025-10-16 · 강남·서초·송파·용산 2017 · 동탄·기흥·구리 2026-07-01 */
    var strict = c.reg, unsure = '';
    if (c.reg && pub) {
      if (v.region === 'seoul' && pub < '2025-10-16') { strict = false; unsure = '강남·서초·송파·용산 사업장이면 규제지역 규정(1건·계약금 10%) · 그 밖 21구는 2025-10-16 전 공고라 종전(2건·5%)'; }
      else if (v.region === 'gg15' && pub < '2025-10-16') strict = false;
      else if (v.region === 'gg15' && pub < '2026-07-01') { strict = false; unsure = '동탄·기흥·구리 사업장이면 2026-07-01 지정 전 공고라 종전(2건·5%) · 그 밖 경기 12곳은 규제지역 규정(1건·계약금 10%)'; }
    }
    var gmax = strict ? 1 : 2, creq = strict ? 10 : 5;
    if (gc >= gmax) jwhy.push('중도금 보증은 세대당 ' + gmax + '건(' + (strict ? '규제지역' : c.reg ? '지정 전 공고 · 종전' : '비규제') + ' · HUG·HF 합산) — 이미 ' + gc + '건');
    if (cp < creq) jwhy.push('중도금 보증을 받으려면 계약금 ' + creq + '% 이상 내야 함(' + (strict ? '규제지역' : c.reg ? '지정 전 공고 · 종전' : '비규제') + ')');
    if (unsure && (gc >= 1 || cp < 10)) jq.push(unsure);
    if (lt === 0) jwhy.push('유주택(처분조건 없음)' + (c.metro ? ' — 수도권 · 규제지역은 LTV 0%' : ''));
    if (!jwhy.length && lt != null) {
      C = [['중도금 몫 ' + mp + '%', P * mp / 100], ['중도금 LTV ' + lt + '%', P * lt / 100], ['HUG 보증 건당 분양대금 60%', P * 0.6]];
      if (!+v.hugNew) C.push(['HUG 인당 한도(2023-03-20 전 승인 사업장 · ' + (c.metro || +v.metroCity ? '수도권·광역시·세종 5억' : '그 밖 3억') + ')', c.metro || +v.metroCity ? 50000 : 30000]);
      var b = C.reduce(function (a, x) { return x[1] < a[1] ? x : a; }); J = Math.max(0, b[1]); out.jbind = b[0];
    }
    out.jlt = lt; out.jltq = ltq; out.jwhy = jwhy; out.jq = jq; out.J = J; out.jparts = C; out.cp = cp; out.mp = mp; out.rp = rp;
    /* 공사 중 중도금 이자(어림 — 회차마다 나눠 나가므로 평균 절반이 나가 있다고 봄) */
    var mo = Math.max(0, n(v.months, 30)), it = J * c.rate / 100 * mo / 12 * 0.5; out.it = v.jIn === 'free' ? 0 : it; out.jIn = v.jIn; out.months = mo;
    var L = c.best ? c.best.amt : 0; out.L = L; out.Lnm = c.best ? c.best.name : '';
    out.st = [['계약할 때 — 계약금 ' + cp + '%', P * cp / 100, 0],
      ['공사 중 — 중도금 ' + mp + '%', P * mp / 100 - J, J],
      ['입주할 때 — 잔금 ' + rp + '% + 중도금대출 갚기 − 잔금대출', P * rp / 100 + J - L + (v.jIn === 'post' ? it : 0), L]];
    if (v.jIn === 'self' && it > 0) out.st[1][1] += it;
    out.cash = out.st.reduce(function (a, x) { return a + Math.max(0, x[1]); }, 0);
    if (L < J) out.warn.push('입주 때 잔금대출(' + man(L) + ')이 중도금대출(' + man(J) + ')보다 작아 차액을 내 돈으로 갚아야 함');
    /* 경과규정 — 입주자모집공고일 */
    if (pub) {
      if (pub < '2025-06-28') out.notes.push('📜 공고일 ' + pub + ' — 6·27 대책(2025-06-28) 전 공고라 중도금은 종전 규정 가능' + (rs ? '. 단 분양권을 그 뒤 전매로 샀으면 강화 규정' : '') + ' · 잔금 6억 상한이 빠지는지는 미확인');
      if ((v.region === 'seoul' || v.region === 'gg15') && pub < '2025-10-16') out.notes.push('📜 공고일 ' + pub + ' — 10·15 규제지역 지정(2025-10-16) 전 공고라 집단대출 종전 규정 가능(서울 강남·서초·송파·용산은 원래 규제지역 · 경기 동탄·기흥·구리는 2026-07-01 지정이라 이 날짜가 아님)' + (rs ? '. 단 분양권을 2025-10-16 뒤 전매로 샀으면 강화 규정' : '') + ' · 이 계산은 지금 규정으로 셈');
      if (v.region === 'gg15' && pub >= '2025-10-16' && pub < '2026-07-01') out.notes.push('📜 동탄·기흥·구리(2026-07-01 지정)라면 그 전 공고분의 경과규정은 미확인');
    } else out.notes.push('📜 입주자모집공고일을 넣으면 대책 전 공고(종전 규정)인지 따짐');
    if (v.own === 'one_sell') out.notes.push('🏷 처분조건 1주택 — 중도금을 거쳐 오면 새 집 소유권 이전 등기일부터 6개월 안에 기존 집을 팔아야 함');
    if (!+v.hugNew) out.notes.push('🧾 2023-03-20 전 승인 사업장 — 대출협약이 먼저 있어야 하고, 건당 60% 에서 기금 대환 예정액의 120% 를 빼는 것은 이 계산에 안 넣음');
    out.notes.push('🧾 중도금은 DSR 계산에서 빠지고 6/4/2억 상한도 안 걸림 — 잔금대출로 바꿀 때 걸림 · 보증료 HUG 연 0.130%');
    /* 거래 제한 */
    var lim = [];
    if (+v.sang && c.metro) lim.push('🏠 실거주 의무 ' + (+v.gong ? (+v.r80 ? 5 : 3) : (+v.r80 ? 3 : 2)) + '년(수도권 분양가상한제 · ' + (+v.gong ? '공공택지' : '민간택지') + ' · 분양가가 인근 시세 ' + (+v.r80 ? '80% 미만' : '80~100% 미만 — 100% 이상이면 미확인') + ') — 최초 입주가능일부터 3년 안에 들어가야 함 · 어기면 팔 수 없고 LH 가 사들임');
    else if (+v.sang) lim.push('🏠 분양가상한제 실거주 의무는 수도권 주택에만');
    var jm = c.reg ? (c.metro ? '3년' : '1년') : c.metro ? (+v.sang && +v.gong ? '3년' : +v.gwa ? '1년(과밀억제권역)' : '6개월(성장관리·자연보전권역)') : (+v.sang && +v.gong ? '1년' : +v.metroCity ? '6개월(광역시 도시지역 · 세종은 미확인)' : '없음');
    lim.push('🔁 전매제한 ' + jm + ' — 당첨자 발표일부터 · 그 안에 소유권 등기를 마치면 끝남');
    lim.push('⏳ 재당첨 제한 ' + (+v.sang || c.reg ? '10년(분양가상한제·투기과열지구)' : '없음(비규제 민영)'));
    if (c.reg) lim.push('🔒 신규 분양 공급계약이 토지거래허가 대상인지는 미확인');
    out.lim = lim;
    /* 1순위(민영) */
    var ab = c.area <= 85 ? 0 : c.area <= 102 ? 1 : c.area <= 135 ? 2 : 3, need = (YECHI[v.live] || YECHI.etc)[ab], accN = c.reg ? 24 : c.metro ? 12 : 6, f1 = [];
    if (n(v.acc, 0) < accN) f1.push('통장 가입 ' + accN + '개월 이상(' + (c.reg ? '투기과열·조정' : c.metro ? '수도권 · 시·도가 24개월까지 늘릴 수 있음' : '수도권 밖 · 12개월까지 늘릴 수 있음') + ')');
    if (n(v.yechi, 0) < need) f1.push('예치금 ' + man(need) + ' 이상(사는 곳 · 전용 ' + ['85㎡ 이하', '102㎡ 이하', '135㎡ 이하', '모든 면적'][ab] + ')');
    if (c.reg) { if (!+v.head) f1.push('세대주'); if (+v.win5) f1.push('세대가 5년 안에 당첨된 적 없어야 함'); if (v.own === 'multi') f1.push('2주택 이상 세대는 안 됨'); }
    out.r1 = f1;
    /* 특별공급(민영) — 월평균소득 = 연소득 ÷ 12(세전 · 어림) */
    var hi = v.hh === '5' ? 2 : v.hh === '4' ? 1 : 0, mI = c.couple * 10000 / 12, m1 = c.inc * 10000 / 12, m2 = c.inc2 * 10000 / 12, dual = c.inc > 0 && c.inc2 > 0, re = n(v.realty, 0);
    function pct(p) { return URB[p][hi]; }
    function tier(a, b, dualA, dualB) { var pa = dual && dualA ? dualA : a, pb = dual && dualB ? dualB : b;
      if (mI <= pct(pa) && (!dual || !dualA || Math.max(m1, m2) <= pct(a))) return '우선공급(소득 ' + pa + '% 이하)';
      if (mI <= pct(pb) && (!dual || !dualB || Math.max(m1, m2) <= pct(b))) return '일반공급(소득 ' + pb + '% 이하)';
      return re <= REALTY ? '추첨(소득 기준 넘지만 부동산 ' + man(REALTY) + ' 이하)' : null; }
    function add(nm, cond, why, t) { out.elig.push({ nm: nm, ok: cond && !!t, txt: !cond ? why : t || '소득·부동산 기준 넘음(부동산 ' + man(re) + ' > ' + man(REALTY) + ')' }); }
    add('💍 신혼부부', c.newly && c.none, '혼인 7년 이내 · 무주택이어야 함', c.newly && c.none ? tier(100, 140, 120, 160) : null);
    add('🌱 생애최초', c.first && c.area <= (v.hh === '1' ? 60 : 85), '생애최초 · 무주택 · 전용 85㎡ 이하(1인 가구는 60㎡)', c.first ? (v.hh === '1' ? (re <= REALTY ? '추첨만(1인 가구 · 60㎡ 이하 · 부동산 ' + man(REALTY) + ' 이하)' : null) : tier(130, 160)) : null);
    add('👶 신생아', !!+v.baby && c.none && c.area <= 85, '2세 미만 자녀 · 무주택 · 전용 85㎡ 이하', +v.baby ? tier(130, 160) : null);
    out.elig.push({ nm: '👨‍👩‍👧‍👦 다자녀', ok: c.kids >= 2 && c.none, txt: c.kids >= 2 && c.none ? '미성년 자녀 2명 이상 · 민영은 소득 기준 없음(배점)' : '미성년 자녀 2명 이상 · 무주택이어야 함' });
    out.elig.push({ nm: '👵 노부모부양', ok: !!+v.elder && c.none && !!+v.head && !f1.length, txt: +v.elder && c.none && +v.head && !f1.length ? '65세 이상 3년 이상 부양 · 1순위 · 무주택 세대주 · 민영은 소득 기준 없음(가점)' : '65세 이상 직계존속 3년 이상 부양 · 1순위 · 무주택 세대주여야 함' });
    out.mI = mI; out.hh = v.hh;
    return out;
  }

  var V = (function () { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch (e) {} }

  function css() { if ($('m2dLoanCss')) return; var s = document.createElement('style'); s.id = 'm2dLoanCss';
    s.textContent = '#m2dLoan{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));top:calc(8px + env(safe-area-inset-top));z-index:12;overflow:auto;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.2);padding:10px 12px;display:none;font-size:14px;line-height:1.5}#m2dLoan.on{display:block}@media (min-width:760px){#m2dLoan{right:auto;width:520px}}' +
      '#m2dLoan h3{margin:0 90px 2px 0;font-size:16px}#m2dLoan .x{position:absolute;right:10px;top:8px;height:34px;padding:0 12px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-weight:800;cursor:pointer}#m2dLoan .s{font-size:12px;color:var(--ink2,#555)}' +
      '#m2dLoan details{border:1px solid var(--line,#ddd);border-radius:10px;margin:6px 0;padding:2px 8px}#m2dLoan summary{cursor:pointer;font-weight:700;min-height:34px;line-height:34px}#m2dLoan .g{display:grid;grid-template-columns:1fr 1fr;gap:6px 8px;padding:4px 0 8px}#m2dLoan label{display:flex;flex-direction:column;font-size:12px;color:var(--ink2,#555)}#m2dLoan label.c{flex-direction:row;align-items:center;gap:6px;font-size:13px;color:inherit;min-height:36px}#m2dLoan label.w{grid-column:1/-1}' +
      '#m2dLoan input[type=number],#m2dLoan input[type=date],#m2dLoan select{height:38px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:var(--ink,#111);font-size:15px;padding:0 8px;width:100%;box-sizing:border-box}#m2dLoan input[type=checkbox]{width:20px;height:20px}#m2dLoan label i{font-style:normal;font-size:11.5px;color:var(--acc,#2563eb)}' +
      '#m2dLoan .top{background:var(--chip,#f3f4f6);border-radius:10px;padding:8px 10px;margin:8px 0}#m2dLoan .top b{font-size:18px}#m2dLoan .r{border-top:1px dashed var(--line,#ddd);padding:7px 0}#m2dLoan .r .h{display:flex;justify-content:space-between;gap:8px;font-weight:700}#m2dLoan .r .h span{white-space:nowrap}#m2dLoan .ok{color:#15803d}#m2dLoan .no{color:#b91c1c}#m2dLoan .q{color:#b45309}:root.dark #m2dLoan .ok{color:#4ade80}:root.dark #m2dLoan .no{color:#f87171}:root.dark #m2dLoan .q{color:#fbbf24}' +
      '#m2dLoan ul{margin:2px 0 0;padding-left:18px;font-size:12.5px}#m2dLoan .pt{font-size:12px;color:var(--ink2,#555)}#m2dLoan .pt b{color:var(--ink,#111)}#m2dLoan .nt{font-size:12.5px;margin:4px 0}#m2dLoan .stk{position:sticky;top:-10px;z-index:2;margin:6px -12px;padding:7px 12px;background:var(--panel,#fff);border-bottom:1px solid var(--line,#ddd);font-size:13.5px;cursor:pointer}#m2dLoan .stk b{font-size:16px}#m2dLoan .salef{display:none}#m2dLoan.sale .salef{display:block}#m2dLoan table{width:100%;border-collapse:collapse;font-size:13px}#m2dLoan td{padding:4px 2px;border-top:1px dashed var(--line,#ddd);vertical-align:top}#m2dLoan td.r{text-align:right;white-space:nowrap}#m2dLoan .wa{color:#b45309;font-size:12.5px}:root.dark #m2dLoan .wa{color:#fbbf24}';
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
      '<details open><summary>③ 살 집</summary><div class="g">' + inp('mode', '사는 방법', { sel: [['buy', '기존 주택 매매'], ['sale', '🏗 신축 분양(청약 당첨·분양권)']], w: 1 }) + inp('region', '지역', { sel: RG, w: 1 }) + inp('price', '집값(시가) · 분양이면 분양가', { man: 1 }) + inp('area', '전용면적(㎡)', {}) + inp('apt', '아파트', { chk: 1 }) + '</div></details>' +
      '<details open class="salef"><summary>🏗 분양 조건</summary><div class="g">' + inp('mv', '입주 때 시세 예상(비우면 분양가)', { man: 1 }) + inp('pub', '입주자모집공고일', { date: 1 }) +
      inp('cPct', '계약금 %', {}) + inp('mPct', '중도금 %(나머지는 잔금)', {}) + inp('jIn', '중도금 이자', { sel: [['post', '이자 후불제(입주 때 냄)'], ['free', '무이자'], ['self', '내가 다달이 냄']] }) + inp('months', '입주까지 개월', {}) +
      inp('resale', '분양권을 전매로 샀음', { chk: 1 }) + inp('hugNew', '집단대출 승인 2023-03-20 이후(모르면 켬)', { chk: 1 }) + inp('gcnt', '세대가 이미 가진 중도금 보증 건수', {}) + inp('metroCity', '광역시·세종(지방일 때)', { chk: 1 }) +
      inp('sang', '분양가상한제 적용', { chk: 1 }) + inp('gong', '공공택지', { chk: 1 }) + inp('r80', '분양가가 인근 시세 80% 미만', { chk: 1 }) + inp('gwa', '과밀억제권역(수도권 비규제일 때)', { chk: 1 }) + '</div></details>' +
      '<details class="salef"><summary>🎫 청약 자격</summary><div class="g">' + inp('acc', '청약통장 가입(개월)', {}) + inp('yechi', '통장 예치금', { man: 1 }) + inp('live', '사는 곳', { sel: [['sp', '서울·부산'], ['gy', '그 밖 광역시'], ['etc', '그 밖 지역']] }) + inp('win5', '세대가 5년 안에 당첨된 적 있음', { chk: 1 }) +
      inp('hh', '가구원 수', { sel: [['1', '1인'], ['3', '2~3인'], ['4', '4인'], ['5', '5인 이상']] }) + inp('realty', '세대 부동산 가액', { man: 1 }) + inp('elder', '65세 이상 부모를 3년 넘게 모심', { chk: 1, w: 1 }) + '</div></details>' +
      '<details open><summary>④ 주택 이력 · 청약통장</summary><div class="g">' + inp('own', '지금 집', { sel: OWN, w: 1 }) + inp('first', '생애최초(세대원 모두 집 가진 적 없음)', { chk: 1, w: 1 }) +
      inp('dream', '청년주택드림 통장으로 청약 당첨', { chk: 1, w: 1 }) + inp('dreamAge', '당첨 당시 만 나이(비우면 지금 나이)', {}) + inp('dreamOk', '통장 1년↑·1천만 원↑ 납입', { chk: 1 }) + '</div></details>' +
      '<details><summary>⑤ 공무원 · 계산 가정</summary><div class="g">' + inp('gov', '공무원', { chk: 1 }) + inp('govNo2', '2년 이상 계속 무주택(배우자 포함)', { chk: 1 }) + inp('govFirst', '주택구입대부 처음(또는 2025년까지 다 갚음)', { chk: 1 }) + inp('score', '신용점수', {}) +
      inp('rate', '가정 금리(연 % · 비우면 4)', { step: '0.05' }) + inp('term', '만기(년 · 비우면 30)', {}) + '</div></details>'; }

  function out() {
    var R = calc(V), el = $('m2dLoanOut'); if (!el) return; var bx = $('m2dLoan'); if (bx) bx.classList.toggle('sale', V.mode === 'sale'); var ag = $('m2dLoanAge'); if (ag) ag.textContent = R.age == null ? '—' : '만 ' + R.age + '세';
    var h = '<div class="top">' + (R.best ? '계산상 가장 큰 한도 <b>' + man(R.best.amt) + '</b> · ' + esc(R.best.name.replace(/^\S+\s/, '')) + (R.sale ? '<div class="s">분양 내 돈 합계 <b>' + man(R.sale.cash) + '</b> (아래 단계별 · 중도금 이자 어림 포함 · 취득세 따로)</div>' : '<div class="s">집값 ' + man(R.price) + ' − 대출 = 내 돈 <b>' + man(Math.max(0, R.price - R.best.amt)) + '</b> (취득세·중개보수 따로)</div>') : '<b>조건이 맞는 대출이 없습니다</b><div class="s">아래 ❌ 이유를 보세요</div>') + '</div>';
    if (R.sale) { var S = R.sale;
      h += '<h4 style="margin:8px 0 2px">🏗 분양 — 단계별 내 돈</h4>' + S.warn.map(function (w) { return '<div class="wa">⚠ ' + esc(w) + '</div>'; }).join('') +
        '<table>' + S.st.map(function (x) { return '<tr><td>' + esc(x[0]) + (x[2] ? '<br><span class="s">대출 ' + man(x[2]) + '</span>' : '') + '</td><td class="r"><b>' + man(Math.max(0, x[1])) + '</b></td></tr>'; }).join('') + '<tr><td><b>내 돈 합계</b>' + (S.it > 0 ? '<br><span class="s">중도금 이자 어림 ' + man(S.it) + ' 포함(' + S.months + '개월 · ' + (S.jIn === 'post' ? '입주 때' : '공사 중') + ')</span>' : '') + '</td><td class="r"><b>' + man(S.cash) + '</b></td></tr></table>' +
        '<div class="r"><div class="h"><span style="white-space:normal">🏗 중도금대출(집단대출 · HUG 보증)</span>' + (S.jwhy.length ? '<span class="no">❌ 안 됨</span>' : S.jq.length ? '<span class="q">⚠ 확인 필요 ' + man(S.J) + '</span>' : S.jlt == null ? '<span class="q">⚠ 확인 필요</span>' : '<span class="ok">✅ ' + man(S.J) + '</span>') + '</div>' +
        (S.jparts.length ? '<div class="pt">한도를 정한 것: <b>' + esc(S.jbind) + '</b> · ' + S.jparts.map(function (p) { return esc(p[0]) + ' ' + man(p[1]); }).join(' · ') + '</div>' : '') +
        (S.jwhy.length ? '<ul>' + S.jwhy.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + (S.jq.length || S.jltq ? '<ul class="pt">' + S.jq.concat(S.jltq ? [S.jltq] : []).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</div>' +
        '<div class="pt">입주 때 잔금대출은 아래 상품 가운데 가장 큰 것(' + esc(S.Lnm ? S.Lnm.replace(/^\S+\s/, '') : '없음') + ')으로 셈 · 회차·비율·이자 방식은 사업장 공고마다 다름</div>' +
        '<h4 style="margin:10px 0 2px">🎫 청약 자격(민영 · 어림)</h4><div class="nt">' + (S.r1.length ? '❌ 1순위 아님 — ' + esc(S.r1.join(' · ')) : '✅ 1순위 요건 맞음(통장·예치금' + (R.rows && V.region !== 'metro' && V.region !== 'local' ? '·세대주·5년 당첨·주택 수' : '') + ')') + '</div>' +
        '<div class="pt">특별공급 — 월평균소득 어림 ' + Math.round(S.mI).toLocaleString() + '원(부부 연소득 ÷ 12 · 세전) · 2025년도 도시근로자 기준 ' + (S.hh === '5' ? '5인' : S.hh === '4' ? '4인' : '3인 이하') + ' 표</div>' +
        S.elig.map(function (e) { return '<div class="nt">' + (e.ok ? '✅ ' : '❌ ') + esc(e.nm) + ' — ' + esc(e.txt) + '</div>'; }).join('') +
        '<h4 style="margin:10px 0 2px">⛓ 당첨 뒤 묶이는 것</h4>' + S.lim.map(function (w) { return '<div class="nt">' + esc(w) + '</div>'; }).join('') + S.notes.map(function (w) { return '<div class="nt">' + esc(w) + '</div>'; }).join('') +
        '<h4 style="margin:10px 0 2px">입주 때 잔금대출 — 상품별</h4>';
    }
    h += R.rows.map(function (r) { var st = r.ok === true ? '<span class="ok">✅ ' + man(r.amt) + '</span>' : r.ok === false ? '<span class="no">❌ 안 됨</span>' : '<span class="q">⚠ 확인 필요' + (r.amt > 0 ? ' ' + man(r.amt) : '') + '</span>';
      return '<div class="r"><div class="h"><span style="white-space:normal">' + esc(r.name) + '</span>' + st + '</div>' +
        (r.amt > 0 ? '<div class="pt">한도를 정한 것: <b>' + esc(r.bind) + '</b>' + (r.parts && r.parts.length > 1 ? ' · ' + r.parts.map(function (p) { return esc(p[0].replace(/ \(.*$/, '')) + ' ' + man(p[1]); }).join(' · ') : '') + '</div>' : '') +
        (r.why.length ? '<ul>' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') +
        '<div class="pt">금리: ' + esc(r.rate) + '</div>' + (r.note.length ? '<ul class="pt">' + r.note.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' : '') + '</div>'; }).join('');
    h += '<h4 style="margin:10px 0 2px">알아 둘 것</h4>' + R.notes.map(function (w) { return '<div class="nt">' + esc(w) + '</div>'; }).join('');
    h += '<p class="s">규칙 기준일 ' + BASE + ' · 출처 금융위원회 · 국토교통부 · 주택도시기금 · 공무원연금공단' + (R.sale ? ' · HUG · 청약홈 · 주택공급에 관한 규칙 · 주택법' : '') + ' 원문 · 은행 대출은 같은 금리로 원리금균등 · 정책대출은 금리 범위 위쪽 끝으로 셈(넉넉히 잡지 않으려고). <b>참고 계산입니다 — 실제 한도·금리·승인은 은행·기금 심사가 정합니다.</b> 넣은 값은 이 기기에만 남고 밖으로 나가지 않습니다.</p>';
    el.innerHTML = h; var tp = $('m2dLoanTop'); if (tp) tp.innerHTML = (R.age == null ? '생년월일부터 넣어 주세요' : R.best ? '가장 큰 한도 <b>' + man(R.best.amt) + '</b> · ' + esc(R.best.name.replace(/^\S+\s/, '').replace(/\(.*$/, '')) + (R.sale ? ' · 분양 내 돈 <b>' + man(R.sale.cash) + '</b>' : '') + ' · 된다 ' + R.rows.filter(function (r) { return r.ok === true; }).length + '/' + R.rows.length : '조건이 맞는 대출 없음') + ' <span class="s">결과 ↓</span>'; }

  function box() { var el = $('m2dLoan'); if (el) return el; css(); el = document.createElement('div'); el.id = 'm2dLoan'; el.setAttribute('aria-label', '융자 모의계산'); document.body.appendChild(el);
    el.innerHTML = '<button class="x">✕ 닫기</button><h3>🏦 주택 구입 융자 모의계산</h3><div class="s">내 조건을 넣으면 은행 주택담보대출 · 디딤돌 · 신생아 특례 · 청년 주택드림 · 보금자리론 · 공무원 대부를 한꺼번에 따집니다</div>' + '<div class="stk" id="m2dLoanTop"></div>' + form() + '<div id="m2dLoanOut"></div><button class="x" style="position:static;width:100%;margin-top:8px">✕ 닫기</button>';
    el.addEventListener('click', function (e) { e.stopPropagation(); if (e.target.closest('.x')) el.classList.remove('on'); else if (e.target.closest('#m2dLoanTop')) $('m2dLoanOut').scrollIntoView({ behavior: 'smooth' }); });
    function upd(e) { var t = e.target, k = t.getAttribute && t.getAttribute('data-k'); if (!k) return; V[k] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value; var m = el.querySelector('[data-man="' + k + '"]'); if (m) m.textContent = t.value !== '' ? '= ' + man(+t.value) : ''; save(); out(); }
    el.addEventListener('input', upd); el.addEventListener('change', upd);
    return el; }
  function open(o) { var el = box(); if (o && o.price) { V.price = Math.round(o.price); var pi = el.querySelector('[data-k="price"]'); if (pi) { pi.value = V.price; pi.dispatchEvent(new Event('input', { bubbles: true })); } } el.classList.add('on'); out(); }
  window.TGLoan = { open: open, calc: calc, pv: pv };
})();
