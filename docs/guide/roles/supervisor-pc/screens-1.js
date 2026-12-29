/*
 * 电脑后台 · 画面。结构和类名照 server/.../wwwroot/admin/js/main.js、js/ui.js、js/views/*.js 的 template 抄，
 * 样式用真实的 admin.css（build.py 套在 .pc 里）。演示里的“现在”是 2026-12-08（周二）10:05，人名、公司、电话都是编的。
 * 真实后台里的 <input> / <select> 这里也用真的 <input> / <select>（密码框自然显示成圆点）。
 */

/* ---------------------------------------------------------------- 公共小件（照 js/ui.js） */
var PC_ICONS = {
  orders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.5 3 5.2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  building: '<path d="M4 20V6a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v14"/><path d="M14 10h5a1 1 0 0 1 1 1v9"/><path d="M2.5 20h19"/><path d="M7.5 9h3M7.5 12.5h3M7.5 16h3"/>'
};
/** <Icon name size stroke /> */
function pcIcon(name, size, stroke) {
  size = size || 16;
  return '<svg class="icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="' + (stroke || 1.8) +
    '" stroke-linecap="round" stroke-linejoin="round">' + PC_ICONS[name] + '</svg>';
}
/** <Avatar :user :size />：没有头像图时显示姓 */
function pcAvatar(name, size) {
  size = size || 28;
  return '<span class="avatar" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.max(10, Math.round(size * 0.43)) + 'px" aria-hidden="true">' + h(String(name).charAt(0)) + '</span>';
}
/** <Tag tone>文字</Tag> */
function pcTag(tone, text, cls) { return '<span class="tag tag-' + tone + (cls ? ' ' + cls : '') + '">' + text + '</span>'; }
function pcDot(color, text) { return '<span class="status"><span class="dot" style="background:' + color + '"></span>' + text + '</span>'; }
/** 轻提示（UiHost 的 toast） */
function pcToast(msg, type) {
  if (!msg) return '';
  type = type || 'success';
  return '<div class="toast-wrap" aria-live="polite"><div class="toast toast-' + type + '">' +
    (type === 'success' ? pcIcon('check', 15, 2.2) : type === 'error' ? pcIcon('alert', 15, 2) : '') + '<span>' + msg + '</span></div></div>';
}
/** <Modal title width>body<template #footer>foot</template></Modal> */
function pcModal(title, width, body, foot) {
  return '<div class="modal-mask"><div class="modal" role="dialog" aria-label="' + title + '" style="width:' + width + 'px">' +
    '<div class="modal-head"><span class="modal-title">' + title + '</span><button type="button" class="icon-btn" aria-label="关闭" data-t="modal-x">' + pcIcon('close') + '</button></div>' +
    '<div class="modal-body">' + body + '</div>' + (foot ? '<div class="modal-foot">' + foot + '</div>' : '') + '</div></div>';
}
/** confirm() 的确认弹窗（UiHost） */
function pcDialog(title, message, okText, danger) {
  return '<div class="modal-mask"><div class="modal" role="alertdialog" aria-label="' + title + '" style="width: 420px">' +
    '<div class="modal-head"><span class="modal-title">' + title + '</span></div>' +
    '<div class="modal-body"><p class="dialog-msg">' + message + '</p></div>' +
    '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-t="dlg-cancel">取消</button>' +
    '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-t="dlg-ok">' + okText + '</button></div></div></div>';
}
/** confirm({ input: true, multiline: true })：带原因输入框的确认弹窗 */
function pcAsk(s, key, title, message, label, ph, okText, danger) {
  return '<div class="modal-mask"><div class="modal" role="alertdialog" aria-label="' + title + '" style="width: 420px">' +
    '<div class="modal-head"><span class="modal-title">' + title + '</span></div>' +
    '<div class="modal-body"><p class="dialog-msg">' + message + '</p><label class="field"><span class="field-label">' + label + '</span>' +
    '<textarea class="textarea' + (s.focus === key ? ' is-focus' : '') + '" rows="3" data-t="' + key + '" placeholder="' + ph + '">' + h(s[key] || '') + '</textarea></label></div>' +
    '<div class="modal-foot"><button type="button" class="btn btn-secondary" data-t="dlg-cancel">取消</button>' +
    '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-t="dlg-ok">' + okText + '</button></div></div></div>';
}
/** 输入框：data-t=key，显示 s[key]；正在输入时带上和 :focus 一样的描边 */
function pcInput(s, key, attrs, cls) {
  return '<input class="' + (cls || 'input') + (s.focus === key ? ' is-focus' : '') + '" data-t="' + key + '" value="' + h(s[key] || '') + '" ' + (attrs || '') + '>';
}
/** 下拉框：opts = [[value, label], ...]；first = 最前面那个不可选的提示项 */
function pcSelect(cls, key, opts, value, first, attrs) {
  return '<select class="' + cls + '" data-t="' + key + '" ' + (attrs || '') + '>' + (first ? '<option value="" disabled' + (value ? '' : ' selected') + '>' + first + '</option>' : '') +
    opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === value ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>';
}
function pcPad(n) { return (n < 10 ? '0' : '') + n; }
/** 分钟 → 'H:mm'（format.js 的 fmtHM） */
function pcHM(m) { m = Math.max(0, Math.round(m)); return Math.floor(m / 60) + ':' + pcPad(m % 60); }
/** 分钟 → 小时 1 位小数（format.js 的 fmtHours） */
function pcHours(m) { return (Math.round(m / 6) / 10).toFixed(1); }
function pcMin(t) { var a = t.split(':'); return a[0] * 60 + Number(a[1]); }
function pcWeekday(y, m, d) { return '周' + '日一二三四五六'.charAt(new Date(y, m - 1, d).getDay()); }
function pcDist(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km'; }

/* ---------------------------------------------------------------- 演示数据 */
var PC_ME = { id: 1, name: '沈岚', phone: '13900000001', phoneMasked: '139****0001', department: '售后部门' };
var PC_ST = {
  Pending: ['待认领', '#D18A00'], Accepted: ['待启动', '#A1A1AA'], InProgress: ['处理中', '#C81E2B'], OnHold: ['暂停搁置', '#D4D4D8'],
  Submitted: ['待验收', '#18181B'], Closed: ['已闭环', '#2F7A4B'], Voided: ['已作废', '#E4E4E7']
};
/* 有现场打卡的 7 张工单（工时、打卡记录、工单列表三处用同一份数据） */
var PC_SITE = {
  A: { no: 'SH-20261201-002', c: '杭州沐禾新材料有限公司', addr: '浙江省杭州市钱塘区科技园路 66 号' },
  B: { no: 'SH-20261202-001', c: '苏州纳川仪器有限公司', addr: '江苏省苏州市吴中区东吴南路 120 号' },
  C: { no: 'SH-20261207-001', c: '昆山瑞格精密机械有限公司', addr: '江苏省昆山市玉山镇晨丰路 55 号' },
  D: { no: 'SH-20261130-003', c: '南通海岳制药有限公司', addr: '江苏省南通市经济技术开发区通盛大道 188 号' },
  E: { no: 'SH-20261204-001', c: '南京衡远检测中心', addr: '江苏省南京市江宁区秣周东路 12 号' },
  F: { no: 'SH-20261202-003', c: '上海栎信新材料有限公司', addr: '上海市奉贤区金海公路 3600 号' },
  G: { no: 'SH-20261207-003', c: '嘉兴同创电子材料有限公司', addr: '浙江省嘉兴市南湖区凌公塘路 899 号' }
};
/* 12 月的到场—离场：[工程师, 几号, 到场, 离场, 工单, 到场时离客户多少米, 是否超出范围]。离场是空的：今天的 = 还在现场，以前的 = 缺卡 */
var PC_ENT = [
  ['周明', 1, '09:00', '16:00', 'A', 64], ['周明', 2, '08:35', '13:00', 'A', 58], ['周明', 2, '14:10', '18:10', 'B', 2400, 1],
  ['周明', 4, '09:20', '15:40', 'B', 75], ['周明', 7, '09:05', '16:50', 'C', 92], ['周明', 8, '09:02', '', 'C', 88],
  ['何川', 1, '13:00', '18:00', 'D', 40], ['何川', 2, '08:30', '15:50', 'D', 46], ['何川', 4, '08:40', '17:10', 'E', 86], ['何川', 7, '09:12', '', 'E', 120],
  ['丁宇', 2, '10:00', '16:00', 'F', 35], ['丁宇', 3, '09:00', '17:00', 'F', 38], ['丁宇', 4, '08:50', '16:45', 'F', 41],
  ['丁宇', 7, '10:10', '16:30', 'G', 67], ['丁宇', 8, '08:50', '', 'G', 70]
];
var PC_ENGINEERS = ['周明', '何川', '丁宇', '贺彬'];
var PC_SUPP_REASON = '手机没电，电话确认 18:30 离场';
/** 12 月的到场—离场记录；fixed = 主管已经给何川 12月7日 补录了 18:30 离场 */
function pcEntries(fixed) {
  return PC_ENT.map(function (e) {
    var x = { eng: e[0], day: e[1], arrive: e[2], leave: e[3], ord: PC_SITE[e[4]], dist: e[5], far: !!e[6], sup: false };
    if (fixed && x.eng === '何川' && x.day === 7) { x.leave = '18:30'; x.sup = true; }
    x.minutes = x.leave ? pcMin(x.leave) - pcMin(x.arrive) : 0;
    x.running = !x.leave && x.day === 8;
    x.missing = !x.leave && x.day < 8;
    return x;
  });
}

/* 工单列表（建单时间新的在前）。hours 是「现场工时」那一列 */
var PC_ORDERS = [
  { id: 1, no: 'SH-20261208-003', c: '苏州启衡生物科技有限公司', dev: 'HT-P2611 · 高压反应釜 HTR-500 · 升温到 180℃ 左右就不再加热，面板报 E03', urgent: 1, type: '现场', who: '周明', st: 'Accepted', price: '未定价', hours: '—' },
  { id: 2, no: 'SH-20261208-002', c: '无锡朗清环保设备有限公司', dev: 'HT-P2587 · 平行反应器 HTP-6 · 2 号位压力传感器读数漂移', urgent: 1, type: '现场', who: '', st: 'Pending', price: '未定价', hours: '—' },
  { id: 3, no: 'SH-20261208-001', c: '常州德森化工有限公司', dev: '控制柜 HTC-200 · 想升级触摸屏程序，咨询怎么操作', type: '远程', who: '', st: 'Pending', price: '未定价', hours: '—' },
  { id: 4, no: 'SH-20261207-003', c: '嘉兴同创电子材料有限公司', dev: 'HT-P2533 · 高压反应釜 HTR-1000 · 搅拌密封处渗漏', type: '现场', who: '丁宇', st: 'InProgress', price: '¥1,800', hours: '7:35' },
  { id: 5, no: 'SH-20261207-002', c: '宁波澄宇科技有限公司', dev: 'HT-P2490 · 温控模块 HTT-20 · 通电后无显示', type: '返厂', ft: '工厂收货', who: '贺彬', st: 'InProgress', price: '保内', hours: '—' },
  { id: 6, no: 'SH-20261207-001', c: '昆山瑞格精密机械有限公司', dev: 'HT-P2602 · 平行反应器 HTP-12 · 6 号位加热不升温', type: '现场', who: '周明', plus: 1, req: 1, st: 'InProgress', price: '¥2,600', hours: '8:48' },
  { id: 7, no: 'SH-20261205-001', c: '绍兴启明药业有限公司', dev: 'HT-P2318 · 高压反应釜 HTR-250 · 安全阀定期校验', type: '现场', who: '', st: 'Pending', price: '保内', hours: '—' },
  { id: 8, no: 'SH-20261204-001', c: '南京衡远检测中心', dev: 'HT-P2456 · 平行反应器 HTP-6 · 3 号位搅拌有异响，转速上不去', type: '现场', who: '何川', missing: 1, st: 'InProgress', price: '¥3,200', hours: '8:30' },
  { id: 9, no: 'SH-20261203-002', c: '扬州景泰新能源有限公司', dev: '控制柜 HTC-200 · 触摸屏偶尔黑屏，重启后恢复', type: '远程', who: '贺彬', st: 'Accepted', price: '保内', hours: '—' },
  { id: 10, no: 'SH-20261202-003', c: '上海栎信新材料有限公司', dev: 'HT-P2620 · 高压反应釜 HTR-2000 等 2 台', type: '安装调试', who: '丁宇', st: 'Submitted', price: '保内', hours: '21:55' },
  { id: 11, no: 'SH-20261202-001', c: '苏州纳川仪器有限公司', dev: 'HT-P2377 · 高压反应釜 HTR-500 · 釜盖密封圈老化漏气', type: '现场', who: '周明', far: 1, st: 'Submitted', price: '¥4,500', hours: '10:20' },
  { id: 12, no: 'SH-20261201-002', c: '杭州沐禾新材料有限公司', dev: 'HT-P2401 · 控制柜 HTC-200 · 温度曲线记录丢失', type: '现场', who: '周明', st: 'Closed', price: '¥2,000', hours: '11:25' },
  { id: 13, no: 'SH-20261130-003', c: '南通海岳制药有限公司', dev: 'HT-P2289 · 高压反应釜 HTR-500 · 压力表指针不回零', type: '现场', who: '何川', st: 'Closed', price: '保内', hours: '12:20' },
  { id: 14, no: 'SH-20261126-001', c: '镇江博远化学有限公司', dev: 'HT-P2190 · 高压反应釜 HTR-1000 · 加热套局部不热', type: '现场', who: '何川', st: 'OnHold', hold: '暂停搁置 · 等备件', price: '¥1,500', hours: '3:40' }
];

/* 账号管理里的员工（照 accounts.js 的岗位顺序排） */
var PC_POS = { Engineer: '售后工程师', Sales: '销售', SalesManager: '销售主管', Supervisor: '售后主管', Admin: '管理员', GeneralManager: '总经理', Assistant: '总经理助理' };
var PC_POS_KEYS = ['Engineer', 'Sales', 'SalesManager', 'Supervisor', 'Admin', 'GeneralManager', 'Assistant'];
var PC_POS_OPTS = PC_POS_KEYS.map(function (k) { return [k, PC_POS[k]]; });
var PC_DEPTS = ['售后部门', '销售部门', '软件部门', '总经办'];
var PC_DEPT_OPTS = PC_DEPTS.map(function (d) { return [d, d]; });
var PC_DEFAULT_DEPT = { Engineer: '售后部门', Supervisor: '售后部门', Sales: '销售部门', SalesManager: '销售部门', Admin: '总经办', GeneralManager: '总经办', Assistant: '总经办' };
var PC_POS_HINT = {
  SalesManager: '销售主管能看到全部工单和价格（包括售后建的），不能指派和审批。',
  Supervisor: '售后主管在小程序里指派、审批、定价、验收；要登录电脑后台还需勾选管理员权限。',
  Admin: '管理员拥有全部权限：电脑后台、账号管理，以及小程序里售后主管能做的所有操作。',
  GeneralManager: '总经理在小程序里能看全公司的工单、客户和统计（包括价格），但只看不操作；不能登录电脑后台。',
  Assistant: '总经理助理可以登录电脑后台，进来后和管理员一样（工单、打卡、工时、文件、账号管理都能用）；在小程序里只有审批、人员、工时、我的四个菜单，看不到工单。'
};
var PC_EMP = [
  { id: 11, name: '周明', phone: '13900000011', pos: 'Engineer', dept: '售后部门', bound: 1, pwd: 1 },
  { id: 12, name: '何川', phone: '13900000012', pos: 'Engineer', dept: '售后部门', bound: 1, pwd: 1 },
  { id: 13, name: '丁宇', phone: '13900000013', pos: 'Engineer', dept: '售后部门', bound: 1, pwd: 1 },
  { id: 14, name: '贺彬', phone: '13900000014', pos: 'Engineer', dept: '售后部门', bound: 0, pwd: 1 },
  { id: 21, name: '陆佳', phone: '13900000021', pos: 'Sales', dept: '销售部门', bound: 1, pwd: 1 },
  { id: 22, name: '许诺', phone: '13900000022', pos: 'Sales', dept: '销售部门', bound: 1, pwd: 1 },
  { id: 23, name: '钱悦', phone: '13900000023', pos: 'SalesManager', dept: '销售部门', bound: 1, pwd: 1 },
  { id: 1, name: '沈岚', phone: '13900000001', pos: 'Supervisor', dept: '售后部门', bound: 1, pwd: 1, admin: 1, approve: 1, self: 1 },
  { id: 31, name: '苏晴', phone: '13900000031', pos: 'Assistant', dept: '总经办', bound: 1, pwd: 1 }
];
var PC_REGS = [
  { id: 1, name: '韩露', phone: '13900000041', at: '12月8日 08:52' },
  { id: 2, name: '小魏', phone: '13900000042', at: '12月7日 19:30' }
];
/* v2.27 分公司：演示里原来只有一个「上海分公司」，教程里再建一个「苏州分公司」。带管理员权限的沈岚和总经理助理在总部 */
var PC_BRANCH_A = '上海分公司', PC_BRANCH_B = '苏州分公司', PC_HQ = '总部';
function pcBranchOf(e, s) {
  if (e.pos === 'Admin' || e.pos === 'GeneralManager' || e.pos === 'Assistant' || e.self) return PC_HQ;
  if (e.id === 14 && s.moved14) return PC_BRANCH_B;
  return e.branch || PC_BRANCH_A;
}
function pcBranchOpts(s, withHq) {
  var o = [[PC_BRANCH_A, PC_BRANCH_A]];
  if (s.brAdded) o.push([PC_BRANCH_B, PC_BRANCH_B]);
  if (withHq) o.push([PC_HQ, PC_HQ]);
  return o;
}
/** 这一步的员工名单（s 里记着做过哪些改动） */
function pcEmployees(s) {
  var list = PC_EMP.map(function (e) { return Object.assign({ on: 1 }, e); });
  list.forEach(function (e) {
    if (e.id === 13 && s.dingSup) { e.pos = 'Supervisor'; e.admin = 1; }
    if (e.id === 14 && s.heOff) e.on = 0;
    if (e.id === 22 && s.xuOff) e.on = 0;
  });
  if (s.added) list.push({ id: 41, name: '冯远', phone: '13900000024', pos: 'Sales', dept: '销售部门', bound: 0, pwd: 1, on: 1 });
  if (s.reg1) list.push({ id: 42, name: '韩露', phone: '13900000041', pos: 'Engineer', dept: '售后部门', bound: 0, pwd: 1, on: 1 });
  list.forEach(function (e) { e.branchName = pcBranchOf(e, s); });
  return list;
}

/* ---------------------------------------------------------------- 布局（main.js 的 AppShell + ui.js 的 PageHeader） */
/**
 * active: 当前菜单（'/orders' 等）；crumbs: 面包屑；topRight: 顶栏右边；page: .page 里面的内容；
 * after: 跟在 .page 后面的抽屉；over: 弹窗、提示（真实后台里弹窗挂在 body 上，这里放在 .pc 里才吃得到样式）
 */
function pcShell(s, active, crumbs, topRight, page, after, over) {
  var regs = 2 - (s.reg1 ? 1 : 0) - (s.reg2 ? 1 : 0);
  var nav = [['/orders', '工单', 'orders', 5], ['/punches', '打卡记录', 'camera', 0], ['/hours', '工时统计', 'clock', 0], ['/files', '文件', 'folder', 0], ['/accounts', '账号管理', 'users', regs],
    ['/branches', '分公司', 'building', 0]];
  var quick = [['缺卡待补录', '#C81E2B', s.fixed ? 0 : 1], ['打卡距离异常', '#D18A00', 1], ['待验收', '#18181B', 2], ['待审批申请', '#D18A00', pcReqCount(s)], ['未定价', '#C81E2B', s.gone === 1 ? 2 : 3]];
  return '<div class="pc"><div class="app"><aside class="sidebar">' +
    '<div class="brand"><img class="brand-mark" src="' + PC_LOGO.mark + '" alt="HTLAB"><div class="brand-text"><div class="brand-name">霍桐售后</div><div class="brand-sub">主管后台</div></div></div>' +
    '<nav class="nav" aria-label="后台菜单">' + nav.map(function (n) {
      return '<a class="nav-item' + (n[0] === active ? ' active' : '') + '" data-t="nav-' + n[0].slice(1) + '">' + pcIcon(n[2]) + '<span class="nav-label">' + n[1] + '</span>' +
        (n[3] ? '<span class="nav-count num">' + n[3] + '</span>' : '') + '</a>';
    }).join('') + '</nav>' +
    '<div class="side-group"><div class="side-title">待处理</div><div role="group" aria-label="待处理快捷筛选" class="nav">' + quick.map(function (q) {
      return '<button type="button" class="nav-item quick-item" aria-pressed="false"><span class="quick-dot-wrap"><span class="dot" style="background:' + q[1] + '"></span></span>' +
        '<span class="nav-label">' + q[0] + '</span><span class="nav-count num">' + q[2] + '</span></button>';
    }).join('') + '</div></div>' +
    '<div class="side-user">' + pcAvatar(PC_ME.name, 28) + '<div class="side-user-text"><div class="side-user-name">' + PC_ME.name + '</div><div class="side-user-dept">总部 · ' + PC_ME.department + '</div></div>' +
    '<button type="button" class="icon-btn" aria-label="设置" aria-expanded="' + (s.userMenu ? 'true' : 'false') + '" data-t="side-gear">' + pcIcon('settings') + '</button>' +
    (s.userMenu ? '<div class="menu side-menu" role="menu"><div class="menu-head">' + PC_ME.name + '<span class="text-muted"> · ' + PC_ME.phoneMasked + '</span></div>' +
      '<button type="button" class="menu-item" role="menuitem" data-t="menu-pwd">' + pcIcon('key', 15) + '修改密码</button>' +
      '<button type="button" class="menu-item" role="menuitem" data-t="menu-logout">' + pcIcon('logout', 15) + '退出登录</button></div>' : '') +
    '</div></aside>' +
    '<div class="main"><header class="topbar"><nav class="crumbs" aria-label="位置">' + crumbs.map(function (c, i) {
      return (i > 0 ? '<span class="crumb-sep" aria-hidden="true">/</span>' : '') + '<span' + (i === crumbs.length - 1 ? ' class="crumb-current"' : '') + '>' + c + '</span>';
    }).join('') + '</nav>' + topRight + '</header><div class="page">' + page + '</div>' + (after || '') + '</div></div>' + (over || '') + '</div>';
}
/** <SearchBox> */
function pcSearch(s, key, placeholder) {
  return '<label class="search' + (s.focus === key ? ' is-focus' : '') + '" style="width:280px">' + pcIcon('search', 15) +
    '<input type="search" data-t="' + key + '" value="' + h(s[key] || '') + '" placeholder="' + placeholder + '" aria-label="' + placeholder + '"></label>';
}
/** <Pagination>：演示里都只有一页 */
function pcPagination() {
  return '<div class="pagination"><button type="button" class="page-btn" disabled aria-label="上一页">' + pcIcon('chevronLeft', 14) + '</button><span class="num">第 1 / 1 页</span>' +
    '<button type="button" class="page-btn" disabled aria-label="下一页">' + pcIcon('chevronRight', 14) + '</button></div>';
}

/* ---------------------------------------------------------------- 登录页（views/login.js） */
GUIDE.screen('pc-login', function (s) {
  return '<div class="pc"><div class="login-page"><form class="login-card" novalidate onsubmit="return false">' +
    '<div class="login-brand"><img class="brand-logo-lg" src="' + PC_LOGO.full + '" alt="霍桐仪器 HTLAB"><div><div class="login-title">霍桐售后</div><div class="login-sub">主管后台</div></div></div>' +
    '<label class="field"><span class="field-label">手机号</span>' + pcInput(s, 'phone', 'type="tel" inputmode="numeric" maxlength="13" autocomplete="off" placeholder="请输入手机号"', 'input input-lg') + '</label>' +
    '<label class="field"><span class="field-label">密码</span>' + pcInput(s, 'password', 'type="password" autocomplete="off" placeholder="请输入密码"', 'input input-lg') + '</label>' +
    '<div class="login-error" role="alert">' + (s.error || '') + '</div>' +
    '<button type="button" class="btn btn-primary btn-block btn-lg" data-t="login-btn"' + (s.submitting ? ' disabled' : '') + '>' + (s.submitting ? '登录中…' : '登录') + '</button>' +
    '<div class="login-tip">账号密码与小程序相同，需要有管理员权限才能登录电脑后台。忘记密码请联系其他主管在「账号管理」中重置。</div>' +
    '</form></div></div>';
}, { device: 'laptop', where: '电脑后台' });

/* ---------------------------------------------------------------- 工单（views/orders.js + orders-drawer.js + orders-export.js） */
/** 待审批的申请还剩几条（左边栏和台账上面那排用同一个数） */
function pcReqCount(s) { return (s.ok6 ? 0 : 1) + (s.reqs && !s.no9 && s.gone !== 9 ? 1 : 0) + (s.sreq && !s.fixed ? 1 : 0); }
/* 两条待审批的申请：6 = 周明申请修改设备资料，9 = 贺彬申请删除自己建的单 */
/* v2.32 补卡申请：何川自己在小程序里申请把 12月7日 的离场补成 18:30（state.sreq）；同意后和主管直接补录一样（state.fixed） */
var PC_SREQ_WHY = '手机没电了，大约 18:30 离开现场';
var PC_REQ = {
  8: { title: '补卡申请', who: '何川', text: '补卡：12月7日 09:12 到场，离场补成 18:30。原因：' + PC_SREQ_WHY, time: '12月8日 08:50', effect: '同意后按申请的时间补上离场卡，当天工时重新计算。' },
  6: { title: '设备资料修改申请', who: '周明', text: '修改设备资料：现场铭牌上的编号和工单不一致（设备 1 编号 「HTP12-2605-031」 → 「HTP12-2605-013」）', time: '12月8日 09:20', effect: '同意后设备资料改成申请里的内容。' },
  9: { title: '删除工单申请', who: '贺彬', text: '删除工单：重复建单，和前一张是同一个问题', time: '12月8日 09:35', effect: '同意后工单会被删除，所有人都看不到，它的打卡工时和收费也不再计入统计。' }
};
/** 抽屉里那张工单的详情（OrderDetail）。只做了演示要点开的几张：1 = 刚被认领的紧急单，6 / 9 = 有申请待审批，8 = 有缺卡的单（s.sreq = 工程师还提了补卡申请） */
function pcOrderDetail(id, s) {
  if (id === 1) {
    return {
      no: 'SH-20261208-003', st: 'Accepted', step: 2, c: '苏州启衡生物科技有限公司', urgent: 1, sub: '高压反应釜 HTR-500 · 现场',
      price: '未定价', priceCls: 'text-danger', priceLink: '定价', hours: '—', who: '周明', creator: '陆佳',
      symptom: '升温到 180℃ 左右就不再加热，面板报 E03', projectNo: 'HT-P2611', satDate: '2026-09-18',
      devices: [['高压反应釜', 'HTR500-2609-017', 'HTR-500']], alerts: [],
      people: [{ name: '周明', hours: '—' }],
      files: [{ badge: '图', name: '面板报错照片.jpg', tag: '建单照片', meta: '1.8 MB · 陆佳 · 12-8 09:26' }],
      punches: [], emptyPunch: '尚未打卡',
      logs: [['陆佳 建单 · 紧急', '12月8日 09:26'], ['周明 认领 → 待启动', '12月8日 09:41']],
      buttons: [['作废', 'btn-secondary'], ['标为暂停搁置', 'btn-secondary'], ['改派', 'btn-primary']]
    };
  }
  if (id === 6) {
    return {
      no: 'SH-20261207-001', st: 'InProgress', step: 3, c: '昆山瑞格精密机械有限公司', sub: '平行反应器 HTP-12 · 现场',
      price: '¥2,600', priceCls: '', priceLink: '改价', hours: '8:48', hoursAll: 1, who: '周明', creator: '陆佳',
      symptom: '6 号位加热不升温', projectNo: 'HT-P2602', satDate: '2026-06-20', req: s.ok6 ? null : PC_REQ[6],
      devices: [['平行反应器', s.ok6 ? 'HTP12-2605-013' : 'HTP12-2605-031', 'HTP-12']], alerts: [], people: [{ name: '周明', hours: '8:48' }, { name: '贺彬', hours: '0:00', assist: 1 }], plus: 1, files: [],
      punches: [{ time: '12月7日 09:00', kind: '到场', who: '周明', note: '距客户 74 m', dur: '' }, { time: '12月7日 17:48', kind: '离场', who: '周明', note: '距客户 81 m', dur: '8:48' }],
      logs: [['陆佳 建单', '12月7日 08:30'], ['周明 认领 → 待启动', '12月7日 08:42'], ['周明 申请修改设备资料（现场铭牌上的编号和工单不一致）', '12月8日 09:20']],
      buttons: [['标为暂停搁置', 'btn-secondary'], ['改派', 'btn-primary']]
    };
  }
  if (id === 9) {
    return {
      no: 'SH-20261203-002', st: 'Accepted', step: 2, c: '扬州景泰新能源有限公司', sub: '控制柜 HTC-200 · 远程',
      price: '保内免费', priceCls: 'text-success', priceLink: '改价', hours: '—', who: '贺彬', creator: '贺彬', creatorLabel: '建单人',
      symptom: '触摸屏偶尔黑屏，重启后恢复', projectNo: 'HT-P2350', satDate: '2025-11-05', req: s.no9 ? null : PC_REQ[9],
      devices: [['控制柜', 'HTC200-2510-006', 'HTC-200']], alerts: [], people: [{ name: '贺彬', hours: '—' }], files: [], punches: [], emptyPunch: '远程工单无需打卡',
      logs: [['贺彬 建单', '12月3日 14:10'], ['贺彬 认领 → 待启动', '12月3日 14:12'], ['贺彬 申请删除工单（重复建单，和前一张是同一个问题）', '12月8日 09:35']],
      buttons: [['作废', 'btn-secondary'], ['标为暂停搁置', 'btn-secondary'], ['改派', 'btn-primary']]
    };
  }
  var fixed = !!s.fixed, sreq = !!s.sreq;
  return {
    req: sreq && !fixed ? PC_REQ[8] : null,
    no: 'SH-20261204-001', st: 'InProgress', step: 3, c: '南京衡远检测中心', sub: '平行反应器 HTP-6 · 现场',
    price: '¥3,200', priceCls: '', priceLink: '改价', hours: fixed ? '17:48' : '8:30', who: '何川', creator: '陆佳',
    symptom: '3 号位搅拌有异响，转速上不去', projectNo: 'HT-P2456', satDate: '2026-03-12',
    devices: [['平行反应器', 'HTP6-2602-008', 'HTP-6']],
    alerts: fixed ? [] : ['何川 12月7日 09:12 到场后未打离场卡，当天未计工时。补录后系统重新计算。'],
    people: [{ name: '何川', hours: fixed ? '17:48' : '8:30', missing: !fixed }],
    files: [],
    punches: [
      { time: '12月4日 08:40', kind: '到场', who: '何川', note: '距客户 86 m', dur: '' },
      { time: '12月4日 17:10', kind: '离场', who: '何川', note: '距客户 92 m', dur: '8:30' },
      { time: '12月7日 09:12', kind: '到场', who: '何川', note: '距客户 120 m', dur: '' },
      fixed ? { time: '12月7日 18:30', kind: '离场', who: '何川', note: '主管补录 · 沈岚 · ' + (sreq ? PC_SREQ_WHY + '（何川 申请）' : PC_SUPP_REASON), tone: 'warn', dur: '9:18', none: 1 }
        : { time: '12月7日 —', kind: '离场', who: '', note: '缺卡，未计工时', tone: 'danger', dur: '—', missing: 1 }
    ],
    logs: [['陆佳 建单', '12月4日 08:05'], ['何川 认领 → 待启动', '12月4日 08:12'], ['何川 首次到场 → 处理中', '12月4日 08:40']]
      .concat(sreq ? [['何川 申请补卡：12月7日 09:12 到场，离场补成 18:30（' + PC_SREQ_WHY + '）', '12月8日 08:50']] : [])
      .concat(sreq && fixed ? [['沈岚 同意补卡申请：何川 12月7日 离场 18:30', '12月8日 10:05']] : []),
    buttons: [['标为暂停搁置', 'btn-secondary'], ['改派', 'btn-secondary'], ['确认闭环', 'btn-disabled']]
  };
}
/** <OrdersDrawer>。s.drEnd = 拉到最下面；s.supp = 展开了补录表单 */
function pcOrderDrawer(id, s) {
  var d = pcOrderDetail(id, s), st = PC_ST[d.st];
  var steps = ['待认领', '待启动', '处理中', '待验收', '已闭环'];
  var groups = [['SAT 验收单（签字版）', 'SAT 验收单', []], ['现场维修登记表（签字版）', '现场维修登记表', []], ['设备照片、沟通记录及其他附件', '其他附件', d.files]];
  // 抽屉正文在真实后台里可以自己滚动；演示的引擎滚不了里面，所以：补录表单展开时把内容往上提一点，「拉到最下面」用靠底对齐
  var bodyStyle = s.drEnd ? ' style="display:flex;flex-direction:column;justify-content:flex-end"' : '';
  var lift = s.supp && !s.drEnd ? ' style="margin-top:-80px"' : '';
  var body = '<h2 class="drawer-title"' + lift + '>' + d.c + (d.urgent ? pcTag('urgent', '紧急', 'orders-dr-tag') : '') + '</h2>' +
    '<div class="drawer-sub">' + d.sub + '</div>' +
    '<div class="progress5" role="img" aria-label="进度：' + st[0] + '">' + steps.map(function (t, i) {
      var n = i + 1;
      return '<div class="progress5-seg' + (n <= d.step ? ' on' : '') + (n === d.step ? ' current' : '') + '" title="' + t + '"><span class="progress5-bar"></span><span class="progress5-label">' + t + '</span></div>';
    }).join('') + '</div>' +
    '<dl class="kv">' +
    '<div><dt>服务价格</dt><dd><span' + (d.priceCls ? ' class="' + d.priceCls + '"' : '') + '>' + d.price + '</span><button type="button" class="btn-link orders-dr-link">' + d.priceLink + '</button></dd></div>' +
    '<div><dt>累计现场工时' + (d.hoursAll ? '（合计）' : '') + '</dt><dd>' + d.hours + '</dd></div>' +
    '<div><dt>负责人</dt><dd>' + d.who + (d.plus ? '<span class="orders-dr-plus" title="协助人：贺彬">+' + d.plus + ' 协助</span>' : '') + '</dd></div>' +
    '<div><dt>' + (d.creatorLabel || '销售') + '</dt><dd>' + d.creator + '</dd></div>' +
    '<div class="span-2"><dt>故障现象</dt><dd class="orders-dr-text">' + d.symptom + '</dd></div></dl>' +
    '<h3 class="section-title orders-dr-sec">设备资料</h3>' +
    '<dl class="kv dev-kv"><div><dt>项目编号</dt><dd>' + d.projectNo + '</dd></div><div><dt>是否已完成 SAT</dt><dd>已完成</dd></div><div><dt>SAT 完成时间</dt><dd>' + d.satDate + '</dd></div></dl>' +
    '<table class="dev-list"><thead><tr><th class="dev-col-no">#</th><th>设备名称</th><th>设备编号</th><th>设备型号</th></tr></thead><tbody>' + d.devices.map(function (v, i) {
      return '<tr><td class="dev-col-no num">' + (i + 1) + '</td><td>' + v[0] + '</td><td class="mono">' + v[1] + '</td><td>' + v[2] + '</td></tr>';
    }).join('') + '</tbody></table>' +
    (d.req ? '<div class="alert alert-warn orders-dr-req" role="note" data-t="req"><div class="orders-dr-req-head"><span class="orders-dr-req-title">' + d.req.title + '</span>' + pcTag('warn', '待审批') +
      '<span class="orders-dr-req-time num">' + d.req.time + '</span></div><div class="orders-dr-req-text">' + d.req.who + '：' + d.req.text + '</div>' +
      '<div class="alert-actions"><button type="button" class="btn btn-primary" data-t="req-yes">同意</button><button type="button" class="btn btn-secondary" data-t="req-no">驳回</button></div></div>' : '') +
    d.alerts.map(function (text) {
      return '<div class="alert alert-danger" role="note" data-t="alert-missing"><div class="alert-row">' + pcIcon('alert', 15, 2) + '<span>' + text + '</span></div>' +
        (!s.supp ? '<button type="button" class="btn btn-primary orders-dr-supp-btn" data-t="supp-btn">补录离场时间</button>'
          : '<div class="alert-form"><label class="field"><span class="field-label">离场时间</span>' + pcInput(s, 'supp_time', 'type="time" aria-label="补录离场时间"') + '</label>' +
            '<label class="field"><span class="field-label">补录原因（必填）</span>' + pcInput(s, 'supp_reason', 'type="text" maxlength="200" aria-label="补录原因" placeholder="如：手机电量耗尽，工程师电话确认离场时间"') + '</label></div>' +
            '<div class="alert-actions orders-dr-supp-actions"><button type="button" class="btn btn-primary" data-t="supp-save">保存补录</button><button type="button" class="btn btn-secondary">取消</button></div>' +
            '<div class="alert-note">保存后记录补录人和时间，导出时单独标注</div>') + '</div>';
    }).join('') +
    '<h3 class="section-title orders-dr-sec">处理人员<button type="button" class="btn-link orders-dr-link">调整协助人</button></h3>' +
    d.people.map(function (p) {
      return '<div class="orders-dr-person">' + pcAvatar(p.name, 24) + '<span class="orders-dr-person-name ellipsis">' + p.name + '</span>' + pcTag(p.assist ? 'neutral' : 'dark', p.assist ? '协助人' : '负责人') +
        (p.missing ? pcTag('missing', '缺卡') : '') + '<span class="orders-dr-person-hours num" title="此人在本单的累计现场工时">' + p.hours + '</span></div>';
    }).join('') +
    '<h3 class="section-title orders-dr-sec"><span>附件<span class="att-count num">（' + d.files.length + '）</span></span><span class="att-head-links"><button type="button" class="btn-link orders-dr-link">全部文件</button></span></h3>' +
    groups.map(function (g) {
      return '<section class="att-group" aria-label="' + g[1] + '"><div class="att-group-head"><span class="att-group-title">' + g[0] + '<span class="att-count num">（' + g[2].length + '）</span></span>' +
        '<button type="button" class="btn-link orders-dr-link" aria-label="添加' + g[1] + '">添加</button></div>' +
        (!g[2].length ? '<div class="att-group-empty">暂无</div>' : '<ul class="att-list">' + g[2].map(function (r) {
          return '<li class="att-row"><span class="att-badge" style="background:#636366" aria-hidden="true">' + r.badge + '</span><div class="att-main"><div class="att-name-line">' +
            '<button type="button" class="att-name ellipsis">' + r.name + '</button>' + pcTag('neutral', r.tag) + '</div><div class="att-meta num">' + r.meta + '</div>' +
            '<div class="att-actions"><button type="button" class="btn-link att-link">下载</button></div></div></li>';
        }).join('') + '</ul>') + '</section>';
    }).join('') +
    '<h3 class="section-title" data-t="dr-punches">打卡记录</h3>' +
    (!d.punches.length ? '<div class="orders-dr-empty">' + d.emptyPunch + '</div>' : d.punches.map(function (p) {
      // 打卡照片用后台缩略图自己的深色底占位，不放真照片
      var thumb = p.missing ? '<span class="thumb thumb-missing" role="img" aria-label="缺少离场打卡照片"></span>'
        : p.none ? '<span class="thumb orders-thumb-none" role="img" aria-label="无打卡照片">' + pcIcon('image', 16) + '</span>'
          : '<button type="button" class="thumb" aria-label="查看' + p.kind + '打卡照片 ' + p.time + '"></button>';
      return '<div class="punch-row">' + thumb + '<div class="punch-main"><div class="punch-title"><span class="num">' + p.time + '</span> ' + p.kind +
        (p.who ? '<span class="text-muted"> · ' + p.who + '</span>' : '') + '</div><div class="punch-note' + (p.tone ? ' ' + p.tone : '') + '">' + p.note + '</div></div><span class="punch-dur">' + p.dur + '</span></div>';
    }).join('')) +
    '<h3 class="section-title">状态记录</h3><ol class="log-list">' + d.logs.map(function (l) {
      return '<li class="log-item"><span class="dot"></span><span class="log-text">' + l[0] + '</span><span class="log-time">' + l[1] + '</span></li>';
    }).join('') + '</ol><div style="margin-top:20px;text-align:center"><button type="button" class="btn-link" style="color:#C81E2B" data-t="dr-del">删除工单</button></div>';
  return '<aside class="drawer" role="dialog" aria-label="工单详情" style="width:440px"><div class="drawer-head"><span class="mono orders-dr-no">' + d.no + '</span>' + pcDot(st[1], st[0]) +
    '<button type="button" class="icon-btn drawer-close" aria-label="关闭详情" data-t="drawer-x">' + pcIcon('close', 16, 2) + '</button></div>' +
    '<div class="drawer-body"' + bodyStyle + '>' + body + '</div>' +
    '<div class="drawer-foot">' + d.buttons.map(function (b) {
      return '<button type="button" class="btn btn-lg ' + b[1] + '" aria-disabled="' + (b[1] === 'btn-disabled' ? 'true' : 'false') + '">' + b[0] + '</button>';
    }).join('') + '</div></aside>';
}
/** <OrdersExportModal>：建单日期默认本月 1 号到今天 */
function pcOrdersExport(s) {
  var preset = s.ex || 'month';
  var range = { week: ['2026-12-07', '2026-12-08'], month: ['2026-12-01', '2026-12-08'], '30': ['2026-11-09', '2026-12-08'], all: ['', ''] }[preset];
  var statusOpts = [['', '全部（不含已作废）']].concat(['Pending', 'Accepted', 'InProgress', 'OnHold', 'Submitted', 'Closed', 'Voided'].map(function (k) { return [k, PC_ST[k][0]]; }));
  return pcModal('导出台账', 440,
    '<form class="form-stack" onsubmit="return false"><div class="field"><span class="field-label">建单日期</span><div class="radio-group">' +
    [['week', '本周'], ['month', '本月'], ['30', '最近 30 天'], ['all', '全部']].map(function (p) {
      return '<button type="button" class="radio-chip' + (p[0] === preset ? ' active' : '') + '" aria-checked="' + (p[0] === preset ? 'true' : 'false') + '" role="radio" data-t="ex-' + p[0] + '">' + p[1] + '</button>';
    }).join('') + '</div><div class="orders-export-range"><input class="input" type="date" value="' + range[0] + '" aria-label="开始日期"><span class="text-muted">至</span>' +
    '<input class="input" type="date" value="' + range[1] + '" aria-label="结束日期"></div><span class="field-hint">日期留空表示不限</span></div>' +
    '<label class="field"><span class="field-label">状态</span>' + pcSelect('select', 'ex-status', statusOpts, s.exStatus || '') + '</label>' +
    '<div class="field-hint">列与 SOP 进度台账一致：工单号、客户、设备、故障描述、处理人、进度状态、服务价格（未定价的工单显示「未定价」）、现场工时（小时，1 位小数）等； ' +
    '末尾新增 5 列：协助人、人员工时（每人各自的小时数）、暂停原因、返厂进度、寄回单号； 再追加 3 列：设备台数、SAT 完成时间、发货时间。一张工单有多台设备时，「设备型号」「设备编号」两列里用「；」连接。</div></form>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-primary" data-t="modal-ok"' + (s.saving ? ' disabled' : '') + '>' +
    pcIcon('download', 15) + (s.saving ? '导出中…' : '导出') + '</button>');
}
/*
 * 工单页。状态：status（状态页签）、assignee（处理人）、menu（展开的筛选菜单）、abnormal（只看异常）、keyword、
 * drawer（打开详情的工单 id）、drEnd / supp / supp_time / supp_reason（见 pcOrderDrawer）、fixed（已补录）、modal: 'export'、toast、userMenu
 */
GUIDE.screen('pc-orders', function (s) {
  var status = s.status || '', kw = (s.keyword || '').trim();
  var rows = PC_ORDERS.filter(function (o) {
    var missing = o.missing && !s.fixed;
    return o.id !== s.gone && (!status || o.st === status) && (!s.assignee || o.who === s.assignee) && (!kw || o.no.indexOf(kw) >= 0 || o.c.indexOf(kw) >= 0 || o.dev.indexOf(kw) >= 0) && (!s.abnormal || missing || o.far);
  });
  var gone = s.gone ? 1 : 0;   // 演示里删掉的都是「待启动」的单
  var tabs = [['', '全部', 14 - gone], ['Pending', '待认领', 3], ['Accepted', '待启动', 2 - gone], ['InProgress', '处理中', 4], ['Submitted', '待验收', 2], ['Closed', '已闭环', 2], ['OnHold', '暂停搁置', 1], ['Voided', '已作废', '']];
  var crumb = status ? PC_ST[status][0] : '全部工单';
  var stats = [['待认领', '3', '紧急 1', 1], ['处理中', '4', '2 人在现场'], ['待验收', '2', '需确认闭环'], ['本周闭环', '1', '件'], ['本周现场工时', '14.1', '小时']];
  var extra = [['暂停搁置', 1, '', 1], ['待审批申请', pcReqCount(s), 'warn', 1], ['未定价', s.gone === 1 ? 2 : 3, 'danger', 1], ['价格建议', 1, 'warn', 0]];
  var dd = function (name, label, on, items) {
    return '<div class="dropdown"><button type="button" class="btn btn-secondary switch-btn" aria-checked="' + (on ? 'true' : 'false') + '" aria-haspopup="menu" aria-expanded="' + (s.menu === name ? 'true' : 'false') +
      '" data-t="f-' + name + '">' + label + pcIcon('chevronDown', 14) + '</button>' + (s.menu === name ? '<div class="menu orders-menu" role="menu">' + items + '</div>' : '') + '</div>';
  };
  var item = function (t, label, active, inner) {
    return '<button type="button" class="menu-item' + (active ? ' active' : '') + '" role="menuitemradio" aria-checked="' + (active ? 'true' : 'false') + '" data-t="' + t + '">' + (inner || label) + '</button>';
  };
  var page = '<div class="page-head"><div><h1>工单</h1><div class="page-sub">数据更新于 <span class="num">12月8日 10:05</span> · 工时按打卡记录实时计算</div></div>' +
    '<div class="page-actions"><button type="button" class="btn btn-ghost btn-sm" title="刷新数据">' + pcIcon('refresh', 14) + '刷新</button></div></div>' +
    '<section class="stats orders-stats" aria-label="本周概况">' + stats.map(function (x) {
      return '<div class="stat"><div class="stat-label">' + x[0] + '</div><div class="stat-main"><span class="stat-value">' + x[1] + '</span><span class="stat-note' + (x[3] ? ' danger' : '') + '">' + x[2] + '</span></div></div>';
    }).join('') + '<div class="orders-stats-extra" aria-label="待跟进事项">' + extra.map(function (x) {
      var cls = 'orders-extra' + (x[3] ? ' orders-extra-btn' : '') + (x[2] ? ' is-' + x[2] : '') + (x[0] === '暂停搁置' && status === 'OnHold' ? ' active' : '');
      return x[3] ? '<button type="button" class="' + cls + '" aria-pressed="false"> ' + x[0] + ' <b class="num">' + x[1] + '</b></button>' : '<span class="' + cls + '"> ' + x[0] + ' <b class="num">' + x[1] + '</b></span>';
    }).join('') + '</div></section>' +
    '<section class="card" aria-label="工单列表"><div class="toolbar"><div class="tabs" role="tablist" aria-label="按状态筛选">' + tabs.map(function (t) {
      return '<button type="button" role="tab" class="tab' + (t[0] === status ? ' active' : '') + '" aria-selected="' + (t[0] === status ? 'true' : 'false') + '" data-t="tab-' + (t[0] || 'all') + '"> ' + t[1] +
        (t[2] !== '' ? ' <span class="tab-count">' + t[2] + '</span>' : '') + '</button>';
    }).join('') + '</div><div class="toolbar-right">' +
    dd('assignee', s.assignee || '处理人', !!s.assignee, item('as-all', '全部处理人', !s.assignee) + PC_ENGINEERS.map(function (n) {
      return item('as-' + n, n, s.assignee === n, pcAvatar(n, 20) + '<span class="ellipsis">' + n + '</span>' + (n === '周明' || n === '丁宇' ? '<span class="orders-menu-note">在现场</span>' : ''));
    }).join('')) +
    dd('kind', '工单种类', false, item('kind-all', '全部种类', true) + item('kind-Repair', '维修工单') + item('kind-Install', '安装调试')) +
    dd('range', '建单时间', false, item('range-all', '全部时间', true) + item('range-week', '本周') + item('range-month', '本月')) +
    '<button type="button" role="switch" class="btn btn-secondary switch-btn" aria-checked="' + (s.abnormal ? 'true' : 'false') + '" title="缺卡或打卡距离异常的工单" data-t="f-abnormal"><span class="switch' + (s.abnormal ? ' on' : '') + '" aria-hidden="true"></span>只看异常</button>' +
    '</div></div>' +
    '<div class="grid-table orders-grid" role="table" aria-label="工单" aria-busy="false"><div class="grid-head" role="row"><span role="columnheader"><span class="checkbox-box orders-check" role="checkbox" aria-checked="false" aria-label="全选本页" tabindex="0"></span></span>' +
    '<span role="columnheader">工单号</span><span role="columnheader">客户 / 设备</span><span role="columnheader">类型</span><span role="columnheader">负责人</span><span role="columnheader">状态</span>' +
    '<span role="columnheader" class="text-right">价格</span><span role="columnheader" class="text-right">现场工时</span></div>' +
    (!rows.length ? '<div class="empty"><div>' + (kw ? '没有找到与「' + h(kw) + '」相关的工单' : '没有符合条件的工单') + '</div></div>' : '<div>' + rows.map(function (o) {
      var missing = o.missing && !s.fixed, st = PC_ST[o.st], sel = s.drawer === o.id;
      var hours = o.id === 8 && s.fixed ? '17:48' : o.hours;
      return '<div class="grid-row' + (sel ? ' selected' : '') + '" role="row" tabindex="0" aria-selected="' + (sel ? 'true' : 'false') + '" data-t="row-' + o.id + '">' +
        '<span role="cell"><span class="checkbox-box orders-check" role="checkbox" aria-checked="false" aria-label="选择 ' + o.no + '" tabindex="-1"></span></span>' +
        '<span role="cell" class="cell-no">' + o.no + '</span>' +
        '<span role="cell" style="min-width: 0"><span class="cell-title"><span class="cell-title-text">' + o.c + '</span>' + (o.urgent ? pcTag('urgent', '紧急') : '') +
        (missing ? '<span class="tag" style="background:#FEF2F2;color:#B91C1C">缺卡</span>' : '') + (o.far ? '<span class="tag" style="background:#FFFBEB;color:#B45309">距离异常</span>' : '') +
        ((o.id === 6 && !s.ok6) || (o.id === 9 && s.reqs && !s.no9) || (o.id === 8 && s.sreq && !s.fixed) ? '<span class="tag tag-warn" title="有 1 条申请待审批">待审批</span>' : '') + '</span><span class="cell-sub" title="' + h(o.dev) + '">' + o.dev + '</span></span>' +
        '<span role="cell" class="orders-type">' + o.type + (o.ft ? '<span class="cell-sub" title="返厂进度：' + o.ft + '">' + o.ft + '</span>' : '') + '</span>' +
        '<span role="cell" class="cell-user' + (o.who ? '' : ' unassigned') + '">' + (o.who ? pcAvatar(o.who, 20) : '') + '<span class="ellipsis">' + (o.who || '未分配') + '</span>' +
        (o.plus ? '<span class="orders-plus num" title="协助人：贺彬">+' + o.plus + '</span>' : '') + '</span>' +
        '<span role="cell">' + (o.hold ? '<span class="status orders-hold" title="' + o.hold + '"><span class="dot orders-hold-dot"></span><span class="ellipsis">' + o.hold + '</span></span>' : pcDot(st[1], st[0])) + '</span>' +
        '<span role="cell" class="cell-num orders-price' + (o.price === '保内' ? ' text-success' : o.price === '未定价' ? ' text-danger' : '') + '">' + o.price + '</span>' +
        '<span role="cell" class="cell-num">' + hours + '</span></div>';
    }).join('') + '</div>') + '</div>' +
    '<div class="table-foot"><span>共 <span class="num">' + rows.length + '</span> 条 · 导出台账的列与 SOP 进度台账一致</span>' + pcPagination() + '</div></section>';
  return pcShell(s, '/orders', ['工单', crumb],
    pcSearch(s, 'keyword', '搜索工单号、客户、项目编号、设备') +
    '<button type="button" class="btn btn-secondary" data-t="btn-export">' + pcIcon('download', 15) + '导出台账</button>' +
    '<button type="button" class="btn btn-primary">' + pcIcon('plus', 15, 2.2) + '新建工单</button>',
    page, s.drawer ? pcOrderDrawer(s.drawer, s) : '', (s.modal === 'export' ? pcOrdersExport(s) : '') +
    (s.dialog === 'yes' ? pcDialog('同意' + PC_REQ[s.drawer].title, PC_REQ[s.drawer].who + '：' + PC_REQ[s.drawer].text + '<br>' + PC_REQ[s.drawer].effect, '同意') : '') +
    (s.dialog === 'no' ? pcAsk(s, 'reply', '驳回' + PC_REQ[s.drawer].title, PC_REQ[s.drawer].who + '：' + PC_REQ[s.drawer].text, '回复', '选填，会写入状态记录并通知申请人', '驳回') : '') +
    (s.dialog === 'del' ? pcAsk(s, 'reason', '删除工单', '确定删除 SH-20261208-003（苏州启衡生物科技有限公司）？删除后所有人都看不到这张工单。', '删除原因', '选填', '删除', true) : '') + pcToast(s.toast));
}, { device: 'laptop', where: '电脑后台' });

/* ---------------------------------------------------------------- 账号管理（views/accounts.js） */
function pcReq(text) { return '<span class="field-label">' + text + '<span class="req">*</span></span>'; }
function pcSwitchRow(label, on, text, hint, t, disabled) {
  return '<div class="field span-2"><span class="field-label">' + label + '</span><div class="accounts-enable-row"><button type="button" class="btn btn-secondary switch-btn" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"' +
    (disabled ? ' disabled' : '') + ' data-t="' + t + '"><span class="switch' + (on ? ' on' : '') + '"></span>' + text + '</button><span class="field-hint">' + hint + '</span></div></div>';
}
/** <AccountsEditModal>：e = 要编辑的员工，不传就是新增 */
function pcAccountEdit(s, e) {
  var role = s.f_role || (e ? e.pos : 'Engineer'), dept = e ? e.dept : PC_DEFAULT_DEPT[role];
  var locked = role === 'Admin' || role === 'GeneralManager' || role === 'Assistant';
  var adminOn = role === 'Admin' || (!locked && !!s.f_admin);
  var branch = s.f_branch || (e ? e.branchName : PC_BRANCH_A);
  var branchHint = locked ? '管理员、总经理、总经理助理属于总部，能看到所有分公司'
    : (e && branch !== e.branchName ? '调过去之后他看到的是新分公司的工单；以前建的单、名下的客户留在原来的分公司，手上没干完的单还能继续干'
      : '只看得到本分公司的工单和客户，新建的工单归这个分公司');
  var nameIn = e ? '<input class="input" value="' + e.name + '" maxlength="20" placeholder="员工真实姓名" autocomplete="off">' : pcInput(s, 'f_name', 'maxlength="20" placeholder="员工真实姓名" autocomplete="off"');
  var phoneIn = e ? '<input class="input num" value="' + e.phone + '" maxlength="11" inputmode="numeric" placeholder="11 位手机号" autocomplete="off">'
    : pcInput(s, 'f_phone', 'maxlength="11" inputmode="numeric" placeholder="11 位手机号" autocomplete="off"', 'input num');
  return pcModal(e ? '编辑账号' : '新增账号', 520,
    '<form class="form-grid" novalidate onsubmit="return false">' +
    '<label class="field">' + pcReq('姓名') + nameIn + '</label>' +
    '<label class="field">' + pcReq('手机号') + phoneIn + '</label>' +
    '<label class="field">' + pcReq('角色') + pcSelect('select', 'f_role', PC_POS_OPTS, role) + (PC_POS_HINT[role] ? '<span class="field-hint">' + PC_POS_HINT[role] + '</span>' : '') + '</label>' +
    '<label class="field">' + pcReq('部门') + pcSelect('select', 'f_dept', PC_DEPT_OPTS, dept, '请选择') + '</label>' +
    '<label class="field span-2">' + pcReq('所属分公司') + (locked ? '<select class="select" disabled><option>总部</option></select>'
      : pcSelect('select', 'f_branch', pcBranchOpts(s, adminOn), branch, '请选择')) + '<span class="field-hint">' + branchHint + '</span></label>' +
    pcSwitchRow('管理员权限', adminOn, adminOn ? '已开启' : '未开启', role === 'Admin' ? '管理员岗位自带管理员权限' : '开启后可登录电脑后台、管理账号、审批注册，并拥有售后主管的全部操作权限', 'sw-admin', locked) +
    pcSwitchRow('注册审批权限', false, '未开启', '开启后可在小程序里审批注册申请，并在有新申请时收到微信提醒。管理员不开也能审批，只是不收提醒', 'sw-approve') +
    (e ? pcSwitchRow('账号状态', true, '启用', '停用后该员工无法登录小程序和电脑后台', 'sw-enabled')
      : '<label class="field span-2"><span class="field-label">初始密码</span>' + pcInput(s, 'f_password', 'type="password" maxlength="64" autocomplete="new-password" placeholder="至少 8 位，包含字母和数字；可留空，之后再设置"') +
        '<span class="field-hint">员工用手机号 + 密码登录小程序。没有密码的账号无法登录。</span></label>') +
    '</form>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-primary" data-t="modal-ok">' + (e ? '保存' : '新增') + '</button>');
}
function pcWho(e, sub) {
  return '<div class="accounts-pwd-who">' + pcAvatar(e.name, 32) + '<div class="accounts-pwd-who-text"><div class="accounts-name">' + e.name + '</div><div class="cell-sub num">' + sub + '</div></div></div>';
}
/** <AccountsPasswordModal>（这个人已经有密码，所以标题是「重置登录密码」） */
function pcAccountPwd(s, e) {
  return pcModal('重置登录密码', 420,
    '<form class="form-stack" novalidate onsubmit="return false">' + pcWho(e, e.phone + ' · ' + PC_POS[e.pos]) +
    '<p class="field-hint accounts-pwd-tip">员工用手机号 + 此密码登录小程序；售后主管还可以用它登录电脑后台。重置后原密码立即失效。</p>' +
    '<label class="field">' + pcReq('新密码') + pcInput(s, 'p_new', 'type="password" autocomplete="new-password" placeholder="至少 8 位，包含字母和数字"') + '</label>' +
    '<label class="field">' + pcReq('确认密码') + pcInput(s, 'p_again', 'type="password" autocomplete="new-password" placeholder="再次输入密码"') + '</label></form>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-primary" data-t="modal-ok">确定</button>');
}
/** <AccountsHandoverModal>：h_to 接手的人、h_disable 转完停用、h_confirm 点过一次确认、h_result 转完了 */
function pcAccountHandover(s, e) {
  var cands = [['陆佳', '陆佳（4 张进行中 · 12 个客户）'], ['钱悦', '钱悦（2 张进行中 · 5 个客户）']];
  var parts = [['进行中的工单', 3], ['已结束的工单', 18], ['客户', 9], ['待报价的收费', 1]];
  var ck = function (on) { return '<input type="checkbox"' + (on ? ' checked' : '') + '>'; };
  var inner;
  if (s.h_result) {
    inner = '<p class="field-hint accounts-pwd-tip">已转给「' + s.h_to + '」：<span class="num">21</span> 张工单、<span class="num">9</span> 个客户、<span class="num">1</span> 笔待报价。' +
      (s.h_disable ? '原账号已停用。' : '') + '对方已收到通知，每张工单的动态里都记了一条「转接」。</p>';
  } else {
    inner = '<p class="field-hint accounts-pwd-tip">销售离职或换岗时用：把他名下的东西交给另一位销售，接手的人能看到并继续跟进，原来的人就看不到了。工单上的「建单人」不变。</p>' +
      '<label class="field">' + pcReq('转接给') + pcSelect('input', 'h_to', cands, s.h_to || '', '请选择销售') + '</label>' +
      '<div class="field"><span class="field-label">转接哪些</span>' + parts.map(function (r, i) {
        return '<label class="accounts-ho-ck" data-t="h_part' + i + '">' + ck(true) + ' ' + r[0] + ' <span class="num accounts-ho-n">' + r[1] + '</span></label>';
      }).join('') + '</div>' +
      '<label class="accounts-ho-ck" data-t="h_disable">' + ck(s.h_disable) + ' 转完之后停用「' + e.name + '」的账号（离职时勾上）</label>' +
      (s.h_confirm ? '<div class="accounts-ho-sure" role="alert">确定把「' + e.name + '」名下勾选的内容转给「' + s.h_to + '」' + (s.h_disable ? '，并停用原账号' : '') + '吗？转了之后不能一键撤回。</div>' : '');
  }
  return pcModal('销售转接', 480, '<div class="form-stack">' + pcWho(e, e.phone) + inner + '</div>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">' + (s.h_result ? '关闭' : '取消') + '</button>' +
    (s.h_result ? '' : '<button type="button" class="btn btn-primary" data-t="modal-ok"' + (s.h_to ? '' : ' disabled') + '>' + (s.saving ? '转接中…' : s.h_confirm ? '确定，转接' : '确认转接') + '</button>'));
}
/** <RegistrationApproveModal> */
function pcRegApprove(s, x) {
  var role = s.a_role || '';
  return pcModal('通过注册申请', 460,
    '<form class="form-stack" novalidate onsubmit="return false"><p class="field-hint accounts-pwd-tip">手机号 <span class="num">' + x.phone + '</span>。通过后对方即可用注册时填的密码登录小程序。请确认是本公司员工。</p>' +
    '<label class="field">' + pcReq('姓名') + '<input class="input" value="' + x.name + '" maxlength="20" autocomplete="off"></label>' +
    '<label class="field">' + pcReq('角色') + pcSelect('select', 'a_role', PC_POS_OPTS, role, '请选择') + (PC_POS_HINT[role] ? '<span class="field-hint' + (role === 'Admin' ? ' text-warn' : '') + '">' + PC_POS_HINT[role] + '</span>' : '') + '</label>' +
    '<label class="field">' + pcReq('部门') + pcSelect('select', 'a_dept', PC_DEPT_OPTS, role ? PC_DEFAULT_DEPT[role] : '', '请选择') + '</label>' +
    (role && role !== 'Admin' && role !== 'GeneralManager' && role !== 'Assistant' ? '<label class="field">' + pcReq('所属分公司') + pcSelect('select', 'a_branch', pcBranchOpts(s), PC_BRANCH_A, '请选择') +
      '<span class="field-hint">申请人没有选分公司</span></label>' : '') +
    (role && role !== 'Admin' && role !== 'GeneralManager' && role !== 'Assistant' ? '<label class="accounts-admin-check"><input type="checkbox"> 同时给管理员权限（可登录电脑后台、管理账号）</label>' : '') + '</form>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-primary" data-t="modal-ok">通过</button>');
}
/** <RegistrationRejectModal> */
function pcRegReject(s, x) {
  return pcModal('驳回注册申请', 440,
    '<form class="form-stack" novalidate onsubmit="return false"><p class="field-hint accounts-pwd-tip">「' + x.name + '」<span class="num">' + x.phone + '</span>。对方登录时会看到驳回原因，可以修改后重新提交。</p>' +
    '<label class="field">' + pcReq('驳回原因') + pcInput(s, 'r_reason', 'maxlength="100" placeholder="如：请填写真实姓名" autocomplete="off"') + '</label></form>',
    '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-danger" data-t="modal-ok">驳回</button>');
}
/*
 * 账号管理页。状态：role（岗位页签）、modal: 'create' | 'edit' | 'pwd' | 'handover' | 'approve' | 'reject'、dialog: 'off'（停用确认）、toast、
 * 表单：f_name f_phone f_role f_admin f_password / p_new p_again / a_role / r_reason / h_to h_disable h_confirm h_result、
 * 做过的事：added（新增了冯远）、dingSup（丁宇改成售后主管 + 管理员）、heOff（贺彬停用）、xuOff（许诺转接后停用）、
 *          reg1（通过了韩露）、reg2（驳回了小魏）、showHandled（展开已处理）
 */
GUIDE.screen('pc-accounts', function (s) {
  var all = pcEmployees(s), role = s.role || '';
  var rank = function (e) { return PC_POS_KEYS.indexOf(e.pos); };
  var rows = all.filter(function (e) { return !role || e.pos === role; }).sort(function (a, b) { return rank(a) - rank(b) || a.id - b.id; });
  var off = all.filter(function (e) { return !e.on; }).length;
  var summary = '共 ' + all.length + ' 人 · 已绑定微信 ' + all.filter(function (e) { return e.bound; }).length + ' 人' + (off ? ' · 停用 ' + off + ' 人' : '');
  var pending = PC_REGS.filter(function (x) { return !(x.id === 1 && s.reg1) && !(x.id === 2 && s.reg2); });
  var handled = [];
  if (s.reg1) handled.push({ name: '韩露', phone: '13900000041', ok: 1, reason: '', by: '沈岚 · 12月8日 10:12' });
  if (s.reg2) handled.push({ name: '小魏', phone: '13900000042', ok: 0, reason: '请填写真实姓名', by: '沈岚 · 12月8日 10:14' });
  var byId = function (id) { return all.filter(function (e) { return e.id === id; })[0]; };

  var regs = '<section class="card accounts-regs"><div class="accounts-regs-head"><div class="accounts-regs-title">注册申请' + (pending.length ? '<span class="accounts-regs-count num">' + pending.length + '</span>' : '') + '</div>' +
    '<div class="page-sub">员工在小程序里提交的注册，通过并分配角色后才能登录</div></div>' +
    (pending.length ? '<table class="data-table accounts-table"><colgroup><col style="width: 200px"><col style="width: 150px"><col><col style="width: 180px"></colgroup>' +
      '<thead><tr><th>姓名</th><th>手机号</th><th>提交时间</th><th class="text-right">操作</th></tr></thead><tbody>' + pending.map(function (x) {
        return '<tr><td><span class="accounts-name ellipsis">' + x.name + '</span></td><td class="accounts-phone">' + x.phone + '</td><td class="accounts-phone">' + x.at + '</td>' +
          '<td><div class="accounts-actions"><button type="button" class="btn btn-primary btn-sm" data-t="reg-ok-' + x.id + '">通过</button>' +
          '<button type="button" class="btn btn-ghost btn-sm accounts-danger" data-t="reg-no-' + x.id + '">驳回</button></div></td></tr>';
      }).join('') + '</tbody></table>' : '<div class="accounts-regs-empty">没有待审批的注册申请</div>') +
    (handled.length ? '<button type="button" class="btn btn-ghost btn-sm accounts-regs-toggle" data-t="regs-toggle"> ' + (s.showHandled ? '收起已处理' : '查看已处理（' + handled.length + '）') + ' </button>' +
      (s.showHandled ? '<table class="data-table accounts-table"><colgroup><col style="width: 200px"><col style="width: 150px"><col style="width: 100px"><col><col style="width: 200px"></colgroup>' +
        '<thead><tr><th>姓名</th><th>手机号</th><th>结果</th><th>驳回原因</th><th>处理人 / 时间</th></tr></thead><tbody>' + handled.map(function (x) {
          return '<tr><td><span class="ellipsis">' + x.name + '</span></td><td class="accounts-phone">' + x.phone + '</td><td>' + pcTag(x.ok ? 'success' : 'neutral', x.ok ? '已通过' : '已驳回') + '</td>' +
            '<td><span class="ellipsis accounts-dept' + (x.reason ? '' : ' text-faint') + '">' + (x.reason || '—') + '</span></td><td class="accounts-phone">' + x.by + '</td></tr>';
        }).join('') + '</tbody></table>' : '') : '') + '</section>';

  var tabs = [['', '全部']].concat(PC_POS_OPTS);
  var bf = s.branch || '';
  if (bf) rows = rows.filter(function (e) { return e.branchName === bf; });
  var table = '<section class="card"><div class="toolbar">' +
    pcSelect('select accounts-branch-filter', 'branch-filter', [['', '全部分公司']].concat(pcBranchOpts(s, true)), bf, '', 'aria-label="按分公司筛选"') +
    '<div class="tabs" role="tablist" aria-label="按角色筛选">' + tabs.map(function (t) {
    var n = all.filter(function (e) { return !t[0] || e.pos === t[0]; }).length;
    return '<button type="button" class="tab" role="tab" aria-selected="' + (role === t[0] ? 'true' : 'false') + '" data-t="tab-' + (t[0] || 'all') + '"> ' + t[1] + '<span class="tab-count">' + n + '</span></button>';
  }).join('') + '</div></div>' +
    '<table class="data-table accounts-table"><colgroup><col style="width: 160px"><col style="width: 120px"><col style="width: 150px"><col style="min-width: 90px">' +
    '<col style="width: 90px"><col style="width: 100px"><col style="width: 80px"><col style="width: 260px"></colgroup>' +
    '<thead><tr><th>姓名</th><th>手机号</th><th>角色</th><th>部门 / 分公司</th><th>微信绑定</th><th>登录密码</th><th>状态</th><th class="text-right">操作</th></tr></thead><tbody>' + rows.map(function (e) {
      var sales = e.pos === 'Sales' || e.pos === 'SalesManager';
      return '<tr' + (e.on ? '' : ' class="accounts-off"') + ' data-t="emp-' + e.id + '"><td><div class="cell-user">' + pcAvatar(e.name, 28) + '<span class="accounts-name ellipsis">' + e.name + '</span>' + (e.self ? pcTag('neutral', '我') : '') + '</div></td>' +
        '<td class="accounts-phone">' + e.phone + '</td>' +
        '<td>' + PC_POS[e.pos] + (e.admin && e.pos !== 'Admin' ? pcTag('neutral', '管理员', 'accounts-admin-tag') : '') + (e.approve ? pcTag('success', '审批', 'accounts-admin-tag') : '') + '</td>' +
        '<td><span class="ellipsis accounts-dept">' + e.dept + '</span><span class="accounts-branch">' + e.branchName + '</span></td>' +
        '<td>' + (e.bound ? pcTag('success', '已绑定') : '<span class="text-faint">未绑定</span>') + '</td>' +
        '<td>' + (e.pwd ? '<span class="accounts-pwd-set">' + pcIcon('key', 13) + '已设置</span>' : '<span class="text-faint">未设置</span>') + '</td>' +
        '<td>' + pcDot(e.on ? '#2F7A4B' : '#D4D4D8', e.on ? '启用' : '停用') + '</td>' +
        '<td><div class="accounts-actions"><button type="button" class="btn btn-ghost btn-sm" data-t="edit-' + e.id + '">编辑</button>' +
        (e.bound ? '<button type="button" class="btn btn-ghost btn-sm">解绑微信</button>' : '') +
        '<button type="button" class="btn btn-ghost btn-sm" data-t="pwd-' + e.id + '">' + (e.pwd ? '重置密码' : '设置密码') + '</button>' +
        (sales ? '<button type="button" class="btn btn-ghost btn-sm" title="把他名下的工单、客户转给另一位销售" data-t="ho-' + e.id + '">转接</button>' : '') +
        (e.on ? '<button type="button" class="btn btn-ghost btn-sm accounts-danger"' + (e.self ? ' disabled title="不能停用自己的账号"' : '') + ' data-t="off-' + e.id + '">停用</button>'
          : '<button type="button" class="btn btn-ghost btn-sm" data-t="on-' + e.id + '">启用</button>') + '</div></td></tr>';
    }).join('') + '</tbody></table><div class="table-foot"><span>共 ' + rows.length + ' 人</span></div></section>';

  var over = '';
  if (s.modal === 'create') over = pcAccountEdit(s, null);
  else if (s.modal === 'edit') over = pcAccountEdit(s, byId(13));
  else if (s.modal === 'move') over = pcAccountEdit(s, byId(14));
  else if (s.modal === 'pwd') over = pcAccountPwd(s, byId(12));
  else if (s.modal === 'handover') over = pcAccountHandover(s, byId(22));
  else if (s.modal === 'approve') over = pcRegApprove(s, PC_REGS[0]);
  else if (s.modal === 'reject') over = pcRegReject(s, PC_REGS[1]);
  if (s.dialog === 'off') over += pcDialog('停用账号', '确定停用「贺彬」？停用后该员工将立即无法登录小程序和电脑后台，历史工单和打卡记录保留。', '停用', true);

  return pcShell(s, '/accounts', ['账号管理', '员工账号'],
    pcSearch(s, 'keyword', '搜索姓名、手机号') + '<button type="button" class="btn btn-primary" data-t="btn-create">' + pcIcon('plus', 15, 2.2) + '新增账号</button>',
    '<div class="page-head"><div><h1>账号管理</h1><div class="page-sub">' + summary + '</div></div><div class="page-actions"><button type="button" class="btn btn-ghost">' + pcIcon('refresh', 15) + '刷新</button></div></div>' +
    regs + table +
    '<p class="accounts-note">' + pcIcon('info', 14) + '员工用手机号 + 密码登录小程序，登录后自动绑定微信用于接收工单提醒。忘记密码时在这里「重置密码」。</p>',
    '', over + pcToast(s.toast));
}, { device: 'laptop', where: '电脑后台' });

/* ---------------------------------------------------------------- 分公司（views/branches.js，v2.27） */
GUIDE.screen('pc-branches', function (s) {
  var all = pcEmployees(s);
  var text = function (name) {
    var mine = all.filter(function (e) { return e.on && e.branchName === name; });
    return ['Supervisor', 'SalesManager', 'Sales', 'Engineer'].map(function (k) {
      var n = mine.filter(function (e) { return e.pos === k; }).length;
      return n ? PC_POS[k] + ' ' + n : '';
    }).filter(Boolean).join(' · ');
  };
  var has = function (name, pos) { return all.some(function (e) { return e.on && e.branchName === name && e.pos === pos; }); };
  var list = [{ id: 1, name: s.brRenamed ? '上海总公司售后部' : PC_BRANCH_A, key: PC_BRANCH_A, orders: 24, open: 9, customers: 16 }];
  if (s.brAdded) list.push({ id: 2, name: PC_BRANCH_B, key: PC_BRANCH_B, orders: 0, open: 0, customers: 0 });
  var hq = all.filter(function (e) { return e.on && e.branchName === PC_HQ; }).length;
  var rows = list.map(function (b) {
    var pt = text(b.key), miss = [];
    if (pt && !has(b.key, 'Supervisor')) miss.push('售后主管');
    if (pt && !has(b.key, 'SalesManager')) miss.push('销售主管');
    return '<tr data-t="br-' + b.id + '"><td><span class="accounts-name ellipsis">' + b.name + '</span></td>' +
      '<td>' + (pt ? '<div>' + pt + '</div>' : '<div class="text-faint">还没有人</div>') + (miss.length ? '<div class="branches-missing">还没有' + miss.join('、') + '</div>' : '') + '</td>' +
      '<td class="num">' + b.orders + (b.open ? '<span class="text-faint">（未结 ' + b.open + '）</span>' : '') + '</td><td class="num">' + b.customers + '</td>' +
      '<td>' + pcDot('#2F7A4B', '启用') + '</td>' +
      '<td><div class="accounts-actions"><button type="button" class="btn btn-ghost btn-sm" data-t="br-people-' + b.id + '">看人员</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-t="br-rename-' + b.id + '">改名</button>' +
      '<button type="button" class="btn btn-ghost btn-sm accounts-danger">停用</button>' +
      (!pt && !b.orders ? '<button type="button" class="btn btn-ghost btn-sm accounts-danger">删除</button>' : '') + '</div></td></tr>';
  }).join('');
  var over = '';
  if (s.modal === 'br-create') {
    over = pcModal('新建分公司', 420,
      '<form class="form-stack" novalidate onsubmit="return false"><label class="field">' + pcReq('分公司名称') + pcInput(s, 'b_name', 'maxlength="20" autocomplete="off" placeholder="例如：苏州分公司"') + '</label>' +
      '<p class="field-hint">建好之后到「账号管理」里把人放进来：每个分公司要有自己的售后主管、销售主管、销售和售后工程师。</p></form>',
      '<button type="button" class="btn btn-secondary" data-t="modal-cancel">取消</button><button type="button" class="btn btn-primary" data-t="modal-ok">新建</button>');
  }
  return pcShell(s, '/branches', ['分公司', '分公司管理'],
    '<button type="button" class="btn btn-primary" data-t="btn-br-create">' + pcIcon('plus', 15, 2.2) + '新建分公司</button>',
    '<div class="page-head"><div><h1>分公司</h1><div class="page-sub">共 ' + list.length + ' 个分公司 · 总部 ' + hq + ' 人</div></div>' +
    '<div class="page-actions"><button type="button" class="btn btn-ghost">' + pcIcon('refresh', 15) + '刷新</button></div></div>' +
    '<section class="card"><table class="data-table accounts-table"><colgroup><col style="width: 200px"><col><col style="width: 130px"><col style="width: 90px"><col style="width: 80px"><col style="width: 250px"></colgroup>' +
    '<thead><tr><th>分公司</th><th>人员</th><th>工单</th><th>客户</th><th>状态</th><th class="text-right">操作</th></tr></thead><tbody>' + rows + '</tbody></table></section>' +
    '<div class="accounts-note branches-rules">' + pcIcon('info', 14) + '<div><div>每个分公司只看得到自己的工单和客户；工单归建单人所在的分公司。</div>' +
    '<div>可以把工单派给别的分公司的工程师，或请他来协助：他能照常干活，他的主管只能看这张单、不能操作，验收还是工单所在分公司的主管来做。</div>' +
    '<div>管理员、总经理、总经理助理属于总部，能看到所有分公司。</div></div></div>',
    '', over + pcToast(s.toast));
}, { device: 'laptop', where: '电脑后台' });

/* ---------------------------------------------------------------- 工时统计（views/hours.js） */
/** 某个月每位工程师的汇总（AdminHours 接口返回的样子）。12 月从到场—离场记录算；11 月是编的整月数据 */
function pcHoursData(month, fixed) {
  if (month === 11) {
    return PC_ENGINEERS.map(function (name, k) {
      var days = {}, total = 0, n;
      for (n = 1; n <= 30; n++) {
        var wd = new Date(2026, 10, n).getDay();
        if (wd === 0 || wd === 6 || (n * (k + 3)) % 5 === 0 || (k === 3 && n % 3)) continue;
        days[n] = 300 + (n * 53 + k * 97) % 240;
        total += days[n];
      }
      return { name: name, days: days, total: total, tripDays: Object.keys(days).length, orders: [7, 6, 5, 2][k], sup: k === 0 ? 1 : 0, missing: 0, running: false };
    });
  }
  var ents = pcEntries(fixed);
  return PC_ENGINEERS.map(function (name) {
    var mine = ents.filter(function (e) { return e.eng === name; }), days = {}, ords = {}, total = 0;
    mine.forEach(function (e) { days[e.day] = (days[e.day] || 0) + e.minutes; ords[e.ord.no] = 1; total += e.minutes; });
    return {
      name: name, days: days, total: total, tripDays: Object.keys(days).length, orders: Object.keys(ords).length,
      sup: mine.filter(function (e) { return e.sup; }).length, missing: mine.filter(function (e) { return e.missing; }).length,
      running: mine.some(function (e) { return e.running; })
    };
  });
}
/** 工时明细抽屉（<Drawer :width="420">）：何川 12 月每天的明细 */
function pcHoursDrawer(row, s) {
  var mine = pcEntries(s.fixed).filter(function (e) { return e.eng === row.name; });
  var dayNos = Object.keys(row.days).map(Number).sort(function (a, b) { return b - a; });
  return '<aside class="drawer" role="dialog" aria-label="工程师工时明细" style="width:420px"><div class="drawer-head">' + pcAvatar(row.name, 22) + '<span class="hours-drawer-name">' + row.name + '</span>' +
    (row.running ? '<span class="hours-live"><i></i>现场中</span>' : '') +
    '<button type="button" class="icon-btn drawer-close" aria-label="关闭详情" data-t="drawer-x">' + pcIcon('close', 16, 2) + '</button></div><div class="drawer-body">' +
    '<div class="drawer-title">' + row.name + ' · 2026年12月</div><div class="drawer-sub">每日工时明细，按到场日期归属</div>' +
    '<dl class="kv"><div><dt>本月工时</dt><dd class="num">' + pcHM(row.total) + ' <span class="hours-kv-sub">' + pcHours(row.total) + ' 小时</span></dd></div>' +
    '<div><dt>出差天数</dt><dd class="num">' + row.tripDays + ' 天</dd></div>' +
    '<div><dt>补录</dt><dd class="num' + (row.sup ? ' text-warn' : '') + '">' + row.sup + ' 次</dd></div>' +
    '<div><dt>缺卡</dt><dd class="num' + (row.missing ? ' text-danger' : '') + '">' + row.missing + ' 次</dd></div></dl>' +
    (row.missing ? '<div class="alert alert-danger"><div class="alert-row">' + pcIcon('alert', 15, 2) + '<span>有 ' + row.missing + ' 次缺卡未补录，对应当天不计工时。可在工单详情中补录离场时间。</span></div></div>' : '') +
    '<div class="section-title">每日明细</div><div class="hours-days">' + dayNos.map(function (n) {
      var es = mine.filter(function (e) { return e.day === n; }), minutes = row.days[n];
      return '<div class="hours-day"><div class="hours-day-head"><span class="hours-day-date">12月' + n + '日 <span class="text-muted">' + pcWeekday(2026, 12, n) + '</span></span>' +
        (es.some(function (e) { return e.running; }) ? '<span class="hours-live"><i></i>计时中</span>' : '') +
        '<span class="hours-day-total num' + (minutes ? '' : ' text-faint') + '">' + pcHM(minutes) + '</span></div>' + es.map(function (x) {
          return '<div class="hours-entry"><div class="hours-entry-main"><div class="hours-entry-title hours-entry-title-row"><span class="ellipsis" title="' + x.ord.c + '">' + x.ord.c + '</span></div>' +
            '<div class="hours-entry-sub"><button type="button" class="punches-order-link hours-order mono">' + x.ord.no + '</button><span class="num">' + x.arrive + ' – ' +
            (x.leave ? x.leave : x.missing ? '<span class="text-danger">缺离场卡</span>' : '<span class="text-muted">计时中</span>') + '</span></div>' +
            (x.sup ? '<div class="hours-entry-note text-warn" title="' + PC_SUPP_REASON + '">主管补录 · ' + PC_SUPP_REASON + '</div>' : '') +
            (x.missing ? '<div class="hours-entry-note text-danger">缺卡未补录，当天不计工时</div>' : '') + '</div>' +
            '<div class="hours-entry-side"><span class="hours-entry-dur num' + (x.minutes ? '' : ' text-faint') + '">' + (x.leave ? pcHM(x.minutes) : '—') + '</span>' +
            (x.sup ? '<span class="tag tag-warn">补录</span>' : '') + (x.missing ? '<span class="tag tag-missing">缺卡</span>' : '') + '</div></div>';
        }).join('') + '</div>';
    }).join('') + '</div></div></aside>';
}
/* 工时统计页。状态：month（11 或 12，默认 12）、detail（展开明细的工程师名字）、fixed（已补录）、exporting、toast */
GUIDE.screen('pc-hours', function (s) {
  var month = s.month || 12, cur = month === 12, dim = cur ? 31 : 30, label = '2026年' + month + '月';
  var list = pcHoursData(month, s.fixed);
  var sum = function (f) { return list.reduce(function (a, e) { return a + f(e); }, 0); };
  var cnt = function (f) { return list.filter(f).length; };
  var total = sum(function (e) { return e.total; }), supT = sum(function (e) { return e.sup; }), misT = sum(function (e) { return e.missing; });
  var misP = cnt(function (e) { return e.missing > 0; }), runP = cnt(function (e) { return e.running; });
  var stat = function (label, value, note, vCls, nCls) {
    return '<div class="stat"><div class="stat-label">' + label + '</div><div class="stat-main"><span class="stat-value' + (vCls ? ' ' + vCls : '') + '">' + value + '</span><span class="stat-note' + (nCls ? ' ' + nCls : '') + '">' + note + '</span></div></div>';
  };
  var heat = function (m) { return 'rgba(200, 30, 43, ' + Math.min(0.92, Math.max(0.2, 0.14 + m * 0.0016)).toFixed(2) + ')'; };
  var detailRow = s.detail ? list.filter(function (e) { return e.name === s.detail; })[0] : null;
  var page = '<div class="page-head"><div><h1>工时统计</h1><div class="page-sub">' + label + (cur ? '（截至今天）' : '') + ' · 按「到场—离场」配对计算，现场计时中的时长不计入</div></div>' +
    '<div class="page-actions"><button type="button" class="btn btn-ghost btn-sm">' + pcIcon('refresh', 14) + '刷新</button></div></div>' +
    '<section class="stats" aria-label="本月合计">' +
    stat('本月总工时', pcHours(total), '小时') +
    stat('工程师人数', list.length, cnt(function (e) { return e.total > 0; }) + ' 人有工时') +
    stat('出差人天', sum(function (e) { return e.tripDays; }), runP ? runP + ' 人现场中' : '') +
    stat('有补录', cnt(function (e) { return e.sup > 0; }), '人 · 共 ' + supT + ' 次') +
    stat('有缺卡', misP, misT ? '人 · 共 ' + misT + ' 次待补录' : '人', misP ? 'text-danger' : '', misT ? 'danger' : '') + '</section>' +
    '<section class="card" aria-label="工程师工时"><table class="data-table hours-table"><colgroup><col style="width: 168px"><col style="width: 124px"><col style="width: 76px"><col style="width: 64px">' +
    '<col style="width: 64px"><col style="width: 64px"><col></colgroup><thead><tr><th>工程师</th><th class="text-right">本月工时</th><th class="text-right">出差天数</th><th class="text-right">工单数</th>' +
    '<th class="text-right">补录</th><th class="text-right">缺卡</th><th><div class="hours-strip-head"><span>每日工时</span><span class="hours-legend" aria-hidden="true">少<i style="background: rgba(200,30,43,.22)"></i>' +
    '<i style="background: rgba(200,30,43,.5)"></i><i style="background: rgba(200,30,43,.9)"></i>多</span></div></th></tr></thead><tbody>' + list.map(function (r) {
      var cells = '', n;
      for (n = 1; n <= dim; n++) {
        var has = r.days.hasOwnProperty(n), m = has ? r.days[n] : 0, future = cur && n > 8, wd = new Date(2026, month - 1, n).getDay();
        var bg = m > 0 ? heat(m) : has ? '#E4E4E7' : !future ? '#F1F1F3' : 'transparent';
        cells += '<span class="hours-cell' + (cur && n === 8 ? ' hours-cell-today' : '') + (future ? ' hours-cell-future' : '') + (wd === 0 || wd === 6 ? ' hours-cell-weekend' : '') + '" style="background:' + bg + '"></span>';
      }
      return '<tr class="clickable' + (s.detail === r.name ? ' selected' : '') + '" tabindex="0" aria-label="查看 ' + r.name + ' 的每日明细" data-t="hr-' + r.name + '">' +
        '<td><span class="cell-user">' + pcAvatar(r.name, 28) + '<span class="hours-name ellipsis">' + r.name + '</span>' + (r.running ? '<span class="hours-live" title="今天有未离场的到场打卡"><i></i>现场中</span>' : '') + '</span></td>' +
        '<td class="text-right"><div class="hours-total num' + (r.total ? '' : ' text-faint') + '">' + pcHM(r.total) + '</div><div class="cell-sub num">' + pcHours(r.total) + ' 小时</div></td>' +
        '<td class="num text-right' + (r.tripDays ? '' : ' text-faint') + '">' + r.tripDays + '</td><td class="num text-right' + (r.orders ? '' : ' text-faint') + '">' + r.orders + '</td>' +
        '<td class="num text-right ' + (r.sup ? 'text-warn' : 'text-faint') + '">' + r.sup + '</td><td class="num text-right ' + (r.missing ? 'hours-missing' : 'text-faint') + '">' + r.missing + '</td>' +
        '<td><div class="hours-strip" style="grid-template-columns:repeat(' + dim + ', minmax(0, 1fr))">' + cells + '</div></td></tr>';
    }).join('') + '</tbody></table><div class="table-foot"><span>页面显示到分钟；导出时按小时保留 1 位小数。</span><span>点击任一行查看该工程师当月每日明细</span></div></section>';
  return pcShell(s, '/hours', ['工时统计', label],
    '<div class="hours-month" role="group" aria-label="切换月份"><button type="button" class="icon-btn" aria-label="上个月" data-t="m-prev">' + pcIcon('chevronLeft', 16) + '</button>' +
    '<span class="hours-month-label num">' + label + '</span><button type="button" class="icon-btn" aria-label="下个月"' + (cur ? ' disabled' : '') + ' data-t="m-next">' + pcIcon('chevronRight', 16) + '</button></div>' +
    '<button type="button" class="btn btn-secondary"' + (s.exporting ? ' disabled' : '') + ' data-t="btn-export">' + (s.exporting ? '<span class="spinner"></span>导出中…' : pcIcon('download', 15) + '导出工时') + '</button>',
    page, detailRow ? pcHoursDrawer(detailRow, s) : '', pcToast(s.toast));
}, { device: 'laptop', where: '电脑后台' });

/* ---------------------------------------------------------------- 打卡记录（views/punches.js） */
/* 打卡记录页：默认最近 7 天（12月2日 – 12月8日）。状态：abnormal（'' | 'distance' | 'supplement' | 'missing'）、fixed、toast */
GUIDE.screen('pc-punches', function (s) {
  var ab = s.abnormal || '', all = [];
  pcEntries(s.fixed).forEach(function (e) {
    if (e.day < 2) return;
    all.push({ e: e, kind: '到场', t: e.arrive, dist: e.dist, far: e.far, missing: e.missing });
    if (e.leave) all.push({ e: e, kind: '离场', t: e.leave, dist: e.dist + 6, sup: e.sup });
  });
  all.sort(function (a, b) { return (b.e.day * 10000 + pcMin(b.t)) - (a.e.day * 10000 + pcMin(a.t)); });
  var is = { '': function () { return true; }, distance: function (p) { return p.far; }, supplement: function (p) { return p.sup; }, missing: function (p) { return p.missing; } };
  var rows = all.filter(is[ab]);
  var tabs = [['', '全部'], ['distance', '距离异常'], ['supplement', '主管补录'], ['missing', '缺卡']];
  var empty = { distance: '该时间段内没有距离异常的打卡', supplement: '该时间段内没有主管补录的打卡', missing: '该时间段内没有缺卡', '': '该时间段内没有打卡记录' }[ab];
  var presets = [['last7', '最近 7 天'], ['last30', '最近 30 天'], ['week', '本周'], ['month', '本月'], ['prevMonth', '上月']];
  var page = '<div class="page-head"><div><h1>打卡记录</h1><div class="page-sub">12月2日 – 12月8日 · 共 <span class="num">' + all.length + '</span> 条打卡，时间以服务器为准</div></div></div>' +
    '<section class="card" aria-label="打卡记录"><div class="toolbar"><div class="tabs" role="tablist" aria-label="按异常筛选">' + tabs.map(function (t) {
      var n = all.filter(is[t[0]]).length;
      return '<button type="button" role="tab" class="tab' + (t[0] === ab ? ' active' : '') + '" aria-selected="' + (t[0] === ab ? 'true' : 'false') + '" data-t="tab-' + (t[0] || 'all') + '"> ' + t[1] +
        ' <span class="tab-count' + (t[0] === 'missing' && n > 0 ? ' punches-count-danger' : '') + '">' + n + '</span></button>';
    }).join('') + '</div><div class="toolbar-right">' + pcSelect('select punches-preset', 'p-preset', presets, 'last7', '', 'aria-label="日期范围"') +
    '<div class="punches-range"><input type="date" class="input punches-date" value="2026-12-02" max="2026-12-08" aria-label="开始日期"><span class="text-faint">–</span>' +
    '<input type="date" class="input punches-date" value="2026-12-08" max="2026-12-08" aria-label="结束日期"></div>' +
    pcSelect('select punches-engineer', 'p-engineer', [['', '全部工程师']].concat(PC_ENGINEERS.map(function (n) { return [n, n]; })), '', '', 'aria-label="工程师"') + '</div></div>' +
    '<div class="punches-table-wrap"><table class="data-table punches-table"><colgroup><col style="width: 68px"><col style="width: 120px"><col style="width: 112px"><col style="width: 72px">' +
    '<col style="width: 200px"><col><col style="width: 150px"><col style="width: 220px"></colgroup>' +
    '<thead><tr><th>照片</th><th>时间</th><th>工程师</th><th>类型</th><th>工单号 · 客户</th><th>地址</th><th>距离</th><th>备注</th></tr></thead>' +
    (rows.length ? '<tbody>' + rows.map(function (p, i) {
      var e = p.e, distText = pcDist(p.dist);
      var supText = '沈岚 补录 · ' + PC_SUPP_REASON;
      // 打卡照片用后台缩略图自己的深色底占位，不放真照片；补录的卡没有照片
      return '<tr><td>' + (p.sup ? '<span class="thumb thumb-missing punches-thumb punches-thumb-none" title="主管补录，无照片">' + pcIcon('image', 14) + '</span>'
        : '<button type="button" class="thumb punches-thumb" aria-label="查看' + p.kind + '照片"></button>') + '</td>' +
        '<td class="nowrap"><div class="num">12月' + e.day + '日 ' + p.t + '</div><div class="cell-sub">' + pcWeekday(2026, 12, e.day) + '</div></td>' +
        '<td><span class="cell-user">' + pcAvatar(e.eng, 22) + '<span class="ellipsis">' + e.eng + '</span></span></td>' +
        '<td><span class="tag ' + (p.kind === '到场' ? 'punches-kind-arrive' : 'punches-kind-leave') + '">' + p.kind + '</span></td>' +
        '<td class="punches-order"><button type="button" class="punches-order-link mono" title="查看工单 ' + e.ord.no + '"' + (p.missing ? ' data-t="po-missing"' : ' data-t="po-' + i + '"') + '>' + e.ord.no + '</button>' +
        '<span class="cell-sub" title="' + e.ord.c + '">' + e.ord.c + '</span></td>' +
        '<td><div class="punches-addr" title="' + e.ord.addr + '">' + e.ord.addr + '</div></td>' +
        '<td class="nowrap">' + (p.far ? '<span class="punches-far num">' + pcIcon('alert', 13, 2) + distText + ' · 超出范围</span>' : '<span class="num text-muted">' + distText + '</span>') + '</td>' +
        '<td>' + (p.missing ? '<div class="punches-note punches-note-missing">' + pcIcon('alert', 13, 2) + '缺离场卡</div>' : '') +
        (p.sup ? '<div class="punches-note punches-note-sup" title="' + supText + '">' + supText + '</div><div class="cell-sub num">补录于 12月8日 10:20</div>' : '') +
        (!p.missing && !p.sup ? '<span class="text-faint">—</span>' : '') + '</td></tr>';
    }).join('') + '</tbody>' : '') + '</table>' +
    (rows.length ? '' : '<div class="empty"><div>' + empty + '</div><button type="button" class="btn btn-secondary btn-sm">清除筛选</button></div>') + '</div>' +
    (rows.length ? '<div class="table-foot"><span>共 <span class="num">' + rows.length + '</span> 条</span>' + pcPagination() + '</div>' : '') + '</section>';
  return pcShell(s, '/punches', ['打卡记录'], '<button type="button" class="btn btn-secondary">' + pcIcon('refresh', 15) + '刷新</button>', page, '', pcToast(s.toast));
}, { device: 'laptop', where: '电脑后台' });
