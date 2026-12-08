/* 🔎 사고조사 도우미 — 사고 일시·자리를 넣으면 같은 사이트 자료로 그 시각 신호 계획값·도로 조건·밝기를 보이고,
   사용자가 누를 때만 Open-Meteo 에서 그 시각 날씨를 받는다(좌표 두 개 · 받은 값은 저장하지 않음).
   지도(map2d.js)와 따로 도는 한 쪽이다. 신호 셈은 js/sigplan.js(사고 약도와 같은 셈). 점검 체크는 이 탭 sessionStorage 에만. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KX = 88800, KY = 111000, G = 9.8;
  var TP = window.TGPlan, MV = TP.MV;
  var SDN = { nt: '북', ne: '북동', et: '동', se: '남동', st: '남', sw: '남서', wt: '서', nw: '북서' };
  var S = { lat: null, lon: null, when: '' }, R = { sig: null, wx: null, sun: null, road: null }, TBK = '', WK = 'tg_sago_when';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function pad(n) { return ('0' + n).slice(-2); }
  function meters(lat, lon) { return Math.hypot((lon - S.lon) * KX, (lat - S.lat) * KY); }
  function getJson(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }
  var cache = {};
  function once(u) { return cache[u] || (cache[u] = getJson(u).catch(function (e) { delete cache[u]; throw e; })); }
  function nowLocal() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function okWhen(w) { return /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(w || ''); }
  function hm(m) { m = Math.round(m); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }

  /* ---------- 입력 ---------- */
  function readHash() {
    var m = {}; location.hash.slice(1).split('&').forEach(function (p) { var a = p.split('='); if (a[0]) m[a[0]] = decodeURIComponent(a[1] || ''); });
    var lat = parseFloat(m.lat), lon = parseFloat(m.lon);
    if (lat > 32 && lat < 40 && lon > 123 && lon < 133) { S.lat = lat; S.lon = lon; }
    var kept = ''; try { kept = sessionStorage.getItem(WK) || ''; } catch (e) {}
    S.when = okWhen(m.when) ? m.when : okWhen(kept) ? kept : nowLocal();
    if (/^[0-9a-f]{12}$/.test(m.tbk || '')) TBK = m.tbk;
    return m;
  }
  function writeHash() {
    var h = (S.lat != null ? 'lat=' + S.lat.toFixed(6) + '&lon=' + S.lon.toFixed(6) + '&' : '') + 'when=' + S.when + (TBK ? '&tbk=' + TBK : '');
    try { sessionStorage.setItem(WK, S.when); } catch (e) {}
    try { history.replaceState(null, '', '#' + h); } catch (e) {}
  }
  function paintPlace(extra) {
    $('placeTx').innerHTML = S.lat == null ? '자리를 아직 안 골랐습니다' : '자리 ' + S.lat.toFixed(5) + ', ' + S.lon.toFixed(5) + (extra ? ' · <b>' + esc(extra) + '</b>' : '');
    var tk = TBK ? 'tbk=' + TBK : '';
    $('bPick').href = S.lat == null ? 'index.html' + (tk ? '#' + tk : '') : 'index.html#lat=' + S.lat.toFixed(6) + '&lon=' + S.lon.toFixed(6) + (tk ? '&' + tk : '');
    $('back').href = 'index.html' + (tk ? '#' + tk : '');
    $('toYakdo').href = S.lat == null ? 'yakdo.html' : 'yakdo.html#lat=' + S.lat.toFixed(6) + '&lon=' + S.lon.toFixed(6) + '&when=' + S.when;
  }
  $('iWhen').addEventListener('change', function () { if (okWhen(this.value)) { S.when = this.value; writeHash(); paintPlace(); run(); } });
  $('bNow').onclick = function () { S.when = nowLocal(); $('iWhen').value = S.when; writeHash(); paintPlace(); run(); };
  $('bGps').onclick = function () {
    if (!navigator.geolocation) { $('placeTx').textContent = '이 기기에서 위치를 쓸 수 없습니다'; return; }
    $('placeTx').textContent = '위치를 찾는 중…';
    navigator.geolocation.getCurrentPosition(function (p) { S.lat = p.coords.latitude; S.lon = p.coords.longitude; writeHash(); paintPlace(); run(); },
      function () { $('placeTx').textContent = '위치를 받지 못했습니다 — 지도에서 골라 주세요'; paintPlace(); }, { enableHighAccuracy: true, timeout: 15000 });
  };
  $('bGo').onclick = run;
  $('back').addEventListener('click', function (e) { if (history.length > 1 && document.referrer.indexOf(location.origin + location.pathname.replace(/[^/]*$/, '')) === 0) { e.preventDefault(); history.back(); } });

  function run() {
    if (!okWhen(S.when)) { $('sigOut').textContent = '일시를 먼저 적어 주세요.'; return; }
    R.sig = null; R.road = null;
    paintSun();
    paintWxIntro();
    if (S.lat == null) { $('sigOut').textContent = '자리를 먼저 골라 주세요(📍 내 위치 또는 🗺 지도에서 고르기).'; $('roadOut').textContent = '자리를 먼저 골라 주세요.'; return; }
    writeHash(); paintPlace();
    paintSig(); paintRoad();
  }

  /* ---------- 신호 계획값 ---------- */
  var NEAR = [];
  function paintSig() {
    var o = $('sigOut'); o.textContent = '신호 계획값을 받는 중…';
    TP.load().then(function () {
      NEAR = TP.sites().map(function (a) { a.d = meters(+a.x.lat, +a.x.lon); return a; }).filter(function (a) { return a.d < 200; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 4);
      if (!NEAR.length) { o.innerHTML = '<p>이 자리 200m 안에 읽어 둔 신호현시도가 없습니다.</p><p class="note">신호현시도는 서울(T-GIS 공개분)과 교통과 출력물 5곳만 있습니다.</p>'; return; }
      paintPlace(NEAR[0].x.nm + ' ' + Math.round(NEAR[0].d) + 'm');
      sigOne(NEAR[0].id);
    }).catch(function () { R.sig = null; o.textContent = '신호 자료를 받지 못했습니다.'; });
  }
  function sigOne(id) {
    var a = NEAR.filter(function (q) { return q.id === id; })[0]; if (!a) return;
    var x = a.x, r = TP.at(a, S.when), o = $('sigOut');
    var chips = NEAR.length > 1 ? '<div class="chips">' + NEAR.map(function (q) { return '<button data-sg="' + esc(q.id) + '"' + (q.id === id ? ' class="on"' : '') + '>' + esc(q.x.nm) + ' ' + Math.round(q.d) + 'm</button>'; }).join('') + '</div>' : '';
    var filed = a.ksc ? String(x.day || '').replace(/-/g, '') : String(x.filed || '');
    var fd = filed.slice(0, 4) + '-' + filed.slice(4, 6) + '-' + filed.slice(6, 8);
    var src = a.ksc ? '교통과 신호 출력물 판독(' + (x.dayk || '날짜') + ' ' + fd + ')' : '서울특별시 T-GIS 신호현시도(' + fd + ')';
    var old = filed && S.when.slice(0, 10).replace(/-/g, '') < filed;
    var h = '<div class="big">' + esc(x.nm) + ' <span class="tag">' + Math.round(a.d) + 'm</span></div>' + chips;
    if (r.why) { R.sig = { nm: x.nm, why: r.why, src: src }; o.innerHTML = h + '<p class="warn">' + esc(r.why) + '</p><p class="note">출처: ' + esc(src) + '</p>'; return; }
    var ph = r.list.map(function (p, i) {
      var mv = (p.mv || []).map(function (m) { return MV[m] ? MV[m][2] : ''; }).filter(Boolean).join(' · ');
      return '<div><i>' + (i + 1) + '현시</i><s>' + esc(p.sec) + '초</s><br>' + esc(mv || p.tx || '방향 미판독') + '</div>';
    }).join('');
    R.sig = { nm: x.nm, line: r.line, list: r.list, warn: r.warn || [], src: src, old: old };
    o.innerHTML = h + '<p class="note">' + esc(S.when.replace('T', ' ')) + ' 기준 — ' + esc(r.line) + '</p><div class="ph">' + ph + '</div>' +
      (old ? '<p class="warn">⚠ 사고 날짜가 이 현시도보다 앞섭니다 — 그때 계획은 달랐을 수 있습니다.</p>' : '') +
      (r.warn || []).map(function (w) { return '<p class="warn">· ' + esc(w) + '</p>'; }).join('') +
      '<p class="note">계획값(참고)입니다. 그 순간 어느 현시였는지는 셈하지 않습니다 — 블랙박스·교차로 CCTV로 확인하세요. 출처: ' + esc(src) + '</p>';
  }
  $('sigOut').addEventListener('click', function (e) { var b = e.target.closest('[data-sg]'); if (b) sigOne(b.getAttribute('data-sg')); });

  /* ---------- 밝기(일출·일몰 — NOAA 근사식 · ±2분) ---------- */
  function sunAt(y, mo, d, lat, lon, zen) {
    var N = Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1, g = 2 * Math.PI / 365 * (N - 1);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var de = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var la = lat * Math.PI / 180, c = Math.cos(zen * Math.PI / 180) / (Math.cos(la) * Math.cos(de)) - Math.tan(la) * Math.tan(de);
    if (c < -1 || c > 1) return null;
    var ha = Math.acos(c) * 180 / Math.PI;
    return [720 - 4 * (lon + ha) - eq + 540, 720 - 4 * (lon - ha) - eq + 540];
  }
  function paintSun() {
    var lat = S.lat == null ? 37.5 : S.lat, lon = S.lon == null ? 127.0 : S.lon;
    var y = +S.when.slice(0, 4), mo = +S.when.slice(5, 7), d = +S.when.slice(8, 10), t = +S.when.slice(11, 13) * 60 + +S.when.slice(14, 16);
    var a = sunAt(y, mo, d, lat, lon, 90.833), b = sunAt(y, mo, d, lat, lon, 96);
    if (!a || !b) { $('sunOut').textContent = ''; return; }
    var k = t >= a[0] && t < a[1] ? ['주간', 'y'] : t >= b[0] && t < b[1] ? ['박명(어스름)', 'b'] : ['야간', 'r'];
    R.sun = { k: k[0], rise: hm(a[0]), set: hm(a[1]), dawn: hm(b[0]), dusk: hm(b[1]) };
    $('sunOut').innerHTML = '<div class="row"><span class="tag ' + k[1] + '">' + k[0] + '</span><span>일출 ' + R.sun.rise + ' · 일몰 ' + R.sun.set + ' · 시민박명 ' + R.sun.dawn + '~' + R.sun.dusk + '</span></div><p class="note">해의 위치로 셈한 값(±2분 근사)입니다. 가로등·그늘·날씨에 따른 실제 밝기는 현장 사진으로 확인하세요.</p>';
  }

  /* ---------- 날씨(사용자가 누를 때만 Open-Meteo) ---------- */
  var WMO = { 0: '맑음', 1: '대체로 맑음', 2: '구름 조금', 3: '흐림', 45: '안개', 48: '서리 안개', 51: '약한 이슬비', 53: '이슬비', 55: '강한 이슬비', 56: '어는 이슬비', 57: '강한 어는 이슬비', 61: '약한 비', 63: '비', 65: '강한 비', 66: '어는 비', 67: '강한 어는 비', 71: '약한 눈', 73: '눈', 75: '강한 눈', 77: '싸락눈', 80: '약한 소나기', 81: '소나기', 82: '강한 소나기', 85: '약한 소낙눈', 86: '강한 소낙눈', 95: '뇌우', 96: '우박 뇌우', 99: '강한 우박 뇌우' };
  var KMA = '<a href="https://data.kma.go.kr" target="_blank" rel="noopener noreferrer">기상청 기상자료개방포털</a>';
  function paintWxIntro() {
    R.wx = null;
    $('wxOut').innerHTML = '<div class="row"><button id="bWx" class="on">🌤 그 시각 날씨 받기</button></div><p class="note">누르면 좌표 두 개(소수 셋째 자리)와 날짜만 Open-Meteo 로 갑니다. 받을 수 있는 것은 최근 약 두 달입니다.</p>';
  }
  function dayStr(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function getWx() {
    var o = $('wxOut');
    if (S.lat == null) { o.innerHTML = '<p class="warn">자리를 먼저 골라 주세요.</p>'; return; }
    var day = S.when.slice(0, 10), t0 = new Date(day + 'T00:00:00').getTime(), back = (Date.now() - t0) / 864e5;
    if (back > 90) { o.innerHTML = '<p class="warn">90일보다 지난 날은 이 화면에서 받을 수 없습니다.</p><p class="note">' + KMA + ' → 종관기상관측(ASOS) 시간 자료(서울 = 지점 108)에서 확인하세요.</p>'; return; }
    if (back < -14) { o.innerHTML = '<p class="warn">앞으로 14일 넘는 날은 값이 없습니다.</p>'; return; }
    o.innerHTML = '<p class="note">날씨를 받는 중…</p>';
    var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + S.lat.toFixed(3) + '&longitude=' + S.lon.toFixed(3) +
      '&hourly=temperature_2m,precipitation,rain,snowfall,weather_code,visibility,wind_speed_10m,relative_humidity_2m&timezone=Asia%2FSeoul&start_date=' + dayStr(t0 - 864e5) + '&end_date=' + dayStr(t0 + 864e5);
    fetch(u).then(function (r) { return r.json(); }).then(function (j) {
      if (j.error || !j.hourly) throw new Error(j.reason || 'no data');
      var H = j.hourly, key = day + 'T' + S.when.slice(11, 13) + ':00', i = H.time.indexOf(key);
      if (i < 0 || H.temperature_2m[i] == null) { o.innerHTML = '<p class="warn">이 날·시각은 값이 비어 있습니다.</p><p class="note">' + KMA + ' → 종관기상관측(ASOS) 시간 자료에서 확인하세요.</p>'; return; }
      /* 강수·적설 = 앞 한 시간 합이라 사고 시각이 든 시간(HH:00~HH+1:00)은 다음 줄 j · 그 줄이 비면(앞날 끝·아직 안 온 시간) i 까지 */
      var j = i + 1 < H.time.length && H.precipitation[i + 1] != null ? i + 1 : i;
      var sum = function (k, n) { var s = 0; for (var q = Math.max(0, j - n + 1); q <= j; q++) s += H[k][q] || 0; return Math.round(s * 10) / 10; };
      var w = { code: H.weather_code[i], tx: WMO[H.weather_code[i]] || '코드 ' + H.weather_code[i], tmp: H.temperature_2m[i], p1: H.precipitation[j], p3: sum('precipitation', 3), p24: sum('precipitation', 24), sn24: sum('snowfall', 24), vis: H.visibility[i], wind: H.wind_speed_10m[i], rh: H.relative_humidity_2m[i], hr: j > i };
      var road = w.sn24 > 0 || (w.tmp <= 0 && w.p3 > 0) ? ['눈·결빙 가능', 'r', '0.25'] : w.p24 > 0 && w.tmp <= 2 ? ['결빙 주의(살얼음 가능)', 'r', '0.25'] : w.p3 > 0 ? ['젖음 가능', 'b', '0.5'] : ['마름으로 추정', 'g', '0.75'];
      w.road = road[0]; R.wx = w;
      $('sMu').value = road[2]; sim(); skid();
      o.innerHTML = '<div class="row"><span class="big">' + esc(w.tx) + '</span><span class="tag ' + road[1] + '">노면 ' + road[0] + '</span></div><div class="kv">' +
        '<b>기온</b><span>' + w.tmp + '℃ · 습도 ' + w.rh + '%</span>' +
        '<b>강수</b><span>' + (w.hr ? S.when.slice(11, 13) + '시대 ' : '그 앞 한 시간 ') + w.p1 + 'mm · 3시간 ' + w.p3 + 'mm · 24시간 ' + w.p24 + 'mm</span>' +
        '<b>적설</b><span>24시간 ' + w.sn24 + 'cm</span>' +
        '<b>시정</b><span>' + (w.vis == null ? '값 없음' : w.vis >= 1000 ? Math.round(w.vis / 100) / 10 + 'km' : Math.round(w.vis) + 'm') + '</span>' +
        '<b>바람</b><span>' + w.wind + 'km/h(10m 높이)</span></div>' +
        '<p class="note">기온·시정·바람은 ' + esc(key.replace('T', ' ')) + ' 값 · 강수·적설은 사고 시각이 든 한 시간까지 거슬러 더한 값 · Open-Meteo 날씨 모형값(관측이 아님 · 자료 CC BY 4.0)입니다. 노면은 강수·기온으로 어림한 것이라 현장 사진·' + KMA + ' 관측으로 확정하세요. 시뮬 노면을 이 값으로 맞췄습니다.</p>';
    }).catch(function (e) { o.innerHTML = '<p class="warn">날씨를 받지 못했습니다(' + esc(e.message) + ').</p><p class="note">' + KMA + '에서 확인하세요.</p>'; });
  }
  $('wxOut').addEventListener('click', function (e) { if (e.target.closest('#bWx')) getWx(); });

  /* ---------- 도로 조건(같은 사이트 자료) ---------- */
  function paintRoad() {
    var o = $('roadOut'); o.textContent = '도로 자료를 받는 중…';
    var cap = S.lat > 36.85 && S.lat < 38.35 && S.lon > 125.9 && S.lon < 127.9;
    var zf = cap ? ['11', '41', '28'] : [], zone = Promise.all(zf.map(function (k) { return once('data/child-zone/' + k + '.json'); })).then(function (L) { return { items: [].concat.apply([], L.map(function (z) { return z.items || []; })) }; }).catch(function () { return null; });
    Promise.all([once('data/fac-signal.json'), once('data/int-brief.json').catch(function () { return null; }), cap ? zone : Promise.resolve(null)]).then(function (a) {
      var F = a[0], B = a[1], Z = a[2], best = null, bd = 1e9;
      Object.keys(F.spots || {}).forEach(function (k) { var s = F.spots[k], d = meters(s.ll[1], s.ll[0]); if (d < bd) { bd = d; best = s; } });
      var h = '', rd = { cross: null, brief: null, zone: null };
      if (best && bd < 150) {
        rd.cross = { nm: best.nm, d: Math.round(bd), cam: best.cam, legs: (best['in'] || []).map(function (l) { return { from: SDN[l[0]] || l[0], road: l[1], lanes: l[2], lim: l[3] }; }) };
        h += '<h3>🚥 ' + esc(best.nm) + ' · ' + Math.round(bd) + 'm</h3><table><tr><th>들어오는 쪽</th><th>길</th><th>차로</th><th>제한속도</th></tr>' +
          rd.cross.legs.map(function (l) { return '<tr><td>' + esc(l.from) + '쪽에서</td><td>' + esc(l.road || '—') + '</td><td>' + (l.lanes == null ? '—' : esc(l.lanes)) + '</td><td>' + (l.lim ? esc(l.lim) + 'km/h' : '—') + '</td></tr>'; }).join('') + '</table>' +
          '<p class="note">100m 안 단속 카메라 ' + (best.cam || 0) + '대 · 차로·제한속도 = 국가교통정보센터 표준노드링크(' + esc((F.source || '').indexOf('2026-09-14') >= 0 ? '2026-09-14판' : '') + ') — 현장 표지가 우선합니다.</p>';
        var code = best.tgis && best.tgis[0], b = B && B['int'] && B['int'][String(code)];
        if (b) {
          rd.brief = { n: b[1], dead: b[2], ser: b[3], ped: b[4], tb: b[5], vio: (b[6] || []).map(function (v) { return v[0] + ' ' + v[1] + '건'; }) };
          var gu = B.gus && B.gus[b[12]];
          h += '<h3>📊 이 교차로 사고 이력 (' + B.y0 + '~' + B.y1 + ')</h3><div class="kv"><b>10년 사고</b><span>' + b[1] + '건 · 사망 ' + b[2] + ' · 중상 ' + b[3] + ' · 보행자 피해 ' + b[4] + '</span>' +
            '<b>시간대</b><span>0~6시 ' + b[5][0] + ' · 6~12시 ' + b[5][1] + ' · 12~18시 ' + b[5][2] + ' · 18~24시 ' + b[5][3] + '</span>' +
            (rd.brief.vio.length ? '<b>주 위반</b><span>' + esc(rd.brief.vio.join(' · ')) + '</span>' : '') +
            (gu ? '<b>구 안 순위</b><span>' + esc(gu[0]) + ' ' + gu[1] + '곳 중 ' + b[0] + '위(교통량 반영 안 함)</span>' : '') + '</div><p class="note">도로교통공단 TAAS(교차로 70m 안 100m 칸 묶음) · 여섯 구(서초·강남·송파·동작·관악·용산)만.</p>';
        }
      } else h += '<p>150m 안에 신호 교차로 시설 자료가 없습니다.</p>';
      if (Z && Z.items) {
        var zb = null, zd = 1e9;
        Z.items.forEach(function (z) { var d = meters(z[1], z[0]); if (d < zd) { zd = d; zb = z; } });
        if (zb && zd < 300) {
          rd.zone = { nm: zb[3], kind: zb[2], d: Math.round(zd) };
          h += '<h3>🏫 어린이보호구역 대상 시설</h3><p>' + esc(zb[3]) + '(' + esc(zb[2]) + ') · ' + Math.round(zd) + 'm' + (zb[6] ? ' · 보호구역 도로 폭 ' + esc(zb[6]) + 'm' : '') + '</p><p class="note">전국어린이보호구역표준데이터의 <b>시설 점</b>입니다 — 구역 경계(도로 구간)는 자료에 없어 「보호구역 안」 판정은 현장 표지로 하세요.</p>';
        } else h += '<p class="note">300m 안에 어린이보호구역 대상 시설이 없습니다(서울·경기·인천 표준데이터).</p>';
      } else h += '<p class="note">' + (cap ? '보호구역 자료를 받지 못했습니다' : '이 지역은 어린이보호구역 자료를 이 화면에서 읽지 않습니다') + ' — 현장 표지로 확인하세요.</p>';
      R.road = rd; o.innerHTML = h;
      if (rd.cross && rd.cross.legs.some(function (l) { return l.lim; }) && !$('sV').dataset.touched) { $('sV').value = Math.max.apply(null, rd.cross.legs.map(function (l) { return l.lim || 0; })); sim(); }
    }).catch(function () { R.road = null; o.textContent = '도로 자료를 받지 못했습니다.'; });
  }

  /* ---------- 제동·정지 시뮬 ---------- */
  var cv = $('simCv'), cx = cv.getContext('2d'), SIM = null, anim = 0;
  function num(id, d) { var v = parseFloat($(id).value); return isFinite(v) ? v : d; }
  function sim() {
    var kmh = Math.max(0, num('sV', 50)), v = kmh / 3.6, mu = num('sMu', 0.75), t = Math.max(0, num('sT', 1)), D = num('sD', NaN), Y = num('sY', 3);
    var re = v * t, br = v * v / (2 * mu * G), tot = re + br, h = '<div class="kv"><b>반응 동안</b><span>' + re.toFixed(1) + 'm</span><b>제동 거리</b><span>' + br.toFixed(1) + 'm</span><b>정지 거리</b><span class="big">' + tot.toFixed(1) + 'm</span>';
    var hit = null;
    if (isFinite(D) && D > 0) {
      if (D <= re) { hit = kmh; h += '<b>충돌 지점</b><span class="warn">브레이크를 밟기 전에 닿음 — 충돌 때 약 ' + Math.round(kmh) + 'km/h</span>'; }
      else { var v2 = v * v - 2 * mu * G * (D - re); hit = v2 > 0 ? Math.sqrt(v2) * 3.6 : 0; h += '<b>충돌 지점</b><span' + (hit > 0 ? ' class="warn">충돌 때 약 ' + Math.round(hit) + 'km/h' : '>' + (D - tot).toFixed(1) + 'm 앞에서 멈춤') + '</span>'; }
    }
    var yd = v * Y;
    h += '<b>황색 ' + Y + '초</b><span>그동안 ' + yd.toFixed(1) + 'm 감 · ' + (tot > yd ? '정지선에서 ' + yd.toFixed(0) + '~' + tot.toFixed(0) + 'm 사이에서 황색을 보면 정지선 안에 멈추기도, 황색 안에 정지선을 지나기도 어렵습니다(딜레마 구간 · 교차로 폭 뺌)' : '정지선 앞 어디서든 멈추거나 지날 수 있습니다') + '</span></div>';
    $('simOut').innerHTML = h;
    SIM = { kmh: kmh, v: v, mu: mu, t: t, re: re, br: br, tot: tot, D: isFinite(D) && D > 0 ? D : null, hit: hit };
    draw(-1);
  }
  function draw(p) {
    var W = cv.clientWidth || 300, Hh = cv.clientHeight || 120, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, Hh);
    if (!SIM) return;
    var span = Math.max(SIM.tot, SIM.D || 0) * 1.12 + 5, L = 14, sx = (W - L - 14) / span, y = Hh / 2;
    cx.fillStyle = '#1f2937'; cx.fillRect(0, y - 22, W, 44);
    cx.strokeStyle = '#64748b'; cx.lineWidth = 1; cx.fillStyle = '#94a3b8'; cx.font = '10px system-ui';
    var step = span > 200 ? 50 : span > 80 ? 20 : 10;
    for (var m = 0; m <= span; m += step) { var X = L + m * sx; cx.beginPath(); cx.moveTo(X, y + 22); cx.lineTo(X, y + 28); cx.stroke(); cx.fillText(m + 'm', X - 6, y + 39); }
    cx.fillStyle = '#64748b'; cx.fillRect(L, y - 30, SIM.re * sx, 4); cx.fillStyle = '#dc2626'; cx.fillRect(L + SIM.re * sx, y - 30, SIM.br * sx, 4);
    cx.fillStyle = '#cbd5e1'; cx.fillText('반응 ' + SIM.re.toFixed(0) + 'm', L, y - 34); cx.fillText('제동 ' + SIM.br.toFixed(0) + 'm', L + SIM.re * sx + 2, y - 34);
    if (SIM.D) { var XD = L + SIM.D * sx; cx.strokeStyle = '#fbbf24'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(XD, y - 22); cx.lineTo(XD, y + 22); cx.stroke(); cx.fillStyle = '#fbbf24'; cx.fillText('충돌 지점', XD + 3, y - 12); }
    var pos = p < 0 ? SIM.tot : p, carL = Math.max(8, 4.8 * sx);
    if (SIM.D && pos > SIM.D) pos = SIM.D;
    cx.fillStyle = '#3b82f6'; cx.fillRect(L + pos * sx - carL, y - 8, carL, 16);
  }
  function play() {
    if (!SIM) return; cancelAnimationFrame(anim);
    var tb = SIM.v / (SIM.mu * G), T = SIM.t + tb, k = Math.max(1, T / 6), t0 = performance.now();
    (function f(now) {
      var t = (now - t0) / 1000 * k, x;
      if (t < SIM.t) x = SIM.v * t; else { var u = Math.min(t - SIM.t, tb); x = SIM.re + SIM.v * u - SIM.mu * G * u * u / 2; }
      draw(x);
      if (t < T && !(SIM.D && x >= SIM.D)) anim = requestAnimationFrame(f);
    })(t0);
  }
  ['sV', 'sMu', 'sT', 'sD', 'sY'].forEach(function (id) { $(id).addEventListener('input', function () { if (id === 'sV') this.dataset.touched = '1'; sim(); }); $(id).addEventListener('change', sim); });
  $('sPlay').onclick = play;
  $('sK').addEventListener('input', skid);
  $('sMu').addEventListener('change', skid);
  function skid() {
    var Lk = parseFloat($('sK').value), mu = num('sMu', 0.75);
    $('skOut').innerHTML = isFinite(Lk) && Lk > 0 ? '<b>약 ' + Math.floor(Math.sqrt(2 * mu * G * Lk) * 3.6) + 'km/h 이상</b> <span class="muted">(μ ' + mu + ' · 흔적이 끝난 뒤 부딪혀 멈췄다면 실제는 더 빠름)</span>' : '';
  }
  window.addEventListener('resize', function () { draw(-1); });

  /* ---------- 점검 항목 ---------- */
  var CHK = [
    ['현장', ['부상자 구호·119 연락', '2차 사고 막기(경광등·삼각대·차로 통제)', '현장 보존 범위 정하기']],
    ['기록', ['전경·근경 사진(사방에서, 흔적이 지워지기 전)', '차량 최종 정지 위치 측정(고정 기준점에서 두 거리)', '스키드마크·요마크·파편·액체 흔적의 위치와 길이', '충돌 지점과 그 근거 기록']],
    ['신호·영상', ['그 시각 신호 계획값 확인(이 화면)', '교차로 CCTV·주변 영상 보존 요청(보존 기간이 짧음)', '블랙박스 영상 확보', '목격자 확인·연락처']],
    ['운전자', ['음주 측정', '면허·보험 확인', '운전 중 휴대전화 사용 여부', '진술 — 진행 방향·속도·신호']],
    ['차량', ['제동등·전조등·타이어 상태', '파손 부위·높이(상대 차·사람과 맞대기)', '사고기록장치(EDR) 자료 여부']],
    ['도로·환경', ['노면 상태(젖음·결빙·공사·패임)', '밝기·조명(이 화면의 일출·일몰 · 가로등)', '시야 가림(주정차·수목·구조물)', '제한속도·어린이보호구역·표지 확인', '경사·곡선(요마크면 현·중앙 종거 재기)']],
    ['측정·계산', ['노면 마찰계수 재기(끌기 시험·시험 제동 · 같은 방향 여러 번)', '흔적마다 길이·시작점·끝점 · 노면이 바뀌는 자리', '충돌 뒤 미끄러진 거리·방향(운동량 셈 재료)', '보행자 충돌 지점 → 멈춘 자리 거리', '블랙박스·CCTV 시각과 표준시 차이']],
    ['음주(위드마크 대비)', ['측정 시각·운전 끝 시각 기록', '최종 음주 시각·마신 술 종류·양(엄격한 증명 대상)', '체중·성별 확인', '사고 뒤 추가 음주(후행음주) 여부와 양', '상승기 여부 — 최종 음주 뒤 30~90분 안인지']]
  ];
  var CK = 'tg_sago_chk', ON = {};
  try { ON = JSON.parse(sessionStorage.getItem(CK) || '{}') || {}; } catch (e) { ON = {}; }
  function paintChk() {
    $('chkOut').innerHTML = CHK.map(function (g, gi) { return '<h3>' + esc(g[0]) + '</h3>' + g[1].map(function (t, i) { var k = gi + '.' + i; return '<label' + (ON[k] ? ' class="done"' : '') + '><input type="checkbox" data-ck="' + k + '"' + (ON[k] ? ' checked' : '') + '><span>' + esc(t) + '</span></label>'; }).join(''); }).join('');
  }
  $('chkOut').addEventListener('change', function (e) { var k = e.target.getAttribute('data-ck'); if (!k) return; if (e.target.checked) ON[k] = 1; else delete ON[k]; try { sessionStorage.setItem(CK, JSON.stringify(ON)); } catch (x) {} e.target.parentNode.className = e.target.checked ? 'done' : ''; });
  $('chkClr').onclick = function () { ON = {}; try { sessionStorage.removeItem(CK); } catch (e) {} paintChk(); };

  /* ---------- 한 장 글 ---------- */
  function summary() {
    var L = ['[사고조사 참고 — 데이터 압축지도]', '일시: ' + S.when.replace('T', ' '), '자리: ' + (S.lat == null ? '미정' : S.lat.toFixed(5) + ', ' + S.lon.toFixed(5))];
    if (R.sig) {
      L.push('신호(계획값·참고): ' + R.sig.nm + (R.sig.why ? ' — ' + R.sig.why : ' — ' + R.sig.line));
      if (R.sig.list) R.sig.list.forEach(function (p, i) { L.push('  ' + (i + 1) + '현시 ' + p.sec + '초 ' + (p.mv || []).map(function (m) { return MV[m] ? MV[m][2] : ''; }).filter(Boolean).join('·')); });
      if (R.sig.old) L.push('  ⚠ 사고 날짜가 현시도보다 앞섬');
      L.push('  출처: ' + R.sig.src + ' · 어느 현시였는지는 영상으로 확인');
    }
    if (R.sun) L.push('밝기: ' + R.sun.k + ' (일출 ' + R.sun.rise + ' · 일몰 ' + R.sun.set + ' · 근사)');
    if (R.wx) L.push('날씨(모형값): ' + R.wx.tx + ' · ' + R.wx.tmp + '℃ · 강수 앞 3시간 ' + R.wx.p3 + 'mm · 노면 ' + R.wx.road + '(어림) · 출처 Open-Meteo');
    if (R.road && R.road.cross) L.push('도로: ' + R.road.cross.nm + ' — ' + R.road.cross.legs.map(function (l) { return l.from + '쪽 ' + (l.road || '') + ' ' + (l.lanes == null ? '' : l.lanes + '차로 ') + (l.lim ? l.lim + 'km/h' : ''); }).join(' / ') + ' (표준노드링크)');
    if (R.road && R.road.brief) L.push('사고 이력: 10년 ' + R.road.brief.n + '건 · 사망 ' + R.road.brief.dead + ' (TAAS)');
    if (R.road && R.road.zone) L.push('보호구역 시설: ' + R.road.zone.nm + ' ' + R.road.zone.d + 'm (시설 점 · 경계 아님)');
    if (SIM) L.push('정지거리 참고: ' + Math.round(SIM.kmh) + 'km/h · μ' + SIM.mu + ' · 반응 ' + SIM.t + '초 → ' + SIM.tot.toFixed(1) + 'm (물리 식 근사)');
    return L.join('\n');
  }
  $('bCopy').onclick = function () {
    var t = summary(), b = this;
    var done = function () { b.textContent = '✅ 복사함'; setTimeout(function () { b.textContent = '📋 글로 복사'; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { window.prompt('복사하세요', t); });
    else window.prompt('복사하세요', t);
  };

  /* ---------- 사용법 ---------- */
  var GK = 'tg_sago_guide';
  function guide(on) { $('guide').className = on ? 'on' : ''; if (!on) try { localStorage.setItem(GK, '1'); } catch (e) {} }
  $('bHelp').onclick = function () { guide(true); };
  $('gOk').onclick = function () { guide(false); };
  $('guide').addEventListener('click', function (e) { if (e.target === this) guide(false); });

  /* ---------- 시작 ---------- */
  var H0 = readHash();
  $('iWhen').value = S.when; paintPlace(); paintChk(); paintSun(); paintWxIntro(); sim();
  var seen = false; try { seen = !!localStorage.getItem(GK); } catch (e) {}
  if (H0.guide === '1' || !seen) guide(true);
  if (S.lat != null) run();
  /* 점검용 — 읽기만 */
  window.tgSago = { state: function () { return S; }, result: function () { return R; }, sim: function () { return SIM; }, summary: summary, sun: sunAt };
})();
