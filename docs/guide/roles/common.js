/*
 * 所有角色共用的小工具。画面的类名、层级要和小程序的 wxml 一一对应（样式是从真实的 wxss 转出来的）。
 * 演示里的人名、客户、电话都是编的。
 */
var GUIDE = {
  screens: {}, meta: {}, flows: [],
  /** 登记一个画面。meta 可选：{ where: '微信 · 服务通知', device: 'laptop' } */
  screen: function (name, fn, meta) { this.screens[name] = fn; this.meta[name] = meta || {}; },
  /** 登记一段教程。steps: [{ title, desc, who?, ops: [...] }] */
  flow: function (key, label, small, steps) { this.flows.push({ key: key, label: label, small: small, steps: steps }); }
};
/* 一步里的动作 */
var S = function (name, state) { return { op: 'screen', name: name, state: state || {} }; };   // 换到某个画面
var W = function (ms) { return { op: 'wait', ms: ms }; };                                        // 停一会儿
var P = function (sel) { return { op: 'tap', sel: sel }; };                                      // 手指点 data-t="sel" 的元素
var T = function (key, text) { return { op: 'type', key: key, text: text }; };                   // 点 data-t="key" 再逐字打出 text（写进 state[key]）
var X = function (patch) { return { op: 'set', patch: patch }; };                                // 改画面状态
var R = function (sel) { return { op: 'reveal', sel: sel }; };                                   // 把 data-t="sel" 的元素滚到看得见（不点）

