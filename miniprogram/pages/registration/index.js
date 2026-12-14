/**
 * 一条注册申请（v2.25）：从审批列表点进来，或者从微信的「新的注册申请」通知点进来。
 * 待审批的：确认姓名、选岗位（= 他的权限）、选部门，底部「驳回 / 通过」。
 * 已处理的：只显示结果。
 * 接口还是 /api/registrations（列表里找这一条）；这里能分的只有四个普通岗位，管理员 / 总经理 / 助理要去电脑后台。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');

const POSITIONS = [
  { key: 'Engineer', name: '售后工程师', dept: '售后部门', can: '认领工单、打卡、写每日工作、提交完工', cannot: '指派、定价、审批注册、登录电脑后台' },
  { key: 'Sales', name: '销售', dept: '销售部门', can: '新建工单、看自己的客户和工单、报价', cannot: '看别人的客户、指派、审批注册、登录电脑后台' },
  { key: 'SalesManager', name: '销售主管', dept: '销售部门', can: '销售能做的，加上看本分公司的全部工单、审核收费', cannot: '指派、定价、审批注册、登录电脑后台' },
  { key: 'Supervisor', name: '售后主管', dept: '售后部门', can: '指派、验收闭环、定价、看统计、批暂停和协助人', cannot: '登录电脑后台（要另外开管理员权限）' }
];
const DEPARTMENTS = ['售后部门', '销售部门', '软件部门', '总经办'];

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function regNo(x) {
  const t = format.parseTime(x.submittedAt);
  return 'REG-' + (t ? pad2(t.getMonth() + 1) + pad2(t.getDate()) : '0000') + '-' + ('00' + x.id).slice(-3);
}

Page({
  data: {
    status: 'loading', // loading | ok | error | gone | denied
    errorText: '',
    reg: null,
    positions: POSITIONS,
    departments: DEPARTMENTS,
    name: '',
    position: '',
    department: '',
    picked: null, // 选中的岗位那一项（底下「通过后他能做什么」用）
    // v2.28 分公司：总部的审批人要选把他放进哪个分公司；分公司的审批人批的人固定进自己的分公司
    branches: [],     // 可选的分公司（只有总部的审批人、且有分公司时才有）
    branchId: 0,
    branchName: '',
    myBranch: '',     // 我自己的分公司名（分公司的审批人）
    pendingLeft: 0,
    busy: false,
    formError: ''
  },

  onLoad(q) {
    this.id = Number(q.id) || 0;
  },

  onShow() {
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  load() {
    const user = auth.getUser() || {};
    if (!user.canApprove) {
      this.setData({ status: 'denied' });
      return Promise.resolve();
    }
    const hq = user.branchId == null;
    this.setData({ myBranch: hq ? '' : (user.branchName || '') });
    return Promise.all([
      api.registrations.list({ silent: true }),
      hq ? api.auth.branches({ silent: true }).catch(() => []) : Promise.resolve([])
    ]).then((res) => {
      const d = res[0];
      const branches = res[1] || [];
      const items = (d && d.items) || [];
      const pending = items.filter((x) => x.status === 'Pending');
      // 没带 id（比如从通知点进来）：打开等得最久的那一条
      const x = this.id ? items.filter((i) => i.id === this.id)[0] : pending[0];
      this._pendingIds = pending.map((i) => i.id);
      if (!x) {
        this.setData({ status: 'gone' });
        return;
      }
      this.id = x.id;
      const patch = {
        status: 'ok',
        pendingLeft: pending.filter((i) => i.id !== x.id).length,
        reg: {
          id: x.id, no: regNo(x), name: x.name, phone: x.phone, pending: x.status === 'Pending',
          statusText: x.status === 'Pending' ? '待审批' : (x.status === 'Approved' ? '已通过' : '已驳回'),
          bandClass: x.status === 'Pending' ? '' : (x.status === 'Approved' ? 'is-ok' : 'is-bad'),
          submitText: format.formatDateTimeShort(x.submittedAt),
          reviewText: x.reviewedAt ? format.formatDateTimeShort(x.reviewedAt) : '',
          reviewer: x.reviewedByName || '',
          reason: x.rejectReason || '',
          wantBranch: x.branchName || ''
        },
        branches: branches
      };
      // 分公司：默认用申请人自己选的；只有一个分公司就是它
      if (!this._branchFilled && branches.length) {
        this._branchFilled = true;
        const want = branches.filter((b) => b.id === x.branchId)[0] || (branches.length === 1 ? branches[0] : null);
        if (want) { patch.branchId = want.id; patch.branchName = want.name; }
      }
      // 第一次进来才带出姓名；之后再刷新不覆盖正在改的内容
      if (!this._filled) {
        this._filled = true;
        patch.name = x.name;
      }
      this.setData(patch);
    }).catch((err) => {
      if (!this.data.reg) this.setData({ status: 'error', errorText: (err && err.message) || '加载失败' });
    });
  },

  onRetry() {
    this.setData({ status: 'loading' });
    this.load();
  },

  onName(e) {
    this.setData({ name: e.detail.value, formError: '' });
  },

  onPosition(e) {
    const key = e.currentTarget.dataset.key;
    const p = POSITIONS.filter((x) => x.key === key)[0];
    if (!p) return;
    const patch = { position: key, picked: p, formError: '' };
    // 还没选部门时，按岗位带出常用的部门
    if (!this.data.department || this._deptAuto) {
      patch.department = p.dept;
      this._deptAuto = true;
    }
    this.setData(patch);
  },

  onBranch(e) {
    const id = Number(e.currentTarget.dataset.id);
    const b = this.data.branches.filter((x) => x.id === id)[0];
    if (b) this.setData({ branchId: b.id, branchName: b.name, formError: '' });
  },

  onDepartment(e) {
    this._deptAuto = false;
    this.setData({ department: e.currentTarget.dataset.key, formError: '' });
  },

  /** 处理完这一条：还有待审批的就接着下一条，没有了就回去 */
  next(doneText) {
    wx.showToast({ title: doneText, icon: 'success' });
    const rest = (this._pendingIds || []).filter((id) => id !== this.id);
    setTimeout(() => {
      if (rest.length) {
        wx.redirectTo({ url: '/pages/registration/index?id=' + rest[0] });
      } else if (getCurrentPages().length > 1) {
        wx.navigateBack();
      } else {
        wx.switchTab({ url: '/pages/home/index' });
      }
    }, 700);
  },

  onApprove() {
    const d = this.data;
    if (d.busy || !d.reg || !d.reg.pending) return;
    const name = String(d.name || '').trim();
    if (!name) return this.setData({ formError: '请填写姓名' });
    if (name.length > 20) return this.setData({ formError: '姓名不能超过 20 个字' });
    if (!d.position) return this.setData({ formError: '请先选岗位' });
    if (!d.department) return this.setData({ formError: '请先选部门' });
    if (d.branches.length && !d.branchId) return this.setData({ formError: '请先选分公司' });
    const branchText = d.branches.length ? d.branchName : d.myBranch;
    const body = { name: name, position: d.position, department: d.department };
    if (d.branches.length) body.branchId = d.branchId;
    wx.showModal({
      title: '通过 ' + name + ' 的注册',
      content: '岗位：' + d.picked.name + '\n部门：' + d.department + (branchText ? '\n分公司：' + branchText : '') + '\n通过后他马上可以登录。',
      confirmText: '通过',
      confirmColor: '#1E7A3C',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ busy: true, formError: '' });
        api.registrations.approve(d.reg.id, body, { silent: true, loading: '提交中' })
          .then(() => this.next('已通过'))
          .catch((err) => this.setData({ busy: false, formError: (err && err.message) || '没有提交成功，请再试一次' }));
      }
    });
  },

  onReject() {
    const d = this.data;
    if (d.busy || !d.reg || !d.reg.pending) return;
    wx.showModal({
      title: '驳回 ' + d.reg.name + ' 的注册',
      editable: true,
      placeholderText: '驳回原因（必填，对方能看到）',
      confirmText: '驳回',
      confirmColor: '#C81E2B',
      success: (res) => {
        if (!res.confirm) return;
        const reason = (res.content || '').trim();
        if (!reason) return this.setData({ formError: '驳回要写一句原因，对方能看到' });
        if (reason.length > 200) return this.setData({ formError: '驳回原因不能超过 200 个字' });
        this.setData({ busy: true, formError: '' });
        api.registrations.reject(d.reg.id, reason, { silent: true, loading: '提交中' })
          .then(() => this.next('已驳回'))
          .catch((err) => this.setData({ busy: false, formError: (err && err.message) || '没有提交成功，请再试一次' }));
      }
    });
  },

  onCopyPhone() {
    if (this.data.reg) wx.setClipboardData({ data: this.data.reg.phone });
  }
});
