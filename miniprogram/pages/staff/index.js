/**
 * 一个人的账号（v2.25，总经理助理从「人员」点进来）：改岗位、部门、注册审批权限，停用 / 启用。
 * 自己、管理员、总经理、别的助理（editable=false）只能看。
 * 读：GET /api/assistant/staff（名单里找这一个人）；存：PUT /api/assistant/staff/{id}，只传改了的。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');

Page({
  data: {
    status: 'loading', // loading | ok | error | gone
    errorText: '',
    p: null,
    positions: [],
    departments: [],
    position: '',
    department: '',
    canApprove: false,
    enabled: true,
    branches: [], // v2.28 可选的分公司
    branchId: 0,
    dirty: false,
    busy: false,
    formError: ''
  },

  onLoad(q) {
    this.id = Number(q.id) || 0;
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  load() {
    return api.assistant.staff({ silent: true }).then((d) => {
      const x = ((d && d.items) || []).filter((i) => i.id === this.id)[0];
      if (!x) {
        this.setData({ status: 'gone' });
        return;
      }
      this._orig = { position: x.position, department: x.department, canApprove: x.canApprove, enabled: x.enabled, branchId: x.branchId || 0 };
      // v2.28 分公司：启用的 + 他现在所在的（就算已停用也留着）
      const branches = (d.branches || []).slice();
      if (x.branchId && !branches.some((b) => b.id === x.branchId)) branches.push({ id: x.branchId, name: (x.branchName || '原分公司') + '（已停用）' });
      const depts = (d.departments || []).slice();
      if (x.department && depts.indexOf(x.department) < 0) depts.push(x.department); // 旧数据里的老写法
      this.setData({
        status: 'ok',
        p: {
          id: x.id, name: x.name, phone: x.phone, position: x.position, positionName: x.positionName,
          joinText: x.createdAt ? format.formatDate(x.createdAt).replace(/-/g, '/') : '—',
          isAdmin: x.isAdmin, editable: x.editable,
          user: { id: x.id, name: x.name, avatarUrl: x.avatarUrl },
          lockText: x.id === (auth.getUser() || {}).id ? '这是你自己的账号，不能在这里改。'
            : '这个账号是' + (x.isAdmin && x.position !== 'Admin' ? '带管理员权限的' + x.positionName : x.positionName) + '，要到电脑后台才能改。'
        },
        positions: d.positions || [],
        branches: branches,
        branchId: x.branchId || 0,
        departments: depts,
        position: x.position,
        department: x.department,
        canApprove: x.canApprove,
        enabled: x.enabled,
        dirty: false,
        formError: ''
      });
      this.loadOwn(x);
    }).catch((err) => {
      if (!this.data.p) this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
    });
  },

  /** v2.26 销售（或者以前是销售、名下还有东西的人）名下有多少工单、客户、待报价 */
  loadOwn(x) {
    api.assistant.handoverInfo(x.id, { silent: true }).then((d) => {
      const f = (d && d.from) || {};
      const total = (f.openOrders || 0) + (f.closedOrders || 0) + (f.customers || 0) + (f.charges || 0);
      const isSales = x.position === 'Sales' || x.position === 'SalesManager';
      this.setData({
        own: isSales || total ? {
          openOrders: f.openOrders || 0, closedOrders: f.closedOrders || 0, customers: f.customers || 0, charges: f.charges || 0, total: total
        } : null
      });
    }).catch(() => {});
  },

  toHandover() {
    wx.navigateTo({ url: '/pages/handover/index?id=' + this.id });
  },

  onShow() {
    // 从转接页回来：数字要变
    if (this.data.p && this._shown) this.load();
    this._shown = true;
  },

  onRetry() {
    this.setData({ status: 'loading' });
    this.load();
  },

  touch(patch) {
    const d = Object.assign({}, this.data, patch);
    const o = this._orig || {};
    patch.dirty = d.position !== o.position || d.department !== o.department || d.canApprove !== o.canApprove || d.enabled !== o.enabled
      || d.branchId !== o.branchId;
    patch.formError = '';
    this.setData(patch);
  },

  onPosition(e) {
    if (this.data.p.editable) this.touch({ position: e.currentTarget.dataset.key });
  },
  onDepartment(e) {
    if (this.data.p.editable) this.touch({ department: e.currentTarget.dataset.key });
  },
  onBranch(e) {
    if (this.data.p.editable) this.touch({ branchId: Number(e.currentTarget.dataset.id) });
  },
  onCanApprove(e) {
    this.touch({ canApprove: !!e.detail.value });
  },
  onEnabled(e) {
    this.touch({ enabled: !!e.detail.value });
  },

  onCancel() {
    wx.navigateBack();
  },

  onSave() {
    const d = this.data;
    const o = this._orig || {};
    if (d.busy || !d.dirty || !d.p || !d.p.editable) return;
    const body = {};
    const changes = [];
    if (d.position !== o.position) {
      body.position = d.position;
      changes.push('岗位改成「' + ((d.positions.filter((x) => x.key === d.position)[0] || {}).name || d.position) + '」');
    }
    if (d.department !== o.department) { body.department = d.department; changes.push('部门改成「' + d.department + '」'); }
    if (d.branchId !== o.branchId) {
      body.branchId = d.branchId;
      changes.push('调到「' + ((d.branches.filter((x) => x.id === d.branchId)[0] || {}).name || '') + '」（以后只看这个分公司的工单；以前建的单、名下的客户留在原分公司）');
    }
    if (d.canApprove !== o.canApprove) { body.canApprove = d.canApprove; changes.push(d.canApprove ? '开通注册审批权限' : '收回注册审批权限'); }
    if (d.enabled !== o.enabled) { body.enabled = d.enabled; changes.push(d.enabled ? '重新启用账号' : '停用账号（他会马上登录不了）'); }
    const relogin = body.position !== undefined || body.enabled === false;
    wx.showModal({
      title: '保存对 ' + d.p.name + ' 的修改',
      content: changes.join('\n') + (relogin && body.enabled !== false ? '\n岗位变了，他需要重新登录一次。' : ''),
      confirmText: '保存',
      confirmColor: '#2F6BEB',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ busy: true, formError: '' });
        api.assistant.updateStaff(d.p.id, body, { silent: true, loading: '保存中' }).then(() => {
          wx.showToast({ title: '已保存', icon: 'success' });
          setTimeout(() => wx.navigateBack(), 600);
        }).catch((err) => {
          this.setData({ busy: false, formError: (err && err.message) || '没有保存成功，请再试一次' });
        });
      }
    });
  }
});
