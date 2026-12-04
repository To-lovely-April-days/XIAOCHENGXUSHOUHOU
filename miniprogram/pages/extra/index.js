// pages/extra（v2.14）底部第四个位置：销售是「客户」，主管是「统计」。
// 微信的底部栏最多 5 个页面，所以两种角色共用这一个页面，按角色显示不同的内容。
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');
const tabbar = require('../../utils/tabbar.js');
const system = require('../../utils/system.js');
const nodeTime = require('../../utils/order-nodes.js').nodeTime;

const TABS = [
  { key: 'overview', label: '概览' },
  { key: 'people', label: '人员' },
  { key: 'customers', label: '客户' },
  { key: 'charge', label: '收费' }
];

/** 28400 → '¥28,400' */
function money(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '-' : '') + '¥' + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 分钟 → 小时数：不到 10 小时留一位小数 */
function hoursNum(min) {
  const h = (Number(min) || 0) / 60;
  return h >= 10 ? String(Math.round(h)) : String(Math.round(h * 10) / 10);
}

/** boss = true：总经理看全公司，右边写是哪位销售的，副标题带累计收费 */
function toCustomer(c, boss) {
  const parts = [];
  if (c.contactName && !boss) parts.push(c.contactName);
  parts.push('设备 ' + c.deviceCount + ' 台');
  parts.push('报修 ' + c.orderCount + ' 次');
  if (boss) parts.push('累计 ' + money(c.chargeTotal));
  return {
    id: c.id,
    name: c.name,
    ownerId: c.ownerId,
    ownerName: c.ownerName || '',
    letter: (c.name || '客').slice(0, 1),
    sub: parts.join(' · '),
    tag: boss ? (c.ownerName || '') : (c.chargeTodo ? '等你报价' : (c.activeCount ? c.activeCount + ' 张进行中' : ''))
  };
}

const BOSS_TABS = TABS.slice(0, 2).concat([{ key: 'sales', label: '销售' }]).concat(TABS.slice(2));

function buildOverview(o) {
  const diff = o.created - o.createdPrev;
  const hasAvg = o.avgCloseDays !== null && o.avgCloseDays !== undefined;
  let avgDiffText = '';
  let avgSlow = false;
  if (hasAvg && o.avgCloseDaysPrev !== null && o.avgCloseDaysPrev !== undefined) {
    const d = Math.round((o.avgCloseDays - o.avgCloseDaysPrev) * 10) / 10;
    if (d > 0) { avgDiffText = '比上月慢 ' + d + ' 天'; avgSlow = true; }
    else if (d < 0) avgDiffText = '比上月快 ' + (-d) + ' 天';
  }
  const max = Math.max.apply(null, (o.weeks || []).map((w) => w.count).concat([1]));
  return {
    created: o.created,
    diffText: diff === 0 ? '和上月一样' : '比上月 ' + (diff > 0 ? '+' : '') + diff,
    diffDown: diff < 0,
    closed: o.closed,
    rateText: o.created ? '闭环率 ' + Math.round(o.closed / o.created * 100) + '%' : '',
    hasAvg: hasAvg,
    avgText: hasAvg ? String(o.avgCloseDays) : '—',
    avgDiffText: avgDiffText,
    avgSlow: avgSlow,
    hoursText: hoursNum(o.onsiteMinutes),
    weeks: (o.weeks || []).map((w) => ({ label: w.label, count: w.count, current: w.current, h: Math.max(8, Math.round(w.count / max * 150)) })),
    onsite: o.onsite,
    remote: o.remote,
    factory: o.factory
  };
}

