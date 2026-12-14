/**
 * 工程师首页（v2.6 新样式）。
 *   上：状态卡 —— 现在在做什么 + 进度（蓝色细竖条 + 百分比，默认折叠，点一下展开四步）+ 操作按钮
 *   下：我的工单 —— 分组页签 + 搜索 + 种类筛选 + 工单行（单号 / 客户 / 状态 / 设备 / 预约…）
 * 数据：GET /api/home/engineer（状态卡、待我确认的转交、大厅数量）+ GET /api/orders/mine（列表）。
 * 页面调用 refresh() → Promise；事件 meta：{ user, tripDay }（更新页头）。
 */
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const enums = require('../../utils/enums.js');
const subscribe = require('../../utils/subscribe.js');

const TICKS = 30;
const GROUPS = [
  { key: 'doing', label: '进行中' },
  { key: 'check', label: '待验收' },
  { key: 'closed', label: '已闭环' },
  { key: 'former', label: '已退出' },
  { key: 'all', label: '全部' }
];
const KINDS = [
  { key: '', label: '全部种类' },
  { key: 'Repair', label: '维修工单' },
  { key: 'Install', label: '安装调试' }
];

/** 本人今天在本单未离场的到场时间（旧服务端兜底 onSiteSince） */
function mySince(o) {
  return o.myOnSiteSince !== undefined ? o.myOnSiteSince : o.onSiteSince;
}

function decorate(o) {
  return Object.assign({}, o, {
    assist: o.myRole === 'Assistant',
    transferPending: !!o.pendingTransfer && o.myRole === 'Lead',
    onsite: o.serviceType === 'Onsite',
    factory: o.serviceType === 'Factory'
  });
}

/** 分钟 → '3 小时 42 分' / '42 分' */
function durText(min) {
  const m = Math.max(0, Math.floor(min || 0));
  const h = Math.floor(m / 60);
  return (h ? h + ' 小时 ' : '') + (m % 60) + ' 分';
}

function hasLocation(o) {
  return o.latitude !== null && o.latitude !== undefined && o.longitude !== null && o.longitude !== undefined
    && !(Number(o.latitude) === 0 && Number(o.longitude) === 0);
}

/** 待我确认的转交：谁请我接手 · 设备，原因 */
function transferItem(o) {
  const t = o.pendingTransfer || {};
  const from = (t.from && t.from.name) || '';
  return {
    id: o.id,
    customerName: o.customerName,
    line: [(from ? from + ' ' : '') + '请你接手', o.deviceText].filter(Boolean).join(' · '),
    reason: t.reason || ''
  };
}

/**
 * 四步进度。started = 工单是否已开始处理（处理中 = true，待启动 = false）
 * 返回 { pct, no, line, steps:[{no, state:'ok'|'act'|'nx', prefix, text}] }
 */
function buildProgress(o, started) {
  const onsite = o.serviceType === 'Onsite';
  const doingText = onsite ? '现场处理' : (o.serviceType === 'Factory' ? '返厂处理' : '远程处理');
  const startText = onsite ? '到场打卡' : '开始处理';
  const arrived = started && (onsite ? !!o.lastArriveTime : true);
  let arriveAt = '';
  if (arrived && onsite) {
    arriveAt = ' ' + (format.isToday(o.lastArriveTime) ? format.formatHm(o.lastArriveTime) : format.formatMonthDay(o.lastArriveTime));
  }
  const steps = [
    { state: 'ok', text: '认领工单' },
    { state: arrived ? 'ok' : 'act', text: startText + arriveAt },
    { state: arrived ? 'act' : 'nx', text: doingText },
    { state: 'nx', text: '提交完工' }
  ];
  let firstNext = true;
  steps.forEach((s, i) => {
    s.no = i + 1;
    if (s.state === 'ok') s.prefix = '已完成：';
    else if (s.state === 'act') s.prefix = arrived ? '进行中：' : '现在要做：';
    else { s.prefix = firstNext ? '下一步：' : '之后：'; firstNext = false; }
  });
  const act = steps.filter((s) => s.state === 'act')[0];
  return {
    pct: arrived ? 68 : 25,
    no: act.no,
    line: '第 ' + act.no + ' 步 · ' + (arrived ? '' : '现在要做：') + act.text.trim(),
    steps: steps
  };
}

/**
 * 返厂工单的七步：认领工单 → 客户寄出 → 工厂收货 → 检测 / 维修 → 寄回客户 → 客户签收 → 提交完工。
 * nodes = 工单详情里的 factory.nodes（state: done / current / todo / skipped）
 */
