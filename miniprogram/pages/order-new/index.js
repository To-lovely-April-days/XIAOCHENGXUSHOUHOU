/**
 * 新建工单（原型 15）。字段与 API.md POST /api/orders 一一对应。
 * v1.2：「现场照片 / 视频」改为「附件（照片 / 视频 / 文件）」，最多 50 个，提交用 attachments（见 utils/attachments.js）。
 * v1.3（docs/CHANGES-v1.3.md §9.5）：
 *   - 「设备资料」：*项目编号 → 设备（可多台，选填）→ *是否已完成 SAT → 时间（选填，标签随 SAT 变化）
 *   - 附件按三类分小节上传；页面数据仍是一个 media 数组，渲染用 mediaGroups（JS 里按类别分好，条目带 media 下标 index）
 * 预填：getApp().globalData.prefillCustomer（销售首页「最近客户」chip 设置，结构同 /api/orders/recent-customers 的一项），读取后清空。
 */
const api = require('../../api/index.js');
const auth = require('../../utils/auth.js');
const format = require('../../utils/format.js');
const enums = require('../../utils/enums.js');
const location = require('../../utils/location.js');
const system = require('../../utils/system.js');
const attachments = require('../../utils/attachments.js');

const MAX_MEDIA = attachments.MAX_COUNT;
const MAX_DEVICES = 20;
const PERIODS = ['上午', '下午', '晚上'];
/** 附件类别的展示顺序：Sat → RepairForm → Other */
// v2.1：两张维修登记表只能在对应流程里上传，建单时的类别里不出现
// v2.4：维修工单 = SAT 验收单 + 其他；安装调试工单 = 送货单 + 其他（验收报告在工单详情 / 完工页里传）
const REPAIR_TYPES = ['Sat', 'Other'];
const INSTALL_TYPES = ['DeliveryNote', 'Other'];
let TYPE_ORDER = REPAIR_TYPES;
/** 安装调试工单不填的几项（故障信息） */
const FAULT_KEYS = ['faultTime', 'symptom', 'customerTried', 'siteEnvironment'];
const SAT_LABEL_ANY = 'SAT 完成时间 / 发货时间';

/** 校验顺序 = 页面从上到下的顺序 */
const REQUIRED = [
  { key: 'customerName', msg: '请填写客户单位' },
  { key: 'contactName', msg: '请填写联系人' },
  { key: 'contactPhone', msg: '请填写联系电话' },
  { key: 'address', msg: '请在地图上选择客户地址' },
  { key: 'projectNo', msg: '请填写项目编号' },
  { key: 'satSigned', msg: '请选择是否已完成 SAT' },
  { key: 'faultTime', msg: '请选择故障发生时间' },
  { key: 'symptom', msg: '请填写故障现象 / 报错' },
  { key: 'customerTried', msg: '请填写客户已尝试的操作' },
  { key: 'siteEnvironment', msg: '请填写现场环境条件' }
];

/** 底部「还差：…」里用的名字 */
const FIELD_NAMES = {
  customerName: '客户单位', contactName: '联系人', contactPhone: '联系电话', address: '客户地址',
  projectNo: '项目编号', satSigned: '是否已完成 SAT', faultTime: '发生时间', symptom: '故障现象',
  customerTried: '客户已尝试的操作', siteEnvironment: '现场环境条件'
};

function indexOf(options, value) {
  const i = options.findIndex((o) => o.value === value);
  return i < 0 ? 0 : i;
}

function trim(v) {
  return String(v === undefined || v === null ? '' : v).trim();
}

function hasCoords(lat, lng) {
  return lat !== null && lat !== undefined && lng !== null && lng !== undefined && !(Number(lat) === 0 && Number(lng) === 0);
}

let deviceSeq = 0;
/** 一台设备的表单行；key 仅用于 wx:key */
function newDevice(d) {
  deviceSeq += 1;
  return {
    key: 'd' + deviceSeq,
    name: (d && d.name) || '',
    sn: (d && d.sn) || '',
    model: (d && d.model) || ''
  };
}

/** 时间栏的标签：未选 → 两者并列；已完成 → SAT 完成时间；未完成 → 发货时间 */
function satLabelOf(satSigned) {
  if (satSigned === true) return 'SAT 完成时间';
  if (satSigned === false) return '发货时间';
  return SAT_LABEL_ANY;
}

