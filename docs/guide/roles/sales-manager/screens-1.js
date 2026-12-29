/* 销售主管 · 画面：首页、工单详情（审核收费）、我的、人员管理、销售转接
 * 销售主管 = 角色是销售、岗位是「销售主管」的人。人名、公司、单号都是编的；演示里的「今天」是 12 月 8 日周二。 */

/* ===== SHARED-BEGIN：销售和销售主管都用到的小工具（sales/screens-1.js 里有一份一样的，改了要两边一起改） ===== */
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
var ME = { name: '许文博' };
/* 首页：销售主管的「我的工单」里是全部工单，售后建的也在（这里只摆最近的几张） */
var ORDERS = [
  { id: 'C', name: '无锡康瑞医药科技有限公司', group: 'doing', price: ['未定价', 'is-un'], device: '控制柜 HTC-200', nodes: [['gn', '周明认领', '今天 11:52'], ['b', '待预约', '', 1]] },
  { id: 'A', name: '苏州启衡生物科技有限公司', urgent: true, group: 'doing', price: ['未定价', 'is-un'], device: '高压反应釜 HTR-500', nodes: [['gn', '周明认领', '今天 09:17'], ['gn', '到场', '今天 10:35'], ['b', '处理中', '', 1]] },
  { id: 'N', name: '宁波海川精细化工有限公司', group: 'doing', price: ['未定价', 'is-un'], device: '平行反应器 HTP-12', nodes: [['gn', '吴海涛认领', '12-07 15:10'], ['b', '预约 12月9日 14:00', '', 1]] },
  { id: 'B', name: '南京衡远检测中心', group: 'wait', price: ['未定价', 'is-un'], device: '平行反应器 HTP-6', nodes: [['b', '发布，等人认领', '12-07 16:40', 1]] },
  { id: 'F', name: '上海辰曜新能源材料有限公司', group: 'doing', price: ['未定价', 'is-un'], device: '高压反应釜 HTR-2000', nodes: [['gn', '吴海涛认领', '12-07 09:30'], ['b', '待预约', '', 1]] },
  { id: 'S', name: '绍兴天禾制药有限公司', group: 'check', price: ['¥2,600', ''], device: '玻璃反应釜 HTG-50', nodes: [['gn', '周明认领', '12-04 09:40'], ['gn', '到场', '12-05 10:20'], ['v', '提交完工，等验收', '12-07 18:05', 1]] }
];

/* 首页（pages/home + components/home-sales）。s.chargeOpen = 收费提示展开着 */
GUIDE.screen('sm-home', function (s) {
  return homeSales({
    user: ME, sub: '12月8日 周二 · 销售部门', total: s.gone ? 42 : 43,
    delTodos: s.delReq ? [1] : [],
    recent: ['绍兴天禾制药有限公司', '南通瑞邦化学有限公司'],
    todos: [{ name: '上海辰曜新能源材料有限公司', text: '陈静 已报价，等你审核', btn: '审核' }, { name: '宁波海川精细化工有限公司', text: '方蕾 已报价，等你审核', btn: '审核' }],
    filters: [['all', '全部', s.gone ? 42 : 43], ['wait', '待认领', 4], ['doing', '进行中', s.gone ? 8 : 9], ['check', '待验收', 2], ['closed', '已闭环', 28]],
    items: ORDERS.filter(function (o) { return o.id !== s.gone; })
  }, s) + tabbar('Sales', 'home');
});

/* 工单详情（pages/order-detail）：陈静报了价的那张单，销售主管看到的样子。
 * s.o = review 等我审核 / confirm 我同意了，等售后主管 / returned 我退回了 / done 售后主管确认了 */