function buildFactoryProgress(nodes) {
  const steps = [{ state: 'ok', text: '认领工单' }];
  let hasAct = false;
  nodes.forEach((n) => {
    const label = n.label || (enums.FACTORY_NODE[n.node] || {}).label || n.node;
    if (n.state === 'done' || n.state === 'skipped') {
      const when = n.recorded && n.time ? ' ' + format.formatMonthDay(n.time) : (n.state === 'skipped' ? '（已跳过）' : '');
      steps.push({ state: 'ok', text: label + when });
    } else if (n.state === 'current' && !hasAct) {
      hasAct = true;
      steps.push({ state: 'act', text: label });
    } else {
      steps.push({ state: 'nx', text: label });
    }
  });
  // 五个节点都做完了：现在该提交完工
  steps.push({ state: hasAct ? 'nx' : 'act', text: '提交完工' });
  let firstNext = true;
  steps.forEach((x, i) => {
    x.no = i + 1;
    if (x.state === 'ok') x.prefix = '已完成：';
    else if (x.state === 'act') x.prefix = '进行中：';
    else { x.prefix = firstNext ? '下一步：' : '之后：'; firstNext = false; }
  });
  const act = steps.filter((x) => x.state === 'act')[0] || steps[steps.length - 1];
  const done = steps.filter((x) => x.state === 'ok').length;
  return { pct: Math.round(done / steps.length * 100), line: '第 ' + act.no + ' 步 · ' + act.text, steps: steps };
}

function ticksOf(pct) {
  const on = Math.round(TICKS * pct / 100);
  const list = [];
  for (let i = 0; i < TICKS; i++) list.push(i < on);
  return list;
}

/** 列表每行第三格：按状态显示最有用的那一项 */
function thirdOf(o) {
  const since = mySince(o);
  switch (o.status) {
    case 'Accepted':
      return { k: '预约', v: o.appointmentTime ? format.formatDateTimeShort(o.appointmentTime) : '待预约' };
    case 'InProgress':
      if (since) return { k: '现场', v: '今天 ' + format.formatHm(since) + ' 到场' };
      if (o.serviceType === 'Factory' && o.factoryText) return { k: '返厂', v: o.factoryText };
      break;
    case 'OnHold':
      return { k: '暂停原因', v: enums.holdTextOf(o) || '搁置，等待恢复' };
    case 'Submitted':
      if (o.submittedAt) return { k: '提交完工', v: format.formatMonthDay(o.submittedAt) };
      break;
    case 'Closed':
      if (o.closedAt) return { k: '闭环', v: format.formatMonthDay(o.closedAt) };
      break;
    default:
  }
  return { k: '服务方式', v: enums.label(enums.SERVICE_TYPE, o.serviceType, '—'), chip: true };
}

function toRow(o) {
  const former = o.myRole === 'Former';
  const third = thirdOf(o);
  const tags = [];
  if (o.myRole === 'Assistant') tags.push('协助');
  if (former) tags.push(o.myExitText || '已退出');
  if (o.pendingTransfer && o.myRole === 'Lead') tags.push('转交待确认');
  if (o.otherBranch && o.branchName) tags.push(o.branchName); // v2.28 被派去别的分公司的单
  return {
    id: o.id,
    orderNo: o.orderNo,
    customerName: o.customerName,
    status: o.status,
    tags: tags,
    device: [o.deviceText, o.symptom].filter(Boolean).join(' · ') || '—',
    k3: third.k,
    v3: third.v,
    chip3: !!third.chip,
    text: [o.orderNo, o.customerName, o.deviceText, o.symptom, o.projectNo].filter(Boolean).join(' ').toLowerCase()
  };
}

