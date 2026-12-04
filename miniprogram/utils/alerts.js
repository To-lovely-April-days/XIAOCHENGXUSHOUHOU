/**
 * 顶部通知卡片（v2.23）的数据：定时去问服务器有没有新通知，攒成一个列表给底部菜单组件画出来。
 *
 * 两种来源：
 *   1. 等我审批的申请（只有主管）：GET /api/home/supervisor 的 todos 里 HoldRequest / AssistantRequest。
 *      这种卡片不会自己消失，上面能直接「驳回 / 同意」。本次打开小程序期间点过 ✕ 的不再出现，下次打开还会提醒。
 *   1b. 其他等我处理的事（之前没处理的也算）：主管的待指派 / 待验收 / 收费确认 / 价格建议 / 缺卡 / 注册申请，
 *      工程师等确认的转交，销售等报价 / 审核的收费。同样不会自己消失，点「去处理」进去办。
 *   2. 没看过的站内通知（所有角色）：GET /api/me/inbox 里 read=false 的。
 *      只提醒一次（记在本机），几秒后自己收起。
 *
 * 小程序没有推送通道，所以是每 30 秒问一次：新通知最多晚半分钟出现。
 */
const api = require('../api/index.js');
const icons = require('./icons.js');
const format = require('./format.js');

const POLL_MS = 30000;
const AUTO_SECONDS = 6;   // 普通通知几秒后自己收起
const RESULT_SECONDS = 4; // 「已同意」这类结果几秒后收起
const MAX_SHOWN = 3;      // 最多同时叠几张
const SHOWN_KEY = 'alerts_shown_inbox_ids';

const TONES = {
  am: '#D9911A', // 等你处理
  bl: '#5B77F0', // 告诉你一声
  gn: '#2FA35A', // 成功
  rd: '#D8303D'  // 出错
};

const state = {
  list: [],          // 正在显示的卡片
  dismissed: {},     // 本次打开期间点过 ✕ 的审批卡片 key
  listeners: [],
  pollTimer: null,
  tickTimer: null,
  loading: false,
  userId: 0,
  waitTimer: null,
  waitTries: 0
};

function iconOf(title) {
  const t = title || '';
  if (t.indexOf('收费') >= 0 || t.indexOf('报价') >= 0) return 'money';
  if (t.indexOf('转交') >= 0) return 'transfer';
  if (t.indexOf('指派') >= 0 || t.indexOf('协助人') >= 0) return 'user-add';
  if (t.indexOf('暂停') >= 0) return 'pause';
  if (t.indexOf('升级') >= 0) return 'upgrade';
  if (t.indexOf('验收') >= 0 || t.indexOf('闭环') >= 0) return 'check';
  return 'info';
}

function decorate(t) {
  const color = TONES[t.tone] || TONES.bl;
  t.color = color;
  t.iconSrc = icons.get(t.icon || 'info', color);
  if (t.seconds) {
    t.left = t.seconds;
    t.total = t.seconds;
  }
  return t;
}

function shownIds() {
  try {
    const v = wx.getStorageSync(SHOWN_KEY);
    return Array.isArray(v) ? v : [];
  } catch (e) { return []; }
}

function rememberShown(ids) {
  if (!ids.length) return;
  try {
    // 只留最近 200 个，够用了
    wx.setStorageSync(SHOWN_KEY, shownIds().concat(ids).slice(-200));
  } catch (e) { /* ignore */ }
}

function emit() {
  const shown = state.list.slice(0, MAX_SHOWN);
  const more = state.list.length - shown.length;
  state.listeners.forEach((fn) => { try { fn(shown, more); } catch (e) { /* ignore */ } });
  syncTick();
}

function has(key) {
  return state.list.some((x) => x.key === key);
}

/** 要审批的排前面，其余按来的先后 */
function sortList() {
  const rank = (x) => (x.kind === 'result' ? 0 : x.kind === 'request' ? 1 : x.kind === 'todo' ? 2 : 3);
  state.list.sort((a, b) => rank(a) - rank(b));
}

function push(t) {
  if (has(t.key)) return;
  state.list.push(decorate(t));
  sortList();
}

function remove(key) {
  state.list = state.list.filter((x) => x.key !== key);
}

/* ---------- 取数据 ---------- */

/** 主管的待处理里，除了能直接批的申请以外，这几种也弹卡片（距离异常只是看一眼，不弹） */
const SUP_TODO = {
  Unassigned: { title: '有工单等你指派', icon: 'user-add' },
  Submitted: { title: '有工单等你验收', icon: 'check' },
  ChargeConfirm: { title: '收费等你确认', icon: 'money' },
  PriceSuggestion: { title: '有价格建议等你定价', icon: 'money' },
  MissingPunch: { title: '缺离场卡，等你补录', icon: 'error' }
};
const CHARGE_STEP = { Quote: '收费等你报价', Review: '收费等你审核', Confirm: '收费等你确认' };

