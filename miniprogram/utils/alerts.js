/**
 * 顶部通知卡片（v2.23）的数据：定时去问服务器有没有新通知，攒成一个列表给底部菜单组件画出来。
 *
 * 两种来源：
 *   1. 等我审批的申请（只有主管）：GET /api/home/supervisor 的 todos 里 HoldRequest / AssistantRequest。
 *      这种卡片不会自己消失，上面能直接「驳回 / 同意」。点过 ✕ 的以后不再弹（首页的待处理里一直有）。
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
const CLOSED_KEY = 'alerts_closed_requests';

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

function closedRequests() {
  try {
    const v = wx.getStorageSync(CLOSED_KEY);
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
  const rank = (x) => (x.kind === 'result' ? 0 : x.kind === 'request' ? 1 : 2);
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

/**
 * 等主管审批的申请（暂停 / 协助人）。取失败给 null（这一轮不动原来的卡片）。
 * v2.23.4：其他待处理的事（待指派、待验收、收费、转交……）各角色首页上本来就列着，不再弹卡片。
 */
function loadRequests(user) {
  if (!user || user.role !== 'Supervisor') return Promise.resolve([]);
  return api.home.supervisor({ silent: true }).then((d) => {
    return ((d && d.todos) || []).filter((t) => (t.type === 'HoldRequest' || t.type === 'AssistantRequest') && t.requestId);
  }).catch(() => null);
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
  return Promise.all([loadRequests(user), loadInbox()]).then((res) => {
    state.loading = false;
    const todos = res[0];
    const unread = res[1];

    if (todos) {
      const alive = {};
      const closedKeys = closedRequests();
      todos.forEach((t) => {
        const key = 'rq' + t.requestId;
        alive[key] = true;
        if (state.dismissed[key] || closedKeys.indexOf(key) >= 0) return;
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

    if (unread) {
      const seen = shownIds();
      const fresh = unread.filter((x) => seen.indexOf(x.id) < 0);
      const requestOrders = state.list.filter((x) => x.kind === 'request').map((x) => x.orderId);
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
  if (t && t.kind === 'request') {
    // 点叉 = 知道了：这条申请以后不再弹（首页的待处理里一直有），记在本机
    state.dismissed[key] = true;
    try { wx.setStorageSync(CLOSED_KEY, closedRequests().concat([key]).slice(-200)); } catch (e) { /* ignore */ }
  }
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