function h(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
/** <ui-icon name color size />；图标来自小程序的 utils/icons.js */
function ico(name, color, size) {
  return '<span class="cp-ui-icon"><img class="ui-icon" alt="" src="' + mpIcon(name, color) + '" style="width:' + size + 'px;height:' + size + 'px"></span>';
}
/** <avatar user size />：没有头像图时显示姓 */
function avatar(u, size, bg, color) {
  return '<span class="cp-avatar"><div class="avatar" style="width:' + size + 'px;height:' + size + 'px;background:' + (bg || '#ECECEA') + ';color:' + (color || '#3A3A3C') + ';font-size:' + (size * 0.42) + 'px"><span>' + h(u.surname || String(u.name || '').charAt(0)) + '</span></div></span>';
}
/** <urgency-tag urgency size /> */
function urgency(u, md) {
  var m = { Urgent: ['紧急', '#FBEDEE', '#C81E2B'], Normal: ['一般', '#F0F0EE', '#3A3A3C'], Consult: ['咨询', '#F0F0EE', '#636366'] }[u];
  return m ? '<span class="cp-urgency-tag"><span class="urgency-tag ' + (md ? 'md' : '') + '" style="background:' + m[1] + ';color:' + m[2] + '">' + m[0] + '</span></span>' : '';
}
/** 微信自己的东西（示意）：状态栏和胶囊、确认框、提示、底部菜单 */
var WX = {
  status: function () {
    return '<div class="wx-status"><span>9:41</span><span></span></div><div class="wx-capsule"><i class="d"></i><i class="l"></i><i class="o"></i></div>';
  },
  /** wx.showModal；确定按钮带 data-t="modal-ok"，取消带 data-t="modal-cancel"；okColor 是确定按钮的字色 */
  modal: function (title, text, ok, cancel, okColor) {
    return '<div class="wx-mask"><div class="wx-modal">' + (title ? '<h4>' + title + '</h4>' : '<h4 style="padding-bottom:0"></h4>') + '<p>' + text + '</p><div class="bt">' +
      (cancel === false ? '' : '<div data-t="modal-cancel">' + (cancel || '取消') + '</div>') + '<div data-t="modal-ok"' + (okColor ? ' style="color:' + okColor + '"' : '') + '>' + (ok || '确定') + '</div></div></div></div>';
  },
  /** wx.showToast / showLoading：kind = 'ok' | 'loading' | 'none'（none 是只有文字的黑条） */
  toast: function (kind, text) {
    if (kind === 'none') return '<div class="wx-toast none">' + text + '</div>';
    var svg = kind === 'loading'
      ? '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M20 5a15 15 0 1 1-15 15" /></svg>'
      : '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21l8 8 16-17" /></svg>';
    return '<div class="wx-toast ' + kind + '">' + svg + text + '</div>';
  },
  /** wx.showActionSheet：items 文字数组，第 i 项带 data-t="as-i" */
  actionSheet: function (items) {
    return '<div class="wx-mask bottom"><div class="wx-as">' + items.map(function (t, i) { return '<div data-t="as-' + i + '">' + t + '</div>'; }).join('') + '<div class="cancel" data-t="as-cancel">取消</div></div></div>';
  }
};
/** <nav-bar title back />（自定义导航栏，占 88px：状态栏 44 + 标题栏 44） */
function navBar(title, back, bg) {
  return '<div class="cp-nav-bar"><div style="height:88px"></div><div class="nav nav-fixed" style="padding-top:44px;background:' + (bg || '#F6F6F4') + ';color:#1D1D1F"><div class="nav-bar" style="height:44px">' +
    '<div class="nav-side nav-left" style="width:97px">' + (back === false ? '' : '<div class="nav-back" data-t="back"><img class="nav-back-icon" alt="" src="' + mpIcon('back', '#1D1D1F') + '"></div>') + '</div>' +
    '<div class="nav-title">' + (title ? '<span class="ellipsis">' + h(title) + '</span>' : '') + '</div><div class="nav-side nav-right" style="width:97px"></div></div></div></div>';
}
/**
 * 底部菜单（custom-tab-bar）。role: Engineer / Sales / Supervisor / Boss / Assistant；on: 当前选中的 key。
 * 每一项带 data-t="tab-<key>"。各角色有哪几项，和 custom-tab-bar/index.js 里一致。
 */
var TABBARS = {
  Engineer: [['home', '首页', 'home'], ['orders', '大厅', 'orders'], ['create', '新建', 'plus', 1], ['hours', '工时', 'clock'], ['me', '我的', 'user']],
  Sales: [['home', '首页', 'home'], ['orders', '工单', 'orders'], ['create', '新建', 'plus', 1], ['extra', '客户', 'team'], ['me', '我的', 'user']],
  Supervisor: [['home', '首页', 'home'], ['orders', '工单', 'orders'], ['create', '新建', 'plus', 1], ['extra', '统计', 'chart'], ['me', '我的', 'user']],
  Boss: [['home', '总览', 'home'], ['orders', '工单', 'orders'], ['extra-stats', '统计', 'chart'], ['extra-customers', '客户', 'team'], ['me', '我的', 'user']],
  Assistant: [['home', '审批', 'user-add', 0, 1], ['extra', '人员', 'team'], ['hours', '工时', 'clock'], ['me', '我的', 'user']]
};
function tabbar(role, on) {
  return '<div class="cp-tabbar"><div class="tabbar">' + TABBARS[role].map(function (t) {
    if (t[3]) {
      return '<div class="tab tab-center" data-t="tab-' + t[0] + '"><div class="center-btn" style="background:#1D1D1F;box-shadow:0 4px 12px rgba(0,0,0,.22)"><img class="center-icon" alt="" src="' + mpIcon(t[2], '#FFFFFF') + '"></div>' +
        '<span class="label label-center" style="color:#1D1D1F">' + t[1] + '</span></div>';
    }
    var sel = on === t[0];
    // 没有实心版本的图标（t[4]）选中时用同一个图标换成蓝色
    var src = sel ? (mpIcon(t[4] ? t[2] : t[2] + '-fill', '#5B77F0') || mpIcon(t[2], '#5B77F0')) : mpIcon(t[2], '#8A8A8E');
    return '<div class="tab" data-t="tab-' + t[0] + '"><div class="icon-box"><img class="icon" alt="" src="' + src + '"></div><span class="label ' + (sel ? 'on' : '') + '">' + t[1] + '</span></div>';
  }).join('') + '</div></div>';
}

/* ---------- 工单详情里「修改设备资料」「删除工单」用到的几块（pages/order-detail，v2.29 / v2.30），各角色共用 ---------- */
var OD = {
  caret: '<i style="display:inline-block;width:2px;height:1.15em;margin-left:1px;background:#5B77F0;vertical-align:-0.18em"></i>',
  val: function (s, key, ph, phCls) {
    var v = s[key] || '', on = s.focus === key;
    return (v ? h(v) : (on ? '' : '<span class="' + phCls + '">' + ph + '</span>')) + (on ? OD.caret : '');
  },
  /** 「设备资料」标题右边的链接：mode = 'direct' | 'request' | 'wait'（修改申请审批中）| ''；more = 后面还有的链接 */
  devLinks: function (mode, more) {
    return '<div class="od-links">' + (mode === 'wait' ? '<span class="od-link-wait">修改申请审批中</span>'
      : mode ? '<span class="od-link" data-t="dev-edit">' + (mode === 'direct' ? '修改资料' : '申请修改') + '</span>' : '') + (more || '') + '</div>';
  },
  /** 修改设备资料的底部面板。输入框：dvProject / dvName / dvModel / dvSn / dvNote，没改过的显示 d 里原来的 */
  devSheet: function (s, mode, d) {
    var req = mode === 'request', st = Object.assign({}, d, s);
    var row = function (label, key, ph) {
      return '<div class="od-dv-row"><span class="od-dv-label">' + label + '</span><div class="od-dv-input" data-t="' + key + '" style="line-height:44px;white-space:nowrap;overflow:hidden">' + OD.val(st, key, ph, 'placeholder') + '</div></div>';
    };
    var box = function (key, ph) {
      return '<div class="od-sheet-input" data-t="' + key + '" style="display:flex;align-items:center;white-space:nowrap;overflow:hidden"><span>' + OD.val(st, key, ph, 'placeholder') + '</span></div>';
    };
    return '<div class="mask"></div><div class="sheet od-appt"><div class="sheet-handle"></div><div class="row-between od-appt-head"><span class="od-appt-title">' + (req ? '申请修改设备资料' : '修改设备资料') + '</span><span class="muted od-appt-cancel">取消</span></div>' +
      '<div class="od-appt-sub muted">' + (req ? '提交后由售后主管审批，同意后才会改；驳回则保持原样。' : '改完马上生效，工单记录里会留一条「原来 → 改成」。') + '</div>' +
      '<div class="od-dv-scroll" style="overflow:hidden"><div class="od-sheet-label od-dv-first">项目编号</div>' + box('dvProject', '请填写项目编号') +
      '<div class="od-dv"><div class="row-between od-dv-head"><span class="od-dv-title">设备 1</span><span class="od-dv-del">删除</span></div>' +
      row('名称', 'dvName', '如：高压反应釜') + row('型号', 'dvModel', '如：HTR-250') + row('编号', 'dvSn', '选填') + '</div>' +
      '<div class="od-dv-add" data-t="dv-add">' + ico('plus', '#3D56C4', 16) + '<span>加一台设备</span></div>' +
      (req ? '<div class="od-sheet-label">修改原因<span class="od-sheet-opt">（必填）</span></div>' + box('dvNote', '如：现场铭牌上的型号和工单不一致') : '') +
      '<div class="od-dv-pad"></div></div><div class="btn-primary od-appt-btn od-dv-btn" data-t="dv-ok">' + (req ? '提交申请' : '保存') + '</div></div>';
  },
  /** wx.showModal({ editable: true })，红色确定键 */
  ask: function (s, key, title, ph, ok) {
    return '<div class="wx-mask"><div class="wx-modal"><h4>' + title + '</h4><div class="wx-modal-input" data-t="' + key + '">' + OD.val(s, key, ph, 'wx-modal-ph') + '</div>' +
      '<div class="bt"><div data-t="modal-cancel">取消</div><div data-t="modal-ok" style="color:#C81E2B">' + ok + '</div></div></div></div>';
  },
  /** 直接删除时的确认框 */
  delModal: function () { return WX.modal('删除工单', '删除后所有人都看不到这张工单，自己不能恢复。确定删除？', '删除', '取消', '#C81E2B'); },
  /** 申请提示里的一行。r = { icon, title, time, text, lines, act: 'decide' | 'wait', wait } */
  notice: function (r) {
    return '<div class="nb-row"><div class="nb-main"><div class="nb-ic todo">' + ico(r.icon, '#8A5A07', 20) + '</div><div class="nb-body">' +
      '<div class="nb-head"><span class="nb-title">' + r.title + '</span><span class="nb-time num-font">' + r.time + '</span></div><div class="nb-text">' + r.text + '</div>' +
      (r.lines ? '<div class="nb-lines">' + r.lines.map(function (l) { return '<div class="nb-line">' + l + '</div>'; }).join('') + '</div>' : '') + '</div></div>' +
      (r.act === 'decide' ? '<div class="nb-act"><div class="nb-btn ghost" data-t="req-no">驳回</div><div class="nb-btn" data-t="req-yes">同意</div></div>'
        : '<div class="nb-act"><span class="nb-wait">' + r.wait + '</span><div class="nb-btn ghost" data-t="req-cancel">撤回</div></div>') + '</div>';
  },
  /** 被驳回以后，提的人看到的那一行 */
  rejected: function (text) {
    return '<div class="nb-row"><div class="nb-main"><div class="nb-ic">' + ico('info', '#1D1D1F', 20) + '</div><div class="nb-body"><div class="nb-text od-nb-plain">' + text + '</div></div></div></div>';
  },
  notices: function (html) { return html ? '<div class="nb-card od-notices" data-t="notices">' + html + '</div>' : ''; },
  /** 页面最下面的删除入口：mode = 'direct' | 'request' | 'wait' | '' */
  del: function (mode) {
    if (!mode) return '';
    return '<div class="od-del">' + (mode === 'wait' ? '<span class="od-del-wait" data-t="del-btn">删除申请审批中</span>'
      : '<span class="od-del-btn" data-t="del-btn">' + (mode === 'request' ? '申请删除工单' : '删除工单') + '</span>') + '</div>';
  }
};