/**
 * 等我处理的事，按角色各取各的 → { requests: 能直接批的申请, todos: 其他要处理的 }；取失败给 null（这一轮不动原来的卡片）
 *   主管：首页的待处理 + 注册申请；工程师：等我确认的转交；销售：等我报价 / 审核的收费
 */
function loadPending(user) {
  const role = user && user.role;
  if (role === 'Supervisor') {
    return api.home.supervisor({ silent: true }).then((d) => {
      const all = (d && d.todos) || [];
      const requests = all.filter((t) => (t.type === 'HoldRequest' || t.type === 'AssistantRequest') && t.requestId);
      const todos = [];
      all.forEach((t) => {
        const m = SUP_TODO[t.type];
        if (!m) return;
        todos.push({ key: 'td' + t.type + t.orderId, title: m.title, icon: m.icon, customer: t.title || '', body: t.subtitle || '', orderId: t.orderId });
      });
      const reg = (d && d.pendingRegistrations) || 0;
      if (reg > 0) todos.push({ key: 'tdReg', title: reg + ' 个注册申请等你审批', icon: 'user-add', customer: '', body: '', url: '/pages/approvals/index' });
      return { requests: requests, todos: todos };
    }).catch(() => null);
  }
  if (role === 'Engineer') {
    return api.home.engineer({ silent: true }).then((d) => {
      const todos = ((d && d.transfersToMe) || []).map((o) => {
        const t = o.pendingTransfer || {};
        const from = (t.from && t.from.name) || '';
        return { key: 'tdTransfer' + o.id, title: '有工单转交给你，等你确认', icon: 'transfer', customer: o.customerName || '', who: from ? from + ' 请你接手' : '', body: t.reason || '', orderId: o.id };
      });
      return { requests: [], todos: todos };
    }).catch(() => null);
  }
  if (role === 'Sales') {
    return api.orders.chargeTodos({ silent: true }).then((list) => {
      const todos = (list || []).map((t) => ({ key: 'tdCharge' + t.orderId + t.step, title: CHARGE_STEP[t.step] || '收费等你处理', icon: 'money', customer: [t.customerName, t.orderNo].filter(Boolean).join(' · '), body: t.text || '', orderId: t.orderId }));
      return { requests: [], todos: todos };
    }).catch(() => null);
  }
  return Promise.resolve({ requests: [], todos: [] });
}

function loadInbox() {
  return api.me.inbox({ silent: true }).then((d) => ((d && d.items) || []).filter((x) => !x.read)).catch(() => null);
}

function refresh() {
  const app = getApp();
  const user = app && app.globalData && app.globalData.user;
  if (!user) {
    // 刚打开小程序时登录还没完成（要先问服务器「我是谁」）：过 1 秒再来，不等下一个 30 秒
    if (!state.waitTimer && state.waitTries < 20) {
      state.waitTries += 1;
      state.waitTimer = setTimeout(() => { state.waitTimer = null; refresh(); }, 1000);
    }
    return Promise.resolve();
  }
  state.waitTries = 0;
  if (state.loading) return Promise.resolve();
  if (user.id !== state.userId) {
    // 换了账号：之前那个人的卡片全部清掉
    state.userId = user.id;
    state.list = [];
    state.dismissed = {};
  }
  state.loading = true;
  return Promise.all([loadPending(user), loadInbox()]).then((res) => {
    state.loading = false;
    const todos = res[0] ? res[0].requests : null;
    const others = res[0] ? res[0].todos : null;
    const unread = res[1];

    if (todos) {
      const alive = {};
      todos.forEach((t) => {
        const key = 'rq' + t.requestId;
        alive[key] = true;
        if (state.dismissed[key]) return;
        const isHold = t.type === 'HoldRequest';
        // 服务器给的是「张三 申请暂停 · 等备件：……」，拆成「谁」和「原因」
        const sub = t.subtitle || '';
        const cut = isHold ? sub.indexOf(' · ') : sub.indexOf('：');
        const head = cut >= 0 ? sub.slice(0, cut) : sub;
        const body = cut >= 0 ? sub.slice(cut + (isHold ? 3 : 1)) : '';
        push({
          key: key, kind: 'request', tone: 'am', icon: isHold ? 'pause' : 'user-add',
          title: isHold ? '暂停申请' : '协助人申请',
          body: body || head,
          who: head, customer: t.title || '',
          orderId: t.orderId, requestId: t.requestId,
          open: false, sticky: true, foot: '等你审批'
        });
      });
      // 别人已经批掉的、申请人撤回的：卡片跟着消失
      state.list = state.list.filter((x) => x.kind !== 'request' || alive[x.key] || x.busy);
    }

    // 其他等我处理的事（之前没处理的也在内）：不会自己消失，点「去处理」进去办；办完了卡片跟着消失
    if (others) {
      const aliveTodo = {};
      others.forEach((t) => {
        aliveTodo[t.key] = true;
        if (state.dismissed[t.key]) return;
        push({
          key: t.key, kind: 'todo', tone: 'am', icon: t.icon,
          title: t.title, body: t.body || '', who: t.who || '', customer: t.customer || '',
          orderId: t.orderId || 0, url: t.url || '',
          open: false, sticky: true
        });
      });
      state.list = state.list.filter((x) => x.kind !== 'todo' || aliveTodo[x.key]);
    }

    if (unread) {
      const seen = shownIds();
      const fresh = unread.filter((x) => seen.indexOf(x.id) < 0);
      const requestOrders = state.list.filter((x) => x.kind === 'request' || x.kind === 'todo').map((x) => x.orderId);
      const added = [];
      fresh.slice().reverse().forEach((x) => {
        added.push(x.id);
        // 同一张单已经有审批卡片了，就不再重复提醒一遍
        if (requestOrders.indexOf(x.orderId) >= 0) return;
        push({
          key: 'ib' + x.id, kind: 'inbox', tone: 'bl', icon: iconOf(x.title),
          title: x.title || '新通知',
          body: x.content || '',
          who: '', customer: [x.customer, x.orderNo].filter(Boolean).join(' · '),
          time: format.timeAgo(x.createdAt),
          orderId: x.orderId,
          open: false, sticky: false, seconds: AUTO_SECONDS
        });
      });
      rememberShown(added);
      if (app && app.globalData) {
        app.globalData.inboxUnread = unread.length;
        app.globalData.inboxAt = Date.now();
      }
    }

    // 只有一张时直接展开，省得再点一下
    if (state.list.length === 1 && state.list[0].kind === 'request') state.list[0].open = true;
    emit();
  }).catch(() => { state.loading = false; });
}

