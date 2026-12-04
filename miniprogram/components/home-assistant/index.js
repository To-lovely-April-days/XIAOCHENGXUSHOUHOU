/**
 * 总经理助理的首页 = 注册审批（v2.25）。数据：GET /api/registrations（待审批全部 + 最近 50 条已处理的）。
 * 三个页签：待审批 / 已通过 / 已驳回；点一张卡片进 pages/registration 看详情、选岗位部门、通过或驳回。
 * 页面调用 refresh() → Promise。
 */
const api = require('../../api/index.js');
const format = require('../../utils/format.js');
const tabbar = require('../../utils/tabbar.js');

const TABS = [
  { key: 'Pending', label: '待审批' },
  { key: 'Approved', label: '已通过' },
  { key: 'Rejected', label: '已驳回' }
];

function pad2(n) { return (n < 10 ? '0' : '') + n; }

/** 申请编号：REG-月日-序号（序号就是这条申请的 id，方便口头对） */
function regNo(x) {
  const t = format.parseTime(x.submittedAt);
  return 'REG-' + (t ? pad2(t.getMonth() + 1) + pad2(t.getDate()) : '0000') + '-' + ('00' + x.id).slice(-3);
}

/** 等了多久 → { text, long }；超过 1 小时算等得久，卡片右上角变橙色 */
function waited(x) {
  const min = Math.max(0, Math.floor(format.secondsBetween(x.submittedAt) / 60));
  if (min < 30) return { text: min + ' 分钟', badge: '刚提交', long: false };
  if (min < 60) return { text: min + ' 分钟', badge: '等了 ' + min + ' 分钟', long: false };
  const h = Math.floor(min / 60);
  if (h < 24) return { text: h + ' 小时 ' + (min % 60) + ' 分', badge: '等了 ' + h + ' 小时', long: true };
  const d = Math.floor(h / 24);
  return { text: d + ' 天 ' + (h % 24) + ' 小时', badge: '等了 ' + d + ' 天', long: true };
}

function dateKey(v) {
  const t = format.parseTime(v);
  return t ? t.getFullYear() + '-' + pad2(t.getMonth() + 1) + '-' + pad2(t.getDate()) : '';
}

function toRow(x) {
  const w = waited(x);
  const pending = x.status === 'Pending';
  return {
    id: x.id,
    status: x.status,
    no: regNo(x),
    name: x.name,
    phone: format.formatPhoneSpaced ? format.formatPhoneSpaced(x.phone) : x.phone,
    submitText: format.formatDateTimeShort(x.submittedAt),
    submitKey: dateKey(x.submittedAt),
    ms: (format.parseTime(x.submittedAt) || new Date(0)).getTime(),
    badge: pending ? w.badge : '',
    long: pending && w.long,
    waitText: pending ? w.text : '',
    band: pending ? '待审批' : (x.status === 'Approved' ? '已通过' : '已驳回'),
    bandClass: pending ? '' : (x.status === 'Approved' ? 'is-ok' : 'is-bad'),
    reviewText: x.reviewedAt ? format.formatDateTimeShort(x.reviewedAt) : '',
    reviewer: x.reviewedByName || '',
    reason: x.rejectReason || ''
  };
}

Component({
  // 和别的组件一样用全局样式（az- 开头的那一套在 app.wxss 里）
  options: { addGlobalClass: true },
  properties: {
    pinTop: { type: Number, value: 0 } // 页面固定页头的高度
  },
  data: {
    status: 'loading', // loading | ok | error
    errorText: '',
    tabs: TABS.map((t) => Object.assign({ count: 0 }, t)),
    tab: 'Pending',
    newest: true,   // 提交时间：最新在前
    rows: [],
    // 筛选：提交日期
    filterOpen: false,
    from: '',
    to: '',
    draftFrom: '',
    draftTo: '',
    filtered: false
  },

  methods: {
    refresh() {
      return api.registrations.list({ silent: true }).then((d) => {
        this._all = ((d && d.items) || []).map(toRow);
        this.setData({ status: 'ok', errorText: '' });
        this.render();
      }).catch((err) => {
        if (!this._all) this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
      });
    },

    render() {
      const d = this.data;
      const all = this._all || [];
      const inRange = (r) => (!d.from || r.submitKey >= d.from) && (!d.to || r.submitKey <= d.to);
      const pool = all.filter(inRange);
      const rows = pool.filter((r) => r.status === d.tab).sort((a, b) => (d.newest ? b.ms - a.ms : a.ms - b.ms));
      this.setData({
        rows: rows,
        tabs: TABS.map((t) => Object.assign({ count: pool.filter((r) => r.status === t.key).length }, t)),
        filtered: !!(d.from || d.to)
      });
    },

    onRetry() {
      this.setData({ status: 'loading' });
      this.refresh();
    },

    onTab(e) {
      const key = e.currentTarget.dataset.key;
      if (key === this.data.tab) return;
      this.setData({ tab: key }, () => this.render());
    },

    onSort() {
      this.setData({ newest: !this.data.newest }, () => this.render());
    },

    onRow(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/registration/index?id=' + id });
    },

    /* ---------- 筛选面板（打开时收起底部菜单，不然会盖住） ---------- */
    barHidden(hidden) {
      const pages = getCurrentPages();
      tabbar.setTabBarHidden(pages[pages.length - 1], hidden);
    },
    onFilterOpen() {
      this.barHidden(true);
      this.setData({ filterOpen: true, draftFrom: this.data.from, draftTo: this.data.to });
    },
    onFilterClose() {
      this.barHidden(false);
      this.setData({ filterOpen: false });
    },
    onFrom(e) { this.setData({ draftFrom: e.detail.value }); },
    onTo(e) { this.setData({ draftTo: e.detail.value }); },
    onFilterClear() { this.setData({ draftFrom: '', draftTo: '' }); },
    onFilterOk() {
      let from = this.data.draftFrom;
      let to = this.data.draftTo;
      if (from && to && from > to) { const x = from; from = to; to = x; }
      this.barHidden(false);
      this.setData({ filterOpen: false, from: from, to: to }, () => this.render());
    },
    noop() {}
  }
});
