/**
 * 选一位销售的底部面板（v2.26）。
 * 用法：<sales-sheet show="{{open}}" current="{{id}}" bind:pick="onPick" bind:clear="onClear" bind:close="onClose" />
 * pick 事件带 { sales: {id, name, avatarUrl…} }；clear = 点了「不分享 / 取消分享」。
 */
const api = require('../../api/index.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false, observer: 'onShow' },
    current: { type: Number, value: 0 },
    title: { type: String, value: '分享给哪位销售' },
    desc: { type: String, value: '分享后，这位销售能看到这张工单的详情和进度' },
    clearable: { type: Boolean, value: true },
    clearText: { type: String, value: '不分享' }
  },
  data: { list: [], loading: false, error: '' },
  methods: {
    noop() {},
    onShow(show) {
      if (show && !this.data.list.length && !this.data.loading) this.load();
    },
    load() {
      this.setData({ loading: true, error: '' });
      api.sales.list({ silent: true }).then((list) => {
        this.setData({ loading: false, list: list || [] });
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
