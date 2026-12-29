/*
 * 所有人先看 · 画面：注册 / 登录 / 等待审批 / 首次设头像（pages/login）、首页（pages/home + home-engineer）、
 * 审批人那边（pages/home + home-assistant、pages/registration）、我的（pages/me）、提醒设置（pages/notices）、
 * 通知（pages/inbox）、修改密码（pages/password）、顶部通知卡片（custom-tab-bar 的 tsk / ts-*）。
 * 微信自己的界面（服务通知、订阅消息授权弹窗、选头像面板、原生导航栏、开关）是示意，样式在 frame.css 末尾（wx- 开头）。
 * 人名、手机号、公司、单号都是编的。
 */
var CM = { name: '周明', surname: '周', phone: '13800001234', masked: '138****1234', pwd: 'Htlab2026', newPwd: 'Zhouming88' };
var CM_ASST = { name: '许婉', surname: '许' };   // 总经理助理（审批人）
var CM_SUP = '韩立新';                            // 售后主管（指派工单的人）
var CM_ORDER = { customer: '苏州启衡生物科技有限公司', no: 'SH-20261208-003' };

/* ---------- 小工具 ---------- */
function cmDots(v) { return v ? new Array(String(v).length + 1).join('•') : ''; }
/** <input> 换成 div：有字显示字（secret 显示圆点），没字显示页面自己的占位字；正在输入时后面有光标 */
function cmInput(s, key, cls, ph, phCls, secret) {
  var v = s[key] || '';
  return '<div class="' + cls + '" data-t="' + key + '" style="display:flex;align-items:center;white-space:nowrap;overflow:hidden">' +
    (v ? '<span' + (secret ? ' style="letter-spacing:2px"' : '') + '>' + h(secret ? cmDots(v) : v) + '</span>' : '') +
    (s.focus === key ? '<i class="wx-caret"></i>' : '') +
    (v ? '' : '<span class="' + phCls + '">' + ph + '</span>') + '</div>';
}
/** 用户选好的头像照片：纯色占位（不放真人照片） */
var CM_PHOTO = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" fill="#9DB1F6"/><circle cx="60" cy="48" r="20" fill="#FFFFFF" opacity=".9"/><path d="M22 120c0-22 17-38 38-38s38 16 38 38z" fill="#FFFFFF" opacity=".9"/></svg>');
/** <avatar user size />：set = 已经换成照片 */
function cmAvatar(size, set) {
  if (!set) return avatar(CM, size);
  return '<span class="cp-avatar"><div class="avatar" style="width:' + size + 'px;height:' + size + 'px;background:#E5E5E3;color:#3A3A3C;font-size:' + (size * 0.42) + 'px"><img class="avatar-img" alt="头像照片（示意）" src="' + CM_PHOTO + '"></div></span>';
}
function cmLogo() { return (typeof ASSET !== 'undefined' && ASSET['logo.png']) ? '<img alt="" src="' + ASSET['logo.png'] + '">' : ''; }

