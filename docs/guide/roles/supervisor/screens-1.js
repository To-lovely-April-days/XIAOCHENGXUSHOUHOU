/*
 * 售后主管 · 画面（一）：首页（待处理、指派面板、顶部通知卡片）、工单详情（各种状态和弹层）、统计、新建工单。
 * 结构和类名照 pages/home + components/home-supervisor、components/assign-sheet、custom-tab-bar、pages/order-detail、pages/extra、pages/order-new 的 wxml。
 * 人名、客户、单号都是编的。演示里的「今天」是 12月8日 周二，下午两点半左右。
 */
var SUP_ME = { name: '林岚' };
var SUP_DEV_WHY = '现场铭牌上的编号和工单不一致', SUP_DEL_WHY = '重复建单，和前一张是同一个问题';
var SUP_SUPP_WHY = '手机没电了，大约 17:40 离开现场';
var SUP_ENG = [
  { id: 1, name: '周明', load: '处理中 2 单 · 常州市', on: true, st: '在现场' },
  { id: 2, name: '郑凯', load: '处理中 1 单、待启动 1 单、待验收 1 单 · 镇江市', st: '已离场' },
  { id: 3, name: '吴涛', load: '今日空闲 · 今日未出差', st: '今日无打卡' },
  { id: 4, name: '何川', load: '处理中 1 单 · 南京市', on: true, st: '在现场' },
  { id: 5, name: '罗毅', load: '今日空闲 · 今日未出差', st: '今日无打卡' }
];
/* v2.28 别的分公司的工程师：指派面板里点「其他分公司的工程师」才展开 */
var SUP_ENG_OTHER = [
  { id: 11, name: '宋阳', branch: '苏州分公司', load: '今日空闲 · 今日未出差' },
  { id: 12, name: '孟超', branch: '苏州分公司', load: '处理中 1 单 · 苏州市' }
];
function supEng(id) { return SUP_ENG.concat(SUP_ENG_OTHER).filter(function (e) { return e.id === id; })[0] || {}; }

/* ---------- 微信原生的几样东西（样式在 frame.css） ---------- */
/** 输入框里的字：有字显示字，没字显示占位字；正在输入时带光标 */
function supTxt(s, key, ph, phCls) {
  var v = s[key] || '', caret = s.focus === key ? '<i class="wx-caret"></i>' : '';
  return v ? h(v) + caret : caret + '<span class="' + (phCls || 'placeholder') + '">' + ph + '</span>';
}
/** wx.showModal({ editable: true })：带输入框的确认框 */
function supAsk(s, key, title, ph, ok, okColor) {
  return '<div class="wx-mask"><div class="wx-modal"><h4>' + title + '</h4><div class="wx-modal-input" data-t="' + key + '">' + supTxt(s, key, ph, 'wx-modal-ph') + '</div>' +
    '<div class="bt"><div data-t="modal-cancel">取消</div><div data-t="modal-ok" style="color:' + okColor + '">' + ok + '</div></div></div></div>';
}
/** <picker>：底部滚轮。cols = [[选项...], ...]，sel = 每列选中第几个；选中项带 data-t="pk-on"，它下面一项带 data-t="pk-next" */
function supPicker(cols, sel) {
  return '<div class="wx-mask bottom"><div class="wx-picker"><div class="wx-picker-h"><span data-t="pk-cancel">取消</span><span class="ok" data-t="pk-ok">确定</span></div><div class="wx-picker-b"><div class="wx-picker-hl"></div>' +
    cols.map(function (items, c) {
      var out = '';
      for (var i = sel[c] - 2; i <= sel[c] + 2; i++) {
        out += '<div class="' + (i === sel[c] ? 'on' : '') + '"' + (cols.length === 1 ? ' style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 14px"' : '') + (c === 0 && i === sel[c] ? ' data-t="pk-on"' : (c === 0 && i === sel[c] + 1 ? ' data-t="pk-next"' : '')) + '>' + (items[i] == null ? '' : items[i]) + '</div>';
      }
      return '<div class="wx-picker-c" style="min-width:0">' + out + '</div>';
    }).join('') + '</div></div></div>';
}
function supToast(t) {
  if (!t) return '';
  return t[0] === 'none' ? WX.toast('none', t[1]) : WX.toast(t[0], t[1]);
}

/* ---------- 指派 / 改派面板（components/assign-sheet，mode = assign） ---------- */
/** sh = { cur: 当前处理人 id（0 = 还没人）, pick: 选中的负责人 id, ast: [协助人 id] }；sub = 标题下面那行 */
function supAssignSheet(sh, sub) {
  if (!sh) return '';
  var ast = sh.ast || [], pick = sh.pick || 0, cur = sh.cur || 0;
  var label = '请选择工程师', can = false;
  if (pick && pick === cur) label = supEng(pick).name + ' 是当前处理人';
  else if (pick) { label = '指派给 ' + supEng(pick).name + (ast.length ? '（协助 ' + ast.length + ' 人）' : ''); can = true; }
  return '<div class="cp-assign-sheet"><div class="as-root"><div class="as-mask"></div><div class="as-sheet"><div class="as-handle"></div>' +
    '<div class="as-head"><span class="as-title">' + (cur ? '改派工程师' : '指派工程师') + '</span><div class="as-cancel" data-t="as-cancel">取消</div></div>' +
    '<div class="as-sub">' + sub + '</div>' +
    '<div class="as-legend"><span>点选负责人（单选）；点「协助」添加协助人（可多选）</span>' + (ast.length ? '<span class="as-legend-count">协助 ' + ast.length + '/5</span>' : '') + '</div>' +
    /* 有「其他分公司」那一行时名单比面板高：教程里让它一出来就停在最底下（真机上是手指往上滑） */
    '<div class="as-list"' + (sh.other ? ' style="overflow-y:auto;display:flex;flex-direction:column-reverse"' : '') + '><div>' + SUP_ENG.concat(sh.other === 'open' ? SUP_ENG_OTHER : []).map(function (e) {
      var on = pick === e.id, chipOn = ast.indexOf(e.id) >= 0;
      return '<div class="as-item ' + (on ? 'is-sel' : (chipOn ? 'is-ast' : '')) + '" data-t="eng-' + e.id + '">' + avatar(e, 34) +
        '<div class="as-item-main"><div class="as-name"><span class="ellipsis">' + e.name + '</span>' + (e.branch ? '<span class="as-branch">' + e.branch + '</span>' : '') + (e.id === cur ? '<span class="as-current">当前处理人</span>' : '') + '</div>' +
        '<div class="as-load ellipsis">' + e.load + '</div></div>' +
        (on ? '' : '<div class="as-chip ' + (chipOn ? 'on' : '') + '" data-t="ast-' + e.id + '">' + (chipOn ? ico('check', '#3D56C4', 12) : '') + '协助</div>') +
        '<div class="as-radio ' + (on ? 'on' : '') + '"><div class="as-radio-dot"></div></div></div>';
    }).join('') +
    (sh.other ? '<div class="as-other" data-t="as-other"><span>' + (sh.other === 'open' ? '收起其他分公司的工程师' : '其他分公司的工程师（' + SUP_ENG_OTHER.length + ' 人）') + '</span>' +
      ico(sh.other === 'open' ? 'up' : 'down', '#3D56C4', 14) + '</div>' : '') + '</div></div>' +
    '<div class="as-note">指派后工单进入“待启动”，被指派人会收到提醒；协助人可查看工单并在现场打卡，工时按本人计算。</div>' +
    '<div class="as-confirm ' + (can ? '' : 'disabled') + '" data-t="as-ok">' + label + '</div></div></div></div>';
}

/* ---------- 顶部通知卡片（custom-tab-bar 里的 tsk / ts-*） ---------- */
var SUP_CARD = {
  hold: { key: 'hold', color: '#D9911A', icon: 'pause', title: '暂停申请', body: '等备件：加热管缺货，预计周四到', who: '周明 申请暂停', customer: '常州德朗新材料有限公司', req: true },
  ast: { key: 'ast', color: '#D9911A', icon: 'user-add', title: '协助人申请', body: '需要两人抬设备', who: '郑凯 申请添加协助人 罗毅', customer: '南通瑞柏化工有限公司', req: true },
  ok: { key: 'ok', color: '#2FA35A', icon: 'check', title: '已同意暂停申请', body: '常州德朗新材料有限公司 · 周明 申请暂停', foot: '4 秒后自动收起，点一下留住', open: true }
};
/** list = ['hold', 'ast', 'ok'] 里的几个；open = 展开着的那张的 key；busy = 正在提交的那张 */
function supCards(list, open, busy) {
  if (!list || !list.length) return '';
  var mi = function (icon, text) { return '<div class="ts-mi"><img class="ts-mi-i" alt="" src="' + mpIcon(icon, '#8A8A8E') + '">' + text + '</div>'; };
  return '<div class="cp-tabbar"><div class="tsk" style="top:94px">' + list.map(function (k) {
    var c = SUP_CARD[k], isOpen = c.open || open === k, off = busy === k ? ' is-off' : '';
    return '<div class="ts"><div class="ts-hd" data-t="card-' + k + '"><div class="ts-ci" style="border-color:' + c.color + '"><img class="ts-ci-i" alt="" src="' + mpIcon(c.icon, c.color) + '"></div>' +
      '<span class="ts-title">' + c.title + '</span><img class="ts-x" alt="" src="' + mpIcon(isOpen ? 'up' : 'down', '#6E6E73') + '">' +
      '<div class="ts-xb" data-t="card-x-' + k + '"><img class="ts-x" alt="关闭" src="' + mpIcon('close', '#6E6E73') + '"></div></div>' +
      (isOpen ? '<div class="ts-bd">' + c.body + '</div>' +
        (c.who || c.customer ? '<div class="ts-mt">' + (c.who ? mi('user', c.who) : '') + (c.customer ? mi('orders', c.customer) : '') + '</div>' : '') +
        (c.req ? '<div class="ts-bt"><div class="ts-b' + off + '" data-t="card-no">驳回</div><div class="ts-b is-pri' + off + '" data-t="card-yes">同意</div><div class="ts-b is-link" data-t="card-view">看工单</div></div>' : '') : '') +
      '<div class="ts-ft"><span>' + (c.req ? (busy === k ? '提交中…' : '等你审批，不会自动关闭') : c.foot) + '</span><div class="ts-bar" style="width:100%;background:' + c.color + '"></div></div></div>';
  }).join('') + '</div></div>';
}

