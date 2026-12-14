/**
 * 选一位销售的底部面板（v2.26）。
 * 用法：<sales-sheet show="{{open}}" current="{{id}}" bind:pick="onPick" bind:clear="onClear" bind:close="onClose" />
 * pick 事件带 { sales: {id, name, avatarUrl…} }；clear = 点了「不分享 / 取消分享」。
 * v2.28 分公司：销售只能找工单所在分公司的。
 *   order-id  已有工单：按这张工单的分公司列（被派到别的分公司的工程师也能选对人）
 *   branch-id 还没建出来的工单：总部的人建单时选了哪个分公司，就只列那个分公司的销售（0 = 不筛）
 */
const api = require('../../api/index.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false, observer: 'onShow' },
    current: { type: Number, value: 0 },
    orderId: { type: Number, value: 0 },
    branchId: { type: Number, value: 0 },
    title: { type: String, value: '分享给哪位销售' },
    desc: { type: String, value: '分享后，这位销售能看到这张工单的详情和进度' },
    clearable: { type: Boolean, value: true },
    clearText: { type: String, value: '不分享' }
  },
  data: { list: [], loading: false, error: '' },
  observers: {
    // 换了分公司：按新的分公司重新筛一遍
    branchId() { if (this._all) this.setData({ list: this.pickBranch(this._all) }); }
  },
  methods: {
    noop() {},
    onShow(show) {
      if (show && (!this._all || this._for !== this.data.orderId) && !this.data.loading) this.load();
    },
    pickBranch(all) {
      const b = this.data.branchId;
      return b ? all.filter((x) => x.branchId === b) : all;
    },
    load() {
      this.setData({ loading: true, error: '' });
      const orderId = this.data.orderId;
      (orderId ? api.sales.forOrder(orderId, { silent: true }) : api.sales.list({ silent: true })).then((list) => {
        this._all = list || [];
        this._for = orderId;
        this.setData({ loading: false, list: this.pickBranch(this._all) });
      }).catch((e) => {
        this.setData({ loading: false, error: (e && e.message) || '没有加载出来' });
      });
    },
    onPick(e) {
      const id = Number(e.currentTarget.dataset.id);
      const s = this.data.list.filter((x) => x.id === id)[0];
      if (s) this.triggerEvent('pick', { sales: s });
    },
    onClear() { this.triggerEvent('clear'); },
    onClose() { this.triggerEvent('close'); }
  }
});