function buildCharge(c) {
  const diff = Math.round((c.total || 0) - (c.totalPrev || 0));
  return {
    totalText: money(c.total),
    diffText: diff === 0 ? '' : '比上月 ' + (diff > 0 ? '+' : '-') + money(Math.abs(diff)),
    diffDown: diff < 0,
    chargedCount: c.chargedCount,
    freeCount: c.freeCount,
    unpricedCount: c.unpricedCount,
    items: (c.items || []).map((r) => {
      const none = r.amount === null || r.amount === undefined;
      return {
        orderId: r.orderId,
        customerName: r.customerName,
        title: [r.orderNo, r.deviceText].filter(Boolean).join(' · '),
        amountText: none ? '等报价' : (Number(r.amount) === 0 ? '不收费' : money(r.amount)),
        amountCls: none ? 'is-wait' : (Number(r.amount) === 0 ? 'is-free' : ''),
        stepText: r.stepText,
        timeText: nodeTime(r.time),
        pending: r.pending
      };
    })
  };
}

Page({
  data: {
    role: '',
    navHeight: 64,
    // 这个页面现在显示哪一块：customers 客户 / stats 统计（总经理两块都有，由底部按钮切换）
    view: '',
    isBoss: false,
    owners: [],
    ownerId: 0,
    sales: [],
    loginError: '',
    // 销售：客户
    cuStatus: 'loading',
    cuError: '',
    customers: [],
    total: 0,
    keyword: '',
    // 主管：统计
    stStatus: 'loading',
    stError: '',
    year: 0,
    month: 0,
    monthLabel: '',
    isCurrent: true,
    tabs: TABS,
    tab: 'overview',
    ov: {},
    people: [],
    cust: { top: [] },
    charge: { items: [] }
  },

  onLoad() {
    this.setData({ navHeight: system.getNavMetrics().totalHeight });
    const n = format.now();
    this.setData({ year: n.getFullYear(), month: n.getMonth() + 1, monthLabel: n.getFullYear() + ' 年 ' + (n.getMonth() + 1) + ' 月' });
  },

  onShow() {
    return this.login();
  },

  /** 按角色决定显示哪一块，并把底部按钮的选中状态对上 */
  applyView(role) {
    const boss = role === 'Boss';
    const g = getApp().globalData || {};
    const view = boss ? (g.extraMode === 'customers' ? 'customers' : 'stats')
      : (role === 'Sales' ? 'customers' : (role === 'Supervisor' ? 'stats' : (role === 'Assistant' ? 'people' : '')));
    tabbar.setTabSelected(this, boss ? 'extra-' + view : 'extra');
    const patch = { role: role, isBoss: boss, view: view, loginError: '' };
    if (boss !== this.data.isBoss) patch.tabs = boss ? BOSS_TABS : TABS;
    this.setData(patch);
    return view;
  },

  /** 总经理点底部「统计」「客户」时，已经在这个页面上：直接切内容 */
  setMode(mode) {
    if (!this.data.isBoss) return;
    getApp().globalData.extraMode = mode;
    const view = this.applyView('Boss');
    return view === 'customers' ? this.loadCustomers() : this.loadStats();
  },

  login() {
    return auth.ensureLogin().then((user) => {
      const view = this.applyView(user.role);
      if (view === 'customers') return this.loadCustomers();
      if (view === 'stats') return this.loadStats();
      if (view === 'people') return this.loadPeople();
    }).catch((err) => {
      if (auth.isLoadFailed(err) && !this.data.role) this.setData({ loginError: err.message || '网络异常，请重试' });
    });
  },

  onLoginRetry() {
    this.setData({ loginError: '' });
    this.login();
  },

  onPullDownRefresh() {
    const done = () => wx.stopPullDownRefresh();
    Promise.resolve(this.login()).then(done, done);
  },

  /* ---------- 总经理助理：人员（v2.25，内容在 components/staff-list） ---------- */
  loadPeople() {
    const c = this.selectComponent('#staff');
    return c && typeof c.refresh === 'function' ? Promise.resolve(c.refresh()).catch(() => {}) : Promise.resolve();
  },

  /* ---------- 销售：客户 ---------- */

  loadCustomers() {
    const seq = (this._cuSeq = (this._cuSeq || 0) + 1);
    const kw = this.data.keyword.trim();
    const boss = this.data.isBoss;
    const ownerId = boss ? this.data.ownerId : 0;
    return api.customers.list(kw, { silent: true }, ownerId).then((list) => {
      if (seq !== this._cuSeq) return;
      const items = (list || []).map((c) => toCustomer(c, boss));
      const patch = { cuStatus: 'ok', cuError: '', customers: items };
      if (!kw && !ownerId) {
        patch.total = items.length;
        if (boss) {
          // 「全部 / 每位销售」那一排：用没筛过的整份名单数出来
          const by = {};
          const order = [];
          items.forEach((c) => {
            if (!by[c.ownerId]) { by[c.ownerId] = { id: c.ownerId, name: c.ownerName, count: 0 }; order.push(by[c.ownerId]); }
            by[c.ownerId].count += 1;
          });
          patch.owners = [{ id: 0, name: '全部', count: items.length }].concat(order);
        }
      }
      this.setData(patch);
    }).catch((err) => {
      if (seq !== this._cuSeq) return;
      const msg = (err && err.message) || '加载失败，请稍后重试';
      if (this.data.cuStatus !== 'ok') this.setData({ cuStatus: 'error', cuError: msg });
      else wx.showToast({ title: msg, icon: 'none' });
    });
  },

  onKeyword(e) {
    this.setData({ keyword: e.detail.value });
    clearTimeout(this._kwTimer);
    this._kwTimer = setTimeout(() => this.loadCustomers(), 300);
  },

  onKeywordClear() {
    clearTimeout(this._kwTimer);
    this.setData({ keyword: '' });
    this.loadCustomers();
  },

  onOwner(e) {
    const id = Number(e.currentTarget.dataset.id) || 0;
    if (id === this.data.ownerId) return;
    this.setData({ ownerId: id });
    this.loadCustomers();
  },

  toCustomer(e) {
    wx.navigateTo({ url: '/pages/customer/index?id=' + e.currentTarget.dataset.id });
  },

  toNewCustomer() {
    wx.navigateTo({ url: '/pages/customer-edit/index' });
  },

  /* ---------- 主管：统计 ---------- */

  loadStats() {
    const seq = (this._stSeq = (this._stSeq || 0) + 1);
    const y = this.data.year;
    const m = this.data.month;
    return api.stats.month(y, m, { silent: true }).then((d) => {
      if (seq !== this._stSeq) return;
      this.setData({
        stStatus: 'ok',
        stError: '',
        isCurrent: !!d.isCurrent,
        ov: buildOverview(d.overview || {}),
        people: (d.people || []).map((p) => ({
          id: p.engineer.id,
          engineer: p.engineer,
          orders: p.orders,
          closed: p.closed,
          active: p.active,
          tripDays: p.tripDays,
          hoursText: hoursNum(p.minutes) + ' 小时'
        })),
        sales: (d.sales || []).map((x) => ({
          id: x.sales.id,
          user: x.sales,
          orders: x.orders,
          closed: x.closed,
          chargedCount: x.chargedCount,
          customers: x.customers,
          chargeText: money(x.chargeTotal)
        })),
        cust: d.customers || { top: [] },
        charge: buildCharge(d.charge || {})
      });
    }).catch((err) => {
      if (seq !== this._stSeq) return;
      this.setData({ stStatus: 'error', stError: (err && err.message) || '加载失败，请稍后重试' });
    });
  },

  setMonth(y, m) {
    this.setData({ year: y, month: m, monthLabel: y + ' 年 ' + m + ' 月', stStatus: 'loading' });
    this.loadStats();
  },

  onPrevMonth() {
    const d = this.data;
    this.setMonth(d.month === 1 ? d.year - 1 : d.year, d.month === 1 ? 12 : d.month - 1);
  },

  onNextMonth() {
    const d = this.data;
    if (d.isCurrent) return;
    this.setMonth(d.month === 12 ? d.year + 1 : d.year, d.month === 12 ? 1 : d.month + 1);
  },

  onTab(e) {
    const key = e.currentTarget.dataset.key;
    if (key && key !== this.data.tab) this.setData({ tab: key });
  },

  toOrder(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
  }
});
