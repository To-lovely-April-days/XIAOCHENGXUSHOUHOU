/* 售后工程师 · 画面（一）：首页、工单大厅、刚认领的工单详情 */
var ME = { name: '周明', surname: '周' };
var HALL = [
  { id: 1, name: '苏州启衡生物科技有限公司', urgent: true, time: '12 分钟前', device: '高压反应釜 HTR-500', symptom: '升温到 180℃ 左右就不再加热，面板报 E03', place: '现场 · 苏州市', no: 'SH-20261208-003', addr: '江苏省苏州市工业园区星湖街 218 号' },
  { id: 2, name: '南京衡远检测中心', urgent: false, time: '1 小时前', device: '平行反应器 HTP-6', symptom: '3 号位搅拌有异响，转速上不去', place: '现场 · 南京市' },
  { id: 3, name: '杭州沐禾新材料有限公司', urgent: false, time: '昨天', device: '控制柜 HTC-200', symptom: '触摸屏偶尔黑屏，重启后恢复', place: '远程 · 杭州市' }
];


  /* 首页（pages/home + components/home-engineer）：现在手上没有单 */
GUIDE.screen('eng-home', function () {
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
      '<div class="fbtn">' + ico('sliders', '#1D1D1F', 18) + '筛选</div></div>' +
      '</div></div><div class="list"><div class="state-box">这一组暂时没有工单</div></div></div>' +
      '</div></div>' + tabbar('Engineer', 'home');
});

  /* 工单大厅（pages/orders，工程师） */
GUIDE.screen('eng-hall', function (s) {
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
          '<img class="hl-claim" alt="认领" data-t="claim-' + o.id + '" src="' + ASSET['ui/claim.svg'] + '"></div>';
      }).join('') + '</div></div></div></div>' + tabbar('Engineer', 'orders') +
      (s.modal ? WX.modal('认领工单', '确认认领「' + HALL[0].name + '」？认领后由你负责跟进至闭环。', '认领') : '') +
      (s.toast === 'loading' ? WX.toast('loading', '认领中') : s.toast === 'ok' ? WX.toast('ok', '认领成功') : '');
});
