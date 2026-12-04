/**
 * 自定义 tabBar，按 globalData.user.role 显示：
 *   Engineer：首页 / 大厅 / 新建 / 工时 / 我的（v2.22 起中间和销售、主管一样是新建；打卡从首页状态卡和工单里进）
 *   Sales：首页 / 工单 / 新建(中间黑色加号，navigateTo 新建工单) / 客户 / 我的
 *   Supervisor：首页 / 工单 / 新建 / 统计 / 我的
 *   Boss（总经理，v2.18）：总览 / 工单 / 统计 / 客户 / 我的（只看不操作，没有新建）
 * 选中项由页面 onShow 调 utils/tabbar.js 的 setTabSelected(this, key) 设置。
 */
const icons = require('../utils/icons.js');
const subscribe = require('../utils/subscribe.js');
const api = require('../api/index.js');
const alerts = require('../utils/alerts.js');
const system = require('../utils/system.js');

const ON = '#5B77F0'; // v2.6：选中统一成蓝色
const OFF = '#8A8A8E';

const TABS = {
  home: { key: 'home', text: '首页', icon: 'home', path: '/pages/home/index' },
  orders: { key: 'orders', text: '工单', icon: 'orders', path: '/pages/orders/index' },
  // 工程师的第二个位置进去是工单大厅，字就写「大厅」
  hall: { key: 'orders', text: '大厅', icon: 'orders', path: '/pages/orders/index' },
  hours: { key: 'hours', text: '工时', icon: 'clock', path: '/pages/hours/index' },
  me: { key: 'me', text: '我的', icon: 'user', path: '/pages/me/index' },
  // v2.14 第四个位置：销售是「客户」，主管是「统计」，共用 pages/extra 这一个页面
  customers: { key: 'extra', text: '客户', icon: 'team', path: '/pages/extra/index' },
  stats: { key: 'extra', text: '统计', icon: 'chart', path: '/pages/extra/index' },
  // v2.18 总经理：首页叫「总览」；「统计」「客户」都在 pages/extra 里，用 mode 区分
  overview: { key: 'home', text: '总览', icon: 'home', path: '/pages/home/index' },
  bossStats: { key: 'extra-stats', mode: 'stats', text: '统计', icon: 'chart', path: '/pages/extra/index' },
  bossCustomers: { key: 'extra-customers', mode: 'customers', text: '客户', icon: 'team', path: '/pages/extra/index' },
  // v2.25 总经理助理：审批（首页）/ 人员（pages/extra）/ 工时 / 我的
  approve: { key: 'home', text: '审批', icon: 'user-add', nav2: true, path: '/pages/home/index' },
  people: { key: 'extra', text: '人员', icon: 'team', path: '/pages/extra/index' }
};

const CENTER = {
  create: { key: 'create', text: '新建', center: true, icon: 'plus', path: '/pages/order-new/index', btnBg: '#1D1D1F', labelColor: '#1D1D1F', shadow: 'rgba(0, 0, 0, 0.22)' }
};

function decorate(t) {
  if (t.center) return Object.assign({}, t, { iconSrc: icons.get(t.icon, '#FFFFFF', 2.2) });
  // 没有实心版本的图标（user-add）选中时用同一个图标换成蓝色
  return Object.assign({}, t, { iconOn: icons.get(t.nav || t.nav2 ? t.icon : t.icon + '-fill', ON), iconOff: icons.get(t.icon, OFF) });
}

/** 通知卡片显示用：底下那行字、那条线有多长 */
function toastView(t) {
  const auto = !t.sticky && t.left > 0;
  let foot = t.foot || '';
  if (t.kind === 'request') foot = t.busy ? '提交中…' : '等你审批，不会自动关闭';
  else if (auto) foot = t.left + ' 秒后自动收起，点一下留住';
  else if (t.held) foot = '已留住，点右上角的叉关闭';
  return {
    key: t.key, kind: t.kind, title: t.title, body: t.body, who: t.who, customer: t.customer, time: t.time || '',
    open: !!t.open, busy: !!t.busy, color: t.color, iconSrc: t.iconSrc, canView: !!t.orderId,
    viewText: '去看看',
    foot: foot, auto: auto,
    barWidth: auto ? Math.round(t.left / t.total * 100) + '%' : '100%'
  };
}

function buildItems(role) {
  if (!role) return [];
  // 总经理只看不操作，所以没有中间的新建
  if (role === 'Boss') return [TABS.overview, TABS.orders, TABS.bossStats, TABS.bossCustomers, TABS.me].map(decorate);
  // 总经理助理不碰工单：只有四个
  if (role === 'Assistant') return [TABS.approve, TABS.people, TABS.hours, TABS.me].map(decorate);
  const list = role === 'Engineer'
    ? [TABS.home, TABS.hall, CENTER.create, TABS.hours, TABS.me]
    : [TABS.home, TABS.orders, CENTER.create, role === 'Supervisor' ? TABS.stats : TABS.customers, TABS.me];
  return list.map(decorate);
}

