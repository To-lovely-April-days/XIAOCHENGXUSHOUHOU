/*
 * 售后工程师 · 画面（二）：上门打卡、每日工作、提交完工、工时。画面名前缀 eng2-。
 * 沿用画面（一）里的周明和「苏州启衡生物科技有限公司」那张单（SH-20261208-003）。
 * 时间线：12月8日 09:29 建单 → 09:41 认领（判断不收费）→ 预约今天 14:00 → 13:52 到场 → 17:20 离场（3:28）
 *        → 12月9日 写今日工作、提交完工 → 「工时」那一段是 12月22日 回头看这个月。
 */
var E2 = {
  o: HALL[0],
  dev: '高压反应釜 HTR-500',
  contact: '沈立', phone: '138 0000 2180',
  creator: { name: '陈静' },
  coords: 'N 31.30° · E 120.72°',
  work8: '更换加热管和温控模块，升温到 220℃ 保持 1 小时正常，E03 没有再报；明天电话回访',
  work9: '电话回访客户，设备连续运行一晚正常，E03 没有再出现',
  cause: '加热管老化断路，温控模块输出触点烧蚀',
  solution: '更换加热管 1 根、温控模块 1 只；升温到 220℃ 保持 1 小时正常，次日回访运行正常',
  parts: '加热管 ×1、温控模块 ×1'
};
var E2_STATUS = {
  Accepted: ['待启动', '#E6EEFD', '#2A5DB8', 'clock'],
  InProgress: ['处理中', '#FDF0DC', '#9A5B00', 'flash'],
  Submitted: ['待验收', '#EEEAFB', '#5B43B5', 'eye']
};

/* ---------- 这一组自己用的小工具 ---------- */
/** <status-tag status size /> */
function e2Tag(st, sm) {
  var m = E2_STATUS[st];
  return '<span class="cp-status-tag" style="display:inline-flex;flex-shrink:0"><div class="status-tag ' + (sm ? 'sm' : '') + '" style="background:' + m[1] + ';color:' + m[2] + '">' +
    '<img class="status-ic" alt="" src="' + mpIcon(m[3], m[2]) + '"><span>' + m[0] + '</span></div></span>';
}
/** 正在输入时的光标 */
function e2Caret(s, key) { return s.focus === key ? '<i class="mp-caret"></i>' : ''; }
/** 输入框里的字：有字显示字，没字显示占位字 */
function e2Val(s, key, placeholder, phClass) {
  var v = s[key] || '';
  if (!v && s.focus !== key) return '<span class="' + (phClass || 'placeholder') + '">' + placeholder + '</span>';
  return h(v) + e2Caret(s, key);
}
/** s.toast 写成 'loading:拍照中' / 'ok:已保存' / 'none:到场打卡成功' */
function e2Toast(t) {
  if (!t) return '';
  var i = t.indexOf(':');
  return WX.toast(t.slice(0, i), t.slice(i + 1));
}
/** 照片占位块（用户拍的照片不放真图） */
function e2Photo(cls, label, bg) {
  return '<div class="' + cls + '" style="background:' + (bg || '#CFD6E4') + ';display:flex;align-items:center;justify-content:center;text-align:center;font-size:10px;line-height:13px;color:#4A5672">' + label + '</div>';
}
/** 微信自带的滚轮选择（示意）：cols = [{ items: [...], i: 选中的下标 }] */
function e2Picker(cols) {
  return '<div class="wx-mask bottom"><div class="wx-picker"><div class="wx-picker-h"><span data-t="pk-cancel">取消</span><span class="ok" data-t="pk-ok">确定</span></div>' +
    '<div class="wx-picker-b"><div class="wx-picker-hl"></div>' + cols.map(function (c) {
      var rows = '';
      for (var k = c.i - 2; k <= c.i + 2; k++) rows += '<div class="' + (k === c.i ? 'on' : '') + '">' + (c.items[k] || '') + '</div>';
      return '<div class="wx-picker-c">' + rows + '</div>';
    }).join('') + '</div></div></div>';
}
/** 首页状态卡里那一排细竖条（30 根） */
function e2HomeTicks(pct) {
  var on = Math.round(30 * pct / 100), t = '';
  for (var i = 0; i < 30; i++) t += '<div class="tk-i ' + (i < on ? 'on' : '') + '"></div>';
  return t;
}
/** 详情页「总进度」那一排细竖条（34 根，做到哪深到哪） */
function e2Ticks(ratio) {
  var on = Math.round(34 * ratio), t = '';
  for (var i = 0; i < 34; i++) {
    if (i === on) t += '<div class="eo-th"></div>';
    t += '<div class="eo-ti ' + (i < on ? 'is-on' : '') + '" style="opacity:' + (i < on ? (1 - (i / Math.max(on, 1)) * 0.55).toFixed(2) : 1) + '"></div>';
  }
  return t;
}

/* =====================================================================
 * 首页（pages/home + components/home-engineer）
 * s.ph：next0 刚认领还没预约 / next1 约了今天 14:00 / onsite 在客户现场 / left 已离场（12月8日）
 *       d2 第二天（12月9日）/ idle22 12月22日手上没有单
 * s.open：进度那一行点开了；s.dur：在现场多久
 * ===================================================================== */
