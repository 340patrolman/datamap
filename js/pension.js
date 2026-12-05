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
  var DEF = { birth: '', pay: 5000, onlyWage: 1, gross: '', tax: '', lastPen: 0, ps: 600, irp: 0, isa: 0, isaTo: 'irp', done: 0, ret: 3, start: 55, yrs: 20, early: 0, quit: 5, gov: 1, step: 0, job: 'gen', m0: 10, mInc: 5, promo: '3,3,3,3', svc: 0, retAge: 60, pub: 'nps', pubAge: '', mpay: '', xps: 0, xirp: 300 };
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
    var v = {}, k; for (k in DEF) v[k] = !v0 || v0[k] == null ? DEF[k] : v0[k] === '' ? (k === 'birth' || k === 'gross' || k === 'tax' || k === 'pay' || k === 'pubAge' ? '' : k === 'ret' || k === 'start' || k === 'yrs' || k === 'quit' || k === 'isaTo' || k === 'promo' || k === 'retAge' || k === 'pub' ? DEF[k] : 0) : v0[k];
    /* 월급 오를 때마다 증액 — 일반(기본 3년마다 · 가정 · 사용자가 고침) 또는 경찰 계급(경찰공무원법 §16 근속승진 — 순경→경장 4년 · 경장→경사 5년 · 경사→경위 6년 6개월 · 경위→경감 8년) · 해마다 그해 평균 월 납입 */
    var pol = v.job === 'police', step = !!+v.step, m0 = Math.max(0, n(v.m0, 10)), mInc = Math.max(0, n(v.mInc, 5)), svc = Math.max(0, n(v.svc, 0)), gaps = String(v.promo).split(/[,\s]+/).map(Number).filter(function (x) { return x > 0; }).slice(0, pol ? 4 : 12), T = [];
    gaps.reduce(function (a, g) { a += g; T.push(a); return a; }, 0);
    function mon(y) { var a = svc + y, c = 0; T.forEach(function (x) { c += Math.min(1, Math.max(0, a + 1 - x)); }); return m0 + mInc * c; }
    var t = today || new Date(), age = ageAt(v.birth, t), pay = v.pay === '' ? NaN : n(v.pay, NaN), only = !!+v.onlyWage, gross = v.gross === '' ? NaN : n(v.gross, NaN),
      ps = Math.max(0, n(v.ps, 0)), irp = Math.max(0, n(v.irp, 0)), isa = Math.max(0, n(v.isa, 0)), done = Math.max(0, n(v.done, 0)), toPs = v.isaTo === 'ps',
      taxK = v.tax !== '' && isFinite(+v.tax), tax = taxK ? Math.max(0, +v.tax) : null, last = Math.max(0, n(v.lastPen, 0)), room = taxK ? tax + last : null, R = { checks: [], notes: [] };
    if (step) { var a0 = mon(0) * 12; ps = Math.min(a0, 600); irp = a0 - ps; R.stepNote = 1; }
    R.T = T; R.pol = pol; R.step = step; R.ps = ps; R.irp = irp;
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
      var B = F, TF = Math.max(0, paid - Math.min(crTot, paid)), tot = 0, t1 = null, tmax = 0, imax = 0, ovY = 0, ovSum = 0, PY = [], TX = [];
      for (var j = 0; j < yrs; j++) {
        var Pj = j === yrs - 1 ? B : Math.min(R.P, B), yr = y1 + j, lim = yr >= 11 ? Infinity : B / (11 - yr) * 1.2, inL = Math.min(Pj, lim), ov = Pj - inL;
        var tf1 = Math.min(TF, inL), tf2 = Math.min(TF - tf1, ov); TF -= tf1 + tf2;
        var inc = inL - tf1, ag = st + j, pr = ag < 70 ? 5.5 : ag < 80 ? 4.4 : 3.3, tx = inc * pr / 100 + (ov - tf2) * 0.165;
        if (ov > 0.5) { ovY++; ovSum += ov; }
        PY.push(Pj); TX.push(tx); tot += tx; if (t1 == null) t1 = tx; if (tx > tmax) tmax = tx; if (inc > imax) imax = inc;
        B = Math.max(0, (B - Pj) * (1 + r));
      }
      R.ptot = tot; R.pt1 = t1; R.ptmax = tmax; R.imax = imax; R.ovY = ovY; R.ovSum = ovSum; R.TF0 = Math.max(0, paid - Math.min(crTot, paid));
      R.ny5 = ny < 5;
      /* 📊 5년마다 — 넣는 동안(넣은 돈 · 돌려받는 공제 · 그때 쌓인 돈) · 받는 동안(받은 돈 · 세금) · 더 넣으면 같은 계산을 한 번 더(추가 금액만 다름) */
      var ACC = [0]; for (var m5 = 1; m5 <= ny; m5++) ACC.push(acc(m5));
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

  function css() { if ($('m2dPenCss')) return; var s = document.createElement('style'); s.id = 'm2dPenCss'; var P = '#m2dPen';
    s.textContent = P + '{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));top:calc(8px + env(safe-area-inset-top));z-index:12;overflow:auto;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.2);padding:10px 12px;display:none;font-size:14px;line-height:1.5}' + P + '.on{display:block}@media (min-width:760px){' + P + '{right:auto;width:520px}}' +
      P + ' h3{margin:0 90px 2px 0;font-size:16px}' + P + ' h4{margin:10px 0 2px;font-size:15px}' + P + ' .x{position:absolute;right:10px;top:8px;height:34px;padding:0 12px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-weight:800;cursor:pointer}' + P + ' .s{font-size:12px;color:var(--ink2,#555)}' +
      P + ' details{border:1px solid var(--line,#ddd);border-radius:10px;margin:6px 0;padding:2px 8px}' + P + ' summary{cursor:pointer;font-weight:700;min-height:34px;line-height:34px}' + P + ' .g{display:grid;grid-template-columns:1fr 1fr;gap:6px 8px;padding:4px 0 8px}' + P + ' label{display:flex;flex-direction:column;font-size:12px;color:var(--ink2,#555)}' + P + ' label.c{flex-direction:row;align-items:center;gap:6px;font-size:13px;color:inherit;min-height:36px}' + P + ' label.w{grid-column:1/-1}' +
      P + ' input[type=number],' + P + ' input[type=date]{height:38px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:var(--ink,#111);font-size:15px;padding:0 8px;width:100%;box-sizing:border-box}' + P + ' input[type=checkbox]{width:20px;height:20px}' + P + ' label i{font-style:normal;font-size:11.5px;color:var(--acc,#2563eb)}' +
      P + ' .stk{position:sticky;top:-10px;z-index:2;margin:6px -12px;padding:7px 12px;background:var(--panel,#fff);border-bottom:1px solid var(--line,#ddd);font-size:13.5px;cursor:pointer}' + P + ' .stk b{font-size:16px}' +
      P + ' .three{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}' + P + ' .three div{background:var(--chip,#f3f4f6);border-radius:10px;padding:7px 8px;font-size:12px}' + P + ' .three b{display:block;font-size:17px}' +
      P + ' .nt{font-size:12.5px;margin:4px 0}' + P + ' .ok{color:#15803d}' + P + ' .no{color:#b45309}:root.dark ' + P + ' .ok{color:#4ade80}:root.dark ' + P + ' .no{color:#fbbf24}' + P + ' table{width:100%;border-collapse:collapse;font-size:13px}' + P + ' td{padding:4px 2px;border-top:1px dashed var(--line,#ddd);vertical-align:top}' + P + ' td.r{text-align:right;white-space:nowrap}' + P + ' ul{margin:2px 0 0;padding-left:18px;font-size:12.5px}' + P + ' .pbr{width:100%;min-height:40px;margin:6px 0;border-radius:10px;border:1px solid var(--acc,#2563eb);background:transparent;color:var(--acc,#2563eb);font-size:14px;font-weight:700;cursor:pointer}';
    document.head.appendChild(s); }

  function inp(k, lab, o) { o = o || {}; var val = V[k] == null ? '' : V[k];
    if (o.sel) return '<label' + (o.w ? ' class="w"' : '') + '>' + lab + '<select data-k="' + k + '" style="height:38px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:var(--ink,#111);font-size:15px;padding:0 8px">' + o.sel.map(function (q) { return '<option value="' + q[0] + '"' + (String(val) === q[0] ? ' selected' : '') + '>' + esc(q[1]) + '</option>'; }).join('') + '</select></label>';
    if (o.text) return '<label' + (o.w ? ' class="w"' : '') + '>' + lab + '<input type="text"' + (o.im ? ' inputmode="' + o.im + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + ' data-k="' + k + '" value="' + esc(val) + '" style="height:38px;border-radius:10px;border:1px solid var(--line,#ddd);background:var(--chip,#f3f4f6);color:var(--ink,#111);font-size:15px;padding:0 8px"></label>';
    if (o.chk) return '<label class="c' + (o.w ? ' w' : '') + '"><input type="checkbox" data-k="' + k + '"' + (+val ? ' checked' : '') + '>' + lab + '</label>';
    return '<label' + (o.w ? ' class="w"' : '') + '>' + lab + (o.man ? ' <i data-man="' + k + '">' + (val !== '' ? '= ' + man(+val) : '') + '</i>' : '') + '<input type="' + (o.date ? 'date' : 'number') + '" inputmode="decimal" data-k="' + k + '" value="' + esc(val) + '"' + (o.step ? ' step="' + o.step + '"' : '') + '></label>'; }

  function form() {
    return '<details open><summary>① 나 · 소득 (만 원)</summary><div class="g">' + inp('birth', '생년월일(숫자 8자리)', { text: 1, im: 'numeric', ph: '예 19910601', max: 10 }) + '<label>지금 만 나이<b id="m2dPenAge" style="font-size:18px;line-height:38px">—</b></label>' +
      inp('mpay', '월급(대략 · 넣으면 총급여 = × 12)', { man: 1 }) + inp('pay', '총급여(연봉 · 비과세 뺀 것)', { man: 1 }) + inp('tax', '작년 결정세액(소득세 · 비우면 모름)', { man: 1 }) + inp('lastPen', '작년에 받은 연금계좌 세액공제(소득세 · 없으면 0)', { man: 1, w: 1 }) +
      inp('onlyWage', '근로소득만 있음(월급쟁이)', { chk: 1, w: 1 }) + inp('gross', '종합소득금액(근로소득 말고 다른 소득도 있으면)', { man: 1, w: 1 }) + '</div></details>' +
      '<details open><summary>② 한 해에 넣을 돈 (만 원)</summary><div class="g">' + inp('ps', '연금저축', { man: 1 }) + inp('irp', 'IRP(개인형 퇴직연금)', { man: 1 }) +
      inp('xps', '추가로 더 — 연금저축(한 해)', { man: 1 }) + inp('xirp', '추가로 더 — IRP(한 해)', { man: 1 }) + inp('done', '올해 벌써 넣은 돈(둘 합계)', { man: 1 }) + inp('isa', 'ISA 만기 자금을 연금계좌로(올해)', { man: 1 }) + inp('isaTo', 'ISA 돈을 옮길 곳', { sel: [['irp', 'IRP'], ['ps', '연금저축']] }) + '</div></details>' +
      '<details><summary>📈 월급 오를 때마다 늘리기(선택)</summary><div class="g">' + inp('step', '월급이 오를 때마다 월 납입 늘리기 — 켜면 ② 칸 대신 이 계획으로 셈', { chk: 1, w: 1 }) + inp('m0', '지금 월 납입', { man: 1 }) + inp('mInc', '오를 때마다 월 증액', { man: 1 }) +
      inp('svc', '지난번 오른 뒤 지난 해(년)', { step: '0.5' }) + inp('promo', '다음 오름까지 해(쉼표 · 기본 3년마다 가정)', { text: 1 }) + inp('job', '오르는 방식', { sel: [['gen', '일반(몇 년마다)'], ['police', '경찰 계급(근속승진)']], w: 1 }) + '</div></details>' +
      '<details><summary>③ 노후 · 중도 해지 가정</summary><div class="g">' + inp('ret', '가정 연 수익률(%)', { step: '0.5' }) + inp('start', '연금 받기 시작 나이(55 이상)', {}) + inp('yrs', '나눠 받는 해 수', {}) + inp('quit', '중도 해지 가정(몇 년 뒤)', {}) +
      inp('early', '55세 전에 꺼내 쓸 수도 있는 돈', { chk: 1, w: 1 }) +
      inp('retAge', '정년(퇴직) 나이', {}) + inp('pubAge', '공적연금 받는 나이(비우면 법대로)', {}) + inp('pub', '공적연금', { sel: [['nps', '국민연금'], ['gep10', '공무원연금 · 2010년 이후 임용'], ['gep96', '공무원연금 · 1996~2009년 임용'], ['gep95', '공무원연금 · 1995년 이전 임용'], ['none', '안 봄']], w: 1 }) + '</div></details>'; }

  function brHtml(R) { var b = R.br; if (!b) return ''; var h = '<h4>🌉 정년 → 공적연금 사이</h4>';
    if (b.pa == null) return h + '<div class="nt"><span class="no">⚠</span> 1995년 이전 임용자의 공무원연금 받는 나이는 이 계산기에 규칙이 없음(미확인) — ③의 「공적연금 받는 나이」에 직접 넣어 주세요</div>';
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
    var h = '<h4>📊 5년마다 — ' + (two ? '지금 계획 vs 한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면' : '지금 계획') + '</h4>' + (two ? '' : '<div class="s">② 「추가로 더」 칸에 금액을 넣으면 나란히 비교합니다</div>') +
      '<table><tr><td><b>넣는 동안</b> ' + R.ny + '년</td>' + cell('<span class="s">지금</span>', '<span class="s">더 넣으면</span>') + '</tr>';
    R.pre.forEach(function (p, i) { var q = two && Q.pre[i]; h += '<tr><td>' + p[0] + '~' + p[1] + '세<br><span class="s">넣음 · 돌려받는 공제 · 쌓인 돈</span></td>' + cell(c3(p), q ? c3(q) : '') + '</tr>'; });
    h += '<tr><td><b>받는 동안</b> ' + R.st + '세부터 ' + R.yrs + '년</td>' + cell('', '') + '</tr>';
    R.post.forEach(function (p, i) { var q = two && Q.post[i]; h += '<tr><td>' + p[0] + '~' + p[1] + '세<br><span class="s">받음 · 세금</span></td>' + cell(man(p[2]) + '<br>−' + man(p[3]), q ? man(q[2]) + '<br>−' + man(q[3]) : '') + '</tr>'; });
    h += '<tr><td><b>합계</b><br><span class="s">넣음 · 돌려받는 공제 · 받음 · 세금</span></td>' + cell(man(R.paid) + '<br>' + man(R.backTot) + '<br>' + man(R.pyTot) + '<br>−' + man(R.ptot), two ? man(Q.paid) + '<br>' + man(Q.backTot) + '<br>' + man(Q.pyTot) + '<br>−' + man(Q.ptot) : '') + '</tr></table>';
    if (two) { h += '<div class="nt">한 해 ' + man(R.xps + R.xirp) + ' 더 넣으면 — 넣는 돈 +' + man(Q.paid - R.paid) + ' · 돌려받는 공제 <b>+' + man(Q.backTot - R.backTot) + '</b> · 받는 돈 +' + man(Q.pyTot - R.pyTot) + ' · 연금 세금 +' + man(Q.ptot - R.ptot) + '</div>';
      if (Q.cr - R.cr < 0.5) h += '<div class="nt"><span class="no">⚠</span> 더 넣은 돈이 공제 한도(연금저축 600 · 합쳐서 900) 밖이라 공제는 늘지 않음 — 쌓이는 돈만 늚</div>';
      else if (Q.lost > R.lost + 0.5) h += '<div class="nt"><span class="no">⚠</span> 낼 세금(결정세액)보다 공제가 커져 더 넣은 몫 일부는 못 돌려받음</div>'; }
    return h + '<div class="s">월급 · 공제율 · 낼 세금은 지금 그대로 · 가정 수익률 ' + n(V.ret, 3) + '% · 세전 어림 · 받기 시작하면 그 계좌에는 더 못 넣음(그래서 넣는 동안 = 받기 시작 나이까지)</div>'; }

  function out() {
    var R = calc(V), el = $('m2dPenOut'); if (!el) return; var ag = $('m2dPenAge'); if (ag) { var bd = bday(V.birth); ag.textContent = bd ? '만 ' + ageAt(V.birth) + '세 · ' + bd[0] + '.' + ('0' + bd[1]).slice(-2) + '.' + ('0' + bd[2]).slice(-2) : String(V.birth || '').replace(/\D/g, '') ? '날짜 확인' : '—'; }
    var h = '<div class="three"><div>💳 월급에서 매달<b>' + man(R.month) + '</b>연 ' + man(R.put) + '</div><div>🧾 연말정산 돌려받음<b>' + man(R.back) + '</b>지방세 포함 · ' + (R.ratio * 100).toFixed(1) + '%</div><div>🧓 ' + R.st + '세부터 해마다<b>' + (R.P != null ? man(R.P) : '—') + '</b>' + (R.P != null ? R.yrs + '년 · 세전 어림' : '생년월일을 넣으면') + '</div></div>';
    h += '<h4>✔ 기본 점검</h4>' + R.checks.map(function (c) { return '<div class="nt"><span class="' + (c[0] ? 'ok">✅' : 'no">⚠') + '</span> ' + esc(c[1]) + '</div>'; }).join('');
    h += '<h4>🧾 연말정산 — 세액공제</h4><table>' +
      '<tr><td>공제 대상 금액<br><span class="s">연금저축 600 이내 ' + man(R.psA) + ' + IRP ' + man(+V.irp || 0) + (R.isaX ? ' + ISA 전환(' + (R.toPs ? '연금저축' : 'IRP') + ')' : '') + ' · 한도 ' + man(R.cap) + '</span></td><td class="r"><b>' + man(R.cr) + '</b></td></tr>' +
      '<tr><td>× 공제율 ' + R.rate + '% = 소득세에서 빠짐</td><td class="r">' + man(R.credit) + '</td></tr>' +
      (R.lost > 0 ? '<tr><td>낼 세금보다 커서 못 쓰는 몫</td><td class="r">−' + man(R.lost) + '</td></tr>' : '') +
      '<tr><td><b>돌려받는 돈</b><br><span class="s">지방소득세 10% 포함</span></td><td class="r"><b>' + man(R.back) + '</b></td></tr></table>' +
      (R.over > 0 ? '<div class="nt">공제 한도 밖으로 넣은 ' + man(R.over) + '은 올해 세액공제는 없음 — 다음 해 이후 금융회사에 「그해 납입액으로 전환」을 신청하면 그해 한도 안에서 공제받을 수 있고(시행령 §118의3), 그냥 두면 뺄 때 그 원금에는 세금이 없음(시행령 §40의3 — 공제 안 받은 돈이 먼저 나감)</div>' : '');
    if (R.step) h += '<div class="nt">' + (R.pol ? '👮 계급 따라 늘리기' : '📈 월급 오를 때마다 늘리기') + ' 켬 — 올해 월 ' + man(R.month) + '(연금저축 ' + man(R.ps) + (R.irp > 0 ? ' + 600 넘는 몫 IRP ' + man(R.irp) : '') + ') · 월급이 오르면 공제율이 바뀔 수 있음(지금 공제율로 셈)</div>';
    if (R.ph && R.ph.length) h += '<h4>' + (R.pol ? '👮 계급별' : '📈 단계별') + ' 월 납입</h4><table>' + R.ph.map(function (p) { return '<tr><td>' + esc(p[0]) + ' · ' + (Math.round(p[1] * 10) / 10) + '~' + (Math.round(p[2] * 10) / 10) + '년째</td><td class="r">월 ' + man(p[3]) + '</td></tr>'; }).join('') + '</table>';
    h += cmpHtml(R);
    if (R.F != null) {
      h += '<h4>🧓 노후 — ' + R.st + '세부터 받기(가정 수익률 ' + n(V.ret, 3) + '%)</h4>' + (R.ny5 ? '<div class="nt"><span class="no">⚠</span> 가입 5년이 안 된 채로 받기 시작하면 연금수령이 아님 — 5년 지나서부터</div>' : '') +
        '<table><tr><td>' + R.ny + '년 동안 넣은 원금</td><td class="r">' + man(R.paid) + '</td></tr><tr><td>그동안 연말정산에서 돌려받는 돈 합계<br><span class="s">지금 공제율 · 낼 세금 그대로 가정</span></td><td class="r">' + man(R.backTot) + '</td></tr><tr><td>' + R.st + '세 때 쌓인 돈(어림)</td><td class="r"><b>' + man(R.F) + '</b></td></tr>' +
        '<tr><td>' + R.yrs + '년 나눠 받으면 해마다</td><td class="r"><b>' + man(R.P) + '</b><br><span class="s">달 ' + man(R.P / 12) + '</span></td></tr>' +
        '<tr><td>받는 동안 세금 합계(어림)<br><span class="s">받는 해 나이로 5.5 · 4.4 · 3.3%(지방세 포함) · 공제받은 원금 + 수익에만' + (R.TF0 > 0 ? ' · 공제 안 받은 원금 ' + man(R.TF0) + '이 먼저 나가 앞 해는 세금이 적음' : '') + '</span></td><td class="r">' + man(R.ptot) + '<br><span class="s">첫해 ' + man(R.pt1) + ' · 많은 해 ' + man(R.ptmax) + '</span></td></tr></table>' +
        (R.ovY ? '<div class="nt"><span class="no">⚠</span> ' + R.ovY + '개 해에 연금수령한도(평가액 ÷ (11 − 연금수령연차) × 120%)를 넘어 모두 ' + man(R.ovSum) + '이 연금외수령(16.5%) — 나눠 받는 해를 늘리면 줄어듦 · 11년차부터는 한도 없음</div>' : '<div class="nt"><span class="ok">✅</span> 해마다 연금수령한도 안</div>') +
        (R.imax > 1500 ? '<div class="nt"><span class="no">⚠</span> 세금이 붙는 사적연금 소득이 연 1,500만 넘는 해가 있음(많은 해 ' + man(R.imax) + ') — 그 해는 종합과세 또는 16.5% 분리과세 중 고름(§64의4)</div>' : '<div class="nt"><span class="ok">✅</span> 세금이 붙는 사적연금 소득이 해마다 1,500만 이하 — 분리과세로 끝낼 수 있음(원하면 합산 · §14③9)</div>') +
        brHtml(R) +
        '<h4>🚪 ' + R.q + '년 뒤 중도 해지하면' + (R.qCut ? ' <span class="s">(연금 받기 전까지로 줄임)</span>' : '') + '</h4><table><tr><td>그동안 돌려받은 공제(같은 조건 가정)</td><td class="r">' + man(R.qback) + '</td></tr><tr><td>해지 때 내는 세금<br><span class="s">공제받은 원금 + 수익 × 16.5%(기타소득)</span></td><td class="r">−' + man(R.qtax) + '</td></tr><tr><td><b>남는 효과</b></td><td class="r"><b>' + man(R.qback - R.qtax) + '</b></td></tr></table>' +
        '<div class="nt">천재지변 · 사망 · 해외이주 · 본인·부양가족 3개월 이상 요양 · 재난으로 15일 이상 입원 · 파산·개인회생 · 본인 의료비로 빼면 16.5% 대신 연금소득세(3.3~5.5%) — 사유가 확인된 날부터 6개월 안에 서류(시행령 §20의2)</div>';
    }
    var ag0 = ageAt(V.birth), gi = ag0 == null ? -1 : ag0 < 30 ? 0 : ag0 < 40 ? 1 : ag0 < 50 ? 2 : 3;
    h += '<h4>📖 나이대별로 알아 둘 것</h4>' + AGE.map(function (g, i) { return '<details' + (i === gi ? ' open' : '') + '><summary>' + (i === gi ? '👉 ' : '') + esc(g[0]) + '</summary><ul>' + g[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>'; }).join('') +
      '<details><summary>모든 나이 공통</summary><ul>' + COMMON.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
    h += '<h4>⚖ 연금저축 · IRP 차이</h4><table>' +
      '<tr><td>공제 한도</td><td>연금저축 600 · 합쳐서 900</td></tr>' +
      '<tr><td>중간에 빼기</td><td>연금저축 = 언제든(공제분·수익 16.5%) · IRP = 무주택 주택 구입·전세보증금(1회)·6개월 이상 요양·파산·재난 등 사유가 있어야(없으면 해지)</td></tr>' +
      '<tr><td>담을 수 있는 것</td><td>IRP 는 위험자산 70%까지 · 주식은 펀드·ETF 로만(근퇴법 시행규칙 §10) · 연금저축은 이 제한 없음</td></tr>' +
      '<tr><td>누가</td><td>연금저축 = 누구나 · IRP = 직장인·자영업자·공무원·군인·교직원 등(근퇴법 시행령 §17)</td></tr>' +
      '<tr><td>받기</td><td>둘 다 55세 이후 · 가입 5년 지나서 · IRP 연금은 5년 이상 나눠</td></tr>' +
      '<tr><td>맞벌이</td><td>사람마다 따로 · 각자 자기가 낼 세금 안에서</td></tr><tr><td>돌려받는 때</td><td>다음 해 2월분 급여 때 연말정산(소득세법 §137) · 빠뜨리면 5월 종합소득세 신고</td></tr></table>';
    h += '<p class="s">규칙 기준일 ' + BASE + ' · 출처 소득세법 §59의3·§14·§64의4·§129·§137 · 같은 법 시행령 §20의2·§40의2·§40의3·§118의3 · 근로자퇴직급여 보장법 시행령 §2·§17·§18 · 시행규칙 §10 (국가법령정보센터 원문 · 2027년 시행예정 판과 맞대 봄 — 연금 조문 바뀜 없음). 노후 금액은 <b>가정 수익률로 쌓은 어림이고 세전</b>입니다. 사적연금이 건강보험료에 잡히는지는 미확인. <b>어느 상품에 넣으라는 권유가 아니라 넣는 금액에 따라 세금이 어떻게 달라지는지의 계산입니다 — 판단은 본인.</b> 넣은 값은 이 기기에만 남습니다.</p>';
    el.innerHTML = h; var tp = $('m2dPenTop'); if (tp) tp.innerHTML = '돌려받는 돈 <b>' + man(R.back) + '</b> · 매달 ' + man(R.month) + (R.P != null ? ' · ' + R.st + '세부터 해마다 ' + man(R.P) : '') + ' <span class="s">결과 ↓</span>'; }

  function box() { var el = $('m2dPen'); if (el) return el; css(); el = document.createElement('div'); el.id = 'm2dPen'; el.setAttribute('aria-label', '세액공제 점검'); document.body.appendChild(el);
    el.innerHTML = '<button class="x">✕ 닫기</button><h3>🪙 연금저축 · IRP 세액공제</h3><div class="s">월급에서 얼마를 넣으면 연말정산에 얼마가 돌아오고, 노후에 얼마를 받는지 — 법령 원문 기준으로 따집니다</div><div class="stk" id="m2dPenTop"></div>' + form() + '<div id="m2dPenOut"></div><button class="x" style="position:static;width:100%;margin-top:8px">✕ 닫기</button>';
    el.addEventListener('click', function (e) { e.stopPropagation(); var pb = e.target.closest('.pbr'); if (pb) { [['start', pb.getAttribute('data-st')], ['yrs', pb.getAttribute('data-yrs')]].forEach(function (q) { V[q[0]] = q[1]; var f = el.querySelector('[data-k="' + q[0] + '"]'); if (f) f.value = q[1]; }); save(); out(); return; }
      if (e.target.closest('.x')) el.classList.remove('on'); else if (e.target.closest('#m2dPenTop')) $('m2dPenOut').scrollIntoView({ behavior: 'smooth' }); });
    function upd(e) { var t = e.target, k = t.getAttribute && t.getAttribute('data-k'); if (!k) return; if (k === 'job' && e.type === 'change') { var pr = el.querySelector('[data-k="promo"]'); if (pr && (V.promo === PROMO.gen || V.promo === PROMO.police || !V.promo)) { V.promo = PROMO[t.value] || PROMO.gen; pr.value = V.promo; } }
      if (k === 'mpay' && t.value !== '' && isFinite(+t.value)) { V.pay = String(Math.round(+t.value * 12)); var pf = el.querySelector('[data-k="pay"]'), pm = el.querySelector('[data-man="pay"]'); if (pf) pf.value = V.pay; if (pm) pm.textContent = '= ' + man(+V.pay); }
      V[k] = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.value; var m = el.querySelector('[data-man="' + k + '"]'); if (m) m.textContent = t.value !== '' ? '= ' + man(+t.value) : ''; save(); out(); }
    el.addEventListener('input', upd); el.addEventListener('change', upd);
    return el; }
  function open() { var el = box(); el.classList.add('on'); out(); }
  window.TGPen = { open: open, calc: calc };
})();
