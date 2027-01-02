/* 데이터 압축지도 — 🔒 일반용 기기에서 감추기 (v2.450.0 · 2026-12-24 · 형님 「일반용에서 감춰 줘」)
   감추는 기준 = 이 기기에 기억된 코드 종류(tg_map2d_gate): '1' 경찰용(T-Book 이 연 창도 '1') · 'p' 시범용 = 종전 그대로 다 보임 · 'g' 일반용 = 감춤.
   아직 코드를 넣지 않은 기기도 감춘 채로 연다(확인코드 화면 뒤에서 자료를 미리 받지 않게) — 경찰용·시범용 코드를 넣으면 화면을 한 번 다시 연다(index.html 관문).
   여기서 하는 일은 둘: ① window.TG_PUB(감춤 여부) — 화면마다 이 값을 본다(map2d.js · show.js · decide.js · link.js · yakdo.js · guide.html) ② 감춘 자료 파일은 어느 길로 부르든 받지 않는다(fetch 를 여기서 막음).
   자료와 기능은 지우지 않았다 — 코드 종류에 따라 보이는 것만 다르다. 저장소와 자료 파일은 공개라, 주소를 아는 사람은 파일을 열 수 있다(울타리이지 금고가 아니다).
   index.html·guide.html·yodo.html 의 맨 앞(다른 스크립트보다 먼저)에서 읽는다 */
(function () {
  'use strict';
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  /* k = 코드 종류. 코드가 없어도 T-Book 확인을 거친 기기(entry_gate_ok)는 경찰용과 같이 본다 */
  window.tgPubOf = function (k) { return k !== '1' && k !== 'p' && !(k === '' && get('entry_gate_ok') === '1'); };
  var P = window.TG_PUB = window.tgPubOf(window.TG_TBK ? '1' : get('tg_map2d_gate'));
  /* 받지 않는 파일 — 경찰청 도시교통정보센터(UTIC) 자료(교차로 CCTV · 시내 돌발 둘 · 인천·대구·대전 신호 계획) · UTIC 돌발이 섞인 파일(사건 모음 · 엮임 보기 코어) · 「오늘의 결정」 자료 */
  var NO = /(^|\/)data\/(utic-ims|live-ims-seoul|cctv-utic-seoul|signal-tod-(incheon|daegu|daejeon)|onto-events|decide-seocho)\.json|(^|\/)data\/decide\/|(^|\/)ontology-core\/data\/core-(seocho|six)(\.json|\/)/;
  var GN = window.TG_GN;   /* 길눈에서 온 일반용 입구(js/gn.js) — 경찰 업무 자료까지 받지 않는다 */
  window.tgPubNo = function (u) { u = String(u || '').split(/[?#]/)[0]; return NO.test(u) || !!(GN && GN.no.test(u)); };
  if (!P) return;
  document.documentElement.classList.add('pub');
  var of = window.fetch; if (!of) return;
  window.fetch = function (u) { var s = u && u.url || u; if (window.tgPubNo(s)) return Promise.resolve(new Response('null', { status: 404, statusText: 'hidden', headers: { 'Content-Type': 'application/json' } })); return of.apply(window, arguments); };
})();
