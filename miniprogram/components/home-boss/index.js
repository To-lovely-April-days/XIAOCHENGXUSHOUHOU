/**
 * 总经理总览（v2.18）。数据：GET /api/home/boss。只看不操作：这里没有任何会改数据的按钮。
 * 页面调用 refresh() → Promise；事件 meta：{ user }。
 */
const tabbar = require('../../utils/tabbar.js');
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const nodeTime = require('../../utils/order-nodes.js').nodeTime;

function greetingOf(d) {
  const h = d.getHours();
  if (h < 5) return '夜深了';
  if (h < 9) return '早上好';
  if (h < 11) return '上午好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

/** 28400 → '¥28,400' */
function money(n) {
  const v = Math.round(Number(n) || 0);
  return '¥' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 135 → '2 小时 15 分' */
function durText(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return (h ? h + ' 小时 ' : '') + m + ' 分';
}

/** 一位工程师今天的到场 / 离场 */
function buildRow(row, now, idx) {
  const segs = (row.segments || []).map((s) => {
    const a = format.parseTime(s.start);
    if (!a) return null;
    const b = s.end ? format.parseTime(s.end) : now;
    return {
      orderId: s.orderId,
      customerName: s.customerName || '',
      startHm: format.formatHm(a),
      endHm: s.end ? format.formatHm(s.end) : '',
      minutes: Math.max(0, Math.round(((b || now) - a) / 60000)),
      open: !s.end
    };
  }).filter(Boolean);
  const onSite = segs.some((s) => s.open);
  return {
    key: (row.engineer && row.engineer.id) || 'r' + idx,
    engineer: row.engineer,
    name: (row.engineer && row.engineer.name) || '',
    segs: segs,
    onSite: onSite,
    stateText: onSite ? '在现场' : (segs.length ? '已离场' : '没到场'),
    empty: segs.length ? '' : (row.note || '今天没有到场记录')
  };
}

Component({
  options: { addGlobalClass: true },

  // v2.20 列表上面的部分固定在页头下面：pinTop = 页头的高度（px）
  properties: { pinTop: { type: Number, value: 0 } },

  data: {
    status: 'loading',
    errorText: '',
    greeting: '',
    dateText: '',
    openCount: 0,
    urgentCount: 0,
    onSiteCount: 0,
    monthCreated: 0,
    chargeText: '¥0',
    daily: [],
    attention: [],
    rows: [],
    person: null
  },

  observers: {
    // 点头像弹出的面板打开时收起底部菜单，不然会盖住面板下半截
    person(p) {
      const pages = getCurrentPages();
      tabbar.setTabBarHidden(pages[pages.length - 1], !!p);
    }
  },
  methods: {
    refresh() {
      const first = this.data.status !== 'ok';
      if (first) this.setData({ status: 'loading', errorText: '' });
      return api.home.boss({ silent: true }).then((d) => {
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
      const daily = d.daily || [];
      const max = Math.max.apply(null, daily.concat([1]));
      this.setData({
        status: 'ok',
        greeting: greetingOf(now) + '，' + ((d.user && d.user.name) || ''),
        dateText: format.formatMonthDay(now) + ' ' + format.weekday(now),
        openCount: d.openCount || 0,
        urgentCount: d.urgentCount || 0,
        onSiteCount: d.onSiteCount || 0,
        monthCreated: d.monthCreated || 0,
        chargeText: money(d.monthCharge),
        daily: daily.map((n, i) => ({ i: i, h: Math.max(8, Math.round(n / max * 100)), cur: i === daily.length - 1 })),
        attention: (d.attention || []).map((a, i) => ({
          key: a.orderId + '-' + i,
          orderId: a.orderId,
          customerName: a.customerName,
          urgent: !!a.urgent,
          line: a.line || '',
          text: a.text || '',
          timeText: nodeTime(a.time),
          dot: a.dot === 'r' ? 'r' : 'a'
        })),
        rows: (d.timeline || []).map((r, i) => buildRow(r, now, i))
      });
      this.triggerEvent('meta', { user: d.user || null });
    },

    onRetry() { this.refresh(); },

    noop() {},

    toDetail(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
    },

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
    }
  }
});
