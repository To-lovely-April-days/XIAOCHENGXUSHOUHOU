/*
 * 售后工程师 · 画面（四）：申请补卡（v2.32）。画面名前缀 eng4-。
 * 接着「看我的工时」那一段：12月22日 回头看这个月，12月15日 在无锡瑞柏那张单（SH-20261214-001）09:05 到场后忘了打离场卡。
 * 结构和文字照 pages/order-detail/index.wxml 的 iss-card / od-supp / nb-card，以及 index.js 的 buildIssues / buildRequests / buildDays。
 * 全部包在一个函数里，免得和别的 screens 文件里的名字撞；e2Ticks / e2Val / e2Picker / e2Photo / ME 是画面（一）（二）里现成的。
 */
(function () {
  var REASON = '手机没电了，大约 17:30 离开现场';
  var REQ_TEXT = '补卡：12月15日 09:05 到场，离场补成 17:30。原因：' + REASON;
  var REPLY = '客户说你 16 点左右就走了，核对一下再提';
  var O = { no: 'SH-20261214-001', name: '无锡瑞柏化工有限公司', dev: '平行反应器 HTP-6', addr: '江苏省无锡市新吴区锡兴路 58 号' };

  function kv(rows) {
    return rows.map(function (r, i) {
      return '<div class="od-kv ' + (i === 0 ? 'first' : '') + '"><span class="od-kv-label">' + r[0] + '</span><span class="od-kv-value">' + r[1] + '</span></div>';
    }).join('');
  }
  /** 打卡记录里的一天。entries: [[到场|离场, 时间, 说明, 说明的颜色, 右边的工时, 圆点, 时间的颜色, 有没有照片]] */
  function dayCard(title, sub, subCls, dur, entries, id) {
    return '<div class="od-card od-day mt-card"' + (id ? ' data-t="' + id + '"' : '') + '><div class="od-day-head"><div class="flex1"><div class="od-day-title">' + title + '</div>' +
      '<div class="od-day-sub num-font ' + subCls + '">' + sub + '</div></div><span class="od-day-dur num-font">' + dur + '</span>' +
      '<div class="od-day-arrow open">' + ico('down', '#AEAEB2', 16) + '</div></div><div class="od-day-body">' + entries.map(function (e, i) {
        return '<div class="od-entry"><div class="od-rail"><div class="od-entry-dot ' + (e[5] || '') + '"></div>' + (i < entries.length - 1 ? '<div class="od-entry-line"></div>' : '') + '</div>' +
          '<div class="od-entry-body"><div class="od-entry-kind">' + e[0] + ' <span class="od-entry-time num-font ' + (e[6] || '') + '">' + e[1] + '</span></div>' +
          '<div class="od-entry-note ' + (e[3] || '') + '">' + e[2] + '</div></div>' +
          '<div class="od-entry-side">' + (e[4] ? '<span class="od-entry-dur num-font ' + (e[4] === '—' ? 'muted-3' : '') + '">' + e[4] + '</span>' : '') +
          (e[7] ? e2Photo('od-thumb', e[0] + '<br>照片') : '') + '</div></div>';
      }).join('') + '</div></div>';
  }

  /**
   * 工单详情（工程师视角，处理中）。
   * s.st：''（缺卡，还没申请）| 'wait'（申请了，等主管审批）| 'ok'（主管同意，卡补上了）| 'no'（被驳回，还是缺卡）
   * s.tab：info（默认）| punch；s.supp 展开了申请表单；s.suppTime / s.reason 表单里填的；s.pick = [时, 分] 微信的时间滚轮；s.toast = [种类, 文字]
   */
  GUIDE.screen('eng4-detail', function (s) {
    var st = s.st || '', ok = st === 'ok', tab = s.tab || 'info', hrs = ok ? '13:10' : '4:45';
    var steps = [['done', 'gn', 'orders', '认领', '周明 · 12月14日 10:20 认领'], ['done', 'tl', 'location', '到场', '12月15日 09:05 首次到场'],
      ['cur', 'or', 'edit', '处理', '现场 ' + hrs + ' · 当前不在现场'], ['no', 'gy', 'check', '完工', '上传照片和签字件，主管验收']];
    var top = '<div class="eh"><div class="eh-nm">' + O.name + '</div><div class="eh-tg">' + urgency('Normal', true) +
      '<span class="eh-chip is-bl">现场</span><span class="eh-chip">' + O.dev + '</span></div>' +
      '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + O.addr + '</span></div></div>' +
      '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-or">' + ico('flash', '#FFFFFF', 15) + '</div>' +
      '<span class="eo-t">总进度 · <span class="eo-tb">处理中</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
      '<div class="eo-tk">' + e2Ticks(2.5 / 4) + '</div><div class="eo-ft"><span class="flex1 ellipsis">累计现场 ' + hrs + '</span><span class="eo-n">2 / 4</span></div></div>' +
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
      '<div class="od-cell"><div class="od-cell-label">销售</div><div class="row od-creator">' + avatar({ name: '陈静' }, 22) + '<span class="od-creator-name ellipsis">陈静</span></div></div>' +
      '</div></div>';

    /* 缺离场卡：画成一条没走完的线。自己的缺卡、还没申请的，右边是「申请补卡」 */
    var iss = '';
    if (!ok) {
      var wait = st === 'wait', open = !!s.supp && !wait;
      iss = '<div class="iss-card" data-t="miss"><div class="iss-hd"><span class="iss-day">12月15日</span><span class="iss-who">周明</span><span class="iss-tag">缺离场卡</span></div>' +
        '<div class="iss-range"><div class="iss-t"><span class="iss-t-b num-font">09:05</span><span class="iss-t-s">到场</span></div>' +
        '<div class="iss-ln"><div class="iss-ln-a"></div><div class="iss-ln-b"></div></div>' +
        '<div class="iss-t is-miss"><span class="iss-t-b num-font">--:--</span><span class="iss-t-s">离场</span></div>' +
        (wait || open ? '' : '<div class="iss-btn" data-t="supp-open">申请补卡</div>') + '</div>' +
        '<div class="iss-note">' + (wait ? '补卡申请已提交，等售后主管审批；同意后这一天的工时重新计算' : '当天没计工时。填上离场时间申请补卡，售后主管同意后重新计算') + '</div>' +
        (open ? '<div class="od-supp iss-supp"><div class="od-supp-hint">对应 12月15日 09:05 到场，离场须晚于到场且同一天</div>' +
          '<div class="od-supp-field row-between" data-t="supp-time"><span class="od-supp-label">离场时间</span><span class="' + (s.suppTime ? 'num-font bold' : 'placeholder') + '">' + (s.suppTime || '请选择') + '</span></div>' +
          '<div class="od-supp-label od-supp-label-top">补卡原因（必填）</div>' +
          '<div class="od-supp-input" data-t="reason">' + e2Val(s, 'reason', '如：手机没电了，大约 18:20 离开现场') + '</div>' +
          '<div class="row od-supp-actions"><div class="od-supp-save" data-t="supp-save">提交申请</div><div class="od-supp-cancel">取消</div></div>' +
          '<div class="od-supp-note">提交后由售后主管审批，同意才会补上；补上的卡导出时单独标注</div></div>' : '') + '</div>';
    }
    var notices = st === 'wait' ? OD.notices(OD.notice({ icon: 'clock', title: '补卡申请', time: '今天 10:12', text: '周明：' + REQ_TEXT, act: 'wait', wait: '等待主管审批' }))
      : st === 'no' ? OD.notices(OD.rejected('补卡申请已被高远驳回：' + REPLY + '（' + REQ_TEXT + '）')) : '';
    var charge = '<div class="od-charge "><div class="row-between"><span class="od-charge-title">收费确认</span><span class="od-charge-pill gray">不收费</span></div>' +
      '<div class="od-charge-steps"><div class="od-charge-step"><div class="od-cmk done">' + ico('check', '#FFFFFF', 12) + '</div><div class="flex1">' +
      '<div class="od-charge-step-title">定为不收费</div><div class="od-charge-step-sub ">周明 · 12月14日 10:22 · 保修期内</div></div></div></div>' +
      '<div class="od-charge-btn minor ">改为收费</div></div>';
    var tabs = '<div class="od-tabs">' + [['info', '信息'], ['punch', '打卡记录'], ['files', '附件资料']].map(function (t) {
      return '<div class="od-tab ' + (tab === t[0] ? 'on' : '') + '" data-t="tab-' + t[0] + '">' + t[1] + '</div>';
    }).join('') + '</div>';

    var main;
    if (tab === 'info') {
      main = '<div class="od-card od-work"><div class="row-between"><span class="od-h3">每日工作</span><span class="od-link">写今日工作</span></div>' +
        '<div class="wkd is-first"><div class="wkd-h"><span class="wkd-date">12月16日 周三</span><span class="wkd-new">最新</span><span class="wkd-who">周明</span>' +
        '<div class="wkd-arrow">' + ico('up', '#AEAEB2', 16) + '</div></div><div class="wkd-p">更换 3 号位搅拌电机，空载和带料各跑 1 小时，转速稳定、没有异响；客户确认。</div></div></div>' +
        '<div class="od-card"><div class="od-h3">故障情况</div><div class="od-quote">“3 号位搅拌有异响，转速上不去”</div>' +
        '<div class="od-kv"><span class="od-kv-label">发生时间</span><span class="od-kv-value">12月12日 下午</span></div>' +
        '<div class="od-kv"><span class="od-kv-label">客户已尝试</span><span class="od-kv-value">降低转速后仍有异响</span></div></div>' +
        '<div class="od-card mt-card"><div class="od-h3">客户</div><div class="od-contact row"><div class="flex1"><div class="od-contact-name">顾工</div>' +
        '<div class="od-contact-phone num-font">138 0000 3306</div></div><div class="od-circle">' + ico('phone', '#1D1D1F', 20) + '</div></div>' +
        '<div class="od-addr row"><div class="flex1 od-addr-text">' + O.addr + '</div><div class="od-circle">' + ico('location', '#1D1D1F', 20) + '</div></div></div>' +
        '<div class="od-card mt-card"><div class="row-between od-h3"><span>处理人员</span><span class="od-link">申请协助人</span></div>' +
        '<div class="od-person first">' + avatar(ME, 32) + '<div class="flex1 row od-person-main"><span class="od-person-name ellipsis">周明</span><span class="tag tag-sm od-role lead">负责人</span></div>' +
        '<span class="od-person-hours num-font">' + hrs + '</span></div></div>' +
        '<div class="od-card mt-card"><div class="od-h3">工单信息</div>' +
        kv([['工单来源', '销售转报'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '一般'], ['建单时间', '12月14日 09:50 · 陈静']]) + '</div>';
    } else {
      /* 打卡记录：每天一张卡。15 日那天：缺卡 → 主管同意后是一条补录的离场 */
      main = '<div class="fo warn"><div class="fo-row"><div class="fo-mk warn">!</div><span class="fo-t">现场维修登记表（签字版）</span><span class="fo-r">未上传</span></div>' +
        '<div class="fo-tip">客户签字后拍照上传；提交完工前必须有</div><div class="fo-btn">' + ico('camera', '#3D56C4', 17) + '上传登记表</div></div>' +
        '<div class="od-card od-psum"><div class="od-kv first"><span class="od-kv-label">现在</span><div class="od-psum-now">' + e2Tag('InProgress', true) + '<span>不在现场</span></div></div>' +
        '<div class="od-kv"><span class="od-kv-label">累计现场工时</span><span class="od-kv-value">' + (ok ? '13 小时 10 分' : '4 小时 45 分') + '</span></div>' +
        '<div class="od-kv"><span class="od-kv-label">到场次数</span><span class="od-kv-value">2 次</span></div></div>' +
        dayCard('12月16日 周三', '到场 09:20 · 离场 14:05', '', '4:45', [['到场', '09:20', '距客户 110 m · 在范围内', '', '', '', '', 1], ['离场', '14:05', '距客户 96 m · 在范围内', '', '4:45', '', '', 1]]) +
        (ok
          ? dayCard('12月15日 周二', '到场 09:05 · 离场 17:30', '', '8:25', [['到场', '09:05', '距客户 105 m · 在范围内', '', '', '', '', 1],
            ['离场', '17:30', '主管补录 · 高远 · ' + REASON + '（周明 申请）', 'amber', '8:25', 'amber', '', 0]], 'day15')
          : dayCard('12月15日 周二', '到场 09:05 · 离场 缺卡', 'red', '—', [['到场', '09:05', '距客户 105 m · 在范围内', '', '', '', '', 1],
            ['离场', '缺卡', '未打离场卡，当天未计工时，补卡后重新计算', 'red', '—', 'missing', 'red', 0]], 'day15'));
    }
    var foot = '<div class="footer-bar od-footer">' + [['more', '更多', 'secondary', ''], ['checkin', '打卡', 'secondary', ''], ['complete', '提交完工', 'primary', 'wide']].map(function (b) {
      return '<div class="od-btn ' + b[2] + ' ' + b[3] + ' " data-t="btn-' + b[0] + '"><span>' + b[1] + '</span></div>';
    }).join('') + '</div>';

    var pk = '';
    if (s.pick) {
      var hh = [], mm = [], k;
      for (k = 0; k < 24; k++) hh.push((k < 10 ? '0' : '') + k);
      for (k = 0; k < 60; k++) mm.push((k < 10 ? '0' : '') + k);
      pk = e2Picker([{ items: hh, i: s.pick[0] }, { items: mm, i: s.pick[1] }]);
    }
    return '<div class="pg-order-detail">' + navBar(O.no, true) + '<div class="page od">' + top + iss + notices + charge + tabs +
      '<div class="od-main">' + main + '</div><div class="footer-space"></div></div>' + foot + pk + '</div>' + (s.toast ? WX.toast(s.toast[0], s.toast[1]) : '');
  });
})();
