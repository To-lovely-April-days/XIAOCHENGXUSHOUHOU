/* 播放引擎：一步一步自己操作；可以暂停、上一步 / 下一步、点步骤或进度条直接跳。地址后面加 ?gallery 会把每一步结束时的样子全部摆出来（核对用）。
   页面上的东西（左边的目录、播放条、步骤清单、「新」「更新」标签、下一段）也是这里画的；版式在 page.css。 */
(function () {
  var SCREENS = GUIDE.screens, FLOWS = {}, ORDER = [], INFO = GUIDE_PAGE;
  GUIDE.flows.forEach(function (f) { FLOWS[f.key] = f.steps; ORDER.push(f); });
  var $ = function (id) { return document.getElementById(id); };
  var esc = h;
  function ic(n) { return '<svg class="m-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + INFO.icons[n] + '"/></svg>'; }

  /* 最近的更新：哪几段带「新」「更新」，哪几步是新加的 */
  function fresh(s) { var p = s.split('-'), n = (Date.now() - new Date(+p[0], p[1] - 1, +p[2]).getTime()) / 864e5; return n >= 0 && n < INFO.days; }
  function md(s) { var p = s.split('-'); return (+p[1]) + '月' + (+p[2]) + '日'; }
  var tags = {}, newSteps = {}, news = [];
  INFO.updates.forEach(function (u) {
    if (!fresh(u.date)) return;
    var mine = u.items.filter(function (it) { return it.role === INFO.role && FLOWS[it.flow]; });
    mine.forEach(function (it) { if (!tags[it.flow]) { tags[it.flow] = { kind: it.kind, date: u.date }; newSteps[it.flow] = it.steps || []; } });
    if (mine.length) news.push({ date: u.date, items: mine });
  });
  function badge(kind) { return '<span class="m-badge ' + (kind === 'new' ? 'new' : 'upd') + '">' + (kind === 'new' ? '新' : '更新') + '</span>'; }
  function label(k) { for (var i = 0; i < ORDER.length; i++) if (ORDER[i].key === k) return ORDER[i].label; return k; }

  function render(view) {
    return '<div class="mp">' + (GUIDE.meta[view.name].device === 'laptop' ? '' : WX.status()) + SCREENS[view.name](view.state) + '</div>';
  }
  function applyAll(step) {
    var v = { name: '', state: {} };
    step.ops.forEach(function (o) {
      if (o.op === 'screen') v = { name: o.name, state: Object.assign({}, o.state) };
      else if (o.op === 'type') v.state[o.key] = o.text;
      else if (o.op === 'set') Object.assign(v.state, o.patch);
    });
    v.state.focus = '';
    return v;
  }
  function stepMs(st) {   // 这一步自己播完大约多久（进度条用）
    var d = 1700;
    st.ops.forEach(function (o) { d += o.op === 'wait' ? o.ms : o.op === 'tap' ? 1020 : o.op === 'type' ? 1300 + o.text.length * (o.text.length > 24 ? 35 : 70) : o.op === 'reveal' ? 450 : o.op === 'screen' ? 350 : 0; });
    return d;
  }

  /* ---------- 核对用：全部摆出来 ---------- */
  if (window.GUIDE_GALLERY || /[?&]gallery/.test(location.search)) {
    var only = (location.hash.match(/flow=([\w-]+)/) || [])[1];
    document.body.innerHTML = '<div class="g-gallery">' + ORDER.filter(function (f) { return !only || f.key === only; }).map(function (f) {
      return '<h2>' + esc(f.label) + ' · ' + esc(f.small || '') + '（' + f.key + '）</h2><div class="g-gallery-row">' + f.steps.map(function (st, i) {
        var v = applyAll(st), lap = GUIDE.meta[v.name].device === 'laptop';
        return '<figure><div class="g-device ' + (lap ? 'g-laptop' : 'g-phone') + '"><div class="g-screen"><div class="g-scroll">' + render(v) + '</div></div></div><figcaption>' + (i + 1) + '. ' + esc(st.title) + '</figcaption></figure>';
      }).join('') + '</div>';
    }).join('') + '</div>';
    return;
  }

  $('tabs').innerHTML = '<div class="p-nav-t">这个岗位的教程 · ' + ORDER.length + ' 段</div>' + ORDER.map(function (f) {
    var t = tags[f.key];
    return '<button class="p-tab" role="tab" data-flow="' + f.key + '" aria-selected="false"><span><b>' + esc(f.label) + '</b>' + (f.small ? '<small>' + esc(f.small) + '</small>' : '') + '</span>' +
      (t ? badge(t.kind) : '<em>' + f.steps.length + ' 步</em>') + '</button>';
  }).join('');
  $('news').innerHTML = news.slice(0, 2).map(function (n) {
    var added = n.items.filter(function (it) { return it.kind === 'new'; }), changed = n.items.filter(function (it) { return it.kind !== 'new'; });
    var link = function (it) { return '<button type="button" data-go="' + it.flow + '">' + esc(label(it.flow)) + '</button>'; };
    return '<span class="p-news-i">' + '<span class="m-badge new">' + md(n.date) + '</span>' +
      (added.length ? '<span>新增</span>' + added.map(link).join('<span>、</span>') : '') + (added.length && changed.length ? '<span>；</span>' : '') +
      (changed.length ? changed.map(link).join('<span>、</span>') + '<span>有改动</span>' : '') + '</span>';
  }).join('');

  var screenEl = $('screen'), finger = $('finger'), device = $('device');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var want = (location.hash || '').replace('#', '');
  var flow = FLOWS[want] ? want : ORDER[0].key, cur = 0, playing = !reduced, token = 0, view = { name: FLOWS[flow][0].ops[0].name, state: {} };

  function draw() {
    var m = GUIDE.meta[view.name] || {};
    device.className = 'g-device ' + (m.device === 'laptop' ? 'g-laptop' : 'g-phone');
    document.querySelector('.g-demo').classList.toggle('is-wide', m.device === 'laptop');
    $('where').textContent = m.where || (m.device === 'laptop' ? '电脑后台' : '小程序');
    var keep = screenEl.scrollTop, same = screenEl.dataset.name === view.name;
    screenEl.dataset.name = view.name;
    screenEl.innerHTML = render(view);
    screenEl.scrollTop = same ? keep : 0;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hideFinger() { finger.className = 'g-finger'; }
  function settle(step) {
    view = applyAll(step);
    hideFinger();
    screenEl.dataset.name = '';
    draw();
    var sel = '';
    step.ops.forEach(function (o) { if (o.op === 'screen') sel = ''; else if (o.op === 'reveal') sel = o.sel; });
    var el = sel && screenEl.querySelector('[data-t="' + sel + '"]');
    if (el) reveal(el);
  }
  function reveal(el) {
    var z = screenEl.getBoundingClientRect().width / screenEl.offsetWidth || 1;
    var sr = screenEl.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (er.bottom > sr.bottom - 90 * z) screenEl.scrollTop += (er.bottom - sr.bottom) / z + 110;
    else if (er.top < sr.top + 96 * z) screenEl.scrollTop -= (sr.top - er.top) / z + 110;
  }
  async function exec(o, my) {
    if (o.op === 'screen') { view = { name: o.name, state: Object.assign({}, o.state) }; hideFinger(); draw(); return sleep(350); }
    if (o.op === 'set') { Object.assign(view.state, o.patch); draw(); return; }
    if (o.op === 'wait') return sleep(o.ms);
    if (o.op === 'reveal') { var el = screenEl.querySelector('[data-t="' + o.sel + '"]'); if (el) reveal(el); return sleep(450); }
    if (o.op === 'type') {
      await tap(o.key, my);
      if (my !== token) return;
      view.state.focus = o.key; view.state[o.key] = ''; draw();
      for (var i = 1; i <= o.text.length; i++) {
        await sleep(o.text.length > 24 ? 35 : 70);
        if (my !== token) return;
        view.state[o.key] = o.text.slice(0, i); draw();
      }
      return sleep(280);
    }
    if (o.op === 'tap') return tap(o.sel, my);
  }
  async function tap(sel, my) {
    var el = screenEl.querySelector('[data-t="' + sel + '"]');
    if (!el) return;
    reveal(el);
    var box = finger.parentNode.getBoundingClientRect(), r = el.getBoundingClientRect();
    var z = box.width / finger.parentNode.offsetWidth || 1;
    finger.style.left = ((r.left - box.left + r.width / 2) / z) + 'px';
    finger.style.top = ((r.top - box.top + r.height / 2) / z) + 'px';
    finger.className = 'g-finger on';
    await sleep(620);
    if (my !== token) return;
    finger.className = 'g-finger on press';
    await sleep(400);
  }

  function meta() {
    var steps = FLOWS[flow], st = steps[cur], who = st.who || '你', last = cur === steps.length - 1, fresh = newSteps[flow] || [];
    $('count').textContent = '第 ' + (cur + 1) + ' 步 · 共 ' + steps.length + ' 步';
    $('count2').textContent = (cur + 1) + ' / ' + steps.length;
    $('stepTitle').textContent = st.title;
    $('stepDesc').textContent = st.desc;
    $('who').innerHTML = ic('person') + (who === '你' ? '你来操作' : '由' + esc(who) + '操作');
    $('who').className = 'p-who' + (who === '你' ? '' : ' sup');
    $('prev').disabled = cur === 0;
    $('next').disabled = last;
    $('toggle').innerHTML = playing ? ic('pause') + '暂停' : (last ? ic('replay') + '从头播放' : ic('play_arrow') + '继续播放');
    $('seg').innerHTML = steps.map(function (s, i) {
      return '<button type="button" class="' + (i < cur ? 'done' : i === cur ? 'cur' + (playing ? ' run' : '') : '') + '" data-i="' + i + '" style="--d:' + stepMs(s) + 'ms" aria-label="第 ' + (i + 1) + ' 步" title="' + esc(s.title) + '"></button>';
    }).join('');
    $('steps').innerHTML = steps.map(function (s, i) {
      return '<li><button type="button" class="p-step' + (i === cur ? ' cur' : (i < cur ? ' done' : '')) + '" data-i="' + i + '"' + (i === cur ? ' aria-current="step"' : '') + '>' +
        '<i>' + (i < cur ? ic('check') : i + 1) + '</i><span>' + esc(s.title) + '</span>' + (fresh.indexOf(i + 1) >= 0 ? badge('new') : '') + '</button></li>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.p-tab'), function (t) { t.setAttribute('aria-selected', t.dataset.flow === flow ? 'true' : 'false'); });
    var idx = 0; ORDER.forEach(function (f, i) { if (f.key === flow) idx = i; });
    var nx = ORDER[idx + 1], nb = $('nextFlow');
    nb.dataset.go = nx ? nx.key : '';
    nb.innerHTML = '<span><small>' + (nx ? '看完了？下一段' : '这个岗位的教程看完了') + '</small><b>' + (nx ? esc(nx.label) : '回到全部教程') + '</b></span><u>' + ic('arrow_forward') + '</u>';
  }

  async function play(i) {
    var my = ++token, steps = FLOWS[flow];
    cur = i; playing = true; meta();
    for (var k = 0; k < steps[i].ops.length; k++) {
      await exec(steps[i].ops[k], my);
      if (my !== token) return;
    }
    await sleep(1700);
    if (my !== token) return;
    if (i + 1 < steps.length) play(i + 1);
    else { playing = false; hideFinger(); meta(); }
  }
  function show(i) { token++; playing = false; cur = i; settle(FLOWS[flow][i]); meta(); }
  function go(k) {
    if (!FLOWS[k]) return;
    flow = k;
    try { history.replaceState(null, '', '#' + flow); } catch (err) { /* 本地文件打开时可能不让改地址 */ }
    screenEl.dataset.name = '';
    if (reduced) show(0); else play(0);
    var t = document.querySelector('.p-tab[data-flow="' + k + '"]');
    if (t && t.scrollIntoView && window.innerWidth <= 1160) t.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  $('toggle').addEventListener('click', function () {
    if (playing) show(cur);
    else play(cur === FLOWS[flow].length - 1 ? 0 : cur);
  });
  $('prev').addEventListener('click', function () { if (cur > 0) show(cur - 1); });
  $('next').addEventListener('click', function () { if (cur < FLOWS[flow].length - 1) show(cur + 1); });
  function jump(e) { var b = e.target.closest('[data-i]'); if (b) show(Number(b.dataset.i)); }
  $('steps').addEventListener('click', jump);
  $('seg').addEventListener('click', jump);
  $('tabs').addEventListener('click', function (e) { var t = e.target.closest('.p-tab'); if (t) go(t.dataset.flow); });
  $('news').addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) { go(b.dataset.go); $('demo').scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  $('nextFlow').addEventListener('click', function () {
    if (this.dataset.go) { go(this.dataset.go); window.scrollTo({ top: $('demo').getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' }); }
    else location.href = 'index.html#' + INFO.role;
  });
  var bar = document.querySelector('.m-bar');
  window.addEventListener('scroll', function () { bar.classList.toggle('is-stuck', window.scrollY > 4); }, { passive: true });

  draw(); meta();
  var sel0 = document.querySelector('.p-tab[aria-selected="true"]');   // 窄屏上目录是一排横着滑的，把选中的那一段滑到看得见
  if (sel0 && window.innerWidth <= 1160) { var nav = $('tabs'); nav.scrollLeft = Math.max(0, sel0.offsetLeft - nav.offsetLeft - 16); }
  if (playing) play(0);
})();
