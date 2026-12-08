/**
 * 人员管理（v2.27，销售主管）：销售团队每个人名下有多少工单、客户、待报价；点一个人去转接。
 * 读：GET /api/sales-team。只能转单，停用账号、改岗位是总经理助理和管理员的事。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');

Page({
  data: { status: 'loading', errorText: '', rows: [], sumOpen: 0 },

  onLoad() {
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  onShow() {
    // 从转接页回来：数字要变
    if (this._shown && this.data.status === 'ok') this.load();
    this._shown = true;
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  load() {
    const me = auth.getUser() || {};
    return api.salesTeam.list({ silent: true }).then((list) => {
      const rows = (list || []).map((x) => Object.assign({}, x, {
        id: x.sales.id,
        isMe: x.sales.id === me.id,
        total: (x.openOrders || 0) + (x.closedOrders || 0) + (x.customers || 0) + (x.charges || 0)
      }));
      this.setData({ status: 'ok', rows: rows, sumOpen: rows.reduce((n, r) => n + (r.openOrders || 0), 0) });
    }).catch((err) => {
      if (this.data.status !== 'ok') this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
    });
  },

  onRetry() {
    this.setData({ status: 'loading' });
    this.load();
  },

  onRow(e) {
    const id = Number(e.currentTarget.dataset.id);
    const r = this.data.rows.filter((x) => x.id === id)[0];
    if (!r || !r.total) return;
    wx.navigateTo({ url: '/pages/handover/index?id=' + id });
  }
});
