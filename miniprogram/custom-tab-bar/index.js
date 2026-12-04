/**
 * 自定义 tabBar，按 globalData.user.role 显示：
 *   Engineer：首页 / 工单 / 打卡(v2.6 起和其他项一样是普通图标，navigateTo 打卡页) / 工时 / 我的
 *   Sales：首页 / 工单 / 新建(中间黑色加号，navigateTo 新建工单) / 客户 / 我的
 *   Supervisor：首页 / 工单 / 新建 / 统计 / 我的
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
  hours: { key: 'hours', text: '工时', icon: 'clock', path: '/pages/hours/index' },
  me: { key: 'me', text: '我的', icon: 'user', path: '/pages/me/index' },
  // v2.14 第四个位置：销售是「客户」，主管是「统计」，共用 pages/extra 这一个页面
  customers: { key: 'extra', text: '客户', icon: 'team', path: '/pages/extra/index' },
  stats: { key: 'extra', text: '统计', icon: 'chart', path: '/pages/extra/index' }
};

const CENTER = {
  checkin: { key: 'checkin', text: '打卡', nav: true, icon: 'camera', path: '/pages/checkin/index' },
  create: { key: 'create', text: '新建', center: true, icon: 'plus', path: '/pages/order-new/index', btnBg: '#1D1D1F', labelColor: '#1D1D1F', shadow: 'rgba(0, 0, 0, 0.22)' }
};

function decorate(t) {
  if (t.center) return Object.assign({}, t, { iconSrc: icons.get(t.icon, '#FFFFFF', 2.2) });
  return Object.assign({}, t, { iconOn: icons.get(t.nav ? t.icon : t.icon + '-fill', ON), iconOff: icons.get(t.icon, OFF) });
}

function buildItems(role) {
  if (!role) return [];
  const list = role === 'Engineer'
    ? [TABS.home, TABS.orders, CENTER.checkin, TABS.hours, TABS.me]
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
      wx.switchTab({ url: item.path });
    }
  }
  // v1.4：切换 tab / 点中间按钮时顺带静默攒一条订阅消息额度（utils/subscribe.js topUp）
}, ['onTap']));