var REASON_F = '设备已过保，需更换加热管和温控模块';
/* 陈静申请删除的那张单。v = del 等我审批 / del-no 我驳回了 / del-self 没人申请，我自己来删 */
var DEL_WHY = '重复建单，和前一张是同一个问题';
function orderDel(v) {
  var o = { no: 'SH-20261208-003', name: '苏州启衡生物科技有限公司', urgent: true, onsite: true, device: '高压反应釜 HTR-500', addr: '江苏省苏州市工业园区星湖街 218 号', canAdd: false,
    creator: ['销售', '陈静'], price: ['未定价', 'muted-3 unpriced', '提建议'], status: 'InProgress', who: '周明 · 12月8日 09:17 认领', firstArrive: '12月8日 10:35', hours: '1:35', del: 'direct',
    logs: [{ day: '12月8日 周二', hm: '09:05', title: '建单 · 紧急', meta: '陈静 · 销售转报', st: 'Pending' }, { hm: '09:17', title: '认领', meta: '周明', st: 'Accepted' },
      { hm: '10:35', title: '到场打卡', meta: '周明 · 距客户 86 m · 在范围内 · 查看照片', st: 'InProgress' }, { hm: '12:10', title: '离场打卡', meta: '周明 · 当天现场 1:35 · 距客户 90 m · 在范围内 · 查看照片' }] };
  if (v !== 'del-self') o.logs.push({ hm: '12:30', title: '申请删除工单（' + DEL_WHY + '）', meta: '陈静' });
  if (v === 'del') o.notices = OD.notice({ icon: 'warning', title: '删除工单申请', time: '今天 12:30', text: '陈静：删除工单：' + DEL_WHY, act: 'decide' });
  if (v === 'del-no') o.logs.push({ hm: '12:50', title: '驳回删除工单申请（客户说还要修，先留着）', meta: '许文博' });
  o.req = ['同意删除工单申请', '陈静：删除工单：' + DEL_WHY + '<br>同意后工单会被删除，所有人都看不到，它的打卡工时和收费也不再计入统计。', '同意删除'];
  o.ask = v === 'del' ? ['驳回删除工单申请', '驳回原因（选填）', '驳回'] : ['删除工单', '删除原因（必填）', '删除'];
  return o;
}
GUIDE.screen('sm-detail', function (s) {
  var v = s.o || 'review';
  if (v.slice(0, 3) === 'del') return odPage(orderDel(v), s);
  var o = { no: 'SH-20261207-001', name: '上海辰曜新能源材料有限公司', onsite: true, device: '高压反应釜 HTR-2000', addr: '上海市闵行区紫星路 588 号', canAdd: false, del: 'direct',
    status: 'Accepted', who: '吴海涛 · 12月7日 09:30 认领', creator: ['销售', '陈静'], price: ['未定价', 'muted-3 unpriced', '提建议'],
    logs: [
      { day: '12月7日 周一', hm: '08:50', title: '建单', meta: '陈静 · 销售转报', st: 'Pending' },
      { hm: '09:30', title: '认领', meta: '吴海涛', st: 'Accepted' },
      { day: '12月8日 周二', hm: '09:40', title: '判断需要收费，交给 陈静 报价（' + REASON_F + '）', meta: '吴海涛' },
      { hm: '12:10', title: '已报价，提交销售总监审核', meta: '陈静' },
      { hm: '12:10', title: '报价 ¥3,200（配件 2,400 + 人工 800）', meta: '陈静' }
    ] };
  var s1 = ['done', '工程师发起收费', '吴海涛 · 今天 09:40 · ' + REASON_F], s2 = ['done', '销售报价', '陈静 · 今天 12:10 · 已报价'];
  var c = { requester: '吴海涛', reason: REASON_F, amountText: '¥3,200', salesName: '陈静', quoteNote: '配件 2,400 + 人工 800', facts: [['收费金额', '¥3,200'], ['报价人', '陈静']] };
  if (v === 'review') {
    Object.assign(c, { pill: '等销售总监审核', tone: 'amber', action: '去审核', steps: [s1, s2, ['cur', '销售总监审核', '等待 销售总监 处理'], ['', '售后主管确认', '']] });
  } else if (v === 'returned') {
    // 退回后回到「等销售报价」；销售主管也可以替销售报价，所以他这里也有「去报价」
    Object.assign(c, { pill: '等销售报价', tone: 'amber', action: '去报价', returnNote: '许文博 退回：配件按新价目表重算，金额偏低',
      steps: [s1, ['cur', '销售报价', '等待 陈静 处理'], ['', '销售总监审核', ''], ['', '售后主管确认', '']] });
    o.logs.push({ hm: '13:05', title: '退回报价（配件按新价目表重算，金额偏低）', meta: '许文博' });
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
  o.charge = c;
  return odPage(o, s);
});

/* 我的（pages/me）：销售主管多一组「团队 → 人员管理」 */
GUIDE.screen('sm-me', function () {
  return mePage({ name: '许文博', roleName: '销售主管', subline: '销售部门 · 138****0008', stat: '15 张', team: true, unread: 0 }) + tabbar('Sales', 'me');
});

/* ---------- 人员管理和转接 ---------- */
/* [姓名, 岗位, 进行中工单, 已结束工单, 客户, 待报价]；s.after = 顾晨的已经全部转给方蕾之后 */
function teamRows(after) {
  return [
    ['许文博', '销售主管', 3, 12, 9, 0],
    ['陈静', '销售', 5, 1, 5, 0],
    after ? ['方蕾', '销售', 7, 15, 12, 1] : ['方蕾', '销售', 3, 8, 7, 0],
    after ? ['顾晨', '销售', 0, 0, 0, 0] : ['顾晨', '销售', 4, 7, 5, 1]
  ];
}
/** handover/index.js 的 ownLine */
function ownLine(r) {
  var a = [];
  if (r[2]) a.push(r[2] + ' 张进行中');
  if (r[3]) a.push(r[3] + ' 张已结束');
  if (r[4]) a.push(r[4] + ' 个客户');
  if (r[5]) a.push(r[5] + ' 笔待报价');
  return a.length ? '名下 ' + a.join(' · ') : '名下还没有工单和客户';
}

/* 人员管理（pages/sales-team） */
GUIDE.screen('sm-team', function (s) {
  var rows = teamRows(s.after), sum = rows.reduce(function (n, r) { return n + r[2]; }, 0);
  return '<div class="pg-sales-team">' + navBar('人员管理', true) + '<div class="tm-page"><div class="tm-top"><div class="tm-title">销售团队</div>' +
    '<div class="tm-sub">共 ' + rows.length + ' 人 · 名下 ' + sum + ' 张进行中的工单。有人离职或换岗时，在这里把他名下的工单和客户转给别人。</div></div>' +
    rows.map(function (r, i) {
      var total = r[2] + r[3] + r[4] + r[5];
      return '<div class="az-card" data-t="tm-' + i + '"><div class="az-card-hd">' + avatar({ name: r[0] }, 40) + '<div class="az-grow"><div class="az-nm">' + r[0] + (i === 0 ? '<span class="tm-me">我</span>' : '') + '</div><div class="az-sub">' + r[1] + '</div></div>' +
        '<span class="tm-st ">在职</span></div><div class="tm-own">' +
        [[r[2], '进行中工单'], [r[3], '已结束工单'], [r[4], '客户'], [r[5], '待报价', r[5] ? 'is-warn' : '']].map(function (x) {
          return '<div class="tm-own-i"><div class="tm-own-n az-num ' + (x[2] || '') + '">' + x[0] + '</div><div class="tm-own-l">' + x[1] + '</div></div>';
        }).join('') + '</div>' +
        (total ? '<div class="tm-go">' + ico('transfer', '#3D56C4', 18) + '<span class="az-grow">转接给另一位销售</span>' + ico('right', '#3D56C4', 16) + '</div>' : '<div class="tm-none">名下没有要转接的东西</div>') + '</div>';
    }).join('') + '<div class="az-note" data-t="tm-note">这里只能转单。停用账号、改岗位要找总经理助理或管理员。</div></div></div>';
});

/* 销售转接（pages/handover）：把顾晨名下的转给别人。销售主管没有「转完之后停用账号」那个开关。
 * s = { to: 选了第几位（0 许文博 / 1 陈静 / 2 方蕾）, off: { closedOrders: true } 取消勾选的, modal, toast, done } */
GUIDE.screen('sm-handover', function (s) {
  var all = teamRows(false), from = all[3], cands = all.slice(0, 3), off = s.off || {};
  var parts = [
    ['openOrders', '进行中的工单', '还没闭环的，接手的人继续跟进', from[2], ' 张'],
    ['closedOrders', '已结束的工单', '已闭环、已作废的，留着查记录', from[3], ' 张'],
    ['customers', '客户', '对方已经有的同名客户不会重复转', from[4], ' 个'],
    ['charges', '待报价的收费', '工程师提了收费、等他报价的', from[5], ' 笔']
  ];
  var on = parts.filter(function (p) { return !off[p[0]]; });
  var to = s.to === undefined ? null : cands[s.to];
  var head = '<div class="pg-handover">' + navBar('销售转接', true) + '<div class="hv-page">';
  if (s.done) {
    var n = function (k) { return on.filter(function (p) { return p[0] === k; }).length ? from[{ customers: 4, charges: 5 }[k]] : 0; };
    var orders = (off.openOrders ? 0 : from[2]) + (off.closedOrders ? 0 : from[3]);
    return head + '<div class="hv-done"><div class="hv-done-ic">' + ico('check', '#FFFFFF', 30) + '</div><div class="hv-done-t">已转接给 ' + to[0] + '</div><div class="hv-done-s">原来在 ' + from[0] + ' 名下</div></div>' +
      '<div class="az-box"><div class="hv-own"><div class="hv-own-i"><div class="hv-own-n az-num">' + orders + '</div><div class="hv-own-l">张工单</div></div>' +
      '<div class="hv-own-i"><div class="hv-own-n az-num">' + n('customers') + '</div><div class="hv-own-l">个客户</div></div>' +
      '<div class="hv-own-i"><div class="hv-own-n az-num">' + n('charges') + '</div><div class="hv-own-l">笔待报价</div></div></div></div>' +
      '<div class="az-note">' + to[0] + ' 已经收到通知；每张工单的动态里都记了一条「转接」。</div></div>' +
      '<div class="az-foot"><div class="az-btn is-main" data-t="hv-finish">完成</div></div></div>';
  }
  var ready = !!to && on.length > 0;
  var what = on.map(function (p) { return p[3] + p[4] + p[1]; }).join('、');
  return head + '<div class="az-sec">从谁那里转</div><div class="az-box"><div class="az-strip">' + avatar({ name: from[0] }, 36) + '<div class="az-grow"><div class="az-nm">' + from[0] + '</div><div class="az-sub">' + ownLine(from) + '</div></div></div></div>' +
    '<div class="az-sec">转接给谁</div><div class="az-box">' + cands.map(function (c, i) {
      return '<div class="az-opt hv-opt ' + (i === 0 ? 'is-first' : '') + ' ' + (s.to === i ? 'is-on' : '') + '" data-t="to-' + i + '"><div class="az-radio hv-radio"></div>' + avatar({ name: c[0] }, 34) +
        '<div class="az-grow"><div class="az-opt-a">' + c[0] + '</div><div class="az-opt-b">' + ownLine(c) + '</div></div></div>';
    }).join('') + '</div>' +
    '<div class="az-sec" data-t="sec-parts">转接哪些<span class="az-sec-n">（默认全部）</span></div><div class="az-box hv-cks">' + parts.map(function (p) {
      var ck = !off[p[0]];
      return '<div class="az-ck hv-ck " data-t="part-' + p[0] + '"><div class="az-ck-box ' + (ck ? 'is-on' : '') + '">' + (ck ? ico('check', '#FFFFFF', 14) : '') + '</div>' +
        '<div class="az-grow">' + p[1] + '<span class="az-ck-sub">' + p[2] + '</span></div><span class="hv-ck-n az-num">' + p[3] + '</span></div>';
    }).join('') + '</div>' +
    '<div class="az-note" data-t="hv-note">转的是「这张单归哪位销售」：接手的人能看到并继续跟进，原来的人就看不到了；工单上的「建单人」不会变。转了之后没有一键撤回，要退回去只能反过来再转一次。</div></div>' +
    '<div class="az-foot"><div class="az-btn is-plain" data-t="hv-cancel">取消</div><div class="az-btn is-main ' + (ready && !s.busy ? '' : 'is-off') + '" data-t="hv-submit">' + (s.busy ? '转接中…' : '确认转接') + '</div></div></div>' +
    (s.modal && to ? WX.modal('转接给 ' + to[0], '把 ' + from[0] + ' 名下的 ' + what + ' 转给 ' + to[0] + '。转了之后不能一键撤回。', '确认转接', '再想想', '#576B95') : '') +
    (s.toast === 'loading' ? WX.toast('loading', '转接中') : '');
});
