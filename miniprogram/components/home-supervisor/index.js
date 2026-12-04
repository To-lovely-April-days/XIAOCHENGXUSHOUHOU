/**
 * 主管首页（原型 14）。数据：GET /api/home/supervisor；指派/改派用 <assign-sheet>。
 * 页面调用 refresh() → Promise；事件 meta：{ user }。
 */
const tabbar = require('../../utils/tabbar.js');
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const subscribe = require('../../utils/subscribe.js');

const START_H = 8;
const END_H = 20;
const SPAN = END_H - START_H;
const TICKS = [8, 10, 12, 14, 16, 18, 20].map((h) => ({ h: h, left: ((h - START_H) / SPAN * 100).toFixed(2) + '%' }));
const GRID = [10, 12, 14, 16, 18].map((h) => ({ h: h, left: ((h - START_H) / SPAN * 100).toFixed(2) + '%' }));

function hourOf(d) {
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

function pct(h) {
  return Math.min(100, Math.max(0, (h - START_H) / SPAN * 100));
}

function greetingOf(d) {
  const h = d.getHours();
  if (h < 5) return '夜深了';
  if (h < 9) return '早上好';
  if (h < 11) return '上午好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function buildRow(row, now, idx) {
  const segs = (row.segments || []).map((s, i) => {
    const a = format.parseTime(s.start);
    if (!a) return null;
    const b = s.end ? format.parseTime(s.end) : now;
    const l = pct(hourOf(a));
    const r = pct(b ? hourOf(b) : hourOf(now));
    return {
      i: i,
      orderId: s.orderId,
      left: l.toFixed(2) + '%',
      width: Math.max(r - l, 0.8).toFixed(2) + '%',
      open: !s.end,
      customerName: s.customerName || '',
      startHm: format.formatHm(a),
      endHm: s.end ? format.formatHm(s.end) : '',
      minutes: Math.max(0, Math.round(((b || now) - a) / 60000)),
      text: (s.customerName || '') + '，' + format.formatHm(a) + ' 到场' + (s.end ? '，' + format.formatHm(s.end) + ' 离场' : '，现场中')
    };
  }).filter(Boolean);
  const name = (row.engineer && row.engineer.name) || '';
  return {
    key: (row.engineer && row.engineer.id) || 'r' + idx,
    engineer: row.engineer,
    name: name,
    segs: segs,
    // v2.13 头像下面那一行字：有没离场的就是在现场
    onSite: segs.some((s) => s.open),
    stateText: segs.some((s) => s.open) ? '在现场' : (segs.length ? '已离场' : (row.note || '没到场')),
    empty: segs.length ? '' : (row.note || '今日无打卡'),
    aria: name + '：' + (segs.length ? segs.map((s) => s.text).join('；') : (row.note || '今日无打卡'))
  };
}

/** v2.13 待处理按类型分组：顺序就是显示顺序；dot 是左边圆点颜色（r 红 / v 紫 / a 橙 / g 灰） */
const GROUPS = [
  { key: 'assign', label: '待指派', types: ['Unassigned'], dot: 'r' },
  { key: 'check', label: '待验收', types: ['Submitted'], dot: 'v' },
  { key: 'request', label: '申请', types: ['HoldRequest', 'AssistantRequest'], dot: 'a', mixed: true },
  { key: 'charge', label: '收费确认', types: ['ChargeConfirm'], dot: 'a' },
  { key: 'price', label: '价格建议', types: ['PriceSuggestion'], dot: 'a' },
  { key: 'punch', label: '打卡异常', types: ['MissingPunch', 'DistanceAbnormal'], dot: 'r' }
];

function groupTodos(todos) {
  const used = {};
  const out = GROUPS.map((g) => {
    const items = [];
    todos.forEach((t, idx) => {
      if (g.types.indexOf(t.type) < 0) return;
      used[idx] = true;
      items.push(Object.assign({}, t, { idx: idx, dot: t.assigned ? 'g' : g.dot }));
    });
    return { key: g.key, label: g.label, mixed: !!g.mixed, items: items };
  });
  const rest = [];
  todos.forEach((t, idx) => { if (!used[idx]) rest.push(Object.assign({}, t, { idx: idx, dot: 'a' })); });
  if (rest.length) out.push({ key: 'other', label: '其他', mixed: true, items: rest });
  return out.filter((g) => g.items.length);
}

/** 135 → '2 小时 15 分' */
function durText(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return (h ? h + ' 小时 ' : '') + m + ' 分';
}

function buildTodo(t, i) {
  const map = {
    // v1.1：审批 / 定价都在工单详情里完成
    HoldRequest: { btn: '审批', act: 'detail', tone: 'amber', suffix: '暂停申请', primary: true },
    AssistantRequest: { btn: '审批', act: 'detail', tone: 'amber', suffix: '协助人申请', primary: true },
    ChargeConfirm: { btn: '确认', act: 'detail', tone: 'amber', suffix: '收费确认', primary: true },
    PriceSuggestion: { btn: '定价', act: 'detail', tone: 'amber', suffix: '价格建议' },
    Unassigned: { btn: '指派', act: 'assign', tone: 'amber' },
    Submitted: { btn: '查看', act: 'detail', tone: 'gray', suffix: '待验收' },
    MissingPunch: { btn: '去后台', act: 'admin', tone: 'amber' },
    DistanceAbnormal: { btn: '看照片', act: 'detail', tone: 'amber' }
  };
  const m = map[t.type] || { btn: '查看', act: 'detail', tone: 'gray' };
  return Object.assign({}, t, {
    key: t.type + '-' + t.orderId + '-' + (t.requestId || 0) + '-' + i,
    btn: m.btn,
    act: m.act,
    tone: m.tone,
    suffix: m.suffix || '',
    primary: m.act === 'assign' || !!m.primary
  });
}

Component(subscribe.bindTaps({
  options: { addGlobalClass: true },

  // v2.20 列表上面的部分固定在页头下面：pinTop = 页头的高度（px）
  properties: { pinTop: { type: Number, value: 0 } },

  data: {
    status: 'loading',
    errorText: '',
    greeting: '',
    onSiteCount: 0,
    todoCount: 0,
    nowText: '',
    nowLeft: '',
    showNow: false,
    rows: [],
    ticks: TICKS,
    grid: GRID,
    todos: [],
    groups: [],
    person: null,
    pendingRegistrations: 0,
    canApprove: false,
    sheetShow: false,
    sheetOrder: null
  },

  lifetimes: {
    attached() { this._assigned = {}; }
  },

  observers: {
    // 点头像弹出的面板打开时收起底部菜单，不然会盖住面板下半截
    person(p) {
      const pages = getCurrentPages();
      tabbar.setTabBarHidden(pages[pages.length - 1], !!p);
    }
  },
  methods: {
    toApprovals() {
      if (this.data.canApprove) wx.navigateTo({ url: '/pages/approvals/index' });
    },

    /** keepAssigned：指派成功后刷新时保留「已指派」行 */
    refresh(keepAssigned) {
      if (!keepAssigned) this._assigned = {};
      const first = this.data.status !== 'ok';
      if (first) this.setData({ status: 'loading', errorText: '' });
      return api.home.supervisor({ silent: true }).then((d) => {
        this.apply(d || {});
      }).catch((err) => {
        const msg = (err && err.message) || '加载失败，请稍后重试';
        if (first) this.setData({ status: 'error', errorText: msg });
        else wx.showToast({ title: msg, icon: 'none' });
      });
    },

    apply(d) {
      if (d.now) format.syncServerTime(d.now);
      const now = format.parseTime(d.now) || format.now();
      const nowH = hourOf(now);
      const todos = (d.todos || []).map(buildTodo);

      // 本次会话里刚指派、已不在待办中的工单，保留一行「已指派」
      const assigned = this._assigned || {};
      Object.keys(assigned).forEach((id) => {
        const a = assigned[id];
        const idx = todos.findIndex((t) => t.type === 'Unassigned' && String(t.orderId) === id);
        const row = Object.assign({}, a.todo, {
          assigned: true,
          subtitle: '已指派给 ' + a.name + ' · 待启动',
          btn: '改派',
          primary: false,
          tone: 'gray',
          key: 'assigned-' + id
        });
        if (idx >= 0) todos[idx] = row;
        else todos.splice(Math.min(a.pos, todos.length), 0, row);
      });

      this.setData({
        status: 'ok',
        pendingRegistrations: Number(d.pendingRegistrations) || 0,
        canApprove: !!(d.user && d.user.canApprove),
        greeting: greetingOf(now) + '，' + ((d.user && d.user.name) || ''),
        onSiteCount: d.onSiteCount || 0,
        todoCount: todos.filter((t) => !t.assigned).length,
        nowText: format.formatHm(now),
        nowLeft: pct(nowH).toFixed(2) + '%',
        showNow: nowH >= START_H && nowH <= END_H,
        rows: (d.timeline || []).map((r, i) => buildRow(r, now, i)),
        todos: todos,
        groups: groupTodos(todos)
      });
      this.triggerEvent('meta', { user: d.user || null });
    },

    onRetry() { this.refresh(); },

    noop() {},

    /** 点头像：底部弹出这个人今天的到场记录 */
    onPerson(e) {
      const row = this.data.rows[e.currentTarget.dataset.index];
      if (!row) return;
      const recs = [];
      let total = 0;
      row.segs.forEach((s) => {
        total += s.minutes || 0;
        recs.push({ d: s.open ? 'b' : 'gn', a: (s.customerName ? s.customerName + ' · ' : '') + '到场', t: s.startHm, orderId: s.orderId, cur: s.open });
        if (s.endHm) recs.push({ d: 'gn', a: '离场', t: s.endHm });
      });
      this.setData({
        person: {
          name: row.name,
          engineer: row.engineer,
          onSite: row.onSite,
          stateText: row.stateText,
          empty: row.empty,
          recs: recs.map((r, i) => Object.assign({ i: i }, r)),
          totalText: durText(total)
        }
      });
    },

    onPersonClose() { this.setData({ person: null }); },

    onPersonRec(e) {
      const id = e.currentTarget.dataset.id;
      if (!id) return;
      this.setData({ person: null });
      wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
    },

    toDetail(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
    },

    onTodo(e) {
      const t = this.data.todos[e.currentTarget.dataset.index];
      if (!t) return;
      if (t.act === 'assign') return this.openAssign(t);
      if (t.act === 'admin') {
        wx.showModal({
          title: '请在电脑后台补录',
          content: '补录打卡需在电脑端主管后台操作（需填写补录原因）。可先查看工单详情与打卡记录。',
          confirmText: '查看详情',
          cancelText: '知道了',
          confirmColor: '#1D1D1F',
          success: (r) => {
            if (r.confirm) wx.navigateTo({ url: '/pages/order-detail/index?id=' + t.orderId });
          }
        });
        return;
      }
      wx.navigateTo({ url: '/pages/order-detail/index?id=' + t.orderId });
    },

    /** 取工单详情（assign-sheet 需要 assignee / deviceText / urgency） */
    openAssign(t) {
      if (this._opening) return;
      this._opening = true;
      api.orders.detail(t.orderId, { loading: true }).then((o) => {
        this._sheetTodo = t;
        this.setData({ sheetOrder: o, sheetShow: true });
      }).catch(() => {}).then(() => { this._opening = false; });
    },

    onSheetClose() { this.setData({ sheetShow: false }); },

    onAssigned(e) {
      const o = e.detail || {};
      const t = this._sheetTodo;
      if (t && o.id) {
        const pos = this.data.todos.findIndex((x) => x.key === t.key);
        this._assigned[String(o.id)] = {
          name: (o.assignee && o.assignee.name) || '',
          todo: t,
          pos: pos < 0 ? 0 : pos
        };
      }
      // 「已指派给 X」提示由 assign-sheet 弹出，这里不再覆盖
      this.refresh(true);
    }
  }
  // v1.4：这些点击顺带静默攒一条订阅消息额度（utils/subscribe.js topUp）
}, ['toDetail', 'onTodo']));
