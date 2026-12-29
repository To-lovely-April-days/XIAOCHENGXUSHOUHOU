/* 目录页的交互：选岗位、搜索、只看最近更新的；标签按日期算（过了 GUIDE_DIR.days 天自己消失）；封面点到哪个岗位才加载哪个岗位的 */
(function () {
  var D = GUIDE_DIR, $ = function (id) { return document.getElementById(id); };
  var cards = [].slice.call(document.querySelectorAll('.m-card')), roles = [].slice.call(document.querySelectorAll('.m-role'));
  var role = '', q = '', only = false;

  /* ---------- 标签：最近 D.days 天里的更新 ---------- */
  function day(s) { var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function fresh(s) { var n = (Date.now() - day(s).getTime()) / 864e5; return n >= 0 && n < D.days; }
  function md(s) { var p = s.split('-'); return (+p[1]) + '月' + (+p[2]) + '日'; }
  var tags = {}, dots = {};
  D.updates.forEach(function (u) {              // 已经按日期从新到旧排好，同一段取最新的那次
    if (!fresh(u.date)) return;
    u.items.forEach(function (it) { var k = it.role + '/' + it.flow; if (!tags[k]) { tags[k] = { kind: it.kind, date: u.date }; dots[it.role] = (dots[it.role] || 0) + 1; } });
  });
  cards.forEach(function (c) {
    var t = tags[c.dataset.role + '/' + c.dataset.flow];
    if (!t) return;
    c.dataset.upd = '1';
    var b = document.createElement('span');
    b.className = 'm-badge ' + (t.kind === 'new' ? 'new' : 'upd');
    b.textContent = (t.kind === 'new' ? '新' : '更新') + ' · ' + md(t.date);
    c.querySelector('.m-cv').appendChild(b);
  });
  roles.forEach(function (p) { if (dots[p.dataset.role]) { var u = document.createElement('u'); u.title = dots[p.dataset.role] + ' 处更新'; p.appendChild(u); } });
  [].forEach.call(document.querySelectorAll('[data-fresh]'), function (el) { el.hidden = !fresh(el.dataset.fresh); });
  if (!Object.keys(tags).length) document.querySelector('.m-only').style.display = 'none';

  /* ---------- 封面：真实的画面，滚到这一步正在操作的地方 ---------- */
  function aim(sc, list) {
    if (sc.dataset.done || !sc.offsetParent) return;
    sc.dataset.done = 1;
    for (var i = 0; i < list.length; i++) {
      var el = sc.querySelector('[data-t="' + String(list[i]).replace(/"/g, '') + '"]');
      if (!el || el.closest('.wx-mask, .mask, .sheet, .footer-bar, .cp-tabbar, .cp-nav-bar, .drawer, .modal')) continue;
      var z = sc.getBoundingClientRect().height / sc.clientHeight || 1;
      sc.scrollTop = Math.max(0, (el.getBoundingClientRect().top - sc.getBoundingClientRect().top) / z + sc.scrollTop - 150);
      return;
    }
  }
  function aimAll() {
    [].forEach.call(document.querySelectorAll('.cv-scroll'), function (sc) { var l = []; try { l = JSON.parse(sc.dataset.sel || '[]'); } catch (e) {} aim(sc, l); });
  }
  var asked = {};
  function fill(r) {
    var data = (window.GUIDE_COVERS || {})[r];
    if (!data) return;
    cards.forEach(function (c) {
      if (c.dataset.role !== r) return;
      var cv = c.querySelector('.m-cv'), x = data[c.dataset.flow];
      if (!x || cv.dataset.filled) return;
      cv.dataset.filled = 1;
      var d = document.createElement('div');
      d.className = 'g-device ' + (x.lap ? 'g-laptop' : 'g-phone');
      d.innerHTML = '<div class="g-screen"><div class="g-scroll cv-scroll"></div></div>';
      d.firstChild.firstChild.innerHTML = x.html;
      d.firstChild.firstChild.dataset.sel = JSON.stringify(x.sel || []);
      cv.insertBefore(d, cv.firstChild);
    });
    aimAll();
  }
  function need(r) {
    if (asked[r] || !D.covers[r]) return;
    asked[r] = 1;
    var s = document.createElement('script');
    s.src = D.covers[r]; s.async = true;
    s.onload = function () { fill(r); };
    document.head.appendChild(s);
  }

  /* ---------- 显示哪些卡片 ---------- */
  function draw() {
    var n = 0, qq = q.trim().toLowerCase(), shown = {};
    document.body.classList.toggle('is-search', !!qq);
    cards.forEach(function (c) {
      var show = (qq ? c.dataset.text.toLowerCase().indexOf(qq) >= 0 : c.dataset.role === role) && (!only || c.dataset.upd === '1');
      c.hidden = !show; if (show) { n++; shown[c.dataset.role] = 1; }
    });
    roles.forEach(function (p) { p.setAttribute('aria-pressed', !qq && p.dataset.role === role ? 'true' : 'false'); });
    $('pickT').textContent = qq ? '找到 ' + n + ' 段教程' : '你是哪个岗位？';
    $('who').textContent = qq ? '在所有岗位里搜「' + q.trim() + '」' : D.who[role];
    $('empty').hidden = n > 0;
    $('empty').textContent = qq ? '没有找到。换个词试试，比如「打卡」「收费」「导出」。' : '这个岗位最近没有更新。';
    Object.keys(shown).forEach(need);
    aimAll();
  }
  function setRole(r, keep) { role = r; if (!keep) { try { localStorage.setItem('guideRole', r); } catch (e) {} } search(''); }
  function search(v, jump) { q = v; $('q').value = v; draw(); if (jump) $('pick').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  roles.forEach(function (p) { p.addEventListener('click', function () { setRole(p.dataset.role); }); });
  $('q').addEventListener('input', function () { q = this.value; draw(); });
  $('qx').addEventListener('click', function () { search(''); $('q').focus(); });
  [].forEach.call(document.querySelectorAll('[data-q]'), function (b) { b.addEventListener('click', function () { search(b.dataset.q, true); }); });
  $('only').addEventListener('change', function () { only = this.checked; draw(); });
  var more = $('more');
  if (more) more.addEventListener('click', function () { [].forEach.call(document.querySelectorAll('.m-log li[hidden]'), function (li) { li.hidden = false; }); more.hidden = true; });
  var bar = document.querySelector('.m-bar');
  window.addEventListener('scroll', function () { bar.classList.toggle('is-stuck', window.scrollY > 4); }, { passive: true });

  /* 一开始显示哪个岗位：网址里带的（index.html#engineer）→ 上次选的 → 第一个 */
  var first = (location.hash || '').replace('#', '');
  if (!D.who[first]) { first = ''; try { first = localStorage.getItem('guideRole') || ''; } catch (e) {} }
  if (!D.who[first]) first = D.first;
  role = first; q = $('q').value || '';
  draw();
  window.addEventListener('hashchange', function () { var r = (location.hash || '').replace('#', ''); if (D.who[r]) setRole(r, true); });
})();