/* ---------- 首页（pages/home + components/home-supervisor） ---------- */
/**
 * 状态：assigned = 无锡澄源那张单已经指派给谁（名字）；holdDone = 暂停申请已经批掉；
 *      dev / del / sup = 「申请」里多一条修改设备资料 / 删除工单 / 补卡申请；
 *      sheet = 指派面板；cards / cardOpen / cardBusy = 顶部通知卡片；modal / toast。
 */
GUIDE.screen('sup-home', function (s) {
  var row = function (key, dot, title, sub, btn, urgent, sfx) {
    return '<div class="sv-row d-' + dot + '"><div class="flex1" data-t="row-' + key + '"><div class="sv-row-t"><span class="ellipsis">' + title + '</span>' +
      (urgent ? '<span class="sv-ug">紧急</span>' : '') + (sfx ? '<span class="sv-sfx">' + sfx + '</span>' : '') + '</div><div class="sv-row-s">' + sub + '</div></div>' +
      '<div class="sv-go" data-t="go-' + key + '">' + btn + ico('right', '#3D56C4', 16) + '</div></div>';
  };
  var groups = [
    ['待指派', [s.assigned
      ? row('assign', 'g', '无锡澄源制药有限公司', '已指派给 ' + s.assigned + ' · 待启动', '改派', true)
      : row('assign', 'r', '无锡澄源制药有限公司', '待认领 · 已发布 3 小时，暂无人认领', '指派', true)]],
    ['待验收', [row('accept', 'v', '镇江科蒙仪器有限公司', '郑凯 今天提交完工，资料已上传', '查看')]],
    ['申请', (s.holdDone ? [] : [row('hold', 'a', '常州德朗新材料有限公司', '周明 申请暂停 · 等备件：加热管缺货，预计周四到', '审批', false, '暂停申请')])
      .concat([row('ast', 'a', '南通瑞柏化工有限公司', '郑凯 申请添加协助人 罗毅：需要两人抬设备', '审批', false, '协助人申请')])
      .concat(s.dev ? [row('dev', 'a', '湖州安衡生物技术有限公司', '周明 申请修改设备资料：' + SUP_DEV_WHY, '审批', false, '设备资料修改')] : [])
      .concat(s.del ? [row('del', 'a', '嘉兴博远新材料有限公司', '吴涛 申请删除工单：' + SUP_DEL_WHY, '审批', false, '删除工单申请')] : [])
      .concat(s.sup ? [row('supp', 'a', '苏州联拓材料科技有限公司', '吴涛 申请补卡 12月7日 离场 17:40：' + SUP_SUPP_WHY, '审批', false, '补卡申请')] : [])],
    ['收费确认', [row('charge', 'a', '泰州恒川生物工程有限公司', '陈静 已报价，等你确认', '确认')]],
    ['价格建议', [row('price', 'a', '扬州汇川精细化工有限公司', '陈静 建议价格 ¥2,400（老客户，按上次价格）', '定价')]],
    ['打卡异常', [row('miss', 'r', '何川 · 缺离场卡', '12月7日 南京宁昇检测技术有限公司，当天未计工时', '去补录'),
      row('dist', 'r', '何川 · 打卡距离异常', '南京宁昇检测技术有限公司 08:52 到场，距客户 3.2 km', '看照片')]]
  ];
  var todoCount = 8 - (s.assigned ? 1 : 0) - (s.holdDone ? 1 : 0) + (s.dev ? 1 : 0) + (s.del ? 1 : 0) + (s.sup ? 1 : 0);
  var people = SUP_ENG.map(function (e) {
    // 没打过卡、手上又有待启动的单：服务器给的是「已指派<客户> · 待启动」
    var st = s.assigned && e.name === s.assigned && !e.on && e.st === '今日无打卡' ? '已指派无锡澄源制药有限公司 · 待启动' : e.st;
    return '<div class="sv-p ' + (e.on ? 'is-on' : '') + '"><div class="sv-ring">' + avatar(e, 44) + '</div><span class="sv-p-n ellipsis">' + e.name + '</span><span class="sv-p-s">' + st + '</span></div>';
  }).join('');
  return '<div class="pg-home"><div class="page tabbar-space">' +
    '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
    '<div class="head-avatar">' + avatar(SUP_ME, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + SUP_ME.name + '</div><div class="head-sub ellipsis">12月8日 周二 · 售后部</div></div></div></div></div>' +
    '<div class="cp-home-supervisor"><div class="sv"><div class="sv-pin" style="top:88px"><div class="sv-sec">' +
    '<div class="sv-greet">下午好，' + SUP_ME.name + '</div>' +
    '<div class="sv-sub">今日 <span class="sv-num">2</span> 人在客户现场 · <span class="sv-num">' + todoCount + '</span> 项待处理</div>' +
    '<div class="sv-people-s mp-sx"><div class="sv-people">' + people + '</div></div></div></div>' +
    groups.map(function (g) { return '<div class="sv-gh" data-t="gh-' + g[0] + '">' + g[0] + ' · ' + g[1].length + '</div>' + g[1].join(''); }).join('') +
    '<div class="sv-tip">缺卡在工单详情里补录；导出请在电脑后台</div></div>' +
    supAssignSheet(s.sheet, '无锡澄源制药有限公司 · 紧急 · 高压反应釜 HTR-500') +
    '</div></div></div>' + (s.sheet ? '' : tabbar('Supervisor', 'home')) + supCards(s.cards, s.cardOpen, s.cardBusy) +
    (s.modal === 'approve' ? WX.modal('同意暂停申请', '常州德朗新材料有限公司<br>周明 申请暂停<br>等备件：加热管缺货，预计周四到', '同意', null, '#5B77F0') : '') +
    (s.modal === 'admin' ? WX.modal('请在电脑后台补录', '补录打卡需在电脑端主管后台操作（需填写补录原因）。可先查看工单详情与打卡记录。', '查看详情', '知道了', '#1D1D1F') : '') +
    supToast(s.toast);
});

/* ---------- 工单详情（pages/order-detail，主管看到的样子） ---------- */
var SUP_ST = {
  Pending: ['待认领', '#F1F1F3', '#5E5E63', 'gy', 'orders', 1],
  Accepted: ['待启动', '#E6EEFD', '#2A5DB8', 'bl', 'clock', 2],
  InProgress: ['处理中', '#FDF0DC', '#9A5B00', 'or', 'flash', 3],
  Submitted: ['待验收', '#EEEAFB', '#5B43B5', 'vi', 'eye', 4],
  Closed: ['已闭环', '#E4F4E8', '#27774A', 'gn', 'check', 5]
};
/** 顶部「总进度」卡片 + 处理步骤（照 index.js 的 buildProgress，现场工单） */
function supProg(o) {
  var st = SUP_ST[o.status], step = st[5];
  var list = [
    { key: 'claim', icon: 'orders', label: '认领', done: step >= 2 },
    { key: 'arrive', icon: 'location', label: '到场', done: step >= 3, no: '工程师上门，到场打卡', cur: '等工程师上门，到场打卡', ok: o.arrive ? o.arrive + ' 首次到场' : '已到场' },
    { key: 'doing', icon: 'edit', label: '处理', done: step >= 4, no: '现场维修，离场打卡计工时', cur: '现场 ' + o.hours + (o.onSite ? ' · 正在现场' : ' · 当前不在现场'), ok: '现场共 ' + o.hours },
    { key: 'done', icon: 'check', label: '完工', done: step >= 5 }
  ];
  var curIdx = -1, doneN = 0;
  list.forEach(function (x, i) { if (x.done) doneN++; else if (curIdx < 0) curIdx = i; });
  var on = doneN === 0 ? 0 : Math.round(34 * (doneN + (curIdx >= 0 ? 0.5 : 0)) / 4), ticks = '';
  for (var i = 0; i < 34; i++) {
    if (i === on) ticks += '<div class="eo-th"></div>';
    ticks += '<div class="eo-ti ' + (i < on ? 'is-on' : '') + '" style="opacity:' + (i < on ? (1 - (i / Math.max(on, 1)) * 0.55).toFixed(2) : 1) + '"></div>';
  }
  var line = { Pending: '等待认领或主管指派', Accepted: '等工程师上门', InProgress: o.onSite ? '正在现场 · 累计 ' + o.hours : '累计现场 ' + o.hours, Submitted: '已提交完工，等主管验收', Closed: '现场共 ' + o.hours }[o.status];
  return '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-' + st[3] + '">' + ico(st[4], '#FFFFFF', 15) + '</div>' +
    '<span class="eo-t">总进度 · <span class="eo-tb">' + st[0] + '</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
    '<div class="eo-tk">' + ticks + '</div><div class="eo-ft"><span class="flex1 ellipsis">' + line + '</span><span class="eo-n">' + doneN + ' / 4</span></div></div>' +
    '<div class="es-sec">处理步骤</div>' + list.map(function (x, i) {
      var state = x.done ? 'done' : (i === curIdx ? 'cur' : 'no');
      var sub = state === 'done' ? x.ok : (state === 'cur' ? x.cur : x.no), btn = '';
      if (x.key === 'claim') {
        if (state === 'done') sub = o.who;
        else { sub = '还没有人接'; btn = '指派'; }
      }
      if (x.key === 'done') sub = state === 'done' ? '主管已验收，已闭环' : (state === 'cur' ? '已提交完工，等主管验收' : '上传照片和签字件，主管验收');
      var ring = state === 'done' ? (i % 2 ? 'tl' : 'gn') : (state === 'cur' ? 'or' : 'gy');
      return '<div class="es is-' + state + '"><div class="es-l"><div class="es-c">' +
        (state === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : state === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
        '</div>' + (i < 3 ? '<div class="es-ln"></div>' : '') + '</div>' +
        '<div class="es-cd"><div class="es-rg is-' + ring + '"><div class="es-rg-in">' + ico(x.icon, '#FFFFFF', 14) + '</div></div>' +
        '<div class="es-g"><div class="es-a">' + x.label + '</div><div class="es-b">' + sub + '</div></div>' +
        (btn ? '<div class="es-x" data-t="step-assign">' + btn + '</div>' : '') + '</div></div>';
    }).join('');
}
/**
 * 「进度」里的时间线（照 buildSteps）。rows：[日期（同一天只写第一条）, 几点, 标题, 状态标签（SUP_ST 的键）或 '', 第二行小字, 小字的颜色类]
 * 后面按现在的状态自动补上「当前」和还没到的两步。
 */
function supTimeline(rows, status) {
  var items = rows.map(function (r) {
    var st = r[3] ? SUP_ST[r[3]] : null;
    return { day: r[0], hm: r[1], title: r[2], tag: st ? st[0] : '', tagColor: st ? st[2] : '', tagBg: st ? st[1] : '', meta: r[4] || '', cls: r[5] || '', state: 'done', major: !!st };
  });
  var cur = { Pending: ['等待认领', '已发布到工单大厅，可由主管指派'], Accepted: ['待启动', '等待工程师上门，首次到场打卡后进入处理中'], Submitted: ['主管验收', '资料齐全后确认闭环'] }[status];
  if (status === 'InProgress') cur = ['处理中', '当前不在现场'];
  if (status === 'InProgressOn') cur = ['现场处理中', '今日已计 5:38，离场打卡后计入'];
  if (cur) items.push({ day: '', hm: '', title: cur[0], tag: '当前', tagColor: '#3D56C4', tagBg: '#EEF1FE', meta: cur[1], cls: '', state: 'current', major: true });
  if (status !== 'Submitted' && status !== 'Closed') {
    items.push({ day: '', hm: '', title: '提交完工', tag: '待验收', tagColor: '#AEAEB2', tagBg: '', meta: '工程师上传处理照片和客户签字件', cls: '', state: 'future', major: true });
    items.push({ day: '', hm: '', title: '主管验收', tag: '已闭环', tagColor: '#AEAEB2', tagBg: '', meta: '资料齐全后确认闭环', cls: '', state: 'future', major: true });
  }
  return '<div class="od-card od-progress">' + items.map(function (it, i) {
    var next = items[i + 1];
    return (it.day ? '<div class="otl-day ' + (i === 0 ? 'is-first' : '') + '">' + it.day + '</div>' : '') +
      '<div class="otl-row is-' + it.state + ' ' + (it.major ? 'is-major' : '') + '"><span class="otl-hm num-font">' + it.hm + '</span>' +
      '<div class="otl-rail"><div class="otl-dot" style="' + (it.state === 'done' && it.tag ? 'background:' + it.tagColor + ';' : '') + '"></div>' + (next && !next.day ? '<div class="otl-line"></div>' : '') + '</div>' +
      '<div class="otl-body"><div class="otl-head"><span class="otl-title">' + it.title + '</span>' +
      (it.tag ? '<span class="otl-tag ' + (it.tagBg ? '' : 'is-plain') + '" style="color:' + it.tagColor + ';' + (it.tagBg ? 'background:' + it.tagBg + ';' : '') + '">' + it.tag + '</span>' : '') + '</div>' +
      (it.meta ? '<div class="otl-meta ' + it.cls + '">' + it.meta + '</div>' : '') + '</div></div>';
  }).join('') + '</div>';
}
/** 底部按钮（照 buildButtons）：acts = 这个状态下主管能做的动作 */
function supButtons(o) {
  var LABEL = { void: '作废', hold: '标为暂停搁置', reject: '退回处理中', reassign: '改派', resume: '恢复处理', assign: '指派', close: '确认闭环' };
  var acts = { Pending: ['void', 'assign'], Accepted: ['void', 'hold', 'reassign'], InProgress: ['hold', 'reassign'], Submitted: ['reject', 'close'], Closed: [] }[o.status];
  if (!acts.length) return '';
  return '<div class="footer-bar od-footer">' + acts.map(function (a, i) {
    var pri = i === acts.length - 1;
    return '<div class="od-btn ' + (pri ? 'primary' : 'secondary') + ' ' + (pri && acts.length > 1 ? 'wide' : '') + '" data-t="btn-' + a + '"><span>' + LABEL[a] + '</span></div>';
  }).join('') + '</div>';
}
/** 「进度」最下面那句小字（照 progressNote） */
function supNote(o) {
  var LABEL = { void: '作废', hold: '标为暂停搁置', reject: '退回处理中', reassign: '改派', assign: '指派', close: '确认闭环' };
  var acts = { Pending: ['void', 'assign'], Accepted: ['void', 'hold', 'reassign'], InProgress: ['hold', 'reassign'], Submitted: ['reject', 'close'], Closed: [] }[o.status];
  var parts = [];
  if (acts.length) parts.push('主管可在底部操作：' + acts.map(function (a) { return LABEL[a]; }).join('、'));
  parts.push('页面内可定价（头部「服务价格」）' + (o.status === 'Accepted' || o.status === 'InProgress' ? '、调整协助人（信息 →「处理人员」）' : ''));
  if (o.miss) parts.push('缺卡请在上方警示框中补录离场时间');
  return parts.join('；') + '。';
}
/** 登记表 / 验收报告卡片（fo）：f = { title, files: [[角标, 文件名, 日期]], sum, tip, btn, opt } */
function supForm(f) {
  var n = (f.files || []).length;
  return '<div class="fo ' + (n ? 'ok' : (f.opt ? 'opt' : 'warn')) + '" data-t="form"><div class="fo-row">' +
    (n ? '<div class="fo-mk ok">' + ico('check', '#FFFFFF', 12) + '</div>' : (f.opt ? '' : '<div class="fo-mk warn">!</div>')) +
    '<span class="fo-t">' + f.title + '</span><span class="fo-r">' + (n ? f.sum : (f.opt ? '未上传（选填）' : '未上传')) + '</span></div>' +
    (n ? f.files.map(function (x) {
      return '<div class="fo-f"><div class="od-att-badge sm" style="background:#636366">' + x[0] + '</div><span class="fo-fn ellipsis">' + x[1] + '</span><span class="fo-fd">' + x[2] + '</span></div>';
    }).join('') + '<div class="fo-more">' + ico('plus', '#1D1D1F', 16) + '继续添加</div>'
      : '<div class="fo-tip">' + f.tip + '</div><div class="fo-btn">' + ico('camera', '#3D56C4', 17) + f.btn + '</div>') + '</div>';
}
var SUP_FORM_EMPTY = { title: '现场维修登记表（签字版）', tip: '客户签字后拍照上传；提交完工前必须有', btn: '上传登记表' };
/** 每日工作卡片：days = [[日期, 谁, 内容, 是否展开]] */
function supWork(days) {
  if (!days || !days.length) return '';
  return '<div class="od-card od-work"><div class="row-between"><span class="od-h3">每日工作</span></div>' + days.map(function (d, i) {
    return '<div class="wkd ' + (i === 0 ? 'is-first' : '') + '"><div class="wkd-h"><span class="wkd-date">' + d[0] + '</span>' + (i === 0 ? '<span class="wkd-new">最新</span>' : '') +
      '<span class="wkd-who">' + d[1] + '</span><div class="wkd-arrow">' + ico(d[3] ? 'up' : 'down', '#AEAEB2', 16) + '</div></div>' +
      (d[3] ? '<div class="wkd-p">' + d[2] + '</div>' : '<div class="wkd-pre">' + d[2] + '</div>') + '</div>';
  }).join('') + '</div>';
}
function supKv(label, value, first, style) {
  return '<div class="od-kv ' + (first ? 'first' : '') + '"><span class="od-kv-label">' + label + '</span><span class="od-kv-value"' + (style ? ' style="' + style + '"' : '') + '>' + value + '</span></div>';
}
/** 底部面板的壳（app.wxss 的 mask + sheet） */
function supSheet(title, cancel, sub, body) {
  return '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div><div class="row-between od-appt-head"><span class="od-appt-title">' + title + '</span>' +
    '<span class="muted od-appt-cancel" data-t="sheet-cancel">' + cancel + '</span></div><div class="od-appt-sub muted">' + sub + '</div>' + body + '</div>';
}

/**
 * 工单详情整页。o = 这张单现在的样子（各画面自己准备），s = 画面状态（tab、开着哪个弹层、输入了什么）。
 * o.extra = 页面最后要加的弹层（定价、收费确认、确认闭环、指派面板、确认框…）
 */
function supDetail(o, s) {
  var tab = s.tab || 'progress', c = o.charge;
  var head = '<div class="eh"><div class="eh-nm">' + o.name + '</div><div class="eh-tg">' + urgency(o.urgent ? 'Urgent' : 'Normal', true) +
    '<span class="eh-chip is-bl">' + (o.typeText || '现场') + '</span>' + (o.device ? '<span class="eh-chip">' + o.device + '</span>' : '') + '</div>' +
    '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + o.addr + '</span></div></div>';
  var grid = '<div class="od-head od-head-slim"><div class="od-grid">' +
    '<div class="od-cell"><div class="od-cell-label">服务价格' + (o.price[2] ? '<span class="od-cell-link" data-t="price-link">' + o.price[2] + '</span>' : '') + '</div>' +
    '<div class="od-cell-num ' + o.price[1] + '" data-t="price">' + o.price[0] + '</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">累计现场工时</div><div class="od-cell-num">' + o.hours + '</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">' + (o.creatorLabel || '销售') + '</div><div class="row od-creator">' + avatar({ name: o.creator || '陈静' }, 22) +
    '<span class="od-creator-name ellipsis">' + (o.creator || '陈静') + '</span></div></div>' +
    (o.share ? '<div class="od-cell"><div class="od-cell-label">销售</div><div class="row od-creator"><span class="od-creator-name od-sal-none">还没分享</span><span class="od-sal-link">分享</span></div></div>' : '') +
    '</div>' +
    (o.suggest ? '<div class="od-suggest amber" data-t="suggest"><span class="flex1 od-suggest-text">' + o.suggest[0] + '<span class="od-suggest-note"> · ' + o.suggest[1] + '</span></span><span class="od-suggest-go">去定价</span></div>' : '') +
    '</div>';

  // 打卡异常：缺离场卡（可以当场补录）+ 距离异常（摆打卡照片）
  var iss = '';
  if (o.miss) {
    var open = !!s.supp;
    iss += '<div class="iss-card" data-t="miss"><div class="iss-hd"><span class="iss-day">' + o.miss.day + '</span><span class="iss-who">' + o.miss.who + '</span><span class="iss-tag">缺离场卡</span></div>' +
      '<div class="iss-range"><div class="iss-t"><span class="iss-t-b num-font">' + o.miss.hm + '</span><span class="iss-t-s">到场</span></div>' +
      '<div class="iss-ln"><div class="iss-ln-a"></div><div class="iss-ln-b"></div></div>' +
      '<div class="iss-t is-miss"><span class="iss-t-b num-font">--:--</span><span class="iss-t-s">离场</span></div>' +
      (open ? '' : '<div class="iss-btn" data-t="supp-open">补录</div>') + '</div>' +
      '<div class="iss-note">' + (o.miss.note || '当天没计工时，补录后系统重新计算') + '</div>' +
      (open ? '<div class="od-supp iss-supp"><div class="od-supp-hint">对应 ' + o.miss.day + ' ' + o.miss.hm + ' 到场，离场须晚于到场且同一天</div>' +
        '<div class="od-supp-field row-between" data-t="supp-time"><span class="od-supp-label">离场时间</span><span class="' + (s.suppTime ? 'num-font bold' : 'placeholder') + '">' + (s.suppTime || '请选择') + '</span></div>' +
        '<div class="od-supp-label od-supp-label-top">补录原因（必填）</div>' +
        '<div class="od-supp-input" data-t="reason">' + supTxt(s, 'reason', '如：手机电量耗尽，工程师电话确认约 18:20 离场') + '</div>' +
        '<div class="row od-supp-actions"><div class="od-supp-save" data-t="supp-save">保存补录</div><div class="od-supp-cancel">取消</div></div>' +
        '<div class="od-supp-note">保存后记录补录人和时间，导出时单独标注</div></div>' : '') + '</div>';
  }
  if (o.dist) {
    iss += '<div class="iss-card" data-t="dist"><div class="iss-hd"><span class="iss-day">距离异常 1 次</span><span class="iss-who">' + o.dist.sub + '</span></div>' +
      '<div class="iss-photos mp-sx"><div class="iss-photos-in"><div class="iss-ph" data-t="dist-photo">' +
      '<div class="iss-ph-img" style="background:#C9CED8;display:flex;align-items:center;justify-content:center;font-size:11px;color:#5E6470">打卡照片</div>' +
      '<span class="iss-ph-km">' + o.dist.km + '</span><span class="iss-ph-cap">' + o.dist.cap + '</span></div></div></div>' +
      '<div class="iss-note">打卡位置离客户超过 1 km，只做标记不拦截。点照片放大看。</div></div>';
  }
  // 待审批的申请
  var notices = o.request ? '<div class="nb-card od-notices" data-t="notice"><div class="nb-row"><div class="nb-main"><div class="nb-ic todo">' + ico(o.request.icon, '#8A5A07', 20) + '</div>' +
    '<div class="nb-body"><div class="nb-head"><span class="nb-title">' + o.request.title + '</span><span class="nb-time num-font">' + o.request.time + '</span></div>' +
    '<div class="nb-text">' + o.request.text + '</div>' + (o.request.lines ? '<div class="nb-lines">' + o.request.lines.map(function (l) { return '<div class="nb-line">' + l + '</div>'; }).join('') + '</div>' : '') + '</div></div>' +
    '<div class="nb-act"><div class="nb-btn ghost" data-t="req-no">驳回</div><div class="nb-btn" data-t="req-yes">同意</div></div></div></div>' : '';
  // 收费确认卡片
  var charge = '';
  if (c) {
    charge = '<div class="od-charge ' + (c.action ? 'todo' : '') + '" data-t="charge"><div class="row-between"><span class="od-charge-title">收费确认</span><span class="od-charge-pill ' + c.tone + '">' + c.statusText + '</span></div>' +
      '<div class="od-charge-facts">' + c.facts.map(function (f) {
        return '<div class="od-charge-fact"><div class="od-charge-fact-label">' + f[0] + '</div><div class="od-charge-fact-value ' + (f[2] ? 'green' : '') + '">' + f[1] + '</div></div>';
      }).join('') + '</div>' +
      '<div class="od-charge-note">报价说明：' + c.quoteNote + '</div><div class="od-charge-note">审核意见：' + c.directorNote + '</div>' +
      '<div class="od-charge-steps">' + c.steps.map(function (x, i) {
        return '<div class="od-charge-step">' + (x[0] === 'done' ? '<div class="od-cmk done">' + ico('check', '#FFFFFF', 12) + '</div>' : '<div class="od-cmk ' + x[0] + '">' + (i + 1) + '</div>') +
          '<div class="flex1"><div class="od-charge-step-title">' + x[1] + '</div>' + (x[2] ? '<div class="od-charge-step-sub ' + (x[0] === 'cur' ? 'wait' : '') + '">' + x[2] + '</div>' : '') + '</div></div>';
      }).join('') + '</div>' +
      (c.action ? '<div class="od-charge-btn" data-t="charge-go">' + ico('money', '#3D56C4', 17) + c.action + '</div>' : '') + '</div>';
  }
  var tabs = '<div class="od-tabs">' + [['progress', '进度'], ['info', '信息'], ['files', '附件资料']].map(function (t) {
    return '<div class="od-tab ' + (tab === t[0] ? 'on' : '') + '" data-t="tab-' + t[0] + '">' + t[1] + '</div>';
  }).join('') + '</div>';
  var main = tab === 'progress'
    ? supWork(o.work) + (o.forms || [SUP_FORM_EMPTY]).map(supForm).join('') + supTimeline(o.tl, o.tlStatus || o.status) + '<div class="od-note">' + supNote(o) + '</div>'
    : (tab === 'info' ? o.info : o.files);
  var buttons = supButtons(o);
  return '<div class="pg-order-detail">' + navBar(o.no, true) + '<div class="page od">' + head + supProg(o) + grid + iss + notices + charge + tabs +
    '<div class="od-main">' + main + '</div>' + OD.del(o.del) + (buttons ? '<div class="footer-space"></div>' : '<div class="safe-bottom"></div>') + '</div>' + buttons + (o.extra || '') + '</div>' + supToast(s.toast);
}

/* 1 指派和改派：无锡澄源（已经改派给郑凯，罗毅协助），待启动 */
GUIDE.screen('sup-d-assign', function (s) {
  return supDetail({
    no: 'SH-20261208-004', name: '无锡澄源制药有限公司', urgent: true, device: '高压反应釜 HTR-500', addr: '江苏省无锡市新吴区长江路 16 号',
    status: 'Accepted', who: '郑凯 · 12月8日 14:36 改派', hours: '0:00', price: ['未定价', 'red unpriced', '定价'],
    tl: [['12月8日 周二', '11:20', '建单 · 紧急', 'Pending', '陈静 · 销售转报'], ['', '14:32', '指派给 吴涛', 'Accepted', '林岚'], ['', '14:32', '添加协助人 罗毅', '', '林岚'],
      ['', '14:36', '改派给 郑凯（原 吴涛）', 'Accepted', '林岚']],
    extra: supAssignSheet(s.sheet, '无锡澄源制药有限公司 · 紧急 · 高压反应釜 HTR-500')
  }, s);
});

/* 2 审批：南通瑞柏，郑凯申请加协助人。state.rejected = 已经驳回 */
GUIDE.screen('sup-d-req', function (s) {
  var tl = [['12月5日 周六', '09:40', '建单', 'Pending', '陈静 · 销售转报'], ['', '10:15', '认领', 'Accepted', '郑凯'],
    ['12月7日 周一', '13:30', '到场打卡', 'InProgress', '郑凯 · 距客户 120 m · 在范围内 · 查看照片'], ['', '16:55', '离场打卡', '', '郑凯 · 当天现场 3:25 · 距客户 95 m · 在范围内 · 查看照片'],
    ['12月8日 周二', '13:48', '申请添加协助人 罗毅（需要两人抬设备）', '', '郑凯']];
  if (s.rejected) tl.push(['', '14:38', '驳回添加协助人 罗毅（' + (s.reply || '') + '）', '', '林岚']);
  return supDetail({
    no: 'SH-20261205-002', name: '南通瑞柏化工有限公司', device: '平行反应器 HTP-6', addr: '江苏省南通市经济技术开发区通盛大道 188 号',
    status: 'InProgress', who: '郑凯 · 12月5日 10:15 认领', arrive: '12月7日 13:30', hours: '3:25', price: ['保内免费', 'green', '改价'],
    request: s.rejected ? null : { icon: 'team', title: '协助人申请', time: '今天 13:48', text: '郑凯：添加协助人 罗毅：需要两人抬设备' },
    work: [['12月7日 周一', '郑凯', '拆下 3 号位搅拌电机检查，轴承磨损，需要整体更换；新电机约 40 公斤，一个人装不上。', true]],
    tl: tl,
    extra: (s.modal === 'reject' ? supAsk(s, 'reply', '驳回协助人申请', '回复（选填），如：备件明天到，先别停', '驳回', '#C81E2B') : '') +
      (s.modal === 'approve' ? WX.modal('同意协助人申请', '郑凯：添加协助人 罗毅：需要两人抬设备<br>同意后对方成为本单协助人。', '同意', null, '#1D1D1F') : '')
  }, s);
});

/* 2b 修改设备资料：湖州安衡，周明申请改编号。state.st = '' 等审批 / 'ok' 同意了 / 'no' 驳回了 / 'self' 没人申请，主管自己改 / 'self-ok' 改好了 */
var SUP_DEV_LINE = '设备 1 编号 「HTP6-24090206」 → 「HTP6-24090260」';
GUIDE.screen('sup-d-dev', function (s) {
  var st = s.st || '', self = st.slice(0, 4) === 'self', done = st === 'ok' || st === 'self-ok', sn = done ? 'HTP6-24090260' : 'HTP6-24090206';
  var tl = [['12月7日 周一', '09:20', '建单', 'Pending', '陈静 · 销售转报'], ['', '09:48', '认领', 'Accepted', '周明'],
    ['12月8日 周二', '10:05', '到场打卡', 'InProgress', '周明 · 距客户 75 m · 在范围内 · 查看照片'], ['', '11:40', '离场打卡', '', '周明 · 当天现场 1:35 · 距客户 80 m · 在范围内 · 查看照片']];
  if (!self) tl.push(['', '11:45', '申请修改设备资料：' + SUP_DEV_LINE + '（' + SUP_DEV_WHY + '）', '', '周明']);
  if (done) tl.push(['', '14:35', (self ? '' : '同意') + '修改设备资料：' + SUP_DEV_LINE, '', '林岚']);
  if (st === 'no') tl.push(['', '14:35', '驳回设备资料修改申请（' + (s.reply || '') + '）', '', '林岚']);
  var info = '<div class="od-card"><div class="od-h3">故障情况</div><div class="od-quote">“2 号位压力读数一直偏高，和现场压力表对不上”</div>' + supKv('发生时间', '12月7日 上午') + supKv('客户已尝试', '重新校零一次') + '</div>' +
    '<div class="od-card mt-card"><div class="row-between od-h3"><span>设备资料</span>' + OD.devLinks('direct', '<span class="od-link">修改 SAT</span>') + '</div>' + supKv('项目编号', 'HT-2024-0902', true) +
    '<div class="od-dev-title">设备 1</div>' + [['名称', '平行反应器'], ['编号', sn], ['型号', 'HTP-6']].map(function (r, i) {
      return '<div class="od-kv od-dev-kv ' + (i === 2 ? 'last" data-t="dev-last' : '') + '"><span class="od-kv-label">' + r[0] + '</span><span class="od-kv-value">' + r[1] + '</span></div>';
    }).join('') + supKv('是否已完成 SAT', '已完成') + supKv('SAT 完成时间', '2024-10-15') + '</div>';
  return supDetail({
    no: 'SH-20261207-003', name: '湖州安衡生物技术有限公司', device: '平行反应器 HTP-6', addr: '浙江省湖州市吴兴区科创路 90 号',
    status: 'InProgress', who: '周明 · 12月7日 09:48 认领', arrive: '12月8日 10:05', hours: '1:35', price: ['未定价', 'red unpriced', '定价'],
    request: st ? null : { icon: 'edit', title: '设备资料修改申请', time: '今天 11:45', text: '周明：修改设备资料：' + SUP_DEV_WHY, lines: [SUP_DEV_LINE] },
    tl: tl, info: info,
    extra: (s.modal === 'approve' ? WX.modal('同意设备资料修改申请', '周明：修改设备资料：' + SUP_DEV_WHY + '<br>' + SUP_DEV_LINE + '<br>同意后设备资料改成申请里的内容。', '同意', null, '#1D1D1F') : '') +
      (s.modal === 'reject' ? supAsk(s, 'reply', '驳回设备资料修改申请', '驳回原因（选填），如：合同上就是这个型号', '驳回', '#C81E2B') : '') +
      (s.sheet === 'dev' ? OD.devSheet(s, 'direct', { dvProject: 'HT-2024-0902', dvName: '平行反应器', dvModel: 'HTP-6', dvSn: sn }) : '')
  }, s);
});

/* 2c 删除工单：嘉兴博远，吴涛自己建的单，申请删除。state.st = '' 等审批 / 'self' 没人申请，主管自己删 */
GUIDE.screen('sup-d-del', function (s) {
  var self = s.st === 'self';
  var tl = [['12月8日 周二', '09:10', '建单', 'Pending', '吴涛 · 客户直联'], ['', '09:12', '认领', 'Accepted', '吴涛'], ['', '10:20', '到场打卡', 'InProgress', '吴涛 · 距客户 64 m · 在范围内 · 查看照片'],
    ['', '11:05', '离场打卡', '', '吴涛 · 当天现场 0:45 · 距客户 70 m · 在范围内 · 查看照片']];
  if (!self) tl.push(['', '11:20', '申请删除工单（' + SUP_DEL_WHY + '）', '', '吴涛']);
  return supDetail({
    no: 'SH-20261208-002', name: '嘉兴博远新材料有限公司', device: '控制柜 HTC-200', addr: '浙江省嘉兴市经济技术开发区昌盛路 35 号',
    status: 'InProgress', who: '吴涛 · 12月8日 09:12 认领', arrive: '12月8日 10:20', hours: '0:45', price: ['未定价', 'red unpriced', '定价'], creatorLabel: '建单人', creator: '吴涛', share: true, del: 'direct',
    request: self ? null : { icon: 'warning', title: '删除工单申请', time: '今天 11:20', text: '吴涛：删除工单：' + SUP_DEL_WHY },
    tl: tl,
    extra: (s.modal === 'approve' ? WX.modal('同意删除工单申请', '吴涛：删除工单：' + SUP_DEL_WHY + '<br>同意后工单会被删除，所有人都看不到，它的打卡工时和收费也不再计入统计。', '同意删除', null, '#1D1D1F') : '') +
      (s.modal === 'delete' ? OD.ask(s, 'reason', '删除工单', '删除原因（必填）', '删除') : '')
  }, s);
});

/* 3 定价：扬州汇川，陈静建议 ¥2,400。state.priced = 已经定价；state.sheet = 'set' 定价 / 'edit' 改价；state.amount = 面板里填的数 */
GUIDE.screen('sup-d-price', function (s) {
  var tl = [['12月4日 周五', '15:10', '建单', 'Pending', '陈静 · 销售转报'], ['', '15:42', '认领', 'Accepted', '周明'],
    ['12月7日 周一', '09:35', '到场打卡', 'InProgress', '周明 · 距客户 60 m · 在范围内 · 查看照片'], ['', '11:45', '离场打卡', '', '周明 · 当天现场 2:10 · 距客户 72 m · 在范围内 · 查看照片'],
    ['', '14:20', '建议价格 ¥2,400（老客户，按上次价格）', '', '陈静']];
  if (s.priced) tl.push(['12月8日 周二', '14:33', '定价 ¥2,400', '', '林岚']);
  var sheet = '';
  if (s.sheet) {
    sheet = supSheet(s.sheet === 'edit' ? '改价' : '定价', '取消', '保内免费填 0。价格仅销售和主管可见，工程师看不到。',
      (s.sheet === 'set' ? '<div class="od-adopt row"><span class="flex1 od-adopt-text">陈静 建议 ¥2,400 · 老客户，按上次价格</span><div class="od-adopt-btn" data-t="adopt">采用建议</div></div>' : '') +
      '<div class="od-amount row"><span class="od-sheet-label od-amount-label">服务价格</span><div class="flex1"></div><span class="od-yen">¥</span>' +
      '<div class="od-amount-input" data-t="amount" style="line-height:48px">' + supTxt(s, 'amount', '0') + '</div></div>' +
      '<div class="btn-primary od-appt-btn" data-t="sheet-ok">确定</div>');
  }
  return supDetail({
    no: 'SH-20261204-003', name: '扬州汇川精细化工有限公司', device: '控制柜 HTC-200', addr: '江苏省扬州市邗江区望江路 208 号',
    status: 'InProgress', who: '周明 · 12月4日 15:42 认领', arrive: '12月7日 09:35', hours: '2:10',
    price: s.priced ? ['¥2,400', '', '改价'] : ['未定价', 'red unpriced', '定价'],
    suggest: s.priced ? null : ['陈静 建议价格 ¥2,400', '老客户，按上次价格'],
    work: [['12月7日 周一', '周明', '触摸屏排线老化，已更换排线并重新固定；观察两小时未再黑屏，明天电话回访。', true]],
    tl: tl, extra: sheet
  }, s);
});

/* 4 验收：镇江科蒙，郑凯今天提交完工。state.done = 'closed' 已闭环 / 'rejected' 已退回；state.sheet = 确认闭环面板；state.modal = 'reject' */
GUIDE.screen('sup-d-accept', function (s) {
  var tl = [['12月7日 周一', '08:40', '建单', 'Pending', '陈静 · 销售转报'], ['', '09:10', '认领', 'Accepted', '郑凯'],
    ['', '13:05', '到场打卡', 'InProgress', '郑凯 · 距客户 86 m · 在范围内 · 查看照片'], ['', '16:20', '离场打卡', '', '郑凯 · 当天现场 3:15 · 距客户 90 m · 在范围内 · 查看照片'],
    ['', '16:40', '定价 ¥1,800', '', '林岚'],
    ['12月8日 周二', '09:02', '到场打卡', '', '郑凯 · 距客户 78 m · 在范围内 · 查看照片'], ['', '11:27', '离场打卡', '', '郑凯 · 当天现场 2:25 · 距客户 81 m · 在范围内 · 查看照片'],
    ['', '11:42', '提交完工', 'Submitted', '郑凯']];
  var status = 'Submitted';
  if (s.done === 'closed') { status = 'Closed'; tl.push(['', '14:35', '确认闭环', 'Closed', '林岚' + (s.note ? ' · ' + s.note : '')]); }
  if (s.done === 'rejected') { status = 'InProgress'; tl.push(['', '14:35', '退回', 'InProgress', '林岚 · ' + (s.why || '')]); }
  var info = '<div class="od-card"><div class="od-h3">故障情况</div><div class="od-quote">“2 号位升温慢，到 150℃ 要一个多小时，以前二十分钟”</div>' +
    supKv('发生时间', '2026-12-06 下午') + supKv('客户已尝试', '断电重启、换过电源插座') + supKv('现场环境', '通风橱内，220V 单相电') +
    supKv('客户联系人', '蒋工 · <span class="num-font">138 0000 5521</span>') + supKv('客户地址', '江苏省镇江市京口区学府路 301 号') + '</div>' +
    '<div class="od-card mt-card"><div class="row-between od-h3"><span>设备资料</span>' + OD.devLinks('direct') + '</div>' + supKv('项目编号', 'HT-2025-046', true) +
    '<div class="od-dev-title">设备 1</div><div class="od-kv od-dev-kv"><span class="od-kv-label">名称</span><span class="od-kv-value">平行反应器</span></div>' +
    '<div class="od-kv od-dev-kv"><span class="od-kv-label">编号</span><span class="od-kv-value">HTP6-250318</span></div>' +
    '<div class="od-kv od-dev-kv last"><span class="od-kv-label">型号</span><span class="od-kv-value">HTP-6</span></div>' +
    supKv('是否已完成 SAT', '已完成') + '<div class="od-kv"><span class="od-kv-label">SAT 完成时间</span><span class="od-kv-value num-font">2025-03-18</span></div></div>' +
    '<div class="od-card mt-card"><div class="row-between od-h3"><span>处理人员</span></div><div class="od-person first">' + avatar({ name: '郑凯' }, 32) +
    '<div class="flex1 row od-person-main"><span class="od-person-name ellipsis">郑凯</span><span class="tag tag-sm od-role lead">负责人</span></div><span class="od-person-hours num-font">5:40</span></div></div>' +
    '<div class="od-card mt-card" data-t="completion"><div class="od-h3">完工信息</div>' + supKv('故障原因', '2 号位加热管老化，阻值偏大', true) +
    supKv('解决措施', '更换 2 号位加热管，重新校准温控；空载升温到 150℃ 用时 18 分钟') + supKv('更换备件', '加热管 1 支') +
    supKv('运行状况', '正常', false, 'color: #2F7A4B; font-weight: 600;') + supKv('提交时间', '今天 11:42') + '</div>' +
    '<div class="od-card mt-card"><div class="od-h3">工单信息</div>' + supKv('工单来源', '销售转报', true) + supKv('问题类型', '设备故障') + supKv('维修类型', '现场') +
    supKv('紧急程度', '一般') + supKv('建单时间', '12月7日 08:40 · 陈静') + '</div>';
  var grp = function (title, link, first) {
    return '<div class="od-att-group ' + (first ? 'first' : '') + '"><span class="flex1 od-att-group-title">' + title + '</span>' + link + '</div>';
  };
  var files = '<div class="od-card od-atts"><div class="od-h3">附件（1）</div>' +
    grp('SAT 验收单（签字版）（0）', '<span class="od-link">添加</span>', true) + '<div class="od-att-none">暂无</div>' +
    grp('现场维修登记表（签字版）（1）', '<span class="od-att-group-tip">在流程里上传</span>') +
    '<div class="od-att first"><div class="od-att-badge" style="background:#636366">图</div><div class="flex1"><div class="od-att-name ellipsis">维修登记表-签字.jpg</div>' +
    '<div class="od-att-sub num-font ellipsis">1.8 MB · 郑凯 · 12月8日 11:36</div></div><div class="od-att-more">' + ico('more', '#6E6E73', 22) + '</div></div>' +
    grp('设备照片、沟通记录及其他附件（0）', '<span class="od-link">添加</span>') + '<div class="od-att-none">暂无</div></div>' +
    '<div class="od-sub-title">流程资料</div><div class="od-card od-files" data-t="flow-files">' +
    [['打卡照片', '每次到场、离场各 1 张，带水印', '4 张'], ['处理照片', '完工时上传，维修前、维修后各至少 1 张', '3 张']].map(function (f) {
      return '<div class="od-file"><div class="flex1"><div class="od-file-title">' + f[0] + '</div><div class="od-file-desc">' + f[1] + '</div></div><span class="od-file-count">' + f[2] + '</span>' + ico('right', '#AEAEB2', 18) + '</div>';
    }).join('') + '</div>';
  var extra = '';
  if (s.sheet) {
    extra = supSheet('确认闭环', '取消', '镇江科蒙仪器有限公司 · SH-20261207-002',
      '<div class="od-close-facts"><div class="od-close-fact"><div class="od-close-fact-label">服务价格</div><div class="od-close-fact-value">¥1,800</div></div>' +
      '<div class="od-close-fact"><div class="od-close-fact-label">现场工时</div><div class="od-close-fact-value">5:40</div></div>' +
      '<div class="od-close-fact"><div class="od-close-fact-label">处理人</div><div class="od-close-fact-value ellipsis">郑凯</div></div></div>' +
      '<div class="od-sheet-label">备注<span class="od-sheet-opt">（选填）</span></div>' +
      '<div class="od-close-note" data-t="note">' + supTxt(s, 'note', '写点验收意见，会显示在工单进度里') + '</div>' +
      '<div class="od-close-phrases">' + ['资料齐全', '客户已签字确认', '已电话回访'].map(function (p, i) { return '<div class="chip od-close-phrase" data-t="phrase-' + i + '">' + p + '</div>'; }).join('') + '</div>' +
      '<div class="od-close-tip muted">闭环后不可再修改，建单人会收到通知。</div><div class="btn-primary od-appt-btn" data-t="sheet-ok">确认闭环</div>');
  }
  if (s.modal === 'reject') extra += supAsk(s, 'why', '退回处理中', '请输入退回原因', '退回', '#C81E2B');
  return supDetail({
    no: 'SH-20261207-002', name: '镇江科蒙仪器有限公司', device: '平行反应器 HTP-6', addr: '江苏省镇江市京口区学府路 301 号',
    status: status, who: '郑凯 · 12月7日 09:10 认领', arrive: '12月7日 13:05', hours: '5:40', price: ['¥1,800', '', '改价'],
    work: [['12月8日 周二', '郑凯', '更换 2 号位加热管，重新校准温控，空载升温到 150℃ 用时 18 分钟，客户确认正常并签字。', true],
      ['12月7日 周一', '郑凯', '检查 2 号位加热回路，加热管阻值偏大，判断老化；备件明天带来。', false]],
    forms: [{ title: '现场维修登记表（签字版）', sum: '1 份 · 12月8日', files: [['图', '维修登记表-签字.jpg', '12月8日']] }],
    tl: tl, info: info, files: files, extra: extra
  }, s);
});

/* 5 确认收费：泰州恒川，等售后主管确认。state.done = 已确认；state.sheet = 确认收费面板；state.memo = 备注 */
GUIDE.screen('sup-d-charge', function (s) {
  var tl = [['12月8日 周二', '08:50', '建单', 'Pending', '陈静 · 销售转报'], ['', '09:12', '认领', 'Accepted', '郑凯'],
    ['', '09:20', '判断需要收费，交给 陈静 报价（设备已过保，需更换加热管和温控模块）', '', '郑凯'],
    ['', '10:05', '报价 ¥3,200（配件 2,400 + 人工 800）', '', '陈静'], ['', '10:05', '已报价，提交销售总监审核', '', '陈静'],
    ['', '11:30', '审核通过（已付款），转售后主管确认', '', '孙蔚']];
  if (s.done) {
    tl.push(['', '14:34', '确认收费，工单回到 郑凯 继续处理' + (s.memo ? '（' + s.memo + '）' : ''), '', '林岚']);
    tl.push(['', '14:34', '按收费确认定价 ¥3,200', '', '林岚']);
  }
  var extra = '';
  if (s.sheet) {
    extra = supSheet('确认收费', '取消', '泰州恒川生物工程有限公司 · SH-20261208-002',
      '<div class="od-charge-facts"><div class="od-charge-fact"><div class="od-charge-fact-label">收费金额</div><div class="od-charge-fact-value">¥3,200</div></div>' +
      '<div class="od-charge-fact"><div class="od-charge-fact-label">付款情况</div><div class="od-charge-fact-value">已付款</div></div>' +
      '<div class="od-charge-fact"><div class="od-charge-fact-label">处理人</div><div class="od-charge-fact-value">郑凯</div></div></div>' +
      '<div class="od-charge-note"><div>说明：配件 2,400 + 人工 800</div><div>原因：设备已过保，需更换加热管和温控模块</div><div>销售 陈静 报价 · 销售总监 孙蔚 已同意</div></div>' +
      '<div class="od-sheet-label">备注<span class="od-sheet-opt">（选填；退回时必填）</span></div>' +
      '<div class="od-sheet-input" data-t="memo" style="display:flex;align-items:center">' + supTxt(s, 'memo', '如：备件已到库，可以安排') + '</div>' +
      '<div class="od-charge-hint">确认后，这张单自动回到 郑凯 手上继续处理，服务价格记为 ¥3,200。</div>' +
      '<div class="od-charge-two"><div class="od-charge-back" data-t="sheet-back">退回</div><div class="od-charge-go" data-t="sheet-ok">确认</div></div>');
  }
  return supDetail({
    no: 'SH-20261208-002', name: '泰州恒川生物工程有限公司', device: '高压反应釜 HTR-1000', addr: '江苏省泰州市医药高新区药城大道 66 号',
    status: 'Accepted', who: '郑凯 · 12月8日 09:12 认领', hours: '0:00',
    price: s.done ? ['¥3,200', '', '改价'] : ['未定价', 'red unpriced', '定价'],
    charge: {
      action: s.done ? '' : '去确认', tone: s.done ? 'green' : 'amber', statusText: s.done ? '已确认收费' : '等售后主管确认',
      facts: [['收费金额', '¥3,200'], ['付款情况', '已付款', true], ['报价人', '陈静']],
      quoteNote: '配件 2,400 + 人工 800', directorNote: '同意按报价执行',
      steps: [['done', '工程师发起收费', '郑凯 · 今天 09:20 · 设备已过保，需更换加热管和温控模块'], ['done', '销售报价', '陈静 · 今天 10:05 · 已报价'],
        ['done', '销售总监审核', '孙蔚 · 今天 11:30 · 同意 · 已付款'],
        s.done ? ['done', '售后主管确认', '林岚 · 今天 14:34 · 已确认' + (s.memo ? ' · ' + s.memo : '')] : ['cur', '售后主管确认', '等待 售后主管 处理']]
    },
    tl: tl, extra: extra
  }, s);
});

/* 6 打卡异常：南京宁昇，何川 12月7日缺离场卡、今天到场打卡离客户 3.2 km。state.supp = 补录表单开着；suppTime / reason；picker = 选时间的滚轮；fixed = 已补录 */
GUIDE.screen('sup-d-punch', function (s) {
  var tl = [['12月6日 周日', '16:30', '建单', 'Pending', '陈静 · 销售转报'], ['', '17:05', '认领', 'Accepted', '何川'],
    ['12月7日 周一', '09:12', '到场打卡', 'InProgress', s.fixed ? '何川 · 距客户 140 m · 在范围内 · 查看照片' : '何川 · 距客户 140 m · 在范围内 · 缺离场卡 · 查看照片']];
  if (s.fixed) tl.push(['', '18:20', '离场（主管补录）', '', '何川 · 当天现场 9:08 · 主管补录 · 林岚 · ' + (s.reason || ''), 'amber']);
  tl.push(['12月8日 周二', '08:52', '到场打卡', '', '何川 · 距客户 3.2 km · 超出范围 · 查看照片', 'red']);
  var hh = [], mm = [], i;
  for (i = 0; i < 24; i++) hh.push((i < 10 ? '0' : '') + i);
  for (i = 0; i < 60; i++) mm.push((i < 10 ? '0' : '') + i);
  var pk = s.picker ? supPicker([hh, mm], s.picker) : '';
  return supDetail({
    no: 'SH-20261206-001', name: '南京宁昇检测技术有限公司', device: '高压反应釜 HTR-500', addr: '江苏省南京市江宁区秣周东路 12 号',
    status: 'InProgress', tlStatus: 'InProgressOn', onSite: true, who: '何川 · 12月6日 17:05 认领', arrive: '12月7日 09:12', hours: s.fixed ? '14:46' : '5:38',
    price: ['未定价', 'red unpriced', '定价'],
    miss: s.fixed ? null : { day: '12月7日', who: '何川', hm: '09:12' }, dist: { sub: '何川 · 12月8日', km: '3.2 km', cap: '08:52 到场' },
    tl: tl, extra: pk
  }, s);
});

/* 6b 补卡申请（v2.32）：苏州联拓，吴涛 12月7日 13:20 到场后忘了打离场卡，今天自己申请补成 17:40。state.st = '' 等审批 / 'ok' 同意了 / 'no' 驳回了 */
GUIDE.screen('sup-d-supp', function (s) {
  var st = s.st || '', text = '吴涛：补卡：12月7日 13:20 到场，离场补成 17:40。原因：' + SUP_SUPP_WHY;
  var tl = [['12月4日 周五', '14:40', '建单', 'Pending', '陈静 · 销售转报'], ['', '15:10', '认领', 'Accepted', '吴涛'],
    ['12月7日 周一', '13:20', '到场打卡', 'InProgress', st === 'ok' ? '吴涛 · 距客户 90 m · 在范围内 · 查看照片' : '吴涛 · 距客户 90 m · 在范围内 · 缺离场卡 · 查看照片']];
  if (st === 'ok') tl.push(['', '17:40', '离场（主管补录）', '', '吴涛 · 当天现场 4:20 · 主管补录 · 林岚 · ' + SUP_SUPP_WHY + '（吴涛 申请）', 'amber']);
  tl.push(['12月8日 周二', '09:15', '申请补卡：12月7日 13:20 到场，离场补成 17:40（' + SUP_SUPP_WHY + '）', '', '吴涛']);
  if (st === 'ok') tl.push(['', '14:40', '同意补卡申请：吴涛 12月7日 离场 17:40', '', '林岚']);
  if (st === 'no') tl.push(['', '14:40', '驳回补卡申请（' + (s.reply || '') + '）', '', '林岚']);
  return supDetail({
    no: 'SH-20261204-002', name: '苏州联拓材料科技有限公司', device: '控制柜 HTC-200', addr: '江苏省苏州市吴中区东吴南路 66 号',
    status: 'InProgress', who: '吴涛 · 12月4日 15:10 认领', arrive: '12月7日 13:20', hours: st === 'ok' ? '4:20' : '0:00', price: ['保内免费', 'green', '改价'],
    miss: st === 'ok' ? null : { day: '12月7日', who: '吴涛', hm: '13:20', note: st ? '' : '工程师已提交补卡申请，在下面的申请里同意或驳回；也可以直接补录' },
    request: st ? null : { icon: 'clock', title: '补卡申请', time: '今天 09:15', text: text },
    tl: tl,
    extra: (s.modal === 'approve' ? WX.modal('同意补卡申请', text + '<br>同意后按申请的时间补上离场卡，当天工时重新计算。', '同意', null, '#1D1D1F') : '') +
      (s.modal === 'reject' ? supAsk(s, 'reply', '驳回补卡申请', '驳回原因（选填），如：和客户确认的离场时间对不上', '驳回', '#C81E2B') : '')
  }, s);
});

/* 8 新建安装调试单后自动打开的详情：昆山朗科，罗毅负责，待启动 */
GUIDE.screen('sup-d-install', function (s) {
  return supDetail({
    no: 'SH-20261208-005', name: '昆山朗科新能源有限公司', typeText: '安装调试', device: '未填设备', addr: '江苏省苏州市昆山市玉山镇元丰路 88 号',
    status: 'Accepted', who: '罗毅 · 12月8日 14:40 认领', hours: '0:00', price: ['不收费', 'green', '改价'], creatorLabel: '建单人', creator: '林岚', share: true, del: 'direct',
    forms: [{ title: '验收报告（客户签字版）', tip: '调试完成、客户签字后拍照上传；提交完工前必须有', btn: '上传验收报告' }, { title: '送货单', tip: '选填，随时可以补传', btn: '上传送货单', opt: true }],
    tl: [['12月8日 周二', '14:40', '建单（安装调试），由 罗毅 负责', 'Accepted', '林岚 · 销售转报']]
  }, s);
});

/* ---------- 统计（pages/extra，主管）。state.tab = overview / people / customers / charge；state.prev = 看上个月 ---------- */
GUIDE.screen('sup-stats', function (s) {
  var tab = s.tab || 'overview', prev = !!s.prev;
  var ov = prev
    ? { created: 33, diff: '比上月 +4', closed: 29, rate: '闭环率 88%', avg: '3.2', avgDiff: '比上月快 0.4 天', hours: '186', weeks: [['1–7 日', 8], ['8–14 日', 7], ['15–21 日', 10], ['22–30 日', 8]], cur: -1, svc: [21, 8, 4] }
    : { created: 14, diff: '比上月 -19', down: true, closed: 6, rate: '闭环率 43%', avg: '2.8', avgDiff: '比上月快 0.4 天', hours: '71', weeks: [['1–7 日', 9], ['8–14 日', 5], ['15–21 日', 0], ['22–31 日', 0]], cur: 1, svc: [9, 3, 2] };
  var max = Math.max.apply(null, ov.weeks.map(function (w) { return w[1]; }).concat([1]));
  var rowsOf = function (rows) { return '<div class="st-rows">' + rows.map(function (r) { return '<div class="st-r d-' + r[0] + ' ' + (r[3] || '') + '"><span class="st-a' + (r[2] == null ? ' ellipsis' : '') + '">' + r[1] + '</span>' + (r[2] == null ? '' : '<span class="st-tm">' + r[2] + '</span>') + '</div>'; }).join('') + '</div>'; };
  var body;
  if (tab === 'overview') {
    body = '<div class="st-body"><div class="st-4">' +
      '<div class="st-4c"><div class="st-big">' + ov.created + '</div><div class="st-lbl">新建工单<span class="st-diff ' + (ov.down ? 'is-down' : '') + '">' + ov.diff + '</span></div></div>' +
      '<div class="st-4c st-4l"><div class="st-big">' + ov.closed + '</div><div class="st-lbl">已闭环<span class="st-diff">' + ov.rate + '</span></div></div>' +
      '<div class="st-4c st-4t"><div class="st-big">' + ov.avg + '<span class="st-unit">天</span></div><div class="st-lbl">平均闭环用时<span class="st-diff">' + ov.avgDiff + '</span></div></div>' +
      '<div class="st-4c st-4l st-4t"><div class="st-big">' + ov.hours + '<span class="st-unit">小时</span></div><div class="st-lbl">现场工时合计</div></div></div>' +
      '<div class="st-sec"><div class="st-bar"></div>每周新工单</div><div class="st-wk">' + ov.weeks.map(function (w, i) {
        return '<div class="st-wk-c ' + (i === ov.cur ? 'is-cur' : '') + '"><span class="st-wk-n">' + w[1] + '</span><div class="st-wk-b" style="height:' + (Math.max(8, Math.round(w[1] / max * 150)) / 2) + 'px"></div><span class="st-wk-l">' + w[0] + '</span></div>';
      }).join('') + '</div>' +
      '<div class="st-sec"><div class="st-bar"></div>服务方式</div><div class="st-prop"><div class="st-prop-a" style="flex:' + ov.svc[0] + '"></div><div class="st-prop-b" style="flex:' + ov.svc[1] + '"></div><div class="st-prop-c" style="flex:' + ov.svc[2] + '"></div></div>' +
      '<div class="st-lg"><div class="st-lg-i"><div class="st-lg-d st-prop-a"></div>现场 <span class="st-lg-n">' + ov.svc[0] + '</span></div><div class="st-lg-i"><div class="st-lg-d st-prop-b"></div>远程 <span class="st-lg-n">' + ov.svc[1] + '</span></div>' +
      '<div class="st-lg-i"><div class="st-lg-d st-prop-c"></div>返厂 <span class="st-lg-n">' + ov.svc[2] + '</span></div></div></div>';
  } else if (tab === 'people') {
    body = '<div class="st-list">' + [['周明', 4, '21 小时', 2, 2, 5], ['郑凯', 5, '24 小时', 2, 3, 6], ['吴涛', 2, '9.5 小时', 2, 0, 2], ['何川', 2, '14 小时', 1, 1, 3], ['罗毅', 1, '2.5 小时', 1, 0, 1]].map(function (p) {
      return '<div class="st-card"><div class="st-card-h">' + avatar({ name: p[0] }, 24) + '<span class="st-card-n ellipsis">' + p[0] + '</span><span class="st-card-v">' + p[1] + ' 张 · ' + p[2] + '</span></div>' +
        rowsOf([['gn', '已闭环', p[3] + ' 张'], ['a', '进行中', p[4] + ' 张'], ['k', '出差天数', p[5] + ' 天']]) + '</div>';
    }).join('') + '</div>';
  } else if (tab === 'customers') {
    body = '<div class="st-list"><div class="st-card"><div class="st-3">' +
      '<div class="st-3c"><div class="st-mid">11<span class="st-unit">家</span></div><div class="st-lbl">本月报修的客户</div></div>' +
      '<div class="st-3c st-3l"><div class="st-mid">3<span class="st-unit">家</span></div><div class="st-lbl">新客户</div></div>' +
      '<div class="st-3c st-3l"><div class="st-mid">2<span class="st-unit">家</span></div><div class="st-lbl">报修两次以上</div></div></div></div>' +
      [['常州德朗新材料有限公司', 3, '高压反应釜 HTR-500', 2, 1], ['镇江科蒙仪器有限公司', 2, '平行反应器 HTP-6', 1, 1], ['无锡澄源制药有限公司', 1, '高压反应釜 HTR-500', 0, 1]].map(function (c, i) {
        return '<div class="st-card"><div class="st-card-h"><span class="st-no ' + (i < 1 ? 'is-top' : '') + '">' + (i + 1) + '</span><span class="st-card-n ellipsis">' + c[0] + '</span><span class="st-card-v">' + c[1] + ' 张</span></div>' +
          rowsOf([['k', c[2], null], ['gn', '已闭环', c[3] + ' 张']].concat(c[4] ? [['a', '进行中', c[4] + ' 张']] : [])) + '</div>';
      }).join('') + '</div>';
  } else {
    body = '<div class="st-list"><div class="st-card"><div class="st-hero"><div class="st-hero-v">¥9,400<span class="st-unit">已定价收费</span></div><span class="st-diff is-down">比上月 -¥18,200</span></div>' +
      '<div class="st-3 st-3-top"><div class="st-3c"><div class="st-mid">3<span class="st-unit">张</span></div><div class="st-lbl">收费工单</div></div>' +
      '<div class="st-3c st-3l"><div class="st-mid">4<span class="st-unit">张</span></div><div class="st-lbl">保内免费</div></div>' +
      '<div class="st-3c st-3l"><div class="st-mid">5<span class="st-unit">张</span></div><div class="st-lbl">还没定价</div></div></div></div>' +
      [['镇江科蒙仪器有限公司', '¥1,800', '', 'SH-20261207-002 · 平行反应器 HTP-6', '已定价', '12-07 16:40', 'gn'],
        ['常州德朗新材料有限公司', '¥4,400', '', 'SH-20261202-001 · 高压反应釜 HTR-500', '已定价', '12-03 10:15', 'gn'],
        ['南通瑞柏化工有限公司', '不收费', 'is-free', 'SH-20261205-002 · 平行反应器 HTP-6', '已定价', '12-05 11:00', 'gn']].map(function (r, i) {
        return '<div class="st-card" data-t="charge-row-' + i + '"><div class="st-card-h"><span class="st-card-n ellipsis">' + r[0] + '</span><span class="st-card-v ' + r[2] + '">' + r[1] + '</span></div>' +
          rowsOf([['k', r[3], null], [r[6], r[4], r[5]]]) + '</div>';
      }).join('') + '</div>';
  }
  return '<div class="pg-extra">' + navBar('', false) + '<div class="page tabbar-space"><div class="ex-pin" style="top:88px"><div class="ex-top"><div class="flex1"><div class="ex-title">统计</div><div class="ex-sub">工单和工时，按月看</div></div></div>' +
    '<div class="ex-pin-b"><div class="st-head"><div class="st-mo"><span class="st-mo-t">' + (prev ? '2026 年 11 月' : '2026 年 12 月') + '</span>' +
    '<div class="st-mo-b" data-t="mo-prev">' + ico('arrow-left', '#1D1D1F', 16) + '</div><div class="st-mo-b ' + (prev ? '' : 'is-off') + '" data-t="mo-next">' + ico('right', '#1D1D1F', 16) + '</div></div>' +
    '<div class="st-tabs">' + [['overview', '概览'], ['people', '人员'], ['customers', '客户'], ['charge', '收费']].map(function (t) {
      return '<div class="st-tab ' + (tab === t[0] ? 'is-on' : '') + '" data-t="st-' + t[0] + '">' + t[1] + '</div>';
    }).join('') + '</div></div></div></div><div class="ex-sheet">' + body + '</div></div></div>' + tabbar('Supervisor', 'extra');
});

/* ---------- 新建工单（pages/order-new，主管）。state.kind = 'Install' 安装调试；customerName / contactName / contactPhone / projectNo 是输入的字；
 *            addr = 已在地图上选点；sat = 'no' / 'yes'；eng = 选中的工程师下标；picker = 滚轮当前停在第几个；submitting ---------- */
GUIDE.screen('sup-new', function (s) {
  var install = s.kind === 'Install';
  var opts = function (items, on) {
    return '<div class="on-opts" style="grid-template-columns:repeat(' + items.length + ',minmax(0,1fr))">' + items.map(function (t, i) {
      return '<div class="on-o ' + (i === on ? 'on' : '') + '"><span>' + t + '</span>' + (i === on ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  };
  var sec = function (t) { return '<div class="on-sec"><div class="on-bar"></div>' + t + '</div>'; };
  var lab = function (t, req, right) { return '<div class="on-l"><div>' + t + (req ? '<span class="on-req">*</span>' : '') + '</div>' + (right ? '<span class="on-l-r">' + right + '</span>' : '') + '</div>'; };
  var inp = function (key, t, ph, num) { return '<div class="on-g">' + lab(t, true) + '<div class="on-i ' + (num ? 'num-font' : '') + '" data-t="' + key + '" style="display:flex;align-items:center">' + supTxt(s, key, ph, 'on-ph') + '</div></div>'; };
  var plain = function (t, ph, req, right) { return '<div class="on-g">' + lab(t, req, right) + '<div class="on-i" style="display:flex;align-items:center"><span class="on-ph">' + ph + '</span></div></div>'; };
  var engNames = SUP_ENG.map(function (e) { return e.name + ' · ' + e.load; });
  var miss = [];
  if (!s.customerName) miss.push('客户单位');
  if (!s.contactName) miss.push('联系人');
  if (!s.contactPhone) miss.push('联系电话');
  if (!s.addr) miss.push('客户地址');
  if (!s.projectNo) miss.push('项目编号');
  if (!s.sat) miss.push('是否已完成 SAT');
  if (install) { if (s.eng == null) miss.push('负责工程师'); } else miss.push('发生时间', '故障现象', '客户已尝试的操作', '现场环境条件');
  var hint = miss.length ? '还差：' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' 等 ' + miss.length + ' 项' : '') : '';
  var media = function (label) {
    return '<div class="media-sub">' + label + '</div><div class="media-grid"><div class="media-add">' + ico('camera', '#1D1D1F', 22) + '<span>添加</span></div></div>';
  };
  return '<div class="pg-order-new">' + navBar('新建工单', true) + '<div class="on-page">' +
    '<div class="on-kind"><div class="on-kind-i ' + (install ? '' : 'on') + '" data-t="kind-repair">维修工单</div><div class="on-kind-i ' + (install ? 'on' : '') + '" data-t="kind-install">安装调试</div></div>' +
    (install ? '<div class="on-intro">客户现场安装调试，不收费。带 <span class="on-req">*</span> 为必填。建好后直接由你指定的工程师负责，不进接单大厅。</div>'
      : '<div class="on-intro">按售后 SOP 的记录要素填写，带 <span class="on-req">*</span> 为必填。提交后发布到工单大厅。</div>' + sec('类型') +
        '<div class="on-g">' + lab('工单来源', true) + opts(['销售转报', '客户直联', '现场巡检', '退货物流'], 0) + '</div>' +
        '<div class="on-g">' + lab('问题类型', true) + opts(['设备故障', '客诉投诉', '退回返修', '咨询指导'], 0) + '</div>' +
        '<div class="on-g">' + lab('紧急程度', true) + opts(['紧急', '一般', '咨询'], 1) + '</div>' +
        '<div class="on-g">' + lab('维修类型', true) + opts(['现场', '远程', '返厂'], 0) + '<div class="on-hint">只有现场工单需要拍照打卡</div></div>') +
    sec('客户') + inp('customerName', '客户单位', '客户全称') + inp('contactName', '联系人', '报修人姓名') + inp('contactPhone', '联系电话', '手机或座机', true) +
    '<div class="on-g">' + lab('客户地址', true) + '<div class="on-addr" data-t="addr">' + ico('location', '#5B77F0', 20) + '<div class="flex1">' +
    (s.addr ? '<div class="on-addr-t">昆山朗科新能源有限公司</div><div class="on-addr-s">江苏省苏州市昆山市玉山镇元丰路 88 号</div><div class="on-addr-tag">' + ico('check', '#1F7A44', 11) + '已在地图上选点</div>' : '<span class="on-ph">在地图上选点</span>') +
    '</div>' + ico('right', '#8A8A8E', 16) + '</div></div>' +
    sec('销售') + '<div class="on-g">' + lab('分享给销售', false, '选填') + '<div class="on-box">' + ico('share-forward', '#5B77F0', 20) + '<div class="on-box-v flex1 on-ph">选一位销售</div>' + ico('right', '#8A8A8E', 16) + '</div>' +
    '<div class="on-hint">这张单是哪位销售的客户，就分享给他；不选也可以，之后在工单里再分享。</div></div>' +
    sec('设备资料') + inp('projectNo', '项目编号', '必填') +
    '<div class="on-g">' + lab('设备', false, '选填，可以加多台') + '<div class="on-dev"><div class="on-dev-h"><span>设备 1</span><div class="on-dev-del">删除</div></div>' +
    [['设备名称', '如 高压反应釜'], ['设备编号', '铭牌上的序列号'], ['设备型号', '如 HTR-500']].map(function (d) {
      return '<div class="on-dev-r"><span class="on-dev-l">' + d[0] + '</span><div class="on-dev-i" style="display:flex;align-items:center"><span class="on-ph">' + d[1] + '</span></div></div>';
    }).join('') + '</div><div class="on-dev-add">' + ico('plus', '#3D56C4', 16) + '添加设备</div><div class="on-hint">一个项目多台设备同时维修时，逐台添加；整行不填的会被忽略。</div></div>' +
    '<div class="on-g" data-t="sat">' + lab('是否已完成 SAT', true) + '<div class="on-opts" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
    '<div class="on-o ' + (s.sat === 'yes' ? 'on' : '') + '" data-t="sat-yes"><span>已完成</span>' + (s.sat === 'yes' ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>' +
    '<div class="on-o ' + (s.sat === 'no' ? 'on' : '') + '" data-t="sat-no"><span>未完成</span>' + (s.sat === 'no' ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div></div></div>' +
    '<div class="on-g">' + lab(s.sat === 'yes' ? 'SAT 完成时间' : (s.sat === 'no' ? '发货时间' : 'SAT 完成时间 / 发货时间'), false, '选填') +
    '<div class="on-box"><div class="flex1"><div class="on-box-v num-font on-ph">选择日期</div></div>' + ico('down', '#8A8A8E', 16) + '</div></div>' +
    (install ? sec('安装调试') + '<div class="on-g">' + lab('负责工程师', true) + '<div class="on-box" data-t="eng"><div class="on-box-v flex1 ' + (s.eng == null ? 'on-ph' : '') + '">' + (s.eng == null ? '请选择' : engNames[s.eng]) + '</div>' + ico('down', '#8A8A8E', 16) + '</div></div>' +
      '<div class="on-g">' + lab('安装说明', false, '选填') + '<div class="on-ta"><span class="on-ph">如：2 台设备，客户已备好水电气</span></div></div>'
      : sec('故障') + '<div class="on-g">' + lab('发生时间', true) + '<div class="on-two"><div class="flex1"><div class="on-box"><div class="on-box-v flex1 on-ph">选择日期</div>' + ico('down', '#8A8A8E', 16) + '</div></div>' +
        '<div class="flex1"><div class="on-box"><div class="on-box-v flex1 on-ph">时段</div>' + ico('down', '#8A8A8E', 16) + '</div></div></div></div>' +
        '<div class="on-g">' + lab('故障现象 / 报错', true, '按客户原话记录') + '<div class="on-ta"><span class="on-ph">如：升温到 180℃ 左右就不再加热，面板报 E03</span></div></div>' +
        plain('客户已尝试的操作', '如：断电重启、检查电源线', true) + plain('现场环境条件', '如：通风橱内，220V 单相电', true) + plain('客户诉求与限制', '如：需提前一天预约入场', false, '选填')) +
    '<div class="on-sec"><div class="on-bar"></div><span>附件</span></div><div class="on-hint on-hint-top">照片、视频、文件都可以，选填，合计最多 50 个。</div>' +
    media(install ? '送货单' : 'SAT 验收单（签字版）') + media('设备照片、沟通记录及其他附件') +
    '<div class="on-hint media-hint">文件需从微信聊天中选择：先把文件发到「文件传输助手」，再点「+」选「从微信聊天选择文件」。支持 Word / Excel / PPT / PDF / TXT / CSV，单个不超过 100MB；照片按原图上传。<span>长按附件可设为「仅销售和主管可见」（工程师看不到）。</span></div>' +
    '<div class="on-space"></div></div>' +
    '<div class="on-foot">' + (hint ? '<div class="on-foot-hint">' + hint + '</div>' : '') + '<div class="on-btn ' + (!hint && !s.submitting ? '' : 'off') + '" data-t="submit">' +
    (s.submitting ? '提交中…' : (install ? '创建安装调试工单' : '提交到工单大厅')) + '</div></div>' +
    (s.picker != null ? supPicker([engNames], [s.picker]) : '') + '</div>' + supToast(s.toast);
});
