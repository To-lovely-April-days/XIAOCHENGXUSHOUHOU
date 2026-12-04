/**
 * 销售首页（原型 11）。数据：GET /api/orders/created + GET /api/orders/recent-customers。
 * 页面调用 refresh() → Promise。
 */
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const enums = require('../../utils/enums.js');
const subscribe = require('../../utils/subscribe.js');

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'wait', label: '待认领' },
  { key: 'doing', label: '进行中' },
  { key: 'check', label: '待验收' },
  { key: 'closed', label: '已闭环' }
];

/** '已发布 3 小时' */
function publishedAgo(createdAt) {
  const t = format.parseTime(createdAt);
  if (!t) return '已发布';
  const min = Math.max(0, Math.floor((format.now().getTime() - t.getTime()) / 60000));
  if (min < 1) return '刚刚发布';
  if (min < 60) return '已发布 ' + min + ' 分钟';
  if (min < 1440) return '已发布 ' + Math.floor(min / 60) + ' 小时';
  return '已发布 ' + Math.floor(min / 1440) + ' 天';
}

function dayHm(t) {
  return (format.isToday(t) ? '今日 ' : format.formatMonthDay(t) + ' ') + format.formatHm(t);
}

/** 按状态生成备注；返厂单追加 factoryText（如「陈工 · 检测/维修中」） */
function noteOf(o) {
  const who = (o.assignee && o.assignee.name) || '';
  const join = (s) => (who ? who + ' · ' + s : s);
  const holdText = enums.holdTextOf(o);
  if (o.status === 'OnHold') return join('暂停' + (holdText ? ' · ' + holdText : '搁置中'));
  if (o.serviceType === 'Factory' && o.factoryText && ['Accepted', 'InProgress'].indexOf(o.status) >= 0) return join(o.factoryText);
  const base = baseNoteOf(o, who, join);
  return o.serviceType === 'Factory' && o.factoryText && o.status !== 'Pending' ? base + ' · ' + o.factoryText : base;
}

function baseNoteOf(o, who, join) {
  switch (o.status) {
    case 'Pending':
      return publishedAgo(o.createdAt) + '，暂无人认领';
    case 'Accepted':
      return join(o.appointmentTime ? '预约 ' + format.formatDateTimeShort(o.appointmentTime) : '待预约');
    case 'InProgress':
      if (o.onSiteSince) return join(dayHm(o.onSiteSince) + ' 到场');
      if (o.serviceType !== 'Onsite') return join(enums.label(enums.SERVICE_TYPE, o.serviceType) + '处理中');
      if (o.lastArriveTime) return join(dayHm(o.lastArriveTime) + ' 到场');
      return join('处理中');
    case 'Submitted':
      return join(format.formatMonthDay(o.submittedAt) + '提交完工');
    case 'Closed':
      return join(format.formatMonthDay(o.closedAt) + '主管验收闭环');
    default:
      return who;
  }
}

