/**
 * 总经理助理的「人员」（v2.25）：GET /api/assistant/staff。
 * 顶上按部门切，下面搜索；每人一张卡片（岗位标签、账号在用 / 已停用、部门、加入时间、额外权限）。
 * 点卡片进 pages/staff 改岗位、部门、审批权限，停用账号。页面调用 refresh() → Promise。
 */
const api = require('../../api/index.js');
const format = require('../../utils/format.js');

function toRow(x) {
  const extra = [];
  if (x.isAdmin) extra.push('电脑后台管理员');
  if (x.canApprove) extra.push('注册审批');
  return {
    id: x.id,
    user: { id: x.id, name: x.name, avatarUrl: x.avatarUrl },
    name: x.name,
    phone: x.phone,
    position: x.position,
    positionName: x.positionName,
    department: x.department || '没填部门',
    branchName: x.branchName || '', // v2.28
    enabled: x.enabled,
    joinText: x.createdAt ? format.formatDate(x.createdAt).replace(/-/g, '/') : '—',
    extraText: extra.length ? extra.join('、') : '没有',
    editable: x.editable
  };
}

Component({
  // 和别的组件一样用全局样式（az- 开头的那一套在 app.wxss 里）
  options: { addGlobalClass: true },
  properties: {
    pinTop: { type: Number, value: 0 }
  },
  data: {
    status: 'loading',
    errorText: '',
    tabs: [{ key: '', label: '全部', count: 0 }],
    dept: '',
    keyword: '',
    rows: [],
    total: 0,
    offCount: 0
  },
  lifetimes: {
    // 页面切到这一块时组件才出现，自己先取一次
    attached() { this.refresh(); }
  },
  methods: {
    refresh() {
      return api.assistant.staff({ silent: true }).then((d) => {
        this._all = ((d && d.items) || []).map(toRow);
        this._depts = (d && d.departments) || [];
        this.setData({ status: 'ok', errorText: '' });
        this.render();
      }).catch((err) => {
        if (!this._all) this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
      });
    },

    render() {
      const all = this._all || [];
      const kw = this.data.keyword.trim();
      const hit = (r) => !kw || r.name.indexOf(kw) >= 0 || r.phone.indexOf(kw) >= 0;
      const pool = all.filter(hit);
      // 固定的四个部门，加上名单里出现的其他写法（旧数据）
      const names = this._depts.slice();
      pool.forEach((r) => { if (names.indexOf(r.department) < 0) names.push(r.department); });
      const tabs = [{ key: '', label: '全部', count: pool.length }]
        .concat(names.map((n) => ({ key: n, label: n, count: pool.filter((r) => r.department === n).length })).filter((t) => t.count > 0 || this._depts.indexOf(t.key) >= 0));
      const dept = tabs.some((t) => t.key === this.data.dept) ? this.data.dept : '';
      const rows = pool.filter((r) => !dept || r.department === dept)
        .sort((a, b) => (a.enabled === b.enabled ? 0 : (a.enabled ? -1 : 1)) || a.id - b.id);
      this.setData({ tabs: tabs, dept: dept, rows: rows, total: all.length, offCount: all.filter((r) => !r.enabled).length });
    },

    onRetry() {
      this.setData({ status: 'loading' });
      this.refresh();
    },
    onTab(e) {
      this.setData({ dept: e.currentTarget.dataset.key || '' }, () => this.render());
    },
    onSearch(e) {
      this.setData({ keyword: e.detail.value }, () => this.render());
    },
    onClear() {
      this.setData({ keyword: '' }, () => this.render());
    },
    onRow(e) {
      const id = e.currentTarget.dataset.id;
      if (id) wx.navigateTo({ url: '/pages/staff/index?id=' + id });
    }
  }
});
