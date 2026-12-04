// pages/customer 客户详情（v2.14）：资料 + 设备 + 报修记录；可以带着资料去新建工单
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');
const nodesOf = require('../../utils/order-nodes.js').nodesOf;

function hasCoords(lat, lng) {
  return typeof lat === 'number' && typeof lng === 'number' && !(lat === 0 && lng === 0);
}

Page({
  data: {
    id: 0,
    loading: true,
    loadError: '',
    c: null,
    letter: '',
    chargeText: '',
    satText: '',
    hasPoint: false,
    orders: []
  },

  onLoad(q) {
    this.setData({ id: Number(q.id) || 0 });
  },

  onShow() {
    // 编辑完回来要刷新
    auth.ensureLogin().then(() => this.load()).catch(() => {});
  },

  load() {
    this.setData({ loading: true, loadError: '' });
    return api.customers.detail(this.data.id, { silent: true }).then((c) => {
      const devices = (c.devices || []).map((d) => ({
        name: d.name, sn: d.sn, model: d.model,
        title: [d.name, d.model].filter(Boolean).join(' ') || d.sn || '设备',
        sub: d.name || d.model ? d.sn : ''
      }));
      const charge = Number(c.chargeTotal) || 0;
      this.setData({
        loading: false,
        c: Object.assign({}, c, { devices: devices }),
        letter: (c.name || '客').slice(0, 1),
        chargeText: charge > 0 ? format.formatPrice(charge, false, true) : '¥0',
        satText: c.satSigned === true ? '已完成' + (c.satDate ? ' · ' + c.satDate : '')
          : (c.satSigned === false ? '未完成' + (c.satDate ? ' · 发货 ' + c.satDate : '') : ''),
        hasPoint: hasCoords(c.latitude, c.longitude),
        orders: (c.orders || []).map((o) => {
          const unpriced = o.priceSet === false || o.price === null || o.price === undefined;
          return {
            id: o.id,
            title: [o.orderNo, o.deviceText].filter(Boolean).join(' · '),
            priceText: format.formatPrice(o.price, false, o.priceSet),
            unpriced: unpriced,
            free: !unpriced && Number(o.price) === 0,
            // 标题里已经有设备了，圆点行里就不再重复
            nodes: nodesOf(Object.assign({}, o, { deviceText: '' }))
          };
        })
      });
    }).catch((err) => {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败，请稍后重试' });
    });
  },

  onCall() {
    const phone = this.data.c && this.data.c.contactPhone;
    if (phone) wx.makePhoneCall({ phoneNumber: phone, fail() {} });
  },

  onMap() {
    const c = this.data.c;
    if (!c || !this.data.hasPoint) return;
    wx.openLocation({ latitude: c.latitude, longitude: c.longitude, name: c.name, address: c.address, fail() {} });
  },

  toEdit() {
    if (this.data.c && this.data.c.readOnly) return;
    wx.navigateTo({ url: '/pages/customer-edit/index?id=' + this.data.id });
  },

  /** 带着这家的资料去新建工单（沿用「最近客户」那一套预填） */
  toNewOrder() {
    const c = this.data.c;
    if (!c || c.readOnly) return;
    getApp().globalData.prefillCustomer = {
      customerName: c.name,
      contactName: c.contactName,
      contactPhone: c.contactPhone,
      address: c.address,
      latitude: this.data.hasPoint ? c.latitude : 0,
      longitude: this.data.hasPoint ? c.longitude : 0,
      projectNo: c.projectNo,
      devices: c.devices.map((d) => ({ name: d.name, sn: d.sn, model: d.model })),
      satSigned: c.satSigned,
      satDate: c.satDate
    };
    wx.navigateTo({ url: '/pages/order-new/index?customer=1' });
  },

  toOrder(e) {
    wx.navigateTo({ url: '/pages/order-detail/index?id=' + e.currentTarget.dataset.id });
  }
});