/** 节点时间：今天写「今天 09:10」，别的写「12-03 09:10」 */
function nodeTime(v) {
  const t = format.parseTime(v);
  if (!t) return '';
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return (format.isToday(t) ? '今天 ' : p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ') + format.formatHm(t);
}

/**
 * v2.13 每张单写出走到哪一步：设备 → 认领 → 到场 → 现在这一步（蓝字）。
 * d 是圆点颜色：k 黑 / b 蓝 / gn 绿 / v 紫 / a 橙 / r 红
 */
function nodesOf(o) {
  const rows = [];
  if (o.deviceText) rows.push({ d: 'k', a: o.deviceText });
  const who = (o.assignee && o.assignee.name) || '';
  if (o.status === 'Pending') {
    rows.push({ d: o.urgency === 'Urgent' ? 'r' : 'b', a: '发布，等人认领', t: nodeTime(o.createdAt), cur: true });
  } else {
    if (o.claimedAt) rows.push({ d: 'gn', a: who ? who + '认领' : '已认领', t: nodeTime(o.claimedAt) });
    else if (who) rows.push({ d: 'gn', a: who + '负责' });
    if (o.serviceType === 'Onsite' && o.lastArriveTime && o.status !== 'Accepted') rows.push({ d: 'gn', a: '到场', t: nodeTime(o.lastArriveTime) });
    const holdText = enums.holdTextOf(o);
    switch (o.status) {
      case 'Accepted':
        rows.push({ d: 'b', a: o.factoryText || (o.appointmentTime ? '预约 ' + format.formatDateTimeShort(o.appointmentTime) : '待预约'), cur: true });
        break;
      case 'InProgress':
        rows.push({ d: 'b', a: o.factoryText || (o.serviceType === 'Onsite' ? '处理中' : enums.label(enums.SERVICE_TYPE, o.serviceType) + '处理中'), cur: true });
        break;
      case 'OnHold':
        rows.push({ d: 'a', a: '暂停' + (holdText ? ' · ' + holdText : '搁置中'), cur: true });
        break;
      case 'Submitted':
        rows.push({ d: 'v', a: '提交完工，等验收', t: nodeTime(o.submittedAt), cur: true });
        break;
      case 'Closed':
        rows.push({ d: 'gn', a: '主管验收闭环', t: nodeTime(o.closedAt) });
        break;
      default:
        break;
    }
  }
  return rows.map((r, i) => Object.assign({ i: i }, r));
}

function decorate(o) {
  const unpriced = o.priceSet === false || o.price === null || o.price === undefined;
  const assistCount = (o.assistants || []).length;
  return Object.assign({}, o, {
    priceText: format.formatPrice(o.price, false, o.priceSet),
    unpriced: unpriced,
    free: !unpriced && Number(o.price) === 0,
    note: noteOf(o),
    nodes: nodesOf(o),
    assistText: assistCount ? '+' + assistCount + ' 协助' : ''
  });
}

Component(subscribe.bindTaps({
  options: { addGlobalClass: true },

  data: {
    status: 'loading', // loading | ok | error
    errorText: '',
    filter: 'all',
    filters: FILTERS.map((f) => Object.assign({ count: 0 }, f)),
    items: [],
    listLoading: false,
    customers: [],
    total: 0,
    chargeOpen: false,
    chargeTodos: [] // v2.2 等我处理的收费确认（销售：报价；销售总监：审核）
  },

  methods: {
    refresh() {
      const first = this.data.status !== 'ok';
      if (first) this.setData({ status: 'loading', errorText: '' });
      api.orders.recentCustomers({ silent: true }).then((list) => {
        this.setData({ customers: (list || []).map((c, i) => Object.assign({ idx: i }, c)) });
      }).catch(() => {});
      api.orders.chargeTodos({ silent: true }).then((list) => {
        this.setData({
          chargeTodos: (list || []).map((t) => Object.assign({}, t, { btn: t.step === 'Quote' ? '报价' : t.step === 'Review' ? '审核' : '确认' }))
        });
      }).catch(() => {});
      return this.loadList().catch((err) => {
        const msg = (err && err.message) || '加载失败，请稍后重试';
        if (first) this.setData({ status: 'error', errorText: msg });
        else wx.showToast({ title: msg, icon: 'none' });
      });
    },

    loadList() {
      const seq = (this._seq = (this._seq || 0) + 1);
      const group = this.data.filter;
      this.setData({ listLoading: true });
      return api.orders.created(group, { silent: true }).then((d) => {
        if (seq !== this._seq) return;
        const counts = (d && d.counts) || {};
        this.setData({
          status: 'ok',
          listLoading: false,
          items: ((d && d.items) || []).map(decorate),
          total: counts.all || 0,
          filters: FILTERS.map((f) => Object.assign({}, f, { count: counts[f.key] || 0 }))
        });
      }, (err) => {
        if (seq === this._seq) this.setData({ listLoading: false });
        return Promise.reject(err);
      });
    },

    onFilter(e) {
      const key = e.currentTarget.dataset.key;
      if (!key || key === this.data.filter) return;
      this.setData({ filter: key });
      this.loadList().catch((err) => {
        wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
      });
    },

    /** 淡黄色那一条：只有一笔就直接进工单，多笔就展开 / 收起 */
    onChargeBar() {
      const list = this.data.chargeTodos;
      if (list.length === 1) {
        wx.navigateTo({ url: '/pages/order-detail/index?id=' + list[0].orderId });
        return;
      }
      this.setData({ chargeOpen: !this.data.chargeOpen });
    },

    onRetry() { this.refresh(); },

    toNew() { wx.navigateTo({ url: '/pages/order-new/index' }); },

    onCustomer(e) {
      const idx = e.currentTarget.dataset.idx;
      const c = this.data.customers[idx];
      if (!c) return;
      const app = getApp();
      const copy = Object.assign({}, c);
      delete copy.idx;
      app.globalData.prefillCustomer = copy;
      wx.navigateTo({ url: '/pages/order-new/index?customer=' + idx });
    },

    toAll() { wx.switchTab({ url: '/pages/orders/index' }); },

    toDetail(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
    }
  }
  // v1.4：这些点击顺带静默攒一条订阅消息额度（utils/subscribe.js topUp）
}, ['toDetail']));
