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
  bossCustomers: { key: 'extra-customers', mode: 'customers', text: '客户', icon: 'team', path: '/pages/extra/index' }
};

const CENTER = {
  create: { key: 'create', text: '新建', center: true, icon: 'plus', path: '/pages/order-new/index', btnBg: '#1D1D1F', labelColor: '#1D1D1F', shadow: 'rgba(0, 0, 0, 0.22)' }
};

function decorate(t) {
  if (t.center) return Object.assign({}, t, { iconSrc: icons.get(t.icon, '#FFFFFF', 2.2) });
  return Object.assign({}, t, { iconOn: icons.get(t.nav ? t.icon : t.icon + '-fill', ON), iconOff: icons.get(t.icon, OFF) });
}

function buildItems(role) {
  if (!role) return [];
  // 总经理只看不操作，所以没有中间的新建
  if (role === 'Boss') return [TABS.overview, TABS.orders, TABS.bossStats, TABS.bossCustomers, TABS.me].map(decorate);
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
    hidden: false
  },
  lifetimes: {
    attached() {
      this.refresh();
    }
  },
  pageLifetimes: {
    show() {
      this.refresh();
      this.loadUnread();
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
}, ['onTap']));
