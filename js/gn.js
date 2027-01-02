/* 데이터 압축지도 — 🌊 길눈에서 온 사람이 확인코드 없이 여는 「일반용 입구」 (v2.463.0 · 2027-01-02 · 형님 「공개」)
   켜지는 때 = 주소 끝에 #from=gilnun 이 있을 때 · 이 탭에서만(sessionStorage). T-Book 이 연 창(tbk)과 표시 없이 새로 연 주소는 종전 그대로다.
    하는 일 다섯: ① 이 탭의 설정을 따로 둔다(이 기기에 저장된 확인코드·레이어·열쇠를 읽지도 바꾸지도 않는다) ② window.TG_GN — pub.js·map2d.js 가 보고 경찰 업무 층·도구·자료를 뺀다
   ③ 그래도 글에 남은 줄은 화면에서 감춘다(그물 · 아래 BAD) ④ 「길눈」으로 돌아가는 단추.
   ⑤ v2.465.0 길눈과 한 앱처럼 — 길눈의 색·글씨·세 주제(#gt=econ|life|biz)를 입히고, 길눈 화면 안(iframe)에서 열렸으면 돌아갈 때 길눈에 알린다. 경찰용은 이 파일이 돌지 않아 그대로다.
   울타리이지 금고가 아니다 — 자료 파일은 공개 저장소에 있어 주소를 아는 사람은 그대로 받을 수 있다. index.html 에서 관문 스크립트보다 먼저 읽는다. */
