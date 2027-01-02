/* 데이터 압축지도 — 사람 그림 · 높고 낮은 값 눈에 띄게 (v2.452.0 · 2026-12-23 형님 「경찰관과 아이들 이미지가 거칠고 성의가 없어 보인다 · 결과값이 높을 때 낮을 때 눈에 띄게」)
   ① 카드·설정·그림 설명에 섞인 사람 그림 문자(👮 👧 🧑 👴 …)를 형님이 고른 그림(data/people/faces.webp 한 장)으로 바꿔 보인다. 글자는 지우지 않고 숨겨 둔다 — 글로 읽는 코드·검사는 그대로 돈다.
   ② 카드 맨 위에 「📌 눈에 띄는 값」 — 견줄 값이 있는 막대(vzPair)에서 1.5배 넘거나 0.67배 아래인 것만, 무엇과 견줬는지 같이 적는다. 판단 말은 붙이지 않는다.
   ③ 카드를 새로 열 때만 막대가 자라고 가장 높은 값이 두 번 반짝인다(다시 그릴 때는 안 움직임) · 움직임 줄이기를 켠 기기는 멈춘 그림.
   지도 캔버스에는 손대지 않는다(폰 속도). */
(function () {
  'use strict';
  var N = 9, F = { '👮': 0, '🧒': 2, '👦': 2, '👶': 3, '👧': 3, '🧑': 4, '👨': 4, '👤': 4, '🚶': 4, '🧔': 5, '👴': 6, '🧓': 7, '👵': 7, '👥': 8, '🙋': 2 };
  var RX = /(?:👨‍👩‍👧(?:‍👦)?|🧑‍🤝‍🧑|(?:👮|🧒|👦|👶|👧|🧑|👨|👤|🚶|🧔|👴|🧓|👵|👥|🙋)(?:‍[♂♀])?)️?(?!‍)/g;
  var ROOTS = ['m2dCard', 'm2dPnl', 'm2dSet', 'm2dShow', 'm2dLeg', 'm2dRad', 'm2dBiz', 'm2dHome', 'm2dTr', 'm2dEst', 'm2dLayer'], SKIP = '.di,.pf,.noicon,script,style,input,textarea,select,option,title';
  function idx(s) { if (/^(👨‍👩|🧑‍🤝)/.test(s)) return 8; if (/^👮‍♀/.test(s)) return 1; return F[s.slice(0, 2)]; }
  var st = document.createElement('style');
  st.textContent = '.pf{display:inline-block;width:1.5em;height:1.5em;margin:-.25em .06em -.05em 0;vertical-align:-.32em;background:url(data/people/faces.webp) 0 0/' + N * 100 + '% 100% no-repeat;font-style:normal;overflow:hidden;text-indent:200%;white-space:nowrap}' +
    '.tkpi em .pf{width:1.7em;height:1.7em;margin:-.35em 0}' +
    '.agr{display:flex;flex:1;min-width:0}.agp{display:block;flex:0 1 30px;min-width:0;text-align:center;border-bottom:3px solid;line-height:1}.agp .pf{width:100%;max-width:28px;height:auto;aspect-ratio:1;margin:0;display:block}' +
    '.vzr.hi{font-size:1.06em}.vzr.hi>.vzl,.vzr.lo>.vzl{font-weight:800}.vzr.hi>b{color:#dc2626}.vzr.hi>b::before{content:"▲ ";font-size:.8em}.vzr.lo>b{color:#2563eb}.vzr.lo>b::before{content:"▼ ";font-size:.8em}' +
    '.vzr .rt{flex:0 0 auto;font-size:11px;font-weight:900;border-radius:9px;padding:1px 6px;line-height:1.5}.rt.u{background:#fee2e2;color:#b91c1c}.rt.d{background:#dbeafe;color:#1d4ed8}.rt.uu{background:#dc2626;color:#fff}.rt.dd{background:#2563eb;color:#fff}' +
    ':root.dark .rt.u{background:#4c1d1d;color:#fecaca}:root.dark .rt.d{background:#1e2f57;color:#bfdbfe}:root.dark .vzr.hi>b{color:#f19a9a}:root.dark .vzr.lo>b{color:#93b4f7}' +
    '.tkpi i.up,.tkpi i.dn{align-self:flex-start;border-radius:9px;padding:1px 7px;background:#fee2e2;color:#b91c1c}.tkpi i.dn{background:#dbeafe;color:#1d4ed8}:root.dark .tkpi i.up{background:#4c1d1d;color:#fecaca}:root.dark .tkpi i.dn{background:#1e2f57;color:#bfdbfe}' +
    '.lvtop{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0;padding:9px 10px;border-radius:12px;border:1px solid var(--line,#e2e7ee);background:var(--panel,#fff);font-size:13px;line-height:1.35}.lvtop>b{flex:0 0 100%;font-size:13.5px}.lvtop>span{border-radius:10px;padding:5px 9px;font-weight:700}.lvtop>span b{font-size:16px;font-weight:900}.lvtop>span small{opacity:.85;font-weight:600}' +
    '@media (prefers-reduced-motion:no-preference){.lvgo .vzb i{animation:lvX .7s cubic-bezier(.2,.8,.3,1) both;transform-origin:left}.lvgo .bars i{animation:lvY .7s cubic-bezier(.2,.8,.3,1) both;transform-origin:bottom}.lvgo .vzr.hi .vzb i:first-child,.lvgo .rt.uu,.lvgo .rt.dd{animation:lvX .7s cubic-bezier(.2,.8,.3,1) both,lvP .55s .75s 2}.lvgo .rt.uu,.lvgo .rt.dd{transform-origin:center}.lvgo .lvtop>span{animation:lvIn .45s both}.lvgo .lvtop>span:nth-of-type(2){animation-delay:.12s}.lvgo .lvtop>span:nth-of-type(3){animation-delay:.24s}.lvgo .lvtop>span:nth-of-type(4){animation-delay:.36s}}' +
    '@keyframes lvX{from{transform:scaleX(0)}}@keyframes lvY{from{transform:scaleY(0)}}@keyframes lvP{50%{filter:brightness(1.5)}}@keyframes lvIn{from{opacity:0;transform:translateY(8px)}}' +
    '.lvhello{display:flex;align-items:flex-end;gap:2px;margin:10px 0 2px;padding:0 10px;height:116px;border-radius:16px;background:linear-gradient(180deg,#dbeafe,#eff6ff 70%,#cbd5e1 70%,#dfe6ee);overflow:hidden}.lvhello img{height:104px;width:auto;display:block;flex:none}.lvhello img.k{height:76px}.lvhello p{margin:0 0 0 8px!important;padding:9px 12px!important;align-self:center;background:#fff;color:#1f2937!important;border-radius:14px;font-size:13.5px!important;font-weight:700;line-height:1.4}:root.dark .lvhello{background:linear-gradient(180deg,#16233c,#1b2b48 70%,#2a3850 70%,#24324a)}';
  document.head.appendChild(st);

  function face(s) { var i = document.createElement('i'), k = idx(s); i.className = 'pf'; i.setAttribute('aria-hidden', 'true'); i.style.backgroundPosition = (k / (N - 1) * 100).toFixed(3) + '% 0'; i.textContent = s; return i; }
  function svgText(tn) {   // 그림 설명(SVG) 안의 글자 — 한 칸 비우고 그 자리에 그림을 얹는다. 글씨 크기는 class 로 정해져 있다
    var t = tn.parentNode; if (t.nodeName !== 'text' || t.getAttribute('data-pf')) return; RX.lastIndex = 0; var m = RX.exec(tn.nodeValue); if (!m || t.childNodes.length > 1) return;
    var fs = parseFloat(getComputedStyle(t).fontSize) || 12, only = tn.nodeValue.trim() === m[0], big = fs * (only ? 1.75 : 1.45), rest = tn.nodeValue, x = +t.getAttribute('x') || 0, y = +t.getAttribute('y') || 0, an = t.getAttribute('text-anchor') || 'start';
    if (!only && m.index > 0) return; t.setAttribute('data-pf', '1');
    var sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), im = document.createElementNS('http://www.w3.org/2000/svg', 'image'); sv.setAttribute('viewBox', idx(m[0]) * 96 + ' 0 96 96'); sv.setAttribute('width', big); sv.setAttribute('height', big);
    im.setAttribute('href', 'data/people/faces.webp'); im.setAttribute('width', 96 * N); im.setAttribute('height', 96); sv.appendChild(im);
    if (only) { t.style.opacity = 0; sv.setAttribute('x', an === 'middle' ? x - big / 2 : an === 'end' ? x - big : x); } else { tn.nodeValue = rest = rest.slice(m[0].length).replace(/^\s+/, ''); var w = 0; try { w = t.getComputedTextLength(); } catch (e) {} if (!w) w = rest.length * fs * 0.8; var g = big + fs * 0.12, x1 = an === 'middle' ? x - (w + g) / 2 : an === 'end' ? x - w - g : x; if (an !== 'end') t.setAttribute('x', an === 'middle' ? x + g / 2 : x + g); sv.setAttribute('x', x1); }
    sv.setAttribute('y', y - big * 0.78); sv.setAttribute('style', 'width:' + big + 'px;height:' + big + 'px;background:none;display:inline;overflow:hidden'); t.parentNode.insertBefore(sv, t.nextSibling); }
  function faces(root) {
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), L = [], t; while ((t = tw.nextNode())) { RX.lastIndex = 0; if (t.nodeValue.length > 1 && RX.test(t.nodeValue)) L.push(t); }
    L.forEach(function (t) { var p = t.parentNode; if (!p || !p.closest || p.closest(SKIP)) return; if (p.namespaceURI !== 'http://www.w3.org/1999/xhtml') { svgText(t); return; }
      var s = t.nodeValue, f = document.createDocumentFragment(), last = 0, m; RX.lastIndex = 0; while ((m = RX.exec(s))) { if (m.index > last) f.appendChild(document.createTextNode(s.slice(last, m.index))); f.appendChild(face(m[0])); last = m.index + m[0].length; } if (last < s.length) f.appendChild(document.createTextNode(s.slice(last))); p.replaceChild(f, t); }); }

  /* 견줌 — map2d.js 의 vzPair 가 줄마다 data-r(배) data-n(이름) data-c(무엇과) data-t(제목)를 달아 둔다 */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function times(r) { return r >= 10 ? Math.round(r) + '배' : (Math.round(r * 10) / 10) + '배'; }
  function top(card) {
    var L = [].map.call(card.querySelectorAll('.vzr[data-r]'), function (e) { return { r: +e.getAttribute('data-r'), n: e.getAttribute('data-n'), c: e.getAttribute('data-c'), t: e.getAttribute('data-t') || '' }; }).filter(function (q) { return q.r > 0 && isFinite(q.r) && (q.r >= 1.5 || q.r <= 0.67) && !/^(앞|어제|지난)/.test(q.c); });
    var o = card.querySelector('.lvtop'), key = L.map(function (q) { return q.n + q.r; }).join('|'); if (o && o.getAttribute('data-k') === key) return; if (o) o.remove(); if (!L.length) return;
    var hi = L.filter(function (q) { return q.r > 1; }).sort(function (a, b) { return b.r - a.r; }).slice(0, 2), lo = L.filter(function (q) { return q.r < 1; }).sort(function (a, b) { return a.r - b.r; }).slice(0, 2), h3 = card.querySelector('h3'); if (!h3 || !h3.parentNode) return;
    var d = document.createElement('div'); d.className = 'lvtop'; d.setAttribute('data-k', key);
    d.innerHTML = '<b>📌 눈에 띄는 값</b>' + hi.map(function (q) { return '<span class="rt uu">▲ ' + esc(q.n) + ' <small>' + esc(q.c) + '의</small> <b>' + times(q.r) + '</b></span>'; }).join('') + lo.map(function (q) { return '<span class="rt dd">▼ ' + esc(q.n) + ' <small>' + esc(q.c) + '의</small> <b>' + times(q.r) + '</b></span>'; }).join('');
    var at = card.querySelector('.gsay') && card.querySelector('.dgg') || card.querySelector('.drd') && (window.TG_GN && card.querySelector('.dgg') || card.querySelector('.drd')) || h3; at.parentNode.insertBefore(d, at.nextSibling); }   /* v2.467.0 길눈 입구는 쉬운 설명(.gsay)이 먼저 */
  var KEY = {};
  function fresh(el) { var h = el.querySelector('h3,.dh,b'), k = h ? h.textContent.slice(0, 60) : ''; if (!k || KEY[el.id] === k) return; KEY[el.id] = k; el.classList.add('lvgo'); clearTimeout(el._lv); el._lv = setTimeout(function () { el.classList.remove('lvgo'); }, 2400); }
  function hello(el) { var q = el.querySelector('.wqs'); if (!q || el.querySelector('.lvhello')) return; var d = document.createElement('div'); d.className = 'lvhello'; d.innerHTML = '<img src="data/people/st_cop.webp" alt="" loading="lazy"><img class="k" src="data/people/st_girl.webp" alt="" loading="lazy"><p>궁금한 것을 고르면<br>그림으로 하나씩 보여 드립니다</p>'; q.parentNode.insertBefore(d, q); }
  var Q = new Set(), tm = 0;
  function run() { tm = 0; Q.forEach(function (el) { try { if (el.id === 'm2dShow') { if (el.offsetParent === null && getComputedStyle(el).display === 'none') return; hello(el); } if (el.id === 'm2dCard') top(el); fresh(el); faces(el); } catch (e) {} }); Q.clear(); }
  function later(el) { Q.add(el); if (!tm) tm = setTimeout(run, 40); }
  function watch(el) { if (!el || el._lvw) return; el._lvw = 1; new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].type === 'attributes' || [].some.call(ms[i].addedNodes, function (n) { return !(n.classList && (n.classList.contains('pf') || n.classList.contains('lvtop'))); })) { later(el); return; } }).observe(el, { childList: true, subtree: true, attributes: el.id === 'm2dShow', attributeFilter: el.id === 'm2dShow' ? ['class'] : undefined }); later(el); }
  function boot() { ROOTS.forEach(function (id) { watch(document.getElementById(id)); }); }
  if (window.MutationObserver) { boot(); new MutationObserver(boot).observe(document.body, { childList: true }); }
  window.tgLiven = { faces: faces, idx: idx, top: top };
})();
