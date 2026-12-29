/* 销售 · 画面：首页、新建工单、工单页、工单详情、我的、通知、客户、客户详情、新建 / 编辑客户
 * 人名、公司、电话、单号都是编的。演示里的「今天」是 12 月 8 日周二，中午 12 点左右。 */

/* ===== SHARED-BEGIN：销售和销售主管都用到的小工具（sales-manager/screens-1.js 里有一份一样的，改了要两边一起改） ===== */
var CARET = '<i style="display:inline-block;width:2px;height:1.15em;margin-left:1px;background:#5B77F0;vertical-align:-0.18em"></i>';
/**
 * <input> / <textarea>：div 里放文字。key 既是 data-t 也是状态里的名字；没填时显示占位字（phCls 是页面自己的 placeholder-class）。
 * opt.area = 多行；opt.right = 靠右（金额）
 */
function inp(cls, key, s, ph, phCls, opt) {
  opt = opt || {};
  var v = s[key] || '', on = s.focus === key;
  var body = (v ? h(v) : (on ? '' : '<span class="' + phCls + '">' + ph + '</span>')) + (on ? CARET : '');
  if (opt.area) return '<div class="' + cls + '" data-t="' + key + '">' + body + '</div>';
  return '<div class="' + cls + '" data-t="' + key + '" style="display:flex;align-items:center;' + (opt.right ? 'justify-content:flex-end;' : '') + 'white-space:nowrap;overflow:hidden"><span>' + body + '</span></div>';
}
/** utils/enums.js 里 STATUS 的底色和字色（动态里的状态小标签用） */
var ST = {
  Pending: ['待认领', '#F1F1F3', '#5E5E63'], Accepted: ['待启动', '#E6EEFD', '#2A5DB8'], InProgress: ['处理中', '#FDF0DC', '#9A5B00'],
  Submitted: ['待验收', '#EEEAFB', '#5B43B5'], Closed: ['已闭环', '#E4F4E8', '#27774A']
};
/** 圆点行（首页、工单页、客户详情的报修记录共用一种写法，类名前缀不同）：rows = [[圆点颜色, 文字, 时间, 是不是现在这一步]] */
function dotRows(pre, rows) {
  return rows.map(function (n) {
    return '<div class="' + pre + '-r d-' + n[0] + (n[3] ? ' is-cur' : '') + '"><span class="' + pre + '-a ellipsis">' + n[1] + '</span>' + (n[2] ? '<span class="' + pre + '-tm">' + n[2] + '</span>' : '') + '</div>';
  }).join('');
}
/** pages/home 的页头 + components/home-sales。d = { user, sub, total, recent, todos, filters, items }；s = { filter, chargeOpen } */
function homeSales(d, s) {
  var filter = s.filter || 'all';
  var list = d.items.filter(function (o) { return filter === 'all' || o.group === filter; });
  var html = '<div class="pg-home"><div class="page tabbar-space">' +
    '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user" data-t="head-user">' +
    '<div class="head-avatar">' + avatar(d.user, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + d.user.name + '</div><div class="head-sub ellipsis">' + d.sub + '</div></div></div></div></div>' +
    '<div class="cp-home-sales"><div class="hs"><div class="hs-pin" style="top:88px"><div class="hs-sec hs-first">' +
    '<div class="hs-t"><span>我的工单</span><span class="hs-n">' + d.total + '</span><div class="hs-new" data-t="hs-new"><img class="hs-new-ic" alt="" src="' + ASSET['ui/new-order.svg'] + '">新建</div></div>';
  if (d.recent.length) {
    html += '<div class="hs-recent"><span class="hs-recent-l">最近客户</span><div class="hs-recent-s mp-sx"><div class="hs-recent-in">' + d.recent.map(function (c, i) {
      return '<div class="hs-recent-c" data-t="recent-' + i + '">' + c + '</div>';
    }).join('') + '</div></div></div>';
  }
  if (d.todos.length) {
    html += '<div class="hs-charge" data-t="charge-bar">' + ico('money', '#9A5B00', 16) + '<div class="flex1"><span class="hs-charge-b">' + d.todos.length + ' 笔收费</span>等你处理</div>' + ico(s.chargeOpen ? 'up' : 'right', '#9A5B00', 16) + '</div>';
    if (s.chargeOpen) {
      html += '<div class="hs-charge-list">' + d.todos.map(function (t, i) {
        return '<div class="hs-charge-r" data-t="todo-' + i + '"><div class="flex1"><div class="hs-charge-n"><span class="ellipsis">' + t.name + '</span>' + (t.urgent ? '<span class="hs-ug">紧急</span>' : '') + '</div>' +
          '<div class="hs-charge-x">' + t.text + '</div></div><div class="hs-go">' + t.btn + ico('right', '#3D56C4', 16) + '</div></div>';
      }).join('') + '</div>';
    }
  }
  if (d.delTodos && d.delTodos.length) {
    html += '<div class="hs-charge" data-t="del-bar">' + ico('warning', '#9A5B00', 16) + '<div class="flex1"><span class="hs-charge-b">' + d.delTodos.length + ' 条删除申请</span>等你审批</div>' + ico('right', '#9A5B00', 16) + '</div>';
  }
  html += '<div class="hs-tabs-s mp-sx"><div class="hs-tabs">' + d.filters.map(function (f) {
    return '<div class="hs-tab ' + (filter === f[0] ? 'is-on' : '') + '" data-t="hf-' + f[0] + '">' + f[1] + '<span class="hs-tab-n">' + f[2] + '</span></div>';
  }).join('') + '</div></div></div></div>';
  if (!list.length) {
    html += '<div class="hs-blank"><div class="cp-empty"><div class="empty "><div class="empty-text">该状态下暂无工单</div><div class="empty-slot"></div></div></div></div>';
  } else {
    html += '<div class="hs-list">' + list.map(function (o) {
      return '<div class="hs-c" data-t="card-' + o.id + '"><div class="hs-h"><span class="hs-name ellipsis">' + o.name + '</span>' +
        (o.urgent ? '<span class="hs-ug">紧急</span>' : '') + (o.share ? '<span class="hs-ug is-share">' + o.share + '</span>' : '') +
        '<span class="hs-price ' + o.price[1] + '">' + o.price[0] + '</span></div><div class="hs-rows">' + dotRows('hs', [['k', o.device]].concat(o.nodes)) + '</div></div>';
    }).join('') + '<div class="hs-all" data-t="hs-all">全部工单' + ico('right', '#3D56C4', 16) + '</div></div>';
  }
  return html + '</div></div></div></div>';
}
/** 底部菜单（销售）+ 「我的」上的红点 + 顶上滑下来的通知卡片（custom-tab-bar 的 tsk）。note = { title, body, time, customer, open } */
function salesBar(on, dot, note) {
  var bar = tabbar('Sales', on);
  if (dot) bar = bar.replace(/(data-t="tab-me"><div class="icon-box"><img[^>]*>)/, '$1<div class="tab-dot"></div>');
  if (!note) return bar;
  return bar + '<div class="cp-tabbar"><div class="tsk" style="top:94px"><div class="ts">' +
    '<div class="ts-hd" data-t="ts-hd"><div class="ts-ci" style="border-color:#5B77F0"><img class="ts-ci-i" alt="" src="' + mpIcon('info', '#5B77F0') + '"></div>' +
    '<span class="ts-title">' + note.title + '</span><img class="ts-x" alt="" src="' + mpIcon(note.open ? 'up' : 'down', '#6E6E73') + '">' +
    '<div class="ts-xb"><img class="ts-x" alt="" src="' + mpIcon('close', '#6E6E73') + '"></div></div>' +
    (note.open ? '<div class="ts-bd">' + note.body + '</div><div class="ts-mt">' +
      '<div class="ts-mi"><img class="ts-mi-i" alt="" src="' + mpIcon('clock', '#8A8A8E') + '">' + note.time + '</div>' +
      '<div class="ts-mi"><img class="ts-mi-i" alt="" src="' + mpIcon('orders', '#8A8A8E') + '">' + note.customer + '</div></div>' +
      '<div class="ts-bt"><div class="ts-b" data-t="ts-view">去看看</div></div>' : '') +
    '<div class="ts-ft"><span>' + (note.open ? '已留住，点右上角的叉关闭' : '6 秒后自动收起，点一下留住') + '</span><div class="ts-bar" style="width:100%;background:#5B77F0"></div></div>' +
    '</div></div></div>';
}
/** pages/me（销售 / 销售主管）。u = { name, roleName, subline, stat, team, unread } */
function mePage(u) {
  var mi = function (icon, t, x, key, badge) {
    return '<div class="mi"' + (key ? ' data-t="' + key + '"' : '') + '>' + ico(icon, '#1D1D1F', 20) + '<span class="mi-t">' + t + '</span>' +
      (badge ? '<span class="menu-badge">' + badge + '</span>' : (x ? '<span class="mi-x">' + x + '</span>' : '')) + ico('right', '#8A8A8E', 16) + '</div>';
  };
  return '<div class="pg-me"><div class="page me tabbar-space"><div class="page-pin"><div style="height:44px"></div><div class="head" style="height:44px"><span class="head-title">我的</span></div></div>' +
    '<div class="sheet-body"><div class="ban profile"><div class="avatar-btn">' + avatar(u, 56) + '</div><div class="profile-info">' +
    '<div class="row name-row"><span class="name ellipsis">' + u.name + '</span><span class="role-tag">' + u.roleName + '</span></div><div class="subline">' + u.subline + '</div></div></div>' +
    '<div class="gt">工单</div><div class="ban g"><div class="kv"><span class="kv-k">我提交的进行中工单</span><span class="kv-v">' + u.stat + '</span>' + ico('right', '#8A8A8E', 16) + '</div></div>' +
    (u.team ? '<div class="gt">团队</div><div class="ban g"><div class="mi" data-t="mi-team">' + ico('team', '#1D1D1F', 20) + '<span class="mi-t">人员管理</span><span class="mi-x">销售名下的工单、转单</span>' + ico('right', '#8A8A8E', 16) + '</div></div>' : '') +
    '<div class="gt">设置</div><div class="ban g">' +
    mi('bell', '通知', '没有新通知', 'mi-inbox', u.unread) + mi('sliders', '提醒设置', '已开启') + mi('camera', '更换头像', '相册 / 拍照') + mi('lock', '修改密码') + mi('shield', '用户隐私保护指引') + mi('info', '当前版本', '2.27.0') +
    '</div><div class="foot-note">登录账号是你的手机号。忘记密码请联系售后主管在电脑后台重置。姓名、角色和手机号由主管维护。</div>' +
    '<div class="logout-btn">退出登录</div></div></div></div>';
}

/* ---------- 工单详情（pages/order-detail，销售 / 销售主管看到的样子） ---------- */
/** 顶上「总进度」和步骤卡片：照 order-detail/index.js 的 buildProgress 算（只做了上门和远程两种） */
function odProg(o) {
  var step = { Pending: 1, Accepted: 2, InProgress: 3, Submitted: 4, Closed: 5 }[o.status], hours = o.hours || '0:00';
  var list = [
    { icon: 'orders', label: '认领', done: step >= 2 },
    o.onsite
      ? { icon: 'location', label: '到场', done: step >= 3, no: '工程师上门，到场打卡', cur: o.appt ? '预约 ' + o.appt : '等工程师上门，到场打卡', ok: o.firstArrive ? o.firstArrive + ' 首次到场' : '已到场' }
      : { icon: 'location', label: '开始', done: step >= 3, no: '工程师开始处理', cur: '等工程师开始处理', ok: '已开始处理' },
    o.onsite
      ? { icon: 'edit', label: '处理', done: step >= 4, no: '现场维修，离场打卡计工时', cur: '现场 ' + hours + (o.onSite ? ' · 正在现场' : ' · 当前不在现场'), ok: '现场共 ' + hours }
      : { icon: 'edit', label: '处理', done: step >= 4, no: '处理问题', cur: '工程师处理中', ok: '已处理完' },
    { icon: 'check', label: '完工', done: step >= 5 }
  ];
  var curIdx = -1;
  list.forEach(function (x, i) { if (curIdx < 0 && !x.done) curIdx = i; });
  var steps = list.map(function (x, i) {
    var state = x.done ? 'done' : (i === curIdx ? 'cur' : 'no');
    var sub = state === 'done' ? x.ok : (state === 'cur' ? x.cur : x.no);
    if (i === 0) sub = state === 'done' ? o.who : (state === 'cur' ? '还没有人接，等待认领或主管指派' : '等待认领或主管指派');
    if (i === 3) sub = state === 'done' ? '主管已验收，已闭环' : (state === 'cur' ? '已提交完工，等主管验收' : '上传照片和签字件，主管验收');
    return { icon: x.icon, label: x.label, state: state, sub: sub, ring: state === 'done' ? (i % 2 ? 'tl' : 'gn') : (state === 'cur' ? 'or' : 'gy') };
  });
  var doneN = steps.filter(function (x) { return x.state === 'done'; }).length;
  var ratio = doneN === 0 ? 0 : (doneN + (curIdx >= 0 ? 0.5 : 0)) / 4;
  var head = { Pending: ['gy', 'orders'], Accepted: ['bl', 'clock'], InProgress: ['or', 'flash'], Submitted: ['vi', 'eye'], Closed: ['gn', 'check'] }[o.status];
  var line = {
    Pending: '等待认领或主管指派',
    Accepted: o.appt ? '预约 ' + o.appt : (o.onsite ? '等工程师上门' : '等工程师开始处理'),
    InProgress: o.onsite ? (o.onSite ? '正在现场 · 累计 ' + hours : '累计现场 ' + hours) : '工程师处理中',
    Submitted: '已提交完工，等主管验收',
    Closed: o.onsite ? '现场共 ' + hours : '已闭环'
  }[o.status];
  return { tone: head[0], icon: head[1], title: ST[o.status][0], line: line, count: doneN + ' / 4', on: Math.max(0, Math.min(34, Math.round(34 * ratio))), steps: steps };
}
/** 「进度」里的动态：照 buildSteps 排。o.logs = [{ day, hm, title, meta, st }]，后面按现在的状态接上「当前」和还没到的两步 */
function odTimeline(o) {
  var rows = o.logs.map(function (l) { return { day: l.day || '', hm: l.hm, title: l.title, meta: l.meta || '', tag: l.st ? ST[l.st][0] : '', fg: l.st ? ST[l.st][2] : '', bg: l.st ? ST[l.st][1] : '', state: 'done', major: !!l.st }; });
  var cur = {
    Pending: ['等待认领', '已发布到工单大厅，可由主管指派'],
    Accepted: ['待启动', o.appt ? '预约 ' + o.appt : (o.onsite ? '等待工程师上门，首次到场打卡后进入处理中' : '等待工程师开始处理')],
    InProgress: o.onSite ? ['现场处理中', '今日已计 ' + o.hours + '，离场打卡后计入'] : [o.onsite ? '处理中' : '远程处理中', o.onsite ? '当前不在现场' : '工程师处理中'],
    Submitted: ['主管验收', '资料齐全后确认闭环']
  }[o.status];
  if (cur) rows.push({ day: '', hm: '', title: cur[0], meta: cur[1], tag: '当前', fg: '#3D56C4', bg: '#EEF1FE', state: 'current', major: true });
  if (o.status !== 'Submitted' && o.status !== 'Closed') {
    rows.push({ day: '', hm: '', title: '提交完工', meta: '工程师上传处理照片和客户签字件', tag: '待验收', fg: '#AEAEB2', bg: '', state: 'future', major: true });
    rows.push({ day: '', hm: '', title: '主管验收', meta: '资料齐全后确认闭环', tag: '已闭环', fg: '#AEAEB2', bg: '', state: 'future', major: true });
  }
  return '<div class="od-card od-progress" data-t="timeline">' + rows.map(function (r, i) {
    var next = rows[i + 1];
    return (r.day ? '<div class="otl-day ' + (i === 0 ? 'is-first' : '') + '">' + r.day + '</div>' : '') +
      '<div class="otl-row is-' + r.state + ' ' + (r.major ? 'is-major' : '') + '"><span class="otl-hm num-font">' + r.hm + '</span>' +
      '<div class="otl-rail"><div class="otl-dot"' + (r.tag && r.fg && r.state === 'done' ? ' style="background:' + r.fg + '"' : '') + '></div>' + (next && !next.day ? '<div class="otl-line"></div>' : '') + '</div>' +
      '<div class="otl-body"><div class="otl-head"><span class="otl-title">' + r.title + '</span>' +
      (r.tag ? '<span class="otl-tag ' + (r.bg ? '' : 'is-plain') + '" style="color:' + r.fg + ';' + (r.bg ? 'background:' + r.bg + ';' : '') + '">' + r.tag + '</span>' : '') + '</div>' +
      (r.meta ? '<div class="otl-meta ">' + r.meta + '</div>' : '') + '</div></div>';
  }).join('') + '</div>';
}
/** 「收费确认」卡片。c = { todo, pill, tone, returnNote, facts, quoteNote, directorNote, steps, action } */
function odCharge(c) {
  return '<div class="od-charge ' + (c.action ? 'todo' : '') + '" data-t="charge"><div class="row-between"><span class="od-charge-title">收费确认</span><span class="od-charge-pill ' + c.tone + '">' + c.pill + '</span></div>' +
    (c.returnNote ? '<div class="od-charge-return">' + c.returnNote + '</div>' : '') +
    (c.facts.length ? '<div class="od-charge-facts">' + c.facts.map(function (f) {
      return '<div class="od-charge-fact"><div class="od-charge-fact-label">' + f[0] + '</div><div class="od-charge-fact-value ' + (f[2] ? 'green' : '') + '">' + f[1] + '</div></div>';
    }).join('') + '</div>' : '') +
    (c.quoteNote ? '<div class="od-charge-note">报价说明：' + c.quoteNote + '</div>' : '') +
    (c.directorNote ? '<div class="od-charge-note">审核意见：' + c.directorNote + '</div>' : '') +
    '<div class="od-charge-steps">' + c.steps.map(function (x, i) {
      return '<div class="od-charge-step">' + (x[0] === 'done' ? '<div class="od-cmk done">' + ico('check', '#FFFFFF', 12) + '</div>' : '<div class="od-cmk ' + x[0] + '">' + (i + 1) + '</div>') +
        '<div class="flex1"><div class="od-charge-step-title">' + x[1] + '</div>' + (x[2] ? '<div class="od-charge-step-sub ' + (x[0] === 'cur' ? 'wait' : '') + '">' + x[2] + '</div>' : '') + '</div></div>';
    }).join('') + '</div>' +
    (c.action ? '<div class="od-charge-btn " data-t="charge-btn">' + ico('money', '#3D56C4', 17) + c.action + '</div>' : '') + '</div>';
}
/** 「信息」页签。i = o.info */
function odInfo(o) {
  var i = o.info, kv = function (l, v, first, cls) { return '<div class="od-kv ' + (first ? 'first' : '') + '"><span class="od-kv-label">' + l + '</span><span class="od-kv-value ' + (cls || '') + '">' + v + '</span></div>'; };
  return '<div class="od-card" data-t="info-card"><div class="od-h3">故障情况</div><div class="od-quote">“' + i.symptom + '”</div>' +
    i.rows.map(function (r) { return kv(r[0], r[1]); }).join('') +
    kv('客户联系人', i.contact + ' · <span class="num-font">' + i.phone + '</span>') + (o.addr ? kv('客户地址', o.addr) : '') + '</div>' +
    '<div class="od-card mt-card"><div class="row-between od-h3"><span>设备资料</span>' + OD.devLinks(o.edit) + '</div>' + kv('项目编号', i.projectNo, true) +
    '<div class="od-dev-title">设备 1</div>' + i.dev.map(function (r, j) {
      return '<div class="od-kv od-dev-kv ' + (j === i.dev.length - 1 ? 'last" data-t="dev-last' : '') + '"><span class="od-kv-label">' + r[0] + '</span><span class="od-kv-value">' + r[1] + '</span></div>';
    }).join('') + kv('是否已完成 SAT', i.sat) + kv(i.satLabel, i.satDate || '未填写', false, i.satDate ? 'num-font' : 'muted') + '</div>' +
    (i.people.length ? '<div class="od-card mt-card"><div class="row-between od-h3"><span>处理人员</span></div>' + i.people.map(function (p, j) {
      return '<div class="od-person ' + (j === 0 ? 'first' : '') + '">' + avatar({ name: p[0] }, 32) + '<div class="flex1 row od-person-main"><span class="od-person-name ellipsis">' + p[0] + '</span>' +
        '<span class="tag tag-sm od-role lead">负责人</span>' + (p[2] ? '<span class="od-person-flag">现场中</span>' : '') + '</div>' + (p[1] ? '<span class="od-person-hours num-font">' + p[1] + '</span>' : '') + '</div>';
    }).join('') + '</div>' : '') +
    '<div class="od-card mt-card"><div class="od-h3">工单信息</div>' + i.order.map(function (r, j) { return kv(r[0], r[1], j === 0); }).join('') + '</div>';
}
/**
 * 整个工单详情页。o 是这张单现在的样子（见下面各张单的写法）；s 是画面状态：
 * tab（progress / info）、sheet（'price' 价格建议 / 'quote' 报价 / 'review' 审核）、amount / note / paid、toast、modal
 */
function odPage(o, s) {
  var p = odProg(o), tab = s.tab || 'progress', ticks = '', c = o.charge;
  for (var i = 0; i < 34; i++) {
    if (i === p.on) ticks += '<div class="eo-th"></div>';
    ticks += '<div class="eo-ti ' + (i < p.on ? 'is-on' : '') + '" style="opacity:' + (i < p.on ? (1 - (i / Math.max(p.on, 1)) * 0.55).toFixed(2) : 1) + '"></div>';
  }
  var html = '<div class="pg-order-detail">' + navBar(o.no, true) + '<div class="page od">' +
    (o.banner ? '<div class="shb" data-t="banner"><div class="shb-ic">' + ico('share-forward', '#FFFFFF', 16) + '</div><div class="flex1"><div class="shb-t">' + o.banner[0] + '</div><div class="shb-s">' + o.banner[1] + '</div></div></div>' : '') +
    '<div class="eh"><div class="eh-nm">' + o.name + '</div><div class="eh-tg">' + urgency(o.urgent ? 'Urgent' : 'Normal', true) +
    '<span class="eh-chip is-bl">' + (o.onsite ? '现场' : '远程') + '</span><span class="eh-chip">' + o.device + '</span></div>' +
    (o.addr ? '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + o.addr + '</span></div>' : '') + '</div>' +
    '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-' + p.tone + '">' + ico(p.icon, '#FFFFFF', 15) + '</div>' +
    '<span class="eo-t">总进度 · <span class="eo-tb">' + p.title + '</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
    '<div class="eo-tk">' + ticks + '</div><div class="eo-ft"><span class="flex1 ellipsis">' + p.line + '</span><span class="eo-n">' + p.count + '</span></div></div>' +
    '<div class="es-sec">处理步骤</div>' + p.steps.map(function (x, i) {
      return '<div class="es is-' + x.state + '"' + (i === 3 ? ' data-t="step-last"' : '') + '><div class="es-l"><div class="es-c">' +
        (x.state === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : x.state === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
        '</div>' + (i < 3 ? '<div class="es-ln"></div>' : '') + '</div>' +
        '<div class="es-cd"><div class="es-rg is-' + x.ring + '"><div class="es-rg-in">' + ico(x.icon, '#FFFFFF', 14) + '</div></div>' +
        '<div class="es-g"><div class="es-a">' + x.label + '</div><div class="es-b">' + x.sub + '</div></div></div></div>';
    }).join('') +
    '<div class="od-head od-head-slim" data-t="head"><div class="od-grid">' +
    '<div class="od-cell" data-t="price-cell"><div class="od-cell-label">服务价格' + (o.price[2] ? '<span class="od-cell-link" data-t="price-link">' + o.price[2] + '</span>' : '') + '</div><div class="od-cell-num ' + o.price[1] + '">' + o.price[0] + '</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">累计现场工时</div><div class="od-cell-num">' + (o.onsite ? (o.hours || '0:00') : '—') + '</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">' + o.creator[0] + '</div><div class="row od-creator">' + avatar({ name: o.creator[1] }, 22) + '<span class="od-creator-name ellipsis">' + o.creator[1] + '</span></div></div>' +
    (o.sales ? '<div class="od-cell" data-t="sales-cell"><div class="od-cell-label">销售<span class="od-sal-tag">' + o.sales[1] + '</span></div><div class="row od-creator">' + avatar({ name: o.sales[0] }, 22) + '<span class="od-creator-name ellipsis">' + o.sales[0] + '</span></div></div>' : '') +
    '</div>' +
    (o.suggest ? '<div class="od-suggest plain" data-t="suggest"><span class="flex1 od-suggest-text">' + o.suggest[0] + '</span>' + (o.suggest[1] ? '<span class="tag tag-sm tag-amber od-suggest-tag">' + o.suggest[1] + '</span>' : '') + '</div>' : '') +
    '</div>' +
    OD.notices(o.notices) + (c ? odCharge(c) : '') +
    '<div class="od-tabs">' + [['progress', '进度'], ['info', '信息'], ['files', '附件资料']].map(function (t) {
      return '<div class="od-tab ' + (tab === t[0] ? 'on' : '') + '" data-t="dt-' + t[0] + '">' + t[1] + '</div>';
    }).join('') + '</div><div class="od-main">';
  if (tab === 'progress') {
    // 上门的单：进度里有「现场维修登记表」这一张（建单的销售可以传，别人只能看）
    if (o.onsite) {
      html += '<div class="fo warn"><div class="fo-row"><div class="fo-mk warn">!</div><span class="fo-t">现场维修登记表（签字版）</span><span class="fo-r">未上传</span></div>' +
        '<div class="fo-tip">客户签字后拍照上传；提交完工前必须有</div>' + (o.canAdd ? '<div class="fo-btn">' + ico('camera', '#3D56C4', 17) + '上传登记表</div>' : '') + '</div>';
    }
    html += odTimeline(o) + '<div class="od-note" data-t="note">销售可查看进度、提价格建议；改派、作废、定价、补录由主管操作。</div>';
  } else if (tab === 'info') {
    html += odInfo(o);
  }
  html += '</div>' + OD.del(o.del) + '<div class="safe-bottom"></div></div>';
  if (s.sheet === 'dev') html += OD.devSheet(s, o.edit, o.dv);

  /* 价格建议（销售） */
  if (s.sheet === 'price') {
    html += '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div><div class="row-between od-appt-head"><span class="od-appt-title">价格建议</span><span class="muted od-appt-cancel" data-t="sheet-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">建议仅供主管定价参考，最终价格由主管确定。保内免费填 0。</div>' +
      '<div class="od-amount row"><span class="od-sheet-label od-amount-label">建议价格</span><div class="flex1"></div><span class="od-yen">¥</span>' + inp('od-amount-input', 'amount', s, '0', 'placeholder', { right: true }) + '</div>' +
      '<div class="od-sheet-label">备注<span class="od-sheet-opt">（选填）</span></div>' + inp('od-sheet-input', 'note', s, '如：老客户，建议优惠', 'placeholder') +
      '<div class="btn-primary od-appt-btn " data-t="sheet-ok">提交建议</div></div>';
  }
  /* 收费确认：销售报价 */
  if (s.sheet === 'quote') {
    html += '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div><div class="row-between od-appt-head"><span class="od-appt-title">填写收费金额</span><span class="muted od-appt-cancel" data-t="sheet-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">' + o.name + ' · ' + o.no + '</div><div class="od-charge-quote">' + c.requester + '：' + c.reason + '</div>' +
      (c.returnNote ? '<div class="od-charge-return">' + c.returnNote + '</div>' : '') +
      '<div class="od-sheet-label">收费金额<span class="od-sheet-opt">（必填）</span></div><div class="od-sheet-input od-esc-addr"><span class="muted">¥</span>' + inp('flex1 od-charge-amount num-font', 'amount', s, '0', 'placeholder', { right: true }) + '</div>' +
      '<div class="od-sheet-label">报价说明<span class="od-sheet-opt">（选填）</span></div>' + inp('od-sheet-input', 'note', s, '如：配件 2,400 + 人工 800', 'placeholder') +
      '<div class="od-charge-two"><div class="od-charge-back" data-t="sheet-back">不收费</div><div class="od-charge-go " data-t="sheet-ok">提交销售总监审核</div></div></div>';
  }
  /* 收费确认：销售总监（岗位是销售主管的人）审核 */
  if (s.sheet === 'review') {
    html += '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div><div class="row-between od-appt-head"><span class="od-appt-title">审核收费</span><span class="muted od-appt-cancel" data-t="sheet-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">' + o.name + ' · ' + o.no + '</div>' +
      '<div class="od-charge-facts"><div class="od-charge-fact"><div class="od-charge-fact-label">收费金额</div><div class="od-charge-fact-value">' + c.amountText + '</div></div>' +
      '<div class="od-charge-fact"><div class="od-charge-fact-label">报价人</div><div class="od-charge-fact-value">' + c.salesName + '</div></div></div>' +
      '<div class="od-charge-note">' + (c.quoteNote ? '<div>说明：' + c.quoteNote + '</div>' : '') + '<div>原因：' + c.reason + '</div></div>' +
      '<div class="od-sheet-label">客户是否已付款<span class="od-sheet-opt">（必选）</span></div><div class="od-reasons">' +
      '<div class="chip od-reason ' + (s.paid === 'yes' ? 'active' : '') + '" data-t="paid-yes">已付款</div><div class="chip od-reason ' + (s.paid === 'no' ? 'active' : '') + '" data-t="paid-no">未付款，先服务</div></div>' +
      '<div class="od-sheet-label">审核意见<span class="od-sheet-opt">（选填；退回时必填）</span></div>' + inp('od-sheet-input', 'note', s, '如：同意按报价执行', 'placeholder') +
      '<div class="od-charge-two"><div class="od-charge-back" data-t="sheet-back">退回销售</div><div class="od-charge-go " data-t="sheet-ok">同意，转售后主管</div></div></div>';
  }
  html += '</div>';
  if (s.modal === 'del') html += OD.delModal();
  if (s.modal === 'ask') html += OD.ask(s, 'reason', o.ask[0], o.ask[1], o.ask[2]);
  if (s.modal === 'req') html += WX.modal(o.req[0], o.req[1], o.req[2], '取消', '#1D1D1F');
  if (s.modal === 'free') html += WX.modal('不收费', '确认这张单不收费？工程师会收到提醒并继续处理。', '不收费', '取消', '#1D1D1F');
  if (s.toast === 'loading') html += WX.toast('loading', '提交中');
  else if (s.toast) html += s.toast.charAt(0) === '!' ? WX.toast('none', s.toast.slice(1)) : WX.toast('ok', s.toast);
  return html;
}
/* ===== SHARED-END ===== */

/* ---------- 演示数据 ---------- */
var ME = { name: '陈静' };
var ADDR_A = '江苏省苏州市工业园区星湖街 218 号';
var SYMPTOM_A = '升温到 180℃ 左右就不再加热，面板报 E03';
/* 首页 / 工单页上的六张单（新的在前）。group 是首页那排页签的分组，status 是工单页的状态 */
var ORDERS = [
  { id: 'C', name: '无锡康瑞医药科技有限公司', share: '售后分享', shareLine: '周明 建单并分享给你 · 10 分钟前', created: false, status: 'Accepted', group: 'doing', price: ['未定价', 'is-un'],
    device: '控制柜 HTC-200', no: 'SH-20261208-005', nodes: [['gn', '周明认领', '今天 11:52'], ['b', '待预约', '', 1]] },
  { id: 'A', name: '苏州启衡生物科技有限公司', urgent: true, created: true, status: 'InProgress', group: 'doing', price: ['未定价', 'is-un'],
    device: '高压反应釜 HTR-500', no: 'SH-20261208-003', nodes: [['gn', '周明认领', '今天 09:17'], ['gn', '到场', '今天 10:35'], ['b', '处理中', '', 1]] },
  { id: 'B', name: '南京衡远检测中心', created: true, status: 'Pending', group: 'wait', price: ['未定价', 'is-un'],
    device: '平行反应器 HTP-6', no: 'SH-20261207-004', nodes: [['b', '发布，等人认领', '12-07 16:40', 1]] },
  { id: 'F', name: '上海辰曜新能源材料有限公司', created: true, status: 'Accepted', group: 'doing', price: ['未定价', 'is-un'],
    device: '高压反应釜 HTR-2000', no: 'SH-20261207-001', nodes: [['gn', '吴海涛认领', '12-07 09:30'], ['b', '待预约', '', 1]] },
  { id: 'D', name: '杭州沐禾新材料有限公司', created: true, status: 'Submitted', group: 'check', price: ['¥1,500', ''],
    device: '玻璃反应釜 HTG-20', no: 'SH-20261203-001', nodes: [['gn', '吴海涛认领', '12-04 10:00'], ['v', '提交完工，等验收', '12-07 17:30', 1]] },
  { id: 'E', name: '常州恒拓化工有限公司', created: true, status: 'Closed', group: 'closed', price: ['保内免费', 'is-free'],
    device: '高压反应釜 HTR-1000', no: 'SH-20261128-002', nodes: [['gn', '周明认领', '11-28 13:20'], ['gn', '到场', '11-29 09:10'], ['gn', '主管验收闭环', '12-02 10:15']] }
];
var NOTE_SHARE = { title: '工单分享给你', body: '周明把这张工单分享给你', time: '10 分钟前', customer: '无锡康瑞医药科技有限公司 · SH-20261208-005' };

/* 首页（pages/home + components/home-sales）
 * s.before = 还没建苏州启衡那张单、也还没收到分享的时候；s.note = 顶上的通知卡片（'closed' 收着 / 'open' 展开） */
GUIDE.screen('sal-home', function (s) {
  var items = ORDERS.filter(function (o) { return o.id !== s.gone && (!s.before || (o.id !== 'A' && o.id !== 'C')); });
  var n = function (g) { return items.filter(function (o) { return o.group === g; }).length; };
  return homeSales({
    user: ME, sub: '12月8日 周二 · 销售部门', total: items.length,
    recent: (s.before ? [] : ['苏州启衡生物科技有限公司']).concat(['南京衡远检测中心', '上海辰曜新能源材料有限公司', '杭州沐禾新材料有限公司']),
    todos: [{ name: '上海辰曜新能源材料有限公司', text: '吴海涛 判断需要收费，等你报价', btn: '报价' }],
    filters: [['all', '全部', items.length], ['wait', '待认领', n('wait')], ['doing', '进行中', n('doing')], ['check', '待验收', n('check')], ['closed', '已闭环', n('closed')]],
    items: items
  }, s) + salesBar('home', !!s.note || s.dot, s.note ? Object.assign({ open: s.note === 'open' }, NOTE_SHARE) : null);
});

/* 新建工单（pages/order-new）：销售没有「安装调试」页签，也没有「销售」一栏 */
GUIDE.screen('sal-new', function (s) {
  var opts = function (group, list, on, hint) {
    return '<div class="on-opts" style="grid-template-columns:repeat(' + list.length + ',minmax(0,1fr))">' + list.map(function (t, i) {
      return '<div class="on-o ' + (i === on ? 'on' : '') + '" data-t="opt-' + group + '-' + i + '"><span>' + t + '</span>' + (i === on ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>';
    }).join('') + '</div>' + (hint ? '<div class="on-hint">' + hint + '</div>' : '');
  };
  var g = function (label, body, right, id) {
    return '<div class="on-g"' + (id ? ' data-t="' + id + '"' : '') + '><div class="on-l "><div>' + label + (right === '*' ? '<span class="on-req">*</span>' : '') + '</div>' + (right && right !== '*' ? '<span class="on-l-r">' + right + '</span>' : '') + '</div>' + body + '</div>';
  };
  var sec = function (t, id) { return '<div class="on-sec"' + (id ? ' data-t="' + id + '"' : '') + '><div class="on-bar"></div>' + (id === 'sec-media' ? '<span class="">' + t + '</span>' : t) + '</div>'; };
  var dev = function (no, f) {
    return '<div class="on-dev"><div class="on-dev-h"><span>设备 ' + no + '</span><div class="on-dev-del">删除</div></div>' +
      '<div class="on-dev-r"><span class="on-dev-l">设备名称</span>' + f[0] + '</div><div class="on-dev-r"><span class="on-dev-l">设备编号</span>' + f[1] + '</div><div class="on-dev-r"><span class="on-dev-l">设备型号</span>' + f[2] + '</div></div>';
  };
  var fixed = function (v, num) { return '<div class="on-dev-i ' + (num ? 'num-font' : '') + '" style="display:flex;align-items:center"><span>' + v + '</span></div>'; };
  var a = s.addr, sat = s.sat;
  // 底部那行「还差：…」（和页面里 calcHint 的规则一样）
  var miss = [];
  if (!s.customerName) miss.push('客户单位');
  if (!s.contactName) miss.push('联系人');
  if (!s.contactPhone) miss.push('联系电话');
  if (!a) miss.push('客户地址');
  if (!s.projectNo) miss.push('项目编号');
  if (sat !== true && sat !== false) miss.push('是否已完成 SAT');
  if (!s.faultDate || !s.period) miss.push('发生时间');
  if (!s.symptom) miss.push('故障现象');
  if (!s.customerTried) miss.push('客户已尝试的操作');
  if (!s.siteEnvironment) miss.push('现场环境条件');
  var hint = miss.length ? '还差：' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' 等 ' + miss.length + ' 项' : '') : '';
  var grid = function (type, items) {
    return '<div class="media-grid">' + items + '<div class="media-add" data-t="add-' + type + '">' + ico('camera', '#1D1D1F', 22) + '<span>添加</span></div></div>';
  };
  // 用户拍的照片：用灰色块代替
  var photo = s.media ? '<div class="media-item" data-t="media-0"><div class="media-img" style="background:#C9CCD3;display:flex;align-items:center;justify-content:center;font-size:11px;color:#5E5E63">设备照片</div>' +
    (s.lock ? '<div class="media-lock">' + ico('lock', '#FFFFFF', 11) + '</div>' : '') +
    '<div class="media-ok">' + ico('check', '#FFFFFF', 11) + '</div><div class="media-del">' + ico('close', '#FFFFFF', 10) + '</div></div>' : '';

  return '<div class="pg-order-new">' + navBar('新建工单', true) + '<div class="on-page">' +
    '<div class="on-intro">按售后 SOP 的记录要素填写，带 <span class="on-req">*</span> 为必填。提交后发布到工单大厅。</div>' +
    sec('类型') +
    g('工单来源', opts('source', ['销售转报', '客户直联', '现场巡检', '退货物流'], 0), '*') +
    g('问题类型', opts('problem', ['设备故障', '客诉投诉', '退回返修', '咨询指导'], 0), '*') +
    g('紧急程度', opts('urgency', ['紧急', '一般', '咨询'], s.urgent ? 0 : 1), '*', 'g-urgency') +
    g('维修类型', opts('service', ['现场', '远程', '返厂'], 0, '只有现场工单需要拍照打卡'), '*') +
    sec('客户', 'sec-customer') +
    g('客户单位', inp('on-i ', 'customerName', s, '客户全称', 'on-ph'), '*') +
    g('联系人', inp('on-i ', 'contactName', s, '报修人姓名', 'on-ph'), '*') +
    g('联系电话', inp('on-i  num-font', 'contactPhone', s, '手机或座机', 'on-ph'), '*') +
    g('客户地址', '<div class="on-addr " data-t="addr">' + ico('location', '#5B77F0', 20) + '<div class="flex1">' +
      (a ? (a.name ? '<div class="on-addr-t">' + a.name + '</div>' : '') + '<div class="' + (a.name ? 'on-addr-s' : 'on-addr-t') + '">' + a.address + '</div><div class="on-addr-tag ">' + ico('check', '#1F7A44', 11) + '已在地图上选点</div>'
        : '<span class="on-ph">在地图上选点</span>') + '</div>' + ico('right', '#8A8A8E', 16) + '</div>', '*') +
    sec('设备资料', 'sec-device') +
    g('项目编号', inp('on-i ', 'projectNo', s, '必填', 'on-ph'), '*') +
    '<div class="on-g"><div class="on-l"><div>设备</div><span class="on-l-r">选填，可以加多台</span></div>' +
    dev(1, [inp('on-dev-i', 'devName', s, '如 高压反应釜', 'on-ph'), inp('on-dev-i num-font', 'devSn', s, '铭牌上的序列号', 'on-ph'), inp('on-dev-i', 'devModel', s, '如 HTR-500', 'on-ph')]) +
    (s.dev2 ? dev(2, [fixed('控制柜'), fixed('HTC200-24031802', 1), fixed('HTC-200')]) : '') +
    '<div class="on-dev-add">' + ico('plus', '#3D56C4', 16) + '添加设备</div><div class="on-hint">一个项目多台设备同时维修时，逐台添加；整行不填的会被忽略。</div></div>' +
    g('是否已完成 SAT', '<div class="on-opts" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
      '<div class="on-o ' + (sat === true ? 'on' : '') + '" data-t="sat-1"><span>已完成</span>' + (sat === true ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>' +
      '<div class="on-o ' + (sat === false ? 'on' : '') + '" data-t="sat-0"><span>未完成</span>' + (sat === false ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div></div>', '*') +
    g(sat === true ? 'SAT 完成时间' : sat === false ? '发货时间' : 'SAT 完成时间 / 发货时间',
      '<div class="on-box"><div class="flex1"><div class="on-box-v num-font ' + (s.satDate ? '' : 'on-ph') + '">' + (s.satDate || '选择日期') + '</div></div>' + (s.satDate ? '<div class="on-link">清除</div>' : ico('down', '#8A8A8E', 16)) + '</div>', '选填') +
    sec('故障', 'sec-fault') +
    g('发生时间', '<div class="on-two"><div class="flex1"><div class="on-box " data-t="fault-date"><div class="on-box-v flex1 ' + (s.faultDate ? '' : 'on-ph') + '">' + (s.faultDate || '选择日期') + '</div>' + ico('down', '#8A8A8E', 16) + '</div></div>' +
      '<div class="flex1"><div class="on-box " data-t="fault-period"><div class="on-box-v flex1 ' + (s.period ? '' : 'on-ph') + '">' + (s.period || '时段') + '</div>' + ico('down', '#8A8A8E', 16) + '</div></div></div>', '*') +
    g('故障现象 / 报错<span class="on-req">*</span>', inp('on-ta ', 'symptom', s, '如：升温到 180℃ 左右就不再加热，面板报 E03', 'on-ph', { area: true }), '按客户原话记录') +
    g('客户已尝试的操作', inp('on-i ', 'customerTried', s, '如：断电重启、检查电源线', 'on-ph'), '*') +
    g('现场环境条件', inp('on-i ', 'siteEnvironment', s, '如：通风橱内，220V 单相电', 'on-ph'), '*') +
    g('客户诉求与限制', inp('on-i ', 'customerRequest', s, '如：需提前一天预约入场', 'on-ph'), '选填') +
    sec('附件', 'sec-media') +
    '<div class="on-hint on-hint-top">照片、视频、文件都可以，选填，合计最多 50 个。</div>' +
    '<div class="media-sub">SAT 验收单（签字版）</div>' + grid('Sat', '') +
    '<div class="media-sub">设备照片、沟通记录及其他附件</div>' + grid('Other', photo) +
    '<div class="on-hint media-hint" data-t="media-hint">文件需从微信聊天中选择：先把文件发到「文件传输助手」，再点「+」选「从微信聊天选择文件」。支持 Word / Excel / PPT / PDF / TXT / CSV，单个不超过 100MB；照片按原图上传。<span>长按附件可设为「仅销售和主管可见」（工程师看不到）。</span></div>' +
    '<div class="on-space"></div></div>' +
    '<div class="on-foot">' + (hint ? '<div class="on-foot-hint">' + hint + '</div>' : '') +
    '<div class="on-btn ' + (!hint && !s.submitting ? '' : 'off') + '" data-t="submit">' + (s.submitting ? '提交中…' : '提交到工单大厅') + '</div></div></div>' +
    (s.as === 'pick' ? WX.actionSheet(['拍照或从相册选择', '从微信聊天选择文件']) : s.as === 'lock' ? WX.actionSheet(['设为仅销售和主管可见']) : '') +
    (s.toast === 'loading' ? WX.toast('loading', '提交中') : s.toast === 'done' ? WX.toast('none', '已发布到工单大厅') : '');
});

/* 工单页（pages/orders，销售看到的样子）。s = { status, mine, filterOpen }；status 不写就是刚进来时的「待认领」 */
GUIDE.screen('sal-orders', function (s) {
  var status = s.status === undefined ? 'Pending' : s.status, mine = s.mine || '';
  var count = function (k) { return ORDERS.filter(function (o) { return !k || o.status === k; }).length; };
  var tabs = [['Pending', '待认领'], ['Accepted', '待启动'], ['InProgress', '处理中'], ['OnHold', '暂停'], ['Submitted', '待验收'], ['Closed', '已闭环'], ['', '全部']];
  var label = tabs.filter(function (t) { return t[0] === status; })[0][1];
  var list = ORDERS.filter(function (o) { return (!status || o.status === status) && (!mine || (mine === 'created' ? o.created : !o.created)); });
  var html = '<div class="pg-orders">' + navBar('', false) + '<div class="page tabbar-space page-all">' +
    '<div class="oa-sticky" style="top:88px"><div class="oa-top"><div class="oa-title-w"><span class="oa-title">工单</span><span class="oa-total">' + label + ' ' + list.length + ' 张</span></div>' +
    '<div class="oa-ib ">' + ico('search', '#1D1D1F', 17) + '</div><div class="oa-ib " data-t="filter-btn">' + ico('sliders', '#1D1D1F', 17) + '</div></div>' +
    '<div class="oa-head"><div class="oa-kind"><div class="oa-kind-i is-on" data-t="kind-Repair">维修工单<span class="oa-kind-n">' + ORDERS.length + '</span></div><div class="oa-kind-i " data-t="kind-Install">安装调试<span class="oa-kind-n">0</span></div></div>' +
    '<div class="oa-st-s"><div class="oa-st">' + tabs.map(function (t) {
      var n = count(t[0]);
      return '<div class="oa-st-i ' + (status === t[0] ? 'is-on' : '') + '" data-t="st-' + (t[0] || 'all') + '"><span>' + t[1] + '</span>' + (n > 0 ? '<span class="oa-st-n">' + n + '</span>' : '') + '</div>';
    }).join('') + '<div class="oa-st-end"></div></div></div>' +
    '<div class="oa-mine">' + [['', '全部'], ['created', '我建的'], ['shared', '分享给我的']].map(function (m) {
      return '<div class="oa-mine-i ' + (mine === m[0] ? 'is-on' : '') + '" data-t="mine-' + (m[0] || 'all') + '">' + m[1] + '</div>';
    }).join('') + '</div></div></div>';
  if (!list.length) {
    html += '<div class="oa-blank"><div class="cp-empty"><div class="empty "><div class="empty-text">该状态下暂无工单</div><div class="empty-slot"></div></div></div></div>';
  } else {
    html += '<div class="oa-list">' + list.map(function (o) {
      return '<div class="oa-c" data-t="card-' + o.id + '"><div class="oa-h"><span class="oa-name ellipsis">' + o.name + '</span>' + (o.urgent ? '<span class="oa-ug">紧急</span>' : '') +
        (o.share ? '<span class="oa-tag is-blue" data-t="share-tag">' + o.share + '</span>' : '') + '<span class="oa-price ' + o.price[1] + '">' + o.price[0] + '</span></div>' +
        '<div class="oa-rows">' + dotRows('oa', [['k', o.device + ' · ' + o.no]].concat(o.nodes)) + '</div>' +
        (o.shareLine ? '<div class="oa-f is-share" data-t="share-line">' + ico('share-forward', '#3D56C4', 14) + '<span class="flex1 ellipsis">' + o.shareLine + '</span></div>' : '') + '</div>';
    }).join('') + '<div class="oa-more">没有更多了</div></div>';
  }
  if (s.filterOpen) {
    html += '<div class="mask"></div><div class="sheet"><div class="sheet-handle"></div><div class="oa-fh"><span class="oa-ft">筛选条件</span><div class="oa-reset">重置</div></div>' +
      '<div class="oa-fl">维修方式</div><div class="oa-opts" style="grid-template-columns:repeat(4,minmax(0,1fr))">' + ['全部', '现场', '远程', '返厂'].map(function (t, i) {
        return '<div class="oa-o ' + (i === 0 ? 'is-on' : '') + '"><span>' + t + '</span>' + (i === 0 ? '<div class="oa-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>';
      }).join('') + '</div><div class="oa-fl">快捷条件</div><div class="oa-opts" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="oa-o "><span>仅看未定价</span></div></div>' +
      '<div class="oa-apply" data-t="filter-apply">确认</div></div>';
  }
  return html + '</div></div>' + salesBar('orders', s.dot);
});

/* ---------- 工单详情里用到的几张单 ---------- */
var LOG_A = [
  { day: '12月8日 周二', hm: '09:05', title: '建单 · 紧急', meta: '陈静 · 销售转报', st: 'Pending' },
  { hm: '09:17', title: '认领', meta: '周明', st: 'Accepted' },
  { hm: '10:35', title: '到场打卡', meta: '周明 · 距客户 86 m · 在范围内 · 查看照片', st: 'InProgress' }
];
var INFO_A = {
  symptom: SYMPTOM_A, rows: [['发生时间', '12月8日 上午'], ['客户已尝试', '断电重启，检查过电源线'], ['现场环境', '通风橱内，220V 单相电']],
  contact: '沈一鸣', phone: '138 0000 1234', projectNo: 'HT-2024-0318',
  dev: [['名称', '高压反应釜'], ['编号', 'HTR500-24031801'], ['型号', 'HTR-500']], sat: '已完成', satLabel: 'SAT 完成时间', satDate: '',
  people: [['周明', '1:25', 1]],
  order: [['工单来源', '销售转报'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '紧急'], ['建单时间', '今天 09:05 · 陈静']]
};
/* 建单时编号最后两位写反了：01 → 10 */
var DEV_LINE = '设备 1 编号 「HTR500-24031801」 → 「HTR500-24031810」', DEV_WHY = '编号抄错了，以铭牌为准', DEL_WHY = '重复建单，和前一张是同一个问题';
var INFO_A2 = Object.assign({}, INFO_A, { dev: [['名称', '高压反应釜'], ['编号', 'HTR500-24031810'], ['型号', 'HTR-500']] });
var DV_A = { dvProject: 'HT-2024-0318', dvName: '高压反应釜', dvModel: 'HTR-500', dvSn: 'HTR500-24031801' };
/* v = new 待认领 / suggested / priced / dev 修改设备资料 / del 删除；x = 这件事走到哪：fixed 改好了 / wait 等审批 / no 被驳回 */
function orderA(v, x) {
  var o = { no: 'SH-20261208-003', name: '苏州启衡生物科技有限公司', urgent: true, onsite: true, device: '高压反应釜 HTR-500', addr: ADDR_A, canAdd: true,
    creator: ['销售', '陈静'], price: ['未定价', 'muted-3 unpriced', '提建议'], info: INFO_A };
  if (v === 'new') {
    // 刚提交：还在工单大厅里等人认领
    return Object.assign(o, { status: 'Pending', logs: LOG_A.slice(0, 1).concat(x === 'fixed' ? [{ hm: '09:12', title: '修改设备资料：' + DEV_LINE, meta: '陈静' }] : []),
      info: Object.assign({}, x === 'fixed' ? INFO_A2 : INFO_A, { people: [] }), edit: 'direct', del: 'direct', dv: DV_A });
  }
  Object.assign(o, { status: 'InProgress', who: '周明 · 12月8日 09:17 认领', firstArrive: '12月8日 10:35', hours: '1:25', onSite: true, logs: LOG_A.slice() });
  o.edit = 'request'; o.del = 'request'; o.dv = DV_A;
  o.ask = ['申请删除工单', '删除原因（必填），主管同意后删除', '提交'];
  if (v === 'dev' && x) {
    o.logs.push({ hm: '12:05', title: '申请修改设备资料：' + DEV_LINE + '（' + DEV_WHY + '）', meta: '陈静' });
    if (x === 'wait') {
      o.edit = 'wait';
      o.notices = OD.notice({ icon: 'edit', title: '设备资料修改申请', time: '今天 12:05', text: '陈静：修改设备资料：' + DEV_WHY, lines: [DEV_LINE], act: 'wait', wait: '等待主管审批' });
    } else {
      o.info = INFO_A2;
      o.logs.push({ hm: '12:20', title: '同意修改设备资料：' + DEV_LINE, meta: '何立新' });
    }
  }
  if (v === 'del') {
    // 工程师已经离场：还有人在现场计时的单不能删
    o.onSite = false; o.hours = '1:35';
    o.info = Object.assign({}, INFO_A, { people: [['周明', '1:35']] });
    o.logs.push({ hm: '12:10', title: '离场打卡', meta: '周明 · 当天现场 1:35 · 距客户 90 m · 在范围内 · 查看照片' });
    if (x) o.logs.push({ hm: '12:30', title: '申请删除工单（' + DEL_WHY + '）', meta: '陈静' });
    if (x === 'wait') {
      o.del = 'wait';
      o.notices = OD.notice({ icon: 'warning', title: '删除工单申请', time: '今天 12:30', text: '陈静：删除工单：' + DEL_WHY, act: 'wait', wait: '等待销售主管审批' });
    } else if (x === 'no') {
      o.notices = OD.rejected('删除工单申请已被许文博驳回：客户说还要修，先留着（删除工单：' + DEL_WHY + '）');
      o.logs.push({ hm: '12:50', title: '驳回删除工单申请（客户说还要修，先留着）', meta: '许文博' });
    }
  }
  if (v === 'suggested' || v === 'priced') {
    o.suggest = ['我方建议 ¥2,800 · 老客户，建议优惠', v === 'suggested' ? '待主管确认' : ''];
    o.logs.push({ hm: '12:02', title: '建议价格 ¥2,800（老客户，建议优惠）', meta: '陈静' });
  }
  if (v === 'priced') {
    o.price = ['¥2,800', '', '提建议'];
    o.logs.push({ hm: '13:40', title: '定价 ¥2,800', meta: '何立新' });
  }
  return o;
}
/* 还没人认领的单：可以直接删 */
function orderB() {
  return { no: 'SH-20261207-004', name: '南京衡远检测中心', onsite: true, device: '平行反应器 HTP-6', addr: '江苏省南京市江北新区星火路 20 号', canAdd: true, status: 'Pending',
    creator: ['销售', '陈静'], price: ['未定价', 'muted-3 unpriced', '提建议'], edit: 'direct', del: 'direct',
    logs: [{ day: '12月7日 周一', hm: '16:40', title: '建单', meta: '陈静 · 销售转报', st: 'Pending' }] };
}
function orderC() {
  return { no: 'SH-20261208-005', name: '无锡康瑞医药科技有限公司', onsite: false, device: '控制柜 HTC-200', status: 'Accepted', who: '周明 · 12月8日 11:52 认领',
    banner: ['售后分享给你的工单', '周明 10 分钟前分享 · 你可以看详情和进度'],
    creator: ['建单人', '周明'], sales: ['陈静', '售后分享'], price: ['未定价', 'muted-3 unpriced', '提建议'],
    logs: [
      { day: '12月8日 周二', hm: '11:50', title: '建单', meta: '周明 · 客户直联', st: 'Pending' },
      { hm: '11:50', title: '把工单分享给销售 陈静', meta: '周明' },
      { hm: '11:52', title: '认领', meta: '周明', st: 'Accepted' }
    ] };
}
var REASON_F = '设备已过保，需更换加热管和温控模块';
function orderF(v) {
  var o = { no: 'SH-20261207-001', name: '上海辰曜新能源材料有限公司', onsite: true, device: '高压反应釜 HTR-2000', addr: '上海市闵行区紫星路 588 号', canAdd: true,
    status: 'Accepted', who: '吴海涛 · 12月7日 09:30 认领', creator: ['销售', '陈静'], price: ['未定价', 'muted-3 unpriced', '提建议'], del: 'request',
    logs: [
      { day: '12月7日 周一', hm: '08:50', title: '建单', meta: '陈静 · 销售转报', st: 'Pending' },
      { hm: '09:30', title: '认领', meta: '吴海涛', st: 'Accepted' },
      { day: '12月8日 周二', hm: '09:40', title: '判断需要收费，交给 陈静 报价（' + REASON_F + '）', meta: '吴海涛' }
    ] };
  var s1 = ['done', '工程师发起收费', '吴海涛 · 今天 09:40 · ' + REASON_F];
  var c = { requester: '吴海涛', reason: REASON_F, amountText: '¥3,200', salesName: '陈静', quoteNote: '', facts: [] };
  if (v === 'quote') {
    Object.assign(c, { pill: '等销售报价', tone: 'amber', action: '去报价', facts: [['报价人', '陈静']],
      steps: [s1, ['cur', '销售报价', '等待 陈静 处理'], ['', '销售总监审核', ''], ['', '售后主管确认', '']] });
  } else {
    c.quoteNote = '配件 2,400 + 人工 800';
    o.logs.push({ hm: '12:10', title: '已报价，提交销售总监审核', meta: '陈静' }, { hm: '12:10', title: '报价 ¥3,200（配件 2,400 + 人工 800）', meta: '陈静' });
    var s2 = ['done', '销售报价', '陈静 · 今天 12:10 · 已报价'];
    if (v === 'review') {
      Object.assign(c, { pill: '等销售总监审核', tone: 'amber', facts: [['收费金额', '¥3,200'], ['报价人', '陈静']],
        steps: [s1, s2, ['cur', '销售总监审核', '等待 销售总监 处理'], ['', '售后主管确认', '']] });
    } else {
      var s3 = ['done', '销售总监审核', '许文博 · 今天 13:05 · 同意 · 未付款，先服务'];
      c.directorNote = '同意按报价执行';
      c.facts = [['收费金额', '¥3,200'], ['付款情况', '未付款，先服务'], ['报价人', '陈静']];
      o.logs.push({ hm: '13:05', title: '审核通过（未付款，先服务），转售后主管确认', meta: '许文博' });
      if (v === 'confirm') {
        Object.assign(c, { pill: '等售后主管确认', tone: 'amber', steps: [s1, s2, s3, ['cur', '售后主管确认', '等待 售后主管 处理']] });
      } else {
        Object.assign(c, { pill: '已确认收费', tone: 'green', steps: [s1, s2, s3, ['done', '售后主管确认', '何立新 · 今天 14:30 · 已确认']] });
        o.price = ['¥3,200', '', '提建议'];
        o.logs.push({ hm: '14:30', title: '确认收费，工单回到 吴海涛 继续处理', meta: '何立新' }, { hm: '14:30', title: '按收费确认定价 ¥3,200', meta: '何立新' });
      }
    }
  }
  o.charge = c;
  return o;
}
/* 工单详情（pages/order-detail）。s.o = 哪张单：A-new / A / A-suggested / A-priced / C / F-quote / F-review / F-confirm / F-done */
GUIDE.screen('sal-detail', function (s) {
  var k = (s.o || 'A').split('-');
  return odPage(k[0] === 'C' ? orderC() : k[0] === 'F' ? orderF(k[1]) : k[0] === 'B' ? orderB() : orderA(k[1], k[2]), s);
});

/* 我的（pages/me） */
GUIDE.screen('sal-me', function (s) {
  return mePage({ name: '陈静', roleName: '销售', subline: '销售部门 · 138****0021', stat: '5 张', unread: s.read ? 0 : 1 }) + salesBar('me', !s.read);
});

/* 通知（pages/inbox，从「我的 → 通知」进来） */
GUIDE.screen('sal-inbox', function () {
  var row = function (icon, bg, fg, title, content, sub, time, unread) {
    return '<div class="ibc" data-t="' + (unread ? 'ib-new' : 'ib-old') + '"><div class="ibc-sq" style="background:' + bg + '">' + ico(icon, fg, 22) + '</div><div class="ibc-g"><div class="ibc-a">' + title + '</div><div class="ibc-c">' + content + '</div>' +
      '<div class="ibc-m"><div class="ibc-mi ibc-mi-grow">' + ico('orders', '#8A8A8E', 14) + '<span class="ellipsis">' + sub + '</span></div><div class="ibc-mi">' + ico('clock', '#8A8A8E', 14) + time + '</div></div></div>' +
      (unread ? '<div class="ibc-new"></div>' : '') + '</div>';
  };
  return '<div class="pg-inbox">' + navBar('通知', true) + '<div class="page ib"><div class="ib-pin" style="top:88px"><div class="ib-head"><span class="ib-t">最近的通知</span><span class="ib-n">1 条没看</span><div class="ib-set">提醒设置</div></div></div>' +
    row('bell', '#EEF1FE', '#3D56C4', NOTE_SHARE.title, NOTE_SHARE.body, NOTE_SHARE.customer, NOTE_SHARE.time, true) +
    row('money', '#EAF6EE', '#27774A', '有收费待你报价', '吴海涛判断需要收费：' + REASON_F, '上海辰曜新能源材料有限公司 · SH-20261207-001', '2 小时前', false) +
    '<div class="ib-tip">只显示最近 50 条。</div></div></div>';
});

/* ---------- 客户 ---------- */
var CUSTOMERS = [
  { id: 'qh', name: '苏州启衡生物科技有限公司', sub: '沈一鸣 · 设备 2 台 · 报修 3 次', tag: '1 张进行中' },
  { id: 'cy', name: '上海辰曜新能源材料有限公司', sub: '贺云 · 设备 1 台 · 报修 1 次', tag: '等你报价' },
  { id: 'hy', name: '南京衡远检测中心', sub: '唐敏 · 设备 1 台 · 报修 2 次', tag: '1 张进行中' },
  { id: 'mh', name: '杭州沐禾新材料有限公司', sub: '邵阳 · 设备 1 台 · 报修 1 次', tag: '1 张进行中' },
  { id: 'ht', name: '常州恒拓化工有限公司', sub: '戴军 · 设备 1 台 · 报修 1 次', tag: '' }
];
/* 客户页（pages/extra，销售看到的是「客户」）。s.kw = 搜索框里的字 */
GUIDE.screen('sal-customers', function (s) {
  var kw = s.kw || '';
  var list = CUSTOMERS.filter(function (c) { return !kw || (c.name + c.sub).indexOf(kw) >= 0; });
  return '<div class="pg-extra">' + navBar('', false) + '<div class="page tabbar-space"><div class="ex-pin" style="top:88px"><div class="ex-top"><div class="flex1"><div class="ex-title">客户</div><div class="ex-sub">我的客户 · ' + CUSTOMERS.length + ' 家</div></div>' +
    '<div class="ex-new" data-t="cu-new"><img class="ex-new-ic" alt="" src="' + ASSET['ui/new-order.svg'] + '">新建客户</div></div>' +
    '<div class="ex-pin-b"><div class="ex-search-w"><div class="ex-search">' + ico('search', '#8A8A8E', 18) + inp('ex-search-i', 'kw', s, '搜客户名、联系人、项目编号', 'ex-ph') +
    (kw ? '<div class="ex-search-x" data-t="kw-clear">' + ico('close', '#8A8A8E', 16) + '</div>' : '') + '</div></div></div></div>' +
    '<div class="ex-sheet">' + (list.length ? '<div class="ex-list">' + list.map(function (c) {
      return '<div class="cu-row" data-t="cu-' + c.id + '"><div class="cu-tile">' + c.name.charAt(0) + '</div><div class="flex1"><div class="cu-name ellipsis">' + c.name + '</div><div class="cu-sub ellipsis">' + c.sub + '</div></div>' +
        (c.tag ? '<span class="cu-tag ">' + c.tag + '</span>' : '') + ico('right', '#B4B4B9', 16) + '</div>';
    }).join('') + '</div>' : '<div class="ex-blank"><div class="cp-empty"><div class="empty "><div class="empty-text">没有找到这个客户</div><div class="empty-slot"></div></div></div></div>') +
    '</div></div></div>' + salesBar('extra');
});

/* 客户详情（pages/customer）。s.id = 'qh' 苏州启衡（默认）/ 'new' 刚新建的那家；s.noted = 备注已经改过 */
GUIDE.screen('sal-customer', function (s) {
  var c = s.id === 'new'
    ? { name: '嘉兴博远新材料有限公司', proj: 'HT-2026-1105', n: 0, charge: '¥0', contact: '钱蓉 · 13800005678', devices: [['平行反应器 HTP-6', 'HTP6-26110501']], orders: [] }
    : { name: '苏州启衡生物科技有限公司', proj: 'HT-2024-0318', n: 3, charge: '¥4,600', contact: '沈一鸣 · 13800001234', addr: ADDR_A, sat: '已完成 · 2024-06-18', note: s.noted ? '进厂要提前一天预约，到了找门卫登记' : '',
      devices: [['高压反应釜 HTR-500', 'HTR500-24031801'], ['控制柜 HTC-200', 'HTC200-24031802']],
      orders: [
        { title: 'SH-20261208-003 · 高压反应釜 HTR-500', price: ['未定价', 'is-un'], nodes: [['gn', '周明认领', '今天 09:17'], ['gn', '到场', '今天 10:35'], ['b', '处理中', '', 1]] },
        { title: 'SH-20260915-002 · 控制柜 HTC-200', price: ['¥4,600', ''], nodes: [['gn', '周明认领', '09-15 10:20'], ['gn', '到场', '09-16 09:05'], ['gn', '主管验收闭环', '09-18 16:30']] },
        { title: 'SH-20260402-001 · 高压反应釜 HTR-500', price: ['保内免费', 'is-free'], nodes: [['gn', '吴海涛认领', '04-02 14:00'], ['gn', '主管验收闭环', '04-03 11:10']] }
      ] };
  var row = function (l, v, icon) { return '<div class="cd-in"><span class="cd-in-l">' + l + '</span><span class="cd-in-v">' + v + '</span>' + (icon ? ico(icon, '#5B77F0', 15) : '') + '</div>'; };
  return '<div class="pg-customer">' + navBar('客户', true) + '<div class="page cd-page"><div class="cd"><div class="cd-sec cd-first">' +
    '<div class="cd-h"><div class="cd-tile">' + c.name.charAt(0) + '</div><div class="flex1"><div class="cd-name">' + c.name + '</div><div class="cd-proj"><span>项目 ' + c.proj + '</span></div></div><div class="cd-edit" data-t="cd-edit">编辑</div></div>' +
    '<div class="cd-k"><div class="cd-kc"><div class="cd-kv">' + c.n + '</div><div class="cd-kl">报修次数</div></div><div class="cd-kc cd-kb"><div class="cd-kv">' + c.devices.length + '</div><div class="cd-kl">设备台数</div></div>' +
    '<div class="cd-kc cd-kb"><div class="cd-kv">' + c.charge + '</div><div class="cd-kl">累计收费</div></div></div>' +
    '<div class="cd-info">' + row('联系人', c.contact, 'phone') + (c.addr ? row('地址', c.addr, 'location') : '') + (c.sat ? row('SAT', c.sat) : '') + (c.note ? '<div data-t="cd-note">' + row('备注', c.note) + '</div>' : '') + '</div>' +
    '<div class="cd-btn" data-t="cd-new-order"><img class="cd-btn-ic" alt="" src="' + ASSET['ui/new-order.svg'] + '">给这个客户新建工单</div></div>' +
    '<div class="cd-sec" data-t="cd-devices"><div class="cd-t">设备<span class="cd-t-n">' + c.devices.length + '</span></div>' + c.devices.map(function (d) {
      return '<div class="cd-dv"><div class="cd-dv-t">' + ico('orders', '#1D1D1F', 17) + '</div><div class="flex1"><div class="cd-dv-n">' + d[0] + '</div><div class="cd-dv-s">' + d[1] + '</div></div></div>';
    }).join('') + '</div>' +
    '<div class="cd-sec cd-sec-last" data-t="cd-orders"><div class="cd-t">报修记录<span class="cd-t-n">' + c.orders.length + '</span></div>' + (c.orders.length ? '' : '<div class="cd-none">还没有给这个客户提过工单</div>') + '</div>' +
    c.orders.map(function (o, i) {
      return '<div class="cd-o" data-t="cd-o-' + i + '"><div class="cd-o-h"><span class="cd-o-n ellipsis">' + o.title + '</span><span class="cd-o-p ' + o.price[1] + '">' + o.price[0] + '</span></div><div class="cd-rows">' + dotRows('cd', o.nodes) + '</div></div>';
    }).join('') + '<div class="cd-space"></div></div></div></div>';
});

/* 新建 / 编辑客户（pages/customer-edit）。s.edit = 编辑苏州启衡（有工单，名称不能改）；其余是表单里填的字 */
GUIDE.screen('sal-customer-edit', function (s) {
  var g = function (label, body, right, key) {
    return '<div class="ce-g"' + (key ? ' data-t="g-' + key + '"' : '') + '><div class="ce-l "><div>' + label + (right === '*' ? '<span class="ce-req">*</span>' : '') + '</div>' + (right && right !== '*' ? '<span class="ce-l-r">' + right + '</span>' : '') + '</div>' + body + '</div>';
  };
  var dev = function (no, f) {
    return '<div class="ce-dev"><div class="ce-dev-h"><span>设备 ' + no + '</span><div class="ce-dev-del">删除</div></div>' +
      '<div class="ce-dev-r"><span class="ce-dev-l">设备名称</span>' + f[0] + '</div><div class="ce-dev-r"><span class="ce-dev-l">设备编号</span>' + f[1] + '</div><div class="ce-dev-r"><span class="ce-dev-l">设备型号</span>' + f[2] + '</div></div>';
  };
  var fixed = function (v, num) { return '<div class="ce-dev-i ' + (num ? 'num-font' : '') + '" style="display:flex;align-items:center"><span>' + v + '</span></div>'; };
  var sat = s.sat, miss = [];
  if (!s.name) miss.push('客户单位');
  if (!s.contactName) miss.push('联系人');
  if (!s.contactPhone) miss.push('联系电话');
  if (!s.projectNo) miss.push('项目编号');
  var hint = miss.length ? '还差：' + miss.join('、') : '';
  return '<div class="pg-customer-edit">' + navBar(s.edit ? '编辑客户' : '新建客户', true) + '<div class="ce-page">' +
    '<div class="ce-sec ce-sec-first"><div class="ce-bar"></div>基本资料</div>' +
    g('客户单位', inp('ce-i  ' + (s.edit ? 'is-lock' : ''), 'name', s, '客户全称', 'ce-ph') + (s.edit ? '<div class="ce-hint">这个客户已经有工单，客户单位名称不能改。</div>' : ''), '*') +
    g('联系人', inp('ce-i ', 'contactName', s, '姓名', 'ce-ph'), '*') +
    g('联系电话', inp('ce-i num-font ', 'contactPhone', s, '手机或座机', 'ce-ph'), '*') +
    g('客户地址', '<div class="ce-addr">' + ico('location', '#5B77F0', 20) + '<div class="flex1">' + (s.address ? '<div class="ce-addr-t">' + s.address + '</div>' : '<span class="ce-ph">在地图上选点</span>') + '</div>' +
      (s.address ? '<div class="ce-link">清除</div>' : ico('right', '#8A8A8E', 16)) + '</div>', '选填，在地图上选点') +
    g('备注', inp('ce-ta', 'note', s, '如：进厂要提前一天预约', 'ce-ph', { area: true }), '选填', 'note') +
    '<div class="ce-sec" data-t="sec-proj"><div class="ce-bar"></div>项目和设备</div>' +
    g('项目编号', inp('ce-i ', 'projectNo', s, '必填', 'ce-ph'), '*') +
    '<div class="ce-g"><div class="ce-l"><div>设备</div><span class="ce-l-r">选填，可以加多台</span></div>' +
    dev(1, [inp('ce-dev-i', 'devName', s, '如 高压反应釜', 'ce-ph'), inp('ce-dev-i num-font', 'devSn', s, '铭牌上的序列号', 'ce-ph'), inp('ce-dev-i', 'devModel', s, '如 HTR-500', 'ce-ph')]) +
    (s.edit ? dev(2, [fixed('控制柜'), fixed('HTC200-24031802', 1), fixed('HTC-200')]) : '') +
    '<div class="ce-dev-add">' + ico('plus', '#3D56C4', 16) + '添加设备</div></div>' +
    g('是否已完成 SAT', '<div class="ce-opts"><div class="ce-o ' + (sat === true ? 'is-on' : '') + '"><span>已完成</span>' + (sat === true ? '<div class="ce-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>' +
      '<div class="ce-o ' + (sat === false ? 'is-on' : '') + '"><span>未完成</span></div></div>', '选填，再点一下取消') +
    (sat === true ? g('SAT 完成时间', '<div class="ce-box"><div class="flex1"><div class="ce-box-v num-font ' + (s.satDate ? '' : 'ce-ph') + '">' + (s.satDate || '选择日期') + '</div></div>' + (s.satDate ? '<div class="ce-link">清除</div>' : ico('down', '#8A8A8E', 16)) + '</div>', '选填') : '') +
    '<div class="ce-space"></div></div>' +
    '<div class="ce-foot">' + (hint ? '<div class="ce-foot-hint">' + hint + '</div>' : '') + '<div class="ce-btn ' + (!hint && !s.submitting ? '' : 'is-off') + '" data-t="ce-save">' + (s.submitting ? '保存中…' : '保存客户') + '</div></div></div>' +
    (s.toast === 'loading' ? WX.toast('loading', '保存中') : s.toast === 'done' ? WX.toast('none', '已保存') : '');
});
