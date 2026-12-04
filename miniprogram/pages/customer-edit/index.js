// pages/customer-edit 新建 / 编辑客户（v2.14）。带 ?id= 是编辑，不带是新建。
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');
const location = require('../../utils/location.js');
const system = require('../../utils/system.js');

const MAX_DEVICES = 20;
const NAMES = { name: '客户单位', contactName: '联系人', contactPhone: '联系电话', projectNo: '项目编号' };
let seq = 0;

function newDevice(d) {
  seq += 1;
  return { key: 'd' + seq, name: (d && d.name) || '', sn: (d && d.sn) || '', model: (d && d.model) || '' };
}

function hasCoords(lat, lng) {
  return typeof lat === 'number' && typeof lng === 'number' && !(lat === 0 && lng === 0);
}

function trim(v) {
  return String(v === null || v === undefined ? '' : v).trim();
}

Page({
  data: {
    id: 0,
    navHeight: 64,
    loading: false,
    loadError: '',
    nameLocked: false,
    today: '',
    locName: '',
    form: {
      name: '', contactName: '', contactPhone: '', address: '', latitude: null, longitude: null,
      note: '', projectNo: '', devices: [newDevice()], satSigned: null, satDate: ''
    },
    errKey: '',
    hint: '',
    ready: false,
    submitting: false
  },

  onLoad(q) {
    // 每次数据变化后顺手算一遍「还差什么」
    const raw = this.setData;
    this.setData = (patch, cb) => raw.call(this, patch, () => {
      const h = this.calcHint();
      if (h.hint !== this.data.hint || h.ready !== this.data.ready) raw.call(this, h);
      if (cb) cb();
    });
    const id = Number(q.id) || 0;
    this.setData({ id: id, navHeight: system.getNavMetrics().totalHeight, today: format.today(), loading: id > 0 });
    auth.ensureLogin().then(() => { if (id) this.load(); }).catch(() => {});
  },

  load() {
    this.setData({ loading: true, loadError: '' });
    api.customers.detail(this.data.id, { silent: true }).then((c) => {
      const devices = (c.devices || []).map((d) => newDevice(d));
      this.setData({
        loading: false,
        nameLocked: !!c.nameLocked,
        form: {
          name: c.name || '', contactName: c.contactName || '', contactPhone: c.contactPhone || '',
          address: c.address || '',
          latitude: hasCoords(c.latitude, c.longitude) ? c.latitude : null,
          longitude: hasCoords(c.latitude, c.longitude) ? c.longitude : null,
          note: c.note || '', projectNo: c.projectNo || '',
          devices: devices.length ? devices : [newDevice()],
          satSigned: c.satSigned === true ? true : (c.satSigned === false ? false : null),
          satDate: /^\d{4}-\d{2}-\d{2}$/.test(String(c.satDate || '')) ? c.satDate : ''
        }
      });
    }).catch((err) => {
      this.setData({ loading: false, loadError: (err && err.message) || '加载失败' });
    });
  },

  calcHint() {
    const f = this.data.form;
    const miss = Object.keys(NAMES).filter((k) => !trim(f[k])).map((k) => NAMES[k]);
    if (!miss.length) return { hint: '', ready: true };
    return { hint: '还差：' + miss.join('、'), ready: false };
  },

  onInput(e) {
    const key = e.currentTarget.dataset.key;
    const patch = {};
    patch['form.' + key] = e.detail.value;
    if (this.data.errKey === key) patch.errKey = '';
    this.setData(patch);
  },

  onChooseAddress() {
    const f = this.data.form;
    location.chooseLocation(hasCoords(f.latitude, f.longitude) ? { latitude: f.latitude, longitude: f.longitude } : null)
      .then((r) => {
        const name = r.name || '';
        const addr = r.address || '';
        const full = !name ? addr : (addr.indexOf(name) >= 0 ? addr : (addr ? addr + ' ' + name : name));
        this.setData({ 'form.address': full, 'form.latitude': r.latitude, 'form.longitude': r.longitude, locName: name });
      })
      .catch(() => {});
  },

  onClearAddress() {
    this.setData({ 'form.address': '', 'form.latitude': null, 'form.longitude': null, locName: '' });
  },

  onDeviceInput(e) {
    const ds = e.currentTarget.dataset;
    const i = Number(ds.index);
    if (!this.data.form.devices[i] || ['name', 'sn', 'model'].indexOf(ds.field) < 0) return;
    const patch = {};
    patch['form.devices[' + i + '].' + ds.field] = e.detail.value;
    this.setData(patch);
  },

  onDeviceAdd() {
    const devices = this.data.form.devices;
    if (devices.length >= MAX_DEVICES) {
      wx.showToast({ title: '设备最多 ' + MAX_DEVICES + ' 台', icon: 'none' });
      return;
    }
    this.setData({ 'form.devices': devices.concat([newDevice()]) });
  },

  /** 删除一台；只剩 1 台时 = 清空这一台 */
  onDeviceRemove(e) {
    const i = Number(e.currentTarget.dataset.index);
    const devices = this.data.form.devices.slice();
    if (!devices[i]) return;
    if (devices.length <= 1) {
      this.setData({ 'form.devices': [newDevice()] });
      return;
    }
    devices.splice(i, 1);
    this.setData({ 'form.devices': devices });
  },

  /** 选填：再点一下已选中的那个就取消 */
  onSat(e) {
    const v = String(e.currentTarget.dataset.v) === '1';
    const old = this.data.form.satSigned;
    this.setData({ 'form.satSigned': old === v ? null : v, 'form.satDate': '' });
  },

  onSatDate(e) {
    this.setData({ 'form.satDate': e.detail.value });
  },

  onSatDateClear() {
    this.setData({ 'form.satDate': '' });
  },

  validate() {
    const f = this.data.form;
    const keys = Object.keys(NAMES);
    for (let i = 0; i < keys.length; i++) {
      if (!trim(f[keys[i]])) return { key: keys[i], msg: '请填写' + NAMES[keys[i]] };
    }
    if (!/^[\d-]{7,20}$/.test(trim(f.contactPhone).replace(/\s/g, ''))) return { key: 'contactPhone', msg: '联系电话格式不正确' };
    return null;
  },

  onSubmit() {
    if (this.data.submitting) return;
    const err = this.validate();
    if (err) {
      this.setData({ errKey: err.key });
      wx.showToast({ title: err.msg, icon: 'none' });
      wx.pageScrollTo({ selector: '#f-' + err.key, offsetTop: -(this.data.navHeight + 16), duration: 250, fail: () => {} });
      return;
    }
    const f = this.data.form;
    const body = {
      name: trim(f.name), contactName: trim(f.contactName), contactPhone: trim(f.contactPhone),
      address: trim(f.address),
      latitude: hasCoords(f.latitude, f.longitude) ? f.latitude : null,
      longitude: hasCoords(f.latitude, f.longitude) ? f.longitude : null,
      note: trim(f.note), projectNo: trim(f.projectNo),
      satSigned: f.satSigned, satDate: f.satSigned === null ? '' : f.satDate,
      devices: f.devices.map((d) => ({ name: trim(d.name), sn: trim(d.sn), model: trim(d.model) }))
        .filter((d) => d.name || d.sn || d.model)
    };
    this.setData({ submitting: true, errKey: '' });
    const id = this.data.id;
    const req = id ? api.customers.update(id, body, { loading: '保存中' }) : api.customers.create(body, { loading: '保存中' });
    req.then((c) => {
      wx.showToast({ title: '已保存', icon: 'none' });
      setTimeout(() => {
        // 编辑：回到详情（详情 onShow 会刷新）；新建：直接进这位客户的详情
        if (id) wx.navigateBack();
        else wx.redirectTo({ url: '/pages/customer/index?id=' + c.id });
      }, 500);
    }).catch(() => {
      this.setData({ submitting: false });
    });
  }
});
