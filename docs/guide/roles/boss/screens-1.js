/* 总经理 · 画面：总览、工单、工单详情（只看）、统计、客户
 * 演示里的「今天」是 2026 年 12 月 8 日 周二 9:41；人名、公司、单号都是编的。 */
(function () {
  var ME = { id: 1, name: '高建国' };
  var ENG = [{ id: 4, name: '周明' }, { id: 5, name: '刘洋' }, { id: 6, name: '赵磊' }];

  function homeHead() {
    return '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
      '<div class="head-avatar">' + avatar(ME, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + ME.name + '</div><div class="head-sub ellipsis">12月8日 周二 · 总经办</div></div></div></div></div>';
  }

  /* ---------- 总览（pages/home + components/home-boss）。状态：person = 点开了谁今天的到场记录（工程师 id） ---------- */
  var DAILY = [2, 1, 3, 0, 0, 2, 2, 1, 1, 1, 0, 0, 1, 3];
  var ATTENTION = [
    { id: 201, name: '无锡恒川精密机械有限公司', urgent: true, line: '控制柜 HTC-200 · 建单 许悦', text: '发布 2 小时还没人认领', time: '今天 07:30', dot: 'r' },
    { id: 202, name: '杭州沐禾新材料有限公司', urgent: false, line: '控制柜 HTC-200 · 负责人 刘洋', text: '提交完工 3 天了，还没验收', time: '12-05 09:20', dot: 'a' },
    { id: 203, name: '嘉兴博远电子有限公司', urgent: false, line: '收费确认 · ¥2400', text: '在销售那里停了 4 天', time: '12-04 09:15', dot: 'a' }
  ];
  var TODAY = [
    { eng: ENG[0], onSite: true, stateText: '在现场', recs: [{ d: 'b', a: '苏州启衡生物科技有限公司 · 到场', t: '09:05', cur: true, order: true }], total: '36 分' },
    { eng: ENG[1], onSite: true, stateText: '在现场', recs: [{ d: 'b', a: '南京衡远检测中心 · 到场', t: '08:50', cur: true, order: true }], total: '51 分' },
    { eng: ENG[2], onSite: false, stateText: '没到场', recs: [], empty: '今日无打卡' }
  ];
  GUIDE.screen('boss-home', function (s) {
    var person = s.person ? TODAY.filter(function (r) { return r.eng.id === s.person; })[0] : null;
    return '<div class="pg-home"><div class="page tabbar-space">' + homeHead() +
      '<div class="cp-home-boss"><div class="bs"><div class="bs-pin" style="top:88px"><div class="bs-sec"><div class="bs-card" data-t="card"><div class="bs-glow"></div>' +
      '<div class="bs-hi">上午好，' + ME.name + '<span> · 12月8日 周二</span></div>' +
      '<div class="bs-main"><span class="bs-big">12</span><div class="bs-main-t">张工单在进行中<span> · </span><span class="bs-ug">2 张紧急</span></div></div>' +
      '<div class="bs-low"><div class="bs-bars">' + DAILY.map(function (n, i) {
        return '<div class="bs-bar ' + (i === DAILY.length - 1 ? 'is-cur' : '') + '" style="height:' + Math.max(8, Math.round(n / 3 * 100)) + '%"></div>';
      }).join('') + '</div><div class="bs-num"><div class="bs-num-v">9 张</div><div class="bs-num-l">本月新建</div></div>' +
      '<div class="bs-num"><div class="bs-num-v">¥28,400</div><div class="bs-num-l">本月收费</div></div></div>' +
      '<div class="bs-cap">近两周每天新建 · 现在 2 人在现场</div></div></div></div>' +
      '<div class="bs-th" data-t="att-title"><span class="bs-t">要留意的</span><span class="bs-n">' + ATTENTION.length + '</span></div>' +
      ATTENTION.map(function (a) {
        return '<div class="bs-c" data-t="att-' + a.id + '"><div class="bs-h"><span class="bs-name ellipsis">' + a.name + '</span>' + (a.urgent ? '<span class="bs-tag">紧急</span>' : '') +
          '<div class="bs-go">查看' + ico('right', '#B4B4B9', 16) + '</div></div><div class="bs-rows">' +
          '<div class="bs-r d-k"><span class="bs-a ellipsis">' + a.line + '</span></div>' +
          '<div class="bs-r d-' + a.dot + ' is-cur"><span class="bs-a ellipsis">' + a.text + '</span><span class="bs-tm">' + a.time + '</span></div></div></div>';
      }).join('') +
      '<div class="bs-th bs-th-gap" data-t="today"><span class="bs-t">今日现场</span></div><div class="bs-people-w"><div class="bs-people-s mp-sx"><div class="bs-people">' +
      TODAY.map(function (r) {
        return '<div class="bs-p ' + (r.onSite ? 'is-on' : '') + '" data-t="p-' + r.eng.id + '"><div class="bs-ring">' + avatar(r.eng, 44) + '</div><span class="bs-p-n ellipsis">' + r.eng.name + '</span><span class="bs-p-s">' + r.stateText + '</span></div>';
      }).join('') + '</div></div></div></div>' +
      (person ? '<div class="bs-root"><div class="bs-mask" data-t="sheet-mask"></div><div class="bs-sheet"><div class="bs-handle"></div><div class="bs-sh-h">' + avatar(person.eng, 36) +
        '<span class="bs-sh-n">' + person.eng.name + '</span><div class="bs-sh-st ' + (person.onSite ? 'is-on' : '') + '"><div class="bs-sh-dot"></div>' + person.stateText + '</div></div>' +
        (person.recs.length ? '<div class="bs-sh-rows">' + person.recs.map(function (x, i) {
          return '<div class="bs-r bs-r-lg d-' + x.d + ' ' + (x.cur ? 'is-cur' : '') + '" data-t="rec-' + i + '"><span class="bs-a ellipsis">' + x.a + '</span><span class="bs-tm">' + x.t + '</span>' + (x.order ? ico('right', '#B4B4B9', 14) : '') + '</div>';
        }).join('') + '</div><div class="bs-sh-sum"><span>今天现场时间</span><span class="bs-sh-sum-v">' + person.total + '</span></div>'
          : '<div class="bs-sh-empty">' + person.empty + '</div>') + '</div></div>' : '') +
      '</div></div></div>' + (person ? '' : tabbar('Boss', 'home'));
  });

  /* ---------- 工单（pages/orders，总经理看到的和主管是同一张列表，只是右下角都是「查看详情」）。状态：status 状态页签 ---------- */
  var STATUS = [['Pending', '待认领', 3], ['Accepted', '待启动', 2], ['InProgress', '处理中', 4], ['OnHold', '暂停', 1], ['Submitted', '待验收', 2], ['Closed', '已闭环', 21], ['', '全部', 33]];
  var ORDERS = {
    Pending: [
      { id: 201, name: '无锡恒川精密机械有限公司', urgent: true, price: '未定价', pc: 'is-un', foot: '建单 许悦 · 现场 · 无锡市',
        nodes: [['k', '控制柜 HTC-200 · SH-20261208-001'], ['r', '发布，等人认领', '今天 07:30', 1]] },
      { id: 204, name: '常州瑞得化工有限公司', price: '未定价', pc: 'is-un', foot: '建单 陈静 · 远程 · 常州市',
        nodes: [['k', '高压反应釜 HTR-500 · SH-20261208-004'], ['b', '发布，等人认领', '今天 09:02', 1]] },
      { id: 205, name: '上海析微仪器有限公司', price: '未定价', pc: 'is-un', foot: '建单 林涛 · 现场 · 上海市',
        nodes: [['k', '平行反应器 HTP-6 · SH-20261207-006'], ['b', '发布，等人认领', '12-07 17:40', 1]] }
    ],
    InProgress: [
      { id: 101, name: '苏州启衡生物科技有限公司', urgent: true, price: '未定价', pc: 'is-un', foot: '建单 陈静 · 现场 · 苏州市',
        nodes: [['k', '高压反应釜 HTR-500 · SH-20261208-003'], ['gn', '周明认领', '今天 08:20'], ['gn', '到场', '今天 09:05'], ['b', '处理中', '', 1]] },
      { id: 102, name: '南京衡远检测中心', price: '未定价', pc: 'is-un', foot: '建单 林涛 · 现场 · 南京市',
        nodes: [['k', '平行反应器 HTP-6 · SH-20261203-002'], ['gn', '刘洋认领', '12-03 10:05'], ['gn', '到场', '今天 08:50'], ['b', '处理中', '', 1]] },
      { id: 103, name: '宁波海曙新能源有限公司', price: '保内免费', pc: 'is-free', foot: '建单 许悦 · 远程 · 宁波市',
        nodes: [['k', '控制柜 HTC-200 · SH-20261204-001'], ['gn', '赵磊认领', '12-04 14:10'], ['b', '远程处理中', '', 1]] },
      { id: 104, name: '合肥科峰材料研究所', price: '¥3,000', pc: '', foot: '建单 陈静 · 现场 · 合肥市',
        nodes: [['k', '高压反应釜 HTR-300 · SH-20261202-005'], ['gn', '周明认领', '12-02 09:40'], ['gn', '到场', '12-04 13:20'], ['b', '处理中', '', 1]] }
    ]
  };
  GUIDE.screen('boss-orders', function (s) {
    var status = s.status || 'Pending', cur = STATUS.filter(function (x) { return x[0] === status; })[0], items = ORDERS[status] || [];
    return '<div class="pg-orders">' + navBar('', false) + '<div class="page tabbar-space page-all">' +
      '<div class="oa-sticky" style="top:88px"><div class="oa-top"><div class="oa-title-w"><span class="oa-title">工单</span><span class="oa-total">' + cur[1] + ' ' + cur[2] + ' 张</span></div>' +
      '<div class="oa-ib" data-t="search">' + ico('search', '#1D1D1F', 17) + '</div><div class="oa-ib" data-t="filter">' + ico('sliders', '#1D1D1F', 17) + '</div></div>' +
      '<div class="oa-head"><div class="oa-kind"><div class="oa-kind-i is-on" data-t="kind-Repair">维修工单<span class="oa-kind-n">33</span></div><div class="oa-kind-i" data-t="kind-Install">安装调试<span class="oa-kind-n">4</span></div></div>' +
      '<div class="oa-st-s"><div class="oa-st" data-t="status-row">' + STATUS.map(function (f) {
        return '<div class="oa-st-i ' + (status === f[0] ? 'is-on' : '') + '" data-t="st-' + (f[0] || 'all') + '"><span>' + f[1] + '</span>' + (f[2] > 0 ? '<span class="oa-st-n">' + f[2] + '</span>' : '') + '</div>';
      }).join('') + '<div class="oa-st-end"></div></div></div></div></div>' +
      '<div class="oa-list">' + items.map(function (o) {
        return '<div class="oa-c" data-t="card-' + o.id + '"><div class="oa-h"><span class="oa-name ellipsis">' + o.name + '</span>' + (o.urgent ? '<span class="oa-ug">紧急</span>' : '') +
          '<span class="oa-price ' + o.pc + '">' + o.price + '</span></div><div class="oa-rows">' + o.nodes.map(function (n) {
            return '<div class="oa-r d-' + n[0] + ' ' + (n[3] ? 'is-cur' : '') + '"><span class="oa-a ellipsis">' + n[1] + '</span>' + (n[2] ? '<span class="oa-tm">' + n[2] + '</span>' : '') + '</div>';
          }).join('') + '</div><div class="oa-f"><span class="flex1 ellipsis">' + o.foot + '</span><div class="oa-go">查看详情' + ico('right', '#3D56C4', 16) + '</div></div></div>';
      }).join('') + '<div class="oa-more">没有更多了</div></div>' +
      '</div></div>' + tabbar('Boss', 'orders');
  });

  /* ---------- 工单详情（pages/order-detail，总经理：只有「进度 / 信息 / 附件资料」，底部没有任何按钮）：苏州启衡，周明正在现场 ---------- */
  GUIDE.screen('boss-detail', function () {
    var ticks = '', on = Math.round(34 * 2.5 / 4);
    for (var i = 0; i < 34; i++) {
      if (i === on) ticks += '<div class="eo-th"></div>';
      ticks += '<div class="eo-ti ' + (i < on ? 'is-on' : '') + '" style="opacity:' + (i < on ? (1 - (i / on) * 0.55).toFixed(2) : 1) + '"></div>';
    }
    var steps = [
      ['done', 'gn', 'orders', '认领', '周明 · 12月8日 08:20 认领'],
      ['done', 'tl', 'location', '到场', '12月8日 09:05 首次到场'],
      ['cur', 'or', 'edit', '处理', '现场 0:36 · 正在现场'],
      ['no', 'gy', 'check', '完工', '上传照片和签字件，主管验收']
    ];
    /* 进度时间线：[状态, 几点, 标题, 第二行, 标签, 标签字色, 标签底色] */
    var tl = [
      ['done', '08:12', '建单 · 紧急', '陈静 · 销售转报', '待认领', '#5E5E63', '#F1F1F3'],
      ['done', '08:20', '认领', '周明', '待启动', '#2A5DB8', '#E6EEFD'],
      ['done', '09:05', '到场打卡', '周明 · 距客户 85 m · 在范围内 · 查看照片', '处理中', '#9A5B00', '#FDF0DC'],
      ['current', '', '现场处理中', '今日已计 0:36，离场打卡后计入', '当前', '#3D56C4', '#EEF1FE'],
      ['future', '', '提交完工', '工程师上传处理照片和客户签字件', '待验收', '#AEAEB2', ''],
      ['future', '', '主管验收', '资料齐全后确认闭环', '已闭环', '#AEAEB2', '']
    ];
    return '<div class="pg-order-detail">' + navBar('SH-20261208-003', true) + '<div class="page od">' +
      '<div class="eh"><div class="eh-nm">苏州启衡生物科技有限公司</div><div class="eh-tg">' + urgency('Urgent', true) +
      '<span class="eh-chip is-bl">现场</span><span class="eh-chip">高压反应釜 HTR-500</span></div>' +
      '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">江苏省苏州市工业园区星湖街 218 号</span></div></div>' +
      '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-or">' + ico('flash', '#FFFFFF', 15) + '</div>' +
      '<span class="eo-t">总进度 · <span class="eo-tb">处理中</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
      '<div class="eo-tk">' + ticks + '</div><div class="eo-ft"><span class="flex1 ellipsis">正在现场 · 累计 0:36</span><span class="eo-n">2 / 4</span></div></div>' +
      '<div class="es-sec">处理步骤</div>' + steps.map(function (x, i) {
        return '<div class="es is-' + x[0] + '"><div class="es-l"><div class="es-c">' +
          (x[0] === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : x[0] === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
          '</div>' + (i < 3 ? '<div class="es-ln"></div>' : '') + '</div>' +
          '<div class="es-cd"><div class="es-rg is-' + x[1] + '"><div class="es-rg-in">' + ico(x[2], '#FFFFFF', 14) + '</div></div>' +
          '<div class="es-g"><div class="es-a">' + x[3] + '</div><div class="es-b">' + x[4] + '</div></div></div></div>';
      }).join('') +
      '<div class="od-head od-head-slim" data-t="head"><div class="od-grid">' +
      '<div class="od-cell"><div class="od-cell-label">服务价格</div><div class="od-cell-num muted-3 unpriced">未定价</div></div>' +
      '<div class="od-cell"><div class="od-cell-label">累计现场工时</div><div class="od-cell-num">0:36</div></div>' +
      '<div class="od-cell"><div class="od-cell-label">销售</div><div class="row od-creator">' + avatar({ name: '陈静' }, 22) + '<span class="od-creator-name ellipsis">陈静</span></div></div>' +
      '</div></div>' +
      '<div class="od-tabs" data-t="tabs">' + [['progress', '进度'], ['info', '信息'], ['files', '附件资料']].map(function (t, i) {
        return '<div class="od-tab ' + (i === 0 ? 'on' : '') + '" data-t="dt-' + t[0] + '">' + t[1] + '</div>';
      }).join('') + '</div>' +
      '<div class="od-main"><div class="fo warn"><div class="fo-row"><div class="fo-mk warn">!</div><span class="fo-t">现场维修登记表（签字版）</span><span class="fo-r">未上传</span></div>' +
      '<div class="fo-tip">客户签字后拍照上传；提交完工前必须有</div></div>' +
      '<div class="od-card od-progress" data-t="timeline"><div class="otl-day is-first">12月8日 周二</div>' + tl.map(function (x, i) {
        return '<div class="otl-row is-' + x[0] + ' is-major"><span class="otl-hm num-font">' + x[1] + '</span><div class="otl-rail">' +
          '<div class="otl-dot" style="' + (x[0] === 'done' ? 'background:' + x[5] + ';' : '') + '"></div>' + (i < tl.length - 1 ? '<div class="otl-line"></div>' : '') + '</div>' +
          '<div class="otl-body"><div class="otl-head"><span class="otl-title">' + x[2] + '</span>' +
          '<span class="otl-tag ' + (x[6] ? '' : 'is-plain') + '" style="color:' + x[5] + ';' + (x[6] ? 'background:' + x[6] + ';' : '') + '">' + x[4] + '</span></div>' +
          '<div class="otl-meta ">' + x[3] + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="od-note" data-t="note">总经理可查看进度和全部记录；改派、作废、定价、补录由售后主管操作。</div></div>' +
      '<div class="safe-bottom"></div></div></div>';
  });

  /* ---------- 统计（pages/extra，总经理视角：比主管多「销售」「收费」）。状态：month 11 | 12；tab ---------- */
  var OV = {
    12: { created: 9, diff: '比上月 -15', diffDown: true, closed: 4, rate: '闭环率 44%', avg: '2.6', avgDiff: '比上月快 0.4 天', avgSlow: false, hours: '81',
      weeks: [['1–7 日', 6], ['8–14 日', 3, 1], ['15–21 日', 0], ['22–31 日', 0]], onsite: 6, remote: 2, factory: 1 },
    11: { created: 24, diff: '比上月 +3', diffDown: false, closed: 22, rate: '闭环率 92%', avg: '3', avgDiff: '比上月慢 0.2 天', avgSlow: true, hours: '386',
      weeks: [['1–7 日', 5], ['8–14 日', 7], ['15–21 日', 6], ['22–30 日', 6]], onsite: 15, remote: 6, factory: 3 }
  };
  var PEOPLE = [[ENG[0], '3 张 · 40 小时', 1, 2, 5], [ENG[1], '2 张 · 24 小时', 0, 2, 4], [ENG[2], '2 张 · 18 小时', 1, 1, 3]];
  var SALES = [[{ name: '陈静' }, '¥12,800', 4, 2, 2, 6], [{ name: '林涛' }, '¥9,600', 3, 1, 2, 8], [{ name: '许悦' }, '¥6,000', 2, 1, 1, 4]];
  var TOP = [
    ['苏州启衡生物科技有限公司', 2, '高压反应釜 HTR-500', 1, 1], ['合肥科峰材料研究所', 1, '高压反应釜 HTR-300', 0, 1],
    ['南京衡远检测中心', 1, '平行反应器 HTP-6', 0, 1], ['温州立信制药有限公司', 1, '平行反应器 HTP-6', 1, 0]
  ];
  var CHARGES = [
    ['苏州启衡生物科技有限公司', '¥9,800', '', 'SH-20261201-002 · 高压反应釜 HTR-500', '12-03 16:20'],
    ['杭州沐禾新材料有限公司', '¥6,000', '', 'SH-20261201-003 · 控制柜 HTC-200', '12-04 11:05'],
    ['绍兴天成新材料有限公司', '¥6,000', '', 'SH-20261203-004 · 控制柜 HTC-200', '12-05 10:40'],
    ['镇江朗科化学有限公司', '¥3,600', '', 'SH-20261201-005 · 高压反应釜 HTR-500', '12-03 09:30'],
    ['合肥科峰材料研究所', '¥3,000', '', 'SH-20261202-005 · 高压反应釜 HTR-300', '12-04 15:30'],
    ['宁波海曙新能源有限公司', '不收费', 'is-free', 'SH-20261204-001 · 控制柜 HTC-200', '12-04 14:30']
  ];
  function stRow(d, a, tm, cur) {
    return '<div class="st-r d-' + d + (cur ? ' is-cur' : '') + '"><span class="st-a' + (tm == null ? ' ellipsis' : '') + '">' + a + '</span>' + (tm == null ? '' : '<span class="st-tm">' + tm + '</span>') + '</div>';
  }
  GUIDE.screen('boss-stats', function (s) {
    var month = s.month || 12, tab = s.tab || 'overview', ov = OV[month], isCurrent = month === 12, body;
    if (tab === 'overview') {
      var max = Math.max.apply(null, ov.weeks.map(function (w) { return w[1]; }).concat([1]));
      body = '<div class="st-body"><div class="st-4">' +
        '<div class="st-4c"><div class="st-big">' + ov.created + '</div><div class="st-lbl">新建工单<span class="st-diff ' + (ov.diffDown ? 'is-down' : '') + '">' + ov.diff + '</span></div></div>' +
        '<div class="st-4c st-4l"><div class="st-big">' + ov.closed + '</div><div class="st-lbl">已闭环<span class="st-diff">' + ov.rate + '</span></div></div>' +
        '<div class="st-4c st-4t"><div class="st-big">' + ov.avg + '<span class="st-unit">天</span></div><div class="st-lbl">平均闭环用时<span class="st-diff ' + (ov.avgSlow ? 'is-down' : '') + '">' + ov.avgDiff + '</span></div></div>' +
        '<div class="st-4c st-4l st-4t"><div class="st-big">' + ov.hours + '<span class="st-unit">小时</span></div><div class="st-lbl">现场工时合计</div></div></div>' +
        '<div class="st-sec" data-t="weeks"><div class="st-bar"></div>每周新工单</div><div class="st-wk">' + ov.weeks.map(function (w) {
          return '<div class="st-wk-c ' + (w[2] ? 'is-cur' : '') + '"><span class="st-wk-n">' + w[1] + '</span><div class="st-wk-b" style="height:' + (Math.max(8, Math.round(w[1] / max * 150)) / 2) + 'px"></div><span class="st-wk-l">' + w[0] + '</span></div>';
        }).join('') + '</div>' +
        '<div class="st-sec"><div class="st-bar"></div>服务方式</div><div class="st-prop"><div class="st-prop-a" style="flex:' + ov.onsite + '"></div><div class="st-prop-b" style="flex:' + ov.remote + '"></div><div class="st-prop-c" style="flex:' + ov.factory + '"></div></div>' +
        '<div class="st-lg" data-t="legend"><div class="st-lg-i"><div class="st-lg-d st-prop-a"></div>现场 <span class="st-lg-n">' + ov.onsite + '</span></div><div class="st-lg-i"><div class="st-lg-d st-prop-b"></div>远程 <span class="st-lg-n">' + ov.remote + '</span></div>' +
        '<div class="st-lg-i"><div class="st-lg-d st-prop-c"></div>返厂 <span class="st-lg-n">' + ov.factory + '</span></div></div></div>';
    } else if (tab === 'people') {
      body = '<div class="st-list">' + PEOPLE.map(function (p) {
        return '<div class="st-card"><div class="st-card-h">' + avatar(p[0], 24) + '<span class="st-card-n ellipsis">' + p[0].name + '</span><span class="st-card-v">' + p[1] + '</span></div><div class="st-rows">' +
          stRow('gn', '已闭环', p[2] + ' 张') + stRow('a', '进行中', p[3] + ' 张') + stRow('k', '出差天数', p[4] + ' 天') + '</div></div>';
      }).join('') + '</div>';
    } else if (tab === 'sales') {
      body = '<div class="st-list">' + SALES.map(function (p) {
        return '<div class="st-card"><div class="st-card-h">' + avatar(p[0], 24) + '<span class="st-card-n ellipsis">' + p[0].name + '</span><span class="st-card-v">' + p[1] + '</span></div><div class="st-rows">' +
          stRow('b', '提的工单', p[2] + ' 张') + stRow('gn', '已闭环', p[3] + ' 张') + stRow('a', '收费工单', p[4] + ' 张') + stRow('k', '客户', p[5] + ' 家') + '</div></div>';
      }).join('') + '</div>';
    } else if (tab === 'customers') {
      body = '<div class="st-list"><div class="st-card"><div class="st-3">' +
        '<div class="st-3c"><div class="st-mid">8<span class="st-unit">家</span></div><div class="st-lbl">本月报修的客户</div></div>' +
        '<div class="st-3c st-3l"><div class="st-mid">2<span class="st-unit">家</span></div><div class="st-lbl">新客户</div></div>' +
        '<div class="st-3c st-3l"><div class="st-mid">1<span class="st-unit">家</span></div><div class="st-lbl">报修两次以上</div></div></div></div>' +
        TOP.map(function (c, i) {
          return '<div class="st-card"><div class="st-card-h"><span class="st-no ' + (i < 1 ? 'is-top' : '') + '">' + (i + 1) + '</span><span class="st-card-n ellipsis">' + c[0] + '</span><span class="st-card-v">' + c[1] + ' 张</span></div><div class="st-rows">' +
            stRow('k', c[2]) + stRow('gn', '已闭环', c[3] + ' 张') + (c[4] ? stRow('a', '进行中', c[4] + ' 张') : '') + '</div></div>';
        }).join('') + '</div>';
    } else {
      body = '<div class="st-list"><div class="st-card"><div class="st-hero"><div class="st-hero-v">¥28,400<span class="st-unit">已定价收费</span></div><span class="st-diff is-down">比上月 -¥13,200</span></div>' +
        '<div class="st-3 st-3-top"><div class="st-3c"><div class="st-mid">5<span class="st-unit">张</span></div><div class="st-lbl">收费工单</div></div>' +
        '<div class="st-3c st-3l"><div class="st-mid">2<span class="st-unit">张</span></div><div class="st-lbl">保内免费</div></div>' +
        '<div class="st-3c st-3l"><div class="st-mid">2<span class="st-unit">张</span></div><div class="st-lbl">还没定价</div></div></div></div>' +
        CHARGES.map(function (c, i) {
          return '<div class="st-card" data-t="charge-' + i + '"><div class="st-card-h"><span class="st-card-n ellipsis">' + c[0] + '</span><span class="st-card-v ' + c[2] + '">' + c[1] + '</span></div><div class="st-rows">' +
            stRow('k', c[3]) + '<div class="st-r d-gn "><span class="st-a ellipsis">已定价</span><span class="st-tm">' + c[4] + '</span></div></div></div>';
        }).join('') + '</div>';
    }
    return '<div class="pg-extra">' + navBar('', false) + '<div class="page tabbar-space">' +
      '<div class="ex-pin" style="top:88px"><div class="ex-top"><div class="flex1"><div class="ex-title">统计</div><div class="ex-sub">工单、工时和收费，按月看</div></div></div>' +
      '<div class="ex-pin-b"><div class="st-head"><div class="st-mo"><span class="st-mo-t">2026 年 ' + month + ' 月</span>' +
      '<div class="st-mo-b" data-t="prev">' + ico('arrow-left', '#1D1D1F', 16) + '</div><div class="st-mo-b ' + (isCurrent ? 'is-off' : '') + '" data-t="next">' + ico('right', '#1D1D1F', 16) + '</div></div>' +
      '<div class="st-tabs">' + [['overview', '概览'], ['people', '人员'], ['sales', '销售'], ['customers', '客户'], ['charge', '收费']].map(function (t) {
        return '<div class="st-tab ' + (tab === t[0] ? 'is-on' : '') + '" data-t="st-' + t[0] + '">' + t[1] + '</div>';
      }).join('') + '</div></div></div></div>' +
      '<div class="ex-sheet">' + body + '</div></div></div>' + tabbar('Boss', 'extra-stats');
  });

  /* ---------- 客户（pages/extra，总经理视角：全公司的客户，可以按销售筛）。状态：owner = 销售的名字 ---------- */
  var CUSTOMERS = [
    ['苏州启衡生物科技有限公司', 3, 6, '¥21,400', '陈静'], ['南京衡远检测中心', 2, 4, '¥9,600', '林涛'], ['无锡恒川精密机械有限公司', 1, 2, '¥0', '许悦'],
    ['合肥科峰材料研究所', 2, 3, '¥7,800', '陈静'], ['上海析微仪器有限公司', 4, 7, '¥32,000', '林涛'], ['常州瑞得化工有限公司', 1, 1, '¥0', '陈静'],
    ['杭州沐禾新材料有限公司', 2, 5, '¥12,600', '林涛'], ['宁波海曙新能源有限公司', 1, 2, '¥0', '许悦'], ['温州立信制药有限公司', 2, 3, '¥6,000', '陈静'],
    ['嘉兴博远电子有限公司', 1, 2, '¥4,800', '林涛'], ['绍兴天成新材料有限公司', 1, 1, '¥6,000', '许悦'], ['镇江朗科化学有限公司', 2, 4, '¥15,200', '林涛'],
    ['扬州国润生物技术有限公司', 1, 1, '¥0', '陈静'], ['南通江海高分子材料有限公司', 3, 5, '¥18,900', '林涛'], ['徐州中矿研究院', 1, 2, '¥3,200', '林涛'],
    ['泰州康源医药科技有限公司', 1, 1, '¥2,400', '陈静'], ['湖州长兴电池材料有限公司', 2, 2, '¥5,600', '许悦'], ['盐城东方化工有限公司', 1, 3, '¥8,400', '林涛']
  ];
  GUIDE.screen('boss-customers', function (s) {
    var owner = s.owner || '', list = CUSTOMERS.filter(function (c) { return !owner || c[4] === owner; });
    var count = function (n) { return CUSTOMERS.filter(function (c) { return c[4] === n; }).length; };
    return '<div class="pg-extra">' + navBar('', false) + '<div class="page tabbar-space">' +
      '<div class="ex-pin" style="top:88px"><div class="ex-top"><div class="flex1"><div class="ex-title">客户</div><div class="ex-sub">全公司 · ' + CUSTOMERS.length + ' 家</div></div></div>' +
      '<div class="ex-pin-b"><div class="ex-search-w"><div class="ex-search" data-t="search">' + ico('search', '#8A8A8E', 18) + '<div class="ex-search-i"><span class="ex-ph">搜客户名、联系人、项目编号</span></div></div>' +
      '<div class="ex-own-s mp-sx"><div class="ex-own">' + [['', '全部', CUSTOMERS.length], ['陈静', '陈静', count('陈静')], ['林涛', '林涛', count('林涛')], ['许悦', '许悦', count('许悦')]].map(function (o) {
        return '<div class="ex-own-i ' + (owner === o[0] ? 'is-on' : '') + '" data-t="own-' + (o[0] || 'all') + '">' + o[1] + '<span class="ex-own-n">' + o[2] + '</span></div>';
      }).join('') + '</div></div></div></div></div>' +
      '<div class="ex-sheet"><div class="ex-list">' + list.map(function (c, i) {
        return '<div class="cu-row" data-t="cu-' + i + '"><div class="cu-tile">' + c[0].slice(0, 1) + '</div><div class="flex1"><div class="cu-name ellipsis">' + c[0] + '</div>' +
          '<div class="cu-sub ellipsis">设备 ' + c[1] + ' 台 · 报修 ' + c[2] + ' 次 · 累计 ' + c[3] + '</div></div><span class="cu-tag is-owner">' + c[4] + '</span>' + ico('right', '#B4B4B9', 16) + '</div>';
      }).join('') + '</div></div></div></div>' + tabbar('Boss', 'extra-customers');
  });
})();
