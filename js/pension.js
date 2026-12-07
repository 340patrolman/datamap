/* pension.js — 🪙 연금저축 · IRP 세액공제 점검 v1 (2026-12-05 · 소유자 「세금 칸에 세액공제 단추 — 기본 점검 · 연금저축과 IRP 를 조건에 맞춰 해 보기 · 월급 · 연말정산 · 노후」)
   규칙 = 법령 원문(국가법령정보 공동활용 · 2026-12-05 대조 · 지식베이스/연금계좌_조건_20261205.md)
   소득세법 §59의3(공제율 12/15% · 연금저축 600 · 합산 900 · ISA 전환 10% 최대 300) · §14③9 · §64의4 · §129①5의2 · §129①6나 · §21①21
   시행령 §40의2(연 1,800 · 55세 · 5년 · 연금수령한도) · §40의3(인출 순서) · §20의2(부득이한 사유) · 근로자퇴직급여 보장법 시행령 §2·§17·§18 · 시행규칙 §10(위험자산 70%)
   계산은 이 기기 안에서만 · 넣은 값은 이 기기(localStorage tgPen1)에만 · 상품을 권하지 않는다 — 넣는 금액에 따라 세금이 어떻게 달라지는지만 보인다 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var KEY = 'tgPen1', BASE = '2026-12-05';
  var DEF = { birth: '', pay: 5000, onlyWage: 1, gross: '', tax: '', lastPen: 0, ps: 600, irp: 0, isa: 0, isaTo: 'irp', done: 0, ret: 3, start: 55, yrs: 20, early: 0, quit: 5, gov: 1, step: 0, job: 'gen', m0: 10, mInc: 5, promo: '3,3,3,3', svc: 0, retAge: 60, pub: 'nps', pubAge: '', mpay: '', xps: 0, xirp: 300, cA: 600, cN: 5, aT: '', gM: 50, gY: '', gP: 'sp', gR: 5, gK: 5.3, gC: '', gB: 3 };
  var PROMO = { gen: '3,3,3,3', police: '4,5,6.5,8' };
  var RANK = ['순경', '경장', '경사', '경위', '경감'];
  /* 나이대별로 알아 둘 것 — 모두 법령 원문으로 확인한 것만(지식베이스/연금계좌_조건_20261205.md) · 권유가 아니라 규칙 */
  var AGE = [
    ['20대 · 막 일을 시작했을 때', ['기간이 가장 큰 무기 — 25세부터면 55세까지 30년 해마다 공제를 받는다(600만씩이면 돌려받는 돈만 2,376만~2,970만 · 수익 빼고)',
      '낼 세금(결정세액)이 적으면 그만큼만 돌려받는다 — 적게 시작해 월급이 오를 때 늘려도 된다(📈 월급 오를 때마다 늘리기)',
      '공제를 다 못 받은 돈은 다음 해 이후 「그해 납입액으로 전환」 신청을 하면 그해 한도 안에서 공제받는다(시행령 §118의3) · 그냥 두면 뺄 때 그 원금은 세금 없음',
      '결혼·집 자금처럼 곧 쓸 돈은 연금저축 쪽이 뺄 수 있는 폭이 넓다 — IRP 는 무주택 주택 구입·전세보증금(한 직장에서 1회)·6개월 이상 요양 등 사유가 있어야 뺀다']],
    ['30대 · 결혼 · 집', ['맞벌이는 사람마다 따로 — 둘 다 넣으면 공제도 둘(각자 자기 낼 세금 안에서)',
      '집을 사면서 돈이 필요하면: 연금저축은 언제든 빼지만 공제받은 원금·수익에 16.5% · IRP 는 무주택자가 본인 명의로 집을 살 때 뺄 수 있음(근퇴법 시행령 §2·§18)',
      'ISA 를 만기까지 채웠다면 그 돈을 연금계좌로 옮기면 공제 한도가 10%(최대 300만) 더 붙는다 — 900 → 1,200',
      '현금이 빠듯한 해는 줄였다가 여유가 생기면 다시 늘려도 된다 — 다만 지난해 몫은 나중에 메워 넣지 못한다(해마다 12월 31일 마감)']],
    ['40대 · 소득이 오른 때', ['총급여가 5,500만을 넘으면 공제율이 16.5% → 13.2% — 같은 600만이 99만 → 79.2만',
      '연금저축 600 + IRP 300 = 900만까지 공제 · 넘게 넣은 돈은 공제 없이 쌓이고 뺄 때 원금은 세금 없음',
      '55세까지 남은 해가 곧 공제를 받을 수 있는 해 — 45세부터면 10년',
      'IRP 는 위험자산 70%까지 · 주식은 펀드·ETF 로만(근퇴법 시행규칙 §10) — 연금저축은 이 제한 없음']],
    ['50대 · 받을 준비', ['연금으로 받으려면 55세 이후 + 가입 5년 — 지금 계좌를 열어 두어야 5년이 흐른다(52세 가입 → 57세부터)',
      '해마다 받을 수 있는 한도 = 평가액 ÷ (11 − 연금수령연차) × 120% · 11년차부터는 한도 없음 — 길게 나눠 받을수록 연금외수령(16.5%)을 피한다',
      '받을 때 세율은 받는 해 나이로 — 70세 미만 5.5% · 70대 4.4% · 80세 이상 3.3%(지방세 포함)',
      '세금이 붙는 사적연금이 연 1,500만 이하면 분리과세로 끝낼 수 있다 · 넘으면 종합과세와 16.5% 분리과세 중 고름(공무원연금 같은 공적연금은 이 1,500만에 안 셈)',
      '연금을 받기 시작하면 그 계좌에는 더 넣지 못한다(시행령 §40의2②)']]
  ];
  var COMMON = ['올해 공제는 12월 31일까지 넣은 돈만', '환급은 다음 해 2월분 급여 때 연말정산(소득세법 §137) · 빠뜨리면 5월 종합소득세 신고',
    '공제는 세금을 없애는 게 아니라 미루는 것 — 연금으로 받을 때 3.3~5.5%, 중도 해지하면 공제받은 원금·수익에 16.5%',
    '천재지변·사망·해외이주·본인이나 부양가족 3개월 이상 요양·재난 입원·파산·본인 의료비로 빼면 16.5% 대신 연금소득세(6개월 안에 서류)',
    '정년(보통 60세)과 국민연금·공무원연금을 받는 나이(늦으면 65세) 사이 소득 공백을 연금저축·IRP(55세부터)로 메울 수 있다 — 짧게 몰아 받으면 연금수령한도에 걸리니 계좌를 일찍 열어 둘수록 넉넉하다(🌉 칸)',
    '연금저축·IRP 에서 받는 연금에 건강보험료가 붙는지는 미확인'];
  function n(x, d) { x = +x; return isFinite(x) ? x : d; }
  function man(v) { if (v == null || !isFinite(v)) return '—'; var a = Math.abs(v); if (a >= 10000) { var e = v / 10000; return (Math.abs(e) >= 100 ? Math.round(e) : e.toFixed(2).replace(/\.?0+$/, '')) + '억'; } return (a < 100 && Math.round(v * 10) / 10 !== Math.round(v) ? (Math.round(v * 10) / 10).toLocaleString() : Math.round(v).toLocaleString()) + '만'; }
  /* 생년월일은 숫자로 — 19910601 · 910601(앞 두 자리가 올해 끝 두 자리보다 크면 1900년대) · 1991-06-01 모두 · 없는 날짜·앞날은 null */
  function bday(b, d) { var x = String(b == null ? '' : b).replace(/\D/g, ''), t = d || new Date(), Y, M, D;
    if (x.length === 8) { Y = +x.slice(0, 4); M = +x.slice(4, 6); D = +x.slice(6); } else if (x.length === 6) { Y = +x.slice(0, 2); Y += Y > t.getFullYear() % 100 ? 1900 : 2000; M = +x.slice(2, 4); D = +x.slice(4); } else return null;
    if (Y < 1900 || M < 1 || M > 12 || D < 1 || D > new Date(Y, M, 0).getDate()) return null; if (new Date(Y, M - 1, D) > t) return null; return [Y, M, D]; }
  function ageAt(b, d) { var m = bday(b, d); if (!m) return null; var t = d || new Date(), a = t.getFullYear() - m[0]; if (t.getMonth() + 1 < m[1] || (t.getMonth() + 1 === m[1] && t.getDate() < m[2])) a--; return a; }
  function fv(c, r, yrs) { return r ? c * (Math.pow(1 + r, yrs) - 1) / r : c * yrs; }

  function calc(v0, today) {
    var v = {}, k; for (k in DEF) v[k] = !v0 || v0[k] == null ? DEF[k] : v0[k] === '' ? (k === 'birth' || k === 'gross' || k === 'tax' || k === 'pay' || k === 'pubAge' ? '' : k === 'ret' || k === 'start' || k === 'yrs' || k === 'quit' || k === 'isaTo' || k === 'promo' || k === 'retAge' || k === 'pub' || k === 'cA' || k === 'cN' ? DEF[k] : 0) : v0[k];
    /* 월급 오를 때마다 증액 — 일반(기본 3년마다 · 가정 · 사용자가 고침) 또는 경찰 계급(경찰공무원법 §16 근속승진 — 순경→경장 4년 · 경장→경사 5년 · 경사→경위 6년 6개월 · 경위→경감 8년) · 해마다 그해 평균 월 납입 */
    var pol = v.job === 'police', step = !!+v.step, m0 = Math.max(0, n(v.m0, 10)), mInc = Math.max(0, n(v.mInc, 5)), svc = Math.max(0, n(v.svc, 0)), gaps = String(v.promo).split(/[,\s]+/).map(Number).filter(function (x) { return x > 0; }).slice(0, pol ? 4 : 12), T = [];
    gaps.reduce(function (a, g) { a += g; T.push(a); return a; }, 0);
    function mon(y) { var a = svc + y, c = 0; T.forEach(function (x) { c += Math.min(1, Math.max(0, a + 1 - x)); }); return m0 + mInc * c; }
    var t = today || new Date(), age = ageAt(v.birth, t), pay = v.pay === '' ? NaN : n(v.pay, NaN), only = !!+v.onlyWage, gross = v.gross === '' ? NaN : n(v.gross, NaN),
      ps = Math.max(0, n(v.ps, 0)), irp = Math.max(0, n(v.irp, 0)), isa = Math.max(0, n(v.isa, 0)), done = Math.max(0, n(v.done, 0)), toPs = v.isaTo === 'ps',
      taxK = v.tax !== '' && isFinite(+v.tax), tax = taxK ? Math.max(0, +v.tax) : null, last = Math.max(0, n(v.lastPen, 0)), room = taxK ? tax + last : null, R = { checks: [], notes: [] };
    if (step) { var a0 = mon(0) * 12; ps = Math.min(a0, 600); irp = a0 - ps; R.stepNote = 1; }
    R.T = T; R.pol = pol; R.step = step; R.ps = ps; R.irp = irp; R.isa = isa; R.age0 = age;
    /* ① 공제율 — 근로소득만: 총급여 5,500 이하 15% · 그 밖: 종합소득금액 4,500 이하 15% · 아니면 12% (지방소득세 10% 따로) · 칸이 비면 12% 로 보고 ⚠ */
    var low = only ? (isFinite(pay) ? pay <= 5500 : null) : isFinite(gross) ? gross <= 4500 : null, rate = low == null ? 12 : low ? 15 : 12;
    R.rate = rate; R.eff = rate * 1.1; R.low = low;
    /* ② 공제 대상 금액(§59의3 ①단서 · ③④) — 연금저축 600 넘는 몫 · (연금저축 600 이내 + 퇴직연금) 900 넘는 몫은 없는 것 · ISA 전환금액은 그해 납입액에 들고 그 단서 금액에 10%(최대 300)를 더한 데까지
       ISA 를 연금저축으로 옮기면 그 돈도 연금저축 600 에 걸린다고 읽음(법 문장 읽기 · 미확인) · IRP 로 옮기면 900 쪽 */
    var psIn = ps + (toPs ? isa : 0), rpIn = irp + (toPs ? 0 : isa), psA = Math.min(psIn, 600), X = Math.min(psA + rpIn, 900), isaX = Math.min(isa * 0.1, 300), cap = X + isaX, cr = Math.min(ps + irp + isa, cap);
    R.psA = Math.min(ps, 600); R.isaX = isaX; R.cap = cap; R.cr = cr; R.over = ps + irp + isa - cr; R.toPs = toPs;
    var credit = cr * rate / 100; R.credit = credit;
    /* 산출세액에서 빼는 것 — 쓸 수 있는 자리 = 작년 결정세액 + 작년에 받은 연금계좌 세액공제(결정세액은 그것을 이미 뺀 값) */
    R.use = room == null ? credit : Math.min(credit, room); R.lost = credit - R.use; R.back = R.use * 1.1; R.taxK = taxK; R.room = room;
    R.need = room == null ? null : room / (rate / 100);
    var put = ps + irp; R.put = put; R.ratio = put + isa > 0 ? R.back / (put + isa) : 0;
    /* 월급 — 매달 · 올해 마감 */
    R.month = put / 12; var y = t.getFullYear(), end = new Date(y, 11, 31), left = Math.max(0, Math.round((end - new Date(y, t.getMonth(), t.getDate())) / 864e5)); R.left = left; R.rest = Math.max(0, put - done);
    /* 기본 점검 */
    function ck(ok, s) { R.checks.push([ok, s]); }
    ck(low != null, low == null ? (only ? '총급여' : '종합소득금액') + '을 넣어야 공제율(15% 또는 12%)이 정해짐 — 지금은 12%로 셈' : '공제율 ' + rate + '% (지방소득세 더해 ' + (rate * 1.1).toFixed(1) + '%) — ' + (only ? '총급여 ' + man(pay) + (low ? ' ≤ 5,500만' : ' > 5,500만') : '종합소득금액 ' + man(gross) + (low ? ' ≤ 4,500만' : ' > 4,500만')));
    ck(ps <= 600, ps > 600 ? '연금저축 ' + man(ps) + ' 중 600만 넘는 ' + man(ps - 600) + '은 올해 공제 안 됨(노후 적립은 됨)' : '연금저축 ' + man(ps) + ' — 600만 한도 안');
    ck(Math.min(ps, 600) + irp <= 900, Math.min(ps, 600) + irp > 900 ? '연금저축(600 이내) + IRP 가 900만을 넘어 ' + man(Math.min(ps, 600) + irp - 900) + '은 올해 공제 안 됨' : '연금저축 + IRP ' + man(Math.min(ps, 600) + irp) + ' — 합산 900만 한도 안');
    if (isa > 0) ck(!toPs, 'ISA 만기 전환 ' + man(isa) + '(' + (toPs ? '연금저축으로' : 'IRP 로') + ') → 한도 ' + man(isaX) + ' 더 붙음(10% · 최대 300만) · 이번 해 공제 대상 ' + man(cr) + (toPs ? ' — 연금저축으로 옮긴 돈도 600 한도에 걸린다고 읽음(미확인 · 금융회사에 확인)' : ''));
    ck(taxK && R.lost <= 0, !taxK ? '작년 결정세액을 넣으면 실제로 돌려받는 한도를 봄(근로소득 원천징수영수증 「결정세액」 소득세 칸 + 작년에 받은 연금계좌 세액공제)' : R.lost > 0 ? '낼 세금 자리 ' + man(room) + '(결정세액 ' + man(tax) + (last ? ' + 작년 연금계좌 공제 ' + man(last) : '') + ')보다 공제가 커서 ' + man(R.lost) + '(소득세)은 못 돌려받음 — 넣은 돈 ' + man(R.need) + '까지만 공제 효과' : '낼 세금 자리 ' + man(room) + ' 안에서 공제를 다 씀');
    ck(put <= 1800, put > 1800 ? '연금계좌 합계 연 1,800만 넘게는 넣을 수 없음(ISA 전환분은 따로)' : '넣는 한도 연 1,800만 안');
    ck(R.rest <= 0, R.rest > 0 ? '올해분은 12월 31일까지 넣은 돈만 · 남은 ' + left + '일 안에 ' + man(R.rest) + ' 더 넣어야 계획대로(지난해 몫은 나중에 못 메움)' : '올해 계획한 금액은 이미 넣음');
    if (+v.early) ck(!(irp > 0), irp > 0 ? 'IRP 는 무주택 주택 구입·전세보증금·6개월 이상 요양·파산·재난 같은 사유가 없으면 해지해야만 뺄 수 있음 — 55세 전에 쓸 돈이면 연금저축 쪽이 뺄 수 있는 폭이 넓음' : '연금저축은 언제든 뺄 수 있지만 공제받은 원금·수익에 16.5%');
    /* 노후 — 가정 수익률로 쌓고 나눠 받기 · 해마다 따로 셈(받는 해 나이 세율 · 연금수령한도 · 공제 안 받은 원금이 먼저 나감) */
    var r = Math.max(-0.5, n(v.ret, 3) / 100), st = Math.max(55, Math.round(n(v.start, 55))), yrs = Math.max(1, Math.round(n(v.yrs, 20)));
    R.st = st; R.yrs = yrs;
    if (age != null) {
      var ny = Math.max(0, st - age); R.ny = ny;
      var C = [], CR = [], BK = []; for (var yy = 0; yy < ny; yy++) { var cy = step ? mon(yy) * 12 : put, cry = yy === 0 ? cr : step ? Math.min(cy, 900) : Math.min(Math.min(ps, 600) + irp, 900); C.push(cy); CR.push(cry); BK.push(yy === 0 ? R.back : Math.min(cry * rate / 100, room == null ? Infinity : room) * 1.1); }
      function acc(m) { var f = isa * Math.pow(1 + r, m); for (var i = 0; i < m; i++) f += C[i] * Math.pow(1 + r, m - 1 - i); return f; }
      function sum(A, m) { var x = 0; for (var i = 0; i < m && i < A.length; i++) x += A[i]; return x; }
      var F = acc(ny); R.F = F;
      var paid = isa + sum(C, ny), crTot = sum(CR, ny); R.paid = paid; R.backTot = sum(BK, ny);
      if (step) { R.ph = []; var bd = [0].concat(T); for (var pi = 0; pi < bd.length; pi++) { var y0 = Math.max(0, bd[pi] - svc), y1b = pi + 1 < bd.length ? Math.max(0, bd[pi + 1] - svc) : ny; if (y1b > ny) y1b = ny; if (y1b > y0) R.ph.push([pol ? RANK[pi] || '' : pi ? pi + '번째 오른 뒤' : '지금', y0, y1b, m0 + mInc * pi]); } }
      /* 해마다 해 첫머리에 받고 남은 돈이 한 해 불어남(아래 셈과 같은 차례) → 기시급 연금 — 마지막 해까지 같은 금액 */
      R.P = r ? F * r / (1 - Math.pow(1 + r, -yrs)) / (1 + r) : F / yrs;
      var y1 = Math.max(1, st - Math.max(55, age + 5) + 1); R.y1 = y1;
      var B = F, TF = Math.max(0, paid - Math.min(crTot, paid)), tot = 0, t1 = null, tmax = 0, imax = 0, ovY = 0, ovSum = 0, PY = [], TX = [], BP = [];
      for (var j = 0; j < yrs; j++) {
        var Pj = j === yrs - 1 ? B : Math.min(R.P, B), yr = y1 + j, lim = yr >= 11 ? Infinity : B / (11 - yr) * 1.2, inL = Math.min(Pj, lim), ov = Pj - inL;
        var tf1 = Math.min(TF, inL), tf2 = Math.min(TF - tf1, ov); TF -= tf1 + tf2;
        var inc = inL - tf1, ag = st + j, pr = ag < 70 ? 5.5 : ag < 80 ? 4.4 : 3.3, tx = inc * pr / 100 + (ov - tf2) * 0.165;
        if (ov > 0.5) { ovY++; ovSum += ov; }
        PY.push(Pj); TX.push(tx); tot += tx; if (t1 == null) t1 = tx; if (tx > tmax) tmax = tx; if (inc > imax) imax = inc;
        B = Math.max(0, (B - Pj) * (1 + r)); BP.push(B);
      }
      R.ptot = tot; R.pt1 = t1; R.ptmax = tmax; R.imax = imax; R.ovY = ovY; R.ovSum = ovSum; R.TF0 = Math.max(0, paid - Math.min(crTot, paid));
      R.ny5 = ny < 5;
      /* 📊 5년마다 — 넣는 동안(넣은 돈 · 돌려받는 공제 · 그때 쌓인 돈) · 받는 동안(받은 돈 · 세금) · 더 넣으면 같은 계산을 한 번 더(추가 금액만 다름) */
      var ACC = [0]; for (var m5 = 1; m5 <= ny; m5++) ACC.push(acc(m5));
      /* 📈 그림용 — 나이마다(지금 나이부터 받기 끝까지) 쌓인 돈 · 돌려받은 공제 누계 */
      R.BAL = [acc(0)].concat(ACC.slice(1), BP); R.CB = [0]; R.CP = [isa]; for (var c5 = 0; c5 < ny + yrs; c5++) { R.CB.push(R.CB[c5] + (c5 < ny ? BK[c5] : 0)); R.CP.push(R.CP[c5] + (c5 < ny ? C[c5] : 0)); }
      R.pre = []; for (var k5 = 0; k5 < ny; k5 += 5) { var e5 = Math.min(k5 + 5, ny), sc = k5 ? 0 : isa, sb = 0; for (var i5 = k5; i5 < e5; i5++) { sc += C[i5]; sb += BK[i5]; } R.pre.push([age + k5, age + e5 - 1, sc, sb, ACC[e5]]); }
      R.post = []; var pyT = 0; for (var j5 = 0; j5 < yrs; j5 += 5) { var f5 = Math.min(j5 + 5, yrs), sp = 0, sx = 0; for (var i6 = j5; i6 < f5; i6++) { sp += PY[i6]; sx += TX[i6]; } pyT += sp; R.post.push([st + j5, st + f5 - 1, sp, sx]); } R.pyTot = pyT;
      var xps = Math.max(0, n(v.xps, 0)), xirp = Math.max(0, n(v.xirp, 0)); R.xps = xps; R.xirp = xirp;
      if (!(v0 && v0._nb) && xps + xirp > 0) R.plus = calc(Object.assign({}, v, step ? { m0: m0 + (xps + xirp) / 12 } : { ps: ps + xps, irp: irp + xirp }, { _nb: 1 }), t);
      /* 🌉 정년 → 공적연금 사이 공백 — 국민연금법 §61① + 부칙(법률 제8541호) §8(1953~56년생 61 · 57~60 62 · 61~64 63 · 65~68 64 · 1969~ 65)
         공무원연금법 §43①1(65세) · 부칙(법률 제13387호) §11①(1996~2009 임용 — 퇴직연도 2016~21 60 · 22~23 61 · 24~26 62 · 27~29 63 · 30~32 64 · 2033~ 65) · 1995년 이전 임용은 규칙 안 넣음(미확인 · 직접 넣기)
         공백에만 몰아 받는 판을 같은 계산으로 한 번 더 돌림(연금수령연차는 55세·가입 5년이 되는 해부터 — 시행령 §40의2④) */
      if (v.pub !== 'none' && !(v0 && v0._nb)) {
        var by = bday(v.birth, t)[0], ra = Math.max(40, Math.min(75, Math.round(n(v.retAge, 60)))), pa = null, why = '';
        if (String(v.pubAge).trim() !== '' && isFinite(+v.pubAge) && +v.pubAge >= 40) { pa = Math.round(+v.pubAge); why = '직접 넣은 나이'; }
        else if (v.pub === 'nps') { pa = by < 1953 ? 60 : by < 1957 ? 61 : by < 1961 ? 62 : by < 1965 ? 63 : by < 1969 ? 64 : 65; why = '국민연금 노령연금 · ' + by + '년생 (국민연금법 §61① · 부칙 법률 제8541호 §8 · 가입 10년 이상)'; }
        else if (v.pub === 'gep10') { pa = 65; why = '공무원연금 퇴직연금 · 2010년 이후 임용 (공무원연금법 §43①1 · 재직 10년 이상)'; }
        else if (v.pub === 'gep96') { var ry = by + ra; pa = ry <= 2021 ? 60 : ry <= 2023 ? 61 : ry <= 2026 ? 62 : ry <= 2029 ? 63 : ry <= 2032 ? 64 : 65; why = '공무원연금 퇴직연금 · 1996~2009년 임용 · ' + ry + '년 퇴직 어림 (공무원연금법 부칙 법률 제13387호 §11①)'; }
        var BR = { ra: ra, pa: pa, why: why, gov: v.pub.indexOf('gep') === 0 };
        if (pa != null) { BR.gap = Math.max(0, pa - ra); BR.cov = Math.max(0, Math.min(st + yrs, pa) - Math.max(st, ra, age)); BR.past = age > ra; BR.rem = Math.max(0, pa - Math.max(ra, age));
          var st2 = Math.max(55, ra, age), y2 = pa - st2; if (BR.gap > 0 && y2 >= 1) { var A = calc(Object.assign({}, v, { start: st2, yrs: y2, _nb: 1 }), t); BR.alt = { st: st2, yrs: y2, P: A.P, ovY: A.ovY, ovSum: A.ovSum, imax: A.imax, ptot: A.ptot, ny5: A.ny5 }; } }
        R.br = BR; }
      /* 중도 해지 — quit 년 뒤(연금 받기 전까지만) · 공제받은 원금 + 수익에 16.5%(기타소득 15% + 지방세) */
      var q0 = Math.max(1, Math.round(n(v.quit, 5))), q = ny >= 1 ? Math.min(q0, ny) : q0, Fq = ny >= 1 ? acc(q) : isa * Math.pow(1 + r, q) + fv(put, r, q), pq = ny >= 1 ? isa + sum(C, q) : isa + put * q, gq = Math.max(0, Fq - pq);
      R.q = q; R.qCut = q !== q0; R.Fq = Fq; R.qtax = (Math.min(ny >= 1 ? sum(CR, q) : cr * q, pq) + gq) * 0.165; R.qback = ny >= 1 ? sum(BK, q) : R.back * q;
    }
    return R;
  }

  var V = (function () { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } })();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(V)); } catch (e) {} }

  /* 화면 — 「과다납부방지」 앱과 같은 꼴(청록 머리띠 · 요약 세 칸 · 단계 탭 · 흰 카드 · 아래 「다음」) · 2026-12-05 소유자 「옆 과다방지와 비슷한 방식으로 — 통일성」 */
  var PG = ['한눈에', '나 · 소득', '넣을 돈', '결과', '세 계좌', '노후', '알기'], pg = 0;
  function css() { if ($('m2dPenCss')) return; var s = document.createElement('style'); s.id = 'm2dPenCss'; var P = '#m2dPen';
    s.textContent = P + '{--bg:#f2f5f6;--card:#fff;--ink:#14212b;--ink2:#4b5a66;--line:#d5dde2;--acc:#0b5f63;--acc-ink:#fff;--acc-soft:#e2f1f0;--ok:#17753f;--warn:#a85b00;--over:#b3261e;--warn-bg:#fff4dd;' +
      'position:fixed;inset:0;z-index:12;display:none;flex-direction:column;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;word-break:keep-all}' + P + '.on{display:flex}' +
      ':root.dark ' + P + '{--bg:#0f1619;--card:#19242a;--ink:#eaf0f3;--ink2:#a9b8c2;--line:#2e3d46;--acc:#5cc4c0;--acc-ink:#06282a;--acc-soft:#173436;--ok:#5fd08d;--warn:#f2b45a;--over:#ff8a80;--warn-bg:#3a2c12}' +
      P + ' *{box-sizing:border-box}' + P + ' button,' + P + ' input,' + P + ' select{font:inherit;color:inherit}' +
      P + ' .top{background:var(--acc);color:var(--acc-ink);padding:calc(8px + env(safe-area-inset-top)) 14px 0;flex:0 0 auto}' + P + ' .tr{display:flex;justify-content:space-between;align-items:center;max-width:720px;margin:0 auto}' + P + ' .tr h3{margin:0;font-size:19px}' +
      P + ' .gh{background:none;border:1px solid;border-radius:999px;padding:6px 14px;font-size:14px;min-height:36px;cursor:pointer}' +
      P + ' .sum{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-width:720px;margin:8px auto 0}' + P + ' .sum div{background:rgba(255,255,255,.13);border-radius:10px;padding:6px 8px;min-width:0}' + P + ' .sum span{display:block;font-size:12px;opacity:.85}' + P + ' .sum b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}' +
      P + ' .steps{display:grid;grid-template-columns:repeat(7,auto);justify-content:space-between;max-width:720px;margin:8px auto 0}' + P + ' .steps button{background:none;border:0;border-bottom:3px solid transparent;padding:9px 4px 8px;font-size:13px;opacity:.75;min-height:44px;cursor:pointer;white-space:nowrap}' + P + ' .steps button[aria-current=step]{opacity:1;font-weight:700;border-bottom-color:currentColor}' +
      P + ' main{flex:1 1 auto;overflow:auto;-webkit-overflow-scrolling:touch}' + P + ' .pg{display:none;max-width:720px;margin:0 auto;padding:12px 12px 8px}' + P + ' .pg.on{display:block}' +
      P + ' .card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}' + P + ' .card h4{font-size:17px;margin:0 0 10px}' + P + ' .card h5{font-size:14.5px;margin:12px 0 6px;color:var(--ink2)}' + P + ' .card.tip{background:var(--acc-soft);border-color:transparent}' +
      P + ' .total{background:var(--acc);color:var(--acc-ink);border-color:transparent}' + P + ' .total p{margin:0;font-size:15px;opacity:.9}' + P + ' .total strong{display:block;font-size:30px;margin:2px 0 10px;font-variant-numeric:tabular-nums}' + P + ' .t3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}' + P + ' .t3 div{background:rgba(255,255,255,.14);border-radius:10px;padding:7px 8px;min-width:0}' + P + ' .t3 span{display:block;font-size:12.5px;opacity:.88}' + P + ' .t3 b{font-size:14.5px;white-space:nowrap}' +
      P + ' .g{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}@media (max-width:420px){' + P + ' .g{grid-template-columns:1fr}}' + P + ' .fld{margin-bottom:12px;min-width:0}' + P + ' .fld>label{display:block;font-size:15px;font-weight:600;margin-bottom:4px}' + P + ' .fld .man{color:var(--acc);font-weight:700;margin-left:4px;font-size:14px}' +
      P + ' .inp{display:flex;align-items:center;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);padding-right:12px}' + P + ' .inp:focus-within{border-color:var(--acc)}' + P + ' .inp input{flex:1 1 0;min-width:0;border:0;background:none;padding:11px 6px 11px 12px;font-size:19px;text-align:right;outline:0;font-variant-numeric:tabular-nums}' + P + ' .inp span{color:var(--ink2);font-size:15px}' +
      P + ' select{width:100%;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);padding:11px 10px;min-height:48px}' + P + ' .hint{font-size:13.5px;color:var(--ink2);margin-top:4px}' +
      P + ' .chk{display:flex;align-items:center;gap:10px;padding:8px 0;font-size:15.5px;min-height:44px}' + P + ' .chk input{width:22px;height:22px;accent-color:var(--acc);flex:0 0 auto}' +
      P + ' .btn{display:block;width:100%;background:var(--acc);color:var(--acc-ink);border:0;border-radius:12px;padding:13px 16px;font-weight:700;min-height:50px;cursor:pointer}' + P + ' .hero .vs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0 6px}' + P + ' .hero .vs>div{border-radius:12px;padding:9px 10px;display:flex;flex-direction:column;gap:1px}' + P + ' .hero .yes{background:var(--acc);color:var(--acc-ink)}' + P + ' .hero .nope{background:var(--bg);border:1.5px solid var(--line)}' + P + ' .hero .vs span{font-size:13px;font-weight:700}' + P + ' .hero .vs em{font-style:normal;font-size:11.5px;opacity:.85}' + P + ' .hero .vs b{font-size:24px;font-weight:800;line-height:1.2}' + P + ' .hero .df{font-size:16px;margin:2px 0 6px}' + P + ' .hero .df b{font-size:20px}' + P + ' .hero .df.ok b{color:var(--ok)}' + P + ' .hero .df.no b{color:var(--warn)}' + P + ' .hero .pki{font-size:13px;min-height:20px;margin:2px 0 4px}' + P + ' .hero table.ms td{padding:4px 6px}' + P + ' .hero .why{font-size:14px;margin:8px 0 4px;line-height:1.5}' + P + ' details.pkx>summary{font-weight:700}' + P + ' .win .w1{background:var(--acc);color:var(--acc-ink);border-radius:12px;padding:10px 12px;margin:8px 0 6px;display:grid;grid-template-columns:1fr auto;align-items:end;gap:0 8px}' + P + ' .win .w1 span{grid-column:1/-1;font-size:13px;opacity:.9}' + P + ' .win .w1 em{font-style:normal;font-size:20px;font-weight:800;line-height:1.3}' + P + ' .win .w1 b{font-size:28px;font-weight:800;line-height:1.15;font-variant-numeric:tabular-nums;white-space:nowrap}' + P + ' .win .df{font-size:15px;margin:2px 0 10px}' + P + ' .win .df b{font-size:18px;color:var(--ok)}' + P + ' .win .why{font-size:14px;margin:10px 0 4px;line-height:1.5}' +
      P + ' .rk{margin:8px 0}' + P + ' .rkh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:14.5px}' + P + ' .rkh span{min-width:0}' + P + ' .rkh i{display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;background:var(--line);font-style:normal;font-size:12px;font-weight:700;margin-right:6px}' + P + ' .rkh small{color:var(--ink2);font-size:12px;margin-left:2px}' + P + ' .rkh b{white-space:nowrap;font-variant-numeric:tabular-nums}' + P + ' .rk .rb{height:10px;border-radius:5px;background:var(--line);margin-top:3px;overflow:hidden}' + P + ' .rk u{display:block;height:100%;background:var(--ink2);opacity:.45;border-radius:5px}' + P + ' .rk.on u{background:var(--acc);opacity:1}' + P + ' .rk.on i{background:var(--acc);color:var(--acc-ink)}' + P + ' .rk.on .rkh{font-weight:700}' + P + ' .rk.on .rkh b{color:var(--acc)}' + P + ' table.pt td{padding:6px 2px;font-size:13px}' + P + ' .cond h5:first-child{margin-top:0}' + P + ' .win .easy{font-size:13.5px;line-height:1.55;margin:7px 0 0;padding:7px 9px;border-radius:10px;background:var(--acc-soft)}' + P + ' .chs{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 8px}' + P + ' .ch{min-height:40px;padding:6px 10px;font-size:14px;border-radius:20px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font-weight:600;cursor:pointer}' + P + ' .ch[aria-pressed="true"]{background:var(--acc);color:var(--acc-ink);border-color:var(--acc)}' + P + ' .pbr{display:block;width:100%;background:var(--card);color:var(--acc);border:1.5px solid var(--acc);border-radius:12px;padding:11px 14px;font-weight:700;min-height:46px;margin:8px 0;cursor:pointer}' +
      P + ' .foot{flex:0 0 auto;background:var(--bg);padding:8px 12px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}' + P + ' .foot .btn{max-width:720px;margin:0 auto}' + P + ' .foot p{margin:6px auto 0;max-width:720px;text-align:center;font-size:12.5px;color:var(--ink2)}' +
      P + ' .s{font-size:13px;color:var(--ink2)}' + P + ' .nt{font-size:14.5px;margin:6px 0}' + P + ' .ok{color:var(--ok)}' + P + ' .no{color:var(--warn)}' +
      P + ' table{width:100%;border-collapse:collapse;font-size:14.5px}' + P + ' td{padding:8px 2px;border-top:1px solid var(--line);vertical-align:top}' + P + ' tr:first-child td{border-top:0}' + P + ' td.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      P + ' details{border:1px solid var(--line);border-radius:12px;margin:8px 0;padding:2px 12px;background:var(--card)}' + P + ' summary{cursor:pointer;font-weight:700;min-height:44px;line-height:44px}' + P + ' ul{margin:2px 0 8px;padding-left:18px;font-size:14.5px}' + P + ' li{margin:3px 0}' +
      P + ' .bar{display:grid;grid-template-columns:76px 1fr auto;gap:8px;align-items:center;margin:6px 0;font-size:14px}' + P + ' .bar i{display:block;height:14px;border-radius:7px;background:var(--acc);min-width:2px}' + P + ' .bar i.b2{background:var(--ink2);opacity:.45}' + P + ' .bar b{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      P + ' .gauge{position:relative;height:22px;border-radius:11px;background:var(--line);margin:24px 0 8px}' + P + ' .gauge span{position:absolute;top:0;bottom:0}' + P + ' .gauge span:first-child{border-radius:11px 0 0 11px}' +
      P + ' .hz{background:repeating-linear-gradient(45deg,var(--over) 0 3px,transparent 3px 7px)}' + P + ' .mk{position:absolute;top:-5px;bottom:-5px;border-left:2px dashed var(--ink)}' + P + ' .mk em{position:absolute;bottom:100%;left:0;transform:translateX(-50%);font-style:normal;font-size:12px;font-weight:700;white-space:nowrap;color:var(--ink)}' + P + ' .mk.rt em{transform:translateX(-100%);padding-right:4px}' + P + ' .rng{width:100%;height:36px;accent-color:var(--acc);margin:2px 0}' + P + ' .rl{position:relative;height:16px;font-size:11.5px;color:var(--ink2)}' + P + ' .rl span{position:absolute;transform:translateX(-50%);white-space:nowrap}' + P + ' .gauge.stk{margin:10px 0 6px}' +
      P + ' .big{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}' + P + ' .big div{background:var(--acc-soft);border-radius:10px;padding:7px 8px;min-width:0}' + P + ' .big span{display:block;font-size:12px;color:var(--ink2)}' + P + ' .big b{font-size:16px;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      P + ' table.sc td{padding:6px 3px;font-size:13.5px}' + P + ' td.hi{background:var(--acc-soft);border-radius:8px}' + P + ' td.rh{padding-top:10px}' + P + ' table.cmp td{vertical-align:top;font-size:13px;width:33%}' + P + ' table.cmp td.rh{width:auto}' + P + ' .bar i.b3{background:var(--warn)}' +
      P + ' .lg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:13.5px;margin:4px 0 6px}' + P + ' .lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-1px}' + P + ' .lg i.ds{background:none;border-top:2.5px dashed var(--acc);height:0;vertical-align:3px;border-radius:0}' +
      P + ' svg.pch{display:block;width:100%;height:auto;cursor:pointer;touch-action:manipulation}' + P + ' .pinfo{background:var(--acc-soft);border-radius:10px;padding:8px 10px;min-height:44px}' + P + ' details>h4{margin-top:6px}';
    document.head.appendChild(s); }

  function inp(k, lab, o) { o = o || {}; var val = V[k] == null ? '' : V[k], w = '<div class="fld' + (o.w ? '" style="grid-column:1/-1' : '') + '">';
    if (o.chk) return '<label class="chk"' + (o.w ? ' style="grid-column:1/-1"' : '') + '><input type="checkbox" data-k="' + k + '"' + (+val ? ' checked' : '') + '>' + lab + '</label>';
    if (o.sel) return w + '<label>' + lab + '</label><select data-k="' + k + '">' + o.sel.map(function (q) { return '<option value="' + q[0] + '"' + (String(val) === q[0] ? ' selected' : '') + '>' + esc(q[1]) + '</option>'; }).join('') + '</select>' + (o.hint ? '<div class="hint">' + o.hint + '</div>' : '') + '</div>';
    var unit = o.unit != null ? o.unit : o.man ? '만 원' : '';
    return w + '<label>' + lab + (o.man ? '<span class="man" data-man="' + k + '">' + (val !== '' && +val ? '= ' + man(+val) : '') + '</span>' : '') + '</label><div class="inp"><input type="text" inputmode="' + (o.im || 'decimal') + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + ' data-k="' + k + '" value="' + esc(val) + '">' + (unit ? '<span>' + unit + '</span>' : '') + '</div>' + (o.hint ? '<div class="hint" ' + (o.hid ? 'id="' + o.hid + '"' : '') + '>' + o.hint + '</div>' : '') + '</div>'; }

  function forms() {
    return ['',
      '<div class="card"><h4>나</h4><div class="g">' + inp('birth', '생년월일', { im: 'numeric', ph: '예 19910601', max: 10, hint: '—', hid: 'm2dPenAge' }) + '</div></div>' +
      '<div class="card"><h4>소득</h4><div class="g">' + inp('mpay', '월급(대략)', { man: 1, hint: '넣으면 총급여 = 월급 × 12' }) + inp('pay', '총급여(연봉 · 비과세 뺀 것)', { man: 1 }) +
        inp('tax', '작년 결정세액(소득세)', { man: 1, hint: '원천징수영수증 「결정세액」 · 비우면 모름' }) + inp('lastPen', '작년에 받은 연금계좌 세액공제', { man: 1, hint: '없으면 0' }) +
        inp('onlyWage', '근로소득만 있음(월급쟁이)', { chk: 1, w: 1 }) + inp('gross', '종합소득금액(다른 소득도 있으면)', { man: 1, w: 1 }) + '</div></div>',
      '<div class="card"><h4>⚡ 한 해 얼마를, 어디에 — 움직이는 대로 계산</h4><div class="fld"><label>한 해 넣을 돈 합계<span class="man" data-man="aT">= ' + man(aTv()) + '</span></label><input type="range" class="rng" min="0" max="3000" step="10" data-k="aT" value="' + aTv() + '"><div class="rl">' + [[0, '0'], [600, '600'], [900, '900'], [1800, '1,800'], [3000, '3,000만']].map(function (q, i) { return '<span style="left:' + (q[0] / 30) + '%' + (i === 0 ? ';transform:none' : i === 4 ? ';transform:translateX(-100%)' : '') + '">' + q[1] + '</span>'; }).join('') + '</div></div><div id="m2dPenAl"></div></div>' +
      '<div class="card"><h4>한 해에 넣을 돈</h4><div class="g">' + inp('ps', '연금저축', { man: 1, hint: '공제 한도 600' }) + inp('irp', 'IRP(개인형 퇴직연금)', { man: 1, hint: '연금저축과 합쳐 900' }) + inp('done', '올해 벌써 넣은 돈(둘 합계)', { man: 1, w: 1 }) + '</div></div>' +
      '<div class="card"><h4>더 넣어 보기</h4><div class="g">' + inp('xps', '연금저축 더(한 해)', { man: 1 }) + inp('xirp', 'IRP 더(한 해)', { man: 1 }) + '</div><div class="hint">「결과」 탭에 지금 계획과 나란히 5년마다 비교가 나옵니다</div></div>' +
      '<div class="card"><h4>ISA 만기 돈을 연금계좌로(올해)</h4><div class="g">' + inp('isa', '옮길 돈', { man: 1 }) + inp('isaTo', '옮길 곳', { sel: [['irp', 'IRP'], ['ps', '연금저축']] }) + '</div></div>' +
      '<details><summary>📈 월급 오를 때마다 늘리기(선택)</summary><div class="g">' + inp('step', '월급이 오를 때마다 월 납입 늘리기 — 켜면 위 칸 대신 이 계획으로 셈', { chk: 1, w: 1 }) + inp('m0', '지금 월 납입', { man: 1 }) + inp('mInc', '오를 때마다 월 증액', { man: 1 }) +
        inp('svc', '지난번 오른 뒤 지난 해', { unit: '년' }) + inp('promo', '다음 오름까지 해(쉼표)', { im: 'text', unit: '', hint: '기본 3년마다 가정' }) + inp('job', '오르는 방식', { sel: [['gen', '일반(몇 년마다)'], ['police', '경찰 계급(근속승진 4·5·6.5·8년)']], w: 1 }) + '</div></details>',
      '',
      '<div class="card"><h4>같은 돈을 어디에 넣으면</h4><div class="g">' + inp('cA', '한 해 넣을 돈', { man: 1 }) + inp('cN', '몇 년', { unit: '년', im: 'numeric' }) + '</div><div class="hint">수익률은 「노후」 탭의 가정 수익률 · 공제율은 「나 · 소득」에서</div></div>',
      '<div class="card"><h4>노후 · 중도 해지 가정</h4><div class="g">' + inp('ret', '가정 연 수익률', { unit: '%' }) + inp('start', '연금 받기 시작 나이', { unit: '세', im: 'numeric', hint: '55 이상' }) + inp('yrs', '나눠 받는 해 수', { unit: '년', im: 'numeric' }) + inp('quit', '중도 해지 가정', { unit: '년 뒤', im: 'numeric' }) +
        inp('early', '55세 전에 꺼내 쓸 수도 있는 돈', { chk: 1, w: 1 }) + '</div></div>' +
      '<div class="card"><h4>정년 · 공적연금</h4><div class="g">' + inp('retAge', '정년(퇴직) 나이', { unit: '세', im: 'numeric' }) + inp('pubAge', '공적연금 받는 나이', { unit: '세', im: 'numeric', hint: '비우면 법대로' }) + inp('pub', '공적연금', { sel: [['nps', '국민연금'], ['gep10', '공무원연금 · 2010년 이후 임용'], ['gep96', '공무원연금 · 1996~2009년 임용'], ['gep95', '공무원연금 · 1995년 이전 임용'], ['none', '안 봄']], w: 1 }) + '</div></div>',
      ''];
  }


  function brHtml(R) { var b = R.br; if (!b) return ''; var h = '<h4>🌉 정년 → 공적연금 사이</h4>';
    if (b.pa == null) return h + '<div class="nt"><span class="no">⚠</span> 1995년 이전 임용자의 공무원연금 받는 나이는 이 계산기에 규칙이 없음(미확인) — 「노후」 탭의 「공적연금 받는 나이」에 직접 넣어 주세요</div>';
    h += '<table><tr><td>정년(퇴직) 나이</td><td class="r">' + b.ra + '세</td></tr><tr><td>공적연금 받는 나이<br><span class="s">' + esc(b.why) + '</span></td><td class="r">' + b.pa + '세</td></tr><tr><td><b>월급 · 공적연금 둘 다 없는 해</b></td><td class="r"><b>' + (b.gap ? b.gap + '년' : '없음') + '</b></td></tr></table>';
    if (!b.gap) return h;
    h += '<div class="nt"><span class="' + (b.cov >= b.rem ? 'ok">✅' : 'no">⚠') + '</span> 지금 계획(' + R.st + '세부터 ' + R.yrs + '년 받기)이 ' + (b.past ? '남은 공백 ' + b.rem : '공백 ' + b.gap) + '년 중 ' + b.cov + '년을 메움' + (b.past ? ' (이미 지난 해는 셈하지 않음)' : '') + '</div>';
    var a = b.alt; if (a) h += '<table><tr><td>공백에만 몰아 받으면 — ' + a.st + '세부터 ' + a.yrs + '년</td><td class="r"><b>해마다 ' + man(a.P) + '</b><br><span class="s">달 ' + man(a.P / 12) + '</span></td></tr><tr><td>받는 동안 세금 합계(어림)</td><td class="r">' + man(a.ptot) + '</td></tr></table>' +
      (a.ny5 ? '<div class="nt"><span class="no">⚠</span> 지금 계좌를 열면 ' + a.st + '세에는 가입 5년이 안 됨 — 그때 받으면 연금수령이 아님(위 세금 합계는 연금수령으로 셈 · 실제는 16.5% 로 더 큼)</div>' : '') +
      (a.ovY ? '<div class="nt"><span class="no">⚠</span> 짧게 몰아 받으면 ' + a.ovY + '개 해에 연금수령한도를 넘어 ' + man(a.ovSum) + '이 16.5% — 한도의 연차는 55세 · 가입 5년이 되는 해부터 쌓이므로(시행령 §40의2④) 계좌를 일찍 열수록 넉넉함</div>' : '<div class="nt"><span class="ok">✅</span> 공백에 몰아 받아도 해마다 연금수령한도 안</div>') +
      (a.imax > 1500 ? '<div class="nt"><span class="no">⚠</span> 세금 붙는 연금 소득이 연 1,500만 넘는 해가 있음(많은 해 ' + man(a.imax) + ') — 그 해는 종합과세 또는 16.5% 분리과세 중 고름(공적연금은 이 1,500만에 안 셈)</div>' : '') +
      (b.ra < 55 ? '<div class="nt"><span class="no">⚠</span> 55세 전(' + b.ra + '~54세)은 연금으로 받을 수 없음</div>' : '') +
      '<button class="pbr" data-st="' + a.st + '" data-yrs="' + a.yrs + '">이 계획으로 바꾸기 — ' + a.st + '세부터 ' + a.yrs + '년</button>';
    return h + '<div class="nt">공백 뒤에도 받으려면 나눠 받는 해를 늘리면 됨(해마다 금액은 줄어듦) · ' + (b.gov ? '공무원연금도 앞당겨 받는 조기퇴직연금이 있음 — 1년 앞당길 때마다 5%씩 줄어듦(최대 5년 · 75% · 공무원연금법 §43②)' : '국민연금도 앞당겨 받는 조기노령연금이 있음(줄어든 금액 · 국민연금법 §61② · 줄어드는 비율은 이 계산기에 안 넣음)') + '</div>'; }

  function cmpHtml(R) { if (!R.pre) return ''; var Q = R.plus, two = !!Q;
    function cell(a, b) { return '<td class="r">' + a + '</td>' + (two ? '<td class="r">' + b + '</td>' : ''); }
    function c3(p) { return man(p[2]) + '<br>' + man(p[3]) + '<br><b>' + man(p[4]) + '</b>'; }
    var h = '<h4>📊 5년마다 — ' + (two ? '지금 계획 vs 한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면' : '지금 계획') + '</h4>' + (two ? '' : '<div class="s">「넣을 돈」 탭의 「더 넣어 보기」에 금액을 넣으면 나란히 비교합니다</div>') +
      '<table><tr><td><b>넣는 동안</b> ' + R.ny + '년</td>' + cell('<span class="s">지금</span>', '<span class="s">더 넣으면</span>') + '</tr>';
    R.pre.forEach(function (p, i) { var q = two && Q.pre[i]; h += '<tr><td>' + p[0] + '~' + p[1] + '세<br><span class="s">넣음 · 돌려받는 공제 · 쌓인 돈</span></td>' + cell(c3(p), q ? c3(q) : '') + '</tr>'; });
    h += '<tr><td><b>받는 동안</b> ' + R.st + '세부터 ' + R.yrs + '년</td>' + cell('', '') + '</tr>';
    R.post.forEach(function (p, i) { var q = two && Q.post[i]; h += '<tr><td>' + p[0] + '~' + p[1] + '세<br><span class="s">받음 · 세금</span></td>' + cell(man(p[2]) + '<br>−' + man(p[3]), q ? man(q[2]) + '<br>−' + man(q[3]) : '') + '</tr>'; });
    h += '<tr><td><b>합계</b><br><span class="s">넣음 · 돌려받는 공제 · 받음 · 세금</span></td>' + cell(man(R.paid) + '<br>' + man(R.backTot) + '<br>' + man(R.pyTot) + '<br>−' + man(R.ptot), two ? man(Q.paid) + '<br>' + man(Q.backTot) + '<br>' + man(Q.pyTot) + '<br>−' + man(Q.ptot) : '') + '</tr></table>';
    if (two) { h += '<div class="nt">한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면 — 넣는 돈 +' + man(Q.paid - R.paid) + ' · 돌려받는 공제 <b>+' + man(Q.backTot - R.backTot) + '</b> · 받는 돈 +' + man(Q.pyTot - R.pyTot) + ' · 연금 세금 +' + man(Q.ptot - R.ptot) + '</div>';
      if (Q.cr - R.cr < 0.5) h += '<div class="nt"><span class="no">⚠</span> 더 넣은 돈이 공제 한도(연금저축 600 · 합쳐서 900) 밖이라 공제는 늘지 않음 — 쌓이는 돈만 늚</div>';
      else if (Q.lost > R.lost + 0.5) h += '<div class="nt"><span class="no">⚠</span> 낼 세금(결정세액)보다 공제가 커져 더 넣은 몫 일부는 못 돌려받음</div>'; }
    return h + '<div class="s">월급 · 공제율 · 낼 세금은 지금 그대로 · 가정 수익률 ' + n(V.ret, 3) + '% · 세전 어림 · 받기 시작하면 그 계좌에는 더 못 넣음(그래서 넣는 동안 = 받기 시작 나이까지)</div>'; }

  /* 🧺 세 계좌 — 같은 돈(한 해 A · N년 · 가정 수익률)을 연금저축 · IRP · ISA · 일반 계좌에 넣었을 때
     일반 = 이자·배당 14% + 지방세(소득세법 §129①1라·2나 · 연 2천 넘으면 종합과세 §14) · ISA = 조세특례제한법 §91의18(비과세 200 · 서민형 400(총급여 5천 이하 등) · 넘는 몫 9% + 지방세 · 3년 · 연 2천 · 총 1억 · 손익 합쳐 셈)
     연금저축 · IRP = 소득세법 §59의3(600 · 900) · 연금외수령 16.5%(§129①6나) · 연금수령 70세 전 5.5% · 수익은 모두 세금 붙는 이자·배당으로 봄(상품마다 다름) */
  function trio(v, R) { var A = v.cA === '' || v.cA == null || !isFinite(+v.cA) ? 600 : Math.max(0, +v.cA), N = v.cN === '' || v.cN == null || !isFinite(+v.cN) ? 5 : Math.max(1, Math.min(40, Math.round(+v.cN))), r = Math.max(-0.5, n(v.ret, 3) / 100), rate = R.rate, room = R.room;
    var F = 0; for (var i = 0; i < N; i++) F += A * Math.pow(1 + r, N - 1 - i); var P = A * N, G = Math.max(0, F - P);
    var only = !!+v.onlyWage, pay = v.pay === '' ? NaN : +v.pay, gross = v.gross === '' ? NaN : +v.gross, low = only ? isFinite(pay) && pay <= 5000 : isFinite(gross) && gross <= 3800;
    function pen(cap) { var base = Math.min(A, cap), c = base * rate / 100, k = 1; if (room != null && c > room) { k = c > 0 ? room / c : 0; c = room; } var cr = base * k * N, back = c * 1.1 * N;
      var tx = Math.max(0, F - (P - Math.min(cr, P))); return { back: back, F: F, tq: tx * 0.165, tp: tx * 0.055, cr: cr }; }
    var o = { A: A, N: N, F: F, P: P, G: G, low: low, rate: rate };
    o.gen = { back: 0, tq: G * 0.154 }; var free = low ? 400 : 200; o.free = free;
    o.isa = { back: 0, tq: N >= 3 ? Math.max(0, G - free) * 0.099 : G * 0.154 }; var ix = Math.min((F - o.isa.tq) * 0.1, 300) * rate / 100; if (room != null) ix = Math.min(ix, room); o.isa.x = N >= 3 ? ix * 1.1 : 0;
    o.ps = pen(600); o.irp = pen(900);
    ['gen', 'isa', 'ps', 'irp'].forEach(function (k) { o[k].net = F - o[k].tq + o[k].back; if (o[k].tp != null) o[k].netP = F - o[k].tp + o[k].back; });
    return o; }
  var TRIO = [
    ['ps', '🟢 연금저축', ['넣은 돈의 13.2~16.5%를 연말정산에서 돌려받음(한 해 600까지)', '언제든 뺄 수 있음 — 대신 공제받은 돈 · 수익에 16.5%', '담을 수 있는 것 제한 없음(IRP 위험자산 70% 같은 한도 없음)', '55세 이후 연금으로 받으면 3.3~5.5%'], '언제든(16.5%)'],
    ['irp', '🔵 IRP', ['한 해 900까지 공제(연금저축과 합쳐서) — IRP 하나만으로도 900 · 연금저축 600을 채웠다면 300 더', '퇴직금을 받아 두는 계좌로도 씀', '중간에 빼기는 무주택 주택 구입 · 전세 · 6개월 이상 요양 같은 사유가 있어야 — 그래서 노후 돈이 지켜짐', '위험자산은 70%까지 · 주식은 펀드 · ETF 로'], '사유 있을 때만(없으면 해지)'],
    ['isa', '🟠 ISA', ['공제는 없음 — 대신 수익 200만(서민형 400만)까지 세금 없음', '넘는 수익은 9.9%로 끝(종합소득에 안 합침)', '이익과 손실을 합쳐서 셈', '3년 지나면 자유롭게 뺌 · 한 해 2천(못 쓴 한도는 다음 해로) · 총 1억', '만기 돈을 연금계좌로 옮기면 공제 한도 +10%(최대 300)'], '3년 뒤 자유'],
    ['gen', '⚪ 일반 계좌', ['언제든 · 제한 없음', '이자 · 배당 15.4% · 한 해 2천만 넘으면 종합과세'], '언제든']];
  function trioHtml(R) { var o = trio(V, R), mx = 0; TRIO.forEach(function (t) { mx = Math.max(mx, o[t[0]].net, o[t[0]].netP || 0); }); mx = mx || 1;
    function bar(lab, x, cls) { return '<div class="bar"><span>' + lab + '</span><i class="' + (cls || '') + '" style="width:' + Math.max(1, Math.round(x / mx * 100)) + '%"></i><b>' + man(x) + '</b></div>'; }
    var h = '<div class="card total"><p>한 해 ' + man(o.A) + ' × ' + o.N + '년 = ' + man(o.P) + ' 넣으면</p><strong>' + man(o.F) + '</strong><div class="t3"><div><span>쌓인 돈</span><b>세전 어림</b></div><div><span>수익</span><b>' + man(o.G) + '</b></div><div><span>공제율</span><b>' + (o.rate * 1.1).toFixed(1) + '%</b></div></div></div>' +
      '<div class="card"><h4>' + o.N + '년 뒤 손에 남는 돈</h4><div class="s">돌려받은 공제까지 더함 · 진한 막대 = ' + o.N + '년 뒤 다 뺌 · 옅은 막대 = 55세 넘어 연금으로 받음</div>';
    TRIO.forEach(function (t) { var a = o[t[0]]; h += bar(t[1].replace(/^\S+\s/, ''), a.net) + (a.netP != null ? bar('', a.netP, 'b2') : ''); });
    h += (o.N < 3 ? '<div class="nt"><span class="no">⚠</span> ISA 는 3년 전에 해지하면 비과세를 도로 냄 — 일반 계좌처럼 셈</div>' : '') + '</div>';
    TRIO.forEach(function (t) { var a = o[t[0]], k = t[0];
      h += '<div class="card"><h4>' + t[1] + '</h4><ul>' + t[2].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><table>' +
        (k === 'ps' || k === 'irp' ? '<tr><td>' + o.N + '년 동안 돌려받는 공제</td><td class="r"><b>+' + man(a.back) + '</b></td></tr>' : '') +
        '<tr><td>' + o.N + '년 뒤 다 빼면 세금' + (k === 'isa' ? '<br><span class="s">' + (o.N >= 3 ? '수익 ' + man(o.free) + '까지 없음(' + (o.low ? '서민형' : '일반형') + ') · 넘는 몫 9.9%' : '3년 전 해지 — 15.4%로 셈') + '</span>' : k === 'gen' ? '<br><span class="s">수익 × 15.4%</span>' : '<br><span class="s">공제받은 돈 + 수익 × 16.5%</span>') + '</td><td class="r">−' + man(a.tq) + '</td></tr>' +
        (a.tp != null ? '<tr><td>55세 넘어 연금으로 받으면 세금<br><span class="s">70세 전 5.5% · 가입 5년 지나서' + (o.N < 5 ? ' — ' + o.N + '년으로는 모자라 그때까지 두는 경우' : '') + '</span></td><td class="r">−' + man(a.tp) + '</td></tr>' : '') +
        (k === 'isa' && a.x ? '<tr><td>만기 돈을 연금계좌로 옮기면 공제 더<br><span class="s">옮긴 돈의 10%(최대 300) · 낼 세금 안에서</span></td><td class="r">+' + man(a.x) + '</td></tr>' : '') +
        '<tr><td><b>손에 남는 돈</b>(' + o.N + '년 뒤 다 뺌)</td><td class="r"><b>' + man(a.net) + '</b></td></tr><tr><td>뺄 수 있는 때</td><td class="r">' + t[3] + '</td></tr></table></div>'; });
    var w = []; if (o.A > 600) w.push('연금저축은 600 넘는 몫 공제 없음 — 위 연금저축 공제는 600까지만 셈'); if (o.A > 900) w.push('IRP 공제는 연금저축과 합쳐 900까지'); if (o.A > 1800) w.push('연금계좌는 한 해 1,800 넘게 못 넣음'); if (o.A > 2000) w.push('ISA 는 한 해 2,000 넘게 못 넣음(못 쓴 한도는 다음 해로)'); if (o.P > 10000) w.push('ISA 는 모두 합쳐 1억까지만 — 넘는 몫은 ISA 로 못 넣음(위 ISA 셈은 한도를 넘긴 그대로)'); if (o.N < 5) w.push('연금저축 · IRP 를 연금으로 받으려면 55세 이후 + 가입 5년 — 옅은 막대는 그때까지 두는 경우');
    if (w.length) h += '<div class="card">' + w.map(function (x) { return '<div class="nt"><span class="no">⚠</span> ' + x + '</div>'; }).join('') + '</div>';
    return h + '<div class="card tip"><div class="s">같은 돈을 한 계좌에만 넣었을 때의 비교 — 이미 다른 연금계좌에 넣는 돈이 있으면 공제 한도(600 · 900)를 같이 씀 · 수익은 모두 세금 붙는 이자 · 배당으로 봄(상품마다 다름) · 연금 세금은 지금 쌓인 돈 기준 어림 · 출처 소득세법 §59의3 · §129 · §14 · 조세특례제한법 §91의18 · <b>어느 상품을 권하는 것이 아님 — 판단은 본인</b></div></div>'; }

  /* 📊 그림 — 2026-12-05 소유자 「연금저축 · IRP 세액공제 시각적으로 시뮬레이션이 잘 안 된 듯」 · 표 대신 막대 · 선 그림이 먼저 */
  function bar2(lab, x, mx, cls) { return '<div class="bar"><span>' + lab + '</span><i class="' + (cls || '') + '" style="width:' + Math.max(1, Math.round(x / (mx || 1) * 100)) + '%"></i><b>' + man(x) + '</b></div>'; }
  /* 🎯 올해 공제 한도 막대 — 연금저축(600까지) · IRP 등 · 한도 밖 · 600 · 900(+ISA 전환) 눈금 · 낼 세금 자리 막대 */
  function gaugeHtml(R) { var a1 = Math.min(R.ps, 600), cr = R.cr, a2 = Math.max(0, cr - a1), ov = Math.max(0, R.over), L9 = 900 + R.isaX, S = Math.max(cr + ov, L9) * 1.1, p = function (v) { return (v / S * 100).toFixed(2) + '%'; };
    var left = Math.max(0, L9 - cr), more = left * R.rate / 100; if (R.room != null) more = Math.min(more, Math.max(0, R.room - R.use)); more *= 1.1;
    var h = '<h4>🎯 올해 공제 한도 — 얼마나 채웠나</h4><div class="gauge"><span style="left:0;width:' + p(a1) + ';background:var(--acc)"></span><span style="left:' + p(a1) + ';width:' + p(a2) + ';background:var(--acc);opacity:.5"></span>' + (ov > 0 ? '<span class="hz" style="left:' + p(cr) + ';width:' + p(ov) + '"></span>' : '') +
      '<b class="mk" style="left:' + p(600) + '"><em>600</em></b><b class="mk' + (L9 / S > 0.75 ? ' rt' : '') + '" style="left:' + p(L9) + '"><em>' + Math.round(L9).toLocaleString() + '</em></b></div>' +
      '<div class="lg"><span><i style="background:var(--acc)"></i>연금저축 ' + man(a1) + '</span><span><i style="background:var(--acc);opacity:.5"></i>IRP' + (R.isa ? ' · ISA 전환' : '') + ' ' + man(a2) + '</span>' + (ov > 0 ? '<span><i class="hz"></i>공제 밖 ' + man(ov) + '</span>' : '') + '</div>' +
      '<div class="nt">' + (left > 0.5 ? '한도까지 <b>' + man(left) + '</b> 더 넣을 수 있음 → 돌려받는 돈 <b>+' + man(more) + '</b>' + (R.room != null && more < left * R.rate / 100 * 1.1 - 0.5 ? ' (낼 세금 자리에 걸려 이만큼만)' : '') : '<span class="ok">✅</span> 공제 한도를 다 채움') + '</div>';
    if (R.room != null) { var S2 = Math.max(R.credit, R.room) * 1.1 || 1, q = function (v) { return (v / S2 * 100).toFixed(2) + '%'; };
      h += '<h5>낼 세금 자리 안에서 다 돌려받나</h5><div class="gauge"><span style="left:0;width:' + q(R.use) + ';background:var(--ok)"></span>' + (R.lost > 0 ? '<span class="hz" style="left:' + q(R.use) + ';width:' + q(R.lost) + '"></span>' : '') + '<b class="mk' + (R.room / S2 > 0.75 ? ' rt' : '') + '" style="left:' + q(R.room) + '"><em>낼 세금 ' + man(R.room) + '</em></b></div>' +
        '<div class="lg"><span><i style="background:var(--ok)"></i>공제로 빠지는 소득세 ' + man(R.use) + '</span>' + (R.lost > 0 ? '<span><i class="hz"></i>못 돌려받음 ' + man(R.lost) + '</span>' : '') + '</div>'; }
    else h += '<div class="s">작년 결정세액을 넣으면 낼 세금 안에서 다 돌려받는지도 막대로 봅니다</div>';
    return h; }
  /* 📈 나이별 그림 — 쌓인 돈(면) · 더 넣으면(점선) · 돌려받은 공제 누계(초록) · 정년~공적연금 공백(띠) · 받기 시작(세로 점선) · 누르면 그 나이 값 */
  var LR = null, CW = 340, CL = 44, CR9 = 10;
  function chartHtml(R) { if (!R.BAL || R.BAL.length < 2) return ''; LR = R;
    var Q = R.plus, A = R.BAL, N = A.length, H = 210, T = 14, BT = 24, a0 = R.age0, mx = Math.max.apply(null, A.concat(R.CB, Q ? Q.BAL.concat(Q.CB) : [])) || 1;
    var X = function (i) { return (CL + (CW - CL - CR9) * i / (N - 1)).toFixed(1); }, Y = function (v) { return (T + (H - T - BT) * (1 - v / mx)).toFixed(1); };
    var pl = function (S) { return S.map(function (v, i) { return (i ? 'L' : 'M') + X(i) + ',' + Y(v); }).join(''); };
    var s = '<svg class="pch" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="나이별 쌓인 돈과 돌려받은 공제">', b = R.br;
    if (b && b.gap && b.pa != null) { var g0 = Math.max(0, b.ra - a0), g1 = Math.min(N - 1, b.pa - a0); if (g1 > g0) s += '<rect x="' + X(g0) + '" y="' + T + '" width="' + (X(g1) - X(g0)).toFixed(1) + '" height="' + (H - T - BT) + '" fill="var(--warn)" opacity=".14"/><text x="' + ((+X(g0) + +X(g1)) / 2).toFixed(1) + '" y="' + (T + 11) + '" text-anchor="middle" font-size="10" fill="var(--warn)">월급·공적연금 공백</text>'; }
    [0, 0.5, 1].forEach(function (f) { var yv = Y(mx * f); s += '<line x1="' + CL + '" x2="' + (CW - CR9) + '" y1="' + yv + '" y2="' + yv + '" stroke="var(--line)"/><text x="' + (CL - 4) + '" y="' + (+yv + 3.5) + '" text-anchor="end" font-size="10" fill="var(--ink2)">' + man(mx * f) + '</text>'; });
    for (var ag = Math.ceil(a0 / 10) * 10; ag <= a0 + N - 1; ag += 10) s += '<text x="' + X(ag - a0) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--ink2)">' + ag + '세</text>';
    var si = R.st - a0; if (si > 0 && si < N - 1) s += '<line x1="' + X(si) + '" x2="' + X(si) + '" y1="' + T + '" y2="' + (H - BT) + '" stroke="var(--ink2)" stroke-dasharray="3 3"/><text x="' + (+X(si) + 3) + '" y="' + (H - BT - 4) + '" font-size="10" fill="var(--ink2)">' + R.st + '세 받기 시작</text>';
    s += '<path d="' + pl(A) + 'L' + X(N - 1) + ',' + Y(0) + 'L' + X(0) + ',' + Y(0) + 'Z" fill="var(--acc)" opacity=".2"/><path d="' + pl(A) + '" fill="none" stroke="var(--acc)" stroke-width="2.2"/>';
    if (Q) s += '<path d="' + pl(Q.BAL) + '" fill="none" stroke="var(--acc)" stroke-width="2" stroke-dasharray="6 4"/>';
    s += '<path d="' + pl(R.CB) + '" fill="none" stroke="var(--ok)" stroke-width="2.2"/>' + (Q ? '<path d="' + pl(Q.CB) + '" fill="none" stroke="var(--ok)" stroke-width="2" stroke-dasharray="6 4"/>' : '');
    s += '<line class="cur" x1="-9" x2="-9" y1="' + T + '" y2="' + (H - BT) + '" stroke="var(--ink)" stroke-width="1.2"/></svg>';
    return '<h4>📈 나이별 — 쌓이고, 돌려받고, 나눠 받는 모양</h4>' + s +
      '<div class="lg"><span><i style="background:var(--acc)"></i>쌓인 돈</span>' + (Q ? '<span><i class="ds"></i>한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면</span>' : '') + '<span><i style="background:var(--ok)"></i>돌려받은 공제 누계</span></div>' +
      '<div class="nt pinfo" id="m2dPenPi">👆 그림을 누르면 그 나이의 값</div>' +
      '<div class="s">가정 수익률 ' + n(V.ret, 3) + '% · 세전 어림 · 공제율 · 낼 세금은 지금 그대로 · ' + R.st + '세부터 ' + R.yrs + '년 나눠 받으며 줄어듦</div>'; }
  function pinfo(i) { var R = LR, el = $('m2dPenPi'); if (!R || !el) return; var N = R.BAL.length; i = Math.max(0, Math.min(N - 1, i)); var Q = R.plus, a = R.age0 + i;
    el.innerHTML = '<b>' + a + '세</b> ' + (a < R.st ? '(넣는 중)' : '(받는 중)') + ' — 쌓인 돈 <b>' + man(R.BAL[i]) + '</b> · 돌려받은 공제 누계 <b class="ok">' + man(R.CB[i]) + '</b>' + '<br><span class="s">넣은 원금 ' + man(R.CP[i]) + ' − 돌려받은 공제 = 실제 내 부담 <b>' + man(R.CP[i] - R.CB[i]) + '</b></span>' + (Q ? '<br><span class="s">더 넣으면 쌓인 돈 ' + man(Q.BAL[i]) + ' · 공제 누계 ' + man(Q.CB[i]) + '</span>' : '');
    var c = document.querySelector('#m2dPen svg.pch .cur'), x = (CL + (CW - CL - CR9) * i / (N - 1)).toFixed(1); if (c) { c.setAttribute('x1', x); c.setAttribute('x2', x); } }
  /* 💰 5년마다 돌려받는 공제 막대 */
  function refHtml(R) { if (!R.pre || !R.pre.length) return ''; var Q = R.plus, mx = 0; R.pre.forEach(function (p, i) { mx = Math.max(mx, p[3], Q && Q.pre[i] ? Q.pre[i][3] : 0); });
    var h = '<h4>💰 5년마다 돌려받는 공제</h4>' + (Q ? '<div class="s">진한 막대 = 지금 계획 · 옅은 막대 = 한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면</div>' : '');
    R.pre.forEach(function (p, i) { h += bar2(p[0] + '~' + p[1] + '세', p[3], mx) + (Q && Q.pre[i] ? bar2('', Q.pre[i][3], mx, 'b2') : ''); });
    return h + '<div class="nt">' + R.ny + '년 합계 <b>' + man(R.backTot) + '</b>' + (Q ? ' → 더 넣으면 <b>' + man(Q.backTot) + '</b> (<span class="ok">+' + man(Q.backTot - R.backTot) + '</span>)' : '') + '</div>'; }

  /* ⚡ 나누는 차례 — 2026-12-05 소유자 「납입금액을 바꿀 때마다 즉시 계산 · 최소기간 최대기간으로 최대수익 몇 평균치 · 어디다 넣을지 어디가 더 효과적일지 추천 시뮬」
     차례는 세금 계산으로만 정한다(상품 권유 아님): ① 연금저축 600(공제) ② IRP 300(합쳐 900) — 단 낼 세금 안에서 공제가 되는 만큼만 ③ 남는 돈은 ISA(한 해 2천 · 총 1억 · 수익 200(서민형 400) 비과세 · 넘는 몫 9.9%) ④ 그 밖은 일반 계좌(수익 15.4%)
     연금계좌는 받을 때 70세 전 5.5%(공제받은 원금 + 수익)로 셈 · 55세 이후 · 가입 5년 · 수익률은 가정(실제 아님) · 같은 계산 trio() 와 같은 세율 */
  function aTv() { var x = V.aT; x = x === '' || x == null || !isFinite(+x) ? n(V.ps, 0) + n(V.irp, 0) : +x; return Math.max(0, Math.min(3000, x)); }
  function alloc(R, T) { var rate = R.rate / 100, use = R.room == null ? Infinity : R.room / rate, ps = Math.min(T, 600), irp = Math.min(T - ps, 300), cut = Math.max(0, ps + irp - use), mv = Math.min(cut, irp);
    irp -= mv; ps -= cut - mv; if (cut > 0) { ps = Math.floor(ps + 1e-9); irp = Math.floor(irp + 1e-9); } return { T: T, ps: ps, irp: irp, rest: T - ps - irp, cut: cut, use: use, back: (ps + irp) * rate * 1.1 }; }
  function lowOf() { var only = !!+V.onlyWage, pay = V.pay === '' ? NaN : +V.pay, gross = V.gross === '' ? NaN : +V.gross; return only ? isFinite(pay) && pay <= 5000 : isFinite(gross) && gross <= 3800; }
  /* 연금계좌는 55세 넘어 · 가입 5년 지나 연금으로 받는다고 보고 5.5%(70세 전 · 한 세율로 단순화 — 1,500만 넘는 해 · 70세 넘는 해 · 금융소득 2천만 넘는 종합과세는 안 셈) */
  function outc(al, N, r) { var k = 0; for (var i = 0; i < N; i++) k += Math.pow(1 + r, N - 1 - i); var pen = al.ps + al.irp, isaY = Math.min(al.rest, 2000, 10000 / N), genY = al.rest - isaY, free = lowOf() ? 400 : 200;
    var Fp = pen * k, Fi = isaY * k, Fg = genY * k, Gi = Fi - isaY * N, Gg = Fg - genY * N, tp = Fp * 0.055, ti = N >= 3 ? Math.max(0, Gi - free) * 0.099 : Math.max(0, Gi) * 0.154, tg = Math.max(0, Gg) * 0.154;
    var F = Fp + Fi + Fg, back = al.back * N, net = F - tp - ti - tg + back, Fb = al.T * k, nb = Fb - Math.max(0, Fb - al.T * N) * 0.154;
    return { F: F, put: al.T * N, net: net, eff: net - nb, back: back, isaY: isaY, genY: genY, k: k }; }
  /* 100만씩 한 해에 넣을 때 계좌마다 N년 뒤 세금 효과(일반 계좌보다 얼마나 더 남나) · 공제는 낼 세금 안에서만 · 손해면 음수 그대로 */
  function per100(R, N, r) { var k = 0; for (var i = 0; i < N; i++) k += Math.pow(1 + r, N - 1 - i); var F = 100 * k, G = F - 100 * N, gen = Math.max(0, G) * 0.154, c = 100 * R.rate / 100;
    if (R.room != null) c = Math.min(c, Math.max(0, R.room)); var pen = c * 1.1 * N - F * 0.055 + gen, isa = gen - (N >= 3 ? Math.max(0, G - (lowOf() ? 400 : 200)) * 0.099 : gen); return { ps: pen, irp: pen, isa: isa, gen: 0 }; }
  function pct(x) { return (Math.round(x * 1000) / 10) + '%'; }
  var AC = [['ps', '연금저축', 'var(--acc)', ''], ['irp', 'IRP', 'var(--acc)', 'opacity:.5'], ['isa', 'ISA', 'var(--warn)', ''], ['gen', '일반 계좌', 'var(--ink2)', 'opacity:.45']];
  function alHtml(R) { var T = aTv(), al = alloc(R, T), r = Math.max(-0.5, n(V.ret, 3) / 100), ny = R.ny != null && R.ny >= 1 ? R.ny : null, Nx = ny == null ? 20 : Math.max(5, ny), Nm = 5, o = outc(al, Nx, r), S = Math.max(T, 1);
    var part = { ps: al.ps, irp: al.irp, isa: o.isaY, gen: o.genY }, h = '';
    h += '<div class="gauge stk">' + (function () { var x = 0, q = ''; AC.forEach(function (c) { var w = part[c[0]]; if (w > 0) q += '<span style="left:' + (x / S * 100).toFixed(2) + '%;width:' + (w / S * 100).toFixed(2) + '%;background:' + c[2] + ';' + c[3] + '"></span>'; x += w; }); return q; })() + '</div>';
    h += '<div class="lg">' + AC.map(function (c) { return part[c[0]] > 0 ? '<span><i style="background:' + c[2] + ';' + c[3] + '"></i>' + c[1] + ' ' + man(part[c[0]]) + '</span>' : ''; }).join('') + '</div>';
    h += '<div class="big"><div><span>이 금액이면 올해 돌려받는 돈</span><b>' + man(al.back) + '</b></div><div><span>' + Nx + '년 뒤 쌓인 돈(가정 ' + pct(r) + ')</span><b>' + man(o.F) + '</b></div><div><span>일반 계좌보다 더 남음</span><b class="ok">+' + man(o.eff) + '</b></div></div>';
    var st = [], rt = (R.rate * 1.1).toFixed(1), NO = ['①', '②', '③', '④'], no = function () { return NO[st.filter(function (x) { return x.charAt(0) !== '⚠'; }).length]; };
    if (al.ps > 0) st.push(no() + ' <b>연금저축 ' + man(al.ps) + '</b> — 넣은 돈의 ' + rt + '%를 돌려받음(한 해 600까지)' + (+V.early ? ' · 55세 전에 쓸 수도 있으면 IRP 보다 빼기 쉬움' : ''));
    if (al.irp > 0) st.push(no() + ' <b>IRP ' + man(al.irp) + '</b> — 연금저축과 합쳐 900까지 같은 ' + rt + '% · 중간에 빼기는 사유가 있어야');
    if (al.cut > 0.5) st.push(R.room > 0 ? '⚠ 낼 세금 ' + man(R.room) + ' 안에서는 연금계좌 ' + man(al.ps + al.irp) + '까지만 공제가 됨 — 그 위 ' + man(T - al.ps - al.irp - Math.max(0, T - 900)) + '은 공제 없이 묶이므로 ISA 쪽으로 돌림' : '⚠ 낼 세금이 0 이라 연금계좌 공제가 없음 — 공제 없이 55세까지 묶이므로 ISA 쪽으로 돌림');
    if (o.isaY > 0) st.push(no() + ' <b>ISA ' + man(o.isaY) + '</b> — 공제는 없고 수익 ' + (lowOf() ? '400' : '200') + '만까지 세금 없음 · 넘는 몫 9.9% · 3년 뒤 자유롭게 뺌' + (o.isaY < Math.min(al.rest, 2000) - 0.5 ? ' · 계좌 하나로 ' + Nx + '년 넣는 셈이면 총 1억 한도라 한 해 ' + man(o.isaY) + '까지(만기 뒤 새로 여는 경우는 안 셈)' : ''));
    if (o.genY > 0.5) st.push(no() + ' <b>일반 계좌 ' + man(o.genY) + '</b> — ISA 한도(한 해 2천 · 총 1억) 밖 · 수익 15.4%');
    if (ny != null && ny < 5) st.push('⚠ 받기 시작(' + R.st + '세)까지 ' + ny + '년 — 가입 5년이 안 돼 그때 받으면 연금이 아님(16.5%) · 아래는 5년이 될 때까지 두고 받는다고 보고 셈');
    if (!T) st.push('밀대를 움직이면 나누는 차례가 바로 나옵니다');
    h += '<h5>나누는 차례 — 세금 계산으로</h5><div class="nt">' + st.join('<br>') + '</div>';
    if (R.step) h += '<div class="nt"><span class="no">⚠</span> 「월급 오를 때마다 늘리기」가 켜져 있으면 결과 탭은 그 계획으로 셈 — 이 칸은 밀대 금액으로 따로 셈</div>';
    h += '<button class="pbr" data-apply="1">이 나눔을 아래 칸(연금저축 ' + man(Math.floor(al.ps + 1e-9)) + ' · IRP ' + man(Math.floor(al.irp + 1e-9)) + ')에 넣기</button>';
    /* 기간 × 수익률 — 가정 ±3%p(가운데 = 가정 = 평균) */
    var lo = Math.max(-0.5, r - 0.03), rs = [[lo, '낮게 ' + pct(lo)], [r, '가정 ' + pct(r)], [r + 0.03, '높게 ' + pct(r + 0.03)]], why = ny != null ? (ny >= 5 ? '지금 ~ ' + R.st + '세 받기 시작' : '가입 5년까지') : R.age0 == null ? '생년월일을 넣으면 받기 시작 나이까지' : '받기 시작 나이를 지나 20년으로 봄';
    var Ns = Nm < Nx ? [[Nm, '최소 5년', '연금으로 받는 데 필요한 가입 기간(55세 넘어)'], [Nx, '최대 ' + Nx + '년', why]] : [[Nx, Nx + '년', why]];
    var best = 0.5, cells = Ns.map(function (q) { return rs.map(function (z) { var c = outc(al, q[0], z[0]); if (c.eff > best) best = c.eff; return c; }); });
    h += '<h5>📏 기간 × 수익률 — 낮게 · 가정 · 높게</h5><table class="sc"><tr>' + rs.map(function (z) { return '<td class="r s">' + z[1] + '</td>'; }).join('') + '</tr>';
    Ns.forEach(function (q, i) { h += '<tr><td colspan="3" class="rh"><b>' + q[1] + '</b> <span class="s">넣음 ' + man(al.T * q[0]) + (q[2] ? ' · ' + q[2] : '') + (al.rest > 0 ? ' · ISA 한 해 ' + man(cells[i][1].isaY) : '') + '</span></td></tr><tr>' + cells[i].map(function (c) { return '<td class="r' + (c.eff === best ? ' hi' : '') + '"><b>' + man(c.F) + '</b><br><span class="ok">+' + man(c.eff) + '</span><br><span class="s">연 +' + man(c.eff / q[0]) + '</span></td>'; }).join('') + '</tr>'; });
    h += '</table><div class="s">굵은 숫자 = 쌓인 돈 · 초록 = 같은 돈을 일반 계좌에만 넣은 것보다 더 남는 돈(공제 + 아낀 세금 − 연금 받을 때 세금) · 연 = 한 해 평균 · 칠한 칸 = 더 남는 돈이 가장 큰 곳 · 수익률은 가정이지 실제가 아님(상품마다 다름) · 「가정」 칸이 낮게 · 높게의 가운데(평균) · ISA 한 해 몫은 기간마다 다름(계좌 하나 총 1억) · 연금계좌는 55세 넘어 연금으로 받을 때 5.5% 한 세율로 셈(그때까지 더 불어난 몫 · 70세 넘는 해 · 연 1,500만 넘는 해는 안 셈)</div>';
    /* 어디가 더 효과적 — 100만씩 */
    var pc = per100(R, Nx, r), mx = Math.max(1, pc.ps, pc.isa);
    h += '<h5>🏁 한 해 100만씩 ' + Nx + '년 — 어디가 더 남나(일반 계좌보다)</h5>' + [['ps', '연금저축 · IRP'], ['isa', 'ISA'], ['gen', '일반 계좌']].map(function (c) { return bar2(c[1], pc[c[0]], mx, c[0] === 'isa' ? 'b3' : c[0] === 'gen' ? 'b2' : ''); }).join('') +
      (pc.ps < 0 ? '<div class="nt"><span class="no">⚠</span> 낼 세금이 적어 공제를 거의 못 받으면 연금계좌가 일반 계좌보다 덜 남음(받을 때 5.5%)</div>' : '') +
      '<div class="s">연금저축 · IRP 는 공제 한도(600 · 900) 안 · 낼 세금 안에서만 공제 · 55세 넘어 연금으로 받을 때 · ISA 는 한도(한 해 2천 · 총 1억) 안일 때 · <b>어느 상품을 권하는 것이 아님 — 판단은 본인</b></div>';
    return h; }

  /* 🎯 고르기 — 2026-12-05 소유자 「간결하게 선택 · 정년까지 넣을 수 있는 금액 · 경찰공제회와 많이 고르는 넷 중 하나를 수익률로 비교 · 은퇴 때 나에게 남는 돈 · 13.2% 가 해마다 더해지고 복리가 되는 구조」
     연금계좌: 해마다 넣은 돈(연금저축 + IRP 합 900 까지)의 공제율만큼 다음 해 돌려받아 다시 넣음 · 굴리는 동안 세금 0 · 받을 때 한 해 1,500만 이하로 나눠 5.5%(70세 전 세율 · 한 세율로 어림) · 마지막 해 돌려받는 돈은 현금
     일반 계좌: 같은 상품(국내 상장)을 팔 때 이익에 15.4% 한 번(배당마다 떼는 것은 안 셈 — 실제는 조금 더 적음)
     직장공제회: 소득세법 §63(초과반환금 − 40% − 납입연수 공제(30 · 150+50 · 400+80 · 1,200+120) → 연수로 나눠 §55① 기본세율 → 연수를 곱함) · 지방세 10% · 연 복리 가정
     공제회 이율은 앱이 모름 — 공제회 공지로 고르게 함(고른 값은 가정) · 상품 수익률도 가정 · 권유 아님 */
  var PIK = { tdf: 'TDF', sp: '미국 S&amp;P500', div: '미국 배당', nq: '나스닥100' };
  var BR55 = [[1400, 0.06, 0, 0], [5000, 0.15, 84, 1400], [8800, 0.24, 624, 5000], [15000, 0.35, 1536, 8800], [30000, 0.38, 3706, 15000], [50000, 0.40, 9406, 30000], [100000, 0.42, 17406, 50000], [Infinity, 0.45, 38406, 100000]];
  function tax55(x) { if (x <= 0) return 0; for (var i = 0; i < BR55.length; i++) if (x <= BR55[i][0]) return BR55[i][2] + (x - BR55[i][3]) * BR55[i][1]; return 0; }
  function ded63(N) { return N <= 5 ? 30 * N : N <= 10 ? 150 + 50 * (N - 5) : N <= 20 ? 400 + 80 * (N - 10) : 1200 + 120 * (N - 20); }
  function pkMf(r) { var f = 0; for (var j = 0; j < 12; j++) f += Math.pow(1 + r, j / 12); return f / 12; }
  function pkPen(A, Y, r, c, room) { var mf = pkMf(r); var B = 0, rf = 0, tf = 0, mine = 0;
    var r1 = null; for (var i = 0; i < Y; i++) { var D = A + rf, cr = Math.min(D, 900), crd = room == null ? cr : Math.min(cr, Math.max(0, room) / (c / 1.1)); tf += D - crd; rf = crd * c; if (r1 == null) r1 = rf; B = (B + D - A) * (1 + r) + A * mf; mine += A; }
    var tx = Math.max(0, B - tf) * 0.055; return { F: B, tx: tx, last: rf, r1: r1 || 0, net: B - tx + rf, mine: mine, yrs: Math.max(1, Math.ceil((B - tf) / 1500)) }; }
  function pkGen(A, Y, r) { var F = 0, mf = pkMf(r); for (var i = 0; i < Y; i++) F = F * (1 + r) + A * mf; var tx = Math.max(0, F - A * Y) * 0.154; return { F: F, tx: tx, net: F - tx }; }
  function pkKyo(A, Y, rk) { var F = 0, mf = pkMf(rk); for (var i = 0; i < Y; i++) F = F * (1 + rk) + A * mf; var E = Math.max(0, F - A * Y), tx = tax55(Math.max(0, E * 0.6 - ded63(Y)) / Y) * Y * 1.1; return { F: F, tx: tx, net: F - tx }; }
  function pkChips(k, L, cur) { return '<div class="chs">' + L.map(function (q) { return '<button class="ch" data-ch="' + k + ':' + q[0] + '"' + (String(cur) === String(q[0]) ? ' aria-pressed="true"' : '') + '>' + q[1] + '</button>'; }).join('') + '</div>'; }
  /* 🙆🙅 한 장 — 2026-12-05 소유자 「이걸 해야 할 이유 = 결과가 확 와닿게 · 나열 말고 · 한 달 얼마 넣으면 은퇴 때 얼마 · 공제회나 가장 좋다는 것과 해마다 · 한 장으로 한 사람과 안 한 사람의 차이」
     안 한 사람 = 같은 돈을 공제회 · 일반 계좌 중 더 많이 남는 쪽에 넣은 사람 · 해마다 값 = 그해에 끝낸다면 세금 뺀 뒤 남는 돈(같은 셈 pkPen · pkGen · pkKyo) */
  var PKS = null;
  function pkInfo(t) { var S = PKS, el = $('m2dPkI'); if (!S || !el) return; t = Math.max(1, Math.min(S.Y, t)); var d = S.P[t] - S.K[t];
    el.innerHTML = '<b>' + t + '년 뒤' + (S.a0 != null ? '(' + (S.a0 + t) + '세)' : '') + '</b> · 내 돈 ' + man(S.A * t) + ' → 한 사람 <b>' + man(S.P[t]) + '</b> · 안 한 사람 ' + man(S.K[t]) + ' · <b class="' + (d >= 0 ? 'ok' : 'no') + '">' + (d >= 0 ? '+' : '−') + man(Math.abs(d)) + '</b>'; }
  /* 🏆 결론 한 장 — 2026-12-07 소유자 「한 달 · 기간 · 수익률 · 공제회 이율 등 여러 상품을 15년 이상 장기 투자했을 때 세금과 복리 효과를 가장 잘 누릴 조건과 상품을 고를 수 있게 · 공부 앱이 아니니 간단히 · 여러 조건을 보여 주고 가장 좋은 결론을 전달 · 자세히는 단계별로」
     다섯 곳을 같은 돈 · 같은 기간으로 세금 뺀 뒤 남는 돈 순서로 — 순서는 셈한 그대로(고정 문구 없음)
     ISA: 조세특례제한법 §91의18(한 해 2천 · 총 1억 · 이익 200(서민형 400) 비과세 · 넘는 몫 9.9% · 3년) · 계좌 하나를 끝까지 든 셈 · 한도 밖 몫은 일반 계좌 · 만기 뒤 새로 여는 경우는 안 셈(원문 미확인)
     예금 · 적금: 이자가 붙을 때마다 15.4%(소득세법 §129 14% + 지방소득세)를 떼고 다시 굴림 = 연 이율 × 0.846 복리 · 이율은 고른 가정(은행 금리를 앱이 알지 못함) · 권유 아님 */
  var YS = [15, 20, 25, 30], RKN = { pen: '연금저축 · IRP', isa: 'ISA', kyo: '경찰공제회', gen: '일반 계좌', bank: '예금 · 적금' }, RKS = { pen: '연금 · IRP', isa: 'ISA', kyo: '공제회', gen: '일반 계좌', bank: '예금 · 적금' };
  function pkIsa(A, Y, r, free) { var a = Math.min(A, 2000, 10000 / Y), F = 0, mf = pkMf(r); for (var i = 0; i < Y; i++) F = F * (1 + r) + a * mf; var G = F - a * Y, tx = Y >= 3 ? Math.max(0, G - free) * 0.099 : Math.max(0, G) * 0.154, o = A - a > 0.005 ? pkGen(A - a, Y, r) : { F: 0, tx: 0, net: 0 }; return { F: F + o.F, tx: tx + o.tx, net: F - tx + o.net, a: a, over: Math.max(0, A - a) }; }
  function pkBank(A, Y, rb) { var rn = rb > 0 ? rb * (1 - 0.154) : rb, F = 0, G = 0, mf = pkMf(rn), mg = pkMf(rb); for (var i = 0; i < Y; i++) { F = F * (1 + rn) + A * mf; G = G * (1 + rb) + A * mg; } return { F: G, tx: G - F, net: F }; }
  function pkRank(A, Y, r, rk, rb, c, room, free) { var L = [['pen', pkPen(A, Y, r, c, room)], ['isa', pkIsa(A, Y, r, free)], ['kyo', pkKyo(A, Y, rk)], ['gen', pkGen(A, Y, r)], ['bank', pkBank(A, Y, rb)]]; L.sort(function (x, y) { return y[1].net - x[1].net; }); return L; }
  function rankOf(o) { o = o || {}; var A = n(o.M, 50) * 12, Y = n(o.Y, 25), r = n(o.r, 5) / 100, rk = n(o.rk, 5.3) / 100, rb = n(o.rb, 3) / 100, c = n(o.c, 13.2) / 100, room = o.room == null ? null : +o.room, free = n(o.free, 200), L = pkRank(A, Y, r, rk, rb, c, room, free), net = {}, win = {};
    L.forEach(function (q) { net[q[0]] = q[1].net; }); YS.forEach(function (y) { win[y] = pkRank(A, y, r, rk, rb, c, room, free)[0][0]; }); return { order: L.map(function (q) { return q[0]; }), net: net, win: win }; }
  function pickHtml(R) {
    var M = n(V.gM, 50), A = M * 12, rk = n(V.gK, 5.3) / 100, r = n(V.gR, 5) / 100, rb = n(V.gB, 3) / 100, free = lowOf() ? 400 : 200, cs = V.gC === '' || V.gC == null ? (R.rate === 15 ? 16.5 : 13.2) : n(V.gC, 13.2), c = cs / 100;
    var auto = R.age0 != null ? Math.round(n(V.retAge, 60)) - R.age0 : null, hasA = auto != null && auto >= 1, gy = YS.indexOf(+V.gY) >= 0 ? +V.gY : '', Y = gy === '' ? (hasA ? auto : 25) : gy, pk = PIK[V.gP] ? V.gP : 'sp', a0 = gy === '' ? (hasA ? R.age0 : null) : R.age0;
    var p = pkPen(A, Y, r, c, R.room), g = pkGen(A, Y, r), k = pkKyo(A, Y, rk), isa = pkIsa(A, Y, r, free), bk = pkBank(A, Y, rb), useK = k.net >= g.net, alt = useK ? k : g, altN = useK ? '경찰공제회 ' + pct(rk) : '일반 계좌 ' + PIK[pk];
    var P = [0], K = [0], O = [0]; for (var t = 1; t <= Y; t++) { P.push(pkPen(A, t, r, c, R.room).net); var kt = pkKyo(A, t, rk).net, gt = pkGen(A, t, r).net; K.push(useK ? kt : gt); O.push(useK ? gt : kt); }
    PKS = { P: P, K: K, Y: Y, A: A, a0: a0 };
    /* 순위 · 뒤집히는 선(이율이 정해진 곳 중 더 남는 쪽과 견줌) */
    var L = pkRank(A, Y, r, rk, rb, c, R.room, free), top = L[0], sec = L[1], mxN = Math.max(top[1].net, 1), fxK = k.net >= bk.net, fx = fxK ? k : bk, fxG = fxK ? '경찰공제회가' : '예금 · 적금이', fxB = fxK ? '경찰공제회보다' : '예금 · 적금보다';
    var lo = -0.2, hi = 0.4, beAll = pkPen(A, Y, lo, c, R.room).net >= fx.net; if (beAll || pkPen(A, Y, hi, c, R.room).net < fx.net) lo = hi = NaN; else for (var it = 0; it < 60; it++) { var md = (lo + hi) / 2; if (pkPen(A, Y, md, c, R.room).net >= fx.net) hi = md; else lo = md; }
    var gap = p.net - alt.net, c1 = p.r1, ce = c1 / A;
    var SUB = { pen: '55세부터 받음', isa: '3년 뒤 자유' + (isa.over > 0.005 ? ' · 한도 밖은 일반 계좌' : ''), kyo: '이율 ' + pct(rk) + ' · 퇴직 때', gen: '언제든', bank: '이율 ' + pct(rb) + ' 가정' };
    var rows = L.map(function (q, i) { return '<div class="rk' + (i ? '' : ' on') + '"><div class="rkh"><span><i>' + (i + 1) + '</i>' + RKN[q[0]] + ' <small>' + SUB[q[0]] + '</small></span><b>' + man(q[1].net) + '</b></div><div class="rb"><u style="width:' + Math.max(1, Math.round(q[1].net / mxN * 100)) + '%"></u></div></div>'; }).join('');
    var why = top[0] === 'pen' ? (c1 > 0.05 ? '왜? 해마다 넣은 돈의 <b>' + pct(ce) + '</b>(' + man(c1) + ')를 다음 해 돌려받아 다시 넣고 → 굴리는 동안 세금 0 → ' + Y + '년 복리' : '왜? 굴리는 동안 세금이 없고 받을 때 이익에 5.5%만') : (c1 > 0.05 ? '왜? 이 가정에서는 ' + RKN[top[0]] + ' 쪽이 세금을 빼고도 더 큼' : '<span class="no">⚠</span> 낼 세금이 없어 연금저축 · IRP 는 돌려받는 돈이 없음');
    var flip = beAll ? '수익률이 어떻든(연 −20%까지 봄) 연금저축 · IRP 가 ' + fxB + ' 더 남음' : isFinite(hi) ? '담은 상품이 ' + (hi >= 0 ? '<b>연 ' + pct(hi) + ' 넘게</b> 벌면' : '손해가 연 ' + pct(-hi) + '보다 작으면') + ' 연금저축 · IRP · 못 미치면 ' + fxG + ' 더 남음' : '연 40%를 벌어도 ' + fxG + ' 더 남음';
    /* ⏳ 기간별 — 열마다 1등 칠함 */
    var T = YS.map(function (y) { var o = {}, q = pkRank(A, y, r, rk, rb, c, R.room, free); q.forEach(function (x) { o[x[0]] = x[1].net; }); o._t = q[0][0]; o._gap = q[0][1].net - q[q.length - 1][1].net; return o; });
    var tbl = '<table class="sc pt"><tr><td></td>' + YS.map(function (y) { return '<td class="r s">' + (y === Y ? '<b>' + y + '년</b>' : y + '년') + '</td>'; }).join('') + '</tr>' + L.map(function (q) { return '<tr><td>' + RKS[q[0]] + '</td>' + T.map(function (o) { return '<td class="r' + (o._t === q[0] ? ' hi' : '') + '">' + (o._t === q[0] ? '<b>' + man(o[q[0]]) + '</b>' : man(o[q[0]])) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
    var h = '<div class="card win"><div class="s">한 달 <b>' + M + '만</b> · ' + Y + '년' + (a0 != null ? '(' + a0 + ' → ' + (a0 + Y) + '세)' : '') + ' · 내 돈 ' + man(A * Y) + ' · 세금 다 뺀 뒤</div>' +
      '<div class="w1"><span>가장 많이 남는 곳</span><em>' + RKN[top[0]] + '</em><b>' + man(top[1].net) + '</b></div>' +
      '<div class="df">2등 ' + RKN[sec[0]] + '보다 <b>+' + man(top[1].net - sec[1].net) + '</b></div>' + rows +
      '<div class="why">' + why + '</div><div class="s">⚖ 순위가 바뀌는 선 — ' + flip + '</div>' +
      (c1 > 0.05 && fxK && isFinite(hi) && hi < rk ? '<div class="easy"><b>쉽게</b> — 세액공제는 넣을 때 받는 보너스(넣은 돈의 ' + pct(ce) + ') · 대신 55세 넘어 꺼낼 때 5.5% · 그래서 보너스가 해 주는 일 = 상품이 공제회(' + pct(rk) + ')보다 <b>해마다 ' + (Math.round((rk - hi) * 1000) / 10) + '%p 덜 벌어도</b> 이기게 해 주는 것</div>' : '') +
      '<div class="easy"><b>같이 쓰는 법</b> — 보너스는 한 달 75만(한 해 900)까지만 붙음 → 75만까지는 연금저축 · IRP · 그 위 돈과 출렁이는 게 싫은 돈은 공제회 · 연금저축 안에서 상품을 갈아타도 그때 세금 0(IRP 는 주식형을 70%까지만)</div>' +
      (Y < 5 ? '<div class="nt"><span class="no">⚠</span> ' + Y + '년이면 가입 5년이 안 됨 — 연금으로 받으려면 5년이 지날 때까지 둬야 함(그 전에 빼면 16.5%)</div>' : '') +
      '<div class="s">수익률 · 이율은 고른 가정 · 계산 결과이지 권유가 아님 — <b>판단은 본인</b></div></div>';
    /* 조건 — 접지 않음 · 누르면 위 결론이 바로 바뀜 */
    h += '<div class="card cond"><h5>한 달에 넣을 돈</h5>' + pkChips('gM', [[10, '10만'], [25, '25만'], [50, '50만'], [75, '75만']], M) +
      '<h5>넣는 기간</h5>' + pkChips('gY', [['', hasA ? '정년까지 ' + auto + '년' : '정년까지']].concat(YS.map(function (y) { return [y, y + '년']; })), gy) +
      '<h5>수익률(가정) — ' + PIK[pk] + ' 같은 상품을 담았을 때</h5>' + pkChips('gR', [[3, '연 3%'], [5, '연 5%'], [7, '연 7%']], n(V.gR, 5)) +
      '<div class="s">누르면 위 결론이 바로 바뀜 · 돌려받는 돈은 한 달 75만(한 해 900)까지만 붙음' + (!hasA && gy === '' ? ' · 생년월일(「나 · 소득」)을 넣으면 정년까지 — 지금은 25년으로 셈' : '') + '</div></div>';
    h += '<div class="card"><h4>⏳ 오래 둘수록 — 기간별 남는 돈</h4>' + tbl + '<div class="s">칠한 칸 = 그 기간 1등 · 1등과 5등 차이 15년 <b>' + man(T[0]._gap) + '</b> → 30년 <b>' + man(T[3]._gap) + '</b></div></div>';
    /* 자세히 — 단계로 */
    var W = 340, H = 170, L0 = 6, R0 = 64, T0 = 10, B0 = 22, mx = Math.max.apply(null, P.concat(K, O)) || 1, X = function (i) { return L0 + (W - L0 - R0) * i / Y; }, Yy = function (v) { return T0 + (H - T0 - B0) * (1 - v / mx); };
    var pl = function (S) { return S.map(function (v, i) { return X(i).toFixed(1) + ',' + Yy(v).toFixed(1); }).join(' '); };
    var band = pl(P) + ' ' + K.map(function (v, i) { return X(i).toFixed(1) + ',' + Yy(v).toFixed(1); }).reverse().join(' ');
    var ly = [Yy(P[Y]), Yy(K[Y])]; if (Math.abs(ly[0] - ly[1]) < 14) { if (ly[0] <= ly[1]) ly[1] = ly[0] + 14; else ly[0] = ly[1] + 14; }
    var ticks = [0, Math.round(Y / 2), Y].map(function (i, j) { return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (j === 0 ? 'start' : j === 2 ? 'end' : 'middle') + '" style="font-size:11px;fill:var(--ink2)">' + (a0 != null ? (a0 + i) + '세' : i ? i + '년' : '지금') + '</text>'; }).join('');
    var svg = '<svg class="pkc" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;cursor:pointer" role="img" aria-label="해마다 남는 돈">' +
      '<polygon points="' + band + '" style="fill:' + (gap >= 0 ? 'var(--ok)' : 'var(--warn)') + ';opacity:.16"/>' +
      '<polyline points="' + pl(O) + '" style="fill:none;stroke:var(--ink2);stroke-width:1.5;stroke-dasharray:4 4;opacity:.6"/>' +
      '<polyline points="' + pl(K) + '" style="fill:none;stroke:var(--warn);stroke-width:2.5"/>' +
      '<polyline points="' + pl(P) + '" style="fill:none;stroke:var(--acc);stroke-width:3.5"/>' +
      '<text x="' + (W - R0 + 4) + '" y="' + (ly[0] + 4).toFixed(1) + '" style="font-size:13px;font-weight:800;fill:var(--acc)">' + man(P[Y]) + '</text>' +
      '<text x="' + (W - R0 + 4) + '" y="' + (ly[1] + 4).toFixed(1) + '" style="font-size:12px;font-weight:700;fill:var(--warn)">' + man(K[Y]) + '</text>' + ticks + '</svg>';
    var ms = []; for (var y5 = 10; y5 < Y; y5 += 10) ms.push(y5); ms.push(Y);
    h += '<details class="pkx" data-d="yr"><summary>① 해마다 얼마나 벌어지나 — 그림</summary><div class="card hero"><div class="s">한 사람 = 연금저축 · IRP · 안 한 사람 = 같은 돈을 공제회 · 일반 계좌 중 더 남는 쪽에 · ' + PIK[pk] + ' 연 ' + pct(r) + ' 가정</div>' +
      '<div class="vs"><div class="yes"><span>한 사람</span><em>연금저축 · IRP</em><b>' + man(p.net) + '</b></div><div class="nope"><span>안 한 사람</span><em>' + altN + '</em><b>' + man(alt.net) + '</b></div></div>' +
      '<div class="df ' + (gap >= 0 ? 'ok' : 'no') + '">' + (gap >= 0 ? '은퇴 때 <b>+' + man(gap) + '</b> 더 — 같은 돈을 넣고' : '이 가정이면 안 한 쪽이 <b>+' + man(-gap) + '</b> 더') + '</div>' + svg +
      '<div class="s"><b style="color:var(--acc)">━</b> 한 사람 · <b style="color:var(--warn)">━</b> 안 한 사람 · ┄ ' + (useK ? '일반 계좌 ' + PIK[pk] + ' ' + man(g.net) : '경찰공제회 ' + pct(rk) + ' ' + man(k.net)) + ' · 그림을 누르면 그해 값</div><div class="pki" id="m2dPkI"></div>' +
      '<table class="sc ms"><tr><td></td><td class="r s">한 사람</td><td class="r s">안 한 사람</td><td class="r s">차이</td></tr>' + ms.map(function (t) { var d = P[t] - K[t]; return '<tr><td>' + t + '년 뒤' + (a0 != null ? ' <span class="s">' + (a0 + t) + '세</span>' : '') + '</td><td class="r"><b>' + man(P[t]) + '</b></td><td class="r">' + man(K[t]) + '</td><td class="r ' + (d >= 0 ? 'ok' : 'no') + '">' + (d >= 0 ? '+' : '−') + man(Math.abs(d)) + '</td></tr>'; }).join('') + '</table></div></details>';
    h += '<details class="pkx" data-d="as"><summary>② 세부 가정 바꾸기 — 공제회 · 예금 이율 · 공제율</summary><div class="card">' +
      '<h5>경찰공제회 이율 — 지금 공지 5.3%(연복리 · 세전 · 변동)</h5>' + pkChips('gK', [[4, '4%'], [5, '5%'], [5.3, '5.3% 지금'], [6, '6%']], n(V.gK, 5.3)) +
      '<h5>예금 · 적금 이율(가정 — 은행마다 다름)</h5>' + pkChips('gB', [[2, '2%'], [3, '3%'], [4, '4%']], n(V.gB, 3)) +
      '<h5>내 공제율</h5>' + pkChips('gC', [[13.2, '13.2%'], [16.5, '16.5%']], cs) +
      '<h5>담을 것 이름표(숫자는 위 수익률이 정함)</h5>' + pkChips('gP', [['tdf', 'TDF'], ['sp', 'S&amp;P500'], ['div', '미국 배당'], ['nq', '나스닥100']], pk) + '</div></details>';
    h += '<details class="pkx" data-d="how"><summary>③ 셈한 방법 · 조건</summary><div class="card"><div class="s">다섯 곳 모두 세금 뺀 뒤 · 연금계좌 = 받을 때 세금 ' + man(p.tx) + '(5.5% · 한 해 1,500만 이하로 ' + p.yrs + '년 넘게 나눠 받는다고 봄) · 마지막 해 돌려받는 ' + man(p.last) + ' 포함 · 공제는 연금저축 + IRP 합 900까지 · 낼 세금이 있어야 돌려받음 · ISA ' + man(isa.net) + '(세금 ' + man(isa.tx) + ' · 이익 ' + free + '만까지 0 · 넘는 몫 9.9% · 계좌 하나를 끝까지 든 셈 — 한 해 2천 · 총 1억' + (isa.over > 0.005 ? ' · 한도 밖 한 해 ' + man(isa.over) + '은 일반 계좌로 셈' : '') + ' · 만기 뒤 새로 여는 경우는 안 셈 · 조세특례제한법 §91의18) · 일반 계좌 ' + man(g.net) + '(세금 ' + man(g.tx) + ' · 15.4% · 한 해 금융소득 2천만 넘으면 종합과세라 실제는 더 적게 남음) · 공제회 ' + man(k.net) + '(세금 ' + man(k.tx) + ' · 소득세법 §63 · 이익의 40% · 연수 공제 뒤 연수로 나눠 셈 · 퇴직급여 연복리 5.3%(세전 · 변동금리 · 경찰공제회 홈페이지 2026-12-05 확인) · 이율이 바뀌면 칩으로 · 중도 탈퇴하면 이자의 30%(1년 미만)~95%(15~20년)만 · 20년 이상 100% · 대여 같은 다른 혜택은 안 셈) · 예금 · 적금 ' + man(bk.net) + '(이자가 붙을 때마다 15.4%를 떼고 다시 굴린다고 셈 · 이율 ' + pct(rb) + '는 가정) · 다섯 곳 모두 매달 말에 넣는다고 셈(공제회 환급금 예시표와 0.1% 안) · ①의 안 한 사람 = 공제회 · 일반 계좌 중 더 많이 남는 쪽 · 점선 = 나머지 하나 · 55세 전에 빼면 공제받은 돈 · 이익에 16.5% · 상품 값은 오르내림(손해 날 수 있음) · 수익률 · 이율은 고른 가정 · <b>권유 아님 — 판단은 본인</b></div></div></details>';
    return h; }
  /* 👀 한눈에 — 2026-12-05 소유자 「TDF · 미국 S&P500 · SCHD · 경찰공제회 · 공무원공제회 비교 · 왜 연금저축인지 간결하게 쉽고 확실하게 · 비교와 결론 식으로 · 지금은 너무 길어 지친다」
     법령 원문(국가법령정보 2026-12-05): 소득세법 §59의3(공제 12·15% · 600 · 900) · §129(이자·배당 14% · 연금 3~5%) · §16①10 · §63(직장공제회 초과반환금 — 40% 공제 + 납입연수 공제 뒤 연수로 나눠 기본세율 · §14 분리과세) · §94①3다 · §104①12나(외국 상장 주식 20%) · §118의7(국외자산 연 250만 공제)
     미국 배당 원천징수 15% 는 한미 조세조약 세율 — 원문 미대조 · 상품 이름은 소유자가 든 예시일 뿐 권유가 아님 */
  function glanceHtml(R) { var r = Math.max(-0.5, n(V.ret, 3) / 100), N = R.ny != null && R.ny >= 1 ? R.ny : 25, k = 0; for (var i = 0; i < N; i++) k += Math.pow(1 + r, N - 1 - i);
    var A = 600, F = A * k, c = A * R.rate / 100; if (R.room != null) c = Math.min(c, Math.max(0, R.room)); var back = c * 1.1 * N, gen = F - Math.max(0, F - A * N) * 0.154, pen = F + back - F * 0.055, yr15 = Math.max(1, Math.ceil(F / 1500));
    var h = pickHtml(R) + '<details class="gmore" data-d="more"><summary>④ 통장 비교 · 숫자 · 이유</summary><div class="card total"><p>결론 — 같은 걸 사도 <b>어느 통장에서</b> 사느냐로 세금이 갈립니다</p><strong>연금저축 · IRP</strong>' +
      '<div class="t3"><div><span>넣을 때 돌려받음</span><b>' + (R.rate * 1.1).toFixed(1) + '%</b></div><div><span>굴릴 때 세금</span><b>0</b></div><div><span>받을 때 세금</span><b>3.3~5.5%</b></div></div></div>';
    h += '<div class="card"><h4>💡 TDF · S&amp;P500 은 「통장」이 아니라 「담는 것」</h4><div class="nt">TDF · 미국 S&amp;P500 ETF(국내 상장) · 배당 ETF 는 <b>연금저축 · IRP 안에 담아 살 수 있음</b> — 그러면 위 세 가지 혜택을 같이 받음 · 같은 상품을 일반 계좌에서 사면 혜택 없음</div></div>';
    /* 비교 — 행마다 이름 줄 + 세 칸 */
    var CMP = [
      ['🟢 연금저축 · IRP 안에서', '예: TDF · S&amp;P500 ETF', ['<b class="ok">' + (R.rate * 1.1).toFixed(1) + '%</b> 돌려받음', '<b class="ok">세금 0</b><br>(받을 때로 미룸)', '<b class="ok">3.3~5.5%</b><br>55세 넘어 연금으로'], '55세까지 묶임 · 연금저축은 빼면 16.5%'],
      ['⚪ 일반 계좌 · 국내 상장', '예: TIGER 미국S&amp;P500', ['없음', '이익에 <b>15.4%</b>', '—'], '언제든'],
      ['⚪ 해외 직접(미국 상장)', '예: SCHD', ['없음', '배당 15%(미국)<br>팔 때 차익 <b>22%</b>', '연 250만까지 차익 공제'], '언제든 · 연금계좌에는 국내 상장 상품만 담김(금융회사 확인)'],
      ['🟠 ISA', '같은 ETF 를 담는 절세 통장', ['없음', '200만(서민형 400만)까지 <b>0</b><br>넘는 몫 9.9%', '—'], '3년'],
      ['🔵 경찰공제회 등 직장공제회', '정해진 이율(공제회가 정함)', ['없음', '—', '퇴직 때 이익에 <b>낮은 세금</b><br>(40% · 연수 공제 뒤 연수로 나눠 셈)'], '퇴직 · 탈퇴 때']];
    h += '<div class="card"><h4>⚖ 비교 — 세금이 어디서 붙나</h4><table class="sc cmp"><tr><td class="s">넣을 때</td><td class="s">굴릴 때 · 팔 때</td><td class="s">꺼낼 때</td></tr>' +
      CMP.map(function (q) { return '<tr><td colspan="3" class="rh"><b>' + q[0] + '</b> <span class="s">' + q[1] + ' · ' + q[3] + '</span></td></tr><tr>' + q[2].map(function (x) { return '<td>' + x + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>' +
      '<div class="s">공제회와 연금저축은 둘 중 하나가 아님 — 공제회는 세액공제가 없고, 연금저축은 공제회 이율이 없음 · 같이 쓰는 것 · 출처 소득세법 §59의3 · §63 · §104 · §118의7 · §129 · 미국 배당 15% 는 조세조약 세율(원문 미대조) · <b>상품 권유 아님 — 판단은 본인</b></div></div>';
    /* 숫자로 */
    h += '<div class="card"><h4>🔢 숫자로 — 월 50만(한 해 600) × ' + N + '년 · 가정 ' + pct(r) + '</h4>' +
      '<div class="big"><div><span>쌓인 돈</span><b>' + man(F) + '</b></div><div><span>돌려받는 공제 합</span><b class="ok">+' + man(back) + '</b></div><div><span>일반 계좌보다 더 남음</span><b class="ok">+' + man(pen - gen) + '</b></div></div>' +
      bar2('연금저축', pen, Math.max(pen, gen)) + bar2('일반 계좌', gen, Math.max(pen, gen), 'b2') +
      '<div class="nt">받을 때: 한 해 <b>1,500만 이하</b>로 나눠 받으면 3.3~5.5%로 끝 — 이 돈이면 <b>' + yr15 + '년 넘게</b> 나눠 받기(20년이면 한 해 어림 ' + man(F / 20) + ' · ' + (F / 20 > 1500 ? '<span class="no">1,500만 넘어 16.5% 분리과세 또는 종합과세</span>' : '<span class="ok">1,500만 안</span>') + ')</div><div class="nt">예: 모은 돈이 <b>5억</b>이면 20년에 나눠 한 해 2,500만 → 1,500만을 넘음 · 저율(3.3~5.5%)로 끝내려면 <b>34년 이상</b> 나누거나 일부만 연금으로</div>' +
      '<div class="s">' + (R.ny != null && R.ny >= 1 ? '지금 나이부터 ' + R.st + '세까지' : '생년월일을 넣으면 내 나이로 다시 셈(지금은 25년)') + ' · 수익률은 가정(실제 아님) · 낼 세금 안에서만 공제 · 연금 세금은 5.5% 한 세율로 어림 · 1,500만은 공제받은 돈 + 수익만 셈</div></div>';
    /* 소득별 */
    var M = [[5, 60], [25, 300], [50, 600], [75, 900]];
    h += '<div class="card"><h4>💰 한 달에 얼마 넣으면 — 올해 돌려받는 돈</h4><table class="sc"><tr><td class="s">한 달</td><td class="r s">총급여 5,500만 이하<br>(16.5%)</td><td class="r s">그 위<br>(13.2%)</td></tr>' +
      M.map(function (q) { return '<tr><td><b>' + q[0] + '만</b> <span class="s">한 해 ' + q[1] + '</span></td><td class="r"><b>' + man(q[1] * 0.165) + '</b></td><td class="r">' + man(q[1] * 0.132) + '</td></tr>'; }).join('') + '</table>' +
      '<div class="s">월 75만(한 해 900)이 공제 끝 — 연금저축 600 + IRP 300 · 낼 세금(결정세액)만큼만 돌려받음 · 종합소득이 있으면 4,500만 기준</div></div>';
    /* 왜 */
    h += '<div class="card tip"><h4>✅ 해야 하는 이유 셋</h4><div class="nt">① 넣자마자 <b>' + (R.rate * 1.1).toFixed(1) + '%</b> — 수익률과 상관없이 확정</div><div class="nt">② 굴리는 동안 세금이 없어 복리가 그대로 붙음 — 일반 계좌는 이익마다 15.4%</div><div class="nt">③ 세금을 <b>소득이 낮은 노후(3.3~5.5%)</b>로 미룸</div>' +
      '<div class="nt"><span class="no">⚠</span> 55세 전에 빼면 공제받은 돈 · 이익에 16.5% · IRP 는 사유가 있어야 뺌 — 곧 쓸 돈은 ISA · 일반 계좌 쪽</div><button class="pbr" data-go="1">내 숫자로 자세히 보기 →</button></div></details><div class="s" style="margin:8px 4px">내 월급 · 세금으로 정확히 보려면 위 탭 순서대로 — 나 · 소득 → 넣을 돈 → 결과 → 세 계좌 → 노후(아래 「다음」)</div>';
    return h; }

  function card(t, body) { return body ? '<div class="card">' + (t ? '<h4>' + t + '</h4>' : '') + body + '</div>' : ''; }
  function out() {
    var R = calc(V), el = $('m2dPenOut'); if (!el) return; var ag = $('m2dPenAge'); if (ag) { var bd = bday(V.birth); ag.textContent = bd ? '만 ' + ageAt(V.birth) + '세 · ' + bd[0] + '.' + ('0' + bd[1]).slice(-2) + '.' + ('0' + bd[2]).slice(-2) : String(V.birth || '').replace(/\D/g, '') ? '날짜 확인' : '숫자 8자리'; }
    var sm = $('m2dPenSum'); if (sm) sm.innerHTML = '<div><span>올해 돌려받는 돈</span><b>' + man(R.back) + '</b></div><div><span>매달 넣는 돈</span><b>' + man(R.month) + '</b></div><div><span>' + R.st + '세부터 해마다</span><b>' + (R.P != null ? man(R.P) : '—') + '</b></div>';
    /* 결과 */
    var h = '<div class="card total"><p>올해 연말정산에서 돌려받는 돈</p><strong>' + man(R.back) + '</strong><div class="t3"><div><span>매달 넣음</span><b>' + man(R.month) + '</b></div><div><span>공제율</span><b>' + (R.rate * 1.1).toFixed(1) + '%</b></div><div><span>낼 세금 자리</span><b>' + (R.room == null ? '모름' : man(R.room)) + '</b></div></div></div>';
    var gg = card('', gaugeHtml(R)); h += gg;
    h += R.BAL ? card('', refHtml(R)) + card('', chartHtml(R)) : card('', '<div class="nt">「나 · 소득」에 생년월일을 넣으면 나이별 그림(쌓인 돈 · 돌려받은 공제)이 나옵니다</div>');
    h += card('✔ 기본 점검', R.checks.map(function (c) { return '<div class="nt"><span class="' + (c[0] ? 'ok">✅' : 'no">⚠') + '</span> ' + esc(c[1]) + '</div>'; }).join(''));
    h += card('🧾 연말정산 — 세액공제', '<table>' +
      '<tr><td>공제 대상 금액<br><span class="s">연금저축 600 이내 ' + man(R.psA) + ' + IRP ' + man(+V.irp || 0) + (R.isaX ? ' + ISA 전환(' + (R.toPs ? '연금저축' : 'IRP') + ')' : '') + ' · 한도 ' + man(R.cap) + '</span></td><td class="r"><b>' + man(R.cr) + '</b></td></tr>' +
      '<tr><td>× 공제율 ' + R.rate + '% = 소득세에서 빠짐</td><td class="r">' + man(R.credit) + '</td></tr>' +
      (R.lost > 0 ? '<tr><td>낼 세금보다 커서 못 쓰는 몫</td><td class="r">−' + man(R.lost) + '</td></tr>' : '') +
      '<tr><td><b>돌려받는 돈</b><br><span class="s">지방소득세 10% 포함 · 다음 해 2월분 급여 때</span></td><td class="r"><b>' + man(R.back) + '</b></td></tr></table>' +
      (R.over > 0 ? '<div class="nt">공제 한도 밖으로 넣은 ' + man(R.over) + '은 올해 세액공제는 없음 — 다음 해 이후 금융회사에 「그해 납입액으로 전환」을 신청하면 그해 한도 안에서 공제받을 수 있고(시행령 §118의3), 그냥 두면 뺄 때 그 원금에는 세금이 없음(시행령 §40의3 — 공제 안 받은 돈이 먼저 나감)</div>' : ''));
    var sp = '';
    if (R.step) sp += '<div class="nt">' + (R.pol ? '👮 계급 따라 늘리기' : '📈 월급 오를 때마다 늘리기') + ' 켬 — 올해 월 ' + man(R.month) + '(연금저축 ' + man(R.ps) + (R.irp > 0 ? ' + 600 넘는 몫 IRP ' + man(R.irp) : '') + ') · 월급이 오르면 공제율이 바뀔 수 있음(지금 공제율로 셈)</div>';
    if (R.ph && R.ph.length) sp += '<table>' + R.ph.map(function (p) { return '<tr><td>' + esc(p[0]) + ' · ' + (Math.round(p[1] * 10) / 10) + '~' + (Math.round(p[2] * 10) / 10) + '년째</td><td class="r">월 ' + man(p[3]) + '</td></tr>'; }).join('') + '</table>';
    h += card(R.ph && R.ph.length ? (R.pol ? '👮 계급별' : '📈 단계별') + ' 월 납입' : '', sp);
    if (R.pre) h += '<details><summary>📊 5년마다 표로 보기</summary>' + cmpHtml(R) + '</details>';
    /* 노후 */
    var o4 = '';
    if (R.F != null) {
      o4 += '<div class="card"><h4>🧓 ' + R.st + '세부터 받기(가정 수익률 ' + n(V.ret, 3) + '%)</h4>' + (R.ny5 ? '<div class="nt"><span class="no">⚠</span> 가입 5년이 안 된 채로 받기 시작하면 연금수령이 아님 — 5년 지나서부터</div>' : '') +
        '<table><tr><td>' + R.ny + '년 동안 넣은 원금</td><td class="r">' + man(R.paid) + '</td></tr><tr><td>그동안 연말정산에서 돌려받는 돈 합계<br><span class="s">지금 공제율 · 낼 세금 그대로 가정</span></td><td class="r">' + man(R.backTot) + '</td></tr><tr><td>' + R.st + '세 때 쌓인 돈(어림)</td><td class="r"><b>' + man(R.F) + '</b></td></tr>' +
        '<tr><td>' + R.yrs + '년 나눠 받으면 해마다</td><td class="r"><b>' + man(R.P) + '</b><br><span class="s">달 ' + man(R.P / 12) + '</span></td></tr>' +
        '<tr><td>받는 동안 세금 합계(어림)<br><span class="s">받는 해 나이로 5.5 · 4.4 · 3.3%(지방세 포함) · 공제받은 원금 + 수익에만' + (R.TF0 > 0 ? ' · 공제 안 받은 원금 ' + man(R.TF0) + '이 먼저 나가 앞 해는 세금이 적음' : '') + '</span></td><td class="r">' + man(R.ptot) + '<br><span class="s">첫해 ' + man(R.pt1) + ' · 많은 해 ' + man(R.ptmax) + '</span></td></tr></table>' +
        (R.ovY ? '<div class="nt"><span class="no">⚠</span> ' + R.ovY + '개 해에 연금수령한도(평가액 ÷ (11 − 연금수령연차) × 120%)를 넘어 모두 ' + man(R.ovSum) + '이 연금외수령(16.5%) — 나눠 받는 해를 늘리면 줄어듦 · 11년차부터는 한도 없음</div>' : '<div class="nt"><span class="ok">✅</span> 해마다 연금수령한도 안</div>') +
        (R.imax > 1500 ? '<div class="nt"><span class="no">⚠</span> 세금이 붙는 사적연금 소득이 연 1,500만 넘는 해가 있음(많은 해 ' + man(R.imax) + ') — 그 해는 종합과세 또는 16.5% 분리과세 중 고름(§64의4)</div>' : '<div class="nt"><span class="ok">✅</span> 세금이 붙는 사적연금 소득이 해마다 1,500만 이하 — 분리과세로 끝낼 수 있음(원하면 합산 · §14③9)</div>') + '</div>' +
        card('', brHtml(R)) +
        '<div class="card"><h4>🚪 ' + R.q + '년 뒤 중도 해지하면' + (R.qCut ? ' <span class="s">(연금 받기 전까지로 줄임)</span>' : '') + '</h4><table><tr><td>그동안 돌려받은 공제(같은 조건 가정)</td><td class="r">' + man(R.qback) + '</td></tr><tr><td>해지 때 내는 세금<br><span class="s">공제받은 원금 + 수익 × 16.5%(기타소득)</span></td><td class="r">−' + man(R.qtax) + '</td></tr><tr><td><b>남는 효과</b></td><td class="r"><b>' + man(R.qback - R.qtax) + '</b></td></tr></table>' +
        '<div class="nt">천재지변 · 사망 · 해외이주 · 본인·부양가족 3개월 이상 요양 · 재난으로 15일 이상 입원 · 파산·개인회생 · 본인 의료비로 빼면 16.5% 대신 연금소득세(3.3~5.5%) — 사유가 확인된 날부터 6개월 안에 서류(시행령 §20의2)</div></div>';
    } else o4 = card('', '<div class="nt">「나 · 소득」에 생년월일을 넣으면 노후 계산이 나옵니다</div>');
    /* 알기 */
    var ag0 = ageAt(V.birth), gi = ag0 == null ? -1 : ag0 < 30 ? 0 : ag0 < 40 ? 1 : ag0 < 50 ? 2 : 3;
    var o5 = '<div class="card tip"><h4>📖 나이대별로 알아 둘 것</h4><div class="s">넣은 생년월일의 나이대가 펼쳐집니다(👉)</div></div>' + AGE.map(function (g, i) { return '<details' + (i === gi ? ' open' : '') + '><summary>' + (i === gi ? '👉 ' : '') + esc(g[0]) + '</summary><ul>' + g[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>'; }).join('') +
      '<details><summary>모든 나이 공통</summary><ul>' + COMMON.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
    o5 += card('⚖ 연금저축 · IRP · ISA 차이', '<table>' +
      '<tr><td>공제</td><td>연금저축 600 · IRP 와 합쳐 900 · ISA 없음(만기 돈을 연금계좌로 옮기면 한도 +10% · 최대 300)</td></tr>' +
      '<tr><td>중간에 빼기</td><td>연금저축 = 언제든(공제분·수익 16.5%) · IRP = 무주택 주택 구입·전세보증금(1회)·6개월 이상 요양·파산·재난 등 사유가 있어야(없으면 해지) · ISA = 3년 뒤 자유(3년 안에는 넣은 원금까지만)</td></tr>' +
      '<tr><td>수익 세금</td><td>연금저축·IRP = 받을 때 3.3~5.5%(연금) · ISA = 200만(서민형 400만) 비과세 · 넘는 몫 9.9% · 일반 계좌 15.4%</td></tr>' +
      '<tr><td>담을 수 있는 것</td><td>IRP 는 위험자산 70%까지 · 주식은 펀드·ETF 로만(근퇴법 시행규칙 §10) · 연금저축은 이 제한 없음</td></tr>' +
      '<tr><td>누가</td><td>연금저축 = 누구나 · IRP = 직장인·자영업자·공무원·군인·교직원 등(근퇴법 시행령 §17) · ISA = 19세 이상(근로소득 있으면 15세 이상) · 한 사람 한 계좌</td></tr>' +
      '<tr><td>받기</td><td>연금저축·IRP 둘 다 55세 이후 · 가입 5년 지나서 · IRP 연금은 5년 이상 나눠</td></tr>' +
      '<tr><td>맞벌이</td><td>사람마다 따로 · 각자 자기가 낼 세금 안에서</td></tr><tr><td>돌려받는 때</td><td>다음 해 2월분 급여 때 연말정산(소득세법 §137) · 빠뜨리면 5월 종합소득세 신고</td></tr></table>');
    o5 += '<div class="card tip"><div class="s">규칙 기준일 ' + BASE + ' · 출처 소득세법 §14·§59의3·§64의4·§129·§137 · 같은 법 시행령 §20의2·§40의2·§40의3·§118의3 · 조세특례제한법 §91의18 · 근로자퇴직급여 보장법 시행령 §2·§17·§18 · 시행규칙 §10 · 국민연금법 §61 · 공무원연금법 §43 (국가법령정보센터 원문). 노후 금액은 <b>가정 수익률로 쌓은 어림이고 세전</b>입니다. 사적연금이 건강보험료에 잡히는지는 미확인. <b>어느 상품에 넣으라는 권유가 아니라 넣는 금액에 따라 세금이 어떻게 달라지는지의 계산입니다 — 판단은 본인.</b> 넣은 값은 이 기기에만 남습니다.</div></div>';
    var alc = $('m2dPenAl'); if (alc) alc.innerHTML = alHtml(R);
    var sl = el.querySelector('[data-k="aT"]'), slm = el.querySelector('[data-man="aT"]'); if (sl && document.activeElement !== sl) sl.value = aTv(); if (slm) slm.textContent = '= ' + man(aTv());
    var op = {}; el.querySelectorAll('details[data-d]').forEach(function (d) { if (d.open) op[d.getAttribute('data-d')] = 1; });
    [[0, glanceHtml(R)], [2, gg], [3, h], [4, trioHtml(R)], [5, o4], [6, o5]].forEach(function (q) { var d = el.querySelector('[data-o="' + q[0] + '"]'); if (d) d.innerHTML = q[1]; });
    el.querySelectorAll('details[data-d]').forEach(function (d) { if (op[d.getAttribute('data-d')]) d.open = true; }); if (PKS) pkInfo(PKS.Y); }

  function go(i) { var el = $('m2dPen'); pg = Math.max(0, Math.min(PG.length - 1, i)); el.querySelectorAll('.pg').forEach(function (d) { d.classList.toggle('on', +d.getAttribute('data-pg') === pg); });
    el.querySelectorAll('.steps button').forEach(function (b) { if (+b.getAttribute('data-go') === pg) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    var nx = el.querySelector('.foot .btn'); if (nx) nx.textContent = pg < PG.length - 1 ? '다음 — ' + PG[pg + 1] : '처음으로'; var m = el.querySelector('main'); if (m) m.scrollTop = 0; }
  function box() { var el = $('m2dPen'); if (el) return el; css(); el = document.createElement('div'); el.id = 'm2dPen'; el.setAttribute('aria-label', '노후 저축 · 절세'); document.body.appendChild(el);
    var F = forms();
    el.innerHTML = '<header class="top"><div class="tr"><h3>노후 저축 · 절세</h3><button class="gh x">닫기</button></div><div class="sum" id="m2dPenSum"></div><nav class="steps">' + PG.map(function (p, i) { return '<button data-go="' + i + '">' + p + '</button>'; }).join('') + '</nav></header>' +
      '<main id="m2dPenOut">' + PG.map(function (p, i) { return '<div class="pg" data-pg="' + i + '">' + (F[i] || '') + '<div data-o="' + i + '"></div></div>'; }).join('') + '</main>' +
      '<footer class="foot"><button class="btn" data-next="1">다음</button><p>정보 제공 · 추정치입니다. 실제는 금융회사 · 세무서에 확인하세요. 판단은 본인.</p></footer>';
    el.addEventListener('click', function (e) { e.stopPropagation();
      var gb = e.target.closest('[data-go]'); if (gb) { go(+gb.getAttribute('data-go')); return; }
      if (e.target.closest('[data-next]')) { go(pg < PG.length - 1 ? pg + 1 : 0); return; }
      var pkv = e.target.closest('svg.pkc'); if (pkv && PKS) { var prc = pkv.getBoundingClientRect(); pkInfo(Math.round(((e.clientX - prc.left) / prc.width * 340 - 6) / (340 - 6 - 64) * PKS.Y)); return; }
      var sv = e.target.closest('svg.pch'); if (sv && LR) { var rc = sv.getBoundingClientRect(), xx = (e.clientX - rc.left) / rc.width * CW; pinfo(Math.round((xx - CL) / (CW - CL - CR9) * (LR.BAL.length - 1))); return; }
      if (e.target.closest('[data-apply]')) { var aT0 = aTv(), al = alloc(calc(V), aT0); V.aT = String(aT0); [['ps', al.ps], ['irp', al.irp]].forEach(function (q) { V[q[0]] = String(Math.floor(q[1] + 1e-9)); var f = el.querySelector('[data-k="' + q[0] + '"]'), m = el.querySelector('[data-man="' + q[0] + '"]'); if (f) f.value = V[q[0]]; if (m) m.textContent = +V[q[0]] ? '= ' + man(+V[q[0]]) : ''; }); save(); out(); return; }
      var chb = e.target.closest('[data-ch]'); if (chb) { var kv = chb.getAttribute('data-ch').split(':'); V[kv[0]] = kv[1]; save(); out(); return; }
      var pb = e.target.closest('.pbr'); if (pb) { [['start', pb.getAttribute('data-st')], ['yrs', pb.getAttribute('data-yrs')]].forEach(function (q) { V[q[0]] = q[1]; var f = el.querySelector('[data-k="' + q[0] + '"]'); if (f) f.value = q[1]; }); save(); out(); return; }
      if (e.target.closest('.x')) el.classList.remove('on'); });
    function upd(e) { var t = e.target, k = t.getAttribute && t.getAttribute('data-k'); if (!k) return;
      if (k === 'job' && e.type === 'change') { var pr = el.querySelector('[data-k="promo"]'); if (pr && (V.promo === PROMO.gen || V.promo === PROMO.police || !V.promo)) { V.promo = PROMO[t.value] || PROMO.gen; pr.value = V.promo; } }
      if (k === 'mpay' && t.value !== '' && isFinite(+t.value)) { V.pay = String(Math.round(+t.value * 12)); var pf = el.querySelector('[data-k="pay"]'), pm = el.querySelector('[data-man="pay"]'); if (pf) pf.value = V.pay; if (pm) pm.textContent = '= ' + man(+V.pay); }
      V[k] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value; var m = el.querySelector('[data-man="' + k + '"]'); if (m) m.textContent = t.value !== '' && +t.value ? '= ' + man(+t.value) : ''; save(); out(); }
    el.addEventListener('input', upd); el.addEventListener('change', upd);
    return el; }
  function open() { var el = box(); el.classList.add('on'); out(); go(pg); }
  window.TGPen = { open: open, calc: calc, rank: rankOf, trio: function (v) { var w = Object.assign({}, DEF, v || {}); return trio(w, calc(w)); } };
})();
