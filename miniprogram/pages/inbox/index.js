/**
 * 通知（v2.6，从「我的 → 通知」进来）。GET /api/me/inbox：最近 50 条站内提醒；打开页面后全部标成已读。
 * 每条 = 一次工单动作给我的提醒（指派、转交、申请结果、待验收……），点了进对应的工单。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');
const system = require('../../utils/system.js');

/** 按标题挑图标（标题是服务器写死的那几种） */
function iconOf(title) {
  const t = title || '';
  if (t.indexOf('收费') >= 0 || t.indexOf('报价') >= 0) return 'money';
  if (t.indexOf('转交') >= 0) return 'transfer';
  if (t.indexOf('指派') >= 0 || t.indexOf('协助人') >= 0) return 'user-add';
  if (t.indexOf('暂停') >= 0) return 'pause';
  if (t.indexOf('升级') >= 0) return 'upgrade';
  if (t.indexOf('验收') >= 0 || t.indexOf('闭环') >= 0) return 'check';
  return 'bell';
}

/** v2.23 图标方块的底色和图标颜色：要处理的偏黄，收费偏绿，其余蓝色 */
function toneOf(icon) {
  if (icon === 'pause' || icon === 'user-add' || icon === 'upgrade' || icon === 'transfer') return { bg: '#FDF0DC', fg: '#9A5B00' };
  if (icon === 'money') return { bg: '#EAF6EE', fg: '#27774A' };
  return { bg: '#EEF1FE', fg: '#3D56C4' };
}

function toRow(x) {
  const tone = toneOf(iconOf(x.title));
  return {
    bg: tone.bg,
    fg: tone.fg,
    id: x.id,
    orderId: x.orderId,
    icon: iconOf(x.title),
    title: x.title,
    sub: [x.customer, x.orderNo].filter(Boolean).join(' · '),
    content: x.content,
    time: format.timeAgo(x.createdAt),
    unread: !x.read
  };
}

Page({
  data: { ready: false, error: '', rows: [], unreadCount: 0, navHeight: 64 },

  onLoad() {
    this.setData({ navHeight: system.getNavMetrics().totalHeight }); // v2.20 表头固定在页头下面
  },

  onShow() {
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  load() {
    return api.me.inbox({ silent: true }).then((d) => {
      const items = (d && d.items) || [];
      const rows = items.map(toRow);
      this.setData({ ready: true, error: '', rows: rows, unreadCount: rows.filter((r) => r.unread).length });
      // 看过了：全部标成已读（这次进来还能看到哪些是新的，下次进来蓝点就没了）
      if (d && d.unread > 0) api.me.inboxRead({ silent: true }).catch(() => {});
      const g = getApp().globalData || {};
      g.inboxUnread = 0;
      g.inboxAt = Date.now();
    }).catch((err) => {
      this.setData({ ready: true, error: (err && err.message) || '加载失败' });
    });
  },

  retry() {
    this.setData({ ready: false, error: '' });
    this.load();
  },

  onRow(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/order-detail/index?id=' + id });
  },

  toSettings() {
    wx.navigateTo({ url: '/pages/notices/index' });
  }
});