/* ---------- 微信自己的界面（示意） ---------- */
/** 微信原生导航栏（提醒设置、修改密码这两页没用自定义导航栏） */
function cmWxNav(title) {
  return '<div class="wx-nav"><i class="wx-nav-back" data-t="back"></i>' + h(title) + '</div><div class="wx-nav-sp"></div>';
}
/** 订阅消息授权弹窗：item 是模板名；always = 有没有勾「总是保持以上选择，不再询问」 */
function cmSubSheet(item, always) {
  return '<div class="wx-mask bottom"><div class="wx-sub"><div class="wx-sub-hd">' + cmLogo() + '<b>霍桐售后工单</b><span>申请</span></div>' +
    '<div class="wx-sub-tt">发送一次以下消息</div>' +
    '<div class="wx-sub-it"><i class="wx-sub-ck"></i><span>' + item + '</span></div>' +
    '<div class="wx-sub-al" data-t="sub-always"><i class="wx-sub-box ' + (always ? 'on' : '') + '"></i><span>总是保持以上选择，不再询问</span></div>' +
    '<div class="wx-sub-bt"><div data-t="sub-cancel">取消</div><div class="ok" data-t="sub-allow">允许</div></div></div></div>';
}
/** 微信「服务通知」里的一条消息 */
function cmWxNotice(time, title, rows) {
  return '<div class="wx-chat"><div class="wx-chat-nav">服务通知</div><div class="wx-chat-time">' + time + '</div>' +
    '<div class="wx-card" data-t="wx-open"><div class="wx-card-hd">' + cmLogo() + '<span>霍桐售后工单</span></div>' +
    '<div class="wx-card-tt">' + title + '</div>' +
    rows.map(function (r) { return '<div class="wx-card-kv"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join('') +
    '<div class="wx-card-ft"><span>进入小程序查看</span><i>›</i></div></div></div>';
}
/** 选头像面板（<button open-type="chooseAvatar"> 调出来的） */
function cmAvatarPanel() {
  return '<div class="wx-mask bottom"><div class="wx-avp"><div data-t="avp-wx"><img alt="" src="' + CM_PHOTO + '">用微信头像</div>' +
    '<div data-t="avp-album">从相册选择</div><div data-t="avp-camera">拍照</div><div class="cancel" data-t="avp-cancel">取消</div></div></div>';
}

/* ---------- pages/login 共用的几块 ---------- */
/** <nav-bar back="{{false}}" fixed="{{false}}" background="transparent" /> */
function cmLgNav() {
  return '<div class="cp-nav-bar"><div class="nav" style="padding-top:44px;background:transparent;color:#1D1D1F"><div class="nav-bar" style="height:44px">' +
    '<div class="nav-side nav-left" style="width:97px"></div><div class="nav-title"></div><div class="nav-side nav-right" style="width:97px"></div></div></div></div>';
}
function cmLg(inner, vh) {
  return '<div class="pg-login" style="overflow:hidden' + (vh ? ';--mp-vh:' + vh + 'px' : '') + '"><div class="lg">' + cmLgNav() + inner + '</div></div>';
}
function cmLgBack() { return '<div class="lg-back" data-t="lg-back">' + ico('arrow-left', '#1D1D1F', 26) + '</div>'; }
function cmLgEye() { return '<div class="lg-eye">' + ico('eye', '#8E8E93', 22) + '</div>'; }
function cmLgAgree(s) {
  return '<div class="lg-agree"><div class="lg-ck ' + (s.agreed ? 'on' : '') + '" data-t="agree">' + (s.agreed ? ico('check', '#FFFFFF', 12) : '') + '</div>' +
    '<div class="lg-agree-text">已阅读并同意<span class="lg-link">《用户隐私保护指引》</span></div></div>';
}
var cmMapCache = '';
/** utils/worldmap.js 的 src()：点阵世界地图 */
function cmMapSrc() {
  if (!cmMapCache) {
    cmMapCache = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="1010" height="520" viewBox="0 80 1010 520">' +
      '<path d="' + CM_WORLD_DOTS + '" fill="none" stroke="#D9D9D5" stroke-width="5.4" stroke-linecap="round"/></svg>');
  }
  return cmMapCache;
}

/* ===== 欢迎页（pages/login，step = welcome） ===== */
GUIDE.screen('cm-welcome', function () {
  // 头像的位置：worldmap.at(205, 285) / (560, 330) / (800, 300)
  var pins = [['20.30%', '39.42%', 0], ['55.45%', '48.08%', 0], ['79.21%', '42.31%', 1]];
  return cmLg('<div class="lg-map"><img class="lg-map-img" alt="" src="' + cmMapSrc() + '">' + pins.map(function (p) {
    return '<div class="lg-pin ' + (p[2] ? 'big' : '') + '" style="left:' + p[0] + ';top:' + p[1] + '">' + ico('user-fill', '#FFFFFF', p[2] ? 24 : 20) + '</div>';
  }).join('') + '</div>' +
    '<div class="lg-wt">霍桐售后服务</div><div class="lg-ws">报修、上门、闭环，工单全程可查</div>' +
    '<div class="lg-foot"><div class="lg-btn" data-t="to-login">登录</div><div class="lg-btn ghost" data-t="to-register">注册账号</div>' +
    '<div class="lg-sw">查看<span class="lg-link">《用户隐私保护指引》</span></div></div>');
});

/* ===== 登录（step = login）。s: phone / password / agreed / busy / toast ===== */
GUIDE.screen('cm-login', function (s) {
  return cmLg('<div class="lg-body">' + cmLgBack() +
    '<div class="lg-tt">登录</div><div class="lg-st">欢迎回来，输入手机号和密码继续</div>' +
    '<div class="lg-form"><div class="lg-label">手机号</div><div class="lg-input">' + cmInput(s, 'phone', 'flex1 lg-ipt num-plain', '请输入手机号', 'lg-ph') + '</div>' +
    '<div class="lg-label">密码</div><div class="lg-input">' + cmInput(s, 'password', 'flex1 lg-ipt', '请输入密码', 'lg-ph', true) + cmLgEye() + '</div></div>' +
    '<div class="lg-tip">忘记密码请联系售后主管重置</div>' +
    '<div class="lg-btn ' + (s.busy ? 'busy' : '') + '" data-t="submit">' + (s.busy ? '登录中…' : '登录') + '</div>' + cmLgAgree(s) + '</div>') +
    (s.toast === 'loading' ? WX.toast('loading', '登录中') : '');
});

/* ===== 注册（step = register）。s: name / phone / password / confirm / agreed / busy / sub（微信授权弹窗）/ toast ===== */
GUIDE.screen('cm-register', function (s) {
  return cmLg('<div class="lg-body">' + cmLgBack() +
    '<div class="lg-tt">注册账号</div><div class="lg-st">提交后由管理员审批并分配岗位</div>' +
    '<div class="lg-form"><div class="lg-label">姓名</div><div class="lg-input">' + cmInput(s, 'name', 'flex1 lg-ipt', '请填写真实姓名', 'lg-ph') + '</div>' +
    '<div class="lg-label">手机号</div><div class="lg-input">' + cmInput(s, 'phone', 'flex1 lg-ipt num-plain', '请输入手机号，以后用它登录', 'lg-ph') + '</div>' +
    '<div class="lg-label">设置密码</div><div class="lg-input">' + cmInput(s, 'password', 'flex1 lg-ipt', '至少 8 位，含字母和数字', 'lg-ph', true) + cmLgEye() + '</div>' +
    '<div class="lg-label">确认密码</div><div class="lg-input">' + cmInput(s, 'confirm', 'flex1 lg-ipt', '再输入一次密码', 'lg-ph', true) + cmLgEye() + '</div></div>' +
    '<div class="lg-btn lg-btn-gap ' + (s.busy ? 'busy' : '') + '" data-t="submit">' + (s.busy ? '提交中…' : '提交注册') + '</div>' + cmLgAgree(s) +
    '<div style="height:24px"></div></div>') +
    (s.sub ? cmSubSheet('审核结果通知', false) : '') + (s.toast === 'loading' ? WX.toast('loading', '提交中') : '');
});

/* ===== 等待审批（step = pending）：刚提交注册，并且同意了微信通知 =====
   画面按高一点的手机算（830）：按 780 算的话，最下面那行「有结果时会通过微信…」会和「我知道了」叠在一起。 */
GUIDE.screen('cm-pending', function () {
  return cmLg('<div class="lg-body"><div class="lg-big">' + ico('clock', '#1D1D1F', 52) + '</div>' +
    '<div class="lg-tt lg-tt-tight">等待审批</div><div class="lg-st">注册申请已提交，管理员审批后即可登录</div>' +
    '<div class="lg-steps">' +
    '<div class="lg-step"><div class="lg-mk">' + ico('check', '#1D1D1F', 20) + '</div><div class="flex1"><div class="lg-step-t">提交申请</div><div class="lg-step-s">今天 14:20</div></div></div>' +
    '<div class="lg-step"><div class="lg-mk"><div class="lg-ring on"></div></div><div class="flex1"><div class="lg-step-t">管理员审批</div><div class="lg-step-s">进行中，一般当天处理</div></div></div>' +
    '<div class="lg-step last"><div class="lg-mk"><div class="lg-ring"></div></div><div class="flex1"><div class="lg-step-t off">登录使用</div><div class="lg-step-s">通过后用手机号和密码登录</div></div></div>' +
    '</div>' +
    '<div class="lg-kv"><div class="lg-kv-row"><span class="lg-kv-k">手机号</span><span class="lg-kv-v num-plain">' + CM.phone + '</span></div>' +
    '<div class="lg-kv-row"><span class="lg-kv-k">姓名</span><span class="lg-kv-v">' + CM.name + '</span></div></div>' +
    '<div class="lg-hint">' + ico('bell', '#8E8E93', 18) + '<span>有结果时会通过微信「服务通知」提醒你</span></div></div>' +
    '<div class="lg-foot"><div class="lg-btn" data-t="to-login">我知道了</div><div class="lg-sw">等太久？联系售后主管帮你处理</div></div>', 830);
});

/* ===== 首次登录：设置头像（step = avatar）。s: panel（选头像面板）/ uploading / set / toast ===== */
GUIDE.screen('cm-avatar', function (s) {
  return cmLg('<div class="lg-body"><div class="lg-skip-row">' + (s.set ? '' : '<div class="lg-skip" data-t="skip">跳过</div>') + '</div>' +
    '<div class="lg-tt lg-tt-avatar">' + (s.set ? '头像已设置' : '设置头像') + '</div>' +
    '<div class="lg-st">' + (s.set ? '以后可以在「我的」里随时更换' : '头像会显示在工单和打卡记录里') + '</div>' +
    '<button class="lg-av ' + (s.set ? 'has' : '') + '" style="font-family:inherit' + (s.set ? ';border:0' : '') + '">' +
    (s.set ? '<img class="lg-av-img" alt="头像照片（示意）" src="' + CM_PHOTO + '">' : '<span class="lg-av-name">' + CM.surname + '</span>') + '</button>' +
    (s.uploading ? '<div class="lg-av-note">头像上传中…</div>' : s.set ? '<div class="lg-av-note link">重新选择</div>' : '<div class="lg-av-note">还没有头像，默认显示姓氏</div>') +
    '<div class="lg-kv lg-kv-avatar"><div class="lg-kv-row"><span class="lg-kv-k">姓名</span><span class="lg-kv-v">' + CM.name + '</span></div>' +
    '<div class="lg-kv-row"><span class="lg-kv-k">岗位</span><span class="lg-kv-v">售后工程师 · 售后部门</span></div>' +
    '<div class="lg-kv-row"><span class="lg-kv-k">手机号</span><span class="lg-kv-v num-plain">' + CM.masked + '</span></div></div></div>' +
    '<div class="lg-foot">' + (s.set ? '<div class="lg-btn" data-t="enter">进入工作台</div>'
      : '<button class="lg-btn lg-btn-icon ' + (s.uploading ? 'busy' : '') + '" data-t="use-wx" style="border:0;font-family:inherit">' + ico('wechat', '#FFFFFF', 22) + '<span>' + (s.uploading ? '上传中…' : '使用微信头像') + '</span></button>' +
        '<div class="lg-btn ghost lg-btn-icon">' + ico('camera', '#1D1D1F', 20) + '<span>从相册选择或拍照</span></div>') + '</div>') +
    (s.panel ? cmAvatarPanel() : '') + (s.toast === 'loading' ? WX.toast('loading', '上传中') : s.toast === 'done' ? WX.toast('none', '头像已更新') : '');
});

/* ===== 微信 · 服务通知（示意）：审批人收到的、申请人收到的 ===== */
GUIDE.screen('cm-wx-new', function () {
  return cmWxNotice('14:20', '用户注册审核通知', [['申请人', CM.name], ['手机号', CM.phone], ['申请时间', '2026年12月08日 14:20'], ['备注', CM.name + ' 申请注册账号，请审批']]);
}, { where: '微信 · 服务通知' });
GUIDE.screen('cm-wx-result', function () {
  return cmWxNotice('14:26', '审核结果通知', [['申请人', CM.name], ['审核结果', '已通过'], ['备注', '审批已通过，请用手机号和密码登录'], ['审核时间', '2026年12月08日 14:26']]);
}, { where: '微信 · 服务通知' });

/* ===== 首页的页头（pages/home） ===== */
function cmHomeHead(user, sub, avatarHtml) {
  return '<div class="home-pin"><div style="height:44px"></div><div class="head" style="height:44px;padding-right:97px"><div class="head-user">' +
    '<div class="head-avatar">' + avatarHtml + '</div><div class="head-text"><div class="head-name ellipsis">' + user.name + '</div><div class="head-sub ellipsis">' + sub + '</div></div></div></div></div>';
}
/** 底部菜单；dot = 「我的」上有红点（有没看过的通知） */
function cmTabbar(role, on, dot) {
  var t = tabbar(role, on);
  return dot ? t.replace(/(data-t="tab-me"><div class="icon-box"><img[^>]*>)/, '$1<div class="tab-dot"></div>') : t;
}
/** 顶部通知卡片（custom-tab-bar 的 tsk）：一条「新工单指派给你」。s.left 剩几秒；s.open 展开；s.still 不再播放滑下来的动画 */
function cmTopCard(s) {
  var open = !!s.open, left = s.left || 6, C = '#5B77F0';
  return '<div class="cp-tabbar"><div class="tsk" style="top:94px"><div class="ts"' + (s.still ? ' style="animation:none"' : '') + '>' +
    '<div class="ts-hd" data-t="ts-hd"><div class="ts-ci" style="border-color:' + C + '"><img class="ts-ci-i" alt="" src="' + mpIcon('user-add', C) + '"></div>' +
    '<span class="ts-title">新工单指派给你</span><img class="ts-x" alt="" src="' + mpIcon(open ? 'up' : 'down', '#6E6E73') + '">' +
    '<div class="ts-xb" data-t="ts-close"><img class="ts-x" alt="关闭" src="' + mpIcon('close', '#6E6E73') + '"></div></div>' +
    (open ? '<div class="ts-bd">' + CM_SUP + '把工单指派给你，请及时处理</div>' +
      '<div class="ts-mt"><div class="ts-mi"><img class="ts-mi-i" alt="" src="' + mpIcon('clock', '#8A8A8E') + '">刚刚</div>' +
      '<div class="ts-mi"><img class="ts-mi-i" alt="" src="' + mpIcon('orders', '#8A8A8E') + '">' + CM_ORDER.customer + ' · ' + CM_ORDER.no + '</div></div>' +
      '<div class="ts-bt"><div class="ts-b" data-t="ts-view">去看看</div></div>' : '') +
    '<div class="ts-ft" data-t="ts-ft"><span>' + (open ? '已留住，点右上角的叉关闭' : left + ' 秒后自动收起，点一下留住') + '</span>' +
    '<div class="ts-bar" style="width:' + (open ? '100%' : Math.round(left / 6 * 100) + '%') + ';background:' + C + '"></div></div></div></div></div>';
}

/* ===== 首页（pages/home + components/home-engineer）：售后工程师，手上没有进行中的单 =====
   s.tip !== false 显示「开启工单提醒」卡片；s.modal 说明弹窗；s.sub 微信授权弹窗（s.always 勾了「总是保持」）；s.toast；
   s.ts 顶部通知卡片；s.dot「我的」红点；s.av 头像换成了照片；s.old 以前做过几张单（已闭环 2） */
GUIDE.screen('cm-home', function (s) {
  var groups = [['进行中', 0, 1], ['待验收', 0], ['已闭环', s.old ? 2 : 0], ['已退出', 0], ['全部', s.old ? 2 : 0]];
  return '<div class="pg-home"><div class="page tabbar-space">' + cmHomeHead(CM, '12月8日 周二', cmAvatar(36, s.av)) +
    (s.tip !== false ? '<div class="nb-card sub-tip"><div class="nb-row"><div class="nb-main"><div class="nb-ic">' + ico('bell', '#1D1D1F', 20) + '</div>' +
      '<div class="nb-body"><div class="nb-title">开启工单提醒</div><div class="nb-text">指派和审批结果第一时间通知你</div></div>' +
      '<div class="nb-side"><div class="nb-btn" data-t="tip-open">去开启</div><div class="nb-x" data-t="tip-close">' + ico('close', '#8E8E93', 18) + '</div></div></div></div></div>' : '') +
    '<div class="cp-home-engineer"><div class="he-pin" style="top:88px"><div class="sheet-top">' +
    '<div class="ban"><div class="ht"><div class="ht-t ellipsis">现在没有进行中的工单</div><div class="ht-s">大厅有 3 张单等人认领，其中 1 张紧急，可以去认领</div></div>' +
    '<div class="acts"><div class="btn pri">去认领</div><div class="btn">新建工单</div></div></div>' +
    '<div class="tabs-scroll"><div class="tabs">' + groups.map(function (g) {
      return '<div class="tab-i ' + (g[2] ? 'on' : '') + '">' + g[0] + '<span class="tab-n">' + g[1] + '</span></div>';
    }).join('') + '</div></div>' +
    '<div class="tools"><div class="inp">' + ico('search', '#8A8A8E', 18) + '<div class="inp-in"><span class="inp-ph">搜索客户、单号、设备</span></div></div>' +
    '<div class="fbtn">' + ico('sliders', '#1D1D1F', 18) + '筛选</div></div>' +
    '</div></div><div class="list"><div class="state-box">这一组暂时没有工单</div></div></div>' +
    '</div></div>' + cmTabbar('Engineer', 'home', s.dot) + (s.ts ? cmTopCard(s) : '') +
    (s.modal ? WX.modal('开启工单提醒', '开启后，工单指派、转交、审批结果会通过微信"服务通知"提醒你。请在接下来的弹窗中勾选"总是保持以上选择，不再询问"，再点"允许"。', '去开启', '暂不') : '') +
    (s.sub ? cmSubSheet('工单处理进度通知', s.always) : '') +
    (s.toast === 'ok' ? WX.toast('ok', '提醒已开启') : '');
});

/* ===== 审批人的首页（pages/home + components/home-assistant）：总经理助理，1 条待审批 ===== */
GUIDE.screen('cm-asst-home', function () {
  var tabs = [['待审批', 1, 1], ['已通过', 8], ['已驳回', 1]];
  return '<div class="pg-home"><div class="page tabbar-space">' + cmHomeHead(CM_ASST, '12月8日 周二 · 总经办', avatar(CM_ASST, 36)) +
    '<div class="cp-home-assistant"><div class="ha"><div class="ha-pin" style="top:88px"><div class="az-tabs">' + tabs.map(function (t) {
      return '<div class="az-tab ' + (t[2] ? 'is-on' : '') + '">' + t[0] + (t[1] ? '<span class="az-tab-n">(' + t[1] + ')</span>' : '') + '</div>';
    }).join('') + '</div>' +
    '<div class="az-sort"><div class="ha-sort">提交时间：<span class="az-sort-v">最新在前</span>' + ico('down', '#1D1D1F', 16) + '</div>' +
    '<div class="az-sort-r">' + ico('sliders', '#1D1D1F', 16) + '筛选</div></div></div>' +
    '<div class="az-card" data-t="reg-card"><div class="az-card-hd"><div class="az-grow"><div class="az-lb">申请编号</div><div class="az-id az-num">REG-1208-027</div></div>' +
    '<div class="az-badge">刚提交</div></div><div class="az-band">待审批</div>' +
    '<div class="az-kv is-first"><div class="az-kv-i">申请人<div class="az-kv-v">' + CM.name + '</div></div><div class="az-kv-i">手机号<div class="az-kv-v az-num">' + CM.phone + '</div></div></div>' +
    '<div class="az-kv"><div class="az-kv-i">提交时间<div class="az-kv-v az-num">今天 14:20</div></div><div class="az-kv-i">已等待<div class="az-kv-v is-blue">4 分钟</div></div></div></div>' +
    '</div></div></div></div>' + tabbar('Assistant', 'home');
});

/* ===== 一条注册申请（pages/registration）。s.position 选了哪个岗位（部门跟着带出来）；s.modal / s.toast / s.busy ===== */
var CM_POSITIONS = [
  { key: 'Engineer', name: '售后工程师', dept: '售后部门', can: '认领工单、打卡、写每日工作、提交完工', cannot: '指派、定价、审批注册、登录电脑后台' },
  { key: 'Sales', name: '销售', dept: '销售部门', can: '新建工单、看自己的客户和工单、报价', cannot: '看别人的客户、指派、审批注册、登录电脑后台' },
  { key: 'SalesManager', name: '销售主管', dept: '销售部门', can: '销售能做的，加上看本分公司的全部工单、审核收费', cannot: '指派、定价、审批注册、登录电脑后台' },
  { key: 'Supervisor', name: '售后主管', dept: '售后部门', can: '指派、验收闭环、定价、看统计、批暂停和协助人', cannot: '登录电脑后台（要另外开管理员权限）' }
];
GUIDE.screen('cm-reg', function (s) {
  var picked = CM_POSITIONS.filter(function (p) { return p.key === s.position; })[0], dept = picked ? picked.dept : '';
  return '<div class="pg-registration">' + navBar('REG-1208-027', true) + '<div class="rg-page">' +
    '<div class="az-sec">申请人信息</div><div class="az-box">' +
    '<div class="az-strip"><div class="az-strip-no az-num">1</div><div class="az-grow"><div class="az-lb">姓名（可以改成真名）</div><div class="az-input">' + CM.name + '</div></div></div>' +
    '<div class="az-band">待审批</div>' +
    '<div class="az-kv is-first"><div class="az-kv-i">手机号<div class="az-kv-v az-num">' + CM.phone + '</div></div><div class="az-kv-i">申请编号<div class="az-kv-v az-num">REG-1208-027</div></div></div>' +
    '<div class="az-kv"><div class="az-kv-i">提交时间<div class="az-kv-v az-num">今天 14:20</div></div><div class="az-kv-i">后面还有<div class="az-kv-v">0 条待审批</div></div></div></div>' +
    '<div class="az-sec">分配权限 · 岗位<span class="az-sec-n">（必选）</span></div><div class="az-box">' + CM_POSITIONS.map(function (p, i) {
      return '<div class="az-opt ' + (i === 0 ? 'is-first' : '') + ' ' + (s.position === p.key ? 'is-on' : '') + '" data-t="pos-' + p.key + '"><div class="az-radio"></div>' +
        '<div class="az-grow"><div class="az-opt-a">' + p.name + '</div><div class="az-opt-b">' + p.can + '</div></div></div>';
    }).join('') + '</div>' +
    '<div class="az-sec">分配权限 · 部门<span class="az-sec-n">（必选）</span></div><div class="az-box"><div class="az-chips" data-t="depts">' + ['售后部门', '销售部门', '软件部门', '总经办'].map(function (d) {
      return '<div class="az-chip ' + (dept === d ? 'is-on' : '') + '">' + d + '</div>';
    }).join('') + '</div></div>' +
    (picked ? '<div class="az-sec">通过后他能做什么</div><div class="az-box" data-t="can">' +
      '<div class="az-kv is-first"><div class="az-kv-i">岗位<div class="az-kv-v">' + picked.name + '</div></div><div class="az-kv-i">部门<div class="az-kv-v">' + dept + '</div></div></div>' +
      '<div class="az-kv"><div class="az-kv-i">能做<div class="az-kv-v is-plain">' + picked.can + '</div></div><div class="az-kv-i">不能做<div class="az-kv-v is-plain">' + picked.cannot + '</div></div></div></div>' : '') +
    '<div class="az-note">这里只能分这四个岗位。管理员、总经理、总经理助理，以及「注册审批权限」，要到电脑后台设置；通过之后也可以在「人员」里再改。</div>' +
    '</div><div class="az-foot"><div class="az-btn is-reject ' + (s.busy ? 'is-off' : '') + '" data-t="reject">驳回</div><div class="az-btn is-approve ' + (s.busy ? 'is-off' : '') + '" data-t="approve">通过</div></div></div>' +
    (s.modal ? WX.modal('通过 ' + CM.name + ' 的注册', '岗位：' + (picked ? picked.name : '') + '<br>部门：' + dept + '<br>通过后他马上可以登录。', '通过', null, '#1E7A3C') : '') +
    (s.toast === 'loading' ? WX.toast('loading', '提交中') : s.toast === 'ok' ? WX.toast('ok', '已通过') : '');
});

/* ===== 我的（pages/me）：售后工程师。s.unread 没看的通知条数；s.sub 提醒设置右边的字；s.av 头像是照片；
   s.sheet 选「拍摄 / 从相册选择」；s.uploading；s.toast ===== */
GUIDE.screen('cm-me', function (s) {
  var mi = function (t, icon, title, right) {
    return '<div class="mi" data-t="' + t + '">' + ico(icon, '#1D1D1F', 20) + '<span class="mi-t">' + title + '</span>' + (right || '') + ico('right', '#8A8A8E', 16) + '</div>';
  };
  var x = function (text) { return '<span class="mi-x">' + text + '</span>'; };
  var stats = [['现场工时', s.old ? '18 小时 30 分' : '0 分'], ['出差天数', s.old ? '3 天' : '0 天'], ['手上工单', '进行中 0 张']];
  return '<div class="pg-me"><div class="page me tabbar-space"><div class="page-pin"><div style="height:44px"></div><div class="head" style="height:44px"><span class="head-title">我的</span></div></div>' +
    '<div class="sheet-body"><div class="ban profile"><button class="avatar-btn" data-t="avatar" style="border:0">' + cmAvatar(56, s.av) + '</button>' +
    '<div class="profile-info"><div class="row name-row"><span class="name ellipsis">' + CM.name + '</span><span class="role-tag">售后工程师</span></div>' +
    '<div class="subline">售后部门 · ' + CM.masked + '</div></div></div>' +
    '<div class="gt">本月</div><div class="ban g">' + stats.map(function (k) {
      return '<div class="kv"><span class="kv-k">' + k[0] + '</span><span class="kv-v">' + k[1] + '</span>' + ico('right', '#8A8A8E', 16) + '</div>';
    }).join('') + '</div>' +
    '<div class="gt">设置</div><div class="ban g">' +
    mi('mi-inbox', 'bell', '通知', s.unread > 0 ? '<span class="menu-badge">' + s.unread + '</span>' : x('没有新通知')) +
    mi('mi-notices', 'sliders', '提醒设置', x(s.sub || '未开启')) +
    mi('mi-avatar', 'camera', '更换头像', x(s.uploading ? '上传中' : '相册 / 拍照')) +
    mi('mi-password', 'lock', '修改密码') +
    mi('mi-privacy', 'shield', '用户隐私保护指引') +
    mi('mi-version', 'info', '当前版本', x('2.27.0')) + '</div>' +
    '<div class="foot-note">登录账号是你的手机号。忘记密码请联系售后主管在电脑后台重置。姓名、角色和手机号由主管维护。</div>' +
    '<div class="logout-btn">退出登录</div></div></div></div>' + cmTabbar('Engineer', 'me', s.unread > 0) +
    (s.sheet ? WX.actionSheet(['拍摄', '从相册选择']) : '') +
    (s.toast === 'loading' ? WX.toast('loading', '上传中') : s.toast === 'done' ? WX.toast('none', '头像已更新') : '');
});

/* ===== 提醒设置（pages/notices，微信原生导航栏）：已经授权。s.off 关掉了哪一类；s.toast ===== */
GUIDE.screen('cm-notices', function (s) {
  var items = [
    ['assign', 'transfer', '指派与转交', '工单指派 / 改派给你、转交给你、被加为协助人、新工单待指派'],
    ['request', 'edit', '申请与审批', '暂停 / 协助 / 升级服务方式的申请待审批，以及同意或驳回的结果'],
    ['progress', 'flash', '进度与验收', '工单待验收、完工被退回、暂停与恢复、已闭环'],
    ['charge', 'money', '收费确认', '等你报价 / 审核 / 确认，收费确认的结果和退回']
  ];
  return '<div class="pg-notices" style="--mp-vh:692px">' + cmWxNav('提醒设置') + '<div class="nt">' +
    '<div class="nt-auth ok" data-t="nt-auth"><div class="nt-auth-h"><div class="nt-wx">' + ico('wechat', '#FFFFFF', 17) + '</div>' +
    '<span class="nt-auth-t">微信通知授权</span><span class="nt-auth-s">已开启</span></div>' +
    '<div class="nt-auth-d">已允许发到你的微信；点一下可以多攒一次提醒额度</div></div>' +
    '<div class="nt-sec"><div class="nt-bar"></div>要打开哪些提醒</div><div class="nt-card">' + items.map(function (i) {
      return '<div class="nt-row"><div class="nt-tile">' + ico(i[1], '#1D1D1F', 18) + '</div><div class="flex1"><div class="nt-name">' + i[2] + '</div><div class="nt-desc">' + i[3] + '</div></div>' +
        '<i class="wx-switch ' + (s.off === i[0] ? '' : 'on') + '" style="--c:#5B77F0" data-t="sw-' + i[0] + '"></i></div>';
    }).join('') + '</div>' +
    '<div class="nt-note">关掉的那一类不会再发到你的微信，工单里的记录和首页待办不受影响。</div>' +
    '<div class="nt-note">微信规定：提醒要先授权才能发。授权时勾选「总是保持以上选择」，以后就不用再点了。</div></div></div>' +
    (s.toast ? WX.toast('none', s.toast) : '');
});

/* ===== 通知（pages/inbox）：1 条没看，2 条以前的 ===== */
GUIDE.screen('cm-inbox', function () {
  var rows = [
    { icon: 'user-add', bg: '#FDF0DC', fg: '#9A5B00', title: '新工单指派给你', content: CM_SUP + '把工单指派给你，请及时处理', sub: CM_ORDER.customer + ' · ' + CM_ORDER.no, time: '2 分钟前', unread: true },
    { icon: 'bell', bg: '#EEF1FE', fg: '#3D56C4', title: '工单已恢复处理', content: CM_SUP + '已恢复工单，可继续处理', sub: '南京衡远检测中心 · SH-20261203-002', time: '12月4日' },
    { icon: 'bell', bg: '#EEF1FE', fg: '#3D56C4', title: '协助申请已同意', content: CM_SUP + '已同意，孙浩加入协助', sub: '杭州沐禾新材料有限公司 · SH-20261201-001', time: '12月2日' }
  ];
  return '<div class="pg-inbox">' + navBar('通知', true) + '<div class="page ib"><div class="ib-pin" style="top:88px"><div class="ib-head">' +
    '<span class="ib-t">最近的通知</span><span class="ib-n">1 条没看</span><div class="ib-set" data-t="ib-set">提醒设置</div></div></div>' +
    rows.map(function (r, i) {
      return '<div class="ibc" data-t="ib-row-' + i + '"><div class="ibc-sq" style="background:' + r.bg + '">' + ico(r.icon, r.fg, 22) + '</div>' +
        '<div class="ibc-g"><div class="ibc-a">' + r.title + '</div><div class="ibc-c">' + r.content + '</div>' +
        '<div class="ibc-m"><div class="ibc-mi ibc-mi-grow">' + ico('orders', '#8A8A8E', 14) + '<span class="ellipsis">' + r.sub + '</span></div>' +
        '<div class="ibc-mi">' + ico('clock', '#8A8A8E', 14) + r.time + '</div></div></div>' + (r.unread ? '<div class="ibc-new"></div>' : '') + '</div>';
    }).join('') + '<div class="ib-tip">只显示最近 50 条。</div></div></div>';
});

/* ===== 修改密码（pages/password，微信原生导航栏）。s: oldPassword / newPassword / confirm / busy / toast ===== */
GUIDE.screen('cm-password', function (s) {
  var miss = [['oldPassword', '原密码'], ['newPassword', '新密码'], ['confirm', '确认新密码']].filter(function (k) { return !s[k[0]]; }).map(function (k) { return k[1]; });
  var hint = miss.length ? '还差：' + miss.join('、') : '';
  var g = function (first, key, label, ph) {
    return '<div class="pwd-g ' + (first ? 'pwd-g-first' : '') + '"><div class="pwd-l"><span>' + label + '</span><span class="pwd-req">*</span></div>' + cmInput(s, key, 'pwd-i', ph, 'pwd-ph', true) + '</div>';
  };
  return '<div class="pg-password" style="--mp-vh:692px">' + cmWxNav('修改密码') + '<div class="pwd-page">' +
    g(true, 'oldPassword', '原密码', '请输入原密码') + g(false, 'newPassword', '新密码', '至少 8 位，包含字母和数字') + g(false, 'confirm', '确认新密码', '再输入一次新密码') +
    '<div class="pwd-show"><div class="pwd-check"></div><span>显示密码</span></div>' +
    '<div class="pwd-note">这个密码同时用于小程序和电脑后台登录。忘记原密码请联系售后主管在后台重置。</div><div class="pwd-space"></div></div>' +
    '<div class="pwd-foot">' + (hint ? '<div class="pwd-foot-hint">' + hint + '</div>' : '') +
    '<div class="pwd-btn ' + (hint || s.busy ? 'is-off' : '') + '" data-t="save">' + (s.busy ? '保存中…' : '保存') + '</div></div></div>' +
    (s.toast === 'ok' ? WX.toast('ok', '密码已修改') : '');
});
