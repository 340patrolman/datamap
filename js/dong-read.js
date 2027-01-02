/* 데이터 압축지도 — 📖 동네 읽기 (v2.468.0 시험판 · 2027-01-02 · 형님 「동 파악이되는 과정을 영상으로 보여줘 … 데이터를 보고 유추할수 있고 유추된 내옹도 쓰고 종합적으로 분석까지 해줘 원본 데이터지도에도 적용해주고」)
   읍·면·동 카드 맨 위. ① 자료가 하나씩 쌓이는 움직이는 장면 ② 종합 ③ 자료와 「미루어 보면」을 나란히. 아래의 숫자 줄은 하나도 빼지 않는다.
   값은 그 동의 프로필(profile.json) 하나에서만 온다(+ 서울 상권분석 1년 개업·폐업). 없는 자료의 장면과 글은 만들지 않고, 무엇이 없는지 끝에 적는다.
   미루어 본 글은 늘 그 숫자 바로 옆에 둔다. 사람을 나이·성별·소득으로 단정하거나 깎아내리는 글, 범죄를 짐작하는 글은 쓰지 않는다.
   「많다·적다」의 금 = 전국 3,558개 동(생활인구·카드 매출은 서울 동끼리, 타고 내림은 서울·경기)의 위아래 10~20% 자리. */