GUIDE.screen('eng2-home', function (s) {
  var o = E2.o, ph = s.ph || 'next0';
  var day8 = '12月8日 周二';
  var V = {
    next0: { sub: day8, mode: 'next', title: '下一单 · 还没预约', st: 'Accepted', k3: ['预约', '待预约'] },
    next1: { sub: day8, mode: 'next', title: '下一单 · 今天 14:00', st: 'Accepted', k3: ['预约', '今天 14:00'] },
    onsite: { sub: day8 + ' · 出差第 1 天', mode: 'working', on: true, title: '你正在客户现场', csub: o.name + ' · 已 ' + (s.dur || '0 分'), st: 'InProgress', k3: ['现场', '今天 13:52 到场'] },
    left: { sub: day8 + ' · 出差第 1 天', mode: 'working', title: '已离场 · 工单处理中', csub: o.name + ' · ' + E2.dev, st: 'InProgress', k3: ['服务方式', '现场', 1], at: '13:52' },
    d2: { sub: '12月9日 周三', mode: 'working', title: '已离场 · 工单处理中', csub: o.name + ' · ' + E2.dev, st: 'InProgress', k3: ['服务方式', '现场', 1], at: '12月8日' },
    idle22: { sub: '12月22日 周二', mode: 'idle' }
  }[ph];
  var arrived = V.mode === 'working', pct = arrived ? 68 : 25;
  var steps = arrived
    ? [['ok', '已完成：', '认领工单'], ['ok', '已完成：', '到场打卡 ' + (V.at || '13:52')], ['act', '进行中：', '现场处理'], ['nx', '下一步：', '提交完工']]
    : [['ok', '已完成：', '认领工单'], ['act', '现在要做：', '到场打卡'], ['nx', '下一步：', '现场处理'], ['nx', '之后：', '提交完工']];
  var card;
  if (V.mode === 'idle') {
    card = '<div class="ban"><div class="ht"><div class="ht-t ellipsis">现在没有进行中的工单</div><div class="ht-s">工单大厅有 2 张待认领，可以去认领</div></div>' +
      '<div class="acts"><div class="btn pri">去认领</div><div class="btn">新建工单</div></div></div>';
  } else {
    card = '<div class="ban"><div class="ht" data-t="card"><div class="ht-t ellipsis">' + V.title + '</div><div class="ht-s ellipsis">' + (V.csub || (o.name + ' · ' + o.addr)) + '</div></div>' +
      '<div class="prow" data-t="prow"><div class="tk">' + e2HomeTicks(pct) + '</div><span class="pct">' + pct + '%</span>' + ico(s.open ? 'up' : 'down', '#6E6E73', 18) + '</div>' +
      (s.open
        ? '<div class="stepbox">' + steps.map(function (x, i) {
          return '<div class="sl ' + x[0] + '">' + (x[0] === 'ok' ? '<div class="sl-ck">' + ico('check', '#FFFFFF', 11) + '</div>' : '<div class="sl-no">' + (i + 1) + '</div>') +
            '<span class="sl-p">' + x[1] + '</span><span>' + x[2] + '</span></div>';
        }).join('') + '</div>'
        : '<div class="curstep">' + (arrived ? '第 3 步 · 现场处理' : '第 2 步 · 现在要做：到场打卡') + '</div>') +
      '<div class="acts">' + (V.mode === 'next'
        ? '<div class="btn pri" data-t="checkin">' + ico('camera', '#FFFFFF', 18) + '到场打卡</div><div class="btn">' + ico('location', '#1D1D1F', 17) + '导航</div><div class="btn">' + ico('phone', '#1D1D1F', 17) + '电话</div>'
        : V.on
          ? '<div class="btn pri" data-t="checkin">' + ico('camera', '#FFFFFF', 18) + '离场打卡</div><div class="btn" data-t="to-detail">工单详情</div>'
          : '<div class="btn pri" data-t="checkin">' + ico('camera', '#FFFFFF', 18) + '到场打卡</div><div class="btn" data-t="to-complete">提交完工</div><div class="btn ico" data-t="to-detail">' + ico('more', '#1D1D1F', 18) + '</div>') +
      '</div></div>' +
      '<div class="hall-card"><img class="hall-badge" alt="" src="' + ASSET['ui/claim.svg'] + '"><div class="hall-main"><div class="hall-title">大厅有<span class="hall-num">2</span>张单等人认领</div></div>' + ico('right', '#EC772F', 16) + '</div>';
  }
  var groups = V.mode === 'idle' ? [['进行中', 0, 1], ['待验收', 1], ['已闭环', 3], ['已退出', 0], ['全部', 4]] : [['进行中', 1, 1], ['待验收', 0], ['已闭环', 0], ['已退出', 0], ['全部', 1]];
  var list = V.mode === 'idle' ? '<div class="state-box">这一组暂时没有工单</div>'
    : '<div class="it" data-t="row"><div class="ih"><span class="idc">' + o.no + '</span><span class="ic1 ellipsis">' + o.name + '</span></div>' +
      '<div class="kv"><span class="kv-k">状态</span>' + e2Tag(V.st) + '</div>' +
      '<div class="kv"><span class="kv-k">设备</span><span class="kv-v ellipsis">' + E2.dev + ' · ' + o.symptom + '</span></div>' +
      '<div class="kv"><span class="kv-k">' + V.k3[0] + '</span><span class="' + (V.k3[2] ? 'pchip' : 'kv-v ellipsis') + '">' + V.k3[1] + '</span></div></div>';
  return '<div class="pg-home"><div class="page tabbar-space">' +
    '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
    '<div class="head-avatar">' + avatar(ME, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + ME.name + '</div><div class="head-sub ellipsis">' + V.sub + '</div></div></div></div></div>' +
    '<div class="cp-home-engineer"><div class="he-pin" style="top:88px"><div class="sheet-top">' + card +
    '<div class="tabs-scroll"><div class="tabs">' + groups.map(function (g) {
      return '<div class="tab-i ' + (g[2] ? 'on' : '') + '">' + g[0] + '<span class="tab-n">' + g[1] + '</span></div>';
    }).join('') + '</div></div>' +
    '<div class="tools"><div class="inp">' + ico('search', '#8A8A8E', 18) + '<div class="inp-in"><span class="inp-ph">搜索客户、单号、设备</span></div></div>' +
    '<div class="fbtn">' + ico('sliders', '#1D1D1F', 18) + '筛选</div></div>' +
    '</div></div><div class="list">' + list + '</div></div>' +
    '</div></div>' + tabbar('Engineer', 'home');
});

/* =====================================================================
 * 工单详情（pages/order-detail，工程师视角）
 * s.ph：acc0 待启动没预约 / acc1 待启动已预约 / left 处理中已离场（12月8日看）/ d2 处理中（12月9日看）/ sub 待验收（12月9日）
 * s.tab：info（默认）| punch
 * s.appt 设置预约面板；s.date / s.time；s.pick = 'date' | 'time'（微信滚轮），s.pv 滚到第几个
 * s.ws 写今日工作面板；s.wl 今天写的字；s.saved 今天的已经保存；s.open8 把 12月8日 那天点开
 * ===================================================================== */
GUIDE.screen('eng2-detail', function (s) {
  var o = E2.o, ph = s.ph || 'acc0', tab = s.tab || 'info';
  var acc = ph === 'acc0' || ph === 'acc1', sub = ph === 'sub', day2 = ph === 'd2' || sub;
  var st = acc ? 'Accepted' : sub ? 'Submitted' : 'InProgress';
  var d8 = day2 ? '12月8日 ' : '今天 ';
  var apptText = ph === 'acc0' ? '' : d8 + '14:00';

  /* 顶部：总进度 + 步骤 */
  var head = { Accepted: ['bl', 'clock', '待启动'], InProgress: ['or', 'flash', '处理中'], Submitted: ['vi', 'eye', '待验收'] }[st];
  var who = '周明 · 12月8日 09:41 认领';
  var steps, line, count, ratio;
  if (acc) {
    steps = [['done', 'gn', 'orders', '认领', who], ['cur', 'or', 'location', '到场', apptText ? '预约 ' + apptText : '等工程师上门，到场打卡'],
      ['no', 'gy', 'edit', '处理', '现场维修，离场打卡计工时'], ['no', 'gy', 'check', '完工', '上传照片和签字件，主管验收']];
    line = apptText ? '预约 ' + apptText : '等工程师上门'; count = '1 / 4'; ratio = 1.5 / 4;
  } else if (!sub) {
    steps = [['done', 'gn', 'orders', '认领', who], ['done', 'tl', 'location', '到场', '12月8日 13:52 首次到场'],
      ['cur', 'or', 'edit', '处理', '现场 3:28 · 当前不在现场'], ['no', 'gy', 'check', '完工', '上传照片和签字件，主管验收']];
    line = '累计现场 3:28'; count = '2 / 4'; ratio = 2.5 / 4;
  } else {
    steps = [['done', 'gn', 'orders', '认领', who], ['done', 'tl', 'location', '到场', '12月8日 13:52 首次到场'],
      ['done', 'gn', 'edit', '处理', '现场共 3:28'], ['cur', 'or', 'check', '完工', '已提交完工，等主管验收']];
    line = '已提交完工，等主管验收'; count = '3 / 4'; ratio = 3.5 / 4;
  }
  var top = '<div class="eh"><div class="eh-nm">' + o.name + '</div><div class="eh-tg">' + urgency('Urgent', true) +
    '<span class="eh-chip is-bl">现场</span><span class="eh-chip">' + E2.dev + '</span></div>' +
    '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + o.addr + '</span></div></div>' +
    '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-' + head[0] + '">' + ico(head[1], '#FFFFFF', 15) + '</div>' +
    '<span class="eo-t">总进度 · <span class="eo-tb">' + head[2] + '</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
    '<div class="eo-tk">' + e2Ticks(ratio) + '</div><div class="eo-ft"><span class="flex1 ellipsis">' + line + '</span><span class="eo-n">' + count + '</span></div></div>' +
    '<div class="es-sec">处理步骤</div>' + steps.map(function (x, i) {
      return '<div class="es is-' + x[0] + '"><div class="es-l"><div class="es-c">' +
        (x[0] === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : x[0] === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
        '</div>' + (i < 3 ? '<div class="es-ln"></div>' : '') + '</div>' +
        '<div class="es-cd"><div class="es-rg is-' + x[1] + '"><div class="es-rg-in">' + ico(x[2], '#FFFFFF', 14) + '</div></div>' +
        '<div class="es-g"><div class="es-a">' + x[3] + '</div><div class="es-b">' + x[4] + '</div></div></div></div>';
    }).join('') +
    '<div class="od-head od-head-slim"><div class="od-grid">' +
    '<div class="od-cell"><div class="od-cell-label">维修类型</div><div class="od-cell-text">现场</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">产品阶段</div><div class="od-cell-text">老产品</div></div>' +
    '<div class="od-cell"><div class="od-cell-label">销售</div><div class="row od-creator">' + avatar(E2.creator, 22) + '<span class="od-creator-name ellipsis">陈静</span></div></div>' +
    '</div></div>' +
    /* 收费确认：认领后已经判断过「不收费」 */
    '<div class="od-charge "><div class="row-between"><span class="od-charge-title">收费确认</span><span class="od-charge-pill gray">不收费</span></div>' +
    '<div class="od-charge-steps"><div class="od-charge-step"><div class="od-cmk done">' + ico('check', '#FFFFFF', 12) + '</div><div class="flex1">' +
    '<div class="od-charge-step-title">定为不收费</div><div class="od-charge-step-sub ">周明 · ' + d8 + '09:42 · 保修期内</div></div></div></div>' +
    (sub ? '' : '<div class="od-charge-btn minor ">改为收费</div>') + '</div>' +
    '<div class="od-tabs">' + [['info', '信息'], ['punch', '打卡记录'], ['files', '附件资料']].map(function (t) {
      return '<div class="od-tab ' + (tab === t[0] ? 'on' : '') + '" data-t="tab-' + t[0] + '">' + t[1] + '</div>';
    }).join('') + '</div>';

  /* 每日工作（工程师在「信息」里） */
  var days = [];
  if (day2 && (s.saved || sub)) days.push(['12月9日 周三', s.wl || E2.work9]);
  if (!acc) days.push(['12月8日 周二', E2.work8]);
  var myToday = ph === 'left' || (ph === 'd2' && s.saved);
  var work = '<div class="od-card od-work" data-t="work"><div class="row-between"><span class="od-h3">每日工作</span>' +
    (sub ? '' : '<span class="od-link" data-t="work-link">' + (myToday ? '修改今日工作' : '写今日工作') + '</span>') + '</div>' +
    (days.length ? '' : '<div class="od-work-empty">还没有记录。上门的在打离场卡时写，其他情况点右上角写。</div>') +
    days.map(function (d, i) {
      var open = i === 0 || (s.open8 && d[0].indexOf('8日') > 0);
      return '<div class="wkd ' + (i === 0 ? 'is-first' : '') + '" data-t="wkd-' + i + '"><div class="wkd-h"><span class="wkd-date">' + d[0] + '</span>' +
        (i === 0 ? '<span class="wkd-new">最新</span>' : '') + '<span class="wkd-who">周明</span><div class="wkd-arrow">' + ico(open ? 'up' : 'down', '#AEAEB2', 16) + '</div></div>' +
        (open ? '<div class="wkd-p">' + h(d[1]) + '</div>' : '<div class="wkd-pre">' + h(d[1]) + '</div>') + '</div>';
    }).join('') + '</div>';

  var kv = function (rows) {
    return rows.map(function (r, i) {
      return '<div class="od-kv ' + (i === 0 ? 'first' : '') + '"><span class="od-kv-label">' + r[0] + '</span><span class="od-kv-value"' + (r[2] ? ' style="color: ' + r[2] + '; font-weight: 600;"' : '') + '>' + r[1] + '</span></div>';
    }).join('');
  };
  var main = '';
  if (tab === 'info') {
    main = work +
      '<div class="od-card"><div class="od-h3">故障情况</div><div class="od-quote">“' + o.symptom + '”</div>' +
      '<div class="od-kv"><span class="od-kv-label">发生时间</span><span class="od-kv-value">12月7日下午</span></div>' +
      '<div class="od-kv"><span class="od-kv-label">客户已尝试</span><span class="od-kv-value">断电重启两次，故障依旧</span></div></div>' +
      '<div class="od-card mt-card"><div class="od-h3">客户</div><div class="od-contact row"><div class="flex1"><div class="od-contact-name">' + E2.contact + '</div>' +
      '<div class="od-contact-phone num-font">' + E2.phone + '</div></div><div class="od-circle">' + ico('phone', '#1D1D1F', 20) + '</div></div>' +
      '<div class="od-addr row"><div class="flex1 od-addr-text">' + o.addr + '</div><div class="od-circle">' + ico('location', '#1D1D1F', 20) + '</div></div></div>' +
      '<div class="od-card mt-card"><div class="row-between od-h3"><span>设备资料</span>' + OD.devLinks('request', '<span class="od-link">修改 SAT</span>') + '</div>' +
      '<div class="od-kv first"><span class="od-kv-label">项目编号</span><span class="od-kv-value">HT-2025-0312</span></div>' +
      '<div class="od-dev-title">设备 1</div>' +
      '<div class="od-kv od-dev-kv "><span class="od-kv-label">名称</span><span class="od-kv-value">高压反应釜</span></div>' +
      '<div class="od-kv od-dev-kv "><span class="od-kv-label">编号</span><span class="od-kv-value">HTR500-250318</span></div>' +
      '<div class="od-kv od-dev-kv last"><span class="od-kv-label">型号</span><span class="od-kv-value">HTR-500</span></div>' +
      '<div class="od-kv"><span class="od-kv-label">是否已完成 SAT</span><span class="od-kv-value">已完成</span></div>' +
      '<div class="od-kv"><span class="od-kv-label">SAT 完成时间</span><span class="od-kv-value num-font">2025-06-20</span></div></div>' +
      '<div class="od-card mt-card"><div class="row-between od-h3"><span>处理人员</span>' + (sub ? '' : '<span class="od-link">申请协助人</span>') + '</div>' +
      '<div class="od-person first">' + avatar(ME, 32) + '<div class="flex1 row od-person-main"><span class="od-person-name ellipsis">周明</span><span class="tag tag-sm od-role lead">负责人</span></div>' +
      '<span class="od-person-hours num-font">' + (acc ? '0:00' : '3:28') + '</span></div></div>' +
      (sub ? '<div class="od-card mt-card" data-t="done-card"><div class="od-h3">完工信息</div>' +
        kv([['故障原因', E2.cause], ['解决措施', E2.solution], ['更换备件', E2.parts], ['运行状况', '正常', '#2F7A4B'], ['提交时间', '今天 10:26']]) + '</div>' : '') +
      '<div class="od-card mt-card"><div class="od-h3">工单信息</div>' +
      kv([['工单来源', '销售转报'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '紧急']].concat(apptText ? [['预约时间', apptText]] : []).concat([['建单时间', d8 + '09:29 · 陈静']])) + '</div>';
  } else {
    /* 打卡记录：登记表提醒卡 + 现在 / 累计 / 次数 + 每天一张卡 */
    main = '<div class="fo warn"><div class="fo-row"><div class="fo-mk warn">!</div><span class="fo-t">现场维修登记表（签字版）</span><span class="fo-r">未上传</span></div>' +
      '<div class="fo-tip">客户签字后拍照上传；提交完工前必须有</div><div class="fo-btn">' + ico('camera', '#3D56C4', 17) + '上传登记表</div></div>' +
      '<div class="od-card od-psum" data-t="psum"><div class="od-kv first"><span class="od-kv-label">现在</span><div class="od-psum-now">' + e2Tag(st, true) + '<span>' + (acc ? '还没到场' : '不在现场') + '</span></div></div>' +
      '<div class="od-kv"><span class="od-kv-label">累计现场工时</span><span class="od-kv-value">' + (acc ? '0 分' : '3 小时 28 分') + '</span></div>' +
      '<div class="od-kv"><span class="od-kv-label">到场次数</span><span class="od-kv-value">' + (acc ? '0 次' : '1 次') + '</span></div></div>' +
      (acc
        ? '<div><div class="cp-empty"><div class="empty "><div class="empty-text">暂无打卡记录</div><div class="empty-desc">到达客户现场后点「打卡」拍照打卡</div><div class="empty-slot"></div></div></div></div>'
        : '<div class="od-card od-day mt-card" data-t="day"><div class="od-day-head"><div class="flex1"><div class="od-day-title">12月8日 周二</div>' +
          '<div class="od-day-sub num-font ">到场 13:52 · 离场 17:20</div></div><span class="od-day-dur num-font">3:28</span>' +
          '<div class="od-day-arrow open">' + ico('down', '#AEAEB2', 16) + '</div></div><div class="od-day-body">' +
          '<div class="od-entry"><div class="od-rail"><div class="od-entry-dot "></div><div class="od-entry-line"></div></div>' +
          '<div class="od-entry-body"><div class="od-entry-kind">到场 <span class="od-entry-time num-font ">13:52</span></div><div class="od-entry-note ">距客户 86 m · 在范围内</div></div>' +
          '<div class="od-entry-side">' + e2Photo('od-thumb', '到场<br>照片') + '</div></div>' +
          '<div class="od-entry"><div class="od-rail"><div class="od-entry-dot "></div></div>' +
          '<div class="od-entry-body"><div class="od-entry-kind">离场 <span class="od-entry-time num-font ">17:20</span></div><div class="od-entry-note ">距客户 92 m · 在范围内</div></div>' +
          '<div class="od-entry-side"><span class="od-entry-dur num-font ">3:28</span>' + e2Photo('od-thumb', '离场<br>照片') + '</div></div>' +
          '</div></div>');
  }

  /* 底部操作：最多 3 个，多出来的收进「更多」 */
  var btns = acc ? [['more', '更多', 'secondary', ''], ['appoint', '设置预约', 'secondary', ''], ['checkin', '打卡', 'primary', 'wide']]
    : sub ? [] : [['more', '更多', 'secondary', ''], ['checkin', '打卡', 'secondary', ''], ['complete', '提交完工', 'primary', 'wide']];
  var foot = btns.length ? '<div class="footer-bar od-footer">' + btns.map(function (b) {
    return '<div class="od-btn ' + b[2] + ' ' + b[3] + ' " data-t="btn-' + b[0] + '"><span>' + b[1] + '</span></div>';
  }).join('') + '</div>' : '';

  /* 设置预约 */
  var appt = '';
  if (s.appt) {
    appt = '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div>' +
      '<div class="row-between od-appt-head"><span class="od-appt-title">设置预约</span><span class="muted od-appt-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">与客户约定的上门 / 处理时间</div>' +
      '<div><div class="form-item" data-t="appt-date"><span class="form-label">日期</span><span class="form-input num-font">' + (s.date || '请选择') + '</span>' + ico('right', '#AEAEB2', 18) + '</div></div>' +
      '<div><div class="form-item" data-t="appt-time"><span class="form-label">时间</span><span class="form-input num-font">' + (s.time || '请选择') + '</span>' + ico('right', '#AEAEB2', 18) + '</div></div>' +
      '<div class="btn-primary od-appt-btn " data-t="appt-ok">确定</div></div>';
    if (s.pick === 'date') {
      appt += e2Picker([{ items: ['2026年', '2027年'], i: 0 }, { items: ['12月'], i: 0 }, { items: ['8日', '9日', '10日', '11日', '12日'], i: s.pv ? 0 : 1 }]);
    } else if (s.pick === 'time') {
      var hh = []; for (var k = 0; k < 24; k++) hh.push((k < 10 ? '0' : '') + k);
      appt += e2Picker([{ items: hh, i: s.pv ? 14 : 10 }, { items: ['00', '01', '02', '03'], i: 0 }]);
    }
  }
  /* 写今日工作 */
  var ws = s.ws ? '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div>' +
    '<div class="row-between od-appt-head"><span class="od-appt-title">今天的工作内容</span><span class="muted od-appt-cancel" data-t="ws-cancel">取消</span></div>' +
    '<div class="od-appt-sub muted">写今天在这张单上做了什么。每个人写自己的，当天可以再改，过了当天不能改。</div>' +
    '<div class="od-close-note od-work-input" data-t="wl">' + e2Val(s, 'wl', '如：更换加热管，测试升温正常；明天复查密封') + '</div>' +
    '<div class="btn-primary od-appt-btn " data-t="ws-ok">保存</div></div>' : '';

  return '<div class="pg-order-detail">' + navBar(o.no, true) + '<div class="page od">' + top +
    '<div class="od-main">' + main + '</div>' + (btns.length ? '<div class="footer-space"></div>' : '<div class="safe-bottom"></div>') + '</div>' +
    foot + appt + ws + '</div>' + e2Toast(s.toast);
});

/* =====================================================================
 * 拍照打卡（pages/checkin）：全屏黑色，上面取景框带水印，下面白色面板
 * s.kind：Arrive | Leave；s.work：已经写好的今天的工作；s.sheet：写工作的面板开着；s.wk：面板里正在写的字
 * ===================================================================== */
GUIDE.screen('eng2-checkin', function (s) {
  var o = E2.o, leave = s.kind === 'Leave', label = leave ? '离场' : '到场', time = leave ? '17:20' : '13:52';
  var work = s.work || '';
  var wk = '';
  if (leave) {
    wk = !work
      ? '<div class="ck-wk warn"><div class="ck-wk-row"><div class="ck-wk-mk warn">!</div><span class="ck-wk-t">今天的工作内容</span><span class="ck-wk-r">必填，还没写</span></div>' +
        '<div class="ck-wk-tip">写完才能打离场卡。</div><div class="ck-wk-btn" data-t="write">' + ico('edit', '#3D56C4', 16) + '写今天的工作</div></div>'
      : '<div class="ck-wk"><div class="ck-wk-row"><div class="ck-wk-mk ok">' + ico('check', '#FFFFFF', 12) + '</div><span class="ck-wk-t">今天的工作内容</span><span class="ck-wk-edit">修改</span></div>' +
        '<div class="ck-wk-text ellipsis2">' + h(work) + '</div></div>';
  }
  var sheet = s.sheet ? '<div class="mask"></div><div class="sheet ck-sheet"><div class="sheet-handle"></div>' +
    '<div class="ck-sheet-head"><span class="ck-sheet-title">今天的工作内容</span><span class="ck-sheet-cancel">取消</span></div>' +
    '<div class="ck-sheet-sub">写今天在这张单上做了什么。每个人写自己的，当天可以再改。</div>' +
    '<div class="ck-sheet-input" data-t="wk">' + e2Val(s, 'wk', '如：更换加热管，测试升温正常；明天复查密封') + '</div>' +
    '<div class="btn-primary ck-sheet-btn" data-t="wk-ok">确定</div></div>' : '';
  return '<div class="wx-status" style="color:#FFFFFF"><span>9:41</span><span></span></div>' +
    '<div class="pg-checkin"><div class="ck">' +
    /* <nav-bar background="#000000" color="#FFFFFF" fixed="{{false}}" /> */
    '<div class="cp-nav-bar"><div class="nav " style="padding-top:44px;background:#000000;color:#FFFFFF"><div class="nav-bar" style="height:44px">' +
    '<div class="nav-side nav-left" style="width:97px"><div class="nav-back" data-t="back"><img class="nav-back-icon" alt="" src="' + mpIcon('back', '#FFFFFF') + '"></div></div>' +
    '<div class="nav-title"><span class="ellipsis">' + label + '打卡</span></div><div class="nav-side nav-right" style="width:97px"></div></div></div></div>' +
    '<div class="ck-view">' +
    '<div class="ck-camera" style="background:linear-gradient(160deg,#4B5563,#1F2937 70%);display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.32);font-size:13px">相机画面（客户现场）</div>' +
    '<div class="ck-grid ck-grid-v1"></div><div class="ck-grid ck-grid-v2"></div><div class="ck-grid ck-grid-h1"></div><div class="ck-grid ck-grid-h2"></div>' +
    '<div class="ck-dist " data-t="dist"><div class="ck-dist-dot" style="background: #34C77B;"></div><span>距客户 ' + (leave ? '92' : '86') + ' m · 在范围内</span></div>' +
    '<div class="ck-wm" data-t="wm"><div class="ck-wm-head"><span class="ck-wm-tag">' + label + '</span><span class="ck-wm-time">' + time + '</span></div>' +
    '<div class="ck-wm-line ck-wm-date">2026.12.08 周二</div><div class="ck-wm-line">' + o.addr + '</div>' +
    '<div class="ck-wm-sub">' + E2.coords + '</div><div class="ck-wm-sub">周明 · ' + o.no + '</div></div></div>' +
    '<div class="ck-panel"><div class="ck-kind"><span class="ck-kind-tag">' + label + '打卡</span><span class="ck-kind-name ellipsis">' + o.name + '</span><span class="ck-kind-auto">系统自动判断</span></div>' +
    '<div class="ck-hint ">' + (leave ? '上次 13:52 到场，本次离场后计入 3:28' : '到场后开始计时，离开现场时再打离场卡') + '</div>' + wk +
    '<div class="ck-ctrl"><div class="ck-sq ">' + ico('flash', '#1D1D1F', 20) + '</div>' +
    '<div class="ck-shutter ' + (leave && !work ? 'disabled' : '') + '" data-t="shutter">' + ico('camera', '#FFFFFF', 28) + '</div>' +
    '<div class="ck-sq">' + ico('switch', '#1D1D1F', 20) + '</div></div>' +
    '<div class="ck-foot">只能现场拍 · 时间以服务器为准</div></div>' + sheet + '</div></div>' + e2Toast(s.toast);
});

/* =====================================================================
 * 提交完工（pages/complete，上门的单）
 * s.fc 故障原因 / s.so 解决措施 / s.pa 更换备件；s.run：Normal | Observe | NotRecovered
 * s.b / s.a / s.f：维修前 / 维修后 / 登记表 的照片（'' 没有，'up' 上传中，'done' 传好了）
 * s.as 微信的「拍摄 / 从相册选择」；s.modal 确认框
 * ===================================================================== */
GUIDE.screen('eng2-complete', function (s) {
  var o = E2.o;
  var miss = [];
  if (!s.fc) miss.push('故障原因');
  if (!s.so) miss.push('解决措施');
  if (!s.run) miss.push('设备运行状况');
  if (!s.b) miss.push('维修前照片');
  if (!s.a) miss.push('维修后照片');
  if (!s.f) miss.push('现场维修登记表');
  var ready = !miss.length;
  var grid = function (key, label, form) {
    var v = s[key];
    return '<div class="cp-grid">' + (v ? '<div class="cp-thumb">' + e2Photo('cp-thumb-img', label) +
      (v === 'up' ? '<div class="cp-thumb-mask">上传中</div>' : '<div class="cp-thumb-ok">' + ico('check', '#FFFFFF', 11) + '</div>') +
      '<div class="cp-thumb-del">' + ico('close', '#FFFFFF', 10) + '</div></div>' : '') +
      '<div class="cp-add ' + (form ? 'w' : '') + '" data-t="add-' + key + '">' + ico('camera', '#1D1D1F', 22) + '<span>添加照片</span></div></div>';
  };
  var sec = function (key, title, tip, label) {
    return '<div class="cp-l"><div>' + title + '<span class="cp-req">*</span></div><span class="cp-l-r">' + (s[key] ? '1 张' : tip) + '</span></div><div class="">' + grid(key, label) + '</div>';
  };
  var runs = [['Normal', '正常', '设备恢复运行'], ['Observe', '待观察', '已处理，要客户再运行几天确认'], ['NotRecovered', '未恢复', '这次没修好，要再安排']];
  return '<div class="pg-complete">' + navBar('提交完工', true) + '<div class="page cp">' +
    '<div class="cp-head"><div class="cp-tile">' + ico('orders', '#1D1D1F', 19) + '</div><div class="flex1 cp-head-main"><div class="cp-head-t ellipsis">' + o.name + '</div>' +
    '<div class="cp-head-s ellipsis">' + o.no + '<span> · ' + E2.dev + '</span></div></div><span class="cp-kind">上门</span></div>' +
    '<div class="cp-l"><div>现场确认的故障原因<span class="cp-req">*</span></div></div>' +
    '<div class="cp-ta" data-t="fc">' + e2Val(s, 'fc', '如：加热棒接线端子氧化，接触不良', 'cp-ph') + '</div>' +
    '<div class="cp-l"><div>解决措施<span class="cp-req">*</span></div></div>' +
    '<div class="cp-ta" data-t="so">' + e2Val(s, 'so', '处理过程与验证结果', 'cp-ph') + '</div>' +
    '<div class="cp-l"><div>更换备件</div><span class="cp-l-r">选填</span></div>' +
    '<div class="cp-i" data-t="pa" style="display:flex;align-items:center">' + e2Val(s, 'pa', '没有可不填，如：接线端子 ×2', 'cp-ph') + '</div>' +
    '<div class="cp-l"><div>设备运行状况<span class="cp-req">*</span></div></div><div>' + runs.map(function (r) {
      var on = s.run === r[0] ? 'on' : '';
      return '<div class="cp-rc ' + on + '" data-t="run-' + r[0] + '"><div class="cp-ro ' + on + '"></div><div class="flex1"><div class="cp-rc-t">' + r[1] + '</div><div class="cp-rc-s">' + r[2] + '</div></div></div>';
    }).join('') + '</div>' +
    sec('b', '维修前照片', '动手前先拍设备原始状态', '维修前') +
    sec('a', '维修后照片', '处理完成后的状态', '维修后') +
    '<div class="cp-fo ' + (s.f ? 'ok' : 'warn') + '" data-t="form"><div class="cp-fo-row">' +
    (s.f ? '<div class="cp-fo-mk ok">' + ico('check', '#FFFFFF', 12) + '</div>' : '<div class="cp-fo-mk warn">!</div>') +
    '<span class="cp-fo-t">现场维修登记表（客户签字版）</span><span class="cp-fo-r">' + (s.f ? '1 张' : '未上传') + '</span></div>' +
    '<div class="cp-fo-tip">拍下客户签字的登记表</div>' + grid('f', '登记表<br>签字页', true) + '</div>' +
    '<div class="cp-space"></div>' +
    '<div class="cp-foot"><div class="cp-hint" data-t="hint">' + (ready ? '提交后工单进入「待验收」，售后主管确认后闭环。' : '还差：' + miss.join('、')) + '</div>' +
    '<div class="cp-btn ' + (ready ? '' : 'off') + '" data-t="submit">提交完工</div></div>' +
    '</div></div>' +
    (s.as ? WX.actionSheet(['拍摄', '从相册选择']) : '') +
    (s.modal ? WX.modal('确认提交完工？', '提交后工单进入「待验收」，主管确认后闭环', '提交') : '') + e2Toast(s.toast);
});

/* =====================================================================
 * 工时（pages/hours，工程师）：12月22日 回头看这个月
 * s.m：12（默认）| 11；s.sel：选中的日期（默认今天 2026-12-22；11 月没有记录，不选）
 * s.fixed：15 日的缺卡已经补上（申请补卡，主管同意，离场补成 17:30）
 * ===================================================================== */
var E2_HOURS = {
  '2026-12-08': { min: 208, rows: [['SH-20261208-003', '苏州启衡生物科技有限公司', '13:52 – 17:20', '3 小时 28 分']] },
  '2026-12-10': { min: 445, rows: [['SH-20261210-002', '南京衡远检测中心', '09:10 – 12:00', '2 小时 50 分'], ['SH-20261210-002', '南京衡远检测中心', '13:10 – 17:45', '4 小时 35 分']] },
  '2026-12-11': { min: 380, dot: 1, rows: [['SH-20261210-002', '南京衡远检测中心', '08:50 – 15:10', '6 小时 20 分', '离场时间由主管补录 · 原因：手机没电，电话确认 15:10 离场', 'amber']] },
  '2026-12-15': { min: 0, miss: 1, rows: [['SH-20261214-001', '无锡瑞柏化工有限公司', '09:05 – 缺卡', '—', '没有离场卡，这一段不计工时。点进工单可以申请补卡', 'red']] },
  '2026-12-16': { min: 285, rows: [['SH-20261214-001', '无锡瑞柏化工有限公司', '09:20 – 14:05', '4 小时 45 分']] },
  '2026-12-18': { min: 150, rows: [['SH-20261217-004', '常州铭川新能源有限公司', '13:30 – 16:00', '2 小时 30 分', '', '', 1]] }
};
/* 15 日补卡以后（v2.32 申请补卡，主管同意）：09:05 – 17:30，补上的卡和主管直接补录的一样带橙色小点 */
var E2_HOURS_FIXED15 = { min: 505, dot: 1, rows: [['SH-20261214-001', '无锡瑞柏化工有限公司', '09:05 – 17:30', '8 小时 25 分', '离场时间由主管补录 · 原因：手机没电了，大约 17:30 离开现场（周明 申请）', 'amber']] };
GUIDE.screen('eng2-hours', function (s) {
  var nov = String(s.m) === '11', today = '2026-12-22';
  var HOURS = s.fixed ? Object.assign({}, E2_HOURS, { '2026-12-15': E2_HOURS_FIXED15 }) : E2_HOURS;
  var prefix = nov ? '2026-11-' : '2026-12-', n = nov ? 30 : 31, lead = nov ? 6 : 1; // 11月1日 周日，12月1日 周二（周一是第一列）
  var sel = nov ? '' : (s.sel || today);
  var dur = function (m) { return (Math.floor(m / 60) ? Math.floor(m / 60) + ' 小时 ' : '') + (m % 60) + ' 分'; };
  var cells = '';
  for (var b = 0; b < lead; b++) cells += '<div class="cal-o"></div>';
  for (var d = 1; d <= n; d++) {
    var ds = prefix + (d < 10 ? '0' : '') + d, x = HOURS[ds] || {}, m = x.min || 0;
    cells += '<div class="cal-o"><div class="cal-c ' + (m <= 0 ? '' : m < 240 ? 'l1' : m < 360 ? 'l2' : 'l3') + ' ' + (ds > today ? 'f' : '') + ' ' + (sel === ds ? 'sel' : '') + '" data-t="d-' + d + '">' +
      '<span class="cal-d">' + d + '</span><span class="cal-h">' + (m > 0 ? Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + (m % 60) : '') + '</span>' +
      (x.miss ? '<div class="cal-dot red-dot"></div>' : x.dot ? '<div class="cal-dot"></div>' : '') + '</div></div>';
  }
  var detail = '';
  if (sel) {
    var day = HOURS[sel], dd = Number(sel.slice(8)), wk = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][(dd - 1 + lead) % 7];
    detail = '<div class="list" data-t="detail"><div class="dh"><span>12 月 ' + dd + ' 日 ' + wk + '</span><span>' + (day ? dur(day.min) : '') + '</span></div>' +
      (day ? '' : '<div class="d-empty">' + (sel > today ? '这一天还没到' : '这一天没有到场记录') + '</div>') +
      (day ? day.rows.map(function (r, ri) {
        return '<div class="dr" data-t="row-' + ri + '"><div class="kv"><span class="kv-k">工单</span><div class="kv-r"><span class="idc">' + r[0] + '</span><span class="kv-v ellipsis">' + r[1] + '</span>' + (r[6] ? '<span class="pchip">协助</span>' : '') + '</div></div>' +
          '<div class="kv"><span class="kv-k">到场 – 离场</span><span class="kv-v">' + r[2] + '</span></div>' +
          '<div class="kv"><span class="kv-k">工时</span><span class="kv-v">' + r[3] + '</span></div>' +
          (r[4] ? '<div class="d-note ' + r[5] + '">' + r[4] + '</div>' : '') + '</div>';
      }).join('') : '') +
      '<div class="tip">忘了打离场卡，点进那张工单可以申请补卡，主管同意后补上；打卡有误请联系主管。补过卡的日子有一个橙色小点。页面显示到分钟；导出时按小时保留 1 位小数。</div></div>';
  }
  return '<div class="pg-hours"><div class="page hours tabbar-space"><div class="page-pin"><div style="height:44px"></div>' +
    '<div class="head" style="height:44px"><div><div class="head-title">工时</div><div class="head-sub">只算到场到离场之间的时间</div></div></div></div>' +
    '<div class="sheet-body"><div class="mh"><div class="flex1"><div class="mh-l">本月现场工时</div>' +
    '<div class="num" data-t="total"><span>' + (nov ? 0 : s.fixed ? 32 : 24) + '</span><span class="num-u">小时</span><span>' + (nov ? 0 : s.fixed ? 53 : 28) + '</span><span class="num-u">分</span></div></div>' +
    '<div class="nav"><div class="nav-b" data-t="prev">' + ico('back', '#1D1D1F', 16) + '</div><span class="nav-t">2026 年 ' + (nov ? 11 : 12) + ' 月</span>' +
    '<div class="nav-b" data-t="next">' + ico('right', nov ? '#1D1D1F' : '#B4B4B9', 16) + '</div></div></div>' +
    '<div class="cal-w">' + ['一', '二', '三', '四', '五', '六', '日'].map(function (w) { return '<span class="cal-wd">' + w + '</span>'; }).join('') + '</div>' +
    '<div class="cal-g">' + cells + '</div>' +
    '<div class="legend" data-t="legend"><span>出差 ' + (nov ? 0 : 6) + ' 天 · ' + (nov ? 0 : 4) + ' 张工单</span>' +
    '<div class="legend-r"><span>工时少</span><div class="lg l1"></div><div class="lg l2"></div><div class="lg l3"></div><span>多</span></div></div></div>' +
    detail + '</div></div>' + tabbar('Engineer', 'hours');
});
