(function () {
  var S = function (name, state) { return { op: 'screen', name: name, state: state || {} }; };
  var W = function (ms) { return { op: 'wait', ms: ms }; };
  var P = function (sel) { return { op: 'tap', sel: sel }; };
  var T = function (key, text) { return { op: 'type', key: key, text: text }; };
  var X = function (patch) { return { op: 'set', patch: patch }; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var FLOWS = makeFlows(S, W, P, T, X), FIRST_FLOW = Object.keys(FLOWS)[0], FIRST_SCREEN = FLOWS[FIRST_FLOW][0].ops[0].name;
  var $ = function (id) { return document.getElementById(id); };
  var screenEl = $('screen'), finger = $('finger'), device = $('device');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var flow = FIRST_FLOW, cur = 0, playing = !reduced, token = 0, view = { name: FIRST_SCREEN, state: {} };

  function draw() {
    var keep = screenEl.scrollTop, same = screenEl.dataset.name === view.name;
    screenEl.dataset.name = view.name;
    screenEl.innerHTML = '<div class="mp">' + WX.status() + SCREENS[view.name](view.state) + '</div>';
    screenEl.scrollTop = same ? keep : 0;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hideFinger() { finger.className = 'g-finger'; }

  /** 把一步的操作瞬间做完，显示这一步结束时的样子（暂停、跳步、减少动效时用） */
  function settle(step) {
    step.ops.forEach(function (o) {
      if (o.op === 'screen') view = { name: o.name, state: Object.assign({}, o.state) };
      else if (o.op === 'type') view.state[o.key] = o.text;
      else if (o.op === 'set') Object.assign(view.state, o.patch);
    });
    view.state.focus = '';
    hideFinger();
    draw();
  }

  async function exec(o, my) {
    if (o.op === 'screen') { view = { name: o.name, state: Object.assign({}, o.state) }; hideFinger(); draw(); return sleep(350); }
    if (o.op === 'set') { Object.assign(view.state, o.patch); draw(); return; }
    if (o.op === 'wait') return sleep(o.ms);
    if (o.op === 'type') {
      await tap(o.key, my);
      if (my !== token) return;
      view.state.focus = o.key; view.state[o.key] = ''; draw();
      for (var i = 1; i <= o.text.length; i++) {
        await sleep(70);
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
    // 只滚动设备屏幕内部，不能带着整个网页一起滚
    var sr = screenEl.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (er.bottom > sr.bottom - 8) screenEl.scrollTop += er.bottom - sr.bottom + 12;
    else if (er.top < sr.top + 8) screenEl.scrollTop -= sr.top - er.top + 12;
    // 手机整体缩小过（zoom），量出来的位置要除回去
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
    var steps = FLOWS[flow], st = steps[cur];
    $('count').textContent = '第 ' + (cur + 1) + ' 步，共 ' + steps.length + ' 步';
    $('stepTitle').textContent = st.title;
    $('stepDesc').textContent = st.desc;
    $('who').textContent = '由' + st.who + '操作';
    $('who').className = 'g-who' + (st.who === '你' ? '' : ' sup');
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
  Array.prototype.forEach.call(document.querySelectorAll('.g-tab'), function (t) {
    t.addEventListener('click', function () {
      flow = t.dataset.flow;
      if (reduced) show(0); else play(0);
    });
  });

  draw(); meta();
  if (playing) play(0);
})();