function typeOf(m) {
  return TYPE_ORDER.indexOf(m && m.type) >= 0 ? m.type : 'Other';
}

/** media → 按类别分好的三个小节（空小节也保留）；条目带它在 media 里的下标 index */
function buildMediaGroups(media) {
  return TYPE_ORDER.map((type) => ({
    type: type,
    label: enums.ATTACHMENT_TYPE[type].label,
    items: (media || []).map((m, i) => Object.assign({}, m, { index: i })).filter((m) => typeOf(m) === type)
  }));
}

Page({
  data: {
    navHeight: 64,
    sourceOptions: enums.SOURCE_OPTIONS,
    problemOptions: enums.PROBLEM_TYPE_OPTIONS,
    urgencyOptions: enums.URGENCY_OPTIONS,
    serviceOptions: enums.SERVICE_TYPE_OPTIONS,
    periods: PERIODS,
    sourceIndex: 0,
    problemIndex: 0,
    urgencyIndex: 0,
    serviceIndex: 0,
    dayEnd: '',

    form: {
      source: 'SalesReferral',
      problemType: 'Fault',
      urgency: 'Normal',
      serviceType: 'Onsite',
      customerName: '',
      contactName: '',
      contactPhone: '',
      address: '',
      latitude: null,
      longitude: null,
      projectNo: '',
      devices: [newDevice()],
      satSigned: null, // null = 还没选；true 已完成 / false 未完成
      satDate: '',
      symptom: '',
      customerTried: '',
      siteEnvironment: '',
      customerRequest: ''
    },
    loc: { name: '', address: '', picked: false },
    faultDate: '',
    faultDateText: '',
    periodIndex: -1,
    satDateLabel: SAT_LABEL_ANY,
    media: [],
    mediaGroups: buildMediaGroups([]),
    maxMedia: MAX_MEDIA,
    mediaHint: attachments.HINT,
    mediaHintRestrict: attachments.HINT_RESTRICT,
    canRestrict: false, // 当前用户不是工程师时可长按设为「仅销售和主管可见」
    errKey: '',
    hint: '',
    ready: false,
    submitting: false
  },

  onLoad() {
    TYPE_ORDER = REPAIR_TYPES;
    const m = system.getNavMetrics();
    const today = format.today();
    // 每次数据变化后顺手算一遍「还差什么」，写在底部按钮上面
    const raw = this.setData;
    this.setData = (patch, cb) => raw.call(this, patch, () => {
      const h = this.calcHint();
      if (h.hint !== this.data.hint || h.ready !== this.data.ready) raw.call(this, h);
      if (cb) cb();
    });
    this.setData({ navHeight: m.totalHeight, dayEnd: today });
    this.dirty = false;
    auth.ensureLogin().then((user) => {
      this.initDefaults(user);
      this.loadBranches(user);
      this.applyPrefill();
    }).catch(() => {});
  },

  onUnload() {
    this.unloaded = true;
    this.data.media.forEach((m) => attachments.cancel(m.key));
    this.disableAlert();
  },

  /* ---------- 分公司（v2.28） ---------- */

  loadBranches(user) {
    if (!user || user.branchId != null || user.role === 'Boss') return;
    api.auth.branches({ silent: true }).then((list) => {
      list = list || [];
      if (list.length > 1) this.setData({ needBranch: true, branches: list });
    }).catch(() => {});
  },

  onPickBranch(e) {
    const idx = Number(e.detail.value);
    const b = this.data.branches[idx];
    if (!b) return;
    const patch = { branchIdx: idx, branchId: b.id };
    if (this.data.errKey === 'branch') patch.errKey = '';
    // 销售只能分享给这张单所在分公司的：换了分公司，原来选的不是这个分公司的就清掉
    if (this.data.shareSales && this.data.shareSales.branchId !== b.id) patch.shareSales = null;
    this.setData(patch);
    this.dirty = true;
  },

  /* ---------- 默认值 / 预填 ---------- */

  initDefaults(user) {
    const role = user && user.role;
    const source = role === 'Engineer' ? 'CustomerDirect' : 'SalesReferral';
    this.setData({
      // v2.4 安装调试工单：售后（工程师 / 主管）可以建，销售没有这一项
      canInstall: role === 'Engineer' || role === 'Supervisor',
      needAssignee: role === 'Supervisor',
      // v2.26 售后建单可以分享给一位销售（销售自己建的单本来就归他）
      canShare: role === 'Engineer' || role === 'Supervisor',
      shareSales: null,
      salesOpen: false,
      // v2.28 分公司：总部的人（没有归到某个分公司的）建单要选这张单归哪个分公司；只有一个分公司时不用选
      needBranch: false,
      branches: [],
      branchIdx: -1,
      branchId: 0,
      kind: 'Repair',
      installNote: '',
      engineers: [],
      engineerIdx: -1,
      canRestrict: role === 'Sales' || role === 'Supervisor',
      'form.source': source,
      'form.problemType': 'Fault',
      'form.urgency': 'Normal',
      'form.serviceType': 'Onsite',
      sourceIndex: indexOf(enums.SOURCE_OPTIONS, source),
      problemIndex: indexOf(enums.PROBLEM_TYPE_OPTIONS, 'Fault'),
      urgencyIndex: indexOf(enums.URGENCY_OPTIONS, 'Normal'),
      serviceIndex: indexOf(enums.SERVICE_TYPE_OPTIONS, 'Onsite')
    });
  },

  applyPrefill() {
    const app = getApp();
    const c = app && app.globalData && app.globalData.prefillCustomer;
    if (!c) return;
    app.globalData.prefillCustomer = null;
    const picked = hasCoords(c.latitude, c.longitude);
    const satSigned = c.satSigned === null || c.satSigned === undefined ? null : !!c.satSigned;
    this.setData({
      'form.customerName': c.customerName || '',
      'form.contactName': c.contactName || '',
      'form.contactPhone': c.contactPhone || '',
      'form.address': c.address || '',
      'form.latitude': picked ? c.latitude : null,
      'form.longitude': picked ? c.longitude : null,
      'form.projectNo': c.projectNo || '',
      'form.devices': this.prefillDevices(c),
      'form.satSigned': satSigned,
      // 只有 yyyy-MM-dd 才预填；旧数据的 yyyy-MM 留空
      'form.satDate': /^\d{4}-\d{2}-\d{2}$/.test(String(c.satDate || '')) ? c.satDate : '',
      satDateLabel: satLabelOf(satSigned),
      loc: { name: '', address: c.address || '', picked: picked }
    });
    this.markDirty();
  },

  /** 最近客户的设备清单 → 表单行；没有 devices 时用旧字段合成一台，都没有则 1 张空卡片 */
  prefillDevices(c) {
    const list = Array.isArray(c.devices) ? c.devices.filter((d) => d && (d.name || d.sn || d.model)) : [];
    if (list.length) return list.slice(0, MAX_DEVICES).map((d) => newDevice(d));
    if (c.deviceModel || c.deviceSn) return [newDevice({ name: '', sn: c.deviceSn, model: c.deviceModel })];
    return [newDevice()];
  },

  /* ---------- 离开提醒 ---------- */

  markDirty() {
    if (this.dirty) return;
    this.dirty = true;
    if (wx.enableAlertBeforeUnload) {
      wx.enableAlertBeforeUnload({ message: '填写的内容尚未提交，确定离开吗？' });
    }
  },

  disableAlert() {
    if (this.dirty && wx.disableAlertBeforeUnload) wx.disableAlertBeforeUnload();
    this.dirty = false;
  },

  clearErr(key) {
    if (this.data.errKey && (!key || this.data.errKey === key)) this.setData({ errKey: '' });
  },

  /* ---------- 类型 ---------- */

  onPickSource(e) {
    const i = +e.detail.value;
    this.setData({ sourceIndex: i, 'form.source': enums.SOURCE_OPTIONS[i].value });
    this.markDirty();
  },
  onPickProblem(e) {
    const i = +e.detail.value;
    this.setData({ problemIndex: i, 'form.problemType': enums.PROBLEM_TYPE_OPTIONS[i].value });
    this.markDirty();
  },
  onPickUrgency(e) {
    const i = +e.detail.value;
    this.setData({ urgencyIndex: i, 'form.urgency': enums.URGENCY_OPTIONS[i].value });
    this.markDirty();
  },
  onPickService(e) {
    const i = +e.detail.value;
    this.setData({ serviceIndex: i, 'form.serviceType': enums.SERVICE_TYPE_OPTIONS[i].value });
    this.markDirty();
  },

  /** 类型那几组方格：点哪个就选哪个（和原来的下拉选择走同一套处理） */
  onOpt(e) {
    const ds = e.currentTarget.dataset;
    const fn = { source: 'onPickSource', problem: 'onPickProblem', urgency: 'onPickUrgency', service: 'onPickService' }[ds.group];
    if (fn) this[fn]({ detail: { value: Number(ds.i) } });
  },

  /* ---------- 文本输入 ---------- */

  onInput(e) {
    const key = e.currentTarget.dataset.key;
    const patch = {};
    patch['form.' + key] = e.detail.value;
    this.setData(patch);
    this.clearErr(key);
    this.markDirty();
  },

  /* ---------- 地址 ---------- */

  onChooseAddress() {
    const f = this.data.form;
    location.chooseLocation(hasCoords(f.latitude, f.longitude) ? { latitude: f.latitude, longitude: f.longitude } : null)
      .then((r) => {
        const name = r.name || '';
        const addr = r.address || '';
        const full = !name ? addr : (addr.indexOf(name) >= 0 ? addr : (addr ? addr + ' ' + name : name));
        this.setData({
          'form.address': full,
          'form.latitude': r.latitude,
          'form.longitude': r.longitude,
          loc: { name: name, address: addr, picked: true }
        });
        this.clearErr('address');
        this.markDirty();
      })
      .catch(() => {});
  },

  /* ---------- 设备资料 ---------- */

  onDeviceInput(e) {
    const ds = e.currentTarget.dataset;
    const i = Number(ds.index);
    if (!this.data.form.devices[i] || ['name', 'sn', 'model'].indexOf(ds.field) < 0) return;
    const patch = {};
    patch['form.devices[' + i + '].' + ds.field] = e.detail.value;
    this.setData(patch);
    this.markDirty();
  },

  onDeviceAdd() {
    const devices = this.data.form.devices;
    if (devices.length >= MAX_DEVICES) {
      wx.showToast({ title: '设备最多 ' + MAX_DEVICES + ' 台', icon: 'none' });
      return;
    }
    this.setData({ 'form.devices': devices.concat([newDevice()]) });
    this.markDirty();
  },

  /** 删除一台；只剩 1 台时 = 清空这一台的三项（卡片保留） */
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

  /**
   * 是否已完成 SAT：两个单选胶囊；在「已完成 / 未完成」之间切换时清空已选的时间（两个时间含义不同）。
   * 第一次选择（原来没选）不清空：先填了时间再选 SAT 的人不用重填（与 PC 后台一致）。
   */
  onSatChoose(e) {
    const v = String(e.currentTarget.dataset.v) === '1';
    const old = this.data.form.satSigned;
    if (old === v) return;
    const patch = { 'form.satSigned': v, satDateLabel: satLabelOf(v) };
    if (old === true || old === false) patch['form.satDate'] = '';
    this.setData(patch);
    this.clearErr('satSigned');
    this.markDirty();
  },

  onPickSat(e) {
    this.setData({ 'form.satDate': e.detail.value });
    this.markDirty();
  },

  onClearSat() {
    this.setData({ 'form.satDate': '' });
  },

  /* ---------- 故障发生时间 ---------- */

  onPickFaultDate(e) {
    const v = e.detail.value;
    const d = format.parseTime(v);
    const sameYear = d && d.getFullYear() === format.now().getFullYear();
    this.setData({ faultDate: v, faultDateText: (sameYear ? '' : d.getFullYear() + '年') + format.formatMonthDay(d) });
    if (this.data.periodIndex >= 0) this.clearErr('faultTime');
    this.markDirty();
  },

  onPickPeriod(e) {
    this.setData({ periodIndex: +e.detail.value });
    if (this.data.faultDate) this.clearErr('faultTime');
    this.markDirty();
  },

  faultTimeText() {
    if (!this.data.faultDate || this.data.periodIndex < 0) return '';
    return this.data.faultDateText + ' ' + PERIODS[this.data.periodIndex];
  },

  /* ---------- 附件（照片 / 视频 / 文件） ---------- */

  mediaIndex(key) {
    return this.data.media.findIndex((m) => m.key === key);
  },

  /** 整体替换 media（增 / 删）：同时重算按类别分好的 mediaGroups */
  setMedia(media) {
    this.setData({ media: media, mediaGroups: buildMediaGroups(media) });
  },

  /** media[i] 在 mediaGroups 里的位置：g = 小节下标，j = 小节内下标 */
  groupPos(i) {
    const media = this.data.media;
    const type = typeOf(media[i]);
    let j = 0;
    for (let k = 0; k < i; k++) if (typeOf(media[k]) === type) j += 1;
    return { g: TYPE_ORDER.indexOf(type), j: j };
  },

  /** 更新某个附件格子的若干字段（按 key 定位，条目可能已被删除）；media 与 mediaGroups 两处一起改 */
  patchMedia(key, patch) {
    if (this.unloaded) return;
    const i = this.mediaIndex(key);
    if (i < 0) return;
    const pos = this.groupPos(i);
    const p = {};
    Object.keys(patch).forEach((k) => {
      p['media[' + i + '].' + k] = patch[k];
      p['mediaGroups[' + pos.g + '].items[' + pos.j + '].' + k] = patch[k];
    });
    this.setData(p);
  },

  /** 点某一小节的「+」：选中的条目归入该小节的类别（data-att-type） */
  onAddMedia(e) {
    const t = e && e.currentTarget && e.currentTarget.dataset.attType;
    const type = TYPE_ORDER.indexOf(t) >= 0 ? t : 'Other';
    const left = MAX_MEDIA - this.data.media.length;
    if (left <= 0) {
      wx.showToast({ title: '附件最多 ' + MAX_MEDIA + ' 个', icon: 'none' });
      return;
    }
    attachments.pick(left, type).then((items) => {
      if (this.unloaded || !items.length) return;
      const room = MAX_MEDIA - this.data.media.length;
      const add = items.slice(0, Math.max(0, room));
      if (!add.length) return;
      this.setMedia(this.data.media.concat(add));
      this.clearErr('media');
      this.markDirty();
      const bad = add.filter((m) => m.fatal);
      if (bad.length) wx.showToast({ title: bad.length === 1 ? bad[0].error : '有 ' + bad.length + ' 个文件不符合要求', icon: 'none' });
      // 选完立即排队上传（同一时间只传 1 个）
      add.filter((m) => !m.fatal).forEach((m) => this.uploadMedia(m));
    });
  },

  uploadMedia(item) {
    // 传副本：上传模块会直接修改条目，页面数据只通过 setData 更新
    attachments.upload(Object.assign({}, item), (it, patch) => this.patchMedia(it.key, patch));
  },

  onMediaTap(e) {
    const i = e.currentTarget.dataset.index;
    const item = this.data.media[i];
    if (!item) return;
    if (item.status === 'fail') {
      if (item.fatal) wx.showToast({ title: (item.error || '该文件不能上传') + '，请删除', icon: 'none' });
      else this.uploadMedia(item);
      return;
    }
    // 预览时左右滑动的顺序与页面上按类别分小节后的顺序一致
    attachments.openLocal(item, this.data.mediaGroups.reduce((list, g) => list.concat(g.items), []));
  },

  /** 长按：设为 / 取消「仅销售和主管可见」（工程师没有这个入口） */
  onMediaLongPress(e) {
    if (!this.data.canRestrict) return;
    const i = e.currentTarget.dataset.index;
    const item = this.data.media[i];
    if (!item || item.fatal) return;
    const key = item.key;
    const next = !item.restricted;
    wx.showActionSheet({
      itemList: [next ? '设为仅销售和主管可见' : '取消仅销售和主管可见'],
      success: () => {
        this.patchMedia(key, { restricted: next });
        this.markDirty();
      },
      fail() {}
    });
  },

  onMediaRemove(e) {
    const i = e.currentTarget.dataset.index;
    const media = this.data.media.slice();
    const removed = media.splice(i, 1)[0];
    if (removed) attachments.cancel(removed.key);
    this.setMedia(media);
    this.clearErr('media');
  },

  /* ---------- 工单种类（v2.4） ---------- */

  onKind(e) {
    const kind = e.currentTarget.dataset.kind;
    if (!kind || kind === this.data.kind) return;
    TYPE_ORDER = kind === 'Install' ? INSTALL_TYPES : REPAIR_TYPES;
    const patch = { kind: kind, errKey: '', mediaGroups: buildMediaGroups(this.data.media) };
    if (kind === 'Install') {
      // 安装调试固定上门
      patch['form.serviceType'] = 'Onsite';
      patch.serviceIndex = indexOf(enums.SERVICE_TYPE_OPTIONS, 'Onsite');
    }
    this.setData(patch);
    this.dirty = true;
    // 主管建安装调试单要指定工程师：第一次切过来时拉名单
    if (kind === 'Install' && this.data.needAssignee && !this.data.engineers.length) {
      api.engineers.list({ silent: true }).then((list) => {
        // 总部的人拿到的是全公司的工程师：名字后面带上分公司
        const hq = this.data.needBranch;
        this.setData({ engineers: (list || []).map((x) => ({ id: x.user.id, name: x.user.name + (hq && x.user.branchName ? '（' + x.user.branchName + '）' : '') + ' · ' + x.loadText })) });
      }).catch(() => {});
    }
  },

  /* ---------- v2.26 分享给销售 ---------- */

  onSalesOpen() {
    if (this.data.needBranch && !this.data.branchId) {
      wx.showToast({ title: '请先选这张工单归哪个分公司', icon: 'none' });
      return;
    }
    this.setData({ salesOpen: true });
  },
  onSalesClose() { this.setData({ salesOpen: false }); },
  onSalesPick(e) {
    this.setData({ shareSales: e.detail.sales, salesOpen: false });
    this.dirty = true;
  },
  onSalesClear() {
    this.setData({ shareSales: null, salesOpen: false });
    this.dirty = true;
  },

  onPickEngineer(e) {
    this.setData({ engineerIdx: Number(e.detail.value), errKey: this.data.errKey === 'assignee' ? '' : this.data.errKey });
  },

  onInstallNote(e) {
    this.setData({ installNote: e.detail.value });
    this.dirty = true;
  },

  /* ---------- 提交 ---------- */

  validate() {
    const f = this.data.form;
    const install = this.data.kind === 'Install';
    const values = Object.assign({}, f, { faultTime: this.faultTimeText() });
    for (let i = 0; i < REQUIRED.length; i++) {
      const r = REQUIRED[i];
      if (r.key === 'satSigned') {
        // 布尔值：选了「未完成」（false）也算已选，不能走通用的判空
        if (f.satSigned !== true && f.satSigned !== false) return { key: r.key, msg: r.msg };
        continue;
      }
      // v2.0：客户地址只有上门必填，远程和返厂可以不填
      if (r.key === 'address' && f.serviceType !== 'Onsite') continue;
      if (install && FAULT_KEYS.indexOf(r.key) >= 0) continue;
      if (!trim(values[r.key])) return { key: r.key, msg: r.msg };
      if (r.key === 'contactPhone' && !/^[\d-]{7,20}$/.test(trim(f.contactPhone).replace(/\s/g, ''))) {
        return { key: 'contactPhone', msg: '联系电话格式不正确' };
      }
      if (r.key === 'address' && f.serviceType === 'Onsite' && !hasCoords(f.latitude, f.longitude)) {
        return { key: 'address', msg: '现场工单需要在地图上选点' };
      }
    }
    if (this.data.needBranch && !this.data.branchId) return { key: 'branch', msg: '请选择这张工单归哪个分公司' };
    if (install && this.data.needAssignee && this.data.engineerIdx < 0) return { key: 'assignee', msg: '请指定负责工程师' };
    if (this.data.media.some((m) => m.status === 'uploading')) return { key: 'media', msg: '附件还在上传，请稍候' };
    if (this.data.media.some((m) => m.status === 'fail')) return { key: 'media', msg: '有附件上传失败，请点击重试或删除' };
    return null;
  },

  /** 还差哪几样必填的（和 validate 的规则一致）；都齐了就不写 */
  calcHint() {
    const d = this.data;
    const f = d.form;
    const install = d.kind === 'Install';
    const miss = [];
    REQUIRED.forEach((r) => {
      if (r.key === 'satSigned') {
        if (f.satSigned !== true && f.satSigned !== false) miss.push(FIELD_NAMES[r.key]);
        return;
      }
      if (r.key === 'address' && f.serviceType !== 'Onsite') return;
      if (install && FAULT_KEYS.indexOf(r.key) >= 0) return;
      const v = r.key === 'faultTime' ? (d.faultDate && d.periodIndex >= 0 ? '1' : '') : f[r.key];
      if (!trim(v)) miss.push(FIELD_NAMES[r.key]);
      else if (r.key === 'address' && !hasCoords(f.latitude, f.longitude)) miss.push('在地图上选点');
    });
    if (d.needBranch && !d.branchId) miss.unshift('归哪个分公司');
    if (install && d.needAssignee && d.engineerIdx < 0) miss.push('负责工程师');
    if (!miss.length) return { hint: '', ready: true };
    const head = miss.slice(0, 3).join('、');
    return { hint: '还差：' + head + (miss.length > 3 ? ' 等 ' + miss.length + ' 项' : ''), ready: false };
  },

  scrollToField(key) {
    wx.pageScrollTo({
      selector: '#f-' + key,
      offsetTop: -(this.data.navHeight + 16),
      duration: 250,
      fail: () => {}
    });
  },

  buildBody() {
    const f = this.data.form;
    const opt = (v) => (trim(v) ? trim(v) : null);
    const install = this.data.kind === 'Install';
    const eng = this.data.engineers[this.data.engineerIdx];
    return {
      kind: this.data.kind,
      branchId: this.data.needBranch && this.data.branchId ? this.data.branchId : null,
      installNote: install ? opt(this.data.installNote) : null,
      assigneeId: install && this.data.needAssignee && eng ? eng.id : null,
      shareSalesId: this.data.canShare && this.data.shareSales ? this.data.shareSales.id : null,
      source: f.source,
      problemType: f.problemType,
      urgency: f.urgency,
      serviceType: f.serviceType,
      customerName: trim(f.customerName),
      contactName: trim(f.contactName),
      contactPhone: trim(f.contactPhone).replace(/\s/g, ''),
      address: trim(f.address),
      latitude: hasCoords(f.latitude, f.longitude) ? f.latitude : null,
      longitude: hasCoords(f.latitude, f.longitude) ? f.longitude : null,
      projectNo: trim(f.projectNo),
      // 整行不填的设备直接忽略；一台都没填 = []
      devices: f.devices.map((d) => ({ name: trim(d.name), sn: trim(d.sn), model: trim(d.model) }))
        .filter((d) => d.name || d.sn || d.model),
      satSigned: f.satSigned,
      satDate: f.satDate || '',
      faultTime: install ? '' : this.faultTimeText(),
      symptom: install ? '' : trim(f.symptom),
      customerTried: install ? '' : trim(f.customerTried),
      siteEnvironment: install ? '' : trim(f.siteEnvironment),
      customerRequest: install ? null : opt(f.customerRequest),
      attachments: this.data.media.filter((m) => m.fileId)
        .map((m) => ({ fileId: m.fileId, restricted: !!m.restricted, type: typeOf(m) }))
    };
  },

  onSubmit() {
    if (this.data.submitting) return;
    const err = this.validate();
    if (err) {
      this.setData({ errKey: err.key });
      wx.showToast({ title: err.msg, icon: 'none' });
      this.scrollToField(err.key);
      return;
    }
    this.setData({ submitting: true, errKey: '' });
    api.orders.create(this.buildBody(), { loading: '提交中' })
      .then((order) => {
        this.disableAlert();
        wx.showToast({ title: this.data.kind === 'Install' ? '已建单，直接进入待启动' : '已发布到工单大厅', icon: 'none' });
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/order-detail/index?id=' + order.id });
        }, 700);
      })
      .catch(() => {
        this.setData({ submitting: false });
      });
  }
});
