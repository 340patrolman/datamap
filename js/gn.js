/* 데이터 압축지도 — 🌊 길눈에서 온 사람이 확인코드 없이 여는 「일반용 입구」 (v2.463.0 · 2027-01-02 · 형님 「공개」)
   켜지는 때 = 주소 끝에 #from=gilnun 이 있을 때 · 이 탭에서만(sessionStorage). T-Book 이 연 창(tbk)과 표시 없이 새로 연 주소는 종전 그대로다.
   하는 일 넷: ① 이 탭의 설정을 따로 둔다(이 기기에 저장된 확인코드·레이어·열쇠를 읽지도 바꾸지도 않는다) ② window.TG_GN — pub.js·map2d.js 가 보고 경찰 업무 층·도구·자료를 뺀다
   ③ 그래도 글에 남은 줄은 화면에서 감춘다(그물 · 아래 BAD) ④ 「길눈」으로 돌아가는 단추.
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
  var mem = { tg_map2d_onb: '1', tg_map2d_ask1: '1', tg_map2d_shop1: '1', tg_map2d_hint1: '1', tg_map2d_coach1: '1', tg_map2d_crowd1: '1', tg_map2d_lyv: '1', tg_map2d_exb1: '1', tg_map2d_cat: 'people', tg_map2d_mid: 'pop' };
  var d0 = new Date(); mem.tg_map2d_tip_v1 = JSON.stringify({ f: +d0, l: d0.getFullYear() + '-' + (d0.getMonth() + 1) + '-' + d0.getDate() });
  var box = { getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[String(k)] = String(v); }, removeItem: function (k) { delete mem[String(k)]; },
    clear: function () { mem = {}; }, key: function (i) { return Object.keys(mem)[i] || null; } };
  Object.defineProperty(box, 'length', { get: function () { return Object.keys(mem).length; } });
  try { Object.defineProperty(window, 'localStorage', { value: box, configurable: true }); } catch (e) {}
  if (window.localStorage !== box) return;   /* 따로 두지 못하는 브라우저면 이 입구를 열지 않는다(종전 확인코드 화면) */

  window.TG_GN = {
    /* 켤 수 없는 층 */
    hidL: 'acc acc10 accr fatal10 fatal risk szh cam pkcctv tow spd sgm facs sig sigu sigx tlt sens ctlb pbtn tgis spot spota hot hot10 jct pri drunk bar duir play inn runw srcctv srbell srlamp glamp sr112 srsvc evt crowd utc lutic lev lcc pol jur upb pbox g250 reach volp vol exv lore evb fldl und hcab advb hyd fw walk'.split(' '),
    hidT: 'dec sky share yakdo yodo sago pidx orc lnk sim mrg pstat rad prd gdr nav guide get'.split(' '),
    /* 열 수 있는 카드 — 여기 없는 카드는 열지 않는다 */
    cards: 'dong near ri sub exit store hira petb stay minbak flodge l250 f250 jgg jgc land rtc rone rent szone trd tdg ltd schl her lwx lair lak lkma lsac lspd lsbk lspk sz ggbrt busd msub lbs lbv taxl bizpin ggzpin ggc ggt frn fst fire gov pub home'.split(' '),
    jurName: true
  };
  /* ② 받지 않는 자료 */
  window.TG_GN.no = /(^|\/)data\/(police-(stats|index|func|staff|card)|police-func\/.*|enforce-|npa-stats|call112|acc-rate-police|dui-|night-shift|taas|hot10-|int-brief|sig-field|onto-|tgis-(seocho|seoul|ctl|pe)|sig-tgis|cameras-|spot-seocho|live-acc|decide|rally-|signal-tod|sigdir\/|sigplan)|\/(jct|taas10|taas250)[^\/]*\.json$|(^|\/)ontology-core\//;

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
  var css = document.createElement('style'); css.textContent = '[data-gnx]{display:none!important}:root.gn #m2dSkyB,:root.gn #m2dGuideB,:root.gn #m2dHomeB,:root.gn [data-give],:root.gn [data-lnk],:root.gn [data-game],:root.gn [data-story],:root.gn [data-dday],:root.gn [data-pc],:root.gn [data-fb],:root.gn [data-ai],:root.gn [data-pguide],:root.gn [data-orc],:root.gn .fbx,:root.gn #m2dPreCD,:root.gn #m2dPreC,:root.gn #m2dLad,:root.gn .orcg2,:root.gn [data-orch],:root.gn details.rel,:root.gn #m2dSimAChip,:root.gn #m2dOnto,:root.gn .sitc,:root.gn .psec.sith,:root.gn #m2dSit,:root.gn #m2dPre{display:none!important}'
    + '#gnBack{flex:0 0 auto;display:inline-flex;align-items:center;height:36px;padding:0 12px;border-radius:18px;background:#0b5c96;color:#fff;font-size:13.5px;font-weight:800;text-decoration:none;white-space:nowrap}';
  (document.head || document.documentElement).appendChild(css); document.documentElement.classList.add('gn');

  /* ④ 돌아가기 + 그물 걸기 */
  function start() { var r = document.querySelector('#m2dTop .row1'); if (r && !document.getElementById('gnBack')) { var a = document.createElement('a'); a.id = 'gnBack'; a.href = '../gilnun/#dong'; a.textContent = '‹ 길눈'; a.setAttribute('aria-label', '길눈으로 돌아가기'); r.insertBefore(a, r.firstChild); }
    sweep(document.body); new MutationObserver(function (L) { L.forEach(function (m) { if (m.type === 'characterData') sweep(m.target); else [].forEach.call(m.addedNodes, sweep); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  if (M.test(H)) { var h2 = H.replace(M, '$1').replace(/[#&]$/, ''); try { history.replaceState(null, '', location.pathname + location.search + h2); } catch (e) {} }
})();