/* ---------- 倒计时 ---------- */

function syncTick() {
  const need = state.list.slice(0, MAX_SHOWN).some((x) => !x.sticky && x.left > 0);
  if (need && !state.tickTimer) {
    state.tickTimer = setInterval(tick, 1000);
  } else if (!need && state.tickTimer) {
    clearInterval(state.tickTimer);
    state.tickTimer = null;
  }
}

function tick() {
  let changed = false;
  state.list.slice(0, MAX_SHOWN).forEach((x) => {
    if (x.sticky || !(x.left > 0)) return;
    x.left -= 1;
    changed = true;
  });
  const before = state.list.length;
  state.list = state.list.filter((x) => x.sticky || x.left === undefined || x.left > 0);
  if (changed || before !== state.list.length) emit();
}

/* ---------- 给组件用的 ---------- */

function subscribe(fn) {
  state.listeners.push(fn);
  fn(state.list.slice(0, MAX_SHOWN), Math.max(0, state.list.length - MAX_SHOWN));
  return () => { state.listeners = state.listeners.filter((x) => x !== fn); };
}

/** 页面显示时调：马上问一次，之后每 30 秒问一次 */
function start() {
  if (!state.hooked) {
    state.hooked = true;
    try { wx.onAppHide(stop); } catch (e) { /* ignore */ }
  }
  state.waitTries = 0;
  refresh();
  if (!state.pollTimer) state.pollTimer = setInterval(refresh, POLL_MS);
}

/** 小程序切到后台时调：不在前台就不问了 */
function stop() {
  if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  if (state.tickTimer) { clearInterval(state.tickTimer); state.tickTimer = null; }
  if (state.waitTimer) { clearTimeout(state.waitTimer); state.waitTimer = null; }
  state.waitTries = 0;
}

function find(key) {
  return state.list.filter((x) => x.key === key)[0] || null;
}

function toggle(key) {
  const t = find(key);
  if (!t) return;
  t.open = !t.open;
  // 展开了说明在看：不再倒计时
  if (t.open && !t.sticky) { t.sticky = true; t.held = true; }
  emit();
}

/** 点底下那一行：留住，不自动收起 */
function hold(key) {
  const t = find(key);
  if (!t || t.sticky) return;
  t.sticky = true;
  t.held = true;
  emit();
}

function close(key) {
  const t = find(key);
  if (t && (t.kind === 'request' || t.kind === 'todo')) state.dismissed[key] = true;
  remove(key);
  emit();
}

function setBusy(key, busy) {
  const t = find(key);
  if (!t) return;
  t.busy = !!busy;
  emit();
}

/** 结果提示：绿色「已同意」、红色「没有提交成功」 */
function result(ok, title, body) {
  push({
    key: 'rs' + Date.now(), kind: 'result', tone: ok ? 'gn' : 'rd', icon: ok ? 'check' : 'error',
    title: title, body: body || '', who: '', customer: '',
    open: !!body, sticky: !ok, seconds: ok ? RESULT_SECONDS : 0, foot: ok ? '' : '点右上角的叉关闭'
  });
  emit();
}

module.exports = { subscribe, start, stop, refresh, toggle, hold, close, remove, setBusy, result, find, emit };
