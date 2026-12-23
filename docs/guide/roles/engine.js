/* 播放引擎：一步一步自己操作；可以暂停、上一步 / 下一步、点步骤直接跳。地址后面加 ?gallery 会把每一步结束时的样子全部摆出来（核对用）。 */
(function () {
  var SCREENS = GUIDE.screens, FLOWS = {}, ORDER = [];
  GUIDE.flows.forEach(function (f) { FLOWS[f.key] = f.steps; ORDER.push(f); });
  var $ = function (id) { return document.getElementById(id); };
  var esc = h;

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

  $('tabs').innerHTML = ORDER.map(function (f) {
    return '<button class="g-tab" role="tab" data-flow="' + f.key + '" aria-selected="false">' + esc(f.label) + (f.small ? '<small>' + esc(f.small) + '</small>' : '') + '</button>';
  }).join('');

  var screenEl = $('screen'), finger = $('finger'), device = $('device');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var want = (location.hash || '').replace('#', '');
  var flow = FLOWS[want] ? want : ORDER[0].key, cur = 0, playing = !reduced, token = 0, view = { name: FLOWS[flow][0].ops[0].name, state: {} };

  function draw() {
    var m = GUIDE.meta[view.name] || {};
    device.className = 'g-device ' + (m.device === 'laptop' ? 'g-laptop' : 'g-phone');
    // 电脑后台的画面宽：改成上面一整排电脑、下面是说明和步骤
    document.querySelector('.g-demo').classList.toggle('is-wide', m.device === 'laptop');
    $('where').textContent = m.where || (m.device === 'laptop' ? '电脑后台' : '小程序');
    var keep = screenEl.scrollTop, same = screenEl.dataset.name === view.name;
    screenEl.dataset.name = view.name;
    screenEl.innerHTML = render(view);
    screenEl.scrollTop = same ? keep : 0;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hideFinger() { finger.className = 'g-finger'; }

  /** 把一步的操作瞬间做完，显示这一步结束时的样子（暂停、跳步、减少动效时用） */
  function settle(step) {
    view = applyAll(step);
    hideFinger();
    screenEl.dataset.name = '';
    draw();
    // 直接跳到这一步时，也把这一步讲的那块滚到看得见（最后一次 R(...) 指的地方）
    var sel = '';
    step.ops.forEach(function (o) { if (o.op === 'screen') sel = ''; else if (o.op === 'reveal') sel = o.sel; });
    var el = sel && screenEl.querySelector('[data-t="' + sel + '"]');
    if (el) reveal(el);
  }
  function reveal(el) {
    // 只滚动设备屏幕内部，不能带着整个网页一起滚；量出来的距离要除以手机的缩放比例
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
    var steps = FLOWS[flow], st = steps[cur], who = st.who || '你';
    $('count').textContent = '第 ' + (cur + 1) + ' 步，共 ' + steps.length + ' 步';
    $('stepTitle').textContent = st.title;
    $('stepDesc').textContent = st.desc;
    $('who').textContent = '由' + who + '操作';
    $('who').className = 'g-who' + (who === '你' ? '' : ' sup');
    $('prev').disabled = cur === 0;
    $('next').disabled = cur === steps.length - 1;
    $('toggle').textContent = playing ? '暂停' : (cur === steps.length - 1 ? '从头播放' : '继续播放');
    $('steps').innerHTML = steps.map(function (s, i) {
      return '<li><button type="button" class="g-step' + (i === cur ? ' cur' : (i < cur ? ' done' : '')) + '" data-i="' + i + '"' +
        (i === cur ? ' aria-current="step"' : '') + '><span>' + esc(s.title) + '</span></button></li>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.g-tab'), function (t) { t.setAttribute('aria-selected', t.dataset.flow === flow ? 'true' : 'false'); });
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

  $('toggle').addEventListener('click', function () {
    if (playing) show(cur);
    else play(cur === FLOWS[flow].length - 1 ? 0 : cur);
  });
  $('prev').addEventListener('click', function () { if (cur > 0) show(cur - 1); });
  $('next').addEventListener('click', function () { if (cur < FLOWS[flow].length - 1) show(cur + 1); });
  $('steps').addEventListener('click', function (e) {
    var b = e.target.closest('.g-step');
    if (b) show(Number(b.dataset.i));
  });
  $('tabs').addEventListener('click', function (e) {
    var t = e.target.closest('.g-tab');
    if (!t) return;
    flow = t.dataset.flow;
    try { history.replaceState(null, '', '#' + flow); } catch (err) { /* 本地文件打开时可能不让改地址 */ }
    screenEl.dataset.name = '';
    if (reduced) show(0); else play(0);
  });

  draw(); meta();
  if (playing) play(0);
})();
