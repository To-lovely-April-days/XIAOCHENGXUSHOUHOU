/**
 * 工时（tab，仅工程师）。v2.6：一个月历，格子里写当天工时，颜色越深工时越多；点哪天下面显示哪天的明细。
 * 数据：GET /api/hours/month（日历 + 明细）；GET /api/hours/today 只用来对时和找到「正在计时」的工单。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const tabbar = require('../../utils/tabbar.js');
const format = require('../../utils/format.js');
const system = require('../../utils/system.js');

const WEEK_HEAD = ['一', '二', '三', '四', '五', '六', '日'];

/** 分钟 → 「3 小时 42 分」拆成 h / m 两段（大字 + 小字单位） */
function splitHm(min) {
  const m = Math.max(0, Math.floor(min || 0));
  return { h: Math.floor(m / 60), m: m % 60 };
}

function durText(min) {
  const x = splitHm(min);
  return (x.h ? x.h + ' 小时 ' : '') + x.m + ' 分';
}

/** 颜色深浅三档：不到 4 小时 / 4–6 小时 / 6 小时以上 */
function levelOf(minutes) {
  if (minutes <= 0) return '';
  if (minutes < 240) return 'l1';
  if (minutes < 360) return 'l2';
  return 'l3';
}

Page({
  data: {
    statusBarHeight: 20,
    navBarHeight: 44,
    role: '',
    loginError: '',
    isEngineer: false,

    year: 0,
    month: 0,
    monthLabel: '',
    canNext: false,
    monthLoading: true,
    monthError: '',
    totalH: 0,
    totalM: 0,
    tripDays: 0,
    orderCount: 0,
    weekHead: WEEK_HEAD,
    cells: [],
    selected: '',   // 选中的日期 yyyy-MM-dd
    detail: null,   // { title, dur, rows: [...], empty }
    running: false, // 今天是否正在现场计时
    runningOrderId: 0
  },

  onLoad() {
    const m = system.getNavMetrics();
    const n = format.now();
    this.setData({
      statusBarHeight: m.statusBarHeight,
      navBarHeight: m.navBarHeight,
      year: n.getFullYear(),
      month: n.getMonth() + 1,
      monthLabel: n.getFullYear() + ' 年 ' + (n.getMonth() + 1) + ' 月'
    });
    this.monthData = null;
  },

  onShow() {
    tabbar.setTabSelected(this, 'hours');
    return this.login();
  },

  /** ensureLogin 后加载；网络/服务端异常时展示错误态（可重试） */
  login() {
    return auth.ensureLogin().then((user) => {
      tabbar.setTabSelected(this, 'hours');
      const isEngineer = user.role === 'Engineer';
      this.setData({ role: user.role, isEngineer: isEngineer, loginError: '' });
      if (isEngineer) return this.loadAll();
      if (user.role === 'Assistant') return this.refreshAll();
    }).catch((err) => {
      if (auth.isLoadFailed(err) && !this.data.role) this.setData({ loginError: err.message || '网络异常，请重试' });
    });
  },

  /** v2.25 总经理助理：内容在 components/hours-all */
  refreshAll() {
    const c = this.selectComponent('#hours-all');
    return c && typeof c.refresh === 'function' ? Promise.resolve(c.refresh()).catch(() => {}) : Promise.resolve();
  },

  onLoginRetry() {
    this.setData({ loginError: '' });
    this.login();
  },

  onHide() { this.stopTimer(); },
  onUnload() { this.stopTimer(); },

  onPullDownRefresh() {
    if (!this.data.role) {
      this.login().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
      return;
    }
    if (this.data.role === 'Assistant') {
      this.refreshAll().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
      return;
    }
    if (!this.data.isEngineer) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadAll().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  loadAll() {
    return Promise.all([this.loadToday(), this.loadMonth()]);
  },

  /** 今天：对时 + 找到正在计时的工单（给「离场打卡」用） */
  loadToday() {
    return api.hours.today(null, { silent: true }).then((d) => {
      d = d || {};
      if (d.serverTime) format.syncServerTime(d.serverTime);
      let runningOrderId = 0;
      (d.entries || []).forEach((e) => { if (d.running && !e.leave) runningOrderId = e.orderId; });
      this.setData({ running: !!d.running, runningOrderId: runningOrderId });
    }).catch(() => {});
  },

  loadMonth() {
    const y = this.data.year;
    const m = this.data.month;
    if (!this.monthData || this.monthData.year !== y || this.monthData.month !== m) {
      this.setData({ monthLoading: true });
    }
    return api.hours.month(y, m, null, { silent: true }).then((d) => {
      if (this.data.year !== y || this.data.month !== m) return; // 已切换到别的月份
      this.monthData = d || { year: y, month: m, days: [] };
      this.setData({ monthLoading: false, monthError: '' });
      this.buildMonth();
      this.syncTimer();
    }).catch((err) => {
      if (this.data.year !== y || this.data.month !== m) return;
      this.monthData = null;
      this.setData({ monthLoading: false, monthError: (err && err.message) || '加载失败', cells: [], detail: null });
    });
  },

  /** 计时中的秒数（当天未离场且非缺卡的到场） */
  runningSecondsOf(day) {
    if (!day || !day.running) return 0;
    let sec = 0;
    (day.entries || []).forEach((e) => {
      if (!e.leaveTime && !e.missing && e.arriveTime) sec += format.secondsBetween(e.arriveTime);
    });
    return sec;
  },

  liveMinutes(day) {
    return day ? (day.minutes || 0) + Math.floor(this.runningSecondsOf(day) / 60) : 0;
  },

  buildMonth() {
    const d = this.monthData || {};
    const y = this.data.year;
    const m = this.data.month;
    const byDate = {};
    const orders = {};
    (d.days || []).forEach((day) => {
      byDate[day.date] = day;
      (day.entries || []).forEach((e) => { if (e.orderId) orders[e.orderId] = true; });
    });
    this.byDate = byDate;

    const todayStr = format.today();
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // 周一为第一列
    const prefix = y + '-' + format.pad2(m) + '-';

    // 默认选中：本月 = 今天；别的月份 = 最后一个有工时的日子
    let selected = this.data.selected;
    if (!selected || selected.indexOf(prefix) !== 0) {
      selected = '';
      if (todayStr.indexOf(prefix) === 0) selected = todayStr;
      else {
        const withData = (d.days || []).map((x) => x.date).sort();
        if (withData.length) selected = withData[withData.length - 1];
      }
    }

    const cells = [];
    for (let i = 0; i < lead; i++) cells.push({ key: 'b' + i, blank: true });
    for (let n = 1; n <= daysInMonth; n++) {
      const ds = prefix + format.pad2(n);
      const day = byDate[ds];
      const minutes = this.liveMinutes(day);
      cells.push({
        key: ds,
        day: n,
        level: levelOf(minutes),
        hours: minutes > 0 ? format.formatDuration(minutes) : '',
        future: ds > todayStr,
        dot: !!(day && day.hasSupplement),
        miss: !!(day && (day.entries || []).some((e) => e.missing))
      });
    }

    let total = (d.totalMinutes || 0) * 60;
    (d.days || []).forEach((day) => { total += this.runningSecondsOf(day); });
    const t = splitHm(total / 60);

    this.setData({
      monthLabel: y + ' 年 ' + m + ' 月',
      canNext: this.canGoNext(),
      totalH: t.h,
      totalM: t.m,
      tripDays: d.tripDays || 0,
      orderCount: Object.keys(orders).length,
      cells: cells,
      selected: selected,
      detail: this.buildDetail(selected)
    });
  },

  /** 选中那一天的明细 */
  buildDetail(ds) {
    if (!ds) return null;
    const t = format.parseTime(ds);
    const title = t ? (t.getMonth() + 1) + ' 月 ' + t.getDate() + ' 日 ' + format.weekday(ds) : ds;
    const day = this.byDate && this.byDate[ds];
    if (!day || !(day.entries || []).length) {
      return { title: title, dur: '', rows: [], empty: ds > format.today() ? '这一天还没到' : '这一天没有到场记录' };
    }
    const rows = (day.entries || []).map((e, i) => {
      let time;
      let note = '';
      let noteClass = '';
      if (e.missing) {
        time = format.formatHm(e.arriveTime) + ' – 缺卡';
        note = '没有离场卡，这一段不计工时。点进工单可以申请补卡';
        noteClass = 'red';
      } else if (!e.leaveTime) {
        time = format.formatHm(e.arriveTime) + ' – 还在现场';
      } else {
        time = format.formatHm(e.arriveTime) + ' – ' + format.formatHm(e.leaveTime);
      }
      if (e.isSupplement) {
        note = '离场时间由主管补录' + (e.supplementReason ? ' · 原因：' + e.supplementReason : '');
        noteClass = 'amber';
      }
      const live = !e.leaveTime && !e.missing && e.arriveTime;
      const min = live ? Math.floor(format.secondsBetween(e.arriveTime) / 60) : (e.minutes || 0);
      return {
        key: ds + '-' + i,
        orderId: e.orderId,
        orderNo: e.orderNo || '',
        customerName: e.customerName || '—',
        assist: e.role === 'Assistant',
        time: time,
        dur: e.missing ? '—' : durText(min),
        note: note,
        noteClass: noteClass
      };
    });
    return { title: title, dur: durText(this.liveMinutes(day)), rows: rows, empty: '' };
  },

  canGoNext() {
    const n = format.now();
    return this.data.year * 12 + this.data.month < n.getFullYear() * 12 + n.getMonth() + 1;
  },

  prevMonth() {
    let y = this.data.year;
    let m = this.data.month - 1;
    if (m < 1) { m = 12; y -= 1; }
    this.changeMonth(y, m);
  },

  nextMonth() {
    if (!this.canGoNext()) return;
    let y = this.data.year;
    let m = this.data.month + 1;
    if (m > 12) { m = 1; y += 1; }
    this.changeMonth(y, m);
  },

  changeMonth(y, m) {
    this.monthData = null;
    this.byDate = {};
    this.setData({ year: y, month: m, monthLabel: y + ' 年 ' + m + ' 月', cells: [], detail: null, selected: '', monthLoading: true, monthError: '' });
    this.setData({ canNext: this.canGoNext() });
    this.loadMonth();
  },

  /* ---------- 正在现场时每半分钟刷新一次数字 ---------- */
  syncTimer() {
    const need = !!(this.monthData && (this.monthData.days || []).some((x) => x.running));
    if (need) this.startTimer();
    else this.stopTimer();
  },

  startTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => { if (this.monthData) this.buildMonth(); }, 30000);
  },

  stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  },

  /* ---------- 交互 ---------- */
  onCell(e) {
    const ds = e.currentTarget.dataset.date;
    if (!ds || ds === this.data.selected) return;
    this.setData({ selected: ds, detail: this.buildDetail(ds) });
  },

  onEntryTap(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
  },

  goLeave() {
    const id = this.data.runningOrderId;
    wx.navigateTo({ url: '/pages/checkin/index' + (id ? '?orderId=' + id : '') });
  },

  retryMonth() { this.loadMonth(); },

  goHome() {
    wx.switchTab({ url: '/pages/home/index' });
  }
});
