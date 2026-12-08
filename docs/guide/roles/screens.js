/* 画面：类名、层级和小程序的 wxml 一一对应（样式是从真实的 wxss 转出来的）。演示里的人名、客户都是编的。 */
var ME = { name: '周明', surname: '周' };
function h(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function ico(name, color, size) {
  return '<span class="cp-ui-icon"><img class="ui-icon" alt="" src="' + mpIcon(name, color) + '" style="width:' + size + 'px;height:' + size + 'px"></span>';
}
function avatar(u, size) {
  return '<span class="cp-avatar"><div class="avatar" style="width:' + size + 'px;height:' + size + 'px;background:#ECECEA;color:#3A3A3C;font-size:' + (size * 0.42) + 'px"><span>' + h(u.surname || u.name.charAt(0)) + '</span></div></span>';
}
function urgency(u, md) {
  var m = { Urgent: ['紧急', '#FBEDEE', '#C81E2B'], Normal: ['一般', '#F0F0EE', '#3A3A3C'] }[u];
  return '<span class="cp-urgency-tag"><span class="urgency-tag ' + (md ? 'md' : '') + '" style="background:' + m[1] + ';color:' + m[2] + '">' + m[0] + '</span></span>';
}
var WX = {
  status: function () {
    return '<div class="wx-status"><span>9:41</span><span></span></div><div class="wx-capsule"><i class="d"></i><i class="l"></i><i class="o"></i></div>';
  },
  modal: function (title, text, ok) {
    return '<div class="wx-mask"><div class="wx-modal"><h4>' + title + '</h4><p>' + text + '</p><div class="bt"><div>取消</div><div data-t="modal-ok">' + ok + '</div></div></div></div>';
  },
  toast: function (kind, text) {
    var svg = kind === 'loading'
      ? '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M20 5a15 15 0 1 1-15 15" /></svg>'
      : '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21l8 8 16-17" /></svg>';
    return '<div class="wx-toast ' + kind + '">' + svg + text + '</div>';
  }
};
function navBar(title, back) {
  return '<div class="cp-nav-bar"><div style="height:88px"></div><div class="nav nav-fixed" style="padding-top:44px;background:#F6F6F4;color:#1D1D1F"><div class="nav-bar" style="height:44px">' +
    '<div class="nav-side nav-left" style="width:97px">' + (back ? '<div class="nav-back" data-t="back"><img class="nav-back-icon" alt="" src="' + mpIcon('back', '#1D1D1F') + '"></div>' : '') + '</div>' +
    '<div class="nav-title">' + (title ? '<span class="ellipsis">' + h(title) + '</span>' : '') + '</div><div class="nav-side nav-right" style="width:97px"></div></div></div></div>';
}
/** 工程师的底部菜单：首页 / 大厅 / ＋新建 / 工时 / 我的 */
function tabbar(on) {
  var items = [['home', '首页', 'home'], ['orders', '大厅', 'orders'], ['create', '新建', 'plus'], ['hours', '工时', 'clock'], ['me', '我的', 'user']];
  return '<div class="cp-tabbar"><div class="tabbar">' + items.map(function (t) {
    if (t[0] === 'create') {
      return '<div class="tab tab-center" data-t="tab-create"><div class="center-btn" style="background:#1D1D1F;box-shadow:0 4px 12px rgba(0,0,0,.22)"><img class="center-icon" alt="" src="' + mpIcon('plus', '#FFFFFF') + '"></div>' +
        '<span class="label label-center" style="color:#1D1D1F">新建</span></div>';
    }
    var sel = on === t[0];
    return '<div class="tab" data-t="tab-' + t[0] + '"><div class="icon-box"><img class="icon" alt="" src="' + (sel ? mpIcon(t[2] + '-fill', '#5B77F0') : mpIcon(t[2], '#8A8A8E')) + '"></div>' +
      '<span class="label ' + (sel ? 'on' : '') + '">' + t[1] + '</span></div>';
  }).join('') + '</div></div>';
}

var HALL = [
  { id: 1, name: '苏州启衡生物科技有限公司', urgent: true, time: '12 分钟前', device: '高压反应釜 HTR-500', symptom: '升温到 180℃ 左右就不再加热，面板报 E03', place: '现场维修 · 苏州市', no: 'SH-20261208-003', addr: '江苏省苏州市工业园区星湖街 218 号' },
  { id: 2, name: '南京衡远检测中心', urgent: false, time: '1 小时前', device: '平行反应器 HTP-6', symptom: '3 号位搅拌有异响，转速上不去', place: '现场维修 · 南京市' },
  { id: 3, name: '杭州沐禾新材料有限公司', urgent: false, time: '昨天', device: '控制柜 HTC-200', symptom: '触摸屏偶尔黑屏，重启后恢复', place: '远程支持 · 杭州市' }
];

var SCREENS = {
  /* 首页（pages/home + components/home-engineer）：现在手上没有单 */
  home: function () {
    return '<div class="pg-home"><div class="page tabbar-space">' +
      '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
      '<div class="head-avatar">' + avatar(ME, 36) + '</div><div class="head-text"><div class="head-name ellipsis">' + ME.name + '</div><div class="head-sub ellipsis">12月8日 周二</div></div></div></div></div>' +
      '<div class="cp-home-engineer"><div class="he-pin" style="top:88px"><div class="sheet-top">' +
      '<div class="ban"><div class="ht"><div class="ht-t ellipsis">现在没有进行中的工单</div><div class="ht-s">大厅有 3 张单等人认领，其中 1 张紧急，可以去认领</div></div>' +
      '<div class="acts"><div class="btn pri" data-t="to-hall">去认领</div><div class="btn">新建工单</div></div></div>' +
      '<div class="tabs-scroll"><div class="tabs">' + [['进行中', 0, 1], ['待验收', 0], ['已闭环', 0], ['已退出', 0], ['全部', 0]].map(function (g) {
        return '<div class="tab-i ' + (g[2] ? 'on' : '') + '">' + g[0] + '<span class="tab-n">' + g[1] + '</span></div>';
      }).join('') + '</div></div>' +
      '<div class="tools"><div class="inp">' + ico('search', '#8A8A8E', 18) + '<div class="inp-in"><span class="inp-ph">搜索客户、单号、设备</span></div></div>' +
      '<div class="fbtn">' + ico('sliders', '#1D1D1F', 18) + '全部类型</div></div>' +
      '</div></div><div class="list"><div class="state-box">这一组暂时没有工单</div></div></div>' +
      '</div></div>' + tabbar('home');
  },

  /* 工单大厅（pages/orders，工程师） */
  hall: function (s) {
    var filter = s.filter || 'all';
    var list = HALL.filter(function (o) { return filter === 'all' || (filter === 'urgent' && o.urgent) || (filter === 'onsite' && o.place.indexOf('现场') === 0) || (filter === 'remote' && o.place.indexOf('远程') === 0); });
    var counts = { all: 3, urgent: 1, onsite: 2, remote: 1 };
    return '<div class="pg-orders">' + navBar('', false) + '<div class="page tabbar-space">' +
      '<div class="hl-pin" style="top:88px"><div class="hl-top"><div class="flex1"><div class="hl-title">工单大厅</div><div class="hl-sub">3 张待认领 · 认领后由本人负责跟进至闭环</div></div></div>' +
      '<div class="hl-pin-b"><div class="hl-tabs">' + [['all', '全部'], ['urgent', '紧急'], ['onsite', '现场'], ['remote', '远程']].map(function (f) {
        return '<div class="hl-tab ' + (filter === f[0] ? 'on' : '') + '" data-t="f-' + f[0] + '">' + f[1] + '<span class="hl-tab-n">' + counts[f[0]] + '</span></div>';
      }).join('') + '</div></div></div>' +
      '<div class="hl-sheet"><div class="hl-list">' + list.map(function (o) {
        return '<div class="hl-c" data-t="card-' + o.id + '"><div class="flex1"><div class="hl-h"><span class="hl-n ellipsis">' + o.name + '</span>' +
          (o.urgent ? '<span class="hl-ug">紧急</span>' : '') + '<span class="hl-time">' + o.time + '</span></div>' +
          '<div class="hl-rows"><div class="hl-r k"><span class="ellipsis">' + o.device + '</span></div>' +
          '<div class="hl-r ' + (o.urgent ? 'ug' : '') + '"><span class="ellipsis">' + o.symptom + '</span></div>' +
          '<div class="hl-r"><span class="ellipsis">' + o.place + '</span></div></div></div>' +
          '<img class="hl-claim" alt="认领" data-t="claim-' + o.id + '" src="' + ASSET.claim + '"></div>';
      }).join('') + '</div></div></div></div>' + tabbar('orders') +
      (s.modal ? WX.modal('认领工单', '确认认领「' + HALL[0].name + '」？认领后由你负责跟进至闭环。', '认领') : '') +
      (s.toast === 'loading' ? WX.toast('loading', '认领中') : s.toast === 'ok' ? WX.toast('ok', '认领成功') : '');
  },

  /* 工单详情（pages/order-detail）：刚认领，待启动 */
  detail: function () {
    var o = HALL[0], ticks = '', on = Math.round(34 * 1.5 / 4);
    for (var i = 0; i < 34; i++) {
      if (i === on) ticks += '<div class="eo-th"></div>';
      ticks += '<div class="eo-ti ' + (i < on ? 'is-on' : '') + '" style="opacity:' + (i < on ? (1 - (i / on) * 0.55).toFixed(2) : 1) + '"></div>';
    }
    var steps = [
      ['done', 'gn', 'orders', '认领', '周明 · 负责人'],
      ['cur', 'or', 'location', '到场', '等工程师上门，到场打卡'],
      ['no', 'gy', 'edit', '处理', '现场维修，离场打卡计工时'],
      ['no', 'gy', 'check', '完工', '上传照片和签字件，主管验收']
    ];
    return '<div class="pg-order-detail">' + navBar(o.no, true) + '<div class="page od">' +
      '<div class="eh"><div class="eh-nm">' + o.name + '</div><div class="eh-tg">' + urgency('Urgent', true) +
      '<span class="eh-chip is-bl">现场维修</span><span class="eh-chip">' + o.device + '</span></div>' +
      '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + o.addr + '</span></div></div>' +
      '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-bl">' + ico('clock', '#FFFFFF', 15) + '</div>' +
      '<span class="eo-t">总进度 · <span class="eo-tb">待启动</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
      '<div class="eo-tk">' + ticks + '</div><div class="eo-ft"><span class="flex1 ellipsis">等工程师上门</span><span class="eo-n">1 / 4</span></div></div>' +
      '<div class="es-sec">处理步骤</div>' + steps.map(function (x, i) {
        return '<div class="es is-' + x[0] + '"><div class="es-l"><div class="es-c">' +
          (x[0] === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : x[0] === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
          '</div>' + (i < 3 ? '<div class="es-ln"></div>' : '') + '</div>' +
          '<div class="es-cd"><div class="es-rg is-' + x[1] + '"><div class="es-rg-in">' + ico(x[2], '#FFFFFF', 14) + '</div></div>' +
          '<div class="es-g"><div class="es-a">' + x[3] + '</div><div class="es-b">' + x[4] + '</div></div></div></div>';
      }).join('') +
      '<div class="od-head od-head-slim"><div class="od-grid">' +
      '<div class="od-cell"><div class="od-cell-label">维修类型</div><div class="od-cell-text">现场维修</div></div>' +
      '<div class="od-cell"><div class="od-cell-label">销售</div><div class="row od-creator">' + avatar({ name: '陈静' }, 22) + '<span class="od-creator-name ellipsis">陈静</span></div></div>' +
      '</div></div></div></div>';
  }
};