(function () {
  'use strict';
  var KEY = 'tg_map2d_gn', H = location.hash || '', M = /([#&])from=gilnun(?![a-z0-9])&?/, on = false;
  try {
    if (/[#&]tbk=/.test(H)) sessionStorage.removeItem(KEY);
    else if (M.test(H)) sessionStorage.setItem(KEY, '1');
    else { var nv = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]; if (!nv || nv.type === 'navigate') sessionStorage.removeItem(KEY); }
    on = sessionStorage.getItem(KEY) === '1';
  } catch (e) { on = M.test(H) && !/[#&]tbk=/.test(H); }
  if (!on) return;

  /* ① 이 탭만의 설정 — 처음 여는 안내 창은 이미 본 것으로 둔다 */
  var mem = { tg_map2d_onb: '1', tg_map2d_ask1: '1', tg_map2d_shop1: '1', tg_map2d_hint1: '1', tg_map2d_coach1: '1', tg_map2d_crowd1: '1', tg_map2d_lyv: '1', tg_map2d_exb1: '1', tg_map2d_cat: 'people', tg_map2d_mid: 'pop', tg_map2d_wideoff: '1', tg_map2d_cardh2: '0.58' };
  /* v2.471.0 낮밤 — 길눈 설정에서 고른 것(gn_skin)을 따른다. 읽기만 한다. 고르지 않았으면 길눈처럼 낮 */
  try { var sk = localStorage.getItem('gn_skin'); mem.tg_map2d_mode = sk === 'night' ? 'dark' : sk === 'auto' ? 'auto' : 'light'; } catch (e) { mem.tg_map2d_mode = 'light'; }
  var d0 = new Date(); mem.tg_map2d_tip_v1 = JSON.stringify({ f: +d0, l: d0.getFullYear() + '-' + (d0.getMonth() + 1) + '-' + d0.getDate() });
  var box = { getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[String(k)] = String(v); }, removeItem: function (k) { delete mem[String(k)]; },
    clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; } };
  Object.defineProperty(box, 'length', { get: function () { return Object.keys(mem).length; } });
  try { Object.defineProperty(window, 'localStorage', { value: box, configurable: true }); } catch (e) {}
  if (window.localStorage !== box) return;   /* 따로 두지 못하는 브라우저면 이 입구를 열지 않는다(종전 확인코드 화면) */

  /* 이 지도의 날짜·시각은 모두 우리나라 시각이다 — 기기 시간대가 다르면(외국·시간대가 어긋난 기기) 새벽 자료를 낮에 보여 준다. 그때만 Date 를 서울 시각으로 읽게 한다 */
  if (new Date(2026, 0, 1).getTimezoneOffset() !== -540) (function () {
    var D = Date, K = 9 * 36e5, P = D.prototype, U = ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'];
    var G = {}; U.concat('Day').forEach(function (n) { G[n] = P['getUTC' + n]; });
    function S(a) { return D.UTC.apply(D, a) - K; }
    function N(a) { var t; if (a.length > 1) { t = new D(S(a)); if (a[0] >= 0 && a[0] < 100) t = new D(S([1900 + a[0]].concat([].slice.call(a, 1)))); return t; }
      if (!a.length) return new D(); if (typeof a[0] === 'string') return new D(R(a[0])); return new D(a[0]); }
    function R(x) { var m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.(\d+))?)?$/.exec(x) || /^(\d{4})\/(\d\d?)\/(\d\d?)(?: (\d\d?):(\d\d)(?::(\d\d))?)?$/.exec(x); return m ? S([+m[1], m[2] - 1, +m[3], +m[4] || 0, +m[5] || 0, +m[6] || 0, 0]) : D.parse(x); }
    function X() { return this instanceof X ? N(arguments) : N([]).toString(); }
    X.prototype = P; P.constructor = X; X.now = D.now; X.UTC = D.UTC; X.parse = R;
    U.concat('Day').forEach(function (n) { P['get' + n] = function () { return G[n].call(new D(this.getTime() + K)); }; });
    U.forEach(function (n) { var f = P['setUTC' + n]; P['set' + n] = function () { var t = new D(this.getTime() + K); f.apply(t, arguments); return this.setTime(t.getTime() - K); }; });
    P.getTimezoneOffset = function () { return -540; };
    ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'].forEach(function (n) { var f = P[n]; P[n] = function (l, o) { return f.call(this, l, Object.assign({ timeZone: 'Asia/Seoul' }, o)); }; });
    window.Date = X;
  })();

  /* 길눈의 세 주제 — [동네를 볼 때 켜는 층, 넓게 볼 때 켜는 층, 레이어 판의 큰 갈래, 작은 갈래]
     v2.468.0 그 아래는 길눈 첫 화면의 「이럴 때 이렇게 써요」 — 누르면 그 주제 하나만 켜진 채 열린다(넷째 뒤의 글자 = 함께 펴는 도구) */
  var LN = ['tcw', 'tar', 'ttx', 'tsz', 'tpk', 'tbus', 'tgdl', 'tisl', 'thmp', 'ban1', 'ban2', 'ban3', 'exit'], SETS = { econ: [['home'], ['wagep'], 'biz', 'estate'], life: [['hira', 'edu', 'gpark'], ['lwx', 'lair'], 'people', 'life'], biz: [['trd', 'szone'], ['b100g'], 'biz', 'spend'],
    price: [['home'], ['rone'], 'biz', 'estate'], kid: [['cc', 'kg', 'edu', 'sz'], ['cc', 'kg', 'edu', 'sz'], 'people', 'care'], med: [['hira'], ['hira'], 'people', 'life'], park: [['gpark'], ['gpark'], 'people', 'life'],
    walk: [['stz'], ['stz'], 'people', 'move'], bus: [['bsf', 'bstop', 'sub'], ['trn'], 'people', 'move'], sub: [['sbh'], ['sbh'], 'people', 'move'], lane: [LN, LN, 'marks', 'mark'], rain: [['flt', 'flr'], ['lrad', 'lwx'], 'wx', 'season'], train: [['trn'], ['trn'], 'people', 'move'],
    shop: [['trd', 'szone'], ['b100g'], 'biz', 'spend'], sale: [['sales'], ['sales'], 'biz', 'spend'], people: [['live250'], ['live250'], 'people', 'pop'], rent: [['rtc', 'rent'], ['rent'], 'biz', 'estate'], stay: [['stay', 'fl250'], ['fdong'], 'people', 'pop'],
    seat: [['trd'], ['b100g'], 'biz', 'spend', 'biz'], cost: [['home'], ['rone'], 'biz', 'estate', 'live'], deal: [['home'], ['rone'], 'biz', 'estate', 'deal'], tax: [['home'], ['rone'], 'biz', 'estate', 'tax'] };
  var TOPIC = (/[#&]gt=([a-z]+)/.exec(H) || [])[1] || null; if (!Object.prototype.hasOwnProperty.call(SETS, TOPIC)) TOPIC = null; var WIDE = TOPIC && !/[#&]v=/.test(H), FR = false; try { FR = window.parent !== window; } catch (e) { FR = true; }
  window.TG_GN = {
    sets: SETS,
    topic: TOPIC, wide: !!WIDE,
    /* 켤 수 없는 층 */
    hidL: 'acc acc10 accr fatal10 fatal risk szh cam pkcctv tow spd sgm facs sig sigu sigx tlt sens ctlb pbtn tgis spot spota hot hot10 jct pri drunk bar duir play inn runw srcctv srbell srlamp glamp sr112 srsvc evt crowd utc lutic lev lcc pol jur upb pbox g250 reach volp vol exv lore evb fldl und hcab advb hyd fw walk'.split(' '),
    hidT: 'dec sky share yakdo yodo sago pidx orc lnk sim mrg pstat rad prd gdr nav guide get'.split(' '),
    /* 열 수 있는 카드 — 여기 없는 카드는 열지 않는다 */
    cards: 'dong near rgo ri sub exit store hira petb stay minbak flodge l250 f250 jgg jgc land rtc rone rent szone trd tdg ltd schl her lwx lair lak lkma lsac lspd lsbk lspk sz ggbrt busd msub lbs lbv taxl bizpin ggzpin ggc ggt frn fst fire gov pub home'.split(' '),
    jurName: true
  };
  /* ② 받지 않는 자료 */
  window.TG_GN.no = /(^|\/)data\/(police-(stats|index|func|staff|card)|police-func\/.*|enforce-|npa-stats|call112|acc-rate-police|dui-|night-shift|taas|hot10-|int-brief|sig-field|onto-|tgis-(seocho|seoul|ctl|pe)|sig-tgis|cameras-|spot-seocho|live-acc|decide|rally-|signal-tod|sigdir|sig-audit|sigplan)|\/(jct|taas10|taas250)[^\/]*\.json$|(^|\/)ontology-core\//;

  /* ③ 그물 — 글이 아래 말에 걸리면 그 줄(또는 칸)을 감춘다. 지우지 않고 감추기만 한다(다른 코드가 그 칸을 찾다 멈추지 않게) */
  var BAD = /단속|검거|범죄|112 ?(신고|출동|위치|안전)|순찰|음주|TAAS|T-?GIS|UTIC|교통사고|사망사고|사고 ?(많|10년|위험|다발|원인|자료|조사|\(|비율|→|약도|건수|가 (가장|몰))|사고·|·사고|관내|근무|출동|최초보고|현장 지식|엮임|엮어서|다발지|지구대|파출소|치안센터|경찰(?!서 ?관할|서<|서$)|경찰서별|집회|시설담당|신호주기|돌발|소유자|형님/;
  var KEEP = /^(👮 ?)?(경찰서 )?관할/, UNIT = 'li,p,tr,.r,.cap,.dgc,.dsn,.dsy>span,.src,.desc,.sdnt,.sdrow,.lg-n,summary,button,a,label,h3,h4,.vzr,.tg,.th,small,option';
  function hide(el) { if (el && el.nodeType === 1 && !el.hasAttribute('data-gnx')) el.setAttribute('data-gnx', ''); }
  function part(el) {
    if (el.tagName === 'BUTTON' && /^\s*(신호|사고|📍?\s*지점|\S*\s*250m 칸)\s*$/.test(el.textContent)) { hide(el); return; }
    var t = (el.textContent || '') + ' ' + (el.tagName === 'BUTTON' ? el.getAttribute('title') || '' : ''); if (t.length > 1400 || !BAD.test(t)) return;
    if (el.tagName === 'SMALL') { if (!el.closest('.dgc,button')) hide(el); return; }
    if (el.matches('.r,.dgc') && KEEP.test(t.trim())) { [].forEach.call(el.querySelectorAll('small,em'), function (x) { if (BAD.test(x.textContent)) hide(x); }); return; }
    if (el.tagName === 'SUMMARY') { hide(el.parentNode); return; }
    if (el.classList.contains('cap') || el.classList.contains('dh')) { hide(el); for (var n = el.nextElementSibling; n && !n.matches('.cap,.dh,.r,details,h3,h4,.src'); n = n.nextElementSibling) hide(n); return; }
    /* 여러 문장이 든 글은 걸린 문장이 든 조각만 — 조각을 나눌 수 없으면 통째로 */
    hide(el); if (el.tagName === 'BUTTON' && el.parentNode.classList.contains('lyw')) hide(el.parentNode);
  }
  function sweep(root) { if (!root || root.nodeType !== 1) { root = root && root.parentElement; if (!root) return; }
    if (root.closest('#gnBack,script,style,canvas')) return;
    var up = root.closest(UNIT); if (up && up !== root) part(up);
    if (root.matches(UNIT)) part(root); [].forEach.call(root.querySelectorAll(UNIT), part);
    if (root.id === 'm2dFoot' || root.querySelector('#m2dFoot') || root.closest('#m2dFoot')) { var ft = document.getElementById('m2dFoot'); [].forEach.call(ft.childNodes, function (x) { if (x.nodeType === 3 && /TAAS|경찰청/.test(x.data)) x.data = x.data.replace(/ ?· ?TAAS·도로교통공단| ?· ?경찰청/g, ''); }); }
    /* 속이 다 감춰진 묶음은 제목까지 */
    [].forEach.call(root.querySelectorAll('details.dgrp,details.sdx,.hsec,.orcq,.sitc'), function (d) { var a = [].filter.call(d.children, function (c) { return c.tagName !== 'SUMMARY' && c.tagName !== 'H4'; }); if (a.length && !a.some(vis)) hide(d); }); }
  function vis(c) { if (c.hasAttribute('data-gnx')) return false; if (!c.children.length) return !!(c.textContent || '').trim() || /^(IMG|CANVAS|svg|INPUT)$/i.test(c.tagName); return [].some.call(c.childNodes, function (x) { return x.nodeType === 3 ? !!x.data.trim() : x.nodeType === 1 && vis(x); }); }
  window.TG_GN.bad = BAD; window.TG_GN.sweep = sweep;
  /* ⑤ 길눈 옷 — 색은 길눈 app.css 의 :root 와 같은 값 */
  var LOOK = [
    '@font-face{font-family:Pre;src:url(../gilnun/fonts/Pretendard-Medium.subset.woff2) format("woff2");font-weight:100 650;font-display:swap}',
    '@font-face{font-family:Pre;src:url(../gilnun/fonts/Pretendard-ExtraBold.subset.woff2) format("woff2");font-weight:651 900;font-display:swap}',
    '@view-transition{navigation:auto}',
    ':root.gn{--bg:#f2f5f7;--panel:#fff;--ink:#11202c;--ink2:#4d5b66;--line:#dde4e9;--acc:#0d5c94;--chip:#f2f5f7;--chipOn:#0d5c94;--chipOnInk:#fff;--sun:#ffc93c;--sh:0 1px 2px #11202c14,0 6px 18px #11202c1f;--sh2:0 1px 2px #11202c14,0 14px 36px #11202c33;--sea:linear-gradient(168deg,#0f5f99,#1b75b0)}',
    ':root.gn.dark{--bg:#0d1728;--panel:#16233a;--ink:#f3f6fa;--ink2:#b4c0cf;--line:#2a3a54;--acc:#8fd0f7;--chip:#1e2f4b;--chipOn:#8fd0f7;--chipOnInk:#0d1728;--sun:#ffb765;--sea:linear-gradient(168deg,#0a1322,#122743)}',
    ':root.gn body,:root.gn button,:root.gn input,:root.gn select,:root.gn textarea,:root.gn #m2dQuick button{font-family:Pre,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif!important}',
    ':root.gn body{-webkit-font-smoothing:antialiased;letter-spacing:-.01em}',
    /* 위 막대 = 길눈 첫 화면의 바다 */
    ':root.gn #m2dTop{background:var(--sea);color:#fff;box-shadow:0 6px 18px #0d4f8033}',
    ':root.gn #m2dTop .row1>button,:root.gn #m2dTop .row1>#gnBack,:root.gn #m2dChips>button,:root.gn #m2dQC button,:root.gn #m2dTime button{background:#ffffff1f!important;border:1px solid #ffffff73!important;color:#fff!important;box-shadow:none!important;border-radius:999px!important;font-weight:800!important}',
    ':root.gn #m2dTop .row1>#m2dFindB,:root.gn #m2dTop .row1>#m2dHomeB2,:root.gn #m2dTop .row1>#m2dDN{border-color:transparent!important}',
    ':root.gn #m2dTop .row1>#m2dFold{background:#fff!important;color:#11202c!important;border-color:#fff!important}:root.gn #m2dTop #m2dFold b{background:#0d5c94!important;color:#fff!important}',
    ':root.gn #m2dQC{border-left-color:#ffffff4d}:root.gn #m2dQC button.on,:root.gn #m2dTime button.on,:root.gn #gnTp button[aria-pressed=true]{background:var(--sun)!important;border-color:var(--sun)!important;color:#11202c!important}',
    ':root.gn #m2dTime b,:root.gn #m2dFindMsg{color:#fff}:root.gn #m2dTime input[type=range]{accent-color:var(--sun)}:root.gn #m2dFindRow input{border:0;border-radius:14px;min-height:44px}',
    '#gnBack{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 13px 0 9px;font-size:15px;text-decoration:none;white-space:nowrap}#gnBack img{width:22px;height:22px;border-radius:6px}',
    '#gnTp{display:flex;flex:0 0 auto;gap:4px}#gnTp button{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 13px;border-radius:999px;border:1px solid #ffffff73;background:#ffffff1f;color:#fff;font-size:14px;font-weight:800;cursor:pointer}#gnTp svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}',
    '@media(max-width:480px){#gnTp svg{display:none}#gnTp button{height:32px;padding:0 11px}#gnBack{padding:0 11px 0 7px}}',
    /* 지도 위 단추·줄 */
    ':root.gn #m2dZoom button{border-radius:999px!important}:root.gn #m2dZoom #m2dToolB{background:var(--panel)!important;border-radius:18px!important}:root.gn #m2dQuick,:root.gn #m2dWide{border-color:transparent;box-shadow:var(--sh)}',
    ':root.gn body:has(#m2dWide:not([hidden])) #m2dQuick{display:none}',
    ':root.gn #m2dFoot{background:#ffffffc7;color:var(--ink2)}:root.gn.dark #m2dFoot{background:#16233ac7}',
    /* 카드 — 손잡이가 닫기·글씨 단추를 덮던 것(PC)도 여기서 푼다 */
    ':root.gn #m2dCard,:root.gn #m2dPanel,:root.gn #m2dReg,:root.gn #m2dLeg,:root.gn #m2dTool{border-color:transparent!important;box-shadow:var(--sh2)!important}',
    ':root.gn #m2dCard h3{font-size:22px!important;font-weight:800;letter-spacing:-.03em;line-height:1.25;margin-right:156px}',
    ':root.gn #m2dCard>.x,:root.gn #m2dCard>.tzb{z-index:7}:root.gn #m2dCard.haslad>.x{display:block!important}:root.gn #m2dCard.haslad>.tzb{display:inline-flex!important}:root.gn #m2dCard h3 .hx{display:none!important}',
    ':root.gn #m2dCard .x,:root.gn #m2dCard .ladx,:root.gn #m2dPanel .ph .x,:root.gn #m2dReg .ph .x,:root.gn [data-px="x"],:root.gn [data-bx="x"],:root.gn [data-rx="x"],:root.gn [data-rg="x"],:root.gn [data-close],:root.gn #m2dLegX,:root.gn #m2dGetX{background:#11202c!important;color:#fff!important;border-radius:999px!important;box-shadow:none!important}:root.gn.dark #m2dCard .x{background:#f3f6fa!important;color:#0d1728!important}',
    ':root.gn #m2dCard h3 .dgbc{display:block;font-size:14px;font-weight:500;letter-spacing:0;color:var(--ink2);line-height:1.5}:root.gn #m2dCard .dgtag{vertical-align:3px}',
    ':root.gn #m2dEst{border:0;border-radius:20px;padding:10px 12px;box-shadow:var(--sh2);background:var(--panel)}:root.gn #m2dEst button,:root.gn #m2dEst button.tax,:root.gn #m2dEst button.deal{border-color:var(--line);background:var(--chip);color:var(--ink)}:root.gn #m2dEst button.on{background:var(--acc);border-color:var(--acc);color:var(--chipOnInk)}',
    '@media(max-width:759px){:root.gn body:not(.gnest) #m2dEst>.hf,:root.gn body:not(.gnest) #m2dEst>small,:root.gn body:not(.gnest) #m2dEst>div:not(#m2dEstSc):not(.hsc),:root.gn body:not(.gnest) #m2dEst .lg-n{display:none}:root.gn #m2dEst{bottom:calc(50px + env(safe-area-inset-bottom))}}@media(min-width:760px){:root.gn #m2dEst [data-est=gnm]{display:none}:root.gn #gnCap{bottom:74px}}',
    ':root.gn.gnt body.chipfold #m2dQC button.on{display:none!important}:root.gn body.legon #gnCap{display:none}',
    '#gnCap{position:fixed;left:10px;bottom:calc(50px + env(safe-area-inset-bottom));z-index:4;max-width:min(420px,calc(100vw - 84px));padding:10px 15px;border:0;border-radius:18px;background:var(--panel);color:var(--ink);box-shadow:var(--sh);font-size:14px;line-height:1.45;font-weight:500;text-align:left;word-break:keep-all;cursor:pointer}#gnCap b{display:block;font-size:15.5px;letter-spacing:-.02em}#gnCap:empty,body.cardon #gnCap,body.pnlon #gnCap{display:none}#gnCap i{display:block;height:8px;border-radius:4px;margin:6px 0 2px}#gnCap em{font-style:normal}#gnCap span{display:flex;justify-content:space-between;font-size:12.5px;color:var(--ink2)}',
    /* v2.467.0 맨 위 쉬운 설명 */
    '.gsgo{margin-top:12px;min-height:46px;width:100%;border:0;border-radius:14px;background:#0d5c94;color:#fff;font:inherit;font-weight:800;font-size:16px;cursor:pointer}',
    '.gsay{margin:10px 0 12px;padding:15px 17px 14px;border-radius:20px;background:#e9f3fa;color:var(--ink)}:root.gn.dark .gsay{background:#1b2f4d}.gsay>b{display:block;font-size:20px;font-weight:800;line-height:1.35;letter-spacing:-.03em;word-break:keep-all}.gsay p{margin:5px 0 0!important;font-size:15.5px;line-height:1.55;word-break:keep-all}.gsay dl{margin:11px 0 0;border-top:1px solid #0d5c9426}:root.gn.dark .gsay dl{border-color:#8fd0f733}.gsay dl>div{display:flex;gap:12px;padding:9px 0 0}.gsay dt{flex:0 0 32px;font-size:15px;font-weight:800;color:#0d5c94;line-height:1.55}:root.gn.dark .gsay dt{color:#8fd0f7}.gsay dd{margin:0;min-width:0;font-size:15.5px;line-height:1.55;word-break:keep-all}.gsw{min-height:190px}',
    ':root.gn .tzb button{border:0;border-radius:999px!important;background:var(--chip)}',
    ':root.gn #m2dCard .dgc{border:0;background:var(--chip);border-radius:16px;padding:10px 12px}:root.gn #m2dCard .dgc b{font-size:17px;letter-spacing:-.02em}',
    '@media(min-width:760px){:root.gn #m2dCard{border-radius:22px!important;right:72px}:root.gn #m2dCard>.grab{height:14px;pointer-events:none}:root.gn #m2dCard>.grab i{display:none}:root.gn #m2dCard>.x,:root.gn #m2dCard>.tzb{top:12px}:root.gn #m2dCard>.tzb{right:88px}}'
  ].join('');
  var SVG = { econ: '<path d="M4 20V12m5.3 8V8m5.3 12v-6M20 20V4"/>', life: '<path d="M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z"/>', biz: '<path d="M4.5 10.5V20h15v-9.5M3 9l2-5h14l2 5c0 1.700-1.300 2.500-2.700 2.500S15 10.700 15 9c0 1.700-1.400 2.500-3 2.500S9 10.700 9 9c0 1.700-1.800 2.500-3.200 2.500S3 10.700 3 9zM10 20v-5h4v5"/>' };
  /* 지도 글 속에 박힌 파랑·보라도 길눈의 바다색으로(이 탭의 화면 꾸밈 글에서만) */
  function dye() { [].forEach.call(document.querySelectorAll('style'), function (x) { if (x === css || x.hasAttribute('data-gnd')) return; var t = x.textContent, u = t.replace(/#2563eb|#1d4ed8|#1e3a8a/gi, '#0d5c94').replace(/rgba\((37, ?99, ?235|29, ?78, ?216),/g, 'rgba(13,92,148,').replace(/#7c3aed|#6d28d9/gi, '#0d6fae').replace(/#f5f3ff|#ede9fe/gi, '#eaf2f7').replace(/#4c1d95|#5b21b6/gi, '#0d4f80'); x.setAttribute('data-gnd', ''); if (u !== t) x.textContent = u; }); }
  function topics() { var c = document.getElementById('m2dChips'); if (!c || document.getElementById('gnTp')) return; var d = document.createElement('div'); d.id = 'gnTp'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', '주제 고르기');
    d.innerHTML = [['econ', '경제'], ['life', '생활'], ['biz', '창업']].map(function (t) { return '<button type="button" data-gt="' + t[0] + '" aria-pressed="' + (t[0] === TOPIC) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + SVG[t[0]] + '</svg>' + t[1] + '</button>'; }).join(''); c.insertBefore(d, c.firstChild);
    var k = document.createElement('button'); k.type = 'button'; k.id = 'gnCap'; k.setAttribute('aria-label', '지금 보이는 색 설명, 누르면 범례'); k.onclick = function () { var g = document.getElementById('m2dLegB'); if (g) g.click(); }; document.body.appendChild(k); if (LAST) window.TG_GN.seen(LAST[0], LAST[1]);
    d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && window.TG_GN.pick) window.TG_GN.pick(b.getAttribute('data-gt')); }); }
  /* 지금 색이 무엇인지 한 줄 — 누르면 자세한 범례가 열린다 */
  var CAP = { econ1: '<b>사는 사람의 한 해 급여</b><i style="background:linear-gradient(90deg,rgba(13,92,148,.07),rgba(13,92,148,.54))"></i><span><em>적음</em><em>많음</em></span>', life1: '<b>지금 날씨와 공기</b>동그라미를 누르면 그곳의 날씨와 미세먼지가 나와요', biz1: '<b>한 해 사이 생활 가게 수</b><i style="background:linear-gradient(90deg,rgba(13,111,174,.54),rgba(13,111,174,.1),rgba(217,58,37,.1),rgba(217,58,37,.54))"></i><span><em>줄었어요</em><em>늘었어요</em></span>', life0: '<b>병원, 학교, 주차장</b>점을 누르면 이름과 전화가 나와요', biz0: '<b>상권 살펴보기</b>서울과 경기는 칸을 누르면 매출이, 다른 곳은 주요 상권이 나와요',
    price0: '<b>집이 팔린 값</b>점을 누르면 언제 얼마에 팔렸는지 나와요', price1: '<b>아파트값 한 달 오르내림</b><i style="background:linear-gradient(90deg,rgba(37,99,235,.6),rgba(255,255,255,.6),rgba(220,38,38,.6))"></i><span><em>내림</em><em>오름</em></span>', kid0: '<b>아이가 다니는 곳</b>어린이집, 유치원, 학교와 어린이보호구역이에요', med0: '<b>병원과 약국</b>점을 누르면 과목과 전화가 나와요', park0: '<b>주차장</b>점을 누르면 요금과 면수가 나와요',
    walk0: '<b>역과 정류장까지 걷는 시간</b>초록일수록 가까운 길이에요', bus0: '<b>버스가 오는 횟수</b>버스 회사가 신고한 간격으로 센 값이에요. 서울 시내버스는 이 자료에 없어요', bus1: '<b>기차로 서울까지</b>역을 누르면 걸리는 시간이 나와요', train0: '<b>기차로 서울까지</b>역을 누르면 걸리는 시간이 나와요', sub0: '<b>역이 붐비는 때</b>위의 시각을 바꾸면 그때의 붐빔으로 바뀌어요. 수도권만 나와요', lane0: '<b>차로와 횡단보도</b>더 크게 보면 화살표와 금지 표지까지 나와요. 서울만 나와요', rain0: '<b>물에 잠겼던 곳</b>2010년부터 남은 기록이에요. 서울만 나와요', rain1: '<b>지금 비구름과 날씨</b>서울을 크게 보면 잠겼던 곳이 나와요',
    shop0: '<b>상권 살펴보기</b>서울과 경기는 칸을 누르면 매출이, 다른 곳은 주요 상권이 나와요', shop1: '<b>한 해 사이 생활 가게 수</b><i style="background:linear-gradient(90deg,rgba(13,111,174,.54),rgba(13,111,174,.1),rgba(217,58,37,.1),rgba(217,58,37,.54))"></i><span><em>줄었어요</em><em>늘었어요</em></span>', sale0: '<b>시간마다 카드 매출</b>진할수록 많이 팔려요. 위의 시각을 바꿔 보세요. 서울만 나와요', people0: '<b>그 시각에 있는 사람 수</b>250m 칸마다예요. 위의 시각을 바꿔 보세요. 서울만 나와요', rent0: '<b>상가가 팔린 값과 임대료</b>점이나 칸을 누르면 나와요. 팔린 값은 서울과 경기만 있어요', rent1: '<b>상권마다 임대료와 빈 상가</b>점을 누르면 나와요', stay0: '<b>묵는 곳</b>서울은 그 시각에 머무는 외국인 수도 칸으로 나와요', stay1: '<b>외국인 주민 비율</b>진할수록 많아요. 크게 보면 숙박업소가 나와요' };
  ['kid', 'med', 'park', 'walk', 'sub', 'lane', 'sale', 'people', 'train'].forEach(function (k) { CAP[k + 1] = k === 'train' ? CAP[k + 0] : '<b>' + /<b>(.*?)<\/b>/.exec(CAP[k + 0])[1] + '</b>지도를 더 크게 보면 나와요'; });
  ['seat|shop', 'cost|price', 'deal|price', 'tax|price'].forEach(function (x) { x = x.split('|'); CAP[x[0] + 0] = CAP[x[1] + 0]; CAP[x[0] + 1] = CAP[x[1] + 1]; });
  CAP.calm0 = CAP.calm1 = '<b>보고 싶은 것을 골라 켜요</b>위의 경제, 생활, 창업을 누르면 지도에 얹혀요. 한 번 더 누르면 꺼져요';
  var LAST = TOPIC ? null : ['calm', 1];
  window.TG_GN.seen = function (t, near) { LAST = [t, near]; document.documentElement.classList.toggle('gnt', !!t && t !== 'calm'); var c = document.getElementById('gnCap'); if (c) c.innerHTML = (t && CAP[t + (near ? 0 : 1)]) || '';
    [].forEach.call(document.querySelectorAll('#gnTp button'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-gt') === t ? 'true' : 'false'); }); };
  function tell(w) { try { window.parent.postMessage(w, '*'); } catch (e) {} }
  var css = document.createElement('style'); css.textContent = '[data-gnx]{display:none!important}:root.gn #m2dSkyB,:root.gn #m2dGuideB,:root.gn #m2dHomeB,:root.gn [data-give],:root.gn [data-lnk],:root.gn [data-game],:root.gn [data-story],:root.gn [data-dday],:root.gn [data-pc],:root.gn [data-fb],:root.gn [data-ai],:root.gn [data-pguide],:root.gn [data-orc],:root.gn .fbx,:root.gn #m2dPreCD,:root.gn #m2dPreC,:root.gn #m2dLad,:root.gn .orcg2,:root.gn [data-orch],:root.gn details.rel,:root.gn #m2dSimAChip,:root.gn #m2dOnto,:root.gn .sitc,:root.gn .psec.sith,:root.gn #m2dSit,:root.gn #m2dPre{display:none!important}'
    + LOOK;
  (document.head || document.documentElement).appendChild(css); document.documentElement.classList.add('gn');

  /* 도구까지 함께 펴는 쓰임 — 지도를 다 편 뒤 도구 판의 그 단추를 눌러 준다 */
  function tool(k) { (function w(n) { var l = document.getElementById('m2dLoad'), b = document.getElementById('m2dToolB'); if (n > 80) return; if (!b || (l && l.style.display !== 'none')) return setTimeout(function () { w(n + 1); }, 200); setTimeout(function () { b.click(); var t = document.querySelector('#m2dTool [data-tool="' + k + '"]'); if (t) t.click(); }, 900); })(0); }
  /* ④ 돌아가기 + 그물 걸기 */
  function start() { var r = document.querySelector('#m2dTop .row1'); if (r && !document.getElementById('gnBack')) { var a = document.createElement('a'); a.id = 'gnBack'; a.href = '../gilnun/#dong'; a.innerHTML = '‹<img src="../gilnun/icons/icon-192.png" alt="">길눈'; a.setAttribute('aria-label', '길눈으로 돌아가기'); if (FR) { a.href = '#'; a.onclick = function (e) { e.preventDefault(); tell('gn-home'); }; } r.insertBefore(a, r.firstChild); }
    dye(); topics(); if (TOPIC && SETS[TOPIC][4]) tool(SETS[TOPIC][4]); if (FR) (function w(n) { var l = document.getElementById('m2dLoad'); if (n > 60 || (l && l.style.display === 'none')) return tell('gn-ready'); setTimeout(function () { w(n + 1); }, 150); })(0);
    sweep(document.body); new MutationObserver(function (L) { L.forEach(function (m) { if (m.type === 'characterData') sweep(m.target); else [].forEach.call(m.addedNodes, sweep); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }
  if (FR) document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-gnspot]'); if (b) tell('gn-spot:' + b.getAttribute('data-gnspot')); });   /* 상권 카드 → 길눈 「여기서 해도 될까」 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  if (M.test(H)) { var h2 = H.replace(M, '$1').replace(/[#&]$/, ''); if (WIDE) h2 = (h2 || '#') + '&v=36.05,127.75,' + Math.round(Math.max(215e3, 325e3 * Math.min(1, innerWidth / Math.max(1, innerHeight - 70)))); try { history.replaceState(null, '', location.pathname + location.search + h2); } catch (e) {} }
})();