(function () {
  'use strict';
  var num = function (v) { return Math.round(v).toLocaleString(); }, f1 = function (v) { return (Math.round(v * 10) / 10).toLocaleString(); }, pc = function (v) { return Math.round(v) + '%'; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var jo = function (w, a, b) { var c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  var hr = function (h) { return h === 0 ? '밤 12시' : h < 6 ? '새벽 ' + h + '시' : h < 12 ? '아침 ' + h + '시' : h === 12 ? '낮 12시' : h < 18 ? '오후 ' + (h - 12) + '시' : h < 21 ? '저녁 ' + (h - 12) + '시' : '밤 ' + (h - 12) + '시'; };
  var AGN = ['열 살 아래', '10대', '20대', '30대', '40대', '50대', '60대', '70대', '80대', '90대'];
  var KIND = { '음식': '음식점', '소매': '물건 파는 가게', '과학·기술': '전문 사무실', '교육': '학원', '수리·개인': '미용·수리점', '부동산': '부동산', '시설관리·임대': '시설관리·임대', '예술·스포츠': '운동·여가', '보건의료': '병원·약국', '숙박': '숙박' };
  var BAND = [['0~6시', '새벽'], ['6~11시', '아침'], ['11~14시', '점심'], ['14~17시', '오후'], ['17~21시', '저녁'], ['21~24시', '밤']];
  function g(v) { for (var i = 1; i < arguments.length; i++) { v = v == null ? null : v[arguments[i]]; if (v == null) return null; } return v; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function obj(o) { return Object.keys(o || {}).map(function (k) { return o[k] || 0; }); }

  /* 자료 → 장면과 글 · v = 프로필의 동 한 칸 · c = { name, st 서울 개업·폐업 } */
  function read(v, c) {
    v = v || {}; c = c || {};
    var T = g(v, '주민', '계'), km = v['넓이_km2'], S = [], miss = [], tg = window.TGSayT, N = c.name || v['이름'] || '이곳', rural = /[읍면]$/.test(N);
    var sh = v['가게(상가업소)'] || {}, kind = Object.keys(sh['대분류'] || {}).map(function (k) { return [k, sh['대분류'][k]]; }).sort(function (x, y) { return y[1] - x[1]; }), sg = v['가구·주택·사업체(SGIS)'] || {};
    if (!T || T < 300) return { small: 1, n: N, t: '주민이 아주 적은 곳이에요', p: (T ? '주민이 ' + num(T) + '명' : '주민 수가 나오지 않는 곳') + '이라, 숫자 하나가 조금만 바뀌어도 모양이 크게 달라져요. 그래서 미루어 보지 않고 자료만 아래에 그대로 두었어요.' };
    var a = obj(g(v, '주민', '연령10세')).slice(0, 10), am = obj(g(v, '주민', '연령10세_남')).slice(0, 10), aw = obj(g(v, '주민', '연령10세_여')).slice(0, 10), A = sum(a) || 1, share = function (i, j) { return sum(a.slice(i, j + 1)) / A * 100; };
    var live = v['머무는 사람(생활인구)'], wd = live && live['평일 시간대(0~23시)'], we = live && live['주말 시간대(0~23시)'], wk = live && live['주말÷평일(하루 합)'], dn = live && live['낮(11~14시)÷새벽(1~3시)'];
    var job = sg['종사자'] != null ? sg['종사자'] / T : null, hh = sg['인구÷가구'], mv = v['이동(대중교통)'], cd = v['카드 매출(추정)'], fa = v['시설(250m 칸 합 · 근사)'] || {}, hs = v['집값(실거래)'];
    var m = tg.met({ age: a, shop: sh['계'], wd: wd, job: job, km: km }), hd = tg.head({ lv: 'dong' }, m), rk = function (k) { var p = m && m[k] != null ? tg.top('dong', k, m[k]) : null; return p; };
    var rw = function (p) { return p < 1 ? '위에서 1% 안' : '위에서 ' + Math.round(p) + '%\u2060쯤'; };
    var R = { old: rk('old'), kid: rk('kid'), teen: rk('teen'), young: rk('young'), shop: rk('shop'), dens: rk('dens') };
    var ageK = ['young', 'kid', 'teen', 'old'].filter(function (k) { return R[k] <= 25; }).sort(function (x, y) { return R[x] - R[y]; })[0] || null;
    var push = function (k, l, chip, f, gs, d) { S.push({ k: k, l: l, chip: chip, f: f.filter(Boolean), g: gs || null, d: d || {} }); };

    /* 1 사람 */
    var D = km ? T / km : null, dtx = D == null ? '' : '1km²에 ' + (D >= 10 ? num(D) : f1(D)) + '명꼴이에요.';
    push('pop', '사는 사람', num(T) + '명', ['<b>' + num(T) + '명</b>이 살아요.', km ? '넓이는 ' + f1(km) + 'km², ' + dtx : ''], D == null ? null : R.dens <= 20 ? '집이 빽빽하게 모여 있어 걸어서 오가는 사람이 많을 만해요.' : R.dens >= 80 ? '집과 집 사이가 멀어 차로 다니는 일이 많을 만해요.' : null);
    /* 2 남녀 */
    var M = g(v, '주민', '남'), W = g(v, '주민', '여'), wp = W / (M + W) * 100, sgap = null, hi = null;
    if (M && W) { var dir = W >= M ? 1 : -1, gp = a.map(function (_, i) { return ((aw[i] || 0) - (am[i] || 0)) * dir; }), gi = gp.indexOf(Math.max.apply(null, gp)), off = Math.abs(wp - 50); hi = gi;
      if (off < 1) sgap = null; else if (dir > 0) sgap = gi >= 6 ? '나이가 들수록 여자가 많아지는 전국의 흐름과 같은 모양이에요.' : gi >= 2 && gi <= 3 && hh && hh <= 2.06 ? '한 집에 ' + f1(hh) + '명꼴인 것과 이어 보면 혼자 사는 젊은 집이 섞여 있을 만해요.' : null;
      else sgap = off >= 2.5 && gi === 2 ? '기숙사나 숙소처럼 여럿이 함께 지내는 곳이 있을 때 이런 모양이 나와요.' : off >= 2 && gi >= 3 && gi <= 5 && job >= 0.6 ? '일터가 가까운 곳에서 흔히 보이는 모양이에요. 일하는 사람이 주민의 ' + f1(job) + '배예요.' : null;
      push('sex', '남녀', off < 1 ? '남녀 반반' : (dir > 0 ? '여자 ' : '남자 ') + pc(dir > 0 ? wp : 100 - wp), [off < 1 ? '여자와 남자가 <b>거의 반반</b>이에요.' : '여자 <b>' + pc(wp) + '</b>, 남자 <b>' + (100 - Math.round(wp)) + '%</b>예요.', off < 1 ? '' : '차이는 ' + (gi ? AGN[gi] : '열 살 아래') + '에서 가장 크게 나요.'], sgap, { w: wp }); }
    /* 3 나이 */
    var pk = a.indexOf(Math.max.apply(null, a)), y2 = share(2, 3), o6 = share(6, 9), k0 = share(0, 0), t1 = share(1, 1);
    push('age', '나이', (pk ? AGN[pk] : '아이') + ' 최다', ['<b>' + jo(pk ? AGN[pk] : '열 살 아래 아이', '이', '가') + '</b> ' + pc(a[pk] / A * 100) + '로 가장 많아요.', '20~30대 ' + pc(y2) + ', 60세 이상 ' + pc(o6) + ', 열 살 아래 ' + pc(k0) + '예요.'],
      { young: '20~30대 비중이 전국 동네 가운데 ' + rw(R.young) + '이에요. ' + (hh && hh <= 2.06 ? '한 집에 ' + f1(hh) + '명꼴인 것과 이어 보면 작은 집을 찾는 사람이 많을 만해요.' : '카페와 운동, 배움터처럼 젊은 층이 자주 쓰는 곳이 잘 쓰일 만해요.'), kid: '아이 비중이 전국 동네 가운데 ' + rw(R.kid) + '이라, 어린이집과 놀이터, 소아과를 찾는 집이 많을 만해요.', teen: '10대 비중이 전국 동네 가운데 ' + rw(R.teen) + '이라, 학교와 학원이 끝나는 때에 학생이 많이 오갈 만해요.', old: '60세 이상 비중이 전국 동네 가운데 ' + rw(R.old) + '이라, 병원과 약국, 가까운 가게가 요긴할 만해요.' }[ageK] || (o6 >= 40 ? '열 명 가운데 ' + f1(o6 / 10) + '명이 60세 이상이라, 병원과 약국, 가까운 가게가 요긴할 만해요.' : '한 나이대에 크게 치우치지 않아, 여러 나이대가 함께 사는 동네로 보여요.'), { a: a, pk: pk });
    /* 4 하루 — 생활인구가 있으면 그것, 없으면 일하는 사람 수 */
    var work = dn != null ? dn >= 1.3 : job != null && job >= 1.2, home = dn != null ? dn <= 0.85 : job != null && job <= 0.35, visit = wk != null && wk >= 1.07 && dn >= 1.05;
    if (wd && wd.length === 24) { var top = Math.max.apply(null, wd), th = wd.indexOf(top), dawn = (wd[1] + wd[2] + wd[3]) / 3;
      push('day', '하루', work ? '낮에 ' + f1(dn) + '배' : home ? '낮에 비는 편' : '낮밤 비슷', ['평일에는 ' + hr(th) + '에 <b>' + num(top) + '명</b>으로 가장 많아요.', '가장 적은 때는 ' + hr(wd.indexOf(Math.min.apply(null, wd))) + '예요. 낮(11~14시)은 새벽의 ' + f1(dn) + '배, 주말은 평일의 ' + pc(wk * 100) + '예요.' + (job != null ? ' 이곳 일터에서 일하는 사람은 주민의 ' + f1(job) + '배예요.' : '')],
        work ? (wk < 0.95 ? '평일 낮에 늘고 주말에 줄어드니, 일하거나 배우러 오는 사람이 많은 곳으로 보여요.' : '주말에도 평일만큼 모이니, 일만이 아니라 놀거나 사러도 오는 곳으로 보여요.') : home ? '낮에 줄었다가 밤에 다시 차니, 아침에 나갔다 저녁에 돌아오는 집이 많은 동네로 보여요.' : job != null && job < 0.8 ? '낮에도 사람 수가 크게 줄지 않아, 낮에도 머무는 사람이 있는 집 동네로 보여요.' : '낮과 밤의 사람 수가 비슷해, 사는 곳과 일하는 곳이 섞인 동네로 보여요.', { wd: wd, we: we, th: th }); }
    else if (job != null) { push('job', '일하는 사람', '일하는 사람 ' + f1(job) + '배', ['이곳 일터에서 <b>' + num(sg['종사자']) + '명</b>이 일해요.', '주민의 ' + f1(job) + '배예요. 가게와 회사처럼 등록된 일터만 센 수예요.'],
      work ? '주민보다 일하는 사람이 많아, 낮에 밖에서 들어오는 사람이 많을 만해요.' : home ? (rural ? '농사처럼 등록된 일터가 아닌 일은 이 수에 없어요. 그래서 일하는 사람이 적은 곳이라고 말할 수는 없어요.' : '동네 안의 일터가 적어, 아침에 밖으로 나가는 주민이 많을 만해요.') : job < 0.8 ? '일하는 사람보다 사는 사람이 많은, 집이 더 많은 곳으로 보여요.' : '사는 곳과 일하는 곳이 섞인 동네로 보여요.', { job: job, n: sg['종사자'], T: T }); }
    if (!wd) miss.push('시간마다 머무는 사람 수(서울만 있어요)');
    /* 5 가게 */
    var n = sh['계'], kp = function (k) { return n ? (g(sh, '대분류', k) || 0) / n * 100 : 0; }, K1 = kind[0];
    if (n && K1) { var st = c.st, gk = n < 30 ? null : K1[0] === '과학·기술' ? '법무, 세무, 설계 같은 사무실이 많아 일하러 모이는 동네로 보여요.' : kp('숙박') >= 15.8 ? '숙박이 ' + pc(kp('숙박')) + '로 많은 편이라, 묵어가는 손님이 있는 곳으로 보여요.' : kp('교육') >= 11.5 ? '학원이 ' + pc(kp('교육')) + '로 많은 편이라, 오후와 저녁에 학생이 많이 오갈 만해요.' : R.shop <= 20 ? '주민 수에 비해 가게가 많아, 밖에서 오는 손님도 있는 것으로 보여요.' : R.shop >= 80 ? '주민 수에 비해 가게가 적어, 다른 동네로 사러 나가는 일이 많을 만해요.' : '사는 사람이 쓰는 동네 가게가 고루 있는 것으로 보여요.';
      push('shop', '가게', '가게 ' + num(n) + '곳', ['가게가 <b>' + num(n) + '곳</b>, 주민 천 명에 ' + num(m.shop) + '곳꼴이에요.', jo(KIND[K1[0]] || K1[0], '이', '가') + ' ' + pc(kp(K1[0])) + '로 가장 많아요.' + (st && st.op + st.cl > 0 ? ' 최근 1년에 ' + num(st.op) + '곳이 열고 ' + num(st.cl) + '곳이 닫았어요.' : '') + (st && st.now && Math.abs(st.now - n) > n * 0.02 ? ' 아래에 나오는 ' + num(st.now) + '곳은 서울시가 100가지 업종만 센 수라 이 수와 달라요.' : '')], gk, { k: kind.slice(0, 5).map(function (x) { return [KIND[x[0]] || x[0], x[1]]; }) }); }
    /* 6 매출(서울) */
    var ct = cd && cd['시간대 비중%'], cw = cd && cd['요일 비중%'], wknd = cw ? (cw['토'] || 0) + (cw['일'] || 0) : null, bi = 0, lunch = false, night = false, we9 = false;
    if (ct && cw && cd['건수'] >= 3000) { var bv = BAND.map(function (b) { return ct[b[0]] || 0; }); bi = bv.indexOf(Math.max.apply(null, bv)); lunch = bv[2] >= 28; night = bv[5] >= 11.9; we9 = wknd >= 27; var i1 = g(cd, '업종 상위', 0);
      push('pay', '카드 매출', BAND[bi][1] + '에 ' + pc(bv[bi]), ['카드 매출은 <b>' + BAND[bi][1] + '(' + BAND[bi][0] + ')</b>에 ' + pc(bv[bi]) + '로 가장 많아요.', '토·일을 합치면 ' + pc(wknd) + '예요.' + (i1 ? ' 가장 많이 팔린 업종은 ' + i1['업종'] + '(' + pc(i1['비중%']) + ')' + (/[가-힣]$/.test(i1['업종']) ? '이에요.' : '예요.') : '')],
        lunch && wknd <= 20 ? '점심에 몰리고 주말에 줄어, 일하는 사람들의 평일 점심이 큰 몫으로 보여요.' : night ? '밤 9시가 넘어도 ' + pc(bv[5]) + '가 팔려, 밤에 찾는 손님이 많은 곳으로 보여요.' : we9 ? '주말 몫이 서울 동네 가운데 큰 편이라, 쉬는 날 찾는 손님이 많은 곳으로 보여요.' : lunch ? '점심 몫이 서울 동네 가운데 큰 편이라, 낮에 드나드는 손님이 많은 곳으로 보여요.' : bv[4] >= 31.6 ? '저녁 몫이 큰 편이라, 집에 돌아와 먹고 장 보는 손님이 많은 곳으로 보여요.' : '하루와 요일에 고루 나뉘어, 한때에만 기대지 않는 것으로 보여요.', { b: bv, bi: bi }); }
    else miss.push(cd ? '카드 매출(건수가 적어 뺐어요)' : '시간마다 카드 매출(서울만 있어요)');
    /* 7 오가는 길 */
    var PL = mv && (mv['역'] || []).length ? '역과 정류장' : '정류장', io = mv && mv['아침(7~9시) 하차÷승차'], ride = mv ? (mv['버스 하루 승차'] || 0) + (mv['역 하루 승차'] || 0) : 0, stn = mv && mv['역'] || [], kids = (fa['학교'] || 0) + (fa['유치원'] || 0) + (fa['어린이집'] || 0);
    if (mv && ride >= 1000 && io) push('move', '오가는 길', stn.length ? stn[0].replace(/\(.*/, '') + '역' + (stn.length > 1 ? ' 등 ' + stn.length + '곳' : '') : '정류장 ' + mv['정류장'] + '곳', [(stn.length ? '지하철역 ' + stn.length + '곳(' + stn.slice(0, 3).map(function (x) { return x.replace(/\((.*)\)/, ' $1'); }).join(', ') + ')과 ' : '') + '버스 정류장 ' + num(mv['정류장']) + '곳에서 하루 <b>' + num(ride) + '번</b> 타요.', '아침 7~9시에 내리는 사람이 타는 사람의 ' + f1(io) + '배예요.'],
      io >= 1.25 ? '아침에는 들어오는 사람으로, 저녁 ' + String(mv['승차 많은 때'] || '18시').replace('시', '') % 12 + '시 무렵에는 나가는 사람으로 ' + PL + '이 붐빌 만해요.' : io <= 0.6 ? '아침에는 나가는 사람으로, 저녁에는 돌아오는 사람으로 ' + PL + '이 붐빌 만해요.' : '들어오는 사람과 나가는 사람이 비슷해, 아침저녁으로 양쪽이 다 붐빌 만해요.', { io: io });
    else { var fl = [['학교', '학교'], ['유치원', '유치원'], ['어린이집', '어린이집'], ['경로당', '경로당'], ['학원', '학원'], ['주차장', '주차장']].filter(function (x) { return fa[x[0]]; }); miss.push('역과 정류장에서 타고 내린 수' + (mv ? '(적어서 뺐어요)' : '(서울·경기만 있어요)'));
      if (fl.length) push('fac', '가까운 곳', fl.slice(0, 2).map(function (x) { return x[1] + ' ' + fa[x[0]]; }).join(', '), [fl.map(function (x) { return x[1] + ' <b>' + num(fa[x[0]]) + '곳</b>'; }).join(', ') + '이 있어요.', '지도를 잘게 나눈 칸으로 세어 둘레에서 조금 어긋날 수 있어요.'], (fa['경로당'] || 0) >= 15 ? '경로당이 마을마다 있어, 낮에 걸어서 오가는 어르신을 자주 만날 만해요.' : kids >= 6 ? '아이들이 다니는 곳이 많아, 학교를 오가는 때에 길을 건너는 아이가 많을 만해요.' : null, { f: fl.map(function (x) { return [x[1], fa[x[0]]]; }) }); }
    /* 8 집 */
    if (hh || hs) { var ty = ['아파트', '오피스텔', '연립다세대'].filter(function (k) { return g(hs, k, '매매 건수') >= 10 && g(hs, k, '매매 평당_만원(전용)'); }).sort(function (x, y) { return hs[y]['매매 건수'] - hs[x]['매매 건수']; })[0], rn = 0, js = 0; ['아파트', '오피스텔', '연립다세대'].forEach(function (k) { rn += g(hs, k, '월세 건수') || 0; js += g(hs, k, '전세 건수') || 0; }); var rp = rn + js >= 50 ? rn / (rn + js) * 100 : null;
      push('home', '집', hh ? '한 집 ' + f1(hh) + '명' : (ty + ' 거래'), [hh ? '한 집에 평균 <b>' + f1(hh) + '명</b>이 살아요.' : '', ty ? jo(ty === '연립다세대' ? '빌라' : ty, '은', '는') + ' 전용 면적 한 평에 ' + num(hs[ty]['매매 평당_만원(전용)']) + '만 원에 사고팔렸어요(2년 ' + num(hs[ty]['매매 건수']) + '건).' : '', rp != null ? '빌리는 계약 가운데 월세가 ' + pc(rp) + '예요.' : ''],
        hh && hh <= 1.97 ? '혼자 또는 둘이 사는 집이 많은 동네로 보여요.' : hh && hh >= 2.48 ? '식구가 여럿인 집이 많은 동네로 보여요.' : rp != null && rp >= 62 ? '월세 계약이 많아, 이사로 들고 나는 집이 잦을 만해요.' : null, { hh: hh }); }
    if (!hs) miss.push('집 실거래');

    /* 종합 — 위에서 이미 본 숫자만 엮는다 */
    var hub = /읍$/.test(N) && R.shop <= 30 && kids >= 6, inn = n >= 30 && kp('숙박') >= 15.8, olds = R.old <= 25 || o6 >= 40, quiet = R.dens >= 75, ttl =
      work && R.young <= 20 && pk >= 2 && pk <= 3 ? '낮에는 일터, 밤에는 젊은 집 동네' : work && visit ? '일하러도 놀러도 모이는 동네' : work && we9 && R.shop <= 20 ? '평일에는 일하러, 주말에는 놀러 오는 동네' : work && job != null && job < 0.8 ? '낮이면 사람이 모이는 집 동네' : work ? (T >= 10000 ? '일터와 집이 함께 있는 동네' : '낮이면 사람이 모이는 일터 동네')
      : dn != null && !home && ct && cw && cd['건수'] >= 3000 && (night || we9) ? (night ? '밤늦게까지 손님이 이어지는 동네' : '주말 손님이 더해지는 동네')
      : inn && olds ? '어르신이 많이 살고 손님이 묵어가는 곳' : inn ? '손님이 묵어가는 곳' : hub ? '둘레 마을의 중심이 되는 읍' : olds && quiet ? '어르신이 많이 사는 한적한 마을' : ageK === 'kid' ? '다른 동네보다 아이가 많은 동네' : ageK === 'young' ? (pk >= 2 && pk <= 3 ? '젊은 집이 많은 동네' : '다른 동네보다 20~30대가 많은 동네') : ageK === 'teen' ? '다른 동네보다 10대가 많은 동네' : olds ? '어르신이 많이 사는 동네'
      : job != null && job >= 1.2 ? '일터와 집이 함께 있는 동네' : home && !rural ? '아침에 나갔다 저녁에 모이는 집 동네' : job == null || job >= 0.8 ? '사는 곳과 일하는 곳이 섞인 동네' : '여러 나이대가 고루 사는 집 동네';
    var GP = { young: [2, 3], kid: [0, 0], teen: [1, 1], old: [6, 9] }[ageK];
    var w = [], b = [], r = [];
    /* 결론이 먼저, 까닭이 되는 숫자는 그 뒤 — 결론의 조건은 모두 위에서 잰 값이다 */
    var pay = !!(ct && cw && cd['건수'] >= 3000), calm = wd && wd[21] / Math.max.apply(null, wd) < 0.75 && wk < 0.95, eve = pay && bv[4] >= 31.6, ans =
      work ? (pay && lunch && wknd <= 20 && calm ? '낮에 일하러 와서 점심에 가장 많이 사고, 밤과 주말에는 사람이 줄어드는 동네로 보여요.' : pay && we9 && R.shop <= 20 ? '평일에는 일하러 오는 사람이, 주말에는 놀러 오는 사람이 채우는 동네로 보여요.' : pay && night ? '낮에는 일하러, 밤에는 먹고 즐기러 오는 사람이 이어지는 동네로 보여요.' : calm ? '낮에 밖에서 들어온 사람으로 찼다가, 밤과 주말에는 사는 사람의 동네로 돌아가는 곳으로 보여요.' : '낮이면 일하러 들어오는 사람이 많은 동네로 보여요.')
      : dn != null && home ? (eve ? '아침에 나갔다 저녁에 돌아와, 동네에서 먹고 장 보는 집 동네로 보여요.' : pay && night ? '낮에는 나갔다가 밤에 다시 북적이는 집 동네로 보여요.' : '낮에는 밖으로 나갔다가 저녁에 돌아와 지내는 집 동네로 보여요.')
      : dn != null ? (pay && night ? '낮에도 사람이 남아 있고, 밤늦게까지 손님이 이어지는 동네로 보여요.' : pay && we9 ? '사는 사람에 주말 손님이 더해지는 동네로 보여요.' : '사는 사람이 낮에도 머물며 동네 가게를 쓰는 곳으로 보여요.')
      : inn ? (olds ? '어르신이 많이 사는 마을에 묵어가는 손님이 더해지는 곳으로 보여요.' : '사는 사람에 묵어가는 손님이 더해지는 곳으로 보여요.')
      : hub ? '둘레 마을에서도 가게와 학교를 쓰러 오는, 이 고장의 중심으로 보여요.'
      : olds && quiet ? (R.shop >= 50 ? '어르신이 많이 사는 한적한 마을이고, 필요한 것은 가까운 읍내나 시내에 기대는 것으로 보여요.' : '어르신이 많이 사는 한적한 마을이지만, 지나는 사람이 들를 가게는 있는 곳으로 보여요.')
      : ageK === 'kid' || ageK === 'teen' ? '아이 키우는 집이 많고, 하루가 학교와 집을 중심으로 도는 동네로 보여요.' : job != null && job <= 0.35 && !rural ? '일터는 다른 동네에 두고, 살러 모인 집 동네로 보여요.' : olds ? '어르신이 많이 사는, 집이 중심인 동네로 보여요.' : R.shop <= 20 ? '사는 사람보다 넓은 범위의 손님이 가게를 쓰러 오는 동네로 보여요.' : job >= 0.8 ? '사는 사람과 일하는 사람이 함께 쓰는 동네로 보여요.' : '사는 사람이 주로 쓰는, 집이 중심인 동네로 보여요.';
    w.push('<b>' + ans + '</b>');
    if (wd) { var tr = Math.max.apply(null, wd) / T; w.push(work ? hr(wd.indexOf(Math.max.apply(null, wd))) + '에는 사는 사람의 ' + f1(tr) + '배가 모이고, 주말에는 평일의 ' + pc(wk * 100) + (wk < 0.95 ? '만' : '가') + ' 있어요.' : home ? '낮에는 새벽의 ' + pc(dn * 100) + '만 남아요.' : '낮 사람 수가 새벽의 ' + f1(dn) + '배로 크게 다르지 않아요.'); }
    else if (job != null && !(rural && job <= 0.35)) w.push('이곳에서 일하는 사람은 주민의 ' + f1(job) + '배예요.');
    if (!wd && R.shop <= 30) w.push('가게는 주민 천 명에 ' + num(m.shop) + '곳으로 전국 ' + rw(R.shop) + '이에요.');
    w.push(ageK ? '사는 사람만 보면 ' + { young: '20~30대가 ' + pc(y2), kid: '열 살 아래 아이가 ' + f1(k0) + '%', teen: '10대가 ' + f1(t1) + '%', old: '60세 이상이 ' + pc(o6) }[ageK] + '로, 전국 3,558개 동 가운데 ' + rw(R[ageK]) + '이에요.' + (GP && (pk < GP[0] || pk > GP[1]) ? ' 이 동네 안에서만 세면 ' + jo(pk ? AGN[pk] : '열 살 아래 아이', '이', '가') + ' 가장 많아요.' : '') : olds ? '60세 이상이 ' + pc(o6) + '예요.' : '나이대는 전국의 가운데쯤이에요.');
    if (pay) { b.push(lunch && wknd <= 20 ? '그래서 장사는 평일 점심에 기대기 쉬워요. 토·일 매출이 합쳐 ' + pc(wknd) + '라, 주말에도 열지는 따로 셈해 보면 좋아요.' : night ? '그래서 늦은 시간이 기회예요. 밤 9시 뒤 매출이 ' + pc(ct['21~24시']) + '라, 몇 시까지 열지 먼저 따져 보면 좋아요.' : we9 ? '그래서 주말을 놓치기 아까워요. 토·일 매출이 ' + pc(wknd) + '라, 쉬는 날은 평일로 두는 쪽을 먼저 따져 보면 좋아요.' : '장사는 ' + BAND[bi][1] + '이 가장 커요(' + pc(bv[bi]) + '). 그때 일손을 먼저 맞춰 보면 좋아요.'); }
    else b.push('매출 자료가 없는 곳이라 얼마나 팔리는지는 말할 수 없어요.');
    if (n) b.push(R.shop <= 20 ? '주민 천 명에 가게가 ' + num(m.shop) + '곳(전국 ' + rw(R.shop) + ')이라, 같은 업종이 몇 곳인지 먼저 세어 보세요.' : R.shop >= 80 ? '주민 천 명에 가게가 ' + num(m.shop) + '곳으로 적은 편이에요. 겨룰 곳은 적지만 찾는 사람도 적을 수 있어요.' : '주민 천 명에 가게가 ' + num(m.shop) + '곳' + (R.shop >= 35 && R.shop <= 65 ? '으로 전국의 가운데쯤이에요.' : ' 있어요(전국 ' + rw(R.shop) + ').'));
    if (c.st && c.st.op + c.st.cl > 0) b.push(c.st.cl > c.st.op * 1.1 ? '최근 1년은 닫은 곳이 연 곳보다 많아요.' : c.st.op > c.st.cl * 1.1 ? '최근 1년은 연 곳이 닫은 곳보다 많아요.' : '');
    if (mv && ride >= 1000 && io) r.push(io >= 1.25 ? '일하러 오가는 아침 ' + String(mv['하차 많은 때'] || '8시').replace('시', '') % 12 + '시와 저녁 ' + String(mv['승차 많은 때'] || '18시').replace('시', '') % 12 + '시 무렵 ' + PL + ' 둘레에 걷는 사람이 가장 많을 만해요. 차를 몬다면 이때 골목 어귀에서 더 천천히 가면 좋아요.' : io <= 0.6 ? '아침에는 동네를 빠져나가는 쪽, 저녁에는 들어오는 쪽 길이 붐빌 만해요.' : '아침저녁으로 들고 나는 사람이 함께 많아, 나가는 길과 들어오는 길이 모두 붐빌 만해요.');
    if (kids >= 6) r.push('학교와 유치원, 어린이집이 ' + num(kids) + '곳이라, 아이들이 오가는 때에는 건널목 앞에서 먼저 서 주세요.');
    if (o6 >= 40) r.push('주민의 ' + pc(o6) + '가 60세 이상이에요. 길을 건너는 분을 만나면 넉넉히 기다려 주세요.');
    if (!r.length) r.push(quiet ? '집이 드문드문 있어 걷는 사람이 갑자기 보일 수 있어요. 마을 앞길에서는 미리 늦춰 주세요.' : '길이 붐비는 때를 알려 줄 자료가 이 동네에는 없어요. 지도에서 버스 배차와 도로를 켜 보세요.');
    return { n: N, s: S, t: ttl, hd: hd[0], w: w.filter(Boolean).join(' '), b: b.filter(Boolean).join(' '), r: r.slice(0, 2).join(' '), miss: miss };
  }

  /* ---------- 움직이는 장면 ---------- */
  var RM = false; try { RM = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var ST = {}, QUIET = RM, STEP = 3600, CUR = null;
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  function inR(r, x, y) { var c = false; for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }
  /* 동의 생김새를 0~1 칸에 맞추고 그 안에 점 100개 */
  function shape(P) { if (!P || !P.length) return null; var L = P.map(function (p) { return p[0]; }).filter(function (r) { return r && r.length > 3; }); if (!L.length) return null; var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; L.forEach(function (r) { r.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); });
    var w = x1 - x0, h = y1 - y0, k = 1 / Math.max(w, h), R = L.map(function (r) { return r.map(function (q) { return [(q[0] - x0) * k, (q[1] - y0) * k]; }); }), W = w * k, H = h * k, D = [], s = Math.sqrt(W * H / 130);
    for (var t = 0; t < 40; t++) { D = []; for (var j = 0, y = s / 2; y < H; y += s * 0.87, j++) for (var x = (j % 2 ? s : s / 2); x < W; x += s) if (R.some(function (r) { return inR(r, x, y); })) D.push([x, y]); if (D.length >= 100) break; s *= 0.94; }
    while (D.length > 100) D.splice((D.length * 0.618) % D.length | 0, 1); return { R: R, W: W, H: H, D: D }; }
  function css(el, n, d) { var v = getComputedStyle(el).getPropertyValue(n).trim(); return v || d; }
  function film(st) {
    var cv = st.cv, c = cv.getContext('2d'), q = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; if (cv.width !== Math.round(w * q)) { cv.width = Math.round(w * q); cv.height = Math.round(h * q); } c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, h);
    var R = st.R, i = st.i, p = st.p, s = R.s[i], fam = getComputedStyle(cv).fontFamily, pri = st.c.pri, ink = st.c.ink, dim = st.c.dim, soft = st.c.soft, sun = '#ffc93c', hot = st.c.hot, two = st.c.two, e1 = ease(p * 2.6);
    function tx(t, x, y, z, col, al, wt) { c.font = (wt || 800) + ' ' + z + 'px ' + fam; c.fillStyle = col; c.textAlign = al || 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); }
    function rr(x, y, a, b, r, col) { if (a <= 0 || b <= 0) return; c.beginPath(); if (c.roundRect) c.roundRect(x, y, a, b, r); else c.rect(x, y, a, b); c.fillStyle = col; c.fill(); }
    var G = st.g, k = s ? s.k : 'end', DOTS = { pop: 1, sex: 1, age: 1, end: 1 }[k];
    if (G && DOTS) { var z = Math.min((w - 40) / G.W, (h - 26) / G.H), ox = (w - G.W * z) / 2, oy = (h - G.H * z) / 2 - 2, fd = k === 'age' ? 1 - e1 : 1;
      if (fd > 0) { c.globalAlpha = fd; c.beginPath(); G.R.forEach(function (r) { r.forEach(function (q, j) { var X = ox + q[0] * z, Y = oy + q[1] * z; if (j) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath(); }); c.fillStyle = k === 'end' ? sun : soft; c.globalAlpha = fd * (k === 'end' ? 0.35 + 0.65 * e1 : 1); c.fill(); c.lineWidth = 2; c.strokeStyle = pri; c.lineJoin = 'round'; c.globalAlpha = fd; c.stroke(); c.globalAlpha = 1; }
      if (k !== 'end') { var rad = Math.max(2.6, Math.min(6, z * Math.sqrt(G.W * G.H) / 30)), W9 = st.w9, A = st.ages, cw = (w - 28) / 10, cn = {}, cap = Math.max.apply(null, A.n), gy = Math.min(rad * 2.3, (h - 44) / Math.ceil(cap / 2));
        for (var j = 0; j < 100; j++) { var d = G.D[j % G.D.length], X = ox + d[0] * z, Y = oy + d[1] * z, col = pri, o = 1;
          if (k === 'pop') { o = ease((p * 2.4 - j / 100) * 3); } else if (k === 'sex') { col = (j * 37) % 100 < W9 ? hot : two; if (p * 3 < j / 100) col = pri; }
          else { var ag = A.of[j], m9 = cn[ag] = (cn[ag] || 0) + 1, Xa = 14 + cw * (ag + 0.5) + ((m9 - 1) % 2 ? 1 : -1) * rad * 1.15, Ya = h - 30 - Math.floor((m9 - 1) / 2) * gy; X += (Xa - X) * e1; Y += (Ya - Y) * e1; col = e1 > 0.5 && ag === A.pk ? hot : pri; }
          if (o <= 0) continue; c.globalAlpha = o; c.beginPath(); c.arc(X, Y, rad * (0.4 + 0.6 * o), 0, 7); c.fillStyle = col; c.fill(); c.globalAlpha = 1; }
        if (k === 'age') { c.globalAlpha = e1; for (j = 0; j < 10; j++) tx(j ? j * 10 + '대' : '0~9', 14 + cw * (j + 0.5), h - 12, w < 420 ? 12 : 13.5, j === A.pk ? hot : dim, 'center', j === A.pk ? 800 : 500); c.globalAlpha = 1; }
        if (k === 'pop' || k === 'sex') { c.globalAlpha = 1; c.beginPath(); c.arc(6, 10, 5, 0, 7); c.fillStyle = dim; c.fill(); tx('하나가 주민 1%', 17, 10, 12.5, dim, 'left', 500); }
        if (k === 'sex' && s.d.w) { rr(w - 78, 4, 12, 12, 6, hot); tx('여자', w - 60, 10, 13, ink, 'left'); rr(w - 78, 24, 12, 12, 6, two); tx('남자', w - 60, 30, 13, ink, 'left'); } } return; }
    if (!s) return;
    var X0 = 16, X1 = w - 16, Y0 = 20, Y1 = h - 26;
    if (k === 'day') { var D = s.d.wd, E = s.d.we || [], mx = Math.max.apply(null, D.concat(E)) * 1.08, px = function (t) { return X0 + (X1 - X0) * t / 23; }, py = function (v) { return Y1 - (Y1 - Y0) * v / mx; }, u = Math.min(23, p * 1.9 * 23), at = function (L) { var t = u | 0, f = u - t; return L[t] + ((L[t + 1] == null ? L[t] : L[t + 1]) - L[t]) * f; };
      [0, 6, 12, 18, 23].forEach(function (t) { tx(t + '시', Math.max(X0 + 8, Math.min(X1 - 10, px(t))), h - 10, 13, dim, 'center', 500); }); c.fillStyle = soft; c.fillRect(X0, Y1, X1 - X0, 2);
      var ln = function (L, col, fl) { c.beginPath(); for (var t = 0; t <= (u | 0); t++) { if (t) c.lineTo(px(t), py(L[t])); else c.moveTo(px(0), py(L[0])); } c.lineTo(px(u), py(at(L))); if (fl) { c.lineWidth = 4; c.strokeStyle = col; c.lineJoin = 'round'; c.stroke(); c.lineTo(px(u), Y1); c.lineTo(px(0), Y1); c.closePath(); c.globalAlpha = 0.16; c.fillStyle = col; c.fill(); c.globalAlpha = 1; } else { c.setLineDash([6, 6]); c.lineWidth = 2.5; c.strokeStyle = col; c.stroke(); c.setLineDash([]); } };
      if (E.length === 24) ln(E, dim); ln(D, pri, 1); c.beginPath(); c.arc(px(u), py(at(D)), 7, 0, 7); c.fillStyle = sun; c.fill(); c.lineWidth = 2.5; c.strokeStyle = ink; c.stroke();
      if (u >= s.d.th) { c.beginPath(); c.arc(px(s.d.th), py(D[s.d.th]), 7, 0, 7); c.fillStyle = hot; c.fill(); tx(num(D[s.d.th]) + '명', Math.max(50, Math.min(w - 50, px(s.d.th))), Math.max(9, py(D[s.d.th]) - 17), 15, hot); } tx('실선 평일, 점선 주말', X0, 8, 12.5, dim, 'left', 500); }
    else if (k === 'job' || k === 'shop' || k === 'fac' || k === 'pay') { var B = k === 'job' ? [['주민', s.d.T], ['일하는 사람', s.d.n]] : k === 'shop' ? s.d.k : k === 'fac' ? s.d.f.slice(0, 5) : null;
      if (B) { var mx2 = Math.max.apply(null, B.map(function (x) { return x[1]; })), lw = k === 'job' ? 92 : 108, bh = Math.min(k === 'job' ? 44 : 30, (h - 12) / B.length - 8), y = (h - B.length * (bh + 8)) / 2 + 2; B.forEach(function (x, j) { var e = ease(p * 3 - j * 0.28), L = (X1 - X0 - lw - 62) * x[1] / mx2 * e; tx(x[0], X0, y + bh / 2, 14.5, ink, 'left', 800); rr(X0 + lw, y, Math.max(3, L), bh, 6, j === 0 && k !== 'job' ? hot : pri); if (e > 0.3) tx(num(x[1] * Math.min(1, e)), X0 + lw + L + 8, y + bh / 2, 15, ink, 'left', 800); y += bh + 8; }); }
      else { var V = s.d.b, mx3 = Math.max.apply(null, V), cw3 = (X1 - X0) / 6; V.forEach(function (v9, j) { var e = ease(p * 3 - j * 0.25), H9 = (Y1 - Y0 - 8) * v9 / mx3 * e; rr(X0 + cw3 * j + 5, Y1 - H9, cw3 - 10, H9, 7, j === s.d.bi ? hot : pri); tx(BAND[j][1], X0 + cw3 * (j + 0.5), h - 10, 13.5, j === s.d.bi ? hot : dim, 'center', j === s.d.bi ? 800 : 500); if (e > 0.5) tx(pc(v9), X0 + cw3 * (j + 0.5), Y1 - H9 - 11, 14, ink); }); } }
    else if (k === 'move') { var cx = w / 2, cy = h / 2, r9 = Math.min(h / 2 - 8, 74), io = s.d.io, inn = io / (1 + io), nIn = Math.round(inn * 22), ph = p * 3.2; c.beginPath(); c.arc(cx, cy, r9, 0, 7); c.fillStyle = soft; c.fill(); c.lineWidth = 2; c.strokeStyle = pri; c.stroke(); tx('아침', cx, cy - 11, 17, ink); tx('7~9시', cx, cy + 11, 15, dim);
      for (var j2 = 0; j2 < 22; j2++) { var into = j2 < nIn, sd = into ? -1 : 1, n9 = into ? nIn : 22 - nIn, t9 = ((ph + (into ? j2 : j2 - nIn) / n9) % 1), yy = cy + (((into ? j2 : j2 - nIn) * 7) % 11 - 5) * (r9 / 7.5), x9 = into ? 12 + (cx - r9 - 18) * t9 : cx + r9 + 8 + (w - 22 - cx - r9) * t9; c.globalAlpha = Math.min(1, p * 5) * Math.sin(Math.PI * Math.min(1, t9 + 0.08)); c.beginPath(); c.arc(x9, yy, 5, 0, 7); c.fillStyle = into ? hot : two; c.fill(); } c.globalAlpha = 1; tx('내려서 들어옴', 12, 10, 13.5, hot, 'left'); tx('타고 나감', w - 12, 10, 13.5, two, 'right'); }
    else if (k === 'home') { var hh = s.d.hh || 2, full = Math.floor(hh), bw = Math.min(170, w * 0.44), bx = w / 2 - bw / 2, by = h * 0.36, bb = h - 14; c.beginPath(); c.moveTo(bx - 16, by + 4); c.lineTo(w / 2, 8); c.lineTo(bx + bw + 16, by + 4); c.closePath(); c.fillStyle = pri; c.fill(); rr(bx, by, bw, bb - by, 4, soft);
      for (var j3 = 0; j3 < Math.ceil(hh); j3++) { var e3 = ease(p * 3 - j3 * 0.4), f3 = j3 < full ? 1 : hh - full, px3 = w / 2 + (j3 - (Math.ceil(hh) - 1) / 2) * 42, ph3 = (bb - by) * 0.78; c.save(); c.globalAlpha = e3 * (f3 < 1 ? 0.18 + 0.5 * f3 : 1); c.fillStyle = f3 < 1 ? two : pri; c.beginPath(); c.arc(px3, bb - ph3 + 10, 10, 0, 7); c.fill(); rr(px3 - 14, bb - ph3 + 24, 28, ph3 - 26, 12, c.fillStyle); c.restore(); } }
  }
  function agesOf(a) { var t = sum(a) || 1, raw = a.map(function (v) { return v / t * 100; }), n = raw.map(Math.floor), left = 100 - sum(n); raw.map(function (v, i) { return [v - n[i], i]; }).sort(function (x, y) { return y[0] - x[0]; }).slice(0, left).forEach(function (x) { n[x[1]]++; }); var of = [], L = []; n.forEach(function (v, i) { for (var j = 0; j < v; j++) L.push(i); }); for (var j = 0; j < 100; j++) of.push(L[(j * 61) % 100]); return { n: n, of: of, pk: a.indexOf(Math.max.apply(null, a)) }; }

  function html(key, v, c) {
    var o = ST[key]; if (!o) { o = ST[key] = { key: key, done: QUIET }; } o.v = v; o.R = read(v, c); o.R.key = key; if (c && c.polys && !o.g) o.g = shape(c.polys); var R = o.R; c = c || {};
    if (R.small) return '<section class="drd sm" data-dr="' + esc(key) + '"><b class="drT">' + R.t + '</b><p>' + R.p + '</p></section>';
    return '<section class="drd" data-dr="' + esc(key) + '" aria-label="' + esc(R.n) + ' 읽기"><div class="drs"><div class="drp" aria-hidden="true">' + R.s.concat([0]).map(function () { return '<i><u></u></i>'; }).join('') + '</div><div class="drt" aria-hidden="true"></div><canvas aria-hidden="true"></canvas><div class="drg" aria-hidden="true"></div><div class="drb"><button type="button" data-drb="play"></button><button type="button" data-drb="skip">바로 다 보기</button></div></div>'
      + '<div class="drz"><small>종합, 여러 자료를 엮어 보면</small><b class="drT drv">' + R.t + '</b><p>' + R.w + '</p><dl><div><dt>장사</dt><dd>' + R.b + '</dd></div><div><dt>길</dt><dd>' + R.r + '</dd></div></dl></div>'
      + '<details class="drl" open><summary>숫자와 미루어 본 것 하나씩</summary>' + R.s.map(function (s) { return '<div class="drr"><b>' + s.l + '</b><p>' + s.f.join(' ') + '</p>' + (s.g ? '<p class="drq"><i>미루어 보면</i>' + s.g + '</p>' : '') + '</div>'; }).join('')
      + '<p class="drn">흰 칸은 공개된 자료의 숫자이고, 노란 칸은 그 숫자로 미루어 본 것이라 실제와 다를 수 있어요.' + (R.miss.length ? ' 이 동네에 없는 자료: ' + R.miss.join(', ') + '.' : '') + '</p></details></section>'; }
  function mount(root) { var el = (root || document).querySelector('.drd[data-dr]'); if (!el || el._dr) return; el._dr = 1; var o = ST[el.getAttribute('data-dr')]; if (!o || o.R.small) return;
    if (CUR && CUR !== o) CUR.on = false; CUR = o; o.el = el; o.cv = el.querySelector('canvas'); o.c = { pri: css(el, '--drp', '#0d5c94'), ink: css(el, '--dri', '#11202c'), dim: css(el, '--drd', '#4d5b66'), soft: css(el, '--drs', '#d3e5f1'), hot: css(el, '--drh', '#d93a25'), two: css(el, '--dr2', '#2b8fc7') };
    var ag = o.R.s.filter(function (s) { return s.k === 'age'; })[0], sx = o.R.s.filter(function (s) { return s.k === 'sex'; })[0]; o.ages = agesOf(ag.d.a); o.w9 = sx ? sx.d.w : 50; if (!o.g) o.g = shape([[[[0, 0], [1.5, 0], [1.5, 1], [0, 1], [0, 0]]]]);
    if (o.i == null) { o.i = 0; o.p = 0; } var fresh = o.on == null; if (o.done) fin(o); else { text(o); if (fresh || o.on) go(o); else { film(o); lab(o); } }
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-drb]'); if (!b) return; e.stopPropagation(); if (b.getAttribute('data-drb') === 'skip') { QUIET = true; fin(o); } else if (o.done) { o.done = false; el.classList.remove('dn'); o.i = 0; o.p = 0; text(o); go(o); } else if (o.on) { o.on = false; lab(o); } else go(o); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (o.el === el) film(o); }).observe(o.cv); }
  function lab(o) { var b = o.el.querySelector('[data-drb=play]'); b.textContent = o.done ? '처음부터 보기' : o.on ? '멈추기' : '이어 보기'; }
  function text(o) { var s = o.R.s[o.i], t = o.el.querySelector('.drt'), q = o.el.querySelector('.drg'); o.shown = 0; t.innerHTML = s ? '<small>' + o.R.n + ' · ' + s.l + '</small>' + s.f[0] : '<small>' + o.R.n + ' · 종합</small><b>' + o.R.t + '</b>'; q.className = 'drg'; q.innerHTML = s ? (s.g ? '<i>미루어 보면</i>' + s.g : s.f[1] || '') : o.R.s.map(function (x) { return '<span>' + x.chip + '</span>'; }).join(''); if (s && !s.g) q.classList.add('ft'); if (!s) q.classList.add('ch'); [].forEach.call(o.el.querySelectorAll('.drp u'), function (u, j) { u.style.width = j < o.i ? '100%' : '0'; }); }
  function fin(o) { o.done = true; o.on = false; o.i = o.R.s.length; o.p = 1; o.el.classList.add('dn'); text(o); o.el.querySelector('.drg').classList.add('on'); [].forEach.call(o.el.querySelectorAll('.drp u'), function (u) { u.style.width = '100%'; }); film(o); lab(o); }
  function go(o) { o.on = true; o.last = 0; lab(o); if (!o.raf) o.raf = requestAnimationFrame(function f(now) { o.raf = 0; if (!o.on || !o.el.isConnected) { if (!o.el.isConnected) o.last = 0; return; } var dt = o.last ? Math.min(80, now - o.last) : 0; o.last = now; if (!document.hidden) o.p += dt / STEP;
    if (o.p >= 1) { if (o.i >= o.R.s.length) { fin(o); return; } o.i++; o.p = 0; text(o); } if (!o.shown && o.p > 0.36) { o.shown = 1; o.el.querySelector('.drg').classList.add('on'); } var u = o.el.querySelectorAll('.drp u')[o.i]; if (u) u.style.width = o.p * 100 + '%'; film(o); o.raf = requestAnimationFrame(f); }); }
  var CSS = '.drd{--drp:#0d5c94;--dri:#11202c;--drd:#4d5b66;--drs:#d3e5f1;--drh:#d93a25;--dr2:#2b8fc7;--drb:#e9f3fa;--drw:#fff;--drq:#fff6dc;margin:10px 0 14px;color:var(--dri);line-height:1.5;word-break:keep-all}.dark .drd,body.dark .drd{--drp:#8fd0f7;--dri:#f3f6fa;--drd:#b4c0cf;--drs:#28486b;--drh:#ffb765;--dr2:#74c8ff;--drb:#1b2f4d;--drw:#16233a;--drq:#3a3319}'
    + '.drs{position:relative;background:var(--drb);border-radius:20px;padding:12px 14px 12px;overflow:hidden}.drp{display:flex;gap:4px}.drp i{flex:1;height:4px;border-radius:2px;background:#0d5c9426;overflow:hidden}.dark .drp i{background:#8fd0f733}.drp u{display:block;height:100%;width:0;background:var(--drp)}'
    + '.drt{margin-top:10px;min-height:62px;font-size:19px;font-weight:700;letter-spacing:-.02em;line-height:1.35}.drt small{display:block;font-size:13.5px;font-weight:500;color:var(--drd);letter-spacing:0}.drt b{font-weight:800}.drs canvas{display:block;width:100%;height:190px;margin:4px 0 8px}'
    + '.drg{min-height:90px;font-size:15.5px;line-height:1.45;opacity:0;transform:translateY(6px);transition:opacity .35s,transform .35s;background:var(--drq);border-radius:14px;padding:9px 13px 10px}.drg.on{opacity:1;transform:none}.drg i,.drq i{display:block;font-style:normal;font-size:12.5px;font-weight:800;color:#8a5a00}.dark .drg i,.dark .drq i{color:#ffd88a}.drg.ft{background:var(--drw)}.drg.ch{background:none;padding:0;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start}.drg.ch span{background:var(--drw);border-radius:999px;padding:4px 11px;font-size:14px;font-weight:800}'
    + '.drb{display:flex;gap:8px;margin-top:10px}.drb button{min-height:40px;padding:0 15px;border-radius:999px;border:1px solid #0d5c9466;background:var(--drw);color:var(--drp);font:inherit;font-size:14.5px;font-weight:800;cursor:pointer}.dn .drb [data-drb=skip]{display:none}'
    + '.drz{margin-top:14px}.drz small{display:block;font-size:14px;font-weight:800;color:var(--drp)}.drT.drv{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.drT{display:block;font-size:22px;font-weight:800;letter-spacing:-.03em;line-height:1.3}.drz p,.drd.sm p{margin:6px 0 0!important;font-size:16px}.drz p>b{display:block;font-size:19px;font-weight:800;letter-spacing:-.03em;line-height:1.4;margin-bottom:5px}.drz dl{margin:12px 0 0}.drz dl>div{display:flex;gap:12px;padding:10px 0;border-top:1px solid #0d5c9426}.dark .drz dl>div{border-color:#8fd0f733}.drz dt{flex:0 0 32px;font-weight:800;font-size:15.5px;color:var(--drp)}.drz dd{margin:0;min-width:0;font-size:15.5px}.drd.sm{background:var(--drb);border-radius:20px;padding:15px 17px}'
    + '.drl{margin-top:6px}.drl>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:16.5px;font-weight:800;color:var(--dri)}.drr{border:1px solid #0d5c9426;border-radius:16px;padding:11px 14px 12px;margin-top:8px;background:var(--drw)}.dark .drr{border-color:#8fd0f733}.drr>b{font-size:14px;color:var(--drp)}.drr p{margin:2px 0 0!important;font-size:15.5px}.drr .drq{margin-top:8px!important;background:var(--drq);border-radius:12px;padding:8px 12px 9px}.drn{margin:12px 2px 0!important;font-size:13.5px;color:var(--drd)}';
  if (typeof document !== 'undefined' && document.head) { var sty = document.createElement('style'); sty.textContent = CSS; sty.setAttribute('data-gnd', ''); document.head.appendChild(sty); }
  /* 지도 카드가 다시 그려질 때마다 이어 붙인다 */
  function watch() { var c = document.getElementById('m2dCard'); if (!c || !window.MutationObserver) return; new MutationObserver(function () { mount(c); }).observe(c, { childList: true, subtree: false }); mount(c); }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch(); }
  window.TGRead = { read: read, html: html, mount: mount, shape: shape, state: ST, seek: function (key, i, p) { var o = ST[key]; if (!o || !o.el) return; o.on = false; o.done = false; o.el.classList.remove('dn'); o.i = i; o.p = p; text(o); o.el.querySelector('.drg').classList.add('on'); film(o); lab(o); } };   /* seek = 한 장면만 세워 보기(그림·시험) */
})();
