/**
 * 我的（原型 09，tab）。数据：GET /api/me；更换头像：chooseAvatar → 上传 Avatar → PUT /api/me/avatar。
 * v1.4：「工单提醒」一行（微信订阅消息，见 utils/subscribe.js；后端未启用时不显示）。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const avatar = require('../../utils/avatar.js');
const tabbar = require('../../utils/tabbar.js');
const format = require('../../utils/format.js');
const enums = require('../../utils/enums.js');
const system = require('../../utils/system.js');
const subscribe = require('../../utils/subscribe.js');
const config = require('../../config.js');

function appVersion() {
  try {
    const info = wx.getAccountInfoSync();
    return (info && info.miniProgram && info.miniProgram.version) || config.version;
  } catch (e) {
    return config.version;
  }
}

Page({
  data: {
    statusBarHeight: 20,
    navBarHeight: 44,
    user: null,
    roleName: '',
    isAssistant: false,
    phoneText: '',
    perms: [
      { ok: true, text: '审批注册申请，给新人定岗位和部门' },
      { ok: true, text: '看人员名单，改岗位、部门，停用账号' },
      { ok: true, text: '看所有人的工时，导出 Excel' },
      { ok: true, text: '登录电脑后台（进去后和管理员一样）' },
      { ok: false, text: '在小程序里看工单、指派、定价' },
      { ok: false, text: '在小程序里补录缺卡' }
    ],
    subline: '',
    isEngineer: false,
    loaded: false,
    loading: false,
    error: '',
    stats: [],
    statsTitle: '',
    inboxUnread: 0, // v2.6 没看过的通知条数
    uploading: false,
    subShow: false, // 「工单提醒」一行：后端启用订阅消息时才显示
    subText: '',    // 已开启 / 未开启 / 已关闭
    canApprove: false,        // v1.8 能否审批注册（管理员或有注册审批权限）
    pendingRegistrations: 0,
    version: '1.0.0'
  },

  onLoad() {
    const m = system.getNavMetrics();
    this.setData({ statusBarHeight: m.statusBarHeight, navBarHeight: m.navBarHeight, version: appVersion() });
  },

  onShow() {
    tabbar.setTabSelected(this, 'me');
    return this.login();
  },

  /** ensureLogin 后加载；网络/服务端异常时展示错误条（点击重试） */
  login() {
    return auth.ensureLogin().then((user) => {
      tabbar.setTabSelected(this, 'me');
      this.applyUser(user);
      subscribe.refresh().then(() => this.applySubscribe());
      this.loadInbox();
      return this.load();
    }).catch((err) => {
      if (auth.isLoadFailed(err) && !this.data.user) this.setData({ error: err.message || '网络异常，请重试' });
    });
  },

  onPullDownRefresh() {
    const p = this.data.user ? this.load() : this.login();
    Promise.resolve(p).then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh());
  },

  applyUser(u) {
    if (!u) return;
    const phone = u.phoneMasked || format.maskPhone(u.phone);
    this.setData({
      user: u,
      roleName: u.roleName || enums.label(enums.ROLE, u.role),
      // v2.25 总经理助理的「我的」另有一套样子
      isAssistant: u.role === 'Assistant',
      // v2.27 销售主管多一项「人员管理」
      isSalesManager: u.role === 'Sales' && u.position === 'SalesManager',
      phoneText: phone,
      subline: [u.branchName, u.department, phone].filter(Boolean).join(' · '), // v2.28 前面带上分公司
      isEngineer: u.role === 'Engineer',
      canApprove: !!u.canApprove
    });
  },

  load() {
    if (this.data.loading) return Promise.resolve();
    this.setData({ loading: true });
    return api.me.get({ silent: true }).then((data) => {
      if (data && data.user) {
        auth.setUser(data.user);
        this.applyUser(data.user);
      }
      this.applyStats(data || {});
      this.setData({ loaded: true, error: '', pendingRegistrations: Number(data && data.pendingRegistrations) || 0 });
    }).catch((err) => {
      this.setData({ error: (err && err.message) || '加载失败' });
      if (!this.data.loaded) this.applyStats({});
    }).then(() => {
      this.setData({ loading: false });
    });
  },

  /** 按角色组织「本月 / 工单」那几行（v2.6：从并排的数字格改成一行一项） */
  applyStats(d) {
    const role = (this.data.user && this.data.user.role) || '';
    const has = (v) => v !== undefined && v !== null;
    const dur = (min) => {
      const m = Math.max(0, Math.floor(min || 0));
      return (Math.floor(m / 60) ? Math.floor(m / 60) + ' 小时 ' : '') + (m % 60) + ' 分';
    };
    let stats = [];
    if (role === 'Engineer') {
      stats = [
        { key: 'hours', label: '现场工时', value: has(d.monthMinutes) ? dur(d.monthMinutes) : '—' },
        { key: 'hours', label: '出差天数', value: has(d.monthTripDays) ? d.monthTripDays + ' 天' : '—' },
        { key: 'myOrders', label: '手上工单', value: has(d.activeOrderCount) ? '进行中 ' + d.activeOrderCount + ' 张' : '—' }
      ];
    } else if (role === 'Sales') {
      stats = [{ key: 'home', label: '我提交的进行中工单', value: has(d.activeOrderCount) ? d.activeOrderCount + ' 张' : '—' }];
    } else if (role === 'Supervisor') {
      stats = [{ key: 'home', label: '待认领 / 待验收工单', value: has(d.activeOrderCount) ? d.activeOrderCount + ' 张' : '—' }];
    }
    stats.forEach((x, i) => { x.id = 's' + i; });
    this.setData({ stats: stats, statsTitle: role === 'Engineer' ? '本月' : '工单' });
  },

  onStatTap(e) {
    const key = e.currentTarget.dataset.key;
    if (key === 'hours') this.goHours();
    else if (key === 'myOrders') this.goMyOrders();
    else if (key === 'home') wx.switchTab({ url: '/pages/home/index' });
  },

  goHours() {
    wx.switchTab({ url: '/pages/hours/index' });
  },

  goMyOrders() {
    wx.navigateTo({ url: '/pages/my-orders/index' });
  },

  goPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/index' });
  },

  onChooseAvatar(e) {
    this.runAvatar(() => avatar.fromChooseAvatar(e));
  },

  onPickAvatar() {
    this.runAvatar(() => avatar.pickFromAlbumOrCamera());
  },

  runAvatar(fn) {
    if (this.data.uploading) return;
    this.setData({ uploading: true });
    fn()
      .then((user) => { if (user) this.applyUser(user); })
      .catch((err) => console.warn('[avatar] 设置失败', err))
      .then(() => this.setData({ uploading: false }));
  },

  /* ---------------- 工单提醒（v1.4） ---------------- */
  applySubscribe() {
    const show = subscribe.isEnabled();
    const text = show ? subscribe.statusText() : '';
    if (show !== this.data.subShow || text !== this.data.subText) this.setData({ subShow: show, subText: text });
  },

  /** 未开启 → 说明 + 授权弹窗；已关闭 → 引导去设置；已开启 → 提示并顺便攒一条额度 */
  onSubscribe() {
    subscribe.open().then(() => this.applySubscribe());
  },

  onVersionTap() {
    wx.showToast({ title: '当前版本 ' + this.data.version, icon: 'none' });
  },

  onRetry() {
    if (!this.data.user) {
      this.setData({ error: '' });
      this.login();
      return;
    }
    this.load();
  },

  /** v2.2 提醒设置：微信授权 + 选择要打开哪些提醒 */
  /** v2.6 没看过的通知条数（服务器没更新时接口失败：当作 0） */
  loadInbox() {
    api.me.inboxUnread({ silent: true }).then((d) => {
      const n = (d && d.unread) || 0;
      const g = getApp().globalData || {};
      g.inboxUnread = n;
      g.inboxAt = Date.now();
      if (n !== this.data.inboxUnread) this.setData({ inboxUnread: n });
      const bar = typeof this.getTabBar === 'function' && this.getTabBar();
      if (bar) bar.setData({ meDot: n > 0 });
    }).catch(() => {});
  },

  goTeam() {
    wx.navigateTo({ url: '/pages/sales-team/index' });
  },

  goInbox() {
    wx.navigateTo({ url: '/pages/inbox/index' });
  },

  goNotices() {
    wx.navigateTo({ url: '/pages/notices/index' });
  },

  goApprovals() {
    wx.navigateTo({ url: '/pages/approvals/index' });
  },

  goPassword() {
    wx.navigateTo({ url: '/pages/password/index' });
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新输入手机号和密码登录，这部手机也不再收到工单提醒。',
      confirmText: '退出',
      confirmColor: '#C81E2B',
      success: (r) => { if (r.confirm) auth.logout(); }
    });
  }
});