Component(subscribe.bindTaps({
  data: {
    role: '',
    items: [],
    selected: '',
    meDot: false, // v2.6 有没看过的通知时，「我的」图标右上角有红点
    hidden: false,
    // v2.23 顶部通知卡片（数据在 utils/alerts.js）
    toasts: [],
    toastMore: 0,
    toastTop: 70,
    upSrc: icons.get('up', '#6E6E73'),
    downSrc: icons.get('down', '#6E6E73'),
    closeSrc: icons.get('close', '#6E6E73'),
    userSrc: icons.get('user', '#8A8A8E'),
    clockSrc: icons.get('clock', '#8A8A8E'),
    ordersSrc: icons.get('orders', '#8A8A8E')
  },
  lifetimes: {
    attached() {
      this.refresh();
      // 卡片放在页头下面（再往上会被微信右上角的胶囊按钮挡住）
      this.setData({ toastTop: system.getNavMetrics().totalHeight + 6 });
      this._unsub = alerts.subscribe((list, more) => {
        this.setData({ toasts: list.map(toastView), toastMore: more });
      });
    },
    detached() {
      if (this._unsub) this._unsub();
    }
  },
  pageLifetimes: {
    show() {
      this.refresh();
      this.loadUnread();
      alerts.start();
    }
  },
  methods: {
    /** 根据当前角色重建 tab 项（角色未变化时不 setData） */
    refresh() {
      const app = getApp();
      const user = app && app.globalData && app.globalData.user;
      const role = (user && user.role) || '';
      if (role === this.data.role && this.data.items.length) return;
      this.setData({ role: role, items: buildItems(role) });
      // 登录完成 / 换了账号：马上看一遍有没有等他处理的事
      if (role) alerts.refresh();
    },

    /**
     * 没看过的通知条数（结果记在 globalData.inboxUnread，20 秒内不重复问服务器）。
     * 服务器还没更新到带通知的版本时接口会失败：不提示，只是不显示红点。
     */
    loadUnread() {
      const app = getApp();
      const g = (app && app.globalData) || {};
      if (!g.user) return;
      const apply = () => {
        const dot = (g.inboxUnread || 0) > 0;
        if (dot !== this.data.meDot) this.setData({ meDot: dot });
      };
      apply();
      const now = Date.now();
      if (g.inboxAt && now - g.inboxAt < 20000) return;
      g.inboxAt = now;
      api.me.inboxUnread({ silent: true }).then((d) => {
        g.inboxUnread = (d && d.unread) || 0;
        apply();
      }).catch(() => {});
    },

    /* ---------- v2.23 顶部通知卡片 ---------- */
    onToastToggle(e) { alerts.toggle(e.currentTarget.dataset.key); },
    onToastClose(e) { alerts.close(e.currentTarget.dataset.key); },
    onToastHold(e) { alerts.hold(e.currentTarget.dataset.key); },

    /** 看工单 / 去看看：进这张工单；普通通知点了就算看过，卡片收掉 */
    onToastView(e) {
      const t = alerts.find(e.currentTarget.dataset.key);
      if (!t || !t.orderId) return;
      if (t.kind !== 'request') alerts.close(t.key);
      wx.navigateTo({ url: '/pages/order-detail/index?id=' + t.orderId });
    },

    toInbox() {
      wx.navigateTo({ url: '/pages/inbox/index' });
    },

    onToastApprove(e) {
      const t = alerts.find(e.currentTarget.dataset.key);
      if (!t || t.busy) return;
      wx.showModal({
        title: '同意' + t.title,
        content: [t.customer, t.who, t.body].filter(Boolean).join('\n'),
        confirmText: '同意',
        confirmColor: '#5B77F0',
        success: (res) => {
          if (!res.confirm) return;
          this.answerRequest(t, api.orders.approveRequest(t.orderId, t.requestId, { silent: true, loading: '提交中' }), '已同意' + t.title);
        }
      });
    },

    onToastReject(e) {
      const t = alerts.find(e.currentTarget.dataset.key);
      if (!t || t.busy) return;
      wx.showModal({
        title: '驳回' + t.title,
        editable: true,
        placeholderText: '回复（选填），如：备件明天到，先别停',
        confirmText: '驳回',
        confirmColor: '#C81E2B',
        success: (res) => {
          if (!res.confirm) return;
          const reply = (res.content || '').trim();
          if (reply.length > 200) {
            wx.showToast({ title: '回复不能超过 200 个字', icon: 'none' });
            return;
          }
          this.answerRequest(t, api.orders.rejectRequest(t.orderId, t.requestId, reply, { silent: true, loading: '提交中' }), '已驳回' + t.title);
        }
      });
    },

    /** 提交同意 / 驳回：成功换成绿色结果卡片并刷新当前页面，失败给红色卡片（原来那张留着，可以再点） */
    answerRequest(t, promise, okTitle) {
      alerts.setBusy(t.key, true);
      promise.then(() => {
        alerts.remove(t.key);
        alerts.result(true, okTitle, [t.customer, t.who].filter(Boolean).join(' · '));
        const pages = getCurrentPages();
        const cur = pages[pages.length - 1];
        if (cur && typeof cur.onShow === 'function') {
          try { cur.onShow(); } catch (err) { /* ignore */ }
        }
      }).catch((err) => {
        alerts.setBusy(t.key, false);
        alerts.result(false, '没有提交成功', (err && err.message) || '请检查网络后再试一次');
      });
    },

    onTap(e) {
      const item = this.data.items[e.currentTarget.dataset.index];
      if (!item) return;
      if (item.center || item.nav) {
        wx.navigateTo({ url: item.path });
        return;
      }
      if (item.key === this.data.selected) return;
      if (item.mode) {
        // 总经理的「统计」「客户」是同一个页面：已经在这个页面上就直接切内容，不用跳转
        const app = getApp();
        if (app && app.globalData) app.globalData.extraMode = item.mode;
        const pages = getCurrentPages();
        const cur = pages[pages.length - 1];
        if (cur && cur.route === 'pages/extra/index' && typeof cur.setMode === 'function') {
          cur.setMode(item.mode);
          return;
        }
      }
      wx.switchTab({ url: item.path });
    }
  }
  // v1.4：切换 tab / 点中间按钮时顺带静默攒一条订阅消息额度（utils/subscribe.js topUp）
}, ['onTap', 'onToastApprove', 'onToastReject', 'onToastView']));