Component(subscribe.bindTaps({
  options: { addGlobalClass: true },

  // v2.20 列表上面的部分固定在页头下面：pinTop = 页头的高度（px）
  properties: { pinTop: { type: Number, value: 0 } },

  data: {
    status: 'loading', // loading | ok | error
    errorText: '',
    state: '',
    transfersToMe: [],
    // 状态卡
    card: null, // { mode, title, sub, id, onSiteNow, onsite, factory, assist, canNavigate, hasPhone }
    pct: 0,
    ticks: [],
    stepLine: '',
    steps: [],
    open: false, // 进度默认折叠
    hall: { count: 0, urgentCount: 0 },
    hallText: '',
    // 列表
    groups: GROUPS.map((g) => Object.assign({ count: 0 }, g)),
    group: 'doing',
    kind: '',
    kindLabel: '筛选',
    keyword: '',
    rows: [],
    listReady: false,
    listError: ''
  },

  lifetimes: {
    attached() { this._seq = 0; this._all = []; },
    detached() { this.stopTimer(); }
  },

  pageLifetimes: {
    show() { if (this._since) this.startTimer(); },
    hide() { this.stopTimer(); }
  },

  methods: {
    /** 页面 onShow / 下拉刷新调用 */
    refresh() {
      const first = this.data.status !== 'ok';
      if (first) this.setData({ status: 'loading', errorText: '' });
      const home = api.home.engineer({ silent: true }).then((d) => {
        this.apply(d || {});
      }).catch((err) => {
        const msg = (err && err.message) || '加载失败，请稍后重试';
        if (first) this.setData({ status: 'error', errorText: msg });
        else wx.showToast({ title: msg, icon: 'none' });
      });
      return Promise.all([home, this.loadList()]);
    },

    apply(d) {
      const today = d.today || {};
      if (today.serverTime) format.syncServerTime(today.serverTime);

      const state = d.state || 'idle';
      const hall = d.hall || {};
      const count = hall.count || 0;
      const urgent = hall.urgentCount || 0;
      this._current = d.current ? decorate(d.current) : null;
      this._next = d.next ? decorate(d.next) : null;

      const patch = {
        status: 'ok',
        state: state,
        transfersToMe: (d.transfersToMe || []).map(transferItem),
        hall: { count: count, urgentCount: urgent },
        hallText: count > 0 ? '工单大厅有 ' + count + ' 张待认领' + (urgent > 0 ? '，其中 ' + urgent + ' 张紧急' : '') : ''
      };

      const c = this._current;
      const n = this._next;
      this._since = null;
      if (state === 'working' && c) {
        const since = mySince(c);
        this._since = since || null;
        let title = '';
        if (c.onsite) title = since ? '你正在客户现场' : (c.lastArriveTime ? '已离场 · 工单处理中' : '处理中 · 还没到场');
        else title = c.factory ? '返厂处理中' : '远程处理中';
        const p = buildProgress(c, true);
        Object.assign(patch, {
          card: {
            mode: 'working', id: c.id, title: title, sub: this.workingSub(c),
            onsite: c.onsite, factory: c.factory, assist: c.assist, onSiteNow: !!since
          },
          pct: p.pct, ticks: ticksOf(p.pct), stepLine: p.line, steps: p.steps
        });
      } else if (state === 'next' && n) {
        const p = buildProgress(n, false);
        Object.assign(patch, {
          card: {
            mode: 'next', id: n.id,
            title: '下一单 · ' + (n.appointmentTime ? format.formatDateTimeShort(n.appointmentTime) : '还没预约'),
            sub: [n.customerName, n.address].filter(Boolean).join(' · '),
            onsite: n.onsite, factory: n.factory, assist: n.assist,
            canNavigate: hasLocation(n), hasPhone: !!n.contactPhone
          },
          pct: p.pct, ticks: ticksOf(p.pct), stepLine: p.line, steps: p.steps
        });
      } else {
        Object.assign(patch, {
          card: {
            mode: 'idle', title: '现在没有进行中的工单',
            sub: count > 0 ? patch.hallText + '，可以去认领' : '工单大厅暂时没有待认领的工单；客户直接找你的，可以自己新建'
          },
          pct: 0, ticks: [], stepLine: '', steps: []
        });
      }
      this.setData(patch);
      this.loadFactory(patch.card);
      this.triggerEvent('meta', { user: d.user || null, tripDay: today.tripDay || 0 });
      this.startTimer();
    },

    /** 状态卡上是返厂工单时，再取一次工单详情，把四步换成返厂的七步 */
    loadFactory(card) {
      if (!card || !card.id || !card.factory) return;
      const id = card.id;
      api.orders.detail(id, { silent: true }).then((d) => {
        const nodes = (d && d.factory && d.factory.nodes) || [];
        const cur = this.data.card;
        if (!nodes.length || !cur || cur.id !== id) return;
        const p = buildFactoryProgress(nodes);
        this.setData({ pct: p.pct, ticks: ticksOf(p.pct), stepLine: p.line, steps: p.steps });
      }).catch(() => {});
    },

    /** 处理中那张卡的副标题：客户 · 已在现场多久 */
    workingSub(c) {
      const since = mySince(c);
      const parts = [c.customerName];
      if (since) parts.push('已 ' + durText(format.secondsBetween(since) / 60));
      else if (c.deviceText) parts.push(c.deviceText);
      return parts.filter(Boolean).join(' · ');
    },

    /* ---------- 在现场时每半分钟刷新一次「已 x 小时 x 分」 ---------- */
    startTimer() {
      this.stopTimer();
      if (!this._since) return;
      this._timer = setInterval(() => {
        const c = this._current;
        if (!c || !this.data.card || this.data.card.mode !== 'working') return;
        const sub = this.workingSub(c);
        if (sub !== this.data.card.sub) this.setData({ 'card.sub': sub });
      }, 30000);
    },

    stopTimer() {
      if (this._timer) clearInterval(this._timer);
      this._timer = null;
    },

    /* ---------- 列表 ---------- */
    loadList() {
      const seq = ++this._seq;
      return api.orders.mine(this.data.group, { silent: true }, this.data.kind || undefined).then((res) => {
        if (seq !== this._seq) return;
        const counts = (res && res.counts) || {};
        this._all = ((res && res.items) || []).map(toRow);
        this.setData({
          listReady: true,
          listError: '',
          rows: this.filterRows(this.data.keyword),
          groups: GROUPS.map((g) => Object.assign({ count: counts[g.key] || 0 }, g))
        });
      }).catch((err) => {
        if (seq !== this._seq) return;
        const msg = (err && err.message) || '加载失败';
        if (this._all.length) this.setData({ listReady: true });
        else this.setData({ listReady: true, listError: msg });
      });
    },

    filterRows(keyword) {
      const k = String(keyword || '').trim().toLowerCase();
      if (!k) return this._all;
      return this._all.filter((r) => r.text.indexOf(k) >= 0);
    },

    onGroup(e) {
      const key = e.currentTarget.dataset.key;
      if (!key || key === this.data.group) return;
      this._all = [];
      this.setData({ group: key, rows: [], listReady: false, listError: '' });
      this.loadList();
    },

    onSearch(e) {
      const v = e.detail.value || '';
      this.setData({ keyword: v, rows: this.filterRows(v) });
    },

    onClearSearch() {
      this.setData({ keyword: '', rows: this.filterRows('') });
    },

    /** 筛选：维修工单 / 安装调试 */
    onFilter() {
      wx.showActionSheet({
        itemList: KINDS.map((k) => k.label),
        success: (r) => {
          const k = KINDS[r.tapIndex];
          if (!k || k.key === this.data.kind) return;
          this._all = [];
          this.setData({ kind: k.key, kindLabel: k.key ? k.label : '筛选', rows: [], listReady: false, listError: '' });
          this.loadList();
        },
        fail: () => {}
      });
    },

    onListRetry() {
      this.setData({ listReady: false, listError: '' });
      this.loadList();
    },

    /* ---------- 交互 ---------- */
    onRetry() { this.refresh(); },

    /** 点进度那一行：展开 / 收起四步 */
    onToggle() {
      this.setData({ open: !this.data.open });
    },

    toDetail(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
    },

    toCheckin(e) {
      const id = e.currentTarget.dataset.id;
      wx.navigateTo({ url: '/pages/checkin/index' + (id ? '?orderId=' + id : '') });
    },

    toComplete(e) {
      const id = e.currentTarget.dataset.id;
      if (!id) return;
      const c = this._current;
      // 有待确认的转交时不能提交完工：进详情页（那里可以撤回转交）并提示
      if (c && c.id === Number(id) && c.transferPending) {
        wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
        setTimeout(() => {
          wx.showToast({ title: '本单有待确认的转交，请先撤回转交后再提交完工', icon: 'none', duration: 3000 });
        }, 400);
        return;
      }
      wx.navigateTo({ url: '/pages/complete/index?id=' + id });
    },

    toHall() { wx.switchTab({ url: '/pages/orders/index' }); },

    toNew() { wx.navigateTo({ url: '/pages/order-new/index' }); },

    onCall() {
      const n = this._next;
      const phone = n && String(n.contactPhone || '').replace(/\s/g, '');
      if (!phone) return;
      wx.makePhoneCall({ phoneNumber: phone, fail: () => {} });
    },

    onNavigate() {
      const n = this._next;
      if (!n || !hasLocation(n)) {
        wx.showToast({ title: '该工单没有客户坐标', icon: 'none' });
        return;
      }
      wx.openLocation({
        latitude: Number(n.latitude),
        longitude: Number(n.longitude),
        name: n.customerName || '',
        address: n.address || '',
        scale: 16,
        fail: (err) => {
          if (err && /cancel/.test(err.errMsg || '')) return;
          wx.showToast({ title: '无法打开地图', icon: 'none' });
        }
      });
    }
  }
  // v1.4：这些点击顺带静默攒一条订阅消息额度（utils/subscribe.js topUp）
}, ['toDetail', 'toCheckin', 'toComplete']));
