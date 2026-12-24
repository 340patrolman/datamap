(function () {
  'use strict';
  var KEY = 'tg_map2d_coach1';
  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return true; } }
  function mark() { try { localStorage.setItem(KEY, '1'); } catch (e) {} }
  var h = location.hash || '';
  var force = /[#&]coach=1/.test(h);
  if (!force && (seen() || /(^|[#&])(lat|lon|ly|vw|here|gps|lnk)=/.test(h))) return;
  var STEPS = [
    ['🗂', '보고 싶은 것을 켠다', '위쪽 「🗂 레이어」를 눌러 사고·신호·학교·상권 같은 층을 고릅니다. 여러 개를 함께 켜도 됩니다.', 'm2dFold'],
    ['👆', '지도의 점·구역을 누른다', '켠 층의 점이나 구역을 누르면 그 자리의 카드가 열려 숫자와 출처가 나옵니다.', null],
    ['📖', '막히면 그림으로 본다', '「📖 이용방법」에 질문별 짧은 그림 설명이 있습니다. 「보면서 배우기」에서 따라 해 볼 수 있습니다.', 'm2dGuideB']
  ];
  var i = 0, box = null, lit = null;
  function css() {
    if (document.getElementById('tgCoachCss')) return;
    var s = document.createElement('style'); s.id = 'tgCoachCss';
    s.textContent = '#tgCoach{position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:440px;margin:0 auto;z-index:9000;background:var(--panel,#fff);color:var(--ink,#111827);border:1px solid var(--line,#e2e7ee);border-radius:16px;box-shadow:0 10px 34px rgba(15,23,42,.28);padding:14px 16px 12px;font-size:14px;line-height:1.55}'
      + '#tgCoach .k{font-size:12px;color:var(--ink2,#4b5563);font-weight:700}#tgCoach h3{margin:2px 0 4px;font-size:16px}#tgCoach p{margin:0 0 10px;color:var(--ink2,#4b5563)}'
      + '#tgCoach .b{display:flex;gap:8px;align-items:center}#tgCoach .b button{min-height:40px;padding:0 14px;border-radius:20px;border:1px solid var(--line,#e2e7ee);background:var(--chip,#f3f5f8);color:inherit;font-weight:800;font-size:13.5px;cursor:pointer}'
      + '#tgCoach .b .go{background:var(--chipOn,#2563eb);border-color:var(--chipOn,#2563eb);color:#fff;margin-left:auto}'
      + '.tgCoachLit{outline:3px solid #f59e0b!important;outline-offset:2px;border-radius:10px;animation:tgCoachP 1.1s ease-in-out infinite}@keyframes tgCoachP{50%{outline-color:rgba(245,158,11,.25)}}'
      + '@media (prefers-reduced-motion:reduce){.tgCoachLit{animation:none}}';
    document.head.appendChild(s);
  }
  function unlit() { if (lit) { lit.classList.remove('tgCoachLit'); lit = null; } }
  function close() { unlit(); if (box) { box.remove(); box = null; } mark();
    /* 첫 방문 안내를 본 날은 「💡 오늘의 사용법」(show.js tip)을 본 것으로 친다 — 첫날 안내 창이 셋 잇달아 뜨지 않게 */
    try { var T = JSON.parse(localStorage.getItem('tg_map2d_tip_v1') || '{}') || {}, d = new Date(); if (!T.f) T.f = Date.now(); T.l = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); localStorage.setItem('tg_map2d_tip_v1', JSON.stringify(T)); } catch (e) {} }
  function paint() {
    var s = STEPS[i], last = i === STEPS.length - 1;
    unlit();
    if (s[3]) { var el = document.getElementById(s[3]); if (el) { el.classList.add('tgCoachLit'); lit = el; } }
    box.innerHTML = '<div class="k">처음이신가요? · ' + (i + 1) + ' / ' + STEPS.length + '</div><h3>' + s[0] + ' ' + s[1] + '</h3><p>' + s[2] + '</p>'
      + '<div class="b"><button type="button" data-a="x">건너뛰기</button>'
      + (last ? '<button type="button" data-a="g" class="go">🎬 그림으로 배우기</button>' : '<button type="button" data-a="n" class="go">다음 ›</button>') + '</div>';
  }
  function open() {
    css();
    box = document.createElement('div'); box.id = 'tgCoach'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '처음 사용 안내');
    box.addEventListener('click', function (e) {
      var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'n') { i++; paint(); } else if (a === 'g') { try { localStorage.setItem('tg_map2d_guide1', '1'); } catch (x) {} close(); window.open('guide.html#scenes', '_blank', 'noopener'); } else if (a === 'x') close();
    });
    document.body.appendChild(box); i = 0; paint();
  }
  window.tgCoach = { open: function () { if (!box) open(); } };
  var tries = 0;
  (function wait() {
    var r = document.documentElement;
    /* v3 (지도 v2.449.0) 처음 질문 창(#m2dOnb 「무엇부터 볼까요?」)이나 답 카드가 떠 있으면 닫힐 때까지 기다린다 — v4 (v2.450.0) 「오늘의 사용법」(#m2dUse)·홈 목록도 — 둘이 함께 떴다 · 종전에는 이 카드가 셋째 질문과 「레이어를 직접 고르기」를 덮었다 */
    var busy = function () { return !!document.querySelector('#m2dOnb.on, #m2dCard.on, #m2dHome.on, #m2dUse, #tgGive, #spPick, body.pnlon #m2dPnl.on:not(.min)'); };
    if (document.getElementById('m2dFold') && !r.classList.contains('gated')) { setTimeout(function () { if (busy()) wait(); else open(); }, 1200); return; }
    if (++tries < 90) setTimeout(wait, 1000);
  })();
})();
