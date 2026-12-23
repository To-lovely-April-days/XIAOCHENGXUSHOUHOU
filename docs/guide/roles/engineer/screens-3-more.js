/* 售后工程师 · 画面（三）：自己新建工单、申请协助人 / 暂停 / 转交、收费确认、返厂维修。画面名前缀 eng3-。
 * 全部包在一个函数里，免得和别的 screens 文件里的名字撞。演示里的人名、客户、单号都是编的。 */
(function () {
  var ME3 = { name: '周明' };
  var SALES = [{ id: 1, name: '林晓', pos: '销售' }, { id: 2, name: '何川', pos: '销售' }, { id: 3, name: '孟洁', pos: '销售主管' }];
  var ENGS = [
    { id: 1, name: '周明', load: '处理中 1 单 · 常州市' },
    { id: 2, name: '吴航', load: '待启动 1 单 · 今日未出差' },
    { id: 3, name: '郑凯', load: '处理中 1 单、待验收 1 单 · 苏州市' },
    { id: 4, name: '孙立', load: '今日空闲 · 今日未出差' }
  ];

  /* ---------- 小工具 ---------- */
  function caret(s, key) {
    return s.focus === key ? '<span style="display:inline-block;width:2px;height:1.15em;margin-left:1px;background:#5B77F0;vertical-align:-3px"></span>' : '';
  }
  /** <input>：单行，文字竖直居中 */
  function inp(cls, key, s, ph, phCls, extra) {
    var v = s[key];
    return '<div class="' + cls + '" data-t="' + key + '" style="display:flex;align-items:center;white-space:nowrap;overflow:hidden;' + (extra || '') + '">' +
      (v ? '<span>' + h(v) + '</span>' : (s.focus === key ? '' : '<span class="' + phCls + '">' + ph + '</span>')) + caret(s, key) + '</div>';
  }
  /** <textarea> */
  function area(cls, key, s, ph, phCls) {
    var v = s[key];
    return '<div class="' + cls + '" data-t="' + key + '">' + (v ? h(v) : (s.focus === key ? '' : '<span class="' + phCls + '">' + ph + '</span>')) + caret(s, key) + '</div>';
  }
  /** s.toast = 'loading:提交中' | 'ok:已提交申请' | 'none:一行字' */
  function toast(s) {
    if (!s.toast) return '';
    var i = s.toast.indexOf(':');
    return WX.toast(s.toast.slice(0, i), s.toast.slice(i + 1));
  }
  /** 照片占位（不用真照片） */
  function photo(cls, text) {
    return '<div class="' + cls + '" style="background:#C9CED6;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;line-height:15px;color:#4A4F57">' + text + '</div>';
  }

  /* =====================================================================
   * 一、新建工单（pages/order-new）
   * ===================================================================== */
  function opts(name, labels, on) {
    return '<div class="on-opts" style="grid-template-columns: repeat(' + labels.length + ', minmax(0, 1fr));">' + labels.map(function (t, i) {
      return '<div class="on-o ' + (on === i ? 'on' : '') + '" data-t="' + name + '-' + i + '"><span>' + t + '</span>' +
        (on === i ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function grp(label, req, right, body, id) {
    return '<div class="on-g"' + (id ? ' data-t="g-' + id + '"' : '') + '><div class="on-l"><div>' + label + (req ? '<span class="on-req">*</span>' : '') + '</div>' +
      (right ? '<span class="on-l-r">' + right + '</span>' : '') + '</div>' + body + '</div>';
  }
  function sec(t, id) { return '<div class="on-sec"' + (id ? ' data-t="' + id + '"' : '') + '><div class="on-bar"></div>' + t + '</div>'; }

  /** 选一位销售的底部面板（components/sales-sheet） */
  function salesSheet(current) {
    return '<div class="cp-sales-sheet"><div class="mask"></div><div class="sheet ssh"><div class="sheet-handle"></div>' +
      '<div class="ssh-h"><div class="flex1"><div class="ssh-t">分享给哪位销售</div><div class="ssh-s">分享后，这位销售能看到这张工单的详情和进度</div></div>' +
      '<div class="ssh-x" data-t="sales-close">' + ico('close', '#8A8A8E', 18) + '</div></div>' +
      '<div class="ssh-list" style="overflow-y:auto">' + SALES.map(function (u) {
        var on = current === u.id;
        return '<div class="ssh-r ' + (on ? 'is-on' : '') + '" data-t="sales-' + u.id + '">' + avatar(u, 38) +
          '<div class="flex1"><div class="ssh-n">' + u.name + '</div><div class="ssh-p">' + u.pos + '</div></div>' +
          (on ? '<div class="ssh-ck">' + ico('check', '#FFFFFF', 12) + '</div>' : '<div class="ssh-ring"></div>') + '</div>';
      }).join('') + '</div>' +
      (current ? '<div class="ssh-clear">不分享</div>' : '') + '</div></div>';
  }

  var MEDIA_HINT = '文件需从微信聊天中选择：先把文件发到「文件传输助手」，再点「+」选「从微信聊天选择文件」。支持 Word / Excel / PPT / PDF / TXT / CSV，单个不超过 100MB；照片按原图上传。';

  GUIDE.screen('eng3-new', function (s) {
    var install = s.kind === 'Install';
    var urg = s.urg === undefined ? 1 : s.urg;
    var sat = s.sat;   // 'yes' | 'no' | 没选
    // 底部「还差：…」，和页面 calcHint 一个算法
    var miss = [];
    if (!s.customerName) miss.push('客户单位');
    if (!s.contactName) miss.push('联系人');
    if (!s.contactPhone) miss.push('联系电话');
    if (!s.addr) miss.push('客户地址');
    if (!s.projectNo) miss.push('项目编号');
    if (!sat) miss.push('是否已完成 SAT');
    if (!install) {
      if (!(s.faultDate && s.period)) miss.push('发生时间');
      if (!s.symptom) miss.push('故障现象');
      if (!s.customerTried) miss.push('客户已尝试的操作');
      if (!s.siteEnvironment) miss.push('现场环境条件');
    }
    var hint = miss.length ? '还差：' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' 等 ' + miss.length + ' 项' : '') : '';
    var satLabel = sat === 'yes' ? 'SAT 完成时间' : sat === 'no' ? '发货时间' : 'SAT 完成时间 / 发货时间';

    var page = '<div class="on-kind"><div class="on-kind-i ' + (install ? '' : 'on') + '" data-t="kind-Repair">维修工单</div>' +
      '<div class="on-kind-i ' + (install ? 'on' : '') + '" data-t="kind-Install">安装调试</div></div>' +
      (install
        ? '<div class="on-intro" data-t="intro">客户现场安装调试，不收费。带 <span class="on-req">*</span> 为必填。建好后直接由你负责，不进接单大厅。</div>'
        : '<div class="on-intro" data-t="intro">按售后 SOP 的记录要素填写，带 <span class="on-req">*</span> 为必填。提交后发布到工单大厅。</div>');

    if (!install) {
      page += sec('类型') +
        grp('工单来源', 1, '', opts('src', ['销售转报', '客户直联', '现场巡检', '退货物流'], 1)) +
        grp('问题类型', 1, '', opts('prob', ['设备故障', '客诉投诉', '退回返修', '咨询指导'], 0)) +
        grp('紧急程度', 1, '', opts('urg', ['紧急', '一般', '咨询'], urg)) +
        grp('维修类型', 1, '', opts('svc', ['现场', '远程', '返厂'], 0) + '<div class="on-hint">只有现场工单需要拍照打卡</div>');
    }

    page += sec('客户', 'sec-customer') +
      grp('客户单位', 1, '', inp('on-i', 'customerName', s, '客户全称', 'on-ph')) +
      grp('联系人', 1, '', inp('on-i', 'contactName', s, '报修人姓名', 'on-ph')) +
      grp('联系电话', 1, '', inp('on-i num-font', 'contactPhone', s, '手机或座机', 'on-ph')) +
      grp('客户地址', 1, '', '<div class="on-addr" data-t="addr">' + ico('location', '#5B77F0', 20) + '<div class="flex1">' +
        (s.addr
          ? '<div class="on-addr-t">瑞岑化工研发楼</div><div class="on-addr-s">江苏省无锡市新吴区长江路 86 号</div>' +
            '<div class="on-addr-tag">' + ico('check', '#1F7A44', 11) + '已在地图上选点</div>'
          : '<span class="on-ph">在地图上选点</span>') +
        '</div>' + ico('right', '#8A8A8E', 16) + '</div>');

    page += sec('销售', 'sec-sales') +
      grp('分享给销售', 0, '选填', (s.sales
        ? '<div class="on-sal" data-t="sales-picked">' + avatar(SALES[0], 36) + '<div class="flex1"><div class="on-sal-n">' + SALES[0].name + '</div>' +
          '<div class="on-sal-s">提交后他能看到这张工单</div></div><div class="on-sal-b">换一位</div><div class="on-sal-x">' + ico('close', '#8A8A8E', 16) + '</div></div>'
        : '<div class="on-box" data-t="sales-open">' + ico('share-forward', '#5B77F0', 20) + '<div class="on-box-v flex1 on-ph">选一位销售</div>' + ico('right', '#8A8A8E', 16) + '</div>') +
        '<div class="on-hint">这张单是哪位销售的客户，就分享给他；不选也可以，之后在工单里再分享。</div>');

    page += sec('设备资料', 'sec-device') +
      grp('项目编号', 1, '', inp('on-i', 'projectNo', s, '必填', 'on-ph')) +
      grp('设备', 0, '选填，可以加多台',
        '<div class="on-dev"><div class="on-dev-h"><span>设备 1</span><div class="on-dev-del">删除</div></div>' +
        '<div class="on-dev-r"><span class="on-dev-l">设备名称</span>' + inp('on-dev-i', 'devName', s, '如 高压反应釜', 'on-ph') + '</div>' +
        '<div class="on-dev-r"><span class="on-dev-l">设备编号</span>' + inp('on-dev-i num-font', 'devSn', s, '铭牌上的序列号', 'on-ph') + '</div>' +
        '<div class="on-dev-r"><span class="on-dev-l">设备型号</span>' + inp('on-dev-i', 'devModel', s, '如 HTR-500', 'on-ph') + '</div></div>' +
        '<div class="on-dev-add">' + ico('plus', '#3D56C4', 16) + '添加设备</div>' +
        '<div class="on-hint">一个项目多台设备同时维修时，逐台添加；整行不填的会被忽略。</div>') +
      grp('是否已完成 SAT', 1, '', '<div class="on-opts" style="grid-template-columns: repeat(2, minmax(0, 1fr));">' +
        '<div class="on-o ' + (sat === 'yes' ? 'on' : '') + '" data-t="sat-1"><span>已完成</span>' + (sat === 'yes' ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div>' +
        '<div class="on-o ' + (sat === 'no' ? 'on' : '') + '" data-t="sat-0"><span>未完成</span>' + (sat === 'no' ? '<div class="on-ck">' + ico('check', '#FFFFFF', 10) + '</div>' : '') + '</div></div>') +
      grp(satLabel, 0, '选填', '<div class="on-box"><div class="flex1"><div class="on-box-v num-font on-ph">选择日期</div></div>' + ico('down', '#8A8A8E', 16) + '</div>');

    if (install) {
      page += sec('安装调试', 'sec-install') +
        grp('安装说明', 0, '选填', area('on-ta', 'installNote', s, '如：2 台设备，客户已备好水电气', 'on-ph'));
    } else {
      page += sec('故障', 'sec-fault') +
        grp('发生时间', 1, '', '<div class="on-two">' +
          '<div class="flex1"><div class="on-box" data-t="faultDate"><div class="on-box-v flex1 ' + (s.faultDate ? '' : 'on-ph') + '">' + (s.faultDate || '选择日期') + '</div>' + ico('down', '#8A8A8E', 16) + '</div></div>' +
          '<div class="flex1"><div class="on-box" data-t="period"><div class="on-box-v flex1 ' + (s.period ? '' : 'on-ph') + '">' + (s.period || '时段') + '</div>' + ico('down', '#8A8A8E', 16) + '</div></div></div>') +
        grp('故障现象 / 报错', 1, '按客户原话记录', area('on-ta', 'symptom', s, '如：升温到 180℃ 左右就不再加热，面板报 E03', 'on-ph')) +
        grp('客户已尝试的操作', 1, '', inp('on-i', 'customerTried', s, '如：断电重启、检查电源线', 'on-ph')) +
        grp('现场环境条件', 1, '', inp('on-i', 'siteEnvironment', s, '如：通风橱内，220V 单相电', 'on-ph')) +
        grp('客户诉求与限制', 0, '选填', inp('on-i', 'customerRequest', s, '如：需提前一天预约入场', 'on-ph'));
    }

    var groups = install ? [['DeliveryNote', '送货单'], ['Other', '设备照片、沟通记录及其他附件']] : [['Sat', 'SAT 验收单（签字版）'], ['Other', '设备照片、沟通记录及其他附件']];
    page += '<div class="on-sec" data-t="sec-media"><div class="on-bar"></div><span class="">附件</span></div>' +
      '<div class="on-hint on-hint-top">照片、视频、文件都可以，选填，合计最多 50 个。</div>' +
      groups.map(function (g) {
        var item = '';
        if (g[0] === 'Other' && s.media) {
          item = '<div class="media-item">' + photo('media-img', '设备照片') +
            (s.media === 'up' ? '<div class="media-mask num-font">60%</div>' : '<div class="media-ok">' + ico('check', '#FFFFFF', 11) + '</div>') +
            '<div class="media-del">' + ico('close', '#FFFFFF', 10) + '</div></div>';
        }
        return '<div class="media-sub">' + g[1] + '</div><div class="media-grid">' + item +
          '<div class="media-add" data-t="add-' + g[0] + '">' + ico('camera', '#1D1D1F', 22) + '<span>添加</span></div></div>';
      }).join('') +
      '<div class="on-hint media-hint">' + MEDIA_HINT + '</div><div class="on-space"></div>';

    return '<div class="pg-order-new">' + navBar('新建工单', true) + '<div class="on-page">' + page + '</div>' +
      (s.salesOpen ? salesSheet(s.sales ? 1 : 0) : '') +
      '<div class="on-foot">' + (hint ? '<div class="on-foot-hint">' + hint + '</div>' : '') +
      '<div class="on-btn ' + (hint || s.submitting ? 'off' : '') + '" data-t="submit">' + (s.submitting ? '提交中…' : (install ? '创建安装调试工单' : '提交到工单大厅')) + '</div></div></div>' +
      (s.pick ? WX.actionSheet(['拍照或从相册选择', '从微信聊天选择文件']) : '') + toast(s);
  });

  /* 微信自带的地图选点（wx.chooseLocation）：示意，不是小程序自己的页面 */
  GUIDE.screen('eng3-map', function (s) {
    var pois = [['瑞岑化工研发楼', '江苏省无锡市新吴区长江路 86 号'], ['瑞岑化工（东门）', '江苏省无锡市新吴区长江路 86-2 号'], ['长江路科技园 B 座', '江苏省无锡市新吴区长江路 90 号']];
    return '<div style="min-height:780px;background:#fff;font-size:15px;color:#1D1D1F">' +
      '<div style="height:88px;padding:50px 14px 0;display:flex;justify-content:space-between;align-items:flex-start">' +
      '<span style="line-height:32px">取消</span><span data-t="map-ok" style="height:32px;line-height:32px;padding:0 16px;border-radius:6px;color:#fff;background:' + (s.sel === undefined ? '#B7E3C6' : '#07C160') + '">确定</span></div>' +
      '<div style="height:300px;background:#DDE3EA;position:relative;display:flex;align-items:center;justify-content:center;color:#6E7682;font-size:14px">地图（示意）' +
      '<span style="position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-30px 0 0 -9px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#E5484D"></span></div>' +
      '<div style="margin:10px 14px;height:36px;border-radius:8px;background:#F2F2F2;display:flex;align-items:center;padding:0 12px;color:#8A8A8E">搜索地点</div>' +
      pois.map(function (p, i) {
        return '<div data-t="poi-' + i + '" style="display:flex;align-items:center;padding:12px 14px;border-top:.5px solid #ECECEC"><div style="flex:1;min-width:0">' +
          '<div style="font-size:16px">' + p[0] + '</div><div style="margin-top:2px;font-size:13px;color:#8A8A8E">' + p[1] + '</div></div>' +
          (s.sel === i ? '<span style="color:#07C160;font-size:18px;font-weight:700">✓</span>' : '') + '</div>';
      }).join('') + '</div>';
  }, { where: '微信 · 地图选点（示意）' });

  /* =====================================================================
   * 二、工单详情（pages/order-detail）的各个部分
   * ===================================================================== */
  /** 顶部「总进度」卡片 + 处理步骤。steps: [[状态 done|cur|no, 图标, 名称, 一句话]] */
  function prog(p) {
    var n = p.steps.length, doneN = 0, hasCur = false;
    p.steps.forEach(function (x) { if (x[0] === 'done') doneN++; if (x[0] === 'cur') hasCur = true; });
    var ratio = doneN === 0 ? 0 : (doneN + (hasCur ? 0.5 : 0)) / n;
    var on = Math.max(0, Math.min(34, Math.round(34 * ratio))), ticks = '';
    for (var i = 0; i < 34; i++) {
      if (i === on) ticks += '<div class="eo-th"></div>';
      ticks += '<div class="eo-ti ' + (i < on ? 'is-on' : '') + '" style="opacity: ' + (i < on ? (1 - (i / Math.max(on, 1)) * 0.55).toFixed(2) : '1') + ';"></div>';
    }
    return '<div class="eo" data-t="prog"><div class="eo-h"><div class="eo-ck is-' + p.tone + '">' + ico(p.icon, '#FFFFFF', 15) + '</div>' +
      '<span class="eo-t">总进度 · <span class="eo-tb">' + p.title + '</span></span><div class="eo-go">' + ico('up', '#3A3A3C', 16) + '</div></div>' +
      '<div class="eo-tk">' + ticks + '</div><div class="eo-ft"><span class="flex1 ellipsis">' + p.line + '</span><span class="eo-n">' + doneN + ' / ' + n + '</span></div></div>' +
      '<div class="es-sec">处理步骤</div>' + p.steps.map(function (x, i) {
        var ring = x[0] === 'done' ? (i % 2 ? 'tl' : 'gn') : (x[0] === 'cur' ? 'or' : 'gy');
        return '<div class="es is-' + x[0] + '"><div class="es-l"><div class="es-c">' +
          (x[0] === 'done' ? '<div class="es-u">' + ico('check', '#FFFFFF', 11) + '</div>' : x[0] === 'cur' ? ico('flash', '#FFFFFF', 14) : '<div class="es-u"></div>') +
          '</div>' + (i < n - 1 ? '<div class="es-ln"></div>' : '') + '</div>' +
          '<div class="es-cd"><div class="es-rg is-' + ring + '"><div class="es-rg-in">' + ico(x[1], '#FFFFFF', 14) + '</div></div>' +
          '<div class="es-g"><div class="es-a">' + x[2] + '</div><div class="es-b">' + x[3] + '</div></div></div></div>';
      }).join('');
  }
  /** 客户名那一块 */
  function head(o) {
    return '<div class="eh"><div class="eh-nm">' + o.name + '</div><div class="eh-tg">' + urgency(o.urgency, true) +
      '<span class="eh-chip is-bl">' + o.type + '</span><span class="eh-chip">' + o.device + '</span></div>' +
      (o.addr ? '<div class="eh-ad">' + ico('location', '#8A8A8E', 15) + '<span class="flex1">' + o.addr + '</span></div>' : '') + '</div>';
  }
  /** 维修类型 / 产品阶段 / 建单人 /（销售）那几行 */
  function grid(o) {
    return '<div class="od-head od-head-slim"><div class="od-grid">' +
      '<div class="od-cell"><div class="od-cell-label">维修类型</div><div class="od-cell-text">' + o.type + '</div></div>' +
      '<div class="od-cell"><div class="od-cell-label">产品阶段</div><div class="od-cell-text">' + o.stage + '</div></div>' +
      '<div class="od-cell"><div class="od-cell-label">' + o.creatorLabel + '</div><div class="row od-creator">' + avatar({ name: o.creator }, 22) +
      '<span class="od-creator-name ellipsis">' + o.creator + '</span></div></div>' +
      (o.sales ? '<div class="od-cell"><div class="od-cell-label">销售<span class="od-sal-tag">售后分享</span></div><div class="row od-creator">' + avatar({ name: o.sales }, 22) +
        '<span class="od-creator-name ellipsis">' + o.sales + '</span><span class="od-sal-link">换一位</span></div></div>' : '') +
      '</div></div>';
  }
  /** 站内通知卡片里的一行。act: 'wait'（等待主管审批 + 撤回）| 'cancel-transfer' */
  function nbRow(icon, title, time, texts, act) {
    return '<div class="nb-row"><div class="nb-main"><div class="nb-ic todo">' + ico(icon, '#8A5A07', 20) + '</div><div class="nb-body">' +
      '<div class="nb-head"><span class="nb-title">' + title + '</span><span class="nb-time num-font">' + time + '</span></div>' +
      texts.map(function (t) { return '<div class="nb-text">' + t + '</div>'; }).join('') + '</div></div>' +
      (act === 'wait' ? '<div class="nb-act"><span class="nb-wait">等待主管审批</span><div class="nb-btn ghost">撤回</div></div>'
        : '<div class="nb-act"><div class="nb-btn ghost" data-t="cancel-transfer">撤回转交</div></div>') + '</div>';
  }
  /** 收费确认卡片（工程师看不到金额） */
  var CHARGE_REASON = '设备已过保，需更换加热管和温控模块';
  function chargeCard(key, noAction) {
    var c = {
      none: { todo: 1, tone: 'gray', text: '待判断', intro: '认领后先判断这张单要不要收费。要收费的交给销售报价，审核通过后再回到你手上。', action: '去判断' },
      free: { tone: 'gray', text: '不收费', steps: [['done', '定为不收费', '周明 · 12月7日 09:45 · 保修期内']], action: '改为收费', minor: 1 },
      quoting: { tone: 'amber', text: '等销售报价', facts: [['报价人', '林晓']], blocked: 1,
        steps: [['done', '工程师发起收费', '周明 · 今天 09:20 · ' + CHARGE_REASON], ['cur', '销售报价', '等待 林晓 处理'], ['', '销售总监审核', ''], ['', '售后主管确认', '']] },
      review: { tone: 'amber', text: '等销售总监审核', facts: [['报价人', '林晓']], blocked: 1,
        steps: [['done', '工程师发起收费', '周明 · 今天 09:20 · ' + CHARGE_REASON], ['done', '销售报价', '林晓 · 今天 10:05 · 已报价'], ['cur', '销售总监审核', '等待 销售总监 处理'], ['', '售后主管确认', '']] },
      confirm: { tone: 'amber', text: '等售后主管确认', facts: [['付款情况', '未付款，先服务'], ['报价人', '林晓']], blocked: 1,
        steps: [['done', '工程师发起收费', '周明 · 今天 09:20 · ' + CHARGE_REASON], ['done', '销售报价', '林晓 · 今天 10:05 · 已报价'],
          ['done', '销售总监审核', '孟洁 · 今天 10:40 · 同意 · 未付款，先服务'], ['cur', '售后主管确认', '等待 售后主管 处理']] },
      done: { tone: 'green', text: '已确认，可以继续', facts: [['付款情况', '未付款，先服务'], ['报价人', '林晓']],
        steps: [['done', '工程师发起收费', '周明 · 今天 09:20 · ' + CHARGE_REASON], ['done', '销售报价', '林晓 · 今天 10:05 · 已报价'],
          ['done', '销售总监审核', '孟洁 · 今天 10:40 · 同意 · 未付款，先服务'], ['done', '售后主管确认', '高远 · 今天 11:15 · 已确认']] }
    }[key];
    if (!c) return '';
    return '<div class="od-charge ' + (c.todo ? 'todo' : '') + '" data-t="charge"><div class="row-between"><span class="od-charge-title">收费确认</span>' +
      '<span class="od-charge-pill ' + c.tone + '">' + c.text + '</span></div>' +
      (c.intro ? '<div class="od-charge-intro">' + c.intro + '</div>' : '') +
      (c.facts ? '<div class="od-charge-facts">' + c.facts.map(function (f) {
        return '<div class="od-charge-fact"><div class="od-charge-fact-label">' + f[0] + '</div><div class="od-charge-fact-value ">' + f[1] + '</div></div>';
      }).join('') + '</div>' : '') +
      (c.steps ? '<div class="od-charge-steps">' + c.steps.map(function (x, i) {
        return '<div class="od-charge-step">' + (x[0] === 'done' ? '<div class="od-cmk done">' + ico('check', '#FFFFFF', 12) + '</div>' : '<div class="od-cmk ' + x[0] + '">' + (i + 1) + '</div>') +
          '<div class="flex1"><div class="od-charge-step-title">' + x[1] + '</div>' +
          (x[2] ? '<div class="od-charge-step-sub ' + (x[0] === 'cur' ? 'wait' : '') + '">' + x[2] + '</div>' : '') + '</div></div>';
      }).join('') + '</div>' : '') +
      (c.blocked ? '<div class="od-charge-hint">确认之前暂时不能到场打卡、开始处理和提交完工。</div>' : '') +
      (c.action && !noAction ? '<div class="od-charge-btn ' + (c.minor ? 'minor' : '') + '" data-t="charge-btn">' + (c.minor ? '' : ico('money', '#3D56C4', 17)) + c.action + '</div>' : '') + '</div>';
  }
  function tabs(list, on) {
    return '<div class="od-tabs">' + list.map(function (t) { return '<div class="od-tab ' + (t === on ? 'on' : '') + '">' + t + '</div>'; }).join('') + '</div>';
  }
  function kv(label, value, cls, vcls) {
    return '<div class="od-kv ' + (cls || '') + '"><span class="od-kv-label">' + label + '</span><span class="od-kv-value ' + (vcls || '') + '">' + value + '</span></div>';
  }
  /** 「每日工作」卡片 */
  function workCard(day) {
    return '<div class="od-card od-work"><div class="row-between"><span class="od-h3">每日工作</span><span class="od-link">写今日工作</span></div>' +
      (day ? '<div class="wkd is-first"><div class="wkd-h"><span class="wkd-date">' + day[0] + '</span><span class="wkd-new">最新</span><span class="wkd-who">周明</span>' +
        '<div class="wkd-arrow">' + ico('up', '#AEAEB2', 16) + '</div></div><div class="wkd-p">' + day[1] + '</div></div>'
        : '<div class="od-work-empty">还没有记录。上门的在打离场卡时写，其他情况点右上角写。</div>') + '</div>';
  }
  /** 暂停提示条 */
  function holdBar(text, sub) {
    return '<div class="nb-card od-holdbar" data-t="holdbar"><div class="nb-row"><div class="nb-main"><div class="nb-ic hold">' + ico('pause', '#5E5E63', 20) + '</div>' +
      '<div class="nb-body"><div class="nb-title">' + text + '</div><div class="nb-text num-font">' + sub + '</div></div></div></div></div>';
  }
  /** 「信息」页签：故障情况 / 客户 / 设备资料 / 处理人员 / 工单信息 */
  function infoTab(o, people, peopleLink) {
    return '<div class="od-card"><div class="od-h3">故障情况</div><div class="od-quote">“' + o.symptom + '”</div>' +
      o.info.map(function (r) { return kv(r[0], r[1]); }).join('') + '</div>' +
      '<div class="od-card mt-card"><div class="od-h3">客户</div><div class="od-contact row"><div class="flex1"><div class="od-contact-name">' + o.contact + '</div>' +
      '<div class="od-contact-phone num-font">' + o.phone + '</div></div><div class="od-circle">' + ico('phone', '#1D1D1F', 20) + '</div></div>' +
      '<div class="od-addr row"><div class="flex1 od-addr-text">' + (o.addr || '—') + '</div>' + (o.addr ? '<div class="od-circle">' + ico('location', '#1D1D1F', 20) + '</div>' : '') + '</div></div>' +
      '<div class="od-card mt-card"><div class="row-between od-h3"><span>设备资料</span>' + OD.devLinks(o.edit === undefined ? 'request' : o.edit, '<span class="od-link">修改 SAT</span>') + '</div>' +
      kv('项目编号', o.projectNo, 'first') + '<div class="od-dev-title">设备 1</div>' +
      kv('名称', o.dev[0], 'od-dev-kv') + kv('编号', o.dev[1], 'od-dev-kv') + kv('型号', o.dev[2], 'od-dev-kv last" data-t="dev-last') +
      kv('是否已完成 SAT', '已完成') + kv('SAT 完成时间', o.satDate || '未填写', '', o.satDate ? 'num-font' : 'muted') + '</div>' +
      (people && people.length ? '<div class="od-card mt-card" data-t="people"><div class="row-between od-h3"><span>处理人员</span>' +
        (peopleLink ? '<span class="od-link" data-t="req-assistant">申请协助人</span>' : '') + '</div>' +
        people.map(function (p, i) {
          return '<div class="od-person ' + (i === 0 ? 'first' : '') + '">' + avatar({ name: p[0] }, 32) + '<div class="flex1 row od-person-main">' +
            '<span class="od-person-name ellipsis">' + p[0] + '</span><span class="tag tag-sm od-role ' + (p[1] === '负责人' ? 'lead' : '') + '">' + p[1] + '</span></div>' +
            '<span class="od-person-hours num-font">' + p[2] + '</span></div>';
        }).join('') + '</div>' : '') +
      '<div class="od-card mt-card"><div class="od-h3">工单信息</div>' + o.rows.map(function (r, i) { return kv(r[0], r[1], i === 0 ? 'first' : ''); }).join('') + '</div>';
  }
  /**
   * 底部按钮，和页面 buildButtons 一个算法：最多 3 个，多出来的（顺序靠前的）收进「更多」，最后一个是主按钮。
   * acts: [[key, 文案]]，已经按 ENGINEER_ORDER 排好。返回 { html, more: [文案] }
   */
  function footer(acts) {
    var list = acts.map(function (a) { return { key: a[0], label: a[1], kind: 'secondary' }; }), more = [];
    if (list.length > 3) {
      more = list.slice(0, list.length - 2);
      list = [{ key: 'more', label: '更多', kind: 'secondary' }].concat(list.slice(list.length - 2));
    }
    for (var i = list.length - 1; i >= 0; i--) { if (list[i].key !== 'more') { list[i].kind = 'primary'; break; } }
    var wide = list.length > 1;
    return {
      more: more.map(function (m) { return m.label; }),
      html: '<div class="footer-bar od-footer">' + list.map(function (b) {
        return '<div class="od-btn ' + b.kind + ' ' + (wide && b.kind !== 'secondary' ? 'wide' : '') + ' ' + (b.key === 'claim' ? 'is-claim' : '') + '" data-t="btn-' + b.key + '">' +
          (b.key === 'claim' ? '<img class="od-claim-img" alt="认领" src="' + ASSET['ui/claim-text.svg'] + '">' : '<span>' + b.label + '</span>') + '</div>';
      }).join('') + '</div>'
    };
  }
  /** 整页拼起来。o.notices / o.charge / o.main 是已经拼好的那几块 */
  function detail(o, over) {
    return '<div class="pg-order-detail">' + navBar(o.no, true) + '<div class="page od">' + head(o) + prog(o.prog) + grid(o) +
      (o.notices ? '<div class="nb-card od-notices" data-t="notices">' + o.notices + '</div>' : '') + (o.charge || '') +
      tabs(o.tabs, o.tab) + '<div class="od-main">' + o.main + '</div>' + OD.del(o.del) + '<div class="footer-space"></div></div>' + o.foot.html + (over || '') + '</div>';
  }

  /* ---------- 底部弹层 ---------- */
  /** components/assign-sheet：kind = request（申请协助人）| transfer（转交） */
  function assignSheet(kind, o, s, assistIds) {
    var pick = s.pick || 0, pickName = pick ? ENGS[pick - 1].name : '';
    var label = kind === 'request' ? (pick ? '申请添加 ' + pickName + ' 为协助人' : '请选择工程师') : (pick ? '转交给 ' + pickName : '请选择接手工程师');
    return '<div class="cp-assign-sheet"><div class="as-root"><div class="as-mask"></div><div class="as-sheet"><div class="as-handle"></div>' +
      '<div class="as-head"><span class="as-title">' + (kind === 'request' ? '申请协助人' : '转交工单') + '</span><div class="as-cancel">取消</div></div>' +
      '<div class="as-sub">' + o.name + ' · ' + o.device + '</div>' +
      '<div class="as-list short" style="overflow-y:auto">' + ENGS.map(function (e) {
        var lead = e.id === 1, ast = assistIds.indexOf(e.id) >= 0;
        var tag = lead ? '负责人' : (ast ? (kind === 'request' ? '已是协助人' : '协助人') : '');
        var off = lead || (kind === 'request' && ast), on = pick === e.id;
        return '<div class="as-item ' + (off ? 'off' : '') + ' ' + (on ? 'is-sel' : '') + '" data-t="eng-' + e.id + '">' + avatar(e, 34) +
          '<div class="as-item-main"><div class="as-name"><span class="ellipsis">' + e.name + '</span>' + (tag ? '<span class="as-current">' + tag + '</span>' : '') + '</div>' +
          '<div class="as-load ellipsis">' + e.load + '</div></div>' +
          (off ? '' : '<div class="as-radio ' + (on ? 'on' : '') + '"><div class="as-radio-dot"></div></div>') + '</div>';
      }).join('') + '</div>' +
      inp('as-note-input', 'asNote', s, kind === 'request' ? '说明（选填），如：需要两人抬设备' : '转交原因（必填），如：电气问题需要更熟悉的同事处理', 'as-ph') +
      '<div class="as-note">' + (kind === 'request' ? '提交后由主管审批，同意后对方成为本单协助人，可查看工单并在现场打卡。'
        : '对方确认接手后成为本单负责人，你将退出本单（只能查看），已有的打卡和工时保留；对方确认前工单仍由你负责，可随时撤回。') + '</div>' +
      '<div class="as-confirm ' + (pick ? '' : 'disabled') + '" data-t="as-confirm">' + label + '</div></div></div></div>';
  }
  /** 申请暂停 */
  function holdSheet(s) {
    return '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div>' +
      '<div class="row-between od-appt-head"><span class="od-appt-title">申请暂停</span><span class="muted od-appt-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">提交后由主管审批，同意后工单进入「暂停搁置」</div><div class="od-sheet-label">暂停原因</div>' +
      '<div class="od-reasons">' + [['WaitCustomer', '等客户'], ['WaitParts', '等备件'], ['WaitThirdParty', '等第三方'], ['Other', '其他']].map(function (r) {
        return '<div class="chip od-reason ' + (s.holdReason === r[0] ? 'active' : '') + '" data-t="hold-' + r[0] + '">' + r[1] + '</div>';
      }).join('') + '</div>' +
      '<div class="od-sheet-label">说明<span class="od-sheet-opt">' + (s.holdReason === 'Other' ? '（必填）' : '（选填）') + '</span></div>' +
      inp('od-sheet-input', 'holdNote', s, '如：客户下周一才能安排停机', 'placeholder') +
      '<div class="btn-primary od-appt-btn" data-t="hold-ok">确定</div></div>';
  }
  /** 收费确认 · 工程师判断 */
  function chargeSheet(s) {
    var yes = s.charge !== 'no';
    return '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div>' +
      '<div class="row-between od-appt-head"><span class="od-appt-title">这张单要不要收费</span><span class="muted od-appt-cancel">稍后再说</span></div>' +
      '<div class="od-appt-sub muted">认领后先判断是否收费。要收费的，交给销售报价，审核通过后再回到你手上。</div><div>' +
      '<div class="od-rc ' + (yes ? '' : 'on') + '" data-t="charge-no"><div class="od-ro ' + (yes ? '' : 'on') + '"></div><div class="flex1"><div class="od-rc-t">不收费</div><div class="od-rc-s">保修期内，或者免费处理</div></div></div>' +
      '<div class="od-rc ' + (yes ? 'on' : '') + '" data-t="charge-yes"><div class="od-ro ' + (yes ? 'on' : '') + '"></div><div class="flex1"><div class="od-rc-t">需要收费</div><div class="od-rc-s">交给销售报价，销售总监和售后主管确认</div></div></div></div>' +
      (yes ? '<div class="od-sheet-label">交给哪位销售</div><div class="od-sheet-input od-esc-addr" data-t="charge-sales"><span class="flex1">林晓<span class="od-sheet-opt">（这张单是 TA 提的）</span></span></div>' : '') +
      '<div class="od-sheet-label">' + (yes ? '收费原因' : '说明') + '<span class="od-sheet-opt">（' + (yes ? '必填' : '选填') + '）</span></div>' +
      area('od-close-note', 'reason', s, yes ? '如：设备已过保，需更换加热管和温控模块' : '如：保修期内', 'placeholder') +
      '<div class="od-charge-two"><div class="od-charge-back">取消</div><div class="od-charge-go" data-t="charge-go">' + (yes ? ico('send-fill', '#FFFFFF', 16) + '交给销售报价' : '确定不收费') + '</div></div></div>';
  }

  /* =====================================================================
   * 三、新建之后的工单详情：待认领，已经在大厅里（建单人 = 自己，已分享给销售）
   * ===================================================================== */
  var NEWO = {
    no: 'SH-20261208-006', name: '无锡瑞岑化工有限公司', urgency: 'Urgent', type: '现场', device: '高压反应釜 HTR-500',
    addr: '江苏省无锡市新吴区长江路 86 号 瑞岑化工研发楼', stage: '老产品', creatorLabel: '建单人', creator: '周明', sales: '林晓',
    symptom: '搅拌电机启动后跳闸，面板报 E11', info: [['发生时间', '12月7日 下午'], ['客户已尝试', '断电重启两次'], ['现场环境', '通风橱内，380V 三相电']],
    contact: '顾工', phone: '138 0000 2417', projectNo: 'HT-2025-0318', dev: ['高压反应釜', 'HTR500-25031807', 'HTR-500'],
    rows: [['工单来源', '客户直联'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '紧急'], ['建单时间', '今天 09:36 · 周明']]
  };
  GUIDE.screen('eng3-new-done', function (s) {
    var o = Object.assign({}, NEWO, { edit: 'direct', del: 'direct',
      prog: { tone: 'gy', icon: 'orders', title: '待认领', line: '等待认领或主管指派', steps: [
        ['cur', 'orders', '认领', '还没有人接，等待认领或主管指派'], ['no', 'location', '到场', '工程师上门，到场打卡'],
        ['no', 'edit', '处理', '现场维修，离场打卡计工时'], ['no', 'check', '完工', '上传照片和签字件，主管验收']] },
      tabs: ['信息', '打卡记录', '附件资料'], tab: '信息', foot: footer([['claim', '认领']])
    });
    o.main = infoTab(o, null);
    return detail(o, toast(s));
  });

  /* =====================================================================
   * 四、申请协助人 / 申请暂停 / 转交：一张处理中的现场工单
   * s.req = ['assist'] / ['hold']（待审批的申请）；s.assist 协助人已加上；s.hold 已暂停搁置；s.transfer 转交待确认
   * s.sheet = 'request' | 'hold' | 'transfer'；s.more 「更多」菜单
   * ===================================================================== */
  var HELP = {
    no: 'SH-20261205-003', name: '常州昱衡新材料有限公司', urgency: 'Normal', type: '现场', device: '高压反应釜 HTR-500',
    addr: '江苏省常州市新北区黄河西路 168 号', stage: '老产品', creatorLabel: '销售', creator: '林晓',
    symptom: '釜盖密封处轻微泄压，保压 30 分钟掉 0.4 MPa', info: [['发生时间', '12月5日 上午'], ['客户已尝试', '更换过一次密封圈'], ['现场环境', '车间二层，380V 三相电'], ['客户诉求', '周五前恢复生产']],
    contact: '邵工', phone: '138 0000 5521', projectNo: 'HT-2024-1127', dev: ['高压反应釜', 'HTR500-24112703', 'HTR-500'], satDate: '2025-01-16',
    rows: [['工单来源', '销售转报'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '一般'], ['建单时间', '12月5日 16:20 · 林晓']]
  };
  /* 修改设备资料、删除工单：s.x = new（自己建的，还没人认领）/ help（别人建的，我负责，处理中）/ own（自己建的，已经开始处理）
   * s.st = fixed 改好了 / wait 等审批 / no 被驳回；s.sheet = 'dev'；s.modal = 'del' | 'ask' */
  var DEL_WHY3 = '重复建单，和前一张是同一个问题';
  GUIDE.screen('eng3-edit', function (s) {
    var x = s.x || 'help', o = Object.assign({}, x === 'help' ? HELP : NEWO), sn = o.dev[1];
    var fixedSn = sn.slice(0, -2) + sn.slice(-1) + sn.slice(-2, -1), line = '设备 1 编号 「' + sn + '」 → 「' + fixedSn + '」';
    var dv = { dvProject: o.projectNo, dvName: o.dev[0], dvModel: o.dev[2], dvSn: sn };
    if (s.st === 'fixed') o.dev = [o.dev[0], fixedSn, o.dev[2]];
    o.edit = x === 'new' ? 'direct' : 'request'; o.del = x === 'new' ? 'direct' : x === 'own' ? 'request' : '';
    o.tabs = ['信息', '打卡记录', '附件资料']; o.tab = '信息';
    if (x === 'new') {
      o.prog = { tone: 'gy', icon: 'orders', title: '待认领', line: '等待认领或主管指派', steps: [
        ['cur', 'orders', '认领', '还没有人接，等待认领或主管指派'], ['no', 'location', '到场', '工程师上门，到场打卡'],
        ['no', 'edit', '处理', '现场维修，离场打卡计工时'], ['no', 'check', '完工', '上传照片和签字件，主管验收']] };
      o.foot = footer([['claim', '认领']]);
      o.main = infoTab(o, null);
    } else {
      var hrs = x === 'own' ? '1:20' : '3:20';
      o.prog = { tone: 'or', icon: 'flash', title: '处理中', line: '累计现场 ' + hrs, steps: [
        ['done', 'orders', '认领', x === 'own' ? '周明 · 今天 09:40 认领' : '周明 · 12月7日 09:40 认领'], ['done', 'location', '到场', x === 'own' ? '12月8日 13:30 首次到场' : '12月7日 13:35 首次到场'],
        ['cur', 'edit', '处理', '现场 ' + hrs + ' · 当前不在现场'], ['no', 'check', '完工', '上传照片和签字件，主管验收']] };
      if (s.st === 'wait') {
        if (x === 'own') o.del = 'wait'; else o.edit = 'wait';
        o.notices = OD.notice(x === 'own'
          ? { icon: 'warning', title: '删除工单申请', time: '今天 15:05', text: '周明：删除工单：' + DEL_WHY3, act: 'wait', wait: '等待售后主管审批' }
          : { icon: 'edit', title: '设备资料修改申请', time: '今天 10:20', text: '周明：修改设备资料：现场铭牌上的编号和工单不一致', lines: [line], act: 'wait', wait: '等待主管审批' });
      }
      if (s.st === 'no') o.notices = OD.rejected('删除工单申请已被高远驳回：这张先留着，把前一张作废（删除工单：' + DEL_WHY3 + '）');
      o.charge = chargeCard('free').replace('12月7日 09:45', x === 'own' ? '今天 09:45' : '12月7日 09:45');
      o.foot = footer([['transfer', '转交'], ['requestEscalate', '升级服务方式'], ['requestHold', '申请暂停'], ['appoint', '设置预约'], ['checkin', '打卡'], ['complete', '提交完工']]);
      o.main = workCard(x === 'own' ? null : ['12月7日 周一', '拆检釜盖密封面，发现密封槽有划痕；已报备件，等到货后更换。']) + infoTab(o, [['周明', '负责人', hrs]], true);
    }
    return detail(o, (s.sheet === 'dev' ? OD.devSheet(s, o.edit, dv) : '') + (s.modal === 'del' ? OD.delModal() : '') +
      (s.modal === 'ask' ? OD.ask(s, 'reason', '申请删除工单', '删除原因（必填），主管同意后删除', '提交') : '') + toast(s));
  });

  var HOLD_TEXT = '等备件：温控模块缺货，预计周四到';
  GUIDE.screen('eng3-help', function (s) {
    var req = s.req || [], o = Object.assign({}, HELP);
    o.prog = s.hold
      ? { tone: 'gy', icon: 'pause', title: '暂停搁置', line: HOLD_TEXT }
      : { tone: 'or', icon: 'flash', title: '处理中', line: '累计现场 3:20' };
    o.prog.steps = [['done', 'orders', '认领', '周明 · 12月7日 09:40 认领'], ['done', 'location', '到场', '12月7日 13:35 首次到场'],
      ['cur', 'edit', '处理', '现场 3:20 · 当前不在现场'], ['no', 'check', '完工', '上传照片和签字件，主管验收']];
    o.notices = (s.transfer ? nbRow('transfer', '转交待确认', '今天 15:10', ['已发起转交，等待 郑凯 确认', '原因：' + h(s.asNote || '明天起出差，后续由郑凯跟进')], 'cancel-transfer') : '') +
      (req.indexOf('hold') >= 0 ? nbRow('pause', '暂停申请', '今天 10:26', ['周明：' + HOLD_TEXT], 'wait') : '') +
      (req.indexOf('assist') >= 0 ? nbRow('team', '协助人申请', '今天 09:05', ['周明：添加协助人 吴航：需要两人抬设备'], 'wait') : '');
    o.charge = chargeCard('free', !!s.hold);   // 暂停搁置时不能再改判，卡片上没有「改为收费」
    o.tabs = ['信息', '打卡记录', '附件资料']; o.tab = '信息';
    var people = [['周明', '负责人', '3:20']];
    if (s.assist) people.push(['吴航', '协助', '0:00']);
    o.main = workCard(['12月7日 周一', '拆检釜盖密封面，发现密封槽有划痕；已报备件，等到货后更换。']) +
      (s.hold ? holdBar('暂停搁置 · ' + HOLD_TEXT, '高远 今天 10:32 暂停，恢复后回到「处理中」') : '') +
      infoTab(o, people, !s.hold);
    // 底部按钮：照 ENGINEER_ORDER 的顺序
    o.foot = footer(s.hold ? [['transfer', '转交']]
      : s.transfer ? [['requestHold', '申请暂停'], ['appoint', '设置预约'], ['checkin', '打卡']]
        : [['transfer', '转交'], ['requestEscalate', '升级服务方式']].concat(req.indexOf('hold') >= 0 ? [] : [['requestHold', '申请暂停']], [['appoint', '设置预约'], ['checkin', '打卡'], ['complete', '提交完工']]));
    var over = s.sheet === 'request' ? assignSheet('request', o, s, s.assist ? [2] : [])
      : s.sheet === 'transfer' ? assignSheet('transfer', o, s, s.assist ? [2] : [])
        : s.sheet === 'hold' ? holdSheet(s) : '';
    return detail(o, over + (s.more ? WX.actionSheet(o.foot.more) : '') + toast(s));
  });

  /* =====================================================================
   * 五、收费确认：一张刚认领的现场工单（销售提的单，所以固定交给他报价）
   * s.stage = none | quoting | review | confirm | done；s.sheet 判断面板开着；s.charge = 'no' 选了不收费
   * ===================================================================== */
  var CHG = {
    no: 'SH-20261208-002', name: '南通栎川药业有限公司', urgency: 'Normal', type: '现场', device: '平行反应器 HTP-6',
    addr: '江苏省南通市崇川区通富北路 55 号', stage: '老产品', creatorLabel: '销售', creator: '林晓',
    symptom: '4 号位加热到 120℃ 后温度上不去，其余位正常', info: [['发生时间', '12月7日 上午'], ['客户已尝试', '互换过加热套，问题仍在 4 号位'], ['现场环境', '实验室通风橱内，220V 单相电']],
    contact: '钱工', phone: '138 0000 7306', projectNo: 'HT-2022-0614', dev: ['平行反应器', 'HTP6-22061402', 'HTP-6'], satDate: '2022-08-03',
    rows: [['工单来源', '销售转报'], ['问题类型', '设备故障'], ['维修类型', '现场'], ['紧急程度', '一般'], ['建单时间', '今天 08:50 · 林晓']]
  };
  GUIDE.screen('eng3-charge', function (s) {
    var o = Object.assign({}, CHG);
    o.prog = { tone: 'bl', icon: 'clock', title: '待启动', line: '等工程师上门', steps: [
      ['done', 'orders', '认领', '周明 · 12月8日 09:12 认领'], ['cur', 'location', '到场', '等工程师上门，到场打卡'],
      ['no', 'edit', '处理', '现场维修，离场打卡计工时'], ['no', 'check', '完工', '上传照片和签字件，主管验收']] };
    o.charge = chargeCard(s.stage || 'none');
    o.tabs = ['信息', '打卡记录', '附件资料']; o.tab = '信息';
    o.main = workCard(null) + infoTab(o, [['周明', '负责人', '0:00']], true);
    o.foot = footer([['transfer', '转交'], ['requestEscalate', '升级服务方式'], ['requestHold', '申请暂停'], ['appoint', '设置预约'], ['checkin', '打卡']]);
    return detail(o, (s.sheet ? chargeSheet(s) : '') + toast(s));
  });

  /* =====================================================================
   * 六、返厂维修：工单详情的「返厂流程」页签 + 记录节点的页面（pages/factory-node）
   * s.stage：0 还没寄 → 1 客户已寄出 → 2 工厂已收货（检测/维修中）→ 3 已寄回 → 4 客户已签收
   * ===================================================================== */
  var FAC = { no: 'SH-20261203-004', name: '宁波泓屿精细化工有限公司', urgency: 'Normal', type: '返厂', device: '控制柜 HTC-200', stage: '老产品', creatorLabel: '销售', creator: '林晓' };
  var TRACK1 = 'SF1432086675120', TRACK2 = 'SF1432091157302';
  var FHINT = { CustomerShipped: '客户把设备寄出后，在这里记下快递单号。', FactoryReceived: '设备到厂后确认收货，拍一张收货照片。',
    ShippedBack: '修好寄出后，填快递单号、拍一张寄出的照片。', CustomerSigned: '客户收到设备后，在这里记录签收。' };
  var FACT = { CustomerShipped: '记录客户寄出', FactoryReceived: '确认工厂收货', ShippedBack: '寄回客户', CustomerSigned: '记录客户签收' };
  /** 一张步骤卡。r: { node, no, label, cls, right, copy, open, sub, subCls, hint, btn } */
  function fcCard(r) {
    if (r.cls === 'done') {
      return '<div class="fc done"><div class="fc-row" data-t="fc-' + r.node + '"><div class="fc-mk done">' + ico('check', '#FFFFFF', 12) + '</div><span class="fc-t">' + r.label + '</span>' +
        '<span class="fc-sum ellipsis">' + (r.right || '') + '</span>' + (r.copy ? '<span class="fc-copy">复制</span>' : ico('right', '#8A8A8E', 16)) + '</div></div>';
    }
    var body = (r.sub ? '<div class="fc-sub ' + (r.subCls || '') + '">' + r.sub + '</div>' : '') + (r.hint ? '<div class="fc-sub">' + r.hint + '</div>' : '') +
      (r.btn ? '<div class="fc-btn" data-t="fc-btn">' + (r.node === 'ShippedBack' || r.node === 'CustomerShipped' ? ico('send', '#3D56C4', 17) : '') + FACT[r.node] + '</div>' : '');
    return '<div class="fc ' + r.cls + '" data-t="fc-' + r.node + '"><div class="fc-row"><div class="fc-mk ' + r.cls + '">' + r.no + '</div><span class="fc-t">' + r.label + '</span>' +
      '<div class="flex1"></div>' + (r.right ? '<span class="fc-r">' + r.right + '</span>' : '') + '</div>' + (body ? '<div class="fc-body">' + body + '</div>' : '') + '</div>';
  }
  function fcList(st) {
    var rows = [
      st >= 1 ? { cls: 'done', right: '12月3日 · 顺丰 ' + TRACK1, copy: 1 } : { cls: 'cu', right: '进行中', hint: 1, btn: 1 },
      st >= 2 ? { cls: 'done', right: '12月5日 · 1 张照片' } : st === 1 ? { cls: 'cu', right: '进行中', hint: 1, btn: 1 } : { cls: 'td' },
      st >= 3 ? { cls: 'done', right: '' } : st === 2 ? { cls: 'cu', right: '进行中 · 到厂第 1 天', sub: '工厂正在检测和维修，这一步不用你操作。' } : { cls: 'td' },
      st >= 3 ? { cls: 'done', right: '12月8日 · 顺丰 ' + TRACK2 + ' · 1 张照片', copy: 1 } : st === 2 ? { cls: 'nx', right: '下一步', hint: 1, btn: 1 } : { cls: 'td' },
      st >= 4 ? { cls: 'done', right: '12月10日' } : st === 3 ? { cls: 'cu', right: '进行中', sub: '尚未记录客户签收', subCls: 'amber', hint: 1, btn: 1 } : { cls: 'td' }
    ];
    var nodes = ['CustomerShipped', 'FactoryReceived', 'Repairing', 'ShippedBack', 'CustomerSigned'], labels = ['客户寄出', '工厂收货', '检测/维修', '寄回客户', '客户签收'];
    return rows.map(function (r, i) {
      r.node = nodes[i]; r.label = labels[i]; r.no = i + 1;
      if (r.hint) r.hint = FHINT[r.node];
      return fcCard(r);
    }).join('');
  }
  GUIDE.screen('eng3-factory', function (s) {
    var st = s.stage || 0, o = Object.assign({}, FAC);
    var cur = ['客户寄出', '工厂收货', '检测/维修', '客户签收', ''][st];
    o.prog = st < 2
      ? { tone: 'bl', icon: 'clock', title: '待启动', line: '等设备寄到工厂' }
      : { tone: 'or', icon: 'flash', title: '处理中', line: cur || '返厂处理中' };
    o.prog.steps = [
      ['done', 'orders', '认领', '周明 · 12月3日 10:05 认领'],
      st >= 2 ? ['done', 'home', '到厂', '工厂已收货'] : ['cur', 'home', '到厂', cur],
      st >= 3 ? ['done', 'edit', '维修', '已修好'] : st === 2 ? ['cur', 'edit', '维修', cur] : ['no', 'edit', '维修', '检测、维修'],
      st >= 3 ? ['done', 'transfer', '寄回', '已寄回客户'] : ['no', 'transfer', '寄回', '修好后寄回客户'],
      // 页面的算法：前四步都做完后，「完工」这一步就显示成正在做
      st >= 3 ? ['cur', 'check', '完工', '已寄回客户，等提交完工'] : ['no', 'check', '完工', '寄回后提交完工，主管验收']
    ];
    o.charge = chargeCard('free');
    o.tabs = ['返厂流程', '信息', '附件资料']; o.tab = '返厂流程';
    o.main = '<div class="fo warn" data-t="form"><div class="fo-row"><div class="fo-mk warn">!</div><span class="fo-t">返厂维修登记表（签字版）</span><span class="fo-r">未上传</span></div>' +
      '<div class="fo-tip">维修完成后上传；提交完工前必须有</div><div class="fo-btn">' + ico('camera', '#3D56C4', 17) + '上传登记表</div></div>' +
      fcList(st) + '<div class="od-note">返厂工单无需打卡。工厂收货后自动进入「处理中」，寄回客户后才能提交完工；点击快递单号可复制。</div>';
    var base = [['transfer', '转交'], ['requestHold', '申请暂停'], ['appoint', '设置预约']];
    var next = ['CustomerShipped', 'FactoryReceived', 'ShippedBack', 'CustomerSigned'][st];
    o.foot = footer(base.concat(next ? [['factory', FACT[next]]] : [], st >= 3 ? [['complete', '提交完工']] : []));
    return detail(o, toast(s));
  });

  /* 记录返厂节点（pages/factory-node）。s.node 哪一步；s.courier / trackingNo / note；s.photo = 'up' | 'done' */
  var FN = {
    CustomerShipped: { label: '客户寄出', step: 1, notice: '记录客户寄出设备的快递信息，负责工程师会收到提醒。', ph: '选填，如：含电源线 1 根、原包装', after: '保存后负责工程师会收到提醒。', courier: 1 },
    FactoryReceived: { label: '工厂收货', step: 2, notice: '确认设备已到厂。保存后工单自动进入「处理中」，建单人会收到提醒。', photo: 'required', photoLabel: '收货照片', photoTip: '至少 1 张，拍外观和随机配件',
      ph: '选填，如：外箱破损、缺电源线', after: '确认后工单自动进入「处理中」。' },
    ShippedBack: { label: '寄回客户', step: 4, notice: '拍一张寄回的快递单照片就行，快递公司和单号可以不填。寄回后才能提交完工，建单人会收到提醒。', courier: 1, courierOpt: 1,
      photo: 'required', photoLabel: '快递单照片', photoTip: '至少 1 张，拍清楚快递单', ph: '选填，如：含电源线 1 根', after: '保存后等客户签收；寄回之后就可以提交完工。' },
    CustomerSigned: { label: '客户签收', step: 5, notice: '记录客户已签收设备。可上传签收凭证（选填）。', photo: 'optional', photoLabel: '签收凭证', photoTip: '选填，如签收截图',
      ph: '选填，如：客户王工电话确认已收到', after: '保存后返厂流程走完。' }
  };
  var COURIERS = [['顺丰', 'sf'], ['京东', 'jd'], ['德邦', 'db'], ['中通', 'zto'], ['圆通', 'yto'], ['韵达', 'yd'], ['EMS', 'ems'], ['跨越', 'ky']];
  GUIDE.screen('eng3-fnode', function (s) {
    var node = s.node || 'CustomerShipped', d = FN[node], miss = [];
    if (d.courier && !d.courierOpt) { if (!s.courier) miss.push('快递公司'); if (!s.trackingNo) miss.push('快递单号'); }
    if (d.photo === 'required' && s.photo !== 'done') miss.push(d.photoLabel);
    var hint = miss.length ? '还差：' + miss.join('、') : d.after;
    var page = '<div class="fn-head"><div class="fn-tile">' + ico('orders', '#1D1D1F', 19) + '</div><div class="flex1 fn-head-main">' +
      '<div class="fn-head-t ellipsis">' + FAC.name + '</div><div class="fn-head-s ellipsis">' + FAC.no + '<span> · ' + FAC.device + '</span></div></div>' +
      '<span class="fn-step">第 ' + d.step + ' 步</span></div><div class="fn-notice">' + d.notice + '</div>';
    if (d.courier) {
      var req = d.courierOpt ? '' : '<span class="fn-req">*</span>', opt = d.courierOpt ? '<span class="fn-l-r">选填</span>' : '';
      page += '<div class="fn-l"><div>快递公司' + req + '</div>' + opt + '</div><div class="fn-cg">' + COURIERS.map(function (c) {
        return '<div class="fn-c ' + (s.courier === c[0] ? 'on' : '') + '" data-t="courier-' + c[1] + '"><img class="fn-c-logo" alt="" src="' + ASSET['couriers/' + c[1] + '.svg'] + '"><span>' + c[0] + '</span></div>';
      }).join('') + '</div><div class="fn-other">没有你要的？<span class="fn-link">手动填写</span></div>' +
        '<div class="fn-l"><div>快递单号' + req + '</div>' + opt + '</div><div class="fn-r">' + inp('fn-i flex1', 'trackingNo', s, '输入，或者点右边扫码', 'fn-ph') +
        '<div class="fn-scan">' + ico('scan', '#3D56C4', 17) + '<span>扫码</span></div></div>';
    }
    if (d.photo) {
      page += '<div class="fn-l"><div>' + d.photoLabel + (d.photo === 'required' ? '<span class="fn-req">*</span>' : '') + '</div><span class="fn-l-r">' + (s.photo ? '1 张' : d.photoTip) + '</span></div>' +
        '<div class="fn-grid">' + (s.photo ? '<div class="fn-thumb">' + photo('fn-thumb-img', d.photoLabel) +
          (s.photo === 'up' ? '<div class="fn-thumb-mask">上传中</div>' : '<div class="fn-thumb-ok">' + ico('check', '#FFFFFF', 11) + '</div>') +
          '<div class="fn-thumb-del">' + ico('close', '#FFFFFF', 10) + '</div></div>' : '') +
        '<div class="fn-add" data-t="add-photo">' + ico('camera', '#1D1D1F', 22) + '<span>添加照片</span></div></div>';
    }
    page += '<div class="fn-l"><div>备注</div><span class="fn-l-r">选填</span></div>' + area('fn-ta', 'note', s, d.ph, 'fn-ph') + '<div class="fn-space"></div>' +
      '<div class="fn-foot"><div class="fn-hint">' + hint + '</div><div class="fn-btn ' + (miss.length || s.submitting ? 'off' : '') + '" data-t="save">' +
      (node === 'ShippedBack' || node === 'CustomerShipped' ? ico('send-fill', '#FFFFFF', 17) : '') + (s.submitting ? '保存中…' : FACT[node]) + '</div></div>';
    return '<div class="pg-factory-node">' + navBar(d.label, true) + '<div class="page fn">' + page + '</div></div>' + toast(s);
  });
})();
