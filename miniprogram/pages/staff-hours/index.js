/**
 * 一个工程师一个月每天的工时（v2.25，总经理助理从「工时」点进来）。只看不改。
 * GET /api/assistant/hours/month?engineerId=&year=&month=
 * 顶上：大数字 + 这个月每天一根小柱子（缺卡那天是红的）+ 一行四个数；下面按天倒着列。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');

const BAR_MAX = 80; // 最高那根柱子的高度（rpx）

function hoursNum(min) {
  return (Math.round((min || 0) / 6) / 10).toFixed(1);
}

Page({
  data: {
    status: 'loading',
    errorText: '',
    name: '',
    year: 0,
    month: 0,
    total: '0.0',
    bars: [],
    sum: { trip: 0, orders: 0, supplement: 0, missing: 0 },
    days: []
  },

  onLoad(q) {
    const n = format.now();
    this.id = Number(q.id) || 0;
    this.setData({
      name: q.name ? decodeURIComponent(q.name) : '',
      year: Number(q.y) || n.getFullYear(),
      month: Number(q.m) || n.getMonth() + 1
    });
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  load() {
    const y = this.data.year;
    const m = this.data.month;
    return api.assistant.hoursMonth(this.id, y, m, { silent: true }).then((d) => {
      const src = (d && d.days) || [];
      const byDay = {};
      src.forEach((x) => {
        const t = format.parseTime(x.date);
        if (t) byDay[t.getDate()] = x;
      });
      const max = Math.max.apply(null, src.map((x) => x.minutes || 0).concat([60]));
      const dim = new Date(y, m, 0).getDate();
      const bars = [];
      for (let i = 1; i <= dim; i++) {
        const x = byDay[i];
        const miss = !!x && (x.entries || []).some((e) => e.missing);
        const min = x ? x.minutes || 0 : 0;
        bars.push({
          d: i,
          // 没到场：一个小点；缺卡没工时：一根矮的红柱
          h: min > 0 ? Math.max(8, Math.round(min / max * BAR_MAX)) : (miss ? 24 : 6),
          cls: miss ? 'is-miss' : (min <= 0 ? 'is-none' : (min >= 8 * 60 ? 'is-full' : ''))
        });
      }

      const entries = src.reduce((a, x) => a.concat(x.entries || []), []);
      const orderIds = {};
      entries.forEach((e) => { orderIds[e.orderId] = true; });

      const days = src.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => {
        const t = format.parseTime(x.date);
        const list = (x.entries || []).map((e, i) => {
          const leave = e.leaveTime ? format.formatHm(e.leaveTime) + ' 离场' : '';
          return {
            key: x.date + '-' + i,
            customer: e.customerName || '',
            arrive: format.formatHm(e.arriveTime) + ' 到场',
            leave: leave,
            missing: !!e.missing,
            running: !e.leaveTime && !e.missing,
            supplement: !!e.isSupplement,
            reason: e.supplementReason || '',
            hours: e.missing ? '—' : (e.leaveTime ? hoursNum(e.minutes) + 'h' : '计时中')
          };
        });
        return {
          date: x.date,
          dd: t ? (t.getDate() < 10 ? '0' : '') + t.getDate() : '',
          week: t ? format.weekday(t) : '',
          entries: list
        };
      });

      this.setData({
        status: 'ok', errorText: '',
        total: hoursNum((d && d.totalMinutes) || 0),
        bars: bars,
        sum: {
          trip: (d && d.tripDays) || 0,
          orders: Object.keys(orderIds).length,
          supplement: entries.filter((e) => e.isSupplement).length,
          missing: entries.filter((e) => e.missing).length
        },
        days: days
      });
    }).catch((err) => {
      this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
    });
  },

  onRetry() {
    this.setData({ status: 'loading' });
    this.load();
  }
});
