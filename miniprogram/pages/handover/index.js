/**
 * 销售转接（v2.26 总经理助理；v2.27 销售主管也能用）：把一位销售名下的工单、客户、待报价的收费交给另一位销售。
 * 助理读写 /api/assistant/staff/{id}/handover；销售主管读写 /api/sales-team/{id}/handover（只能转单，不能停用账号）。
 * 转的是「这张单归哪位销售」，建单人不变；转了没有一键撤回。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');

function ownLine(o) {
  const a = [];
  if (o.openOrders) a.push(o.openOrders + ' 张进行中');
  if (o.closedOrders) a.push(o.closedOrders + ' 张已结束');
  if (o.customers) a.push(o.customers + ' 个客户');
  if (o.charges) a.push(o.charges + ' 笔待报价');
  return a.length ? '名下 ' + a.join(' · ') : '名下还没有工单和客户';
}

function buildParts(f) {
  return [
    { key: 'openOrders', label: '进行中的工单', desc: '还没闭环的，接手的人继续跟进', count: f.openOrders || 0 },
    { key: 'closedOrders', label: '已结束的工单', desc: '已闭环、已作废的，留着查记录', count: f.closedOrders || 0 },
    { key: 'customers', label: '客户', desc: '对方已经有的同名客户不会重复转', count: f.customers || 0 },
    { key: 'charges', label: '待报价的收费', desc: '工程师提了收费、等他报价的', count: f.charges || 0 }
  ].map((p) => Object.assign(p, { on: p.count > 0 }));
}

Page({
  data: {
    status: 'loading',
    errorText: '',
    from: null,
    candidates: [],
    toId: 0,
    parts: [],
    canDisable: false,
    disable: false,
    ready: false,
    busy: false,
    formError: '',
    result: null
  },

  onLoad(q) {
    this.id = Number(q.id) || 0;
    auth.ensureLogin().then(() => {
      // 销售主管走自己的接口，而且没有「停用账号」
      this.isSales = auth.getRole() === 'Sales';
      this.mod = this.isSales ? api.salesTeam : api.assistant;
      this.load();
    }).catch(() => {});
  },

  load() {
    return this.mod.handoverInfo(this.id, { silent: true }).then((d) => {
      const f = (d && d.from) || { sales: {} };
      const me = auth.getUser() || {};
      this.setData({
        status: 'ok',
        from: Object.assign({}, f, { line: ownLine(f) }),
        candidates: ((d && d.candidates) || []).map((c) => Object.assign({}, c, { id: c.sales.id, line: ownLine(c) })),
        parts: buildParts(f),
        canDisable: !this.isSales && f.sales.id !== me.id,
        toId: 0,
        ready: false,
        formError: ''
      });
    }).catch((err) => {
      this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
    });
  },

  onRetry() {
    this.setData({ status: 'loading' });
    this.load();
  },

  sync(patch) {
    const d = Object.assign({}, this.data, patch);
    patch.ready = !!d.toId && (d.disable || d.parts.some((p) => p.on));
    patch.formError = '';
    this.setData(patch);
  },

  onTo(e) {
    this.sync({ toId: Number(e.currentTarget.dataset.id) });
  },

  onPart(e) {
    const key = e.currentTarget.dataset.key;
    this.sync({ parts: this.data.parts.map((p) => (p.key === key && p.count ? Object.assign({}, p, { on: !p.on }) : p)) });
  },

  onDisable(e) {
    this.sync({ disable: !!e.detail.value });
  },

  onCancel() {
    wx.navigateBack({ fail: () => wx.switchTab({ url: this.isSales ? '/pages/me/index' : '/pages/extra/index' }) });
  },

  onSubmit() {
    const d = this.data;
    if (d.busy) return;
    if (!d.toId) { this.setData({ formError: '请先选择转接给哪位销售' }); return; }
    if (!d.ready) { this.setData({ formError: '请至少选一项要转接的内容' }); return; }
    const to = d.candidates.filter((c) => c.id === d.toId)[0];
    const on = {};
    d.parts.forEach((p) => { on[p.key] = p.on; });
    const what = d.parts.filter((p) => p.on).map((p) => p.count + (p.key === 'customers' ? ' 个' : p.key === 'charges' ? ' 笔' : ' 张') + p.label).join('、');
    wx.showModal({
      title: '转接给 ' + to.sales.name,
      content: (what ? '把 ' + d.from.sales.name + ' 名下的 ' + what + ' 转给 ' + to.sales.name + '。' : '') +
        (d.disable ? '转完后停用 ' + d.from.sales.name + ' 的账号。' : '') + '转了之后不能一键撤回。',
      confirmText: '确认转接',
      cancelText: '再想想',
      success: (r) => {
        if (!r.confirm) return;
        this.setData({ busy: true, formError: '' });
        this.mod.handover(this.id, {
          toId: d.toId, openOrders: !!on.openOrders, closedOrders: !!on.closedOrders, customers: !!on.customers, charges: !!on.charges, disable: !this.isSales && d.disable
        }, { silent: true, loading: '转接中' }).then((res) => {
          const skipped = on.customers ? (d.from.customers || 0) - (res.customers || 0) : 0;
          this.setData({
            busy: false,
            status: 'done',
            result: Object.assign({}, res, {
              line: '原来在 ' + res.fromName + ' 名下' + (skipped > 0 ? '；有 ' + skipped + ' 个客户对方已经有了，没有重复转' : '')
            })
          });
        }).catch((err) => {
          this.setData({ busy: false, formError: (err && err.message) || '没有转接成功，请再试一次' });
        });
      }
    });
  }
});
