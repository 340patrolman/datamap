/* 데이터 압축지도 — 📤 지도 건네기 · 📲 홈 화면에 앱으로 두기 (v2.449.0 · 2026-12-24)
   형님 「데이터맵을 완전 따로 분리하자 독립앱으로」 — 종전에는 지도 링크·QR 이 T-Book 설정 안에만 있어 지도만 건네려 해도 T-Book 을 열어야 했다.
   여는 곳: ← 홈 목록 「📤 지도 건네기」 · ⚙ 설정 · 주소 #give=1 · window.tgGive.open()
   건네는 주소 = go.html(카톡 안에서 열리면 크롬·사파리로 옮겨 준다 → 지도 단독 #solo=1) · QR 은 이 주소를 미리 그린 그림(통신 없음)
   확인코드는 사람이 손으로 넣을 때만 보낼 글에 붙는다 — 저장하지 않고, QR·주소에도 넣지 않는다. 주소가 바뀌면 QR(GO·QR)도 같이 다시 그린다. */
(function () {
  'use strict';
  var GO = 'https://340patrolman.github.io/datamap/go.html';
  var QR = 'M4 4h7v1H4zM13 4h3v1H13zM17 4h1v1H17zM20 4h5v1H20zM26 4h2v1H26zM30 4h7v1H30zM4 5h1v1H4zM10 5h1v1H10zM13 5h1v1H13zM15 5h1v1H15zM17 5h5v1H17zM25 5h2v1H25zM30 5h1v1H30zM36 5h1v1H36zM4 6h1v1H4zM6 6h3v1H6zM10 6h1v1H10zM12 6h3v1H12zM16 6h2v1H16zM19 6h1v1H19zM21 6h6v1H21zM28 6h1v1H28zM30 6h1v1H30zM32 6h3v1H32zM36 6h1v1H36zM4 7h1v1H4zM6 7h3v1H6zM10 7h1v1H10zM12 7h3v1H12zM16 7h1v1H16zM18 7h1v1H18zM20 7h1v1H20zM23 7h2v1H23zM26 7h1v1H26zM28 7h1v1H28zM30 7h1v1H30zM32 7h3v1H32zM36 7h1v1H36zM4 8h1v1H4zM6 8h3v1H6zM10 8h1v1H10zM12 8h3v1H12zM16 8h2v1H16zM19 8h1v1H19zM22 8h1v1H22zM25 8h1v1H25zM27 8h1v1H27zM30 8h1v1H30zM32 8h3v1H32zM36 8h1v1H36zM4 9h1v1H4zM10 9h1v1H10zM12 9h1v1H12zM17 9h5v1H17zM24 9h3v1H24zM28 9h1v1H28zM30 9h1v1H30zM36 9h1v1H36zM4 10h7v1H4zM12 10h1v1H12zM14 10h1v1H14zM16 10h1v1H16zM18 10h1v1H18zM20 10h1v1H20zM22 10h1v1H22zM24 10h1v1H24zM26 10h1v1H26zM28 10h1v1H28zM30 10h7v1H30zM12 11h2v1H12zM18 11h2v1H18zM25 11h1v1H25zM4 12h1v1H4zM6 12h5v1H6zM13 12h1v1H13zM17 12h1v1H17zM19 12h1v1H19zM21 12h1v1H21zM26 12h1v1H26zM28 12h1v1H28zM30 12h5v1H30zM4 13h6v1H4zM14 13h3v1H14zM20 13h1v1H20zM22 13h2v1H22zM26 13h2v1H26zM30 13h2v1H30zM33 13h4v1H33zM4 14h5v1H4zM10 14h3v1H10zM14 14h2v1H14zM19 14h1v1H19zM22 14h1v1H22zM25 14h2v1H25zM28 14h3v1H28zM32 14h1v1H32zM34 14h2v1H34zM4 15h3v1H4zM8 15h2v1H8zM16 15h1v1H16zM18 15h1v1H18zM20 15h1v1H20zM23 15h3v1H23zM28 15h3v1H28zM32 15h4v1H32zM10 16h2v1H10zM13 16h1v1H13zM16 16h1v1H16zM22 16h2v1H22zM25 16h1v1H25zM29 16h1v1H29zM31 16h3v1H31zM4 17h6v1H4zM11 17h1v1H11zM13 17h2v1H13zM18 17h4v1H18zM24 17h2v1H24zM27 17h1v1H27zM30 17h2v1H30zM33 17h4v1H33zM5 18h1v1H5zM7 18h4v1H7zM12 18h2v1H12zM16 18h2v1H16zM22 18h2v1H22zM28 18h4v1H28zM34 18h2v1H34zM4 19h2v1H4zM7 19h1v1H7zM9 19h1v1H9zM11 19h6v1H11zM18 19h1v1H18zM20 19h1v1H20zM23 19h3v1H23zM28 19h4v1H28zM33 19h2v1H33zM7 20h8v1H7zM18 20h1v1H18zM21 20h1v1H21zM23 20h1v1H23zM26 20h2v1H26zM31 20h2v1H31zM36 20h1v1H36zM4 21h1v1H4zM7 21h1v1H7zM11 21h1v1H11zM18 21h1v1H18zM21 21h1v1H21zM23 21h2v1H23zM27 21h1v1H27zM29 21h3v1H29zM33 21h2v1H33zM36 21h1v1H36zM4 22h1v1H4zM8 22h1v1H8zM10 22h1v1H10zM12 22h1v1H12zM14 22h1v1H14zM16 22h2v1H16zM19 22h1v1H19zM21 22h1v1H21zM24 22h1v1H24zM26 22h1v1H26zM28 22h2v1H28zM31 22h2v1H31zM34 22h2v1H34zM6 23h1v1H6zM9 23h1v1H9zM13 23h1v1H13zM15 23h1v1H15zM17 23h2v1H17zM21 23h2v1H21zM28 23h7v1H28zM4 24h1v1H4zM7 24h4v1H7zM13 24h1v1H13zM15 24h2v1H15zM19 24h2v1H19zM24 24h3v1H24zM28 24h2v1H28zM32 24h2v1H32zM35 24h1v1H35zM4 25h2v1H4zM8 25h1v1H8zM12 25h8v1H12zM22 25h1v1H22zM27 25h1v1H27zM30 25h1v1H30zM34 25h1v1H34zM36 25h1v1H36zM4 26h1v1H4zM10 26h1v1H10zM12 26h1v1H12zM15 26h6v1H15zM24 26h1v1H24zM26 26h1v1H26zM28 26h1v1H28zM33 26h3v1H33zM4 27h1v1H4zM9 27h1v1H9zM12 27h1v1H12zM17 27h1v1H17zM19 27h1v1H19zM22 27h1v1H22zM25 27h3v1H25zM29 27h3v1H29zM33 27h2v1H33zM36 27h1v1H36zM4 28h1v1H4zM6 28h5v1H6zM12 28h3v1H12zM16 28h2v1H16zM19 28h1v1H19zM21 28h1v1H21zM26 28h7v1H26zM35 28h2v1H35zM12 29h4v1H12zM18 29h1v1H18zM20 29h1v1H20zM22 29h4v1H22zM27 29h2v1H27zM32 29h1v1H32zM34 29h1v1H34zM36 29h1v1H36zM4 30h7v1H4zM16 30h2v1H16zM19 30h2v1H19zM22 30h1v1H22zM24 30h2v1H24zM27 30h2v1H27zM30 30h1v1H30zM32 30h1v1H32zM34 30h2v1H34zM4 31h1v1H4zM10 31h1v1H10zM12 31h1v1H12zM19 31h2v1H19zM24 31h3v1H24zM28 31h1v1H28zM32 31h5v1H32zM4 32h1v1H4zM6 32h3v1H6zM10 32h1v1H10zM12 32h1v1H12zM15 32h1v1H15zM19 32h1v1H19zM22 32h2v1H22zM25 32h1v1H25zM28 32h6v1H28zM35 32h2v1H35zM4 33h1v1H4zM6 33h3v1H6zM10 33h1v1H10zM12 33h1v1H12zM15 33h2v1H15zM19 33h3v1H19zM24 33h1v1H24zM26 33h1v1H26zM28 33h1v1H28zM32 33h2v1H32zM36 33h1v1H36zM4 34h1v1H4zM6 34h3v1H6zM10 34h1v1H10zM12 34h2v1H12zM16 34h3v1H16zM22 34h2v1H22zM25 34h7v1H25zM33 34h2v1H33zM4 35h1v1H4zM10 35h1v1H10zM14 35h1v1H14zM17 35h1v1H17zM20 35h1v1H20zM22 35h4v1H22zM29 35h2v1H29zM32 35h3v1H32zM4 36h7v1H4zM12 36h2v1H12zM15 36h3v1H15zM20 36h2v1H20zM23 36h1v1H23zM26 36h1v1H26zM28 36h4v1H28zM35 36h1v1H35z', QN = 41;
  var ua = navigator.userAgent || '', AND = /Android/i.test(ua), IOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var INAPP = /KAKAOTALK|NAVER\(inapp|Line\/|FBAN|FBAV|Instagram|BAND|DaumApps|; wv\)/i.test(ua);
  var APP = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var PROMPT = null, box = null, last = null;
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function css() {
    if ($('tgGiveCss')) return;
    var s = document.createElement('style'); s.id = 'tgGiveCss';
    s.textContent = '#tgGive{position:fixed;inset:0;z-index:9500;display:flex;align-items:flex-end;justify-content:center;background:rgba(15,23,42,.45)}'
      + '#tgGive .g{width:100%;max-width:460px;max-height:92vh;overflow-y:auto;background:var(--panel,#fff);color:var(--ink,#111827);border-radius:20px 20px 0 0;padding:16px 18px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 34px rgba(15,23,42,.28);font-size:14px;line-height:1.55}'
      + '@media(min-width:700px){#tgGive{align-items:center}#tgGive .g{border-radius:20px}}'
      + '#tgGive .h{display:flex;align-items:center;gap:8px}#tgGive h2{margin:0;font-size:18px;flex:1}#tgGive .x{min-height:40px;padding:0 14px;border:0;border-radius:12px;background:#dc2626;color:#fff;font-weight:800;font-size:14px;cursor:pointer}'
      + '#tgGive p{margin:6px 0 10px;color:var(--ink2,#4b5563)}#tgGive h3{margin:14px 0 4px;font-size:15px}#tgGive ol{margin:4px 0 8px;padding-left:20px}#tgGive li{margin:4px 0}'
      + '#tgGive svg{display:block;width:210px;height:210px;margin:8px auto;background:#fff;border-radius:12px}#tgGive .u{font-size:12px;text-align:center;word-break:break-all;color:var(--ink2,#4b5563)}'
      + '#tgGive input{width:100%;height:46px;border:1px solid var(--line,#e2e7ee);border-radius:12px;background:var(--chip,#f3f5f8);color:inherit;font-size:16px;padding:0 12px}'
      + '#tgGive .m{min-height:20px;margin:6px 0 0;font-size:13px;font-weight:700}#tgGive .m.ok{color:#15803d}#tgGive .m.no{color:#dc2626}:root.dark #tgGive .m.ok{color:#86efac}:root.dark #tgGive .m.no{color:#fca5a5}'
      + '#tgGive .b{display:flex;gap:8px;margin-top:10px}#tgGive .b button{flex:1;min-height:48px;border-radius:14px;border:1px solid var(--acc,#2563eb);background:transparent;color:var(--acc,#2563eb);font-weight:800;font-size:15px;cursor:pointer}#tgGive .b .go{background:#2563eb;border-color:#2563eb;color:#fff}'
      + '#tgGive details{margin-top:12px}#tgGive summary{cursor:pointer;font-weight:700;font-size:13.5px}#tgGive pre{white-space:pre-wrap;word-break:break-all;margin:8px 0 0;padding:10px 12px;border-radius:12px;background:var(--chip,#f3f5f8);font:13px/1.55 inherit;font-family:inherit}'
      + '#tgSolo{position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:440px;margin:0 auto;z-index:9400;background:#111827;color:#fff;border-radius:14px;padding:12px 14px;font-size:13.5px;line-height:1.5}';
    document.head.appendChild(s);
  }
  function close() { if (box) { box.remove(); box = null; if (last && last.focus) try { last.focus(); } catch (e) {} } }
  function sheet(title, html) {
    css(); close(); last = document.activeElement; box = document.createElement('div'); box.id = 'tgGive'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.innerHTML = '<div class="g"><div class="h"><h2>' + title + '</h2><button type="button" class="x" data-gv="x">닫기</button></div>' + html + '</div>';
    box.addEventListener('click', act); document.body.appendChild(box); box.querySelector('.x').focus({ preventScroll: true });
  }
  /* ---------- 📤 건네기 ---------- */
  function msg() { var i = $('tgGiveC'), c = i ? i.value.trim() : ''; return '데이터 압축지도 — 전국 공공데이터를 한 장에 겹쳐 보는 지도\n' + GO + (c ? '\n확인코드: ' + c : '') + '\n\n1. 링크를 엽니다.\n2. ' + (c ? '위' : '따로 받은') + ' 확인코드를 넣습니다.\n3. 「홈 화면에 앱으로 두기」를 누르면 앱처럼 쓸 수 있습니다.'; }
  function until() { var u = get('tg_map2d_guest_until'); return u && window.tgGuest ? window.tgGuest.ko(u) : ''; }
  function give() {
    var u = until();
    sheet('📤 지도 건네기', '<p>받는 분은 지도만 씁니다.' + (window.TG_FAM0 ? ' T-Book은 필요 없습니다.' : ' 앱 장터를 거치지 않습니다.') + '</p>'
      + '<svg viewBox="0 0 ' + QN + ' ' + QN + '" shape-rendering="crispEdges" role="img" aria-label="데이터 압축지도 주소 QR"><rect width="' + QN + '" height="' + QN + '" fill="#fff"/><path fill="#111" d="' + QR + '"/></svg>'
      + '<div class="u">' + GO + '</div>'
      + '<h3>확인코드</h3><p>일반용 코드를 넣으면 보낼 글에 함께 적힙니다. 이 기기에 저장하지 않습니다.</p>'
      + '<input id="tgGiveC" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="확인코드(비워 둬도 됩니다)" aria-label="보낼 글에 적을 확인코드"><div class="m" id="tgGiveM" aria-live="polite"></div>'
      + '<div class="b">' + (navigator.share ? '<button type="button" class="go" data-gv="share">보내기</button>' : '') + '<button type="button" ' + (navigator.share ? '' : 'class="go" ') + 'data-gv="copy">글 복사</button></div>'
      + '<details><summary>보낼 글 미리 보기</summary><pre id="tgGiveT">' + esc(msg()) + '</pre></details>'
      + (u ? '<p style="font-size:12.5px;margin-top:10px">일반용 코드는 ' + esc(u) + '까지 열립니다.</p>' : ''));
    var i = $('tgGiveC'), tm = 0;
    i.addEventListener('input', function () { $('tgGiveT').textContent = msg(); clearTimeout(tm); tm = setTimeout(check, 500); });
  }
  function check() {
    var i = $('tgGiveC'), m = $('tgGiveM'); if (!i || !m) return; var v = i.value.trim(); m.className = 'm'; m.textContent = ''; if (!v || !window.tgCodeKind || !(window.crypto && crypto.subtle)) return;
    window.tgCodeKind(v).then(function (k) { if (!$('tgGiveC') || $('tgGiveC').value.trim() !== v) return;
      m.className = 'm ' + (k === 'g' ? 'ok' : 'no');
      m.textContent = k === 'g' ? '일반용 코드가 맞습니다.' : k ? '일반용 코드가 아닙니다. 이 코드는 기한 없이 열립니다.' : '맞지 않는 코드입니다. 이대로 보내면 받는 분이 들어가지 못합니다.'; });
  }
  function copy(b) {
    var t = msg(), ok = function () { b.textContent = '✅ 복사했습니다'; setTimeout(function () { b.textContent = '글 복사'; }, 2500); }, ask = function () { window.prompt('이 글을 복사하십시오', t); };
    try { navigator.clipboard.writeText(t).then(ok, ask); } catch (e) { ask(); }
  }
  /* ---------- 📲 홈 화면에 두기 ---------- */
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); PROMPT = e; if (box && $('tgGiveI')) inst(); });
  window.addEventListener('appinstalled', function () { PROMPT = null; if (box && $('tgGiveI')) { close(); } });
  function inst() {
    var h = '<div id="tgGiveI"></div>';
    if (APP) h += '<p>지금 앱으로 열려 있습니다. 더 할 일은 없습니다.</p>';
    else if (INAPP) h += '<p>' + (IOS ? '사파리' : '크롬') + '에서 열어야 홈 화면에 둘 수 있습니다. 지금은 다른 앱 안에서 열려 있습니다.</p><div class="b"><button type="button" class="go" data-gv="out">' + (IOS ? '사파리로 열기' : '크롬으로 열기') + '</button></div>';
    else if (PROMPT) h += '<p>아이콘이 생기고, 주소창 없이 열립니다. 앱 장터는 거치지 않습니다.</p><div class="b"><button type="button" class="go" data-gv="inst">설치하기</button></div>';
    else if (IOS) h += '<p>아이폰은 사파리에서 두 번 눌러 둡니다.</p><ol><li>사파리의 <b>공유</b> 단추(네모에서 화살표가 나온 모양)를 누릅니다.</li><li><b>홈 화면에 추가</b>를 누릅니다.</li></ol><p>아이콘으로 처음 열 때 확인코드를 한 번 더 묻습니다. 아이폰은 사파리와 홈 화면 앱의 저장 공간이 따로이기 때문입니다.</p>';
    else if (AND) h += '<p>브라우저 메뉴에서 두 번 눌러 둡니다.</p><ol><li>오른쪽 위 <b>⋮</b>(삼성 인터넷은 아래 <b>☰</b>)를 누릅니다.</li><li><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다.</li></ol>';
    else h += '<p>컴퓨터는 크롬·엣지 주소창 오른쪽의 <b>설치</b> 단추를 누릅니다. 단추가 없으면 ⋮ 메뉴에서 <b>데이터지도 설치</b>를 찾습니다.</p>';
    sheet('📲 홈 화면에 앱으로 두기', h);
  }
  function act(e) {
    if (e.target === box) { close(); return; }
    var b = e.target.closest && e.target.closest('[data-gv]'); if (!b) return; var k = b.getAttribute('data-gv');
    if (k === 'x') close();
    else if (k === 'copy') copy(b);
    else if (k === 'share') navigator.share({ title: '데이터 압축지도', text: msg() }).catch(function () {});
    else if (k === 'out') out();
    else if (k === 'inst' && PROMPT) { var p = PROMPT; PROMPT = null; p.prompt(); p.userChoice.then(function (r) { if (r && r.outcome === 'accepted') close(); else inst(); }, function () { inst(); }); }
  }
  function out() { location.href = 'go.html?out=1'; }
  /* ---------- 다른 앱 단추 숨기기·보이기 — 이 기기가 T-Book 을 아는 곳일 때만 ⚙ 설정에 줄이 뜬다 ---------- */
  function setSolo(v) { try { if (v) localStorage.setItem('tg_map2d_solo', '1'); else localStorage.removeItem('tg_map2d_solo'); sessionStorage.removeItem('tg_map2d_famtab'); } catch (e) {} location.reload(); }
  function rows() {
    return '<div class="sg"><b>건네기 · 설치</b><div class="si">📤 지도 건네기 <small>링크·QR</small><button class="sb" data-give="1">열기</button></div>'
      + '<div class="si">📲 홈 화면에 앱으로 두기<button class="sb" data-inst="1">' + (APP ? '설치됨' : '열기') + '</button></div>'
      + (window.TG_FAM0 ? '<div class="si">T-Book·가르고·게임 단추 <small>' + (window.TG_SOLO ? '숨김' : '보임') + '</small><button class="sb" data-solo="' + (window.TG_SOLO ? 0 : 1) + '">' + (window.TG_SOLO ? '다시 보이기' : '숨기기') + '</button></div><p class="sn">숨겨도 T-Book에서 연 지도에는 그대로 보입니다</p>' : '') + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-give],[data-inst],[data-solo]'); if (!b) return; e.preventDefault();
    if (b.hasAttribute('data-give')) give(); else if (b.hasAttribute('data-inst')) inst(); else setSolo(b.getAttribute('data-solo') === '1');
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) { e.stopImmediatePropagation(); close(); } }, true);
  /* 들머리 — 다른 앱(카톡 등) 안에서 열렸으면 알린다. 막지는 않는다 */
  if (INAPP) { var gb = $('m2dGateB'); if (gb) { gb.hidden = false; gb.innerHTML = '<b>' + (IOS ? '사파리' : '크롬') + '에서 여십시오.</b><br>지금은 카톡 같은 다른 앱 안입니다. 여기서는 홈 화면에 둘 수 없습니다.<button type="button" id="m2dGateX">' + (IOS ? '사파리로 열기' : '크롬으로 열기') + '</button>'; $('m2dGateX').onclick = out; } }
  if (APP) { var gi = document.querySelector('#m2dGate .gl'); if (gi) gi.style.display = 'none'; }
  /* 이어 쓰던 기기가 건네받은 링크로 열려 단추가 숨은 첫 번째에만 한 줄 */
  if (window.TG_SOLO && window.TG_FAM0 && !window.TG_FAM && get('tg_map2d_solo_said') !== '1') { try { localStorage.setItem('tg_map2d_solo_said', '1'); } catch (e) {} css(); var n = document.createElement('div'); n.id = 'tgSolo'; n.setAttribute('role', 'status'); n.textContent = '지도만 따로 열었습니다. T-Book·가르고·게임 단추는 ⚙ 설정에서 다시 켭니다.'; document.body.appendChild(n); setTimeout(function () { n.remove(); }, 9000); }
  function hashOpen() { if (!/(^|[#&])give=1(?!\d)/.test(location.hash)) return; if (document.documentElement.classList.contains('gated')) window.addEventListener('tggate', function () { setTimeout(give, 400); }, { once: true }); else setTimeout(give, 400); }
  hashOpen();
  window.tgGive = { open: give, inst: inst, rows: rows, go: GO, inapp: INAPP };
})();
